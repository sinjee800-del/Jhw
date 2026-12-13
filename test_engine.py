import unittest
from unittest.mock import patch
from engine import *
class TestRadar(unittest.TestCase):
    def test_rank(self):
        rows=rank(demo(),['국민연금','반도체','없는 키워드'],[])
        self.assertEqual(rows[0]['keyword'],'국민연금')
        self.assertEqual(rows[0]['recent'],3)
        self.assertEqual(rows[-1]['score'],0)
    def test_duplicate(self):
        a=rank(demo(),['국민연금'],[])[0]
        b=rank(demo(),['국민연금'],['2027 국민연금 인상'])[0]
        self.assertEqual(a['score']-b['score'],35)
    def test_dedup(self):
        x={'title':'<b>뉴스</b> 제목','link':'https://example.com/1','pubDate':'invalid'}
        self.assertEqual(len(news_items([x,x])),1)
        self.assertIsNone(news_items([x])[0]['date'])
        self.assertEqual(safe_url('javascript:alert(1)'),'')
    def test_trend(self):
        t=trend_summary([{'period':'2026-01-02','ratio':70},{'period':'2026-01-01','ratio':20}]); self.assertEqual(t['delta'],50)
    def test_hub(self):
        with patch.object(Hub,'request',return_value={'results':[]}) as call:
            Hub('x','y').trend(['환율','금리'],15,'mo')
            self.assertEqual(call.call_args.args[0],'/search-trend/v1/search')
            self.assertEqual(call.call_args.kwargs['body']['device'],'mo')
            self.assertEqual(len(call.call_args.kwargs['body']['keywordGroups']),2)
    def test_empty(self): self.assertIsNone(trend_summary([]))
if __name__=='__main__': unittest.main()
