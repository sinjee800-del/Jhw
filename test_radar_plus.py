import unittest
from datetime import timedelta
from engine import now
from pipeline import candidates_for,top_picks
from radar_plus import (discovery_queries,section,timing,collect_candidate_trends,
                        search_own_history,parse_title_archive,series_ideas,annotate)

class Fake:
    def __init__(self,fail=False):
        self.groups=[]; self.searches=[]; self.fail=fail
    def trend(self,group,days):
        self.groups.append(group)
        if self.fail: raise RuntimeError('API error')
        t=now().date()
        return {'results':[{'title':k,'data':[
            {'period':str(t-timedelta(days=2)),'ratio':30},
            {'period':str(t-timedelta(days=1)),'ratio':50}]} for k in group]}
    def search(self,kind,key,n,sort):
        self.searches.append(key)
        return {'items':[{'title':'내 공개 글','link':'https://blog.naver.com/jhw93_/1'},
                         {'title':'다른 블로그','link':'https://blog.naver.com/jhw93_fake/2'},
                         {'title':'다른 사이트','link':'https://example.org/jhw93_/1'}]}

def article(title,i,t):
    return dict(title=title,url=f'https://news{i}.example/1',host=f'news{i}.example',date=t-timedelta(minutes=1))

class PlusTests(unittest.TestCase):
    def test_queries(self):
        q=discovery_queries(['경제']+['주제'+str(i) for i in range(15)])
        self.assertLessEqual(len(q),15)
        self.assertTrue({'경제','정치','사회','기업','국제'}.issubset(q))
        self.assertEqual(discovery_queries(['금리'],False),['금리'])
    def test_title_context(self):
        t=now()
        rows=candidates_for([article('조석래 사망의혹 의료진 수사 확대',1,t),article('조석래 사망의혹 관련 의료진 수사 확대',2,t)],[],[],[],t,True)
        r=next(r for r in rows if r['keyword']=='의료진 수사 확대')
        self.assertIn('조석래',r['display_topic'])
        self.assertFalse(r['ambiguous_actor'])
        self.assertEqual(section(r),'사회')
        rows=candidates_for([article('갑 사건 의료진 수사 확대',1,t),article('을 사건 의료진 수사 확대',2,t)],[],[],[],t,True)
        r=next(r for r in rows if r['keyword']=='의료진 수사 확대')
        self.assertTrue(r['ambiguous_actor'])
        self.assertFalse(any(r['keyword']=='의료진 수사 확대' for r in top_picks(rows,asof=t)))
    def test_sections(self):
        for k,group in [('국회 법안 통과','정치'),('의료진 수사 확대','사회'),('한국은행 금리 인하','경제'),('반도체 투자 확대','기업·산업'),('미국 기준금리 동결','해외')]:
            self.assertEqual(section({'keyword':k}),group)
    def test_trends(self):
        t=now(); rows=[{'keyword':'주제'+str(i)} for i in range(20)]
        f=Fake(); r,e=collect_candidate_trends(f,rows,t)
        self.assertEqual([len(x) for x in f.groups],[5,5])
        self.assertEqual(len(r),10)
        self.assertEqual(r['주제0']['label'],'상승 신호')
        self.assertEqual(r['주제5']['batch'],2)
        self.assertFalse(e)
        r,e=collect_candidate_trends(Fake(True),rows,t)
        self.assertFalse(r); self.assertEqual(len(e),2)
    def test_timing(self):
        t=now(); r={'keyword':'등록금 인상','articles':[article('대학 등록금 인상',1,t),article('대학 등록금 인상 검토',2,t)],'hosts':2}
        self.assertEqual(timing(r,t)[0],'최신 보도 우선')
        self.assertEqual(timing(dict(r,duplicate=['기존 글']),t)[0],'후속 검토')
        self.assertEqual(annotate(r,t)['section'],'경제')
    def test_archive_history(self):
        self.assertEqual(parse_title_archive('title,views\n"바코드, 이야기",42\n대학 등록금 인상,50'),['바코드, 이야기','대학 등록금 인상'])
        self.assertEqual(parse_title_archive('바코드\n바코드\nQR 코드'),['바코드','QR 코드'])
        f=Fake(); posts,used,errors=search_own_history(f,'jhw93_',[{'keyword':'주제'+str(i)} for i in range(20)])
        self.assertEqual(len(used),5)
        self.assertEqual(len(posts),1)
        self.assertEqual(posts[0]['title'],'내 공개 글')
        self.assertFalse(errors)
        with self.assertRaises(ValueError): parse_title_archive('\n'.join('제목'+str(i) for i in range(1001)))
    def test_series(self):
        ideas=series_ideas('세상을 바꾼 발명',['바코드는 누가 발명했을까?'])
        self.assertTrue(ideas[0]['related'])
        self.assertFalse(ideas[1]['related'])

if __name__=='__main__': unittest.main()
