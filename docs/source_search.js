/* Build public search links locally; no automatic queries or account access. */
'use strict';
(function(root){
 const REGIONS={KR:{hl:'ko',gl:'KR',ceid:'KR:ko'},US:{hl:'en-US',gl:'US',ceid:'US:en'},JP:{hl:'ja',gl:'JP',ceid:'JP:ja'},GB:{hl:'en-GB',gl:'GB',ceid:'GB:en'}};
 function makeUrl(base,params){const u=new URL(base);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return u.href;}
 function build(keyword,foreign='',region='US'){
  const local=String(keyword??'').trim().slice(0,100),global=String(foreign??'').trim().slice(0,100)||local;
  if(!local||!Object.hasOwn(REGIONS,region))throw Error('키워드와 지역을 확인하세요.');
  const r=REGIONS[region],news=(q,p)=>makeUrl('https://news.google.com/search',{q,...p});
  return [
   {group:'국내 검색',name:'네이버 뉴스',url:makeUrl('https://search.naver.com/search.naver',{where:'news',query:local})},
   {group:'국내 검색',name:'네이버 블로그',url:makeUrl('https://search.naver.com/search.naver',{where:'blog',query:local})},
   {group:'국내 검색',name:'Google 뉴스 한국',url:news(local,REGIONS.KR)},
   {group:'검색 트렌드',name:'Google Trends 한국',url:makeUrl('https://trends.google.com/trends/explore',{geo:'KR',date:'now 7-d',q:local})},
   {group:'검색 트렌드',name:'Google Trends '+region,url:makeUrl('https://trends.google.com/trends/explore',{geo:region,date:'now 7-d',q:global})},
   {group:'해외 뉴스',name:'Google 뉴스 '+region,url:news(global,r)},
   {group:'해외 뉴스',name:'Yahoo Finance',url:makeUrl('https://finance.yahoo.com/search/',{p:global})},
   {group:'SNS·영상',name:'YouTube',url:makeUrl('https://www.youtube.com/results',{search_query:global})},
   {group:'SNS·영상',name:'Reddit',url:makeUrl('https://www.reddit.com/search/',{q:global})},
   {group:'SNS·영상',name:'X 최신 검색',url:makeUrl('https://x.com/search',{q:global,f:'live'})}
  ];
 }
 if(typeof module==='object'&&module.exports){module.exports={build};return;}
 const $=id=>document.getElementById(id);if(!$('sourcesearchform'))return;
 function clear(){$('sourcesearchresults').replaceChildren();$('sourcesearchstatus').textContent='';}
 function render(){
  clear();try{
   const links=build($('sourcekeyword').value,$('sourceforeign').value,$('sourceregion').value);
   let group='',row;
   for(const item of links){if(item.group!==group){group=item.group;const h=document.createElement('h3');h.textContent=group;row=document.createElement('div');row.className='actions';$('sourcesearchresults').append(h,row);}
    const a=document.createElement('a');a.textContent=item.name;a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';row.append(a);}
   $('sourcesearchstatus').textContent='검색 링크 '+links.length+'개 생성. 선택한 서비스에만 검색어가 전달됩니다.';
  }catch(e){$('sourcesearchstatus').textContent=e.message;}
 }
 $('sourcesearchform').onsubmit=e=>{e.preventDefault();render();};
 for(const id of ['sourcekeyword','sourceforeign','sourceregion'])$(id).addEventListener('input',clear);
 root.marketSourceSearch={setKeyword:k=>{clear();$('sourcekeyword').value=String(k).slice(0,100);$('sourceforeign').value='';render();$('sourcesearchform').scrollIntoView({block:'start'});}};
 $('sourceToManual').onclick=()=>{const k=$('sourcekeyword').value.trim();if(!k){$('sourcesearchstatus').textContent='키워드를 입력하세요.';return;}if(($('manualtopic').value.trim()||$('manualurl').value.trim())&&!confirm('현재 직접 입력 글감을 교체할까요?'))return;$('manualtopic').value=k;$('manualurl').value='';$('manualtopic').dispatchEvent(new Event('input'));$('manualtopic').scrollIntoView({block:'start'});};
})(typeof window!=='undefined'?window:globalThis);
