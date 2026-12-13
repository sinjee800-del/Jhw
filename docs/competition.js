/* Title sample analysis only; no search engine scraping or ranking estimates. */
'use strict';
(function(root){
 const ANGLES={
  '원인·배경':['이유','원인','배경','왜'],
  '수치·비교':['비교','얼마','수치','금액','통계','그래프'],
  '일정·시행':['일정','시행','언제','날짜','기간','시점'],
  '대상·조건':['대상','자격','조건','기준','신청'],
  '생활 영향':['월급','부담','생활','영향','가계','직장인'],
  '공식 근거':['공식','보도자료','법령','공시','통계청'],
  '전망·위험':['전망','위험','변수','주의','리스크'],
  '질문·실천':['방법','확인','체크','Q&A','주의사항']
 };
 const norm=s=>String(s??'').toLowerCase().replace(/[^가-힣a-z0-9]/g,'');
 function analyze(keyword,values){
  const k=norm(keyword);if(k.length<2)throw Error('분석할 키워드를 두 글자 이상 입력하세요.');
  if(!Array.isArray(values))throw Error('제목 목록 형식 오류');
  const unique=new Map();
  for(const v of values.slice(0,1000)){
   const t=String(v??'').trim().slice(0,500),n=norm(t);
   if(n&&!unique.has(n))unique.set(n,t);
   if(unique.size>=100)break;
  }
  const titles=[...unique.values()];
  const matches=titles.filter(t=>norm(t).includes(k));
  const angles=Object.entries(ANGLES).map(([label,terms])=>{
   const hits=matches.filter(t=>terms.some(term=>norm(t).includes(norm(term))));
   return {label,count:hits.length,share:matches.length?100*hits.length/matches.length:null,hits};
  });
  return {keyword:String(keyword).trim().slice(0,100),sample:titles.length,matched:matches.length,matches,angles,unseen:matches.length>=5?angles.filter(a=>a.count===0).map(a=>a.label):[],sufficient:matches.length>=5};
 }
 function prompt(r){
  if(!r.matched)return '';
  return ['마켓 인사이트 경쟁 제목 표본 분석','주제: '+r.keyword,'입력 고유 제목 '+r.sample+'개 / 키워드 직접 포함 '+r.matched+'개','관점별 제목 출현: '+r.angles.map(a=>a.label+' '+a.count+'개').join(', '),'표본 5개 이상에서 미관측된 관점: '+(r.sufficient?(r.unseen.join(', ')||'없음'):'표본 부족으로 판단 보류'),'제목만 비교한 결과입니다. 실제 검색량·검색 순위·경쟁 난이도·본문 누락을 추정하지 마세요. 실제 경쟁 글과 공식 자료를 확인해 차별화할 관점, 검색형 제목, 독자에게 필요한 질문 및 출처를 제안하세요.'].join('\n');
 }
 const api={analyze,prompt};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id);
 if(!$('compform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 function clear(){ $('compresult').replaceChildren();$('compprompt').textContent='';$('compcopy').disabled=true;$('compstatus').textContent=''; }
 root.marketCompetition={setKeyword:k=>{clear();$('compkeyword').value=String(k).slice(0,100);$('comptitles').value='';$('compform').scrollIntoView({block:'start'});}};
 $('compform').onsubmit=e=>{
  e.preventDefault();clear();
  try{
   const r=analyze($('compkeyword').value,$('comptitles').value.split(/\r?\n/));
   $('compstatus').textContent='고유 제목 '+r.sample+'개 · 키워드 직접 포함 '+r.matched+'개 (최대 100개 제목)';
   const area=$('compresult');
   if(!r.matched){area.append(make('p','키워드를 직접 포함한 제목이 없습니다. 검색한 제목과 키워드를 다시 확인하세요.'));return;}
   if(!r.sufficient)area.append(make('p','직접 일치 제목이 5개 미만이므로 차별화 관점 추천을 보류합니다.'));
   for(const a of r.angles){
    const label=make('p',a.label+' · '+a.count+'/'+r.matched+'개 ('+Math.round(a.share)+'%)');
    const bar=make('progress');bar.max=100;bar.value=a.share;bar.setAttribute('aria-label',a.label);area.append(label,bar);
    if(a.hits.length){const d=make('details'),ul=make('ul');d.append(make('summary','해당 제목 보기'));for(const h of a.hits)ul.append(make('li',h));d.append(ul);area.append(d);}
   }
   if(r.sufficient)area.append(make('p','표본 제목에서 드러나지 않은 관점: '+(r.unseen.join(', ')||'없음')+'. 실제 본문을 확인하세요.'));
   $('compprompt').textContent=prompt(r);$('compcopy').disabled=false;
  }catch(err){$('compstatus').textContent=err.message;}
 };
 for(const id of ['compkeyword','comptitles'])$(id).addEventListener('input',clear);
 $('compcopy').onclick=async()=>{try{await navigator.clipboard.writeText($('compprompt').textContent);$('compstatus').textContent='분석 요청문 복사 완료';}catch{$('compstatus').textContent='요청문을 직접 선택해 복사하세요.';}};
})(typeof window!=='undefined'?window:globalThis);
