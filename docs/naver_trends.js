/* Single-query daily relative interest. No live API calls or private key handling. */
'use strict';
(function(root){
 const DAY=86400000,day=t=>new Date(t).toISOString().slice(0,10),stamp=s=>Date.parse(s+'T00:00:00Z');
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(stamp(s))&&day(stamp(s))===s;
 const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase();
 function validate(d){
  if(!d||d.timeUnit!=='date'||!validDate(d.startDate)||!validDate(d.endDate)||d.startDate>d.endDate||stamp(d.endDate)-stamp(d.startDate)>365*DAY||!Array.isArray(d.results)||d.results.length<1||d.results.length>5)throw Error('일간(date) 조회 결과, 최대 366일·5개 그룹만 지원합니다.');
  const titles=new Set();
  const results=d.results.map(g=>{
   if(!g||typeof g.title!=='string'||!g.title.trim()||g.title.length>100||titles.has(norm(g.title))||!Array.isArray(g.data)||g.data.length>366)throw Error('그룹 제목 또는 자료 형식을 확인하세요.');
   titles.add(norm(g.title));const seen=new Set();
   const data=g.data.map(p=>{
    if(!p||!validDate(p.period)||p.period<d.startDate||p.period>d.endDate||seen.has(p.period)||typeof p.ratio!=='number'||!Number.isFinite(p.ratio)||p.ratio<0||p.ratio>100)throw Error('날짜 중복 또는 상대지수 범위 오류 (0~100).');
    seen.add(p.period);return {period:p.period,ratio:p.ratio};
   }).sort((a,b)=>a.period.localeCompare(b.period));
   return {title:g.title.trim(),data};
  });
  return {startDate:d.startDate,endDate:d.endDate,timeUnit:'date',results};
 }
 function manual(startDate,endDate,raw){
  const groups=new Map();
  for(const line of String(raw??'').split(/\r?\n/).filter(x=>x.trim())){
   const p=line.split('|').map(x=>x.trim());
   if(p.length!==3||!/^\d+(?:\.\d+)?$/.test(p[2]))throw Error('날짜 | 그룹명 | 상대지수 형식으로 입력하세요.');
   const key=norm(p[1]);if(!groups.has(key))groups.set(key,{title:p[1],data:[]});
   groups.get(key).data.push({period:p[0],ratio:Number(p[2])});
  }
  return validate({startDate,endDate,timeUnit:'date',results:[...groups.values()]});
 }
 function analyze(input,now=Date.now()){
  const d=validate(input),today=day(now+9*3600000);
  if(d.endDate>=today)throw Error('오늘 이전의 완료된 날짜까지만 분석하세요.');
  const end=stamp(d.endDate),recentStart=day(end-6*DAY),previousStart=day(end-13*DAY),previousEnd=day(end-7*DAY);
  const average=a=>a.length===7?a.reduce((s,p)=>s+p.ratio,0)/7:null;
  const groups=d.results.map(g=>{
   const a=g.data.filter(p=>p.period>=recentStart&&p.period<=d.endDate),b=g.data.filter(p=>p.period>=previousStart&&p.period<=previousEnd);
   const recent=average(a),previous=average(b),delta=recent!==null&&previous!==null?recent-previous:null;
   return {title:g.title,recent,previous,delta,recentN:a.length,previousN:b.length,relativeChange:delta!==null&&previous>0?100*delta/previous:null};
  });
  return {...d,recentStart,previousStart,previousEnd,groups,stale:stamp(today)-end>3*DAY};
 }
 function brief(r,conditions=''){
  const fmt=n=>n===null?'미확인':n.toFixed(2);
  return ['네이버 데이터랩 검색 관심도 조사 요청 V3.2','동일 조회 결과의 상대지수(0~100)이며 절대 검색 횟수·블로그 유입·검색 순위가 아닙니다.','원본 조회 기간: '+r.startDate+' ~ '+r.endDate,'조회 조건(직접 기록): '+(String(conditions).trim().slice(0,500)||'미확인'),'비교: '+r.previousStart+' ~ '+r.previousEnd+' / '+r.recentStart+' ~ '+r.endDate,...r.groups.map(g=>g.title+' | 이전 평균 '+fmt(g.previous)+' ('+g.previousN+'/7일) | 최근 평균 '+fmt(g.recent)+' ('+g.recentN+'/7일) | 차이 '+fmt(g.delta)+' 지수 포인트'),r.stale?'최근 3일을 초과한 자료입니다. 최신 조회 필요.':'자료 종료일을 확인하세요.','서로 다른 요청 결과를 직접 비교하지 마세요. 현재 자료는 사용자 제공 관측값이므로 실제 공식 데이터와 조회 조건을 재확인하고, 최신 뉴스·공식 원문·기존 글·독자 질문과 함께 글감 적합성을 판단하세요.'].join('\n');
 }
 if(typeof module==='object'&&module.exports){module.exports={validate,manual,analyze,brief};return;}
 const $=id=>document.getElementById(id);if(!$('navertrendform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const fmt=n=>n===null?'미확인':n.toFixed(2);
 let result=null;
 root.marketNaverTrends={current:()=>result};
 function clear(){result=null;$('navertrendresults').replaceChildren();$('navertrendcopy').disabled=true;$('navertrendprompt').textContent='';$('navertrendstatus').textContent='';document.dispatchEvent(new Event('navertrendchange'));}
 function render(d){
  clear();if(!$('navertrendconfirm').checked)throw Error('동일한 한 번의 조회 조건에서 나온 자료인지 확인하세요.');
  const r=analyze(d);result=r;
  $('navertrendstatus').textContent=r.startDate+' ~ '+r.endDate+' · 일간 상대지수'+(r.stale?' · 오래된 종료일':'');
  const area=$('navertrendresults');area.append(make('p','이전 '+r.previousStart+' ~ '+r.previousEnd+' / 최근 '+r.recentStart+' ~ '+r.endDate));
  for(const g of r.groups){
   const c=make('article');c.append(make('h3',g.title),make('p','이전 평균 '+fmt(g.previous)+' ('+g.previousN+'/7일) · 최근 평균 '+fmt(g.recent)+' ('+g.recentN+'/7일)'));
   c.append(make('p',g.delta===null?'비교 보류: 7일 모두 입력 필요':'변화 '+fmt(g.delta)+' 지수 포인트'+(g.relativeChange===null?' · 이전 평균 0, 증감률 계산 불가':' · 상대지수 증감 '+fmt(g.relativeChange)+'%')));
   const b=make('button','관련 뉴스 검색');b.type='button';b.onclick=()=>root.marketSourceSearch?.setKeyword(g.title);c.append(b);area.append(c);
  }
  $('navertrendcopy').disabled=false;document.dispatchEvent(new Event('navertrendchange'));
 }
 $('navertrendform').onsubmit=e=>{e.preventDefault();try{render(manual($('navertrendstart').value,$('navertrendend').value,$('navertrendtext').value));}catch(err){$('navertrendstatus').textContent=err.message;}};
 $('navertrendjson').onchange=async e=>{const f=e.target.files[0];if(!f)return;clear();try{if(f.size>1000000)throw Error('JSON 최대 1MB');render(JSON.parse(await f.text()));}catch(err){$('navertrendstatus').textContent=err.message;}finally{e.target.value='';}};
 for(const id of ['navertrendstart','navertrendend','navertrendtext','navertrendconfirm','navertrendconditions'])$(id).addEventListener('input',clear);
 $('navertrendcopy').onclick=async()=>{if(!result)return;const s=brief(result,$('navertrendconditions').value);try{await navigator.clipboard.writeText(s);$('navertrendstatus').textContent='조사 요청문 복사 완료';}catch{$('navertrendprompt').textContent=s;}};
 const today=Date.now()+9*3600000;$('navertrendstart').value=day(today-14*DAY);$('navertrendend').value=day(today-DAY);
})(typeof window!=='undefined'?window:globalThis);
