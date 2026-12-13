"""Public agency RSS headlines only. No credentials or article body collection."""
import urllib.request
import urllib.error
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import format_datetime
from concurrent.futures import ThreadPoolExecutor
from engine import KST, date_of, news_items, now
FEEDS={
 '호주 중앙은행 보도자료':'https://www.rba.gov.au/rss/rss-cb-media-releases.xml',
 '호주 중앙은행 통화정책 보고서':'https://www.rba.gov.au/rss/rss-cb-smp.xml',
 '미국 인구조사국 경제지표':'https://www.census.gov/economic-indicators/indicator.xml',
 '일본은행 주요 발표':'https://www.boj.or.jp/en/rss/whatsnew.xml',
 '일본은행 통계':'https://www.boj.or.jp/en/rss/statistics.xml',
 '영란은행 주요 발표':'https://www.bankofengland.co.uk/rss/news',
 '영란은행 통계':'https://www.bankofengland.co.uk/rss/statistics',
 '캐나다 중앙은행 보도자료':'https://www.bankofcanada.ca/content_type/press-releases/feed/',
 '고용노동부 정책자료':'https://www.moel.go.kr/rss/policy.do',
 '고용노동부 입법·행정예고':'https://www.moel.go.kr/rss/lawinfo.do',
 '유럽중앙은행 주요 발표':'https://www.ecb.europa.eu/rss/press.html',
 '유럽중앙은행 통계':'https://www.ecb.europa.eu/rss/statpress.html',
 '미국 경제분석국 GDP·소비':'https://apps.bea.gov/rss/rss.xml',
 '한국은행 보도자료':'https://www.bok.or.kr/portal/bbs/B0000552/news.rss?menuNo=200690',
 '한국은행 주간보도계획':'https://www.bok.or.kr/portal/bbs/P0001726/news.rss?menuNo=200039',
 '미국 연준 보도자료':'https://www.federalreserve.gov/feeds/press_all.xml',
 '미국 노동통계국 지표':'https://www.bls.gov/feed/bls_latest.rss',
}
def parse_feed(raw):
    if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError('DTD/entity not allowed')
    root=ET.fromstring(raw)
    if root.tag.rsplit('}',1)[-1].lower() not in ('rss','feed','rdf'):
        raise ValueError('Not an RSS or Atom feed')
    rows=[]
    def field(el,*keys):
        for child in el:
            if child.tag.rsplit('}',1)[-1] in keys:
                val=(child.text or '').strip() or child.get('href','')
                if val: return val
        return ''
    for el in root.iter():
        if el.tag.rsplit('}',1)[-1] not in ('item','entry'): continue
        title=field(el,'title'); link=field(el,'link')
        s=field(el,'pubDate','published','updated','date')
        dt=date_of(s)
        if not dt:
            try:
                dt=datetime.fromisoformat(s.replace('Z','+00:00'))
                if not dt.tzinfo: dt=dt.replace(tzinfo=KST)
            except ValueError: dt=None
        try:
            u=urlsplit(link)
            valid=u.scheme in ('https','http') and bool(u.hostname) and not u.username and not u.password
        except ValueError:
            valid=False
        if title and valid:
            rows.append({'title':title,'link':link,'pubDate':format_datetime(dt) if dt else ''})
    return rows
def fetch_one(name):
    req=urllib.request.Request(FEEDS[name],headers={'User-Agent':'MarketInsightRadar/1.1 RSS reader','Accept':'application/rss+xml, application/atom+xml, application/xml, text/xml'})
    try:
        with urllib.request.urlopen(req,timeout=10) as response:
            raw=response.read(2000001)
        if len(raw)>2000000: raise ValueError('Feed too large')
        data=parse_feed(raw)
        return name,data, None if data else '항목 없음'
    except urllib.error.HTTPError as exc:
        return name,[],f'HTTP {exc.code}'
    except (TimeoutError, urllib.error.URLError):
        return name,[],'네트워크 또는 접속 시간 초과'
    except (ET.ParseError, ValueError):
        return name,[],'XML 형식 또는 크기 오류'
    except Exception:
        return name,[],'기타 수집 오류'
def collect_feeds(names, asof=None):
    chosen=[n for n in FEEDS if n in names]
    if not chosen: return [],['출처를 선택하세요.'],{},{}
    with ThreadPoolExecutor(max_workers=4) as ex:
        results=list(ex.map(fetch_one,chosen))
    t=asof or now()
    rows=[]; errors=[]; counts={}; health={}
    for name,items,error in results:
        counts[name]=len(items); rows.extend(items)
        dated=[d for x in items if (d:=date_of(x.get('pubDate')))]
        valid=[d for d in dated if d<=t]
        health[name]={'status':'error' if error and not items else 'ok',
                      'count':len(items),
                      'recent_48h':sum(0<=(t-d).total_seconds()<=48*3600 for d in valid),
                      'undated':len(items)-len(dated),
                      'future':len(dated)-len(valid),
                      'latest':max(valid).isoformat() if valid else None,
                      'error':error}
        if error: errors.append(name+': '+error)
    return news_items(rows),errors,counts,health

def fetch_feeds(names):
    items,errors,counts,_=collect_feeds(names)
    return items,errors,counts
