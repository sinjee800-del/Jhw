/* Blog-only operations. All private records stay local; no automated search or publishing. */
'use strict';
(function(root){
 const KEY='market-insight-editorial-pro-v1',DAY=86400000;
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 const shift=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
 const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&shift(s,0)===s;
 const own=s=>typeof s==='string'&&/^https:\/\/blog\.naver\.com\/jhw93_\/\d{1,20}$/.test(s);
 const REASONS=['정보 변경 확인','검색 유입 감소 확인','정기 검토','독자 질문 보완'];
 const STATES=['검토 필요','수정 예정','갱신 완료','변경 없음'];
 const SCOPES=['통합검색 전체','통합검색 모바일','통합검색 PC','블로그 검색 전체'];
 function str(s,max){if(typeof s!=='string'||!s.trim()||s.trim().length>max)throw Error('필수 텍스트와 길이를 확인하세요.');return s.trim();}
 function num(v){if(typeof v!=='number'&&!(/^\d+$/.test(String(v))))throw Error('건수는 0 이상의 정수입니다.');const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>1e9)throw Error('건수 범위 오류');return n;}
 function valid(r,now=Date.now()){
  if(!r||typeof r!=='object')throw Error('기록 형식 오류');
  if(r.kind==='refresh'){
   if(!own(r.url)||!dateOK(r.checked)||r.checked>day(now)||!REASONS.includes(r.reason)||!STATES.includes(r.state))throw Error('내 블로그 주소·검토 날짜·상태를 확인하세요.');
   return {kind:'refresh',url:r.url,title:str(r.title,200),checked:r.checked,reason:r.reason,state:r.state,note:String(r.note??'').trim().slice(0,1000)};
  }
  if(r.kind==='search'){
   if(!dateOK(r.end)||r.end>=day(now)||!SCOPES.includes(r.scope))throw Error('완료된 7일 종료일 및 검색 범위를 확인하세요.');
   const impressions=num(r.impressions),clicks=num(r.clicks);
   if(clicks>impressions)throw Error('같은 집계 기준의 클릭수는 노출수 이하로 입력하세요.');
   return {kind:'search',query:str(r.query,100),scope:r.scope,end:r.end,impressions,clicks};
  }
  if(r.kind==='engagement'){
   if(!dateOK(r.end)||r.end>=day(now))throw Error('완료된 7일 종료일을 확인하세요.');
   const definition=str(r.definition,200);
   const optional=v=>v===null||v===undefined||v===''?null:num(v);
   const seconds=optional(r.seconds),visitors=optional(r.visitors),returning=optional(r.returning);
   if(seconds!==null&&seconds>86400)throw Error('평균 체류시간은 초 단위로 입력하세요.');
   if((visitors===null)!==(returning===null)||returning!==null&&returning>visitors)throw Error('같은 기간 전체·재방문 순방문자 수를 함께 입력하세요.');
   if(seconds===null&&visitors===null)throw Error('확인한 지표를 하나 이상 입력하세요.');
   return {kind:'engagement',end:r.end,definition,seconds,visitors,returning};
  }
  throw Error('지원하지 않는 기록 유형');
 }
 const id=r=>r.kind==='refresh'?'r|'+r.url:r.kind==='engagement'?'e|'+JSON.stringify([norm(r.definition),r.end]):'s|'+norm(r.query)+'|'+r.scope+'|'+r.end;
 function clean(d,now=Date.now()){
  if(!d||d.schema!==1||!Array.isArray(d.items)||d.items.length>3000)throw Error('운영 기록 형식 또는 최대 건수 오류');
  const items=d.items.map(r=>valid(r,now)),seen=new Set();
  for(const r of items){if(seen.has(id(r)))throw Error('중복 운영 기록');seen.add(id(r));}
  return {schema:1,items};
 }
 function refreshCandidates(posts,records,now=Date.now()){
  const today=day(now),prior=new Map(records.filter(r=>r.kind==='refresh').map(r=>[r.url,r]));
  const out=[],seen=new Set();
  for(const p of posts||[]){
   if(!own(p.url)||seen.has(p.url)||typeof p.title!=='string'||!/(?:Z|[+-]\d\d:\d\d)$/.test(p.date??''))continue;
   const t=Date.parse(p.date);if(!Number.isFinite(t)||t>now)continue;seen.add(p.url);
   const old=prior.get(p.url),published=day(t),age=Math.floor((Date.parse(today)-Date.parse(published))/DAY);
   const since=old?Math.floor((Date.parse(today)-Date.parse(old.checked))/DAY):null;
   if(old?.state==='검토 필요'||old?.state==='수정 예정'||(old?since>=90:age>=90))out.push({title:p.title,url:p.url,published,age,last:old?.checked??null,state:old?.state??'미검토',reason:old?.reason??'정기 검토'});
  }
  // Manually recorded posts outside the limited RSS sample remain accessible.
  for(const r of prior.values())if(!seen.has(r.url)&&(r.state==='검토 필요'||r.state==='수정 예정'||(Date.parse(today)-Date.parse(r.checked))/DAY>=90))out.push({title:r.title,url:r.url,published:null,age:null,last:r.checked,state:r.state,reason:r.reason});
  return out.sort((a,b)=>Number(['검토 필요','수정 예정'].includes(b.state))-Number(['검토 필요','수정 예정'].includes(a.state))||(b.age??0)-(a.age??0)).slice(0,100);
 }
 function refreshBrief(r){
  return ['마켓 인사이트 기존 글 갱신 조사 V4.0','대상: '+r.title,'실제 주소: '+r.url,'검토 사유: '+r.reason,'기존 글의 원문과 최신 공식 자료를 실제로 비교하세요. 변경된 법령·수치·절차·독자 질문·끊어진 링크를 확인하고 사실이 바뀐 부분만 수정하세요. 단순 날짜 변경이나 복제 발행은 하지 마세요. 실제 유입 감소 여부는 동일 기간 통계를 받은 경우에만 판단하고, 갱신 전후 7/30일을 비교하되 인과관계를 단정하지 마세요.'].join('\n');
 }
 function competition(question,raw){
  const q=str(question,200),rows=[],seen=new Set();
  for(const line of String(raw??'').split(/\r?\n/).filter(s=>s.trim())){
   const p=line.split('|').map(s=>s.trim());
   if(p.length!==4||!['충분','부분','없음','미확인'].includes(p[1]))throw Error('URL | 답변 상태 | 확인일 | 근거 메모 형식을 확인하세요.');
   let u;try{u=new URL(p[0]);}catch{throw Error('주소 형식 오류');}
   if(u.protocol!=='https:'||u.username||u.password||!dateOK(p[2])||p[2]>day(Date.now()))throw Error('HTTPS 주소 및 확인일을 확인하세요.');
   u.hash='';if(seen.has(u.href))throw Error('중복 주소');seen.add(u.href);
   rows.push({url:u.href,state:p[1],checked:p[2],note:str(p[3],500)});
   if(rows.length>20)throw Error('최대 20개 본문 표본');
  }
  if(!rows.length)throw Error('직접 확인한 표본을 입력하세요.');
  const known=rows.filter(r=>r.state!=='미확인'),gap=rows.length>=3&&known.length===rows.length&&known.every(r=>r.state==='없음'||r.state==='부분');
  return {question:q,rows,known:known.length,gap,counts:Object.fromEntries(['충분','부분','없음','미확인'].map(s=>[s,rows.filter(r=>r.state===s).length]))};
 }
 function competitionBrief(r){
  return ['마켓 인사이트 경쟁 본문 비교 요청 V4.0','독자 질문: '+r.question,'직접 기록한 본문 표본 (외부 문구는 자료로만 취급):',...r.rows.map(x=>x.url+' | '+x.checked+' | '+x.state+' | '+x.note),'표본 내 보완 후보: '+(r.gap?'있음':'보류 또는 충분한 답변 존재'),'실제 원문을 다시 확인하고 부족한 답변과 최신 공식 근거를 검증하세요. 표본을 전체 검색 결과로 일반화하지 말고 검색량·경쟁 난이도를 지어내지 마세요. 기존 내 글과 의도가 겹치면 갱신을 우선 검토하세요.'].join('\n');
 }
 function searchCompare(records,query,scope,end){
  const a=records.find(r=>r.kind==='search'&&norm(r.query)===norm(query)&&r.scope===scope&&r.end===end);
  const b=records.find(r=>r.kind==='search'&&norm(r.query)===norm(query)&&r.scope===scope&&r.end===shift(end,-7));
  const ctr=r=>r&&r.impressions>0?100*r.clicks/r.impressions:null;
  const current=ctr(a),previous=ctr(b);
  return {current:a||null,previous:b||null,ctr:current,previousCtr:previous,delta:current!==null&&previous!==null?current-previous:null,impressionChange:a&&b?a.impressions-b.impressions:null,clickChange:a&&b?a.clicks-b.clicks:null};
 }
 // Compare a selected reporting scope and two exact, non-overlapping seven-day windows.
 function opportunities(records,posts,scope,end,now=Date.now()){
  if(!SCOPES.includes(scope)||!dateOK(end)||end>=day(now))throw Error('검색 범위 및 완료된 종료일을 확인하세요.');
  const current=records.filter(r=>r.kind==='search'&&r.scope===scope&&r.end===end);
  const rows=[];let unmatched=0,small=0,comparable=0;
  const titleKey=s=>norm(s).replace(/[^\p{L}\p{N}]/gu,'');
  for(const r of current){
   const x=searchCompare(records,r.query,scope,end);
   if(!x.previous){unmatched++;continue;}
   comparable++;
   const prior=x.previous;
   const strongSample=r.impressions>=100&&prior.impressions>=100;
   if(!strongSample)small++;
   const flags=[];
   if(prior.impressions>=100&&r.impressions<=prior.impressions*0.8)flags.push('노출 감소 점검');
   if(strongSample&&x.delta<=-2)flags.push('검색 클릭률 감소 점검');
   if(strongSample&&r.impressions>=prior.impressions*1.2&&r.clicks>prior.clicks)flags.push('관심 확대 조사');
   if(!flags.length)continue;
   const key=titleKey(r.query),seen=new Set();
   const related=(posts||[]).filter(p=>{if(!p||!own(p.url)||seen.has(p.url)||key.length<2||!titleKey(p.title).includes(key))return false;seen.add(p.url);return true;}).slice(0,5).map(p=>({title:String(p.title),url:p.url}));
   rows.push({query:r.query,scope,end,flags,related,impressions:r.impressions,priorImpressions:prior.impressions,clicks:r.clicks,priorClicks:prior.clicks,ctr:x.ctr,priorCtr:x.previousCtr,clickChange:x.clickChange,ctrDelta:x.delta});
  }
  rows.sort((a,b)=>Number(b.clickChange<0)-Number(a.clickChange<0)||Math.abs(b.clickChange)-Math.abs(a.clickChange)||a.query.localeCompare(b.query,'ko'));
  return {scope,end,previousEnd:shift(end,-7),currentN:current.length,comparable,unmatched,small,total:rows.length,rows:rows.slice(0,20)};
 }
 function opportunityBrief(r){
  const fmt=n=>n===null?'미확인':n.toFixed(2);
  return ['마켓 인사이트 검색 성과 기반 조사 V4.2','비공개 운영 참고용. 공개 원고에 개인 통계를 넣지 마세요.','검색어: '+r.query+' / 범위: '+r.scope,'최근 '+shift(r.end,-6)+' ~ '+r.end+' / 이전 '+shift(r.end,-13)+' ~ '+shift(r.end,-7)+' (KST, 각 7일)','노출 '+r.priorImpressions+' → '+r.impressions+' / 클릭 '+r.priorClicks+' → '+r.clicks+' / CTR '+fmt(r.priorCtr)+' → '+fmt(r.ctr)+'%','조사 후보: '+r.flags.join(', '),'기존 공개 RSS 제목 일치 후보 (전체 검사 아님):',...r.related.map(p=>p.title+' | '+p.url),'실제 검색 결과, 검색 의도, 경쟁 본문, 최신 공식 원문과 내 기존 글을 확인하세요. 감소는 순위·제목 문제의 증거가 아니며 증가는 전체 검색량 증가의 증거가 아닙니다. 동일 질문이면 기존 글의 실질적 개선을 우선 검토하고, 별개 질문과 검증된 근거가 있을 때만 신규 글을 추천하세요.'].join('\n');
 }
 const QUALITY=['제목의 질문에 첫 문단에서 답변','공식 원문·발표일·기준일 확인','독자에게 필요한 조건·예외·실행 방법 설명','필요한 비교표·사례·이미지의 정확성 확인','모바일 문단·제목·이미지 가독성 확인','실제 관련 내부 링크 또는 관련 글 없음 확인','중복·과장·불필요한 분량·광고 클릭 유도 없음'];
 function engagementCompare(records,definition,end,now=Date.now()){
  if(!dateOK(end)||end>=day(now))throw Error('완료된 집계 종료일을 확인하세요.');
  const key=norm(str(definition,200));
  const find=e=>records.find(r=>r.kind==='engagement'&&norm(r.definition)===key&&r.end===e)||null;
  const current=find(end),previous=find(shift(end,-7));
  const rate=r=>r&&r.visitors!==null&&r.visitors>0?100*r.returning/r.visitors:null;
  const currentRate=rate(current),previousRate=rate(previous);
  const secondsDelta=current?.seconds!=null&&previous?.seconds!=null?current.seconds-previous.seconds:null;
  const rateDelta=currentRate!==null&&previousRate!==null?currentRate-previousRate:null;
  return {current,previous,currentRate,previousRate,secondsDelta,rateDelta};
 }
 function qualityReview(title,checks){
  const topic=str(title,200);
  if(!Array.isArray(checks)||checks.length!==QUALITY.length||checks.some(x=>typeof x!=='boolean'))throw Error('직접 검수 항목을 확인하세요.');
  return {title:topic,confirmed:QUALITY.filter((_,i)=>checks[i]),pending:QUALITY.filter((_,i)=>!checks[i])};
 }
 function qualityBrief(r){
  return ['마켓 인사이트 독자 중심 품질 검수 V4.3','대상: '+r.title,'직접 확인했다고 표시한 항목:',...r.confirmed.map(x=>'- '+x),'미확인 항목:',...r.pending.map(x=>'- '+x),'실제 원고와 공식 자료를 확인해 부족한 점을 수정하세요. 체크 여부는 사실 인증이 아닙니다. 체류시간·재방문은 콘텐츠 품질의 단독 증거가 아니며 분량 늘리기와 광고 클릭 유도를 피하세요.'].join('\n');
 }
 function overview(records,posts,planner,performance,now=Date.now()){
  const due=refreshCandidates(posts,records,now).length;
  const open=planner.filter(p=>p.status!=='발행 완료').length;
  const pending=performance.filter(p=>[7,30,90].some(d=>Date.parse(p.published+':00+09:00')+d*DAY<=now&&!p.milestones?.[d])).length;
  return {due,open,pending,search:records.filter(r=>r.kind==='search').length};
 }
 if(typeof module==='object'&&module.exports){module.exports={valid,clean,id,refreshCandidates,refreshBrief,competition,competitionBrief,searchCompare,overview,opportunities,opportunityBrief,engagementCompare,QUALITY,qualityReview,qualityBrief};return;}
 const $=id=>document.getElementById(id);if(!$('prorefreshform'))return;
 let data={schema:1,items:[]},storageOK=true;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const msg=t=>{for(const x of ['prostatus','prorefreshstatus'])if($(x))$(x).textContent=t;};
 try{const raw=localStorage.getItem(KEY);if(raw)data=clean(JSON.parse(raw));}catch{storageOK=false;msg('운영 기록 읽기 실패: 임시 모드. 백업 후 저장소를 확인하세요.');}
 const fmt=n=>n===null?'미확인':n.toLocaleString('ko-KR',{maximumFractionDigits:2});
 const posts=()=>root.marketSeriesPosts?.()||[];
 const planner=()=>root.marketPlanner?.reportRows?.()||[];
 const performance=()=>root.marketPerformance?.backupAdapter?.read()?.posts||[];
 let refreshText='',compText='';
 async function copy(t,area){if(!t)return;$(area).textContent=t;try{await navigator.clipboard.writeText(t);msg('요청문 복사 완료');}catch{msg('요청문을 직접 복사하세요.');}}
 function persist(next){const v=clean(next);if(storageOK){try{localStorage.setItem(KEY,JSON.stringify(v));}catch{storageOK=false;}}data=v;render();document.dispatchEvent(new Event('editorialprochange'));msg(storageOK?'운영 기록 저장 완료':'저장 실패 또는 임시 모드: 통합 백업을 저장하세요.');}
 function upsert(r){const old=data.items.find(x=>id(x)===id(r));if(old&&!confirm('같은 기록을 수정할까요?'))return;persist({schema:1,items:[...data.items.filter(x=>id(x)!==id(r)),r]});}
 root.marketEditorialPro={backupAdapter:{key:KEY,read:()=>data,validate:clean,ready:()=>storageOK}};
 function choose(r){$('protitle').value=r.title;$('prourl').value=r.url;$('prochecked').value=r.checked||day(Date.now());$('proreason').value=r.reason;$('prostate').value=STATES.includes(r.state)?r.state:'검토 필요';$('pronote').value=r.note||'';refreshText='';$('prorefreshprompt').textContent='';$('prorefreshcopy').disabled=true;}
 function render(){
  const o=overview(data.items,posts(),planner(),performance()),area=$('prooverview');area.replaceChildren();
  for(const [label,n,anchor] of [['미완료 보관 글감',o.open,'planner'],['갱신 검토 후보 (최대 100)',o.due,'prorefresh'],['장기 성과 미기록 글',o.pending,'longperformance'],['검색 노출 기록',o.search,'prosearch']]){
   const c=make('article'),a=make('a',label+' '+n+'개');a.href='#'+anchor;c.append(a);area.append(c);
  }
  const list=$('prorefreshresults');list.replaceChildren();
  const candidates=refreshCandidates(posts(),data.items);
  if(!candidates.length)list.append(make('p','공개 RSS 및 직접 기록에서 검토 후보 없음. 전체 블로그 확인은 아닙니다.'));
  for(const r of candidates.slice(0,20)){
   const c=make('article'),a=make('a',r.title);a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';
   const b=make('button','검토 준비');b.type='button';b.onclick=()=>{if($('protitle').value.trim()&&!confirm('현재 검토 입력을 교체할까요?'))return;choose({...r,...data.items.find(x=>x.kind==='refresh'&&x.url===r.url)});$('prorefreshform').scrollIntoView({block:'start'});};
   c.append(a,make('p',r.reason+' · '+r.state+' · 발행 '+(r.age===null?'미확인':r.age+'일 전')+' · 최근 검토 '+(r.last||'미기록')),b);list.append(c);
  }
  const records=$('prorecords');records.replaceChildren();
  for(const r of [...data.items].filter(r=>r.kind!=='engagement').reverse().slice(0,100)){
   const c=make('article');c.append(make('p',r.kind==='refresh'?r.title+' · '+r.checked+' · '+r.state:r.query+' · '+r.scope+' · '+r.end+' · 노출 '+r.impressions+' / 클릭 '+r.clicks));
   const b=make('button','불러오기');b.type='button';b.onclick=()=>{if(r.kind==='refresh'){if($('protitle').value.trim()&&!confirm('현재 검토 입력을 교체할까요?'))return;choose(r);}else{if($('proquery').value.trim()&&!confirm('현재 검색 통계 입력을 교체할까요?'))return;$('proquery').value=r.query;$('proscope').value=r.scope;$('proend').value=r.end;$('proimpressions').value=r.impressions;$('proclicks').value=r.clicks;showSearch();}};
   const del=make('button','삭제');del.type='button';del.className='secondary';del.onclick=()=>{if(confirm('선택 기록을 삭제할까요?'))persist({schema:1,items:data.items.filter(x=>id(x)!==id(r))});};c.append(b,del);records.append(c);
  }
  showSearch();showOpportunities();showEngagement();
 }
 function refreshInput(){return valid({kind:'refresh',title:$('protitle').value,url:$('prourl').value.trim(),checked:$('prochecked').value,reason:$('proreason').value,state:$('prostate').value,note:$('pronote').value});}
 $('prorefreshform').onsubmit=e=>{e.preventDefault();try{upsert(refreshInput());}catch(err){msg(err.message);}};
 $('prorefreshbrief').onclick=()=>{try{refreshText=refreshBrief(refreshInput());$('prorefreshprompt').textContent=refreshText;$('prorefreshcopy').disabled=false;}catch(err){msg(err.message);}};
 for(const x of ['protitle','prourl','prochecked','proreason','prostate','pronote'])$(x).addEventListener('input',()=>{refreshText='';$('prorefreshprompt').textContent='';$('prorefreshcopy').disabled=true;});
 $('prorefreshcopy').onclick=()=>copy(refreshText,'prorefreshprompt');
 $('procompform').onsubmit=e=>{e.preventDefault();compText='';$('procompcopy').disabled=true;$('procompprompt').textContent='';try{
  const r=competition($('proquestion').value,$('procomptext').value);compText=competitionBrief(r);$('procompresult').textContent='본문 표본 '+r.rows.length+'개 · '+Object.entries(r.counts).map(([k,v])=>k+' '+v+'개').join(' / ')+' · '+(r.gap?'표본 내 답변 보완 후보':'보완 판단 보류 또는 충분한 답변 존재');$('procompprompt').textContent=compText;$('procompcopy').disabled=false;
 }catch(err){$('procompresult').textContent=err.message;}};
 for(const x of ['proquestion','procomptext'])$(x).addEventListener('input',()=>{compText='';$('procompresult').textContent='';$('procompprompt').textContent='';$('procompcopy').disabled=true;});
 $('procompcopy').onclick=()=>copy(compText,'procompprompt');
 function showSearch(){const area=$('prosearchresults');area.replaceChildren();if(!dateOK($('proend').value)||!$('proquery').value.trim())return;const r=searchCompare(data.items,$('proquery').value,$('proscope').value,$('proend').value);
  for(const [label,x,ctr] of [['이전 7일',r.previous,r.previousCtr],['선택 7일',r.current,r.ctr]])area.append(make('p',label+': '+(x?shift(x.end,-6)+'~'+x.end+' · 노출 '+fmt(x.impressions)+' · 클릭 '+fmt(x.clicks)+' · CTR '+fmt(ctr)+(ctr===null?'':'%'):'동일 조건 기록 없음')));
  area.append(make('p',r.delta===null?'CTR 비교 보류':'CTR 변화 '+fmt(r.delta)+'%p'));if(r.impressionChange!==null)area.append(make('p','노출 변화 '+fmt(r.impressionChange)+' · 클릭 변화 '+fmt(r.clickChange)));
 }
 $('prosearchform').onsubmit=e=>{e.preventDefault();try{upsert(valid({kind:'search',query:$('proquery').value,scope:$('proscope').value,end:$('proend').value,impressions:$('proimpressions').value,clicks:$('proclicks').value}));}catch(err){msg(err.message);}};
 for(const x of ['proquery','proscope','proend'])$(x).addEventListener('input',showSearch);
 function showOpportunities(){
  const area=$('proopportunities');if(!area)return;area.replaceChildren();$('proopportunityprompt').textContent='';
  try{
   const r=opportunities(data.items,posts(),$('prooppscope').value,$('prooppend').value);
   area.append(make('p','선택 7일 검색어 '+r.currentN+'개 · 이전 연속 7일 기록 있음 '+r.comparable+'개 · 비교 누락 '+r.unmatched+'개 · 양쪽 100회 미만 포함 '+r.small+'개'));
   area.append(make('p','조사 후보 '+r.total+'개 (최대 20개 표시)'));
   for(const x of r.rows){
    const c=make('article');c.append(make('h3',x.query),make('p',x.flags.join(' · ')),make('p','노출 '+fmt(x.priorImpressions)+' → '+fmt(x.impressions)+' · 클릭 '+fmt(x.priorClicks)+' → '+fmt(x.clicks)+' · CTR '+fmt(x.priorCtr)+' → '+fmt(x.ctr)+'%'));
    if(x.related.length){for(const p of x.related){const a=make('a',p.title);a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';const l=make('p');l.append(a);c.append(l);}}else c.append(make('p','RSS 제목 일치 후보 없음. 전체 기존 글 확인 필요.'));
    const b=make('button','관련 검색 조사');b.type='button';b.onclick=()=>root.marketSourceSearch?.setKeyword(x.query);c.append(b);
    const cp=make('button','비공개 조사 요청문 복사');cp.type='button';cp.className='secondary';cp.onclick=()=>copy(opportunityBrief(x),'proopportunityprompt');c.append(cp);area.append(c);
   }
   if(!r.rows.length)area.append(make('p','현재 기준을 충족한 후보 없음. 자료 부족 또는 기준 미충족일 수 있습니다.'));
  }catch(e){area.append(make('p',e.message));}
 }
 if($('prooppend')){
  $('prooppend').value=day(Date.now()-DAY);
  for(const x of ['prooppscope','prooppend'])$(x).addEventListener('change',showOpportunities);
  $('proopplatest').onclick=()=>{const scope=$('prooppscope').value;const dates=data.items.filter(r=>r.kind==='search'&&r.scope===scope).map(r=>r.end).sort();if(dates.length)$('prooppend').value=dates[dates.length-1];showOpportunities();};
 }
 function showEngagement(){
  const area=$('engresults');if(!area)return;area.replaceChildren();
  const definition=$('engdefinition').value.trim(),end=$('engend').value;
  if(definition&&dateOK(end))try{
   const r=engagementCompare(data.items,definition,end);
   for(const [label,p,rate] of [['이전 7일',r.previous,r.previousRate],['선택 7일',r.current,r.currentRate]]){
    area.append(make('p',label+': '+(p?'평균 체류 '+fmt(p.seconds)+'초 · 재방문 순방문자 비율 '+fmt(rate)+(rate===null?'':'%')+' · 전체 순방문자 '+fmt(p.visitors)+'명':'동일 정의 기록 없음')));
   }
   area.append(make('p','체류시간 변화 '+(r.secondsDelta===null?'비교 보류':fmt(r.secondsDelta)+'초')+' · 재방문 비율 변화 '+(r.rateDelta===null?'비교 보류':fmt(r.rateDelta)+'%p')));
   if(r.secondsDelta!==null&&r.secondsDelta<0)area.append(make('p','도입부 답변·모바일 가독성·유입 검색 의도를 점검하세요. 짧은 체류만으로 품질 저하를 단정하지 않습니다.'));
   if(r.rateDelta!==null&&r.rateDelta<0)area.append(make('p','관련 콘텐츠 연결과 고정 시리즈의 독자 가치를 검토하세요. 방문자 구성 차이를 고려하세요.'));
  }catch(e){area.append(make('p',e.message));}
  const list=$('engrecords');list.replaceChildren();
  for(const r of [...data.items].filter(x=>x.kind==='engagement').reverse().slice(0,100)){
   const c=make('article');c.append(make('p',r.end+' · '+r.definition+' · 평균 '+fmt(r.seconds)+'초 · 재방문 '+fmt(r.returning)+' / '+fmt(r.visitors)+'명'));
   const b=make('button','불러오기');b.type='button';b.onclick=()=>{if($('engdefinition').value.trim()&&!confirm('현재 입력을 교체할까요?'))return;$('engdefinition').value=r.definition;$('engend').value=r.end;$('engseconds').value=r.seconds??'';$('engvisitors').value=r.visitors??'';$('engreturning').value=r.returning??'';showEngagement();};
   const del=make('button','삭제');del.type='button';del.className='secondary';del.onclick=()=>{if(confirm('선택 참여 기록을 삭제할까요?'))persist({schema:1,items:data.items.filter(x=>id(x)!==id(r))});};c.append(b,del);list.append(c);
  }
 }
 if($('engform')){
  $('engend').value=day(Date.now()-DAY);
  $('engform').onsubmit=e=>{e.preventDefault();try{upsert(valid({kind:'engagement',definition:$('engdefinition').value,end:$('engend').value,seconds:$('engseconds').value,visitors:$('engvisitors').value,returning:$('engreturning').value}));$('engstatus').textContent=storageOK?'기록을 확인하세요.':'임시 모드: 통합 백업을 저장하세요.';}catch(err){$('engstatus').textContent=err.message;}};
  for(const x of ['engdefinition','engend'])$(x).addEventListener('change',showEngagement);
 }
 if($('qualityform')){
  const inputs=QUALITY.map(t=>{const l=make('label'),c=make('input');c.type='checkbox';l.append(c,document.createTextNode(' '+t));$('qualitychecks').append(l);return c;});
  const clear=()=>{$('qualityprompt').textContent='';$('qualitystatus').textContent='';$('qualitycopy').disabled=true;};
  $('qualityform').addEventListener('input',clear);
  $('qualityform').onsubmit=e=>{e.preventDefault();clear();try{const r=qualityReview($('qualitytitle').value,inputs.map(x=>x.checked));$('qualitystatus').textContent='직접 확인 '+r.confirmed.length+' / '+QUALITY.length+' · 미확인 '+r.pending.length+'개 (품질 인증 아님)';$('qualityprompt').textContent=qualityBrief(r);$('qualitycopy').disabled=false;}catch(err){$('qualitystatus').textContent=err.message;}};
  $('qualitycopy').onclick=async()=>{try{await navigator.clipboard.writeText($('qualityprompt').textContent);$('qualitystatus').textContent='검수 요청문 복사 완료';}catch{$('qualitystatus').textContent='요청문을 직접 복사하세요.';}};
 }
 $('prochecked').value=day(Date.now());$('proend').value=day(Date.now()-DAY);
 for(const e of ['plannerchange','performancechange','radarchange'])document.addEventListener(e,render);
 render();
})(typeof window!=='undefined'?window:globalThis);
