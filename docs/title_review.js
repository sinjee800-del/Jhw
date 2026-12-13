/* Editorial heuristic, not a search-ranking prediction. */
'use strict';
(function(root){
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^가-힣a-z0-9]/g,'');
 const INTENTS={
  '이유·배경':['이유','원인','배경','왜'],
  '방법·조건':['방법','신청','조건','자격','대상','절차'],
  '수치·비교':['비교','얼마','금액','수치','차이','가격'],
  '일정·시행':['언제','일정','시행','발표일','기간'],
  '영향·전망':['영향','전망','변화','부담','위험']
 };
 const hype=['무조건','100%보장','충격실화','절대놓치면','무조건오르는','확정수익','역대급'];
 function assess(keyword,title,intent=''){
  const k=norm(keyword),t=String(title??'').trim(),n=norm(t);
  if(k.length<2||k.length>100||!n||Array.from(t).length>200)throw Error('키워드와 제목 길이를 확인하세요.');
  if(intent&&!Object.hasOwn(INTENTS,intent))throw Error('검색 의도 선택 오류');
  const len=Array.from(t).length,position=n.indexOf(k),repeats=n.split(k).length-1;
  const found=Object.entries(INTENTS).filter(([,terms])=>terms.some(x=>n.includes(norm(x)))).map(([label])=>label);
  const specific=/(?:\d|대상|기준|시행|비교|조건|신청|가격|금액|수치|발표일)/.test(t);
  const caution=hype.filter(x=>n.includes(norm(x)));
  const checks=[
   {label:'핵심 키워드',max:35,points:position===0?35:position>=0&&position<=8?30:position>=0?20:0,note:position<0?'키워드를 자연스럽게 포함하세요.':position>8?'핵심 키워드를 앞쪽으로 옮겨 보세요.':'앞부분에 핵심 키워드가 있습니다.'},
   {label:'읽기 쉬운 길이',max:20,points:len>=15&&len<=38?20:len>=10&&len<=50?12:5,note:len>=15&&len<=38?'편집 기준 15~38자 범위입니다.':'불필요한 표현을 줄이거나 부족한 정보를 보완하세요.'},
   {label:'검색 의도',max:20,points:intent?(found.includes(intent)?20:0):(found.length?20:0),note:intent?(found.includes(intent)?'선택한 의도의 표현이 보입니다.':'선택한 의도를 제목에 명확하게 나타내세요.'):(found.length?'의도 표현: '+found.join(', '):'이유, 방법, 일정 등 독자의 질문을 명확히 하세요.')},
   {label:'구체적 정보',max:15,points:specific?15:0,note:specific?'숫자 또는 구체적 정보 표현이 있습니다. 사실 여부를 확인하세요.':'확인된 대상·날짜·수치 등을 필요할 때 추가하세요.'},
   {label:'과장·반복 점검',max:10,points:Math.max(0,10-(repeats>1?5:0)-(caution.length?10:0)),note:[repeats>1?'키워드 반복을 줄이세요.':'',caution.length?'과장 의심 표현: '+caution.join(', '):''].filter(Boolean).join(' ')||'정해진 과장 표현과 반복은 발견되지 않았습니다.'}
  ];
  return {title:t,length:len,score:checks.reduce((s,c)=>s+c.points,0),checks,found};
 }
 function compare(keyword,titles,intent=''){
  const unique=new Set(),out=[];
  for(const value of titles.slice(0,100)){
   const t=String(value??'').trim(),n=norm(t);
   if(!n||unique.has(n))continue;unique.add(n);out.push(assess(keyword,t,intent));if(out.length>=10)break;
  }
  return out.sort((a,b)=>b.score-a.score);
 }
 function examples(k){k=String(k).trim();return [k+' 총정리 | 핵심 내용과 확인할 사항',k+' 이유와 우리 생활에 미치는 영향',k+' 핵심 일정과 확인해야 할 사항'];}
 const api={assess,compare,examples};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id);if(!$('titleform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 function clear(){$('titleresult').replaceChildren();$('titlestatus').textContent='';}
 root.marketTitleReview={setKeyword:k=>{clear();$('titlekeyword').value=String(k).slice(0,100);$('titlecandidates').value=examples(k).join('\n');$('titleform').scrollIntoView({block:'start'});}};
 $('titleexamples').onclick=()=>{const k=$('titlekeyword').value.trim();if(norm(k).length<2){$('titlestatus').textContent='키워드를 먼저 입력하세요.';return;}if($('titlecandidates').value.trim()&&!confirm('현재 제목 후보를 예시로 교체할까요?'))return;clear();$('titlecandidates').value=examples(k).join('\n');};
 $('titleform').onsubmit=e=>{e.preventDefault();clear();try{
  const rows=compare($('titlekeyword').value,$('titlecandidates').value.split(/\r?\n/),$('titleintent').value);
  if(!rows.length)throw Error('제목 후보를 입력하세요.');
  $('titlestatus').textContent=rows.length+'개 후보 · 편집용 기준 점수순 (검색 순위 예측 아님)';
  for(const r of rows){
   const card=make('article');card.append(make('h3',r.title),make('p',r.score+'/100점 · '+r.length+'자'));
   const bar=make('progress');bar.max=100;bar.value=r.score;card.append(bar);
   const ul=make('ul');for(const c of r.checks)ul.append(make('li',c.label+' '+c.points+'/'+c.max+' — '+c.note));card.append(ul);
   const b=make('button','제목 복사');b.type='button';b.onclick=async()=>{try{await navigator.clipboard.writeText(r.title);b.textContent='복사 완료';}catch{$('titlestatus').textContent='제목을 직접 선택하여 복사하세요.';}};card.append(b);$('titleresult').append(card);
  }
 }catch(err){$('titlestatus').textContent=err.message;}};
 for(const id of ['titlekeyword','titlecandidates','titleintent'])$(id).addEventListener('input',clear);
})(typeof window!=='undefined'?window:globalThis);
