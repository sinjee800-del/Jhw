import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from blog_snapshot import post_url, build, collect
class BlogSnapshotTests(unittest.TestCase):
    def test_urls(self):
        url='https://blog.naver.com/jhw93_/123'
        self.assertEqual(post_url('https://m.blog.naver.com/jhw93_/123?x=1'),url)
        self.assertEqual(post_url('https://blog.naver.com/PostView.naver?blogId=jhw93_&logNo=123'),url)
        for bad in ['https://blog.naver.com/other/123','https://blog.naver.com.evil.org/jhw93_/123','https://blog.naver.com/jhw93_/abc','javascript:alert(1)']:
            self.assertEqual(post_url(bad),'')
    def test_metadata(self):
        t=datetime.now(timezone.utc)
        row={'title':'금리','url':'https://blog.naver.com/jhw93_/123','date':t,'body':'not exported'}
        data=build([row,row,{**row,'url':'https://blog.naver.com/other/123'}],t)
        self.assertEqual(len(data['posts']),1)
        self.assertEqual(data['status'],'ok')
        self.assertNotIn('body',data['posts'][0])
    def test_error(self):
        with patch('blog_snapshot.own_blog',side_effect=RuntimeError):
            self.assertEqual(collect()['status'],'error')
if __name__=='__main__': unittest.main()
