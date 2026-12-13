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
 if(typeof module==='object'&&module.exports){module.exports={windows,recurring,trendEvidence,prompt};return;}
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
 $('evergreenstash').onclick=()=>{const k=$('evergreentopic').value.trim();if(k)root.marketPlanner?.addTopic(k);};
 for(const e of ['trafficchange','navertrendchange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
