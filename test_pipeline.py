import unittest
from engine import now,demo
from pipeline import candidates_for,top_picks,work_packet
class PipelineTests(unittest.TestCase):
    def test_demo(self):
        items=demo(); t=now()
        rows=candidates_for(items,['국민연금','반도체','환율'],[],[],t)
        picks=top_picks(rows,[],t)
        self.assertTrue(picks)
        self.assertLessEqual(len(picks),5)
        self.assertEqual(len({p['keyword'] for p in picks}),len(picks))
        packet=work_packet(picks[0],t,chapters=4,demo=True)
        self.assertIn('가상 예제',packet)
        self.assertIn('발행본이 아닌',packet)
        self.assertNotIn('https://example.',packet)
        self.assertEqual(packet.count('### CHAPTER '),4)
    def test_same_evidence(self):
        t=now(); a={'title':'금리 환율','url':'https://example.org/1','date':t,'host':'example.org'}
        rows=[dict(keyword=k,score=80,total=1,recent=1,duplicate=[],articles=[a]) for k in ['금리','환율']]
        self.assertEqual(len(top_picks(rows,asof=t)),1)
    def test_exclude_duplicate(self):
        t=now(); a={'title':'금리','url':'https://example.org/1','date':t,'host':'example.org'}
        rows=candidates_for([a],['금리'],['금리 전망'],[],t)
        self.assertTrue(rows[0]['duplicate'])
        self.assertEqual(top_picks(rows,asof=t),[])
if __name__=='__main__': unittest.main()
