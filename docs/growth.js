/* Local growth planning; counts are recorded posts, not a traffic forecast. */
'use strict';
(function(root){
 const DAY=86400000,TYPES=['검색형','홈피드형','장기 정보형'],BASE=[50,20,30];
 const RUBRIC=[['검색 상승 근거',25],['독자 적합성',20],['뉴스 신선도',15],['장기 검색 가능성',15],['경쟁 글 차별화',10],['생활경제 영향',10],['후속 확장성',5]];
 function editorialScore(items=[],verified=false,duplicateChecked=false){
  const values=RUBRIC.map(([label,max],i)=>{const v=items[i];return v&&Number.isInteger(v.score)&&v.score>=0&&v.score<=max&&typeof v.evidence==='string'&&v.evidence.trim()?v.score:null;});
  const complete=values.every(v=>v!==null),total=complete?values.reduce((a,b)=>a+b,0):null;
  return {values,total,priority:complete&&verified===true&&duplicateChecked===true&&total>=80};
 }

 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 function median(a){if(!a.length)return null;const x=[...a].sort((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2;}
 function allocate(total,weights=BASE){
  if(!Number.isInteger(total)||total<1||total>70||weights.length!==3||weights.some(x=>!Number.isFinite(x)||x<0)||weights.reduce((a,b)=>a+b,0)!==100)throw Error('주간 목표 또는 비율 오류');
  const exact=weights.map(w=>total*w/100),counts=exact.map(Math.floor);
  const order=exact.map((x,i)=>({i,f:x-counts[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
  const remaining=total-counts.reduce((a,b)=>a+b,0);
  for(let i=0;i<remaining;i++)counts[order[i].i]++;
  return counts;
 }
 function plan(data={},target=14,now=Date.now()){
  const start=day(now-7*DAY),end=day(now-DAY),futureStart=day(now),futureEnd=day(now+6*DAY);
  const published=(data.planner||[]).filter(r=>r.status==='발행 완료'&&r.published>=start&&r.published<=end);
  const queued=(data.planner||[]).filter(r=>r.status!=='발행 완료'&&r.planned>=futureStart&&r.planned<=futureEnd);
  const valid=(data.performance||[]).filter(r=>{const t=Date.parse(r.published+':00+09:00');return t>=now-90*DAY&&t+DAY<=now&&Number.isFinite(r.views)&&r.views>=0&&TYPES.includes(r.type);});
  const groups=TYPES.map(type=>{const a=valid.filter(r=>r.type===type);return {type,n:a.length,median:median(a.map(r=>r.views))};});
  const ordered=[...groups].sort((a,b)=>(b.median??-1)-(a.median??-1));
  const winner=ordered[0],loser=ordered[2],weights=[...BASE];
  const shortReady=groups.every(g=>g.n>=5)&&winner.median>ordered[1].median&&winner.median>loser.median;
  const protectedLong=shortReady&&loser.type==='장기 정보형';
  const trial=day(now)>='2026-12-13'&&day(now)<='2026-12-20';
  const ready=shortReady&&!protectedLong&&!trial;
  // An experiment, not a permanent automatic strategy change.
  if(ready){weights[TYPES.indexOf(winner.type)]+=5;weights[TYPES.indexOf(loser.type)]-=5;}
  const counts=allocate(target,weights);
  return {start,end,futureStart,futureEnd,published:published.length,queued:queued.length,sample:valid.length,ready,protectedLong,trial,winner:ready?winner.type:null,loser:ready?loser.type:null,
   groups:groups.map((g,i)=>({...g,baseline:BASE[i],weight:weights[i],count:counts[i],past:published.filter(r=>r.type===g.type).length,queued:queued.filter(r=>r.type===g.type).length})),
   other:published.filter(r=>!TYPES.includes(r.type)).length,queuedOther:queued.filter(r=>!TYPES.includes(r.type)).length,target};
 }
 function brief(p){
  return ['마켓 인사이트 다음 7일 운영 실험 요청','기간: '+p.futureStart+' ~ '+p.futureEnd+' (KST)','목표 '+p.target+'개 (사용자 선택)',...p.groups.map(g=>g.type+' '+g.weight+'% / '+g.count+'개 계획 · 최근 90일 첫 24시간 성과 '+g.n+'개, 중앙값 '+(g.median??'미확인')+'회'),p.trial?'승인된 50/20/30 비율 시험 중: 12월 14~20일, 종료 후 실제 자료 검토.':p.ready?'기본 비율에서 5%p만 이동하는 시험 제안입니다.':p.protectedLong?'첫날 성과만으로 장기 정보형 비율을 줄이지 않습니다. 기본 비율을 유지합니다.':'표본 부족 또는 동률로 기본 50/20/30 비율을 유지합니다.','같은 분야·유사한 주제 신선도에서 제목, 발행 시간, 콘텐츠 유형 중 한 변수만 바꿔 비교하세요. 발행 후 1시간·24시간·7일 조회수와 유입을 동일 기준으로 기록하고 7일 후 평가하세요. 오전 8~9시 검색형, 10:30~11:30 생활경제는 시험 시간이며 속보는 시간과 무관하게 우선하세요. 인과관계·상위노출·수익을 보장하지 마세요. 최신 이슈와 사실 검증을 우선하고 할당량을 채우기 위해 중복 글을 쓰지 마세요.'].join('\n');
 }
 function feedback(data={},now=Date.now()){
  const mature=(data.performance||[]).filter(r=>{const t=Date.parse(r.published+':00+09:00');return t>=now-365*DAY&&t+90*DAY<=now;});
  const matched=mature.filter(r=>r.milestones?.[30]&&r.milestones?.[90]);
  const groups=TYPES.map(type=>{
   const e=mature.filter(r=>r.type===type),a=matched.filter(r=>r.type===type);
   const q=a.filter(r=>Number.isSafeInteger(r.milestones[30].search)&&Number.isSafeInteger(r.milestones[90].search));
   return {type,eligible:e.length,n:a.length,lateMedian:median(a.map(r=>r.milestones[90].views-r.milestones[30].views)),searchN:q.length,searchMedian:median(q.map(r=>r.milestones[90].search-r.milestones[30].search))};
  });
  const candidates=matched.filter(r=>Number.isSafeInteger(r.milestones[30].search)&&Number.isSafeInteger(r.milestones[90].search)&&r.milestones[90].search>r.milestones[30].search).map(r=>({title:r.title,type:r.type,published:r.published,lateSearch:r.milestones[90].search-r.milestones[30].search})).sort((a,b)=>b.lateSearch-a.lateSearch||a.title.localeCompare(b.title,'ko')).slice(0,5);
  const period=(offset)=>{const start=day(now-(offset+7)*DAY),end=day(now-(offset+1)*DAY),a=(data.revenue||[]).filter(r=>r.date>=start&&r.date<=end);const paired=a.filter(r=>Number.isSafeInteger(r.views)&&r.views>=0);return {n:a.length,paired:paired.length,views:paired.reduce((s,r)=>s+r.views,0),revenue:paired.reduce((s,r)=>s+Math.round(r.revenue*100),0)/100};};
  const recent=period(0),prior=period(7),ready=recent.n===7&&prior.n===7&&recent.paired===7&&prior.paired===7&&recent.views>0&&prior.views>0;
  const revenue=ready?{viewsChange:recent.views-prior.views,rpmChange:1000*(recent.revenue/recent.views-prior.revenue/prior.views),revenueChange:Math.round((recent.revenue-prior.revenue)*100)/100}:null;
  const actions=[];
  if(revenue&&revenue.viewsChange<0)actions.push('같은 기간 전체 조회수가 감소했습니다. 실제 검색 유입·노출과 기존 글의 갱신 필요성을 조사하세요.');
  if(revenue&&revenue.rpmChange<0)actions.push('조회수당 수익이 감소했습니다. 집계 기준과 광고 설정을 확인하세요. 원인을 특정하거나 광고 클릭을 유도하지 마세요.');
  if(!revenue)actions.push('수익 비교에 필요한 14일 전체 조회수·수익 기록을 확인하세요.');
  if(candidates.length)actions.push('31~90일 검색 유입이 관측된 글의 독자 질문과 최신 공식 근거를 확인하고 갱신 또는 다른 질문의 세부 글을 조사하세요.');
  else actions.push('정확한 30일·90일 누적 검색 유입 자료를 확보하세요. 현재 미확인은 장기 수요 부재가 아닙니다.');
  return {mature:mature.length,matched:matched.length,groups,candidates,revenue,actions};
 }
 function feedbackBrief(f){
  const fmt=n=>n===null?'미확인':Number(n.toFixed(2)).toLocaleString('ko-KR');
  return ['마켓 인사이트 실제 성과 기반 다음 운영 조사 요청 V4.1','비공개 운영 참고용. 공개 원고에 통계나 수익을 포함하지 마세요.','최근 365일 발행, 90일 완료 기록 '+f.mature+'개 / 30·90일 양쪽 조회수 기록 '+f.matched+'개',...f.groups.map(g=>g.type+' | 양쪽 조회수 '+g.n+'/'+g.eligible+'개 | 31~90일 추가 조회수 중앙값 '+fmt(g.lateMedian)+' | 검색 유입 기록 '+g.searchN+'개 / 중앙값 '+fmt(g.searchMedian)),...f.candidates.map(r=>'장기 유입 조사 대상: '+r.title+' | 31~90일 추가 검색 유입 '+r.lateSearch+'회'),f.revenue?'최근 7일 대비 이전 7일 비교(최근-이전): 조회수 '+fmt(f.revenue.viewsChange)+' / 조회수 1,000회당 수익 '+fmt(f.revenue.rpmChange)+'원 / 수익 '+fmt(f.revenue.revenueChange)+'원':'수익 비교 보류',...f.actions,'관측값으로 원인이나 미래 수익을 단정하지 마세요. 단기·장기 후보를 구분해 실제 웹 조사, 중복 확인, 공식 출처 검증 후 추천하세요. 첫 24시간 성과만으로 장기 정보형 기본 비율을 줄이지 마세요.'].join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={allocate,plan,brief,feedback,feedbackBrief,editorialScore};return;}
 const $=id=>document.getElementById(id);if(!$('growthtarget'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 let current=null;
 function render(){
  const area=$('growthresults');area.replaceChildren();current=null;$('growthcopy').disabled=true;
  try{
   const target=Number($('growthtarget').value);
   const p=plan({planner:root.marketPlanner?.reportRows?.()||[],performance:root.marketPerformance?.reportRows?.()||[]},target);
   current=p;$('growthstatus').textContent='최근 7일 기록 발행 '+p.published+'개 · 최근 90일 비교 표본 '+p.sample+'개';
   area.append(make('p','다음 7일 '+p.futureStart+' ~ '+p.futureEnd+' · 보관 중인 계획 '+p.queued+'개'));
   area.append(make('p',p.trial?'50/20/30 비율 시험 기간: 12월 14~20일, 이후 실제 통계로 재검토':p.ready?p.winner+' 비중 +5%p / '+p.loser+' 비중 -5%p 비교 실험 제안':p.protectedLong?'첫 24시간 성과만으로 장기 정보형 30%를 축소하지 않습니다.':'유형별 표본 부족 또는 중앙값 동률: 기본 비율 유지'));
   for(const g of p.groups){const c=make('article');c.append(make('h3',g.type),make('p','기본 '+g.baseline+'% → 실험 '+g.weight+'% · 목표 '+g.count+'개'),make('p','최근 7일 발행 '+g.past+'개 · 다음 7일 보관 '+g.queued+'개 · 성과 '+g.n+'개 / 중앙값 '+(g.median??'미확인')+'회'));area.append(c);}
   if(p.other||p.queuedOther)area.append(make('p','기타 유형: 최근 발행 '+p.other+'개 / 보관 '+p.queuedOther+'개 (3개 유형 배분에서 별도)'));
   area.append(make('p','비율과 목표는 제안입니다. 기존 발행 계획을 변경하지 않으며 신규 글의 조회수나 수익을 예측하지 않습니다.'));
   $('growthcopy').disabled=false;
  }catch(e){$('growthstatus').textContent=e.message;}
 }
 $('growthform').onsubmit=e=>{e.preventDefault();render();};
 $('growthtarget').oninput=()=>{current=null;$('growthcopy').disabled=true;$('growthresults').replaceChildren();$('growthstatus').textContent='목표를 변경했습니다. 계획 계산을 눌러주세요.';};
 $('growthcopy').onclick=async()=>{if(!current)return;try{await navigator.clipboard.writeText(brief(current));$('growthstatus').textContent='운영 실험 요청문 복사 완료';}catch{$('growthprompt').textContent=brief(current);}};
 function renderFeedback(){
  const area=$('growthfeedback');if(!area)return;area.replaceChildren();$('growthfeedbackprompt').textContent='';
  const f=feedback({performance:root.marketPerformance?.backupAdapter?.read()?.posts||[],revenue:root.marketRevenue?.reportRows?.()||[]});
  area.append(make('p','최근 1년 발행·90일 완료 '+f.mature+'개 · 30/90일 모두 기록 '+f.matched+'개'));
  for(const g of f.groups)area.append(make('p',g.type+' · '+g.n+'/'+g.eligible+'개 · 31~90일 추가 조회수 중앙값 '+(g.lateMedian??'미확인')+'회 · 검색 기록 '+g.searchN+'개'+(g.n<5?' (표본 부족)':'')));
  for(const r of f.candidates){
   const c=make('article');c.append(make('h3',r.title),make('p','31~90일 추가 검색 유입 '+r.lateSearch+'회 · 실제 관측 글, 새 글 중복 검사 필요'));
   const b=make('button','관련 질문 조사');b.type='button';b.onclick=()=>root.marketSourceSearch?.setKeyword(r.title);c.append(b);area.append(c);
  }
  for(const a of f.actions)area.append(make('p',a));
  $('growthfeedbackcopy').onclick=async()=>{const t=feedbackBrief(f);$('growthfeedbackprompt').textContent=t;try{await navigator.clipboard.writeText(t);$('growthfeedbackstatus').textContent='비공개 운영 조사 요청문 복사 완료';}catch{$('growthfeedbackstatus').textContent='아래 요청문을 직접 복사하세요.';}};
  $('growthfeedbackstatus').textContent='';
 }
 for(const e of ['plannerchange','performancechange'])document.addEventListener(e,render);
 for(const e of ['performancechange','revenuechange'])document.addEventListener(e,renderFeedback);

 function renderRubric(){
  const area=$('editorialrubric');if(!area)return;
  const fields=RUBRIC.map(([label,max])=>{const section=make('div'),score=make('input'),evidence=make('input');score.type='number';score.min='0';score.max=String(max);score.step='1';score.placeholder='미확인';score.setAttribute('aria-label',label+' 점수');evidence.type='text';evidence.placeholder='확인 근거 또는 출처';evidence.setAttribute('aria-label',label+' 근거');section.append(make('p',label+' (최대 '+max+'점)'),score,evidence);area.append(section);return {score,evidence};});
  function check(label){const wrapper=make('label'),input=make('input');input.type='checkbox';wrapper.append(input,document.createTextNode(' '+label));area.append(wrapper);return input;}
  const verified=check('핵심 사실 및 공식 원문 검증 완료'),duplicate=check('확인 가능한 기존 글과 비교 및 중복 위험 검토 완료');
  const out=make('p','미확인 항목은 총점 보류');out.setAttribute('role','status');area.append(out);
  const recalc=()=>{const items=fields.map(({score,evidence})=>({score:score.value.trim()===''?null:Number(score.value),evidence:evidence.value}));const r=editorialScore(items,verified.checked,duplicate.checked);out.textContent=r.total===null?'총점 보류: '+r.values.filter(x=>x===null).length+'개 항목 미확인':r.total+'/100점 · '+(r.priority?'우선 조사 후보':'우선 조건 미충족 또는 추가 확인 필요');};
  area.addEventListener('input',recalc);area.addEventListener('change',recalc);
 }
 renderRubric();
 renderFeedback();
 render();
})(typeof window!=='undefined'?window:globalThis);
