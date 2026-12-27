import unittest
from datetime import timedelta
from email.utils import format_datetime
from advisor import parse_advisor, collect_advisor, relevant
from engine import now

class Stub:
    def __init__(self, fail_trend=False, fail_news=False):
        self.queries=[]; self.groups=[]; self.fail_trend=fail_trend; self.fail_news=fail_news
    def search(self,kind,q,n):
        self.queries.append((kind,q,n))
        if self.fail_news: raise RuntimeError('failure')
        t=now()-timedelta(hours=1)
        return {'items':[
            {'title':q+' 발표','link':'https://a.example/'+str(len(self.queries)),'pubDate':format_datetime(t)},
            {'title':q+' 검토','link':'https://b.example/'+str(len(self.queries)),'pubDate':format_datetime(t)},
            {'title':'무관 기사','link':'https://c.example/no','pubDate':format_datetime(t)},
        ]}
    def trend(self,group,days,device):
        self.groups.append((group,days,device))
        if self.fail_trend: raise RuntimeError('failure')
        return {'results':[{'title':k,'data':[{'period':'2026-12-25','ratio':20},{'period':'2026-12-26','ratio':40}]} for k in group]}

class AdvisorTests(unittest.TestCase):
    def test_paste(self):
        self.assertEqual(parse_advisor('주제별 인기유입검색어\n1위 대학 등록금 인상 ▲ 13\n2. 2027년 국민연금 인상 NEW\n대학등록금인상\nnew\n3위 한국은행 이전'),['대학 등록금 인상','2027년 국민연금 인상','한국은행 이전'])
        self.assertEqual(parse_advisor('2027년 정책\nHBM4\n3.5% 금리\n신규 채용'),['2027년 정책','HBM4','3.5% 금리','신규 채용'])
        for value in ('', 'new\n1위', '\n'.join('검색어'+str(i) for i in range(11))):
            with self.assertRaises(ValueError): parse_advisor(value)
    def test_match(self):
        self.assertFalse(relevant('AI','chain 상승'))
        self.assertTrue(relevant('AI','AI 산업 투자'))
        self.assertTrue(relevant('대학 등록금 인상','등록금 인상 대학 발표'))
        self.assertFalse(relevant('2027년 국민연금','2026년 국민연금 발표'))
    def test_collect(self):
        client=Stub()
        keys=['공공기관 이전','대학 등록금 인상','한국은행 지방 이전','삼성전자 투자','청년 월세 지원','농축협 지원금 지급']
        old=[{'title':'2차 공공기관 지방이전 총정리','url':'https://blog.naver.com/jhw93_/1'}]
        got=collect_advisor(client,keys,[],old,days=7,mobile=True)
        self.assertEqual(len(client.queries),6)
        self.assertEqual([len(x[0]) for x in client.groups],[5,1])
        self.assertTrue(all(x[2]=='mo' for x in client.groups))
        self.assertEqual(got['trends'][keys[-1]]['batch'],2)
        self.assertEqual(got['total'],12)
        self.assertTrue(got['picks'])
        self.assertTrue(any('공공기관' in r['keyword'] for r in got['followups']))
        self.assertFalse(any('공공기관' in r['keyword'] for r in got['picks']))
        self.assertTrue(all(r['advisor_keywords'] for r in got['picks']))
    def test_partial_and_all_failure(self):
        got=collect_advisor(Stub(fail_trend=True),['대학 등록금 인상'],[],[])
        self.assertTrue(got['errors']); self.assertTrue(got['picks']); self.assertFalse(got['trends'])
        got=collect_advisor(Stub(fail_news=True),['대학 등록금 인상'],[],[])
        self.assertTrue(got['errors']); self.assertFalse(got['picks']); self.assertTrue(got['trends'])
        self.assertEqual(got['status']['대학 등록금 인상'],'뉴스 조회 실패')

if __name__=='__main__': unittest.main()
