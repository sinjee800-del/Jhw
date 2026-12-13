"""Maintain bounded public RSS counts, without titles, URLs or user data."""
import argparse, json
from datetime import datetime, timedelta, timezone
from pathlib import Path

def timestamp(value):
    t=datetime.fromisoformat(value)
    if t.tzinfo is None: raise ValueError('timezone required')
    return t.astimezone(timezone.utc)

def num(value, cap=1000000):
    if type(value) is not int or not 0<=value<=cap: raise ValueError('invalid count')
    return value

def point(snapshot):
    if snapshot.get('schema')!=1 or num(snapshot['sample_size'])==0: raise ValueError('empty snapshot')
    ts=timestamp(snapshot['collected_at'])
    sources=snapshot.get('sources',{})
    if not isinstance(sources,dict): raise ValueError('invalid sources')
    counts={str(k)[:100]:num(v) for k,v in list(sources.items())[:40]}
    keywords={}
    for r in snapshot['candidates'][:100]:
        k=r['keyword'].strip()[:100]
        if k: keywords[k]={'score':num(r['score'],100),'recent':num(r['recent']),'total':num(r['total'])}
    return {'collected_at':ts.isoformat(),'sample_size':num(snapshot['sample_size']),
            'sources':counts,'partial':bool(snapshot.get('errors')),'keywords':keywords}

def merge(history,snapshot):
    latest=point(snapshot)
    t=timestamp(latest['collected_at'])
    points={}
    if isinstance(history,dict) and history.get('schema')==1:
        for row in history.get('points',[])[:200]:
            try:
                ts=timestamp(row['collected_at'])
                if t-timedelta(days=7)<=ts<=t:
                    # Revalidate cached data and strip all unknown fields.
                    clean=point({'schema':1,'collected_at':row['collected_at'],
                        'sample_size':row['sample_size'],'sources':row['sources'],
                        'errors':['partial'] if row['partial'] else [],
                        'candidates':[dict(v,keyword=k) for k,v in row['keywords'].items()]})
                    points[ts.replace(minute=0,second=0,microsecond=0)]=clean
            except (ValueError,TypeError,KeyError,AttributeError,OverflowError): continue
    points[t.replace(minute=0,second=0,microsecond=0)]=latest
    return {'schema':1,'points':[v for _,v in sorted(points.items())][-168:]}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--snapshot',default='docs/snapshot.json')
    p.add_argument('--history',default='.radar-history/history.json')
    p.add_argument('--output',default='docs/history.json')
    a=p.parse_args()
    h=Path(a.history)
    old={}
    try:
        if h.exists() and h.stat().st_size<3000000: old=json.loads(h.read_text(encoding='utf-8'))
    except (OSError,ValueError): pass
    data=merge(old,json.loads(Path(a.snapshot).read_text(encoding='utf-8')))
    raw=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    h.parent.mkdir(parents=True,exist_ok=True)
    h.write_text(raw,encoding='utf-8')
    Path(a.output).write_text(raw,encoding='utf-8')
    print('Public history points:',len(data['points']))
if __name__=='__main__': main()
