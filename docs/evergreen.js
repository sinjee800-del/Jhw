/* Long-term editorial research, not a forecast of future traffic. */
'use strict';
(function(root){
 const DAY=86400000,day=t=>new Date(t).toISOString().slice(0,10);
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const IDEAS=['퇴직금 계산 방법','실업급여 신청 조건','연말정산 공제 항목','자동차 사고 합의금 기준','전세보증금 반환 절차','직장 내 괴롭힘 신고 절차','국민연금 수령 조건','환율 우대와 환전 수수료'];
 function windows(end){const t=Date.parse(end+'T00:00:00Z');return [2,1,0].map(i=>({start:day(t-(i*30+29)*DAY),end:day(t-i*30*DAY)}));}
 function recurring(rows,now=Date.now()){
  const periods=windows(day(now+9*3600000-DAY)),map=new Map();
  for(const r of rows||[]){
   const k=norm(r.keyword),i=periods.findIndex(p=>r.date>=p.start&&r.date<=p.end);
   if(k.length<2||i<0||!Number.isSafeInteger(r.count)||r.count<1)continue;
   if(!map.has(k))map.set(k,{topic:r.keyword,groups:periods.map(p=>({...p,dates:new Set(),count:0}))});
   const g=map.get(k).groups[i];g.dates.add(r.date);g.count+=r.count;
  }
  return [...map.values()].map(r=>({topic:r.topic,periods:r.groups.map(g=>({start:g.start,end:g.end,days:g.dates.size,count:g.count})),repeated:r.groups.every(g=>g.dates.size>=3),total:r.groups.reduce((s,g)=>s+g.count,0)})).sort((a,b)=>Number(b.repeated)-Number(a.repeated)||b.total-a.total||a.topic.localeCompare(b.topic,'ko'));
 }
 function trendEvidence(data,now=Date.now()){
  if(!data||!Array.isArray(data.results)||data.timeUnit!=='date')return [];
  const today=day(now+9*3600000),age=(Date.parse(today)-Date.parse(data.endDate))/DAY;
  if(!Number.isFinite(age)||age<1||age>3)return [];
  const periods=windows(data.endDate);
  return data.results.map(g=>{
   const groups=periods.map(p=>{const a=g.data.filter(x=>x.period>=p.start&&x.period<=p.end);return {...p,days:a.length,mean:a.length===30?a.reduce((s,x)=>s+x.ratio,0)/30:null,positive:a.filter(x=>x.ratio>0).length};});
   return {topic:g.title,periods:groups,complete:groups.every(p=>p.days===30),observed:groups.every(p=>p.days===30&&p.positive>=15)};
  });
 }
 function prompt(topic,evidence={},includePrivate=false){
  const k=String(topic??'').trim().slice(0,200);
  if(!k)throw Error('조사할 주제를 입력하세요.');
  const lines=['마켓 인사이트 장기 유입형 글감 심층 조사 V3.3','후보 주제: '+k,'아직 장기 유입이 보장된 주제가 아닙니다. 실제 웹 검색으로 검증하세요.','1. 최근 90일 및 가능하면 12개월의 네이버 데이터랩·Google Trends 동일 조회 조건을 확인하고 일시적 급등, 반복적 관심, 계절성, 지속적 수요 가능성을 구분하세요. 접근 불가하면 미확인이라고 표시하세요.','2. 독자의 반복 질문(방법·조건·계산·비교·주의사항)을 실제 검색 결과에서 찾고 경쟁 게시물의 내용·갱신일·빠진 답변을 확인하세요. 검색량이나 경쟁도를 지어내지 마세요.','3. 정부·공공기관·기업 공식 원문을 확인해 기준일, 변경 가능성, 업데이트 시점과 실제 국내 독자 효용을 정리하세요.','4. jhw93_의 기존 글과 비교하고 새 글과 기존 글 업데이트 중 적절한 방향을 제안하세요.','5. 장기형 / 계절·정기형 / 단기 이슈형 / 근거 부족으로 구분하고 판단 근거, 추천 제목, 하위 질문, 공식 출처, 유지보수 계획을 제공하세요. 장기 조회수·수익은 보장하지 마세요.'];
  if(evidence.trend)lines.push('사용자 제공 데이터랩 자료(상대지수, 재확인 필요): '+evidence.trend.periods.map(p=>p.start+'~'+p.end+' / '+p.days+'/30일 / 평균 '+(p.mean===null?'미확인':p.mean.toFixed(2))).join('; '));
  if(includePrivate&&evidence.traffic)lines.push('비공개 운영 참고(공개 원고에 넣지 말 것): '+evidence.traffic.periods.map(p=>p.start+'~'+p.end+' / '+p.days+'일 관측 / '+p.count+'건 기록').join('; '));
  return lines.join('\n');
 }
 const SEASONAL=[
  ['연말정산 공제·신청 절차','새해 최저임금·사회보험 변경'],
  ['연말정산 결과 확인','졸업·취업 준비 비용'],
  ['봄 이사 비용·임대차 계약','신학기 가계 지출'],
  ['봄철 자동차 유지비','상반기 채용 준비'],
  ['종합소득세 신고 조건·절차','가정의 달 소비·지원 제도'],
  ['자동차세 납부 방법','여름철 전기요금 대비'],
  ['휴가 비용 비교','여름철 냉방비 절약'],
  ['여름철 에너지 비용','하반기 채용 준비'],
  ['재산세 납부 확인','명절 장바구니 물가'],
  ['난방비 대비','가을 이사 계약 확인'],
  ['연말정산 사전 준비','겨울 에너지 지원 제도'],
  ['자동차세 납부 확인','새해 달라지는 제도']
 ];
 function seasonal(rows=[],offset=1,now=Date.now()){
  if(![0,1].includes(offset)||!Number.isFinite(now))throw Error('조사 대상 월을 확인하세요.');
  const today=day(now+9*3600000),y=Number(today.slice(0,4)),m=Number(today.slice(5,7));
  const target=day(Date.UTC(y,m-1+offset,1)).slice(0,7),month=Number(target.slice(5,7)),year=Number(target.slice(0,4));
  const periods=[year-2,year-1].map(v=>({start:day(Date.UTC(v,month-1,1)),end:day(Date.UTC(v,month,0))}));
  const coverage=periods.map(()=>new Set()),map=new Map();
  for(const r of rows){
   if(!r||typeof r.date!=='string'||r.date>=today||!Number.isSafeInteger(r.count)||r.count<1)continue;
   const i=periods.findIndex(p=>r.date>=p.start&&r.date<=p.end),k=norm(r.keyword);
   if(i<0||k.length<2)continue;
   coverage[i].add(r.date);
   if(!map.has(k))map.set(k,{topic:r.keyword,groups:periods.map(()=>({dates:new Set(),count:0}))});
   const g=map.get(k).groups[i];g.dates.add(r.date);g.count+=r.count;
  }
  const candidates=[...map.values()].filter(r=>r.groups.every(g=>g.dates.size>=3)).map(r=>({topic:r.topic,periods:r.groups.map((g,i)=>({...periods[i],days:g.dates.size,count:g.count}))})).sort((a,b)=>Math.min(...b.periods.map(p=>p.days))-Math.min(...a.periods.map(p=>p.days))||a.topic.localeCompare(b.topic,'ko')).slice(0,10);
  return {target,periods:periods.map((p,i)=>({...p,recordedDays:coverage[i].size})),candidates,ideas:SEASONAL[month-1]};
 }
 function upcoming(input={},now=Date.now()){
  if(input.calendarState!=='ok')return [];
  const seen=new Set(),out=[];
  for(const e of input.events||[]){
   if(!e||typeof e.title!=='string'||!/(?:Z|[+-]\d\d:\d\d)$/.test(e.start??''))continue;
   const t=Date.parse(e.start),key=e.title+'|'+t;
   if(!Number.isFinite(t)||t<now||t>now+30*DAY||seen.has(key))continue;
   seen.add(key);
   out.push({title:e.title,start:e.start,source:'https://www.bls.gov/schedule/',prepare:day(Math.max(now,t-7*DAY)+9*3600000)});
  }
  return out.sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)).slice(0,15);
 }
 function seasonalBrief(topic,target,evidence=null,event=null){
  const lines=['마켓 인사이트 선제적 계절형·일정형 조사 V4.5','후보 주제: '+topic,'조사 대상 월: '+target,'실제 네이버 데이터랩·Google Trends에서 가능하면 2~3년 동일 조건의 검색 관심도를 조사하고 전후 달과 전년 동월을 비교하세요. 관측하지 못한 검색량이나 반복 급증을 단정하지 마세요.'];
  if(evidence)lines.push('비공개 운영 참고 (공개 원고 제외): '+evidence.periods.map(p=>p.start+'~'+p.end+' / '+p.days+'일 관측 / '+p.count+'건 기록').join('; '));
  if(event)lines.push('공개 수집 일정 후보: '+event.title+' / '+event.start+' / '+event.source+' / 조사 시작 제안 '+event.prepare+' (KST). 실제 공식 일정과 변경 여부를 다시 확인하세요.');
  lines.push('당해 연도 공식 시행일·신청 기간·발표일·변경 사항을 확인하고 이전 연도의 일정을 그대로 적용하지 마세요. 확정 전에는 준비 가이드만 작성하고 발표 뒤 실제 결과로 갱신하세요. 기존 내 글과 독자 질문을 비교하고 중복이면 실질적 갱신을 검토하세요. 선제 조사 시점과 실제 발행 권고 시점을 구분하며 조회수·수익을 보장하지 마세요.');
  return lines.join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={windows,recurring,trendEvidence,prompt,seasonal,upcoming,seasonalBrief};return;}
 const $=id=>document.getElementById(id);if(!$('evergreenform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const traffic=()=>recurring(root.marketSearchTraffic?.reportRows?.()||[]);
 const trends=()=>trendEvidence(root.marketNaverTrends?.current?.());
 let generated='';
 function clear(){generated='';$('evergreenprompt').textContent='';$('evergreencopy').disabled=true;}
 function render(){
  clear();const area=$('evergreencandidates');area.replaceChildren();
  const own=traffic().filter(r=>r.repeated).slice(0,10),publicRows=trends().filter(r=>r.observed);
  const topics=new Map();
  for(const r of [...own,...publicRows]){const k=norm(r.topic);if(!topics.has(k))topics.set(k,r.topic);}
  if(!topics.size)area.append(make('p','반복 관측 조건을 만족한 기록 없음. 예시 주제에서 조사하거나 90일 데이터를 입력하세요.'));
  for(const topic of topics.values()){
   const card=make('article'),a=own.find(r=>norm(r.topic)===norm(topic)),b=publicRows.find(r=>norm(r.topic)===norm(topic));
   card.append(make('h3',topic));
   if(a)card.append(make('p','내 블로그 기록: 30일 구간별 관측 '+a.periods.map(p=>p.days+'일').join(' / ')));
   if(b)card.append(make('p','동일 데이터랩 조회: 30일 평균 '+b.periods.map(p=>p.mean.toFixed(2)).join(' / ')));
   const button=make('button','장기 유입 가능성 조사');button.type='button';button.onclick=()=>{$('evergreentopic').value=topic;clear();$('evergreenform').scrollIntoView({block:'start'});};card.append(button);area.append(card);
  }
  const examples=$('evergreenexamples');examples.replaceChildren();
  for(const topic of IDEAS){const b=make('button',topic);b.type='button';b.className='secondary';b.onclick=()=>{$('evergreentopic').value=topic;clear();};examples.append(b);}
 }
 $('evergreenform').onsubmit=e=>{e.preventDefault();clear();try{
  const topic=$('evergreentopic').value.trim(),key=norm(topic);
  generated=prompt(topic,{traffic:traffic().find(r=>norm(r.topic)===key),trend:trends().find(r=>norm(r.topic)===key)},$('evergreenprivate').checked);
  $('evergreenprompt').textContent=generated;$('evergreencopy').disabled=false;$('evergreenstatus').textContent='조사 요청문 생성 완료. 실제 검색과 공식 원문 검증이 필요합니다.';
 }catch(err){$('evergreenstatus').textContent=err.message;}};
 for(const id of ['evergreentopic','evergreenprivate'])$(id).addEventListener('input',clear);
 $('evergreencopy').onclick=async()=>{if(!generated)return;try{await navigator.clipboard.writeText(generated);$('evergreenstatus').textContent='조사 요청문 복사 완료';}catch{$('evergreenstatus').textContent='아래 요청문을 직접 복사하세요.';}};
 $('evergreensearch').onclick=()=>{const k=$('evergreentopic').value.trim();if(k)root.marketSourceSearch?.setKeyword(k);};
 $('evergreenstash').onclick=()=>{const k=$('evergreentopic').value.trim();if(k&&(!$('plannertitle').value.trim()||confirm('현재 글감 입력을 교체할까요?')))root.marketPlanner?.addTopic(k);};
 function renderSeasonal(){
  const area=$('seasonresults');if(!area)return;area.replaceChildren();$('seasonprompt').textContent='';$('seasonstatus').textContent='';
  const f=seasonal(root.marketSearchTraffic?.reportRows?.()||[],Number($('seasonmonth').value));
  area.append(make('p','대상 '+f.target+' · 과거 동월 기록 범위: '+f.periods.map(p=>p.start.slice(0,7)+' '+p.recordedDays+'일').join(' / ')));
  function card(topic,note,evidence,event){
   const c=make('article');c.append(make('h3',topic),make('p',note));
   if(event){const a=make('a','미국 노동통계국 공식 일정');a.href=event.source;a.target='_blank';a.rel='noopener noreferrer';c.append(a);}
   const b=make('button','조사 요청문 복사');b.type='button';b.onclick=async()=>{const text=seasonalBrief(topic,event?day(Date.parse(event.start)+9*3600000).slice(0,7):f.target,$('seasonprivate').checked?evidence:null,event);$('seasonprompt').textContent=text;try{await navigator.clipboard.writeText(text);$('seasonstatus').textContent='요청문 복사 완료';}catch{$('seasonstatus').textContent='아래 요청문을 직접 복사하세요.';}};
   const save=make('button','글감 보관 준비');save.type='button';save.className='secondary';save.onclick=()=>{if($('plannertitle').value.trim()&&!confirm('현재 글감 입력을 교체할까요?'))return;root.marketPlanner?.addTopic(topic,event?.source||'',event?.prepare||'');};c.append(b,save);area.append(c);
  }
  area.append(make('h3','과거 두 해 같은 달에 관측된 검색어'));
  if(!f.candidates.length)area.append(make('p','조건 충족 기록 없음. 자료 부족일 수 있으며 계절 수요 부재가 아닙니다.'));
  for(const r of f.candidates)card(r.topic,r.periods.map(p=>p.start.slice(0,7)+' '+p.days+'일 관측').join(' / ')+' · 계절성 미검증',r,null);
  area.append(make('h3','월별 조사 아이디어 (수요·일정 미검증)'));
  for(const topic of f.ideas)card(topic,'공식 일정과 실제 검색 수요를 먼저 확인하세요.',null,null);
  area.append(make('h3','앞으로 30일 공개 경제 일정 (BLS 수집 표본)'));
  const events=upcoming(root.marketPersonalInput?.()||{});
  if(!events.length)area.append(make('p','최근 수집된 유효 일정 후보 없음. 공식 일정 확인 필요.'));
  for(const e of events)card(e.title,'발표 예정 '+new Date(e.start).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST · 조사 시작 제안 '+e.prepare,null,e);
 }
 if($('seasonmonth')){
  $('seasonmonth').onchange=renderSeasonal;
  $('seasonprivate').onchange=()=>{$('seasonprompt').textContent='';$('seasonstatus').textContent='';};
  for(const e of ['trafficchange','radarchange'])document.addEventListener(e,renderSeasonal);
  renderSeasonal();
 }
 for(const e of ['trafficchange','navertrendchange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
