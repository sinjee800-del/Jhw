"""Compare two equal publication-time windows in the same news sample."""
from engine import now, normalize

def signals(rows, asof=None, hours=6):
    if hours not in (3,6,12): raise ValueError('지원 시간: 3, 6, 12')
    asof=asof or now()
    result=[]
    for row in rows:
        current=[]; previous=[]; seen=set()
        for a in row.get('articles',[]):
            d=a.get('date')
            if not d or d.tzinfo is None: continue
            key=normalize(a.get('title',''))
            if not key or key in seen: continue
            seen.add(key)
            age=(asof-d).total_seconds()/3600
            if 0<=age<hours: current.append(a)
            elif hours<=age<2*hours: previous.append(a)
        n,p=len(current),len(previous)
        if not n and not p: continue
        hosts=len({a['host'] for a in current if a.get('host')})
        if n>=2 and p==0: label='최근 등장 후보'
        elif n>=3 and n>=2*p and n-p>=2: label='증가 신호'
        elif n>p: label='소폭 증가'
        elif n<p: label='감소'
        else: label='유지'
        result.append(dict(keyword=row['keyword'],current=n,previous=p,delta=n-p,
                           change_pct=100*(n-p)/p if p else None,hosts=hosts,
                           label=label,duplicate=bool(row.get('duplicate')),articles=current))
    return sorted(result,key=lambda r:(-r['delta'],-r['current'],-r['hosts'],r['keyword']))
