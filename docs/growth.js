/* Local growth planning; counts are recorded posts, not a traffic forecast. */
'use strict';
(function(root){
 const DAY=86400000,TYPES=['검색형','홈피드형','장기 정보형'],BASE=[60,25,15];
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 function median(a){if(!a.length)return null;const x=[...a].sort((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2;}
 function allocate(total,weights=BASE){
  if(!Number.isInteger(total)||total<1||total>70||weights.length!==3||weights.some(x=>!Number.isFinite(x)||x<0)||weights.reduce((a,b)=>a+b,0)!==100)throw Error('주간 목표 또는 비율 오류');
  const exact=weights.map(w=>total*w/100),counts=exact.map(Math.floor);
  const order=exact.map((x,i)=>({i,f:x-counts[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
  for(let i=0;i<total-counts.reduce((a,b)=>a+b,0);){const remaining=total-counts.reduce((a,b)=>a+b,0);if(!remaining)break;counts[order[i++].i]++;}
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
  const ready=groups.every(g=>g.n>=5)&&winner.median>ordered[1].median&&winner.median>loser.median;
  // An experiment, not a permanent automatic strategy change.
  if(ready){weights[TYPES.indexOf(winner.type)]+=5;weights[TYPES.indexOf(loser.type)]-=5;}
  const counts=allocate(target,weights);
  return {start,end,futureStart,futureEnd,published:published.length,queued:queued.length,sample:valid.length,ready,winner:ready?winner.type:null,loser:ready?loser.type:null,
   groups:groups.map((g,i)=>({...g,baseline:BASE[i],weight:weights[i],count:counts[i],past:published.filter(r=>r.type===g.type).length,queued:queued.filter(r=>r.type===g.type).length})),
   other:published.filter(r=>!TYPES.includes(r.type)).length,queuedOther:queued.filter(r=>!TYPES.includes(r.type)).length,target};
 }
 function brief(p){
  return ['마켓 인사이트 다음 7일 운영 실험 요청','기간: '+p.futureStart+' ~ '+p.futureEnd+' (KST)','목표 '+p.target+'개 (사용자 선택)',...p.groups.map(g=>g.type+' '+g.weight+'% / '+g.count+'개 계획 · 최근 90일 첫 24시간 성과 '+g.n+'개, 중앙값 '+(g.median??'미확인')+'회'),p.ready?'기본 비율에서 5%p만 이동하는 시험 제안입니다.':'표본 부족 또는 동률로 기본 60/25/15 비율을 유지합니다.','같은 분야·유사한 주제 신선도에서 제목, 발행 시간, 콘텐츠 유형 중 한 변수만 바꿔 비교하세요. 매 글의 첫 24시간 조회수를 기록하고 7일 후 평가하세요. 인과관계·상위노출·수익을 보장하지 마세요. 최신 이슈와 사실 검증을 우선하고 할당량을 채우기 위해 중복 글을 쓰지 마세요.'].join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={allocate,plan,brief};return;}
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
   area.append(make('p',p.ready?p.winner+' 비중 +5%p / '+p.loser+' 비중 -5%p 비교 실험 제안':'유형별 표본 부족 또는 중앙값 동률: 기본 비율 유지'));
   for(const g of p.groups){const c=make('article');c.append(make('h3',g.type),make('p','기본 '+g.baseline+'% → 실험 '+g.weight+'% · 목표 '+g.count+'개'),make('p','최근 7일 발행 '+g.past+'개 · 다음 7일 보관 '+g.queued+'개 · 성과 '+g.n+'개 / 중앙값 '+(g.median??'미확인')+'회'));area.append(c);}
   if(p.other||p.queuedOther)area.append(make('p','기타 유형: 최근 발행 '+p.other+'개 / 보관 '+p.queuedOther+'개 (3개 유형 배분에서 별도)'));
   area.append(make('p','비율과 목표는 제안입니다. 기존 발행 계획을 변경하지 않으며 신규 글의 조회수나 수익을 예측하지 않습니다.'));
   $('growthcopy').disabled=false;
  }catch(e){$('growthstatus').textContent=e.message;}
 }
 $('growthform').onsubmit=e=>{e.preventDefault();render();};
 $('growthtarget').oninput=()=>{current=null;$('growthcopy').disabled=true;$('growthresults').replaceChildren();$('growthstatus').textContent='목표를 변경했습니다. 계획 계산을 눌러주세요.';};
 $('growthcopy').onclick=async()=>{if(!current)return;try{await navigator.clipboard.writeText(brief(current));$('growthstatus').textContent='운영 실험 요청문 복사 완료';}catch{$('growthprompt').textContent=brief(current);}};
 for(const e of ['plannerchange','performancechange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
