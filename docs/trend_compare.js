/* Compare manually observed lists; no search volume, prediction or live scraping. */
'use strict';
(function(root){
 const REGIONS=['US','JP','GB'], WINDOWS=['4h','24h','48h','7d'];
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 function parseList(value){
  const seen=new Set(),out=[];
  for(const line of String(value??'').split(/\r?\n/).slice(0,500)){
   const parts=line.trim().split('|').map(x=>x.trim());
   if(parts.length>2)throw Error('한 줄에는 검색어 또는 검색어 | 직접 번역만 입력하세요.');
   const label=(parts[0]||'').slice(0,100),translation=(parts[1]||'').slice(0,100),key=norm(label);
   if(!key||seen.has(key))continue;seen.add(key);out.push({label,translation,key,position:out.length+1});
   if(out.length>=100)break;
  }
  return out;
 }
 function compare(localText,foreignText,region='US',window='24h'){
  if(!REGIONS.includes(region)||!WINDOWS.includes(window))throw Error('지역과 관측 기간을 확인하세요.');
  const local=parseList(localText),foreign=parseList(foreignText);
  if(!local.length||!foreign.length)throw Error('국내와 해외 목록을 모두 입력하세요.');
  const seen=new Map(local.map(r=>[r.key,r]));
  const both=[],foreignOnly=[];
  for(const f of foreign){
   const match=seen.get(f.key)||(f.translation?seen.get(norm(f.translation)):null);
   if(match)both.push({local:match,foreign:f});else foreignOnly.push(f);
  }
  const matched=new Set(both.map(r=>r.local.key));
  return {region,window,localCount:local.length,foreignCount:foreign.length,both,foreignOnly,localOnly:local.filter(r=>!matched.has(r.key))};
 }
 function rssContext(topic,snapshot,now=Date.now()){
  const t=Date.parse(snapshot?.collected_at||'');
  if(!Number.isFinite(t)||t>now+60000||now-t>6*3600000)return null;
  const k=norm(topic);
  if(k.length<2)return null;
  const row=(snapshot.candidates||[]).find(r=>norm(r.keyword)===k&&r.total>0);
  if(!row)return null;
  return {recent:row.recent,total:row.total,partial:!!snapshot.errors?.length};
 }
 if(typeof module==='object'&&module.exports){module.exports={parseList,compare,rssContext};return;}
 const $=id=>document.getElementById(id);if(!$('trendcompareform'))return;
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 function clear(){$('trendcompareresults').replaceChildren();$('trendcomparestatus').textContent='';}
 function render(){
  clear();try{
   if(!$('trendconfirm').checked)throw Error('같은 서비스와 같은 기간, 비슷한 시각에 확인한 목록인지 확인하세요.');
   const r=compare($('trendlocal').value,$('trendforeign').value,$('trendregion').value,$('trendwindow').value);
   $('trendcomparestatus').textContent='국내 '+r.localCount+'개 / 해외 '+r.foreignCount+'개 · 입력 목록의 직접 일치 또는 직접 번역 기준';
   const area=$('trendcompareresults');
   const input=root.marketPersonalInput?.()||{};
   function card(f,local,category){
    const c=make('article'),topic=local?.label||f.translation||f.label;
    c.append(make('h3',topic),make('p',category+' · 해외 원문 검색어: '+f.label));
    if(f.translation&&!local)c.append(make('p','직접 입력 번역: '+f.translation));
    const context=!input.demo?rssContext(topic,input.snapshot):null;
    if(context)c.append(make('p','별도 공식 RSS 표본: 최근 6시간 '+context.recent+'건 / 48시간 '+context.total+'건'+(context.partial?' · 일부 수집 실패':'')));
    const b=make('button','국내외 추가 검색');b.type='button';b.onclick=()=>{root.marketSourceSearch?.setKeyword(topic);$('sourceforeign').value=f.label;$('sourceregion').value=r.region;$('sourcesearchform').requestSubmit();};c.append(b);
    const stash=make('button','글감 검토 보관');stash.type='button';stash.className='secondary';stash.onclick=()=>root.marketPlanner?.addTopic(topic);c.append(stash);area.append(c);
   }
   area.append(make('h3','해외 입력 목록에서만 관측 '+r.foreignOnly.length+'개'));
   for(const f of r.foreignOnly)card(f,null,'국내 입력 목록에서 미관측');
   area.append(make('h3','두 목록에서 관측 '+r.both.length+'개'));
   for(const x of r.both)card(x.foreign,x.local,'국내외 입력 목록 일치');
   area.append(make('h3','국내 입력 목록에서만 관측 '+r.localOnly.length+'개'));
   for(const x of r.localOnly)area.append(make('p',x.label));
  }catch(e){$('trendcomparestatus').textContent=e.message;}
 }
 $('trendcompareform').onsubmit=e=>{e.preventDefault();render();};
 for(const id of ['trendlocal','trendforeign','trendregion','trendwindow','trendconfirm'])$(id).addEventListener('input',clear);
})(typeof window!=='undefined'?window:globalThis);
