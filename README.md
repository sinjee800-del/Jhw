# MARKET INSIGHT — 키워드 레이더 V1.7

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
python -m unittest discover -v
```

## 한계
기획 점수는 실제 검색량이나 통합검색 순위가 아닙니다. 데이터랩은 상대 지수입니다. 직접 입력한 제목 및 공개 블로그 RSS에 포함된 최근 글 제목으로 중복 의심을 확인합니다. 전체 과거 글이나 본문은 검사하지 않습니다. 크리에이터 어드바이저 로그인 통계, 자동 발행은 지원하지 않습니다. 시간별 공개 RSS 수집은 GitHub Actions 설정으로 제공되며 실행 상태는 별도 확인해야 합니다. 예제 뉴스는 가상입니다. 실제 API는 인증키가 없어 실연동 미검증 상태입니다.
공식 문서:
- https://api.ncloud-docs.com/docs/naver-api-hub-search-news
- https://api.ncloud-docs.com/docs/naver-api-hub-search-blog
- https://api.ncloud-docs.com/docs/naver-api-hub-search-trend

## API 없이 사용하기 (V1.1)
사이드바에서 공공기관 RSS를 선택하고 이슈 후보 발굴을 누르면 한국은행 보도자료·주간보도계획, 연준 보도자료, 미국 노동통계국 지표의 제목·날짜·원문 링크를 조회합니다. RSS 표본은 언론 전체 뉴스나 검색량을 뜻하지 않습니다. 날짜가 없거나 오래된 발표는 최신 키워드 점수에서 제외됩니다. 외부 피드 장애는 화면에 표시합니다. 실제 Streamlit 서버에서 피드 접속은 배포 후 검증해야 합니다.
- https://www.bok.or.kr/static/view/popup/rss_popup.html
- https://www.federalreserve.gov/feeds/feeds.htm
- https://www.bls.gov/feed/

## V1.2 추가 기능
- ECB 주요 발표 및 통계, 미국 BEA GDP·소비 RSS 추가. 공식 주소 확인, 실제 서버 수집 미검증.
- 네이버 블로그 공개 RSS의 최근 글 제목 및 자기 블로그 링크를 확인하여 중복 후보를 표시합니다. RSS 실패 시 수동 입력을 사용하세요.
- 금리·물가·고용·GDP 등 영문 경제 발표를 한국어 주제에 연결합니다.
- 검색형·홈피드형·통합형 제목 템플릿 및 후보 순위 CSV 다운로드.
- 출처: https://www.ecb.europa.eu/home/html/rss.en.html / https://www.bea.gov/resources/for-developers / https://developers.naver.com/notice/article/27228
- 새 회귀 테스트를 추가했으나 실행 및 Streamlit 배포 검증은 아직 수행하지 않았습니다.

## V1.3 시간별 수집 및 검증
- GitHub Actions: https://github.com/sinjee800-del/Jhw/actions
- main 변경 시 Python 구문 검사와 unittest 실행을 요청합니다. 매시간 17분 예약 실행 및 수동 실행 시 공개기관 RSS 스냅샷을 생성합니다. 실행은 GitHub 서비스 상황에 따라 늦거나 누락될 수 있습니다.
- 결과는 public-rss-snapshot 아티팩트로 7일간 보관하도록 설정했습니다. 다운로드 후 snapshot.json을 앱의 ⑤ 메뉴에서 불러오세요. 인증키, 개인 블로그 통계, 비공개 정보는 수집하지 않습니다.
- 로컬 수집: python snapshot.py --output snapshot.json
- Actions 설정과 코드는 등록했지만 실제 실행 및 배포 결과는 확인 전입니다.

## V1.4 블로그 성과 분석
- 앱 ⑥ 메뉴에서 일별 조회수, 방문 횟수, 선택 검색 방문수와 유입 검색어 CSV 양식을 다운로드합니다. 직접 CSV 텍스트를 입력할 수도 있습니다.
- 완료된 일별 집계 기준으로 방문당 조회수, 검색 방문 비율, 평일/주말 평균 및 전일 대비 변화율을 계산합니다. 검색 방문 비율은 값이 있는 날짜만 사용합니다. 집계일 공백이나 0 분모는 변화율을 계산하지 않습니다.
- 검색어별 입력 유입 횟수를 합산해 상위 검색어와 후속 소재 기획 요청문을 제공합니다. 네이버 전체 검색량이나 실제 순위가 아닙니다.
- 개인 통계는 앱 세션에서 처리되며 공개 GitHub 저장소 및 RSS 자동 수집에는 저장하지 않습니다. 민감한 정보는 공개 앱에 입력하지 마세요. 크리에이터 어드바이저 직접 연결은 미지원입니다.
- 회귀 테스트: python -m unittest discover -v. 실제 웹 배포 및 라이브 입력 검증은 별도입니다.

## V1.5 맞춤형 추천
- ① 이슈 후보 발굴 후 ⑥ 유입 검색어를 입력하면 ⑦ 맞춤 추천에서 최근 기사 기획점수와 유입 검색어 일치도를 결합합니다. 기본은 기획점수, 유효한 유입 자료가 있으면 기획점수 80% + 일치 가점 최대 20점입니다. 이는 편집용 규칙이며 조회수 예측이나 검색량 순위가 아닙니다.
- 중복 의심 후보 제외, 경제 분야 분류, 상위 5개 글감과 기사 링크·검증 요청문 다운로드를 지원합니다. 유입 통계는 세션에서만 사용합니다.

## V1.6 경쟁 글 제목 분석
- ⑧에서 경쟁 글 제목을 직접 입력하거나 ④ 네이버 API 검색 표본을 불러와 중복 제거 후 8개 관점별 표현 빈도를 비교합니다.
- 제목에서 나타나지 않은 관점과 검증 요청문을 제공합니다. 본문 누락, 실제 검색 순위, 검색량, 경쟁 난이도를 추정하지 않습니다. 수동 입력 모드는 API 없이 이용할 수 있습니다.

## V1.7 뉴스 증가 신호
- ⑨에서 동일 수집 표본을 대상으로 최근 3/6/12시간과 직전 동일 길이 시간대를 비교합니다. 기준 시각은 수집 시각입니다.
- 최근 2건 이상 및 직전 0건은 최근 등장 후보, 최근 3건 이상 및 직전 대비 2배 이상이고 차이 2건 이상은 증가 신호로 표시합니다. 이전 표본이 0건이면 백분율은 계산하지 않습니다.
- 중복 의심 제외, 증가 후보 필터, 출처 도메인 수, 원문 링크를 표시합니다. 실제 검색량 급상승이나 사건 최초 발생을 입증하지 않으며 표본 누락 가능성이 있습니다. 자동 수집 스냅샷과 별도로 앱에서 직접 수집한 표본을 비교합니다.
