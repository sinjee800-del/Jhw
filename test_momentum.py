import unittest
from datetime import datetime,timedelta,timezone
from momentum import signals
class MomentumTests(unittest.TestCase):
    def setUp(self): self.t=datetime(2026,12,13,12,tzinfo=timezone.utc)
    def a(self,h,i): return {'title':f'news {i}','date':self.t-timedelta(hours=h),'host':'example.org'}
    def row(self,*articles): return {'keyword':'금리','articles':articles,'duplicate':[]}
    def test_boundary(self):
        r=signals([self.row(self.a(0,1),self.a(5,2),self.a(6,3),self.a(12,4),self.a(-1,5))],self.t)[0]
        self.assertEqual((r['current'],r['previous'],r['delta']),(2,1,1))
        self.assertEqual(r['change_pct'],100)
    def test_zero(self):
        r=signals([self.row(self.a(1,1),self.a(2,2))],self.t)[0]
        self.assertEqual(r['label'],'최근 등장 후보')
        self.assertIsNone(r['change_pct'])
    def test_duplicate(self):
        a=self.a(1,1)
        r=signals([self.row(a,a)],self.t)[0]
        self.assertEqual(r['current'],1)
        self.assertEqual(r['label'],'소폭 증가')
    def test_growth(self):
        r=signals([self.row(self.a(1,1),self.a(2,2),self.a(3,3),self.a(7,4))],self.t)[0]
        self.assertEqual(r['label'],'증가 신호')
    def test_no_data(self): self.assertEqual(signals([self.row(self.a(20,1))],self.t),[])
if __name__=='__main__': unittest.main()
