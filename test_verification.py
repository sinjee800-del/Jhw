import unittest
from datetime import datetime,timedelta,timezone
from verification import source_type,audit,worksheet,CHECKS
class VerificationTests(unittest.TestCase):
    def test_domains(self):
        self.assertEqual(source_type('https://www.bok.or.kr/notice')[0],'공식기관 도메인 후보')
        self.assertEqual(source_type('https://bok.or.kr.evil.example/x')[0],'기타 출처 (직접 확인)')
        self.assertEqual(source_type('https://bok.or.kr@evil.example/x')[0],'링크 미확인')
        self.assertEqual(source_type('http://www.bok.or.kr/x')[0],'HTTPS 확인 필요')
    def test_dates(self):
        t=datetime(2026,12,13,tzinfo=timezone.utc)
        a={'title':'보도자료','url':'https://www.bok.or.kr/x','date':t+timedelta(hours=1)}
        self.assertIn('확인 필요',audit([a,a],t)[0]['date_label'])
        self.assertEqual(len(audit([a,a],t)),1)
        self.assertEqual(audit([a],t,True)[0]['kind'],'가상 예제')
    def test_worksheet(self):
        s=worksheet('금리','',[],{},4,[{'title':'내 글','url':'https://blog.naver.com/jhw93_/123'},{'title':'다른 글','url':'https://blog.naver.com/other/123'}])
        self.assertEqual(s.count('### CHAPTER '),4)
        self.assertIn('내 글',s)
        self.assertNotIn('다른 글',s)
        self.assertIn('발행본 아님',s)
        self.assertIn('0/5',s)
        self.assertIn('가로형/Markdown 표 대신 세로형',s)
        self.assertIn('독창적인 구도',s)
    def test_chapters(self):
        s=worksheet('금리','확인 메모',[],{x:True for x in CHECKS},10)
        self.assertEqual(s.count('### CHAPTER '),10)
        self.assertIn('5/5',s)
        self.assertIn('CHAPTER 15',worksheet('금리','',[],{},15))
        self.assertIn('CHAPTER 03',worksheet('금리','',[],{},3))
        with self.assertRaises(ValueError): worksheet('금리','',[],{},16)
if __name__=='__main__': unittest.main()
