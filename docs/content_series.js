/* Editorial ideas and local title matching, not search volume or ranking estimates. */
'use strict';
(function(root){
 const SERIES=[
  {name:'숫자로 보는 현실',topic:'직장인 월급',angles:['실수령액 계산 기준','생활비 항목별 비교','소득별 저축 가능 금액','연도별 공제 항목 변화']},
  {name:'직업과 연봉의 세계',topic:'자동차 생산직',angles:['실제 업무와 근무 형태','지원 자격과 채용 절차','임금과 수당 확인 방법','직무별 필요한 자격증']},
  {name:'기업의 수익 구조',topic:'기업 수익 구조',angles:['사업 부문별 매출','비용과 이익의 차이','경쟁 기업 비교','최근 공시와 위험 요인']},
  {name:'10년 후 대한민국',topic:'인구 변화',angles:['공식 인구 전망과 가정','고용과 산업 변화','지역별 영향','전망의 불확실성']},
  {name:'세금의 행방',topic:'자동차세',angles:['과세 대상과 계산','납부 일정과 절차','공식 예산과 세입의 관계','감면 조건과 주의사항']},
  {name:'과거 뉴스 후속 추적',topic:'기존 이슈 후속',angles:['최초 사건과 최근 경과','공식 조사 및 결정','달라진 사실과 미확인 사항','독자가 확인할 후속 일정']},
  {name:'생활 속 경제 상식',topic:'퇴직금',angles:['지급 조건','계산 방법과 사례','신청 및 확인 절차','분쟁 시 대응 방법']},
  {name:'정부 지원금·복지제도',topic:'정부 지원 제도',angles:['신청 대상과 제외 조건','신청 방법과 서류','지원 금액 및 기준일','변경 사항과 공식 문의처']}
 ];
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 function plan(topic,index,posts=[],planner=[]){
  const k=String(topic??'').trim(),key=norm(k),s=SERIES[index];
  if(!s||key.length<2||k.length>100)throw Error('시리즈와 핵심 주제를 확인하세요.');
  const related=[],seen=new Set();
  for(const p of posts){
   if(!p||typeof p.title!=='string'||!norm(p.title).includes(key)||!/^https:\/\/blog\.naver\.com\/jhw93_\/\d{1,20}$/.test(p.url)||seen.has(p.url))continue;
   seen.add(p.url);related.push({title:p.title,url:p.url});
   if(related.length>=10)break;
  }
  const stored=planner.filter(p=>p&&typeof p.title==='string'&&norm(p.title).includes(key)).slice(0,10).map(p=>({title:p.title,status:p.status}));
  return {topic:k,series:s.name,main:k+' 핵심 가이드',subtopics:s.angles.map(a=>k+' '+a),related,stored};
 }
 function brief(p){
  return ['마켓 인사이트 콘텐츠 묶음 조사 요청 V3.6','시리즈: '+p.series,'핵심 주제: '+p.topic,'중심 글 후보: '+p.main,'세부 글 후보:',...p.subtopics.map(t=>'- '+t),
   '실제 검색 결과와 공식 원문을 확인해 각 글이 서로 다른 독자 질문에 답하도록 설계하세요. 검색량과 경쟁도를 임의로 만들지 마세요. 검색 의도가 겹치면 하나의 글로 합치거나 기존 글을 갱신하세요.',
   '네이버 데이터랩·크리에이터 어드바이저에서 확인 가능한 검색 수요·유입·노출 자료를 구분하세요. 데이터가 없으면 미확인으로 표시하세요.',
   '기존 공개 RSS 제목 일치 후보 (본문과 실제 주소 검증 필요):',...(p.related.length?p.related.map(r=>'- '+r.title+' | '+r.url):['- 확인된 후보 없음 (전체 블로그 검사 아님)']),
   '보관함 제목 일치 후보:',...p.stored.map(r=>'- '+r.title+' | '+r.status),
   '실제 발행된 관련 글만 자연스럽게 내부 링크로 연결하세요. 아직 없는 글의 URL을 생성하지 마세요. 광고 클릭을 유도하지 말고 실제 7/30/90일 성과와 집계 기준을 확인해 후속 개선을 제안하세요.'].join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={SERIES,plan,brief};return;}
 const $=id=>document.getElementById(id);if(!$('seriesform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 let generated='';
 for(const [i,s] of SERIES.entries()){const o=make('option',s.name);o.value=String(i);$('serieskind').append(o);}
 $('seriestopic').value=SERIES[0].topic;
 function clear(){generated='';$('seriesresults').replaceChildren();$('seriesprompt').textContent='';$('seriescopy').disabled=true;}
 $('serieskind').onchange=()=>{clear();$('seriestopic').value=SERIES[Number($('serieskind').value)].topic;};
 $('seriestopic').oninput=clear;
 $('seriesform').onsubmit=e=>{e.preventDefault();clear();try{
  const p=plan($('seriestopic').value,Number($('serieskind').value),root.marketSeriesPosts?.()||[],root.marketPlanner?.reportRows?.()||[]);
  const area=$('seriesresults');
  for(const [i,title] of [p.main,...p.subtopics].entries()){
   const c=make('article');c.append(make('h3',(i===0?'중심 글: ':'세부 글: ')+title));
   const b=make('button','조사하기');b.type='button';b.onclick=()=>root.marketSourceSearch?.setKeyword(title);c.append(b);
   const save=make('button','글감 보관 준비');save.type='button';save.className='secondary';save.onclick=()=>{if($('plannertitle').value.trim()&&!confirm('현재 글감 입력을 교체할까요?'))return;root.marketPlanner?.addTopic(title);};c.append(save);area.append(c);
  }
  area.append(make('h3','기존 공개 RSS 제목 일치 후보'));
  if(!p.related.length)area.append(make('p','일치 후보 없음. 전체 블로그를 검사한 것은 아닙니다.'));
  for(const r of p.related){const a=make('a',r.title);a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';const line=make('p');line.append(a);area.append(line);}
  for(const r of p.stored)area.append(make('p','보관함: '+r.title+' / '+r.status));
  generated=brief(p);$('seriesprompt').textContent=generated;$('seriescopy').disabled=false;$('seriesstatus').textContent='조사 후보를 생성했습니다. 실제 검색 수요·중복·원문을 확인하세요.';
 }catch(err){$('seriesstatus').textContent=err.message;}};
 $('seriescopy').onclick=async()=>{if(!generated)return;try{await navigator.clipboard.writeText(generated);$('seriesstatus').textContent='조사 요청문 복사 완료';}catch{$('seriesstatus').textContent='아래 요청문을 직접 복사하세요.';}};
 for(const e of ['plannerchange','radarchange'])document.addEventListener(e,clear);
})(typeof window!=='undefined'?window:globalThis);
