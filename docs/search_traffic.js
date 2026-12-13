/* Manual observed search-entry counts, never platform-wide search volume. */
'use strict';
(function(root){
 const KEY='market-insight-search-traffic-v1',DAY=86400000;
 const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 function dateOK(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;}
 function validate(r){
  if(!r||!dateOK(r.date)||typeof r.keyword!=='string'||!norm(r.keyword)||r.keyword.length>100||!Number.isSafeInteger(r.count)||r.count<1||r.count>1000000000)throw Error('날짜·검색어·유입 건수를 확인하세요.');
  return {date:r.date,keyword:r.keyword.trim(),count:r.count};
 }
 function parse(date,value){
  const rows=[],seen=new Set();
  for(const line of String(value??'').split(/\r?\n/).filter(s=>s.trim())){
   const parts=line.split(/\t|\|/).map(s=>s.trim());
   if(parts.length!==2||!/^\d+$/.test(parts[1]))throw Error('한 줄에 검색어 | 실제 유입 건수를 입력하세요. 비율(%)은 입력하지 마세요.');
   const r=validate({date,keyword:parts[0],count:Number(parts[1])}),k=norm(r.keyword);
   if(seen.has(k))throw Error('같은 날짜의 중복 검색어를 제거하세요.');seen.add(k);rows.push(r);
   if(rows.length>200)throw Error('하루 최대 200개 검색어입니다.');
  }
  if(!rows.length)throw Error('검색어 기록을 입력하세요.');return rows;
 }
 function clean(data){
  if(!data||data.schema!==1||!Array.isArray(data.rows)||data.rows.length>10000)throw Error('백업 형식 또는 기록 수 오류');
  const rows=data.rows.map(validate),seen=new Set();
  for(const r of rows){const key=r.date+'|'+norm(r.keyword);if(seen.has(key))throw Error('중복 날짜·검색어');seen.add(key);}return rows;
 }
 function summarize(rows,days=30,now=Date.now()){
  if(![7,30,90].includes(days))throw Error('기간 오류');
  const start=day(now-days*DAY),end=day(now-DAY),active=rows.filter(r=>r.date>=start&&r.date<=end);
  const map=new Map();
  for(const r of active){const k=norm(r.keyword);if(!map.has(k))map.set(k,{keyword:r.keyword,count:0,dates:new Set()});const g=map.get(k);g.count+=r.count;g.dates.add(r.date);}
  return {start,end,days:new Set(active.map(r=>r.date)).size,terms:[...map.values()].map(g=>({keyword:g.keyword,count:g.count,days:g.dates.size})).sort((a,b)=>b.count-a.count||a.keyword.localeCompare(b.keyword,'ko'))};
 }
 function related(rows,topic,now=Date.now()){
  const k=norm(topic);if(k.length<2)return [];
  return summarize(rows,30,now).terms.filter(r=>norm(r.keyword).includes(k)).slice(0,5);
 }
 if(typeof module==='object'&&module.exports){module.exports={parse,clean,summarize,related};return;}
 const $=id=>document.getElementById(id);if(!$('trafficform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 let rows=[],storageOK=true;const msg=s=>{$('trafficstatus').textContent=s;};
 try{const raw=localStorage.getItem(KEY);if(raw)rows=clean(JSON.parse(raw));}catch{storageOK=false;msg('저장소 읽기 실패: 임시 모드입니다.');}
 function persist(next){if(storageOK){try{localStorage.setItem(KEY,JSON.stringify({schema:1,rows:next}));}catch{storageOK=false;msg('저장 실패: 백업 파일을 저장하세요.');}}rows=next;render();document.dispatchEvent(new Event('trafficchange'));}
 function render(){
  const s=summarize(rows,Number($('trafficrange').value)),area=$('trafficresults');area.replaceChildren();
  area.append(make('p',s.start+' ~ '+s.end+' · 입력 날짜 '+s.days+'일 · 고유 검색어 '+s.terms.length+'개'));
  if(!s.terms.length)area.append(make('p','입력 기록 없음'));
  for(const r of s.terms.slice(0,20)){const card=make('article');card.append(make('h3',r.keyword),make('p','기록 유입 '+r.count.toLocaleString('ko-KR')+'건 · '+r.days+'일 관측'));const b=make('button','관련 글감 검색');b.type='button';b.onclick=()=>root.marketSourceSearch?.setKeyword(r.keyword);card.append(b);area.append(card);}
 }
 root.marketSearchTraffic={backupAdapter:{key:KEY,read:()=>({schema:1,rows}),validate:d=>({schema:1,rows:clean(d)}),ready:()=>storageOK},reportRows:()=>rows.map(r=>({...r})),related:topic=>related(rows,topic)};
 $('trafficdate').value=day(Date.now()-DAY);
 $('trafficform').onsubmit=e=>{e.preventDefault();try{const d=$('trafficdate').value;if(d>=day(Date.now()))throw Error('어제 이전 완료 날짜만 입력하세요.');const incoming=parse(d,$('trafficinput').value);if(rows.some(r=>r.date===d)&&!confirm('해당 날짜의 전체 검색어 기록을 교체할까요?'))return;const next=clean({schema:1,rows:[...rows.filter(r=>r.date!==d),...incoming]});msg('날짜별 기록 저장 완료');persist(next);}catch(e){msg(e.message);}};
 $('trafficload').onclick=()=>{const d=$('trafficdate').value;$('trafficinput').value=rows.filter(r=>r.date===d).map(r=>r.keyword+' | '+r.count).join('\n');msg('선택 날짜 기록 불러오기');};
 $('trafficdelete').onclick=()=>{const d=$('trafficdate').value;if(confirm(d+' 날짜의 검색어 기록을 삭제할까요?'))persist(rows.filter(r=>r.date!==d));};
 $('trafficrange').onchange=render;
 $('trafficbackup').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({schema:1,rows},null,2)],{type:'application/json'}));const a=make('a');a.href=u;a.download='market_insight_search_traffic.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 $('trafficrestore').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>3000000)throw Error('파일 크기 제한');const next=clean(JSON.parse(await f.text()));if(next.some(r=>r.date>=day(Date.now())))throw Error('미완료 날짜 포함');if(confirm('전체 검색어 기록을 백업 내용으로 교체할까요?')){msg('복원 완료');persist(next);}}catch(err){msg(err.message);}finally{e.target.value='';}};
 render();document.dispatchEvent(new Event('trafficchange'));
})(typeof window!=='undefined'?window:globalThis);
