(()=>{'use strict';
const boot=document.createElement('div');
boot.id='ccBoot';
boot.setAttribute('role','status');
boot.setAttribute('aria-live','polite');
boot.innerHTML='<div class="cc-boot-inner"><div class="cc-boot-disc" aria-hidden="true"></div><div class="cc-boot-name">CHROMECHART</div><div class="cc-boot-state" id="ccBootState">INITIALIZING MARKET TERMINAL</div><div class="cc-boot-track"><i></i></div><div class="cc-boot-version">CHROMEDISK INTERFACE / BUILD 01</div></div>';
document.body.prepend(boot);
const state=document.getElementById('ccBootState');
let bootClosed=false;
function closeBoot(message){if(bootClosed)return;bootClosed=true;if(state)state.textContent=message||'TERMINAL READY';document.body.classList.add('cc-ready');setTimeout(()=>boot.classList.add('cc-hidden'),420);setTimeout(()=>boot.remove(),1300)}
window.addEventListener('chromechart:chart-data-ready',()=>closeBoot('MARKET DATA CONNECTED'));
window.addEventListener('chromechart:chart-error',()=>closeBoot('DATA SOURCE UNAVAILABLE'));
const scanStatus=document.getElementById('scanStatus');
if(scanStatus){const observer=new MutationObserver(()=>{const running=/CHECKED|FETCHING/i.test(scanStatus.textContent);scanStatus.classList.toggle('cc-running',running)});observer.observe(scanStatus,{childList:true,subtree:true,characterData:true})}
const apiState=document.getElementById('apiState');
if(apiState){const observer=new MutationObserver(()=>{if(apiState.textContent==='FEED ERROR')closeBoot('DATA SOURCE UNAVAILABLE')});observer.observe(apiState,{childList:true,subtree:true,characterData:true})}
if(apiState?.textContent==='FEED CONNECTED'&&document.getElementById('chartSource')?.textContent.includes('Yahoo Finance'))closeBoot('MARKET DATA CONNECTED');
setTimeout(()=>{if(!bootClosed)closeBoot('STARTUP TIMEOUT · CHECK FEED STATUS')},14000);
})();