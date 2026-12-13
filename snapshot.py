"""Generate a public-data-only snapshot. No credentials or own-blog statistics."""
import argparse, json
from pathlib import Path
from engine import now, DEFAULT, keywords_from, rank
from public_feeds import FEEDS, collect_feeds

def collect():
    items, errors, counts, health = collect_feeds(list(FEEDS))
    t=now()
    recent=[a for a in items if a['date'] and 0 <= (t-a['date']).total_seconds() <= 48*3600]
    rows=rank(recent,keywords_from(recent,DEFAULT,30),[],t)
    return {'schema':1,'collected_at':t.isoformat(),'sources':counts,'source_health':health,'errors':errors,
            'sample_size':len(items),'recent_sample_size':len(recent),
            'candidates':[{'keyword':r['keyword'],'score':r['score'],'recent':r['recent'],
                           'total':r['total'],'hosts':r['hosts'],
                           'articles':[{'title':a['title'],'url':a['url'],'date':a['date'].isoformat()} for a in r['articles'][:3]]}
                          for r in rows if r['total']>0][:20]}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--output',default='snapshot.json')
    args=p.parse_args()
    result=collect()
    Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Public RSS sample:',result['sample_size'],'recent:',result['recent_sample_size'],'errors:',len(result['errors']))
    if not result['sample_size']: raise SystemExit(2)
if __name__=='__main__': main()
