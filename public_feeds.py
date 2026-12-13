"""Public agency RSS headlines only. No credentials or article body collection."""
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import format_datetime
from concurrent.futures import ThreadPoolExecutor
from engine import KST, date_of, news_items
FEEDS={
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
        if title and link:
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
    except Exception:
        return name,[],'피드 접속 또는 XML 처리 실패'
def fetch_feeds(names):
    chosen=[n for n in FEEDS if n in names]
    if not chosen: return [],['출처를 선택하세요.'],{}
    with ThreadPoolExecutor(max_workers=4) as ex:
        results=list(ex.map(fetch_one,chosen))
    rows=[]; errors=[]; counts={}
    for name,items,error in results:
        counts[name]=len(items); rows.extend(items)
        if error: errors.append(name+': '+error)
    return news_items(rows),errors,counts
