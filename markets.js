(()=>{'use strict';
const API='https://chromechart-api.onrender.com/api';
const $=id=>document.getElementById(id);
const state={exchange:'XNAS',kind:'INDEX',query:'',items:[],busy:false,configured:false};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setMeta(message){$('marketDirectoryStatus').textContent=message}
function render(){
 const body=$('marketDirectoryRows');
 if(!state.items.length){body.innerHTML='<tr><td colspan="4"><div class="market-dir-empty">No matching records in the global catalogue. Listings are activated only after authorized reference-data import and provider-symbol verification.</div></td></tr>';return}
 body.innerHTML=state.items.map(x=>{const chart=x.symbol||'';const exchange=x.exchange_mic||x.exchange||state.exchange;const mapped=state.kind!=='INDEX'&&!!(x.provider_symbol||x.chart_symbol||x.chartSymbol);return '<tr><td><b class="sym">'+esc(x.symbol)+'</b><span class="sub">'+esc(x.display_name||x.name||'')+'</span></td><td>'+esc(x.exchange_mic||x.exchange||state.exchange)+'</td><td>'+esc(x.series||x.category||x.asset_class||x.instrument_type||'—')+'</td><td><button data-open="'+esc(chart)+'" data-exchange="'+esc(exchange)+'" '+(!mapped?'disabled':'')+'>'+(state.kind==='INDEX'?'INDEX FEED PENDING':mapped?'OPEN CHART':'PROVIDER MAPPING PENDING')+'</button></td></tr>'}).join('');
 body.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>{const symbol=b.dataset.open,exchange=b.dataset.exchange;if(!symbol)return;const picker=$('symbolSelect');const value=symbol+'@'+exchange;let opt=[...picker.options].find(o=>o.value===value);if(!opt){opt=new Option(symbol+' · '+exchange,value);opt.dataset.symbol=symbol;opt.dataset.exchangeMic=exchange;picker.add(opt)}picker.value=value;picker.dispatchEvent(new Event('change'));location.hash='#chartSection'}));
}
async function load(){
 if(state.busy)return;state.busy=true;setMeta('LOADING CATALOGUE…');
 try{
  const params=new URLSearchParams({exchange:state.exchange,type:state.kind,limit:'100'});
  if(state.query)params.set('q',state.query);
  const response=await fetch(API+(state.kind==='INDEX'?'/indices?':'/instruments?')+params.toString());
  const data=await response.json();if(!response.ok)throw Error(data.error||'Catalogue unavailable');
  state.items=data.results||data.indices||[];state.configured=!!data.configured;
  setMeta(state.items.length+' RECORDS · '+(data.source||'PUBLIC DIRECTORY')+' · '+(state.configured?'DATABASE CONNECTED':'GLOBAL CATALOGUE NOT PROVISIONED'));
  render();
 }catch(e){state.items=[];setMeta('GLOBAL CATALOGUE SERVICE UNAVAILABLE · CHECK API DEPLOYMENT');render()}finally{state.busy=false}
}
function bind(){
 $('marketExchange').addEventListener('change',e=>{state.exchange=e.target.value;load()});
 $('marketKind').addEventListener('change',e=>{state.kind=e.target.value;load()});
 $('marketDirectorySearch').addEventListener('keydown',e=>{if(e.key==='Enter'){state.query=e.target.value.trim();load()}});
 $('marketDirectoryFind').addEventListener('click',()=>{state.query=$('marketDirectorySearch').value.trim();load()});
 $('marketDirectorySearch').addEventListener('input',e=>{if(!e.target.value.trim()){state.query='';load()}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{bind();load()});else{bind();load()}
})();