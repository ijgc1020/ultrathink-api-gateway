export const STUDIO_CONTROLS = String.raw`
const motion = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
const art = document.querySelector('.hero-split');
let pointerFrame;
art.addEventListener('pointermove', event => {
  if (!motion.matches || pointerFrame) return;
  pointerFrame=requestAnimationFrame(()=>{
    const b=art.getBoundingClientRect();
    art.style.setProperty('--dx',((event.clientX-b.left)/b.width-.5)*14+'px');
    art.style.setProperty('--dy',((event.clientY-b.top)/b.height-.5)*10+'px');
    pointerFrame=0;
  });
});
art.addEventListener('pointerleave',()=>{
  cancelAnimationFrame(pointerFrame); pointerFrame=0;
  art.style.removeProperty('--dx'); art.style.removeProperty('--dy');
});
function filterHubTools(query) {
  const q = query.trim().toLowerCase();
  const links = document.querySelectorAll('#hubGrid a');
  let count = 0;
  for (const a of links) {
    a.hidden = ![a.textContent, a.dataset.k, a.pathname].join(' ').toLowerCase().includes(q);
    if (!a.hidden) count++;
  }
  $('hubCount').textContent = count ? count+' / '+links.length : text.empty;
}
const tabs = [...document.querySelectorAll('.tab')];
const sections = ['invoice','maps','website','commerce','data'];
const originalTab = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
function showTab(n, btn, navigate = true) {
  tabs.forEach((tab,i) => {
    const selected = tab === btn, pane = $(tab.getAttribute('aria-controls'));
    pane.classList.toggle('active',selected);
    pane.hidden = !selected;
    tab.classList.toggle('active',selected);
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  if (navigate && location.hash !== '#'+sections[n-1]) history.replaceState(null,'','#'+sections[n-1]);
  btn.parentElement.scrollLeft = Math.max(0,btn.offsetLeft - btn.parentElement.offsetLeft - 12);
  document.querySelector('.hero-split').dataset.workspace = sections[n-1];
}
function restoreTab() {
  let index = sections.indexOf(location.hash.slice(1));
  if (index<0 && location.hash) return;
  if (index<0) index = originalTab;
  showTab(index+1,tabs[index],false);
}
window.addEventListener('hashchange',restoreTab);
restoreTab();
tabs.forEach((tab,i) => tab.addEventListener('keydown',e=>{
  const k = {ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
  if (Number.isInteger(k)) { e.preventDefault(); tabs[k].focus(); tabs[k].click(); }
}));

function wireCheck(fieldId, buttonId, outputId, check, invalidate = () => {}, idleText = text.wait) {
  const field=$(fieldId), btn=$(buttonId), out=$(outputId);
  let task;
  field.addEventListener('input',()=>{
    task?.abort();
    task = null;
    btn.disabled=false; out.textContent=idleText; out.removeAttribute('aria-busy'); invalidate();
  });
  field.addEventListener('keydown',event=>{ if(event.key==='Enter') btn.click(); });
  btn.onclick = async () => {
    if (!field.value.trim() || !field.reportValidity()) { field.focus(); return; }
    const active = new AbortController();
    const timer = setTimeout(()=>active.abort(),22000);
    task = active;
    invalidate();
    btn.disabled = true;
    out.setAttribute('aria-busy','true');
    try { await check(active.signal); }
    catch(e) {
      if (task === active) {
        out.textContent = e.name === 'AbortError' ? 'Request timed out. Please retry.' : e.message;
        utToast(text.fail,'bad');
      }
    } finally {
      clearTimeout(timer);
      if (task === active) { task=null; btn.disabled=false; out.removeAttribute('aria-busy'); }
    }
  };
}
wireCheck('siteUrl','siteRun','siteOut',runSiteAudit,()=>{lastAudit=null;});
wireCheck('ucpUrl','ucpRun','ucpOut',runUcpAudit,()=>{lastUcp=null;});
wireCheck('recallCode','recallRun','recallOut',async signal => {
  const out = $('recallOut');
  out.innerHTML = utSkel(2);
  const result = await getResult('/v1/global-recalls?source=FR&gtin='+encodeURIComponent($('recallCode').value.trim()),{},signal);
  if (signal.aborted) return;
  if (!result.coverage?.checked.includes('FR_RAPPELCONSO')) throw new Error('RappelConso unavailable. Please try again.');
  out.innerHTML = result.data.length ? result.data.map(row => {
    const href = /^https:\/\/rappel\.conso\.gouv\.fr\//i.test(row.official_url) ? row.official_url : '';
    return '<article class="plot"><b>'+esc(row.brand)+' · '+esc(row.product)+'</b><p>'+esc(row.risks)+'</p>'+
      esc(row.published_date)+' '+(href?'<a href="'+esc(href)+'" target="_blank" rel="noopener">RappelConso ↗</a>':'')+'</article>';
  }).join('') : 'No exact match in the French records searched. Check the official notice and lot number before drawing conclusions.';
});
wireCheck('proKeyInput','verify','proBadge',async signal => {
  const key = $('proKeyInput').value.trim();
  const response = await getResult('/v1/auth-check',{headers:{'x-api-key':key}},signal);
  if (signal.aborted) return;
  $('proBadge').textContent = response.valid
    ? text.pass + ' (Direct Pro / Polar key active)'
    : 'Key not recognized — use a Direct Pro or Polar license key (RapidAPI keys work on *.p.rapidapi.com only).';
  $('proBadge').className = response.valid ? 'good' : 'err';
}, () => { $('proBadge').className = ''; }, '');
// Do not restore or persist a commercial key between visits.
try { localStorage.removeItem('ut_pro_key'); localStorage.removeItem('ut_pro'); } catch {}
const qpUrl=new URLSearchParams(location.search).get('url');
if (qpUrl && /^https?:\/\//i.test(qpUrl)) { $('ucpUrl').value=qpUrl; $('siteUrl').value=qpUrl; }
`;
