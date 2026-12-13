import unittest
from competition import analyze_titles, gap_prompt
class CompetitionTests(unittest.TestCase):
    def test_empty(self):
        self.assertEqual(analyze_titles([])['unseen'],[])
    def test_coverage(self):
        r=analyze_titles(['국민연금 인상 이유','국민연금 인상 이유!','국민연금 월급 비교'])
        self.assertEqual(len(r['titles']),2)
        self.assertEqual(r['counts']['원인·배경'],1)
        self.assertEqual(r['counts']['생활 영향'],1)
        self.assertIn('일정·시행',r['unseen'])
        self.assertIn('본문 누락을 단정할 수 없으니',gap_prompt('국민연금',r))
    def test_cap(self):
        self.assertEqual(len(analyze_titles([f'글 {i}' for i in range(200)])['titles']),100)
if __name__=='__main__': unittest.main()
