"""Render actual app in demo mode without external network or secrets."""
from streamlit.testing.v1 import AppTest
at=AppTest.from_file('app.py',default_timeout=20).run()
assert not at.exception, str(at.exception)
at.radio(key='data_mode').set_value('예제 데이터').run()
at.button(key='quick_collect').click().run()
assert not at.exception, str(at.exception)
assert any('오늘의 추천 글감' in x.value for x in at.subheader)
assert any('출처 확인 및 작업지' in x.value for x in at.subheader)
at.radio(key='workspace_mode').set_value('상세 분석 도구').run()
assert not at.exception, str(at.exception)
assert any('블로그 성과 분석' in x.value for x in at.subheader)
print('Streamlit demo quick and detailed workspace smoke checks passed.')
