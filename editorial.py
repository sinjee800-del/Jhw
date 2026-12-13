import urllib.request, re, csv, io
from difflib import SequenceMatcher
from urllib.parse import urlsplit
from engine import normalize, news_items
from public_feeds import parse_feed

def own_blog(blog_id='jhw93_'):
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,30}',blog_id):
        raise ValueError('블로그 아이디를 확인하세요.')
    url='https://rss.blog.naver.com/'+blog_id+'.xml'
    req=urllib.request.Request(url,headers={'User-Agent':'MarketInsightRadar/1.2 RSS reader'})
    try:
        with urllib.request.urlopen(req,timeout=12) as r:
            raw=r.read(2000001)
        if len(raw)>2000000: raise ValueError('RSS 크기 제한 초과')
        rows=news_items(parse_feed(raw))
        return [x for x in rows if is_own_link(x['url'],blog_id)]
    except Exception:
        raise RuntimeError('공개 블로그 RSS 조회 실패: RSS 공개 설정 또는 접속 상태를 확인하세요.') from None

def is_own_link(url,blog_id):
    p=urlsplit(url)
    return p.hostname in ('blog.naver.com','m.blog.naver.com') and p.path.strip('/').split('/')[0].lower()==blog_id.lower()

def near_posts(keyword, posts, limit=5):
    k=normalize(keyword)
    if len(k)<2: return []
    hits=[]
    for p in posts:
        title=normalize(p['title'])
        if not title: continue
        exact=k in title
        ratio=SequenceMatcher(None,k,title).ratio()
        if exact or ratio>=0.58:
            hits.append((1.0 if exact else ratio,p))
    return [p for score,p in sorted(hits,key=lambda x:x[0],reverse=True)[:limit]]

def titles(keyword):
    return {
        '검색형':f'{keyword} 총정리 | 핵심 내용과 앞으로 확인할 사항',
        '홈피드형':f'{keyword}, 지금 주목해야 할 이유는?',
        '통합형':f'{keyword} 핵심 정리, 우리 생활과 경제에 미칠 영향',
    }

def csv_safe(value):
    s=str(value)
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) else s

def export_rank(rows):
    f=io.StringIO()
    w=csv.writer(f)
    w.writerow(['키워드','기획점수','최근6시간','최근48시간','출처수','중복의심'])
    for r in rows:
        w.writerow([csv_safe(r['keyword']),r['score'],r['recent'],r['total'],r['hosts'],len(r['duplicate'])])
    return ('\ufeff'+f.getvalue()).encode('utf-8')
