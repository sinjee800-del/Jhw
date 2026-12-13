"""Public recent post metadata only; never logs in or reads blog statistics."""
import json
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from engine import now, safe_url
from editorial import own_blog

BLOG_ID='jhw93_'

def post_url(url):
    try:
        if not safe_url(url): return ''
        p=urlsplit(url)
        if p.hostname not in ('blog.naver.com','m.blog.naver.com'): return ''
        parts=p.path.strip('/').split('/')
        if len(parts)==2 and parts[0].lower()==BLOG_ID.lower() and parts[1].isascii() and parts[1].isdigit() and len(parts[1])<=20:
            no=parts[1]
        elif p.path.lower()=='/postview.naver':
            q=parse_qs(p.query)
            ids=q.get('blogId',[]); nums=q.get('logNo',[])
            if len(ids)!=1 or ids[0].lower()!=BLOG_ID.lower() or len(nums)!=1: return ''
            no=nums[0]
            if not no.isascii() or not no.isdigit() or len(no)>20: return ''
        else: return ''
        return 'https://blog.naver.com/'+BLOG_ID+'/'+no
    except (ValueError,TypeError,AttributeError): return ''

def build(rows,asof,error=False):
    posts=[]; seen=set()
    for row in rows:
        url=post_url(row.get('url',''))
        title=str(row.get('title','')).strip()[:300]
        if not title or not url or url in seen: continue
        seen.add(url)
        d=row.get('date')
        posts.append({'title':title,'url':url,'date':d.isoformat() if d and d.tzinfo else None})
    posts.sort(key=lambda p:p['date'] or '',reverse=True)
    return {'schema':1,'blog_id':BLOG_ID,'collected_at':asof.isoformat(),
            'status':'error' if error else ('ok' if posts else 'empty'),'posts':posts[:50]}

def collect():
    try: rows=own_blog(BLOG_ID)
    except (ValueError,RuntimeError): return build([],now(),True)
    return build(rows,now())

if __name__=='__main__':
    result=collect()
    Path('docs/blog_posts.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
    print('Public blog RSS:',result['status'],'posts:',len(result['posts']))
