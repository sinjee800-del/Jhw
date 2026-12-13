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
    if chapters not in (4,6,8,10): raise ValueError('챕터 수는 4, 6, 8, 10 중 선택')
    topic=topic.strip()
    if not topic: raise ValueError('주제를 입력하세요.')
    title_options=titles(topic)
    outline={4:(0,1,5,9),6:(0,1,2,5,7,9),8:(0,1,2,3,4,5,7,9),10:tuple(range(10))}[chapters]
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
    for i,index in enumerate(outline,1):
        out.extend([f'### CHAPTER {i:02d}. {OUTLINE[index]}','[확인된 근거에 맞춰 해요체로 작성. 해당하지 않으면 생략 또는 변경.]',
                    f'이미지 {i:02d}: 챕터 제목과 확인된 핵심 자료, 출처·기준일 표기.'])
    out+=['','## 대표이미지','MARKET INSIGHT · 네이비/골드/화이트 · '+topic+' · 모바일에서 읽기 쉬운 짧은 문구',
          '','## 관련 기존 글 후보 (내용 확인 후 링크)']
    out.extend(f"- {p['title']} | {p['url']}" for p in related if is_own_link(p.get('url',''),blog_id))
    out+=['','## 발행 전 확인']+[f"- [{'x' if checks.get(x) else ' '}] {x}" for x in CHECKS]
    out+=['','## 작성 지시','확인된 사실만 사용하고 미확인 자료는 명시해. 공식 원문 및 발표일을 교차 확인하고 독자에게 필요한 비교표·Q&A·해시태그를 작성해. 출처에 없는 수치나 검색량을 만들지 마. 원문을 확인하지 못했다면 발행용 문장 대신 확인 필요로 표시해.']
    return '\n'.join(out)
