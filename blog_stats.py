"""Analyze user-entered daily blog stats; no network or persistent storage."""
import csv, io
from datetime import date, datetime
from statistics import mean
FIELDS=('date','views','visits','search_visits','keyword','keyword_visits')
def number(s, optional=False):
    if s is None or str(s).strip()=='':
        if optional: return None
        raise ValueError('필수 숫자 누락')
    s=str(s).strip().replace(',','')
    if not s.isascii() or not s.isdigit(): raise ValueError('0 이상의 정수만 입력하세요.')
    n=int(s)
    if n>1000000000: raise ValueError('수치 범위 초과')
    return n
def parse_daily(text):
    rows=csv.DictReader(io.StringIO(text.lstrip('\ufeff')))
    required={'date','views','visits'}
    if not required.issubset(rows.fieldnames or []): raise ValueError('date, views, visits 열이 필요합니다.')
    result=[]; seen=set()
    for i,r in enumerate(rows,2):
        if i>1001: raise ValueError('최대 1000일')
        try:
            d=date.fromisoformat(r['date'].strip())
            if d in seen: raise ValueError('날짜 중복')
            v=number(r['views']); n=number(r['visits']); s=number(r.get('search_visits'),True)
            if s is not None and s>n: raise ValueError('검색 방문수는 방문수 이하여야 합니다.')
            result.append(dict(date=d,views=v,visits=n,search_visits=s))
            seen.add(d)
        except (ValueError,TypeError,AttributeError) as e: raise ValueError(f'{i}행: {e}') from None
    if not result: raise ValueError('입력 데이터가 없습니다.')
    return sorted(result,key=lambda r:r['date'])
def parse_keywords(text):
    rows=csv.DictReader(io.StringIO(text.lstrip('\ufeff')))
    if not {'keyword','keyword_visits'}.issubset(rows.fieldnames or []): raise ValueError('keyword, keyword_visits 열이 필요합니다.')
    totals={}
    for i,r in enumerate(rows,2):
        if i>1001: raise ValueError('최대 1000행')
        k=(r['keyword'] or '').strip()
        if not k or len(k)>200: raise ValueError(f'{i}행: 키워드 확인')
        totals[k]=totals.get(k,0)+number(r['keyword_visits'])
    return sorted(totals.items(),key=lambda x:(-x[1],x[0]))
def summarize(rows):
    if not rows: return {}
    views=sum(r['views'] for r in rows); visits=sum(r['visits'] for r in rows)
    search=[r for r in rows if r['search_visits'] is not None]
    search_base=sum(r['visits'] for r in search)
    weekdays=[r['views'] for r in rows if r['date'].weekday()<5]
    weekends=[r['views'] for r in rows if r['date'].weekday()>=5]
    last=rows[-1]; prev=rows[-2] if len(rows)>1 else None
    consecutive=prev is not None and (last['date']-prev['date']).days==1
    return dict(days=len(rows),views=views,visits=visits,views_per_visit=views/visits if visits else None,
                search_pct=100*sum(r['search_visits'] for r in search)/search_base if search_base else None,
                search_days=len(search),weekday_mean=mean(weekdays) if weekdays else None,
                weekend_mean=mean(weekends) if weekends else None,weekday_days=len(weekdays),weekend_days=len(weekends),
                last_change=100*(last['views']-prev['views'])/prev['views'] if consecutive and prev['views'] else None)
def planning_prompt(keywords):
    if not keywords: return ''
    items=', '.join(f'{k} ({n}회)' for k,n in keywords[:10])
    return f'마켓 인사이트 유입 검색어 입력 표본: {items}\n기존 글과 중복되지 않는 후속 소재를 추천하고 최근 뉴스와 공식 자료로 실제 수요 및 사실을 검증해. 이 수치는 내 블로그 유입 표본이지 전체 네이버 검색량이 아니야.'
