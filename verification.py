"""Source metadata review and editorial worksheet; never asserts factual verification."""
from urllib.parse import urlsplit
from engine import normalize, safe_url, now
from editorial import titles, is_own_link
OFFICIAL={
    'rba.gov.au':'호주 중앙은행 (Reserve Bank of Australia)',
    'census.gov':'미국 인구조사국',
    'boj.or.jp':'일본은행',
    'bankofengland.co.uk':'영란은행',
    'bankofcanada.ca':'캐나다 중앙은행',
    'moel.go.kr':'고용노동부',
    'bok.or.kr':'한국은행',
    'federalreserve.gov':'미국 연준',
    'bls.gov':'미국 노동통계국',
    'bea.gov':'미국 경제분석국',
    'ecb.europa.eu':'유럽중앙은행',
    'moef.go.kr':'기획재정부',
    'kostat.go.kr':'통계청',
    'nps.or.kr':'국민연금공단',
    'mohw.go.kr':'보건복지부',
    'law.go.kr':'국가법령정보센터',
    'dart.fss.or.kr':'전자공시시스템',
}
CHECKS=('원문을 직접 읽고 핵심 주장과 대조','기사 발행일과 실제 사건·시행일 구분','숫자 단위·기간·비교 기준 확인','사실·추정·의혹·전망 구분','기존 게시물과 중복 및 새 정보 확인')
OUTLINE=('무슨 일이 있었나요?','핵심 숫자와 기준일','왜 주목받고 있나요?','이전과 달라진 점','대상과 적용 조건','경제와 생활에 미치는 영향','앞으로 확인할 일정','주의할 점과 불확실성','자주 묻는 질문','핵심 정리와 공식 출처')
def source_type(url):
    try:
        if not safe_url(url): return '링크 미확인',''
        p=urlsplit(url)
        host=(p.hostname or '').rstrip('.').lower()
        if p.scheme!='https': return 'HTTPS 확인 필요',host
        for domain,agency in OFFICIAL.items():
            if host==domain or host.endswith('.'+domain): return '공식기관 도메인 후보',agency
        return '기타 출처 (직접 확인)',host
    except (ValueError,TypeError,AttributeError): return '링크 미확인',''
def audit(articles,asof=None,demo=False):
    asof=asof or now(); result=[]; seen=set()
    for a in articles:
        title=str(a.get('title','')).strip(); url=a.get('url') or ''
        key=(normalize(title),url)
        if key in seen or not title: continue
        seen.add(key)
        kind,agency=source_type(url)
        d=a.get('date')
        if not d or d.tzinfo is None: date_label='시각 미확인'
        elif d>asof: date_label='수집 시각 이후 — 확인 필요'
        elif (asof-d).total_seconds()>48*3600: date_label='48시간 이전'
        else: date_label='최근 48시간 표본'
        result.append(dict(title=title,url=url,date=d,kind='가상 예제' if demo else kind,agency=agency,date_label=date_label))
    return result
