"""Title-only editorial coverage checks; no search rank or SEO difficulty estimates."""
from engine import normalize, lines
ANGLES={
    '원인·배경':('이유','원인','배경','왜'),
    '수치·비교':('비교','얼마','수치','금액','통계','그래프'),
    '일정·시행':('일정','시행','언제','날짜','기간','시점'),
    '대상·조건':('대상','자격','조건','기준','신청'),
    '생활 영향':('월급','부담','생활','영향','가계','직장인'),
    '공식 근거':('공식','보도자료','법령','공시','통계청'),
    '전망·위험':('전망','위험','변수','주의','리스크'),
    '질문·실천':('방법','확인','체크','Q&A','주의사항'),
}
def analyze_titles(values):
    unique={}
    for value in values:
        t=str(value).strip()[:500]
        key=normalize(t)
        if key and key not in unique: unique[key]=t
        if len(unique)>=100: break
    titles=list(unique.values())
    hits={}
    for label, terms in ANGLES.items():
        hits[label]=[t for t in titles if any(normalize(term) in normalize(t) for term in terms)]
    return {'titles':titles,'counts':{k:len(v) for k,v in hits.items()},'hits':hits,
            'unseen':[k for k,v in hits.items() if not v] if titles else []}

def gap_prompt(keyword,report):
    if not report['titles']: return ''
    gaps=', '.join(report['unseen']) or '제목에서 모든 범주가 관찰됨'
    return f'{keyword} 블로그 글 차별화 기획. 입력 경쟁 제목 {len(report["titles"])}개에서 드러나지 않은 관점: {gaps}. 제목만으로 본문 누락을 단정할 수 없으니 실제 원문과 공식 자료를 확인하고 독자에게 유용한 새 관점을 제안해. 검색 순위나 경쟁 난이도를 추정하지 마.'
