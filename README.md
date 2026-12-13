# MARKET INSIGHT — 키워드 레이더 V1.1

## 웹 배포
1. https://share.streamlit.io 에서 GitHub 계정으로 로그인합니다.
2. Create app → GitHub 배포를 선택합니다.
3. Repository: sinjee800-del/Jhw, Branch: main, Main file path: app.py
4. Deploy를 누릅니다. 예제 모드는 API 키 없이 실행됩니다.
5. 실제 API 연결 전 앱 접근 권한을 비공개로 설정하거나 인증을 적용하세요. 이 저장소는 공개되어 있습니다.

## 네이버 연결
NAVER API HUB 안내: https://guide.ncloud-docs.com/docs/apihub-use
검색 및 검색어 트렌드 API 신청 후 Streamlit 앱의 Secrets에 두 값을 저장합니다.
```toml
NAVER_CLIENT_ID = "실제 Client ID"
NAVER_CLIENT_SECRET = "실제 Client Secret"
```
실제 인증키는 GitHub 및 채팅에 올리지 마세요.

## 로컬 실행
```sh
python -m pip install -r requirements.txt
python -m streamlit run app.py
python -m unittest -v test_engine.py
```

## 한계
기획 점수는 실제 검색량이나 통합검색 순위가 아닙니다. 데이터랩은 상대 지수입니다. 기존 발행 제목을 직접 입력해야 중복 의심을 확인할 수 있습니다. 크리에이터 어드바이저 로그인 통계, 자동 발행 및 시간별 자동 수집은 지원하지 않습니다. 예제 뉴스는 가상입니다. 실제 API는 인증키가 없어 실연동 미검증 상태입니다.
공식 문서:
- https://api.ncloud-docs.com/docs/naver-api-hub-search-news
- https://api.ncloud-docs.com/docs/naver-api-hub-search-blog
- https://api.ncloud-docs.com/docs/naver-api-hub-search-trend

## API 없이 사용하기 (V1.1)
사이드바에서 공공기관 RSS를 선택하고 이슈 후보 발굴을 누르면 한국은행 보도자료·주간보도계획, 연준 보도자료, 미국 노동통계국 지표의 제목·날짜·원문 링크를 조회합니다. RSS 표본은 언론 전체 뉴스나 검색량을 뜻하지 않습니다. 날짜가 없거나 오래된 발표는 최신 키워드 점수에서 제외됩니다. 외부 피드 장애는 화면에 표시합니다. 실제 Streamlit 서버에서 피드 접속은 배포 후 검증해야 합니다.
- https://www.bok.or.kr/static/view/popup/rss_popup.html
- https://www.federalreserve.gov/feeds/feeds.htm
- https://www.bls.gov/feed/