def worksheet(topic, facts, sources, checks, chapters=10, related=(), blog_id='jhw93_'):
    if chapters not in range(3,16): raise ValueError('챕터 수는 3~15 중 선택')
    topic=topic.strip()
    if not topic: raise ValueError('주제를 입력하세요.')
    title_options=titles(topic)
    outline={4:(0,1,5,9),6:(0,1,2,5,7,9),8:(0,1,2,3,4,5,7,9),10:tuple(range(10))}.get(chapters)
    if outline is None:
        headings = [f'주제에 맞는 실제 소제목 {i:02d} (검증 후 확정)' for i in range(1,chapters+1)]
    else:
        headings = [OUTLINE[index] for index in outline]
    out=['# 마켓 인사이트 원고 작업지 (발행본 아님)', '', '주제: '+topic,
         '확인 상태: 사용자 체크 '+str(sum(bool(checks.get(x)) for x in CHECKS))+'/'+str(len(CHECKS))+' (자동 사실 검증 아님)','',
         '## 제목 후보']+[f'- {k}: {v}' for k,v in title_options.items()]
    out+=['','## 사용자 입력 사실 메모 (원문 대조 필요)',facts.strip() or '입력된 확인 메모 없음 — 사실·수치 생성 금지','',
          '## 출처 후보 (제목·주소 기준, 원문 미검증)']
    for a in sources[:12]:
        d=a.get('date')
        out.append(f"- {a['title']} | {a['kind']} | {d.isoformat() if d else '시각 미확인'} | {a['url']}")
    if not sources: out.append('- 원문 후보 없음')
    out+=['','## 원고 구성']
    for i,heading in enumerate(headings,1):
        out.extend([f'### CHAPTER {i:02d}. {heading}','[확인된 근거에 맞춰 해요체로 작성. 해당하지 않으면 생략 또는 변경.]',
                    f'이미지 {i:02d}: 챕터 제목과 확인된 핵심 자료, 출처·기준일 표기.'])
    out+=['','## 대표이미지','MARKET INSIGHT · 네이비/골드/화이트 · '+topic+' · 모바일에서 읽기 쉬운 짧은 문구',
          '','## 관련 기존 글 후보 (내용 확인 후 링크)']
    out.extend(f"- {p['title']} | {p['url']}" for p in related if is_own_link(p.get('url',''),blog_id))
    out+=['','## 발행 전 확인']+[f"- [{'x' if checks.get(x) else ' '}] {x}" for x in CHECKS]
    out+=['','## 시리즈별 작성 지시','경제 한입은 아침·점심·저녁별 3~5챕터, 약 3분, 신규 사실 중심으로 중복 방지. 기업의 비밀·세계경제의 비밀은 사실 기반 다큐형 10~15챕터로 역사·전환점·현재·한국 영향·미래를 연결한다. 실제 근거에 맞춰 소제목을 확정하고 분량을 억지로 늘리지 않는다.','', '## 작성 지시','확인된 사실만 사용하고 미확인 자료는 명시해. 공식 원문 및 발표일을 교차 확인하고 독자에게 필요한 세로형 비교 정리·Q&A·해시태그를 작성해. 네이버 모바일에 바로 복사·붙여넣기 가능한 완성 원고를 제공한다. 본문은 가로형/Markdown 표 대신 세로형 항목(📌 구분, ▪ 항목), 짧은 문단, ━━━━━━━━━━━━━━ 구분선, CHAPTER 01부터 순서대로 붙인 질문형 제목으로 정리한다. 비교표·그래프는 별도 이미지로 제작하고 본문에도 핵심 수치와 기준일을 텍스트로 남긴다. 출처 원문 링크와 해시태그는 하단에 복사하기 쉽게 배치한다. MARKET INSIGHT 네이비·골드·화이트 브랜드를 유지하되 주제별 독창적인 구도와 정보 시각화를 설계한다. 경제·금융은 경제 매거진과 그래프, 사회 사건은 절제된 탐사보도 편집 디자인, 기업·산업은 기술·공급망 도식, 정책·세금은 생활형 안내 카드, 인물은 스토리텔링, 국제경제는 지도·비교 도식을 활용한다. 동일한 배경에 제목만 바꾸거나 상투적인 장식을 반복하지 않는다. 대표이미지는 모바일에서 읽히는 짧은 핵심 문구와 사실에 근거한 호기심을 유발하되 과장하지 않는다. 각 챕터는 독립 이미지 1장씩, CHAPTER 01 형식의 두 자리 번호와 실제 한글 소제목 및 MARKET INSIGHT 로고를 명확하게 표시한다. 챕터별 핵심 수치·비교·흐름·Q&A 등 서로 다른 시각적 정보에 집중하고 콜라주로 합치지 않는다. 이미지의 날짜·숫자·단위·출처·연락처는 직접 확인한 것만 넣고 가짜 증거물·수사기록·공식 문서·현장 사진을 만들지 않는다. 실제 인물이나 사건의 설명용 생성 이미지는 실제 사진과 혼동되지 않게 표시한다. 수사 중인 사건은 혐의와 유죄를 구분하고 피해자 존중 및 개인정보 보호를 우선한다. 타 블로그의 이미지·워터마크·본문은 무단 복제하지 않는다. 실제 결과의 한글 오탈자·숫자·날짜·출처·챕터 번호·누락을 확인하고 오류가 있으면 해당 장만 수정한다. 이미지 생성이 지원되지 않으면 기획만 제공하고 실제 생성·검수 완료라고 하지 않는다. 출처에 없는 수치나 검색량을 만들지 마. 원문을 확인하지 못했다면 발행용 문장 대신 확인 필요로 표시해.']
    return '\n'.join(out)
