"""Manual Creator Advisor keyword import; no private endpoint or login scraping."""
import re
from engine import clean, normalize, news_items, now, matches, trend_summary
from pipeline import candidates_for, top_picks, followup_picks, article_ids

ADVISOR_VERSION = 27
LIMIT = 10
_HEADER_LABELS = {'주제별인기유입검색어','검색유입트렌드','유입순보기','설정순보기',
                  '순위','검색어','인기유입검색어','new','신규','유지','-','상승','하락'}

def parse_advisor(text):
    """One keyword per line; tolerate copied rank and trend badge text."""
    if len(text)>12000:
        raise ValueError('입력 내용이 너무 큽니다. 검색어만 복사하세요.')
    keys=[]; seen=set()
    for raw in text.splitlines():
        line=raw.strip()
        line=re.sub(r'^\s*\d{1,3}\s*(?:위\s*|[.)]\s+)', '',line)
        line=re.sub(r'(?:\s*[▲▼△▽↑↓]\s*\d+|\s+(?:new|신규))\s*$', '',line,flags=re.I).strip()
        key=normalize(line)
        if not key or key in _HEADER_LABELS or re.fullmatch(r'\d+',key):
            continue
        if len(line)>100:
            raise ValueError('검색어는 한 줄에 100자 이내로 입력하세요.')
        if key not in seen:
            keys.append(line); seen.add(key)
    if not keys: raise ValueError('인기 검색어를 한 줄에 하나씩 입력하세요.')
    if len(keys)>LIMIT: raise ValueError('한 번에 최대 10개 검색어를 입력하세요.')
    return keys

def relevant(keyword,title):
    # Preserve numbers and Latin terms, including AI, rather than substring
    # matching them in unrelated English words.
    if re.fullmatch(r'[A-Za-z0-9]+',keyword):
        return bool(re.search(r'(?<![A-Za-z0-9])'+re.escape(keyword)+r'(?![A-Za-z0-9])',title,re.I))
    if matches(keyword,title): return True
    words=keyword.split()
    return len(words)>1 and all(relevant(w,title) for w in words)

def collect_advisor(client, keywords, posts, own, days=15, mobile=False, asof=None):
    if not 1<=len(keywords)<=LIMIT or days not in (7,15,30):
        raise ValueError('검색어 수 또는 조회 기간을 확인하세요.')
    started=asof or now()
    raw=[]; per_query={}; errors=[]; status={}
    for keyword in keywords:
        try:
            response=client.search('news',keyword,30)
            if not isinstance(response.get('items'),list): raise ValueError('뉴스 응답 형식 오류')
            selected=[x for x in response['items'] if isinstance(x,dict) and relevant(keyword,clean(x.get('title')))]
            raw.extend(selected)
            per_query[keyword]=news_items(selected)
            status[keyword]='조회 완료'
        except (RuntimeError,ValueError,TypeError,KeyError,AttributeError):
            per_query[keyword]=[]
            status[keyword]='뉴스 조회 실패'
            errors.append(f'{keyword}: 뉴스 조회 실패. API 이용 권한·한도·연결 상태를 확인하세요.')
    trends={}
    for offset in range(0,len(keywords),5):
        group=keywords[offset:offset+5]
        try:
            result=client.trend(group,days,'mo' if mobile else '')
            if not isinstance(result.get('results'),list): raise ValueError('검색 추이 응답 형식 오류')
            for row in result['results']:
                title=row.get('title')
                if title in group:
                    summary=trend_summary(row.get('data',[]))
                    if summary: trends[title]=dict(summary,batch=offset//5+1)
        except (RuntimeError,ValueError,TypeError,KeyError,AttributeError):
            errors.append(f'검색 추이 {offset//5+1}그룹 조회 실패. DataLab 상품 권한·한도를 확인하세요.')
    collected_at=asof or now()
    def fresh(items):
        return [a for a in items if a.get('date') and 0<=(collected_at-a['date']).total_seconds()<=48*3600]
    items=fresh(news_items(raw))
    query_articles={k:fresh(v) for k,v in per_query.items()}
    rows=candidates_for(items,keywords,posts,own,collected_at,specific=True)
    # Keep the API's query origin and the corresponding relevant articles.
    for row in rows:
        ids=article_ids(row)
        row['advisor_keywords']=[k for k in keywords if any(
            (a.get('url') or normalize(a['title'])) in ids or
            any(normalize(a['title'])==normalize(b['title']) for b in row['articles'])
            for a in query_articles[k])]
    picks=top_picks(rows,asof=collected_at,limit=10)
    followups=followup_picks(rows,collected_at,limit=5)
    return dict(keywords=keywords,asof=collected_at,started=started,days=days,mobile=mobile,
                articles=query_articles,trends=trends,status=status,errors=errors,
                picks=picks,followups=followups,candidates=rows,total=len(items),own_count=len(own))
