"""Shared editorial pipeline for quick and detailed modes."""
from engine import keywords_from, rank, normalize, now
from editorial import near_posts
from recommend import recommendations
from momentum import signals
from verification import audit, worksheet, CHECKS

def candidates_for(items, queries, posts, own, asof=None):
    asof=asof or now()
    fresh=[a for a in items if a.get('date') and 0 <= (asof-a['date']).total_seconds() <= 48*3600]
    keys=keywords_from(fresh,queries,30)
    rows=rank(fresh,keys,list(posts)+[p['title'] for p in own],asof)
    for row in rows:
        near=near_posts(row['keyword'],own)
        row['related']=near
        if near and not row['duplicate']: row['score']=max(0,row['score']-35)
        row['duplicate']=list(dict.fromkeys(row['duplicate']+[p['title'] for p in near]))
    return sorted(rows,key=lambda r:(-r['score'],-r['recent'],-r['total'],r['keyword']))

def article_ids(row):
    return {a.get('url') or normalize(a.get('title','')) for a in row.get('articles',[])}

def top_picks(rows, traffic=(), asof=None, limit=5):
    """Filter redundant recommendations sharing most of their article evidence."""
    ranked=recommendations(rows,traffic,True)
    picked=[]
    for row in ranked:
        ids=article_ids(row)
        if not ids: continue
        key=normalize(row['keyword'])
        redundant=False
        for prior in picked:
            old=article_ids(prior); other=normalize(prior['keyword'])
            overlap=len(ids & old)/len(ids | old) if ids | old else 0
            if overlap>=.7 or ((key in other or other in key) and overlap>=.4):
                redundant=True; break
        if redundant: continue
        sig=signals([row],asof,6)
        picked.append(dict(row,momentum=sig[0] if sig else None))
        if len(picked)>=limit: break
    return picked

def work_packet(row, asof, facts='', chapters=10, demo=False, blog_id='jhw93_'):
    review=[] if demo else audit(row.get('articles',[]),asof)
    related=[] if demo else row.get('related',[])
    body=worksheet(row['keyword'],facts,review,{x:False for x in CHECKS},chapters,related,blog_id)
    prefix=['# 마켓 인사이트 통합 기획 패킷','',f'수집 기준: {asof.isoformat()}',
            '데이터: 가상 예제 (실제 뉴스 아님)' if demo else '데이터: 수집 표본 (원문 내용 미검증)',
            f"기획 우선순위: {row['priority']}/100 (조회수 예측 아님)",
            f"최근 48시간 표본: {row['total']}건", '']
    if row.get('momentum'):
        s=row['momentum']; prefix.append(f"뉴스 증가 신호: {s['label']} / 최근 6시간 {s['current']}건, 직전 {s['previous']}건")
    prefix+=['','아래는 발행본이 아닌 검증·작성 요청용 작업지입니다.','']
    return '\n'.join(prefix)+body
