import unittest
from datetime import datetime,timedelta,timezone
from history import merge,point
class HistoryTests(unittest.TestCase):
    def setUp(self): self.t=datetime(2026,12,13,12,tzinfo=timezone.utc)
    def snap(self,t,score=30):
        return {'schema':1,'collected_at':t.isoformat(),'sample_size':10,'sources':{'agency':10},'errors':[],
                'candidates':[{'keyword':'금리','score':score,'recent':2,'total':3,'articles':[{'title':'private test'}]}]}
    def test_merge(self):
        h=merge({},self.snap(self.t))
        h=merge(h,self.snap(self.t+timedelta(minutes=30),40))
        self.assertEqual(len(h['points']),1)
        self.assertEqual(h['points'][0]['keywords']['금리']['score'],40)
        h=merge(h,self.snap(self.t+timedelta(hours=1)))
        self.assertEqual(len(h['points']),2)
        self.assertNotIn('articles',str(h))
    def test_old(self):
        h=merge({},self.snap(self.t-timedelta(days=8)))
        self.assertEqual(len(merge(h,self.snap(self.t))['points']),1)
    def test_empty(self):
        s=self.snap(self.t);s['sample_size']=0
        with self.assertRaises(ValueError): point(s)
    def test_partial(self):
        s=self.snap(self.t);s['errors']=['feed error']
        self.assertTrue(point(s)['partial'])
if __name__=='__main__': unittest.main()
