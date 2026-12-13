/* Local editorial ranking. No traffic predictions, no external data submission. */
'use strict';
(function(root){
 const HOUR=3600000,DAY=24*HOUR;
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^가-힣a-z0-9]/g,'');
 const GROUPS=[
 ['고용·정책',['고용','실업','취업','일자리','노동','최저임금','정책','지원금','연금','복지','법령']],
 ['산업·기업',['반도체','자동차','기업','실적','수출','산업','배터리','인공지능','테슬라','삼성','공급망']],
 ['금융·시장',['금리','환율','달러','엔화','채권','주식','증시','비트코인','가상자산','유가','통화']],
 ['생활경제',['물가','소비','생활비','주거','전세','월세','대출','부동산','임금']],
 ['사회 이슈',['사고','파업','개인정보','사회','재난','교통']]
 ];
 const CAL=[
 [['소비자물가','물가','cpi'],['consumerpriceindex','cpi']],
 [['생산자물가','물가','ppi'],['producerpriceindex','ppi']],
 [['고용','실업','일자리','취업','노동'],['employmentsituation','unemployment','jobopenings','jolts']],
 [['수입물가','수출물가'],['importandexportprices','importexportprice']]
 ];
 function category(keyword){
  const k=norm(keyword);if(k.length<2)return null;
  const matches=GROUPS.filter(([,terms])=>terms.some(t=>k.includes(norm(t))));
  return matches.length===1?matches[0][0]:null;
 }
 function median(values){const a=[...values].sort((x,y)=>x-y);if(!a.length)return null;const i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;}
 function performanceEvidence(rows,now){
  const valid=(Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.published==='string'&&Number.isFinite(r.views)&&r.views>=0&&Date.parse(r.published+':00+09:00')>=now-90*DAY&&Date.parse(r.published+':00+09:00')+DAY<=now);
  const groups=new Map();for(const r of valid){if(!groups.has(r.category))groups.set(r.category,[]);groups.get(r.category).push(r.views);}
  const eligible=[...groups].filter(([k,v])=>GROUPS.some(g=>g[0]===k)&&v.length>=5);
  return {n:valid.length,baseline:median(valid.map(r=>r.views)),ready:valid.length>=10&&eligible.length>=2,groups:new Map(eligible.map(([k,v])=>[k,{n:v.length,median:median(v)}]))};
 }
 function matches(a,b){const x=norm(a),y=norm(b);return x.length>=2&&y.length>=2&&(x.includes(y)||y.includes(x));}
 function calendarMatch(keyword,events,now){
  const k=norm(keyword);
  const keys=CAL.filter(([terms])=>terms.some(t=>k.includes(norm(t)))).flatMap(([,terms])=>terms);
  return events.filter(e=>{const t=Date.parse(e.start);return Number.isFinite(t)&&t>=now&&t<=now+3*DAY&&keys.some(v=>norm(e.title).includes(v));}).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))[0]||null;
 }
 function rank(input={},now=Date.now()){
  const s=input.snapshot,t=Date.parse(s?.collected_at||'');
  if(input.demo)return {state:'demo',rows:[]};
  if(!s||!Number.isFinite(t))return {state:'missing',rows:[]};
  if(t>now+60000||now-t>6*HOUR)return {state:'stale',rows:[]};
  const perf=performanceEvidence(input.performance,now);
  const events=input.calendarState==='ok'?(input.events||[]):[];
  const existing=(input.planner||[]).filter(r=>r.status!=='발행 완료');
  const rows=[];
  for(const r of (input.candidates||[])){
   if(!r||r.duplicate||!r.total||!Number.isFinite(r.priority)||norm(r.keyword).length<2)continue;
   const base=Math.min(100,Math.max(0,r.priority)),cat=category(r.keyword),g=perf.groups.get(cat);
   const bonus=input.personal!==false&&perf.ready&&g&&g.median>perf.baseline?10:0;
   const scheduled=calendarMatch(r.keyword,events,now);
   const calendarBonus=scheduled?5:0;
   const start=new Date(now-30*DAY+9*HOUR).toISOString().slice(0,10),end=new Date(now-DAY+9*HOUR).toISOString().slice(0,10);
   const terms=new Map();
   if(input.personal!==false)for(const a of (input.traffic||[])){
    if(!a||a.date<start||a.date>end||!norm(a.keyword).includes(norm(r.keyword))||!Number.isSafeInteger(a.count)||a.count<1)continue;
    const k=norm(a.keyword);if(!terms.has(k))terms.set(k,{keyword:a.keyword,count:0,dates:new Set()});const q=terms.get(k);q.count+=a.count;q.dates.add(a.date);
   }
   const observed=[...terms.values()].map(x=>({keyword:x.keyword,count:x.count,days:x.dates.size})).filter(x=>x.days>=2&&x.count>=10).sort((a,b)=>b.count-a.count)[0];
   const trafficBonus=observed?5:0;
   const saved=existing.some(p=>matches(r.keyword,p.title));
   rows.push({keyword:r.keyword,base,category:cat,performanceBonus:bonus,performance:bonus?g:null,calendarBonus,scheduled,saved,trafficBonus,trafficEvidence:observed||null,priority:Math.min(100,base+bonus+calendarBonus+trafficBonus),articles:(r.articles||[]).slice(0,3)});
  }
  rows.sort((a,b)=>Number(a.saved)-Number(b.saved)||b.priority-a.priority||b.base-a.base||a.keyword.localeCompare(b.keyword,'ko'));
  const output=[],used=new Set();
  for(const r of rows){
   const ids=r.articles.map(a=>a.url||norm(a.title)).filter(Boolean);
   if(ids.length&&ids.every(id=>used.has(id)))continue;
   ids.forEach(id=>used.add(id));output.push(r);if(output.length===5)break;
  }
  return {state:s.errors?.length?'partial':'ready',rows:output,performanceReady:perf.ready,performanceN:perf.n};
 }
 const api={category,performanceEvidence,calendarMatch,rank};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id);if(!$('personalresults'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 function render(){
  const area=$('personalresults');area.replaceChildren();
  const input=root.marketPersonalInput?.()||{};
  const out=rank({...input,personal:$('personaluse').checked});
  const messages={demo:'예제 자료는 맞춤 추천에서 제외합니다.',missing:'공개 수집 자료를 먼저 불러오세요.',stale:'수집 시각이 6시간을 넘었거나 비정상입니다. 최신 자료를 불러오세요.',partial:'일부 출처 수집 실패: 제한된 표본입니다.',ready:'최근 6시간 이내 공개 자료 기준'};
  $('personalstatus').textContent=messages[out.state]||'자료 확인 필요';
  if(!['ready','partial'].includes(out.state))return;
  area.append(make('p',$('personaluse').checked?(out.performanceReady?'개인 성과 표본 '+out.performanceN+'개 · 조건 충족 분야만 가점':'개인 성과 표본 '+out.performanceN+'개 · 비교 표본 부족으로 가점 보류'):'개인 성과 가점 사용 안 함'));
  if(!out.rows.length){area.append(make('p','중복 제외 후 추천할 후보가 없습니다.'));return;}
  for(const r of out.rows){
   const c=make('article');c.append(make('h3',r.keyword),make('p','기획 우선순위 '+r.priority+'점 · 기본 '+r.base+'점 + 성과 '+r.performanceBonus+'점 + 일정 '+r.calendarBonus+'점 + 검색 유입 '+r.trafficBonus+'점 (최대 100점)'));
   if(r.performance)c.append(make('p',r.category+'의 최근 90일 기록 '+r.performance.n+'개 · 첫 24시간 중앙값 '+r.performance.median+'회. 비교 실험 근거이며 조회수 예측이 아닙니다.'));
   if(r.trafficEvidence)c.append(make('p','관련 과거 유입 검색어: '+r.trafficEvidence.keyword+' · '+r.trafficEvidence.count+'건 / '+r.trafficEvidence.days+'일 관측. 전체 검색량 아님.'));
   if(r.scheduled)c.append(make('p','관련 BLS 발표 예정: '+r.scheduled.title+' · '+new Date(r.scheduled.start).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' (KST). 원문 재확인 필요.'));
   if(r.saved)c.append(make('p','이미 보관한 글감과 제목이 비슷합니다. 새 글감보다 후순위로 표시합니다.'));
   const b=make('button','글감 보관하기');b.type='button';b.onclick=()=>root.marketPlanner?.addTopic(r.keyword,r.articles.find(a=>a.url)?.url||'');c.append(b);
   const a=make('button','원고 기획');a.type='button';a.className='secondary';a.onclick=()=>root.marketOpenPersonalBrief?.(r.keyword);c.append(a);area.append(c);
  }
 }
 $('personaluse').onchange=render;
 for(const e of ['radarchange','plannerchange','performancechange','trafficchange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
