import unittest
from recommend import affinity, recommendations, category, brief
def row(k,score,duplicate=None,total=3):
    return dict(keyword=k,score=score,total=total,recent=2,duplicate=duplicate or [],articles=[])
class RecommendTests(unittest.TestCase):
    def test_no_data(self):
        r=recommendations([row('환율',72),row('금리',80)])
        self.assertEqual([x['priority'] for x in r],[80,72])
    def test_traffic(self):
        r=recommendations([row('국민연금',72),row('금리',80)],[('국민연금 인상',100)])
        self.assertEqual(r[0]['keyword'],'국민연금')
        self.assertEqual(r[0]['affinity'],20)
        self.assertEqual(r[0]['priority'],78)
    def test_duplicates(self):
        rows=[row('국민연금',70,['기존 국민연금 글']),row('금리',60)]
        self.assertEqual(len(recommendations(rows)),1)
        r=recommendations(rows,[('국민연금',100)],False)
        self.assertEqual(next(x for x in r if x['keyword']=='국민연금')['affinity'],0)
    def test_no_recent(self):
        self.assertEqual(recommendations([row('환율',90,total=0)]),[])
    def test_categories(self):
        self.assertEqual(category('국민연금 인상'),'생활경제')
        self.assertEqual(category('GPU 수요'),'산업·기업')
        self.assertEqual(category('대학 등록금 인상'),'생활경제')
        self.assertEqual(category('한국은행 지방 이전 반발'),'고용·정책')
        self.assertEqual(category('공공기관 이전'),'고용·정책')
        r=dict(row('이전 반발',50),source_title='한국은행 지방 이전 반발')
        self.assertEqual(recommendations([r])[0]['category'],'고용·정책')
    def test_brief(self):
        r=recommendations([row('환율',60)])[0]
        self.assertIn('조회수 예측 아님',brief(r))
if __name__=='__main__': unittest.main()
