(()=>{'use strict';
const boot=document.createElement('div');
boot.id='ccBoot';
boot.setAttribute('role','status');
boot.setAttribute('aria-live','polite');
boot.innerHTML='<div class="cc-boot-inner"><div class="cc-boot-disc" aria-hidden="true"></div><div class="cc-boot-name">CHROMECHART</div><div class="cc-boot-state" id="ccBootState">INITIALIZING MARKET TERMINAL</div><div class="cc-boot-track"><i></i></div><div class="cc-boot-version">CHROMEDISK INTERFACE / BUILD 01</div></div>';
document.body.prepend(boot);
const state=document.getElementById('ccBootState');
let bootClosed=false;
function closeBoot(message){if(bootClosed)return;bootClosed=true;if(state)state.textContent=message||'TERMINAL READY';document.body.classList.add('cc-ready');boot.classList.add('cc-hidden');setTimeout(()=>boot.remove(),1300)}
window.addEventListener('chromechart:chart-data-ready',()=>closeBoot('MARKET DATA CONNECTED'));
window.addEventListener('chromechart:chart-error',()=>closeBoot('DATA SOURCE UNAVAILABLE'));
const scanStatus=document.getElementById('scanStatus');
if(scanStatus){const observer=new MutationObserver(()=>{const running=/CHECKED|FETCHING/i.test(scanStatus.textContent);scanStatus.classList.toggle('cc-running',running)});observer.observe(scanStatus,{childList:true,subtree:true,characterData:true})}
const apiState=document.getElementById('apiState');
if(apiState){const observer=new MutationObserver(()=>{if(apiState.textContent==='FEED ERROR')closeBoot('DATA SOURCE UNAVAILABLE')});observer.observe(apiState,{childList:true,subtree:true,characterData:true})}
if(apiState?.textContent==='FEED CONNECTED'&&document.getElementById('chartSource')?.textContent.includes('PUBLIC REST'))closeBoot('MARKET DATA CONNECTED');
setTimeout(()=>{if(!bootClosed)closeBoot('STARTUP TIMEOUT · CHECK FEED STATUS')},14000);

const chartPanel=document.getElementById('chartSection');
const chart=document.getElementById('chart');
if(chartPanel&&chart){
  const badge=document.createElement('div');
  badge.className='cc-chart-status';
  badge.innerHTML='<i></i><span>SYNCING PRICE SERIES</span>';
  badge.setAttribute('role','status');
  badge.setAttribute('aria-live','polite');
  chartPanel.appendChild(badge);
  window.addEventListener('chromechart:chart-loading',()=>{
    chartPanel.classList.add('cc-chart-busy','cc-chart-switching');
    badge.classList.add('cc-active');
    badge.querySelector('span').textContent='SYNCING PRICE SERIES';
  });
  window.addEventListener('chromechart:chart-data-ready',()=>{
    badge.querySelector('span').textContent='PLOTTING HISTORY';
    chartPanel.classList.remove('cc-chart-busy');
  });
  window.addEventListener('chromechart:chart-loaded',()=>{
    chartPanel.classList.remove('cc-chart-busy','cc-chart-switching');
    badge.classList.remove('cc-active');
  });
  window.addEventListener('chromechart:chart-error',e=>{
    chartPanel.classList.remove('cc-chart-busy','cc-chart-switching');
    badge.querySelector('span').textContent='DATA UNAVAILABLE';
    badge.classList.add('cc-active','cc-error');
    setTimeout(()=>badge.classList.remove('cc-active','cc-error'),2200);
  });
}
const scanner=document.querySelector('.scanner');
if(scanner&&scanStatus){
  const syncScan=()=>{
    const active=/FETCHING|CHECKED/i.test(scanStatus.textContent);
    scanner.classList.toggle('cc-scanning',active);
    const run=document.getElementById('runScan');
    if(run){run.classList.toggle('cc-button-busy',active);run.setAttribute('aria-busy',String(active))}
  };
  new MutationObserver(syncScan).observe(scanStatus,{childList:true,subtree:true,characterData:true});
  syncScan();
}
const revealTargets=[...document.querySelectorAll('.wrap .panel,.wrap .section-label,.wrap .tickerbar,.wrap .twocol')];
if('IntersectionObserver' in window&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  document.documentElement.classList.add('cc-reveal-enabled');
  const revealObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        entry.target.classList.add('cc-in-view');
        revealObserver.unobserve(entry.target);
      }
    });
  },{threshold:.08,rootMargin:'0px 0px -28px 0px'});
  revealTargets.forEach((el,i)=>{
    if(el.classList.contains('chartpanel'))return;
    el.classList.add('cc-reveal');
    el.style.setProperty('--cc-reveal-delay',Math.min(i%4,3)*55+'ms');
    revealObserver.observe(el);
  });
}
const navLinks=[...document.querySelectorAll('.nav a,.mobile-nav a')];
const navTargets=navLinks.map(a=>document.querySelector(a.getAttribute('href'))).filter(Boolean);
if('IntersectionObserver' in window&&navTargets.length){
  const activeObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        navLinks.forEach(a=>{
          const active=a.getAttribute('href')==='#'+entry.target.id;
          a.classList.toggle('cc-nav-active',active);
          if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
        });
      }
    });
  },{rootMargin:'-22% 0px -68% 0px',threshold:0});
  [...new Set(navTargets)].forEach(el=>activeObserver.observe(el));
}
document.querySelectorAll('.timeframes button,.charttoggles button,.switch button,.nav a,.mobile-nav a').forEach(el=>{
  el.addEventListener('click',()=>{el.classList.remove('cc-tap');void el.offsetWidth;el.classList.add('cc-tap');setTimeout(()=>el.classList.remove('cc-tap'),420)});
});
})();