import { ACTOR_DIRECTORY } from './actor_directory.js';
import { CLIENT_UTIL_JS, IC, renderPage } from './ssr_kit.js';
import { escHtml as esc } from './utils.js';

const cssTemplate = (asOfCss) => `html{scroll-padding-top:calc(var(--nav-h) + 12px)}.actors{--pad:clamp(16px,2vw,28px);overflow-wrap:anywhere}.actors p,.actors h2{margin:0}.actors button,.actors .btn,.actors summary,.actors label,.actors nav a{min-height:44px}.actors :is(a,button,summary,select,input){scroll-margin-block:14px}.ad-head{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:center;gap:32px;margin:8px 0 21px}.ad-label,.ad-meta{display:flex;align-items:center;gap:9px;font:600 12px/1.4 var(--f-mono);color:var(--mut)}.ad-label,.ad-kind{letter-spacing:.065em;text-transform:uppercase}.ad-label:before{content:'';width:24px;height:2px;background:var(--acc)}.ad-head h1{font:650 clamp(38px,4.8vw,65px)/1.05 var(--f-sans);letter-spacing:-.057em;margin:13px 0 6px;text-wrap:wrap}.ad-head h1 em{color:var(--acc);font:italic 400 1.04em/1 var(--f-serif);letter-spacing:-.055em}.ad-head nav{display:flex;align-items:center;gap:0 20px;flex-wrap:wrap}.ad-head nav a,.ad-back{display:inline-flex;align-items:center;gap:6px;font-weight:600;text-decoration:underline;text-underline-offset:4px;text-decoration-color:var(--line-hi)}.ad-head a:hover,.ad-back:hover{text-decoration-color:currentColor}.ad-note{border-left:2px solid var(--line-hi);padding-left:22px;font-size:15px;color:var(--fg-2);line-height:1.55}.ad-note strong{display:block;color:var(--fg);margin:0 0 5px}.ad-tools{display:grid;align-items:end;grid-template-columns:minmax(0,1fr) minmax(190px,24%) auto;gap:14px}.ad-tools label{display:grid;gap:6px;color:var(--fg-2);font:600 14px/1.4 var(--f-sans)}.ad-tools :is(input,select){width:100%;height:48px;min-width:0;border-radius:8px;color:var(--fg);font:400 16px/1.4 var(--f-sans)}.ad-tools .ad-search{position:relative}.ad-search input{padding-left:42px}.ad-search svg{position:absolute;top:14px;left:14px;width:20px;height:20px;color:var(--mut);pointer-events:none}.ad-tools input::placeholder{color:var(--mut);opacity:1}.ad-tools button{height:48px;padding-inline:20px;font-size:14px}.ad-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 0 10px;color:var(--mut);font-size:14px}.ad-bar output{font-weight:600;color:var(--fg);font-variant-numeric:tabular-nums}.ad-list{border:1px solid var(--line);background:var(--surf-1);border-radius:14px;box-shadow:var(--sh-1)}.ad-item{display:grid;grid-template-columns:minmax(0,1fr) minmax(210px,23%) 146px;column-gap:var(--pad);align-items:start;padding:var(--pad) var(--pad) 10px;border-bottom:1px solid var(--line);position:relative}.ad-item:last-of-type{border-bottom:none}.ad-item:target{box-shadow:inset 4px 0 var(--acc)}.ad-item>*{min-width:0}.ad-item h2{font-size:clamp(1.15rem,1.54vw,1.34rem);line-height:1.25;letter-spacing:-.023em;margin:7px 0;text-wrap:pretty}.ad-meta{flex-wrap:wrap;gap:6px 14px}.ad-kind{display:inline-flex;align-items:center;gap:7px;color:var(--acc)}.ad-text{font-size:15px;color:var(--fg-2);line-height:1.5;max-width:68ch}.ad-price{font-size:14px;line-height:1.55;color:var(--fg-2);font-variant-numeric:tabular-nums;padding-left:var(--pad);border-left:1px solid var(--line)}.ad-price strong{color:var(--fg);font-size:19px;letter-spacing:-.025em}.ad-price small{display:block;font:500 13px/1.45 var(--f-sans);color:var(--mut);margin-bottom:3px}.ad-price div+div{margin-top:2px}.ad-item:target .ad-price::after{content:"As of ${asOfCss} UTC. Check current Store rates and set a spending limit.";display:block;margin-top:6px}.ad-item[data-start]:target .ad-price::after{content:"As of ${asOfCss} UTC. Check current Store rates and set a spending limit. A run can include multiple start events."}.ad-actions{display:grid;gap:7px}.ad-actions .btn{font-size:14px;white-space:nowrap}.ad-actions .ic{width:14px;height:14px}.ad-details{grid-column:1/-1;margin-top:6px}.ad-details summary{display:flex;align-items:center;gap:10px;list-style:none;width:fit-content;color:var(--acc);font-size:14px}.ad-details summary::-webkit-details-marker{display:none}.ad-details summary:before{content:'';flex:none;width:8px;height:8px;margin:0 4px 2px 2px;transform:rotate(-45deg);border:solid currentColor;border-width:0 2px 2px 0}.ad-details[open] summary:before{transform:rotate(45deg)}.ad-required{color:var(--mut);font-weight:400;padding-left:12px;border-left:1px solid var(--line-hi);line-height:1.4}.ad-details code{font-size:13px;user-select:all;box-decoration-break:clone;-webkit-box-decoration-break:clone}.ad-required code{border:0;background:none;color:var(--fg-2);padding:0}.ad-fields{padding:16px 0 8px;margin:0;border-top:1px dashed var(--line-hi);display:grid;grid-template-columns:134px minmax(0,1fr);align-items:baseline;gap:12px}.ad-fields dt{color:var(--mut);font-weight:600}.ad-fields dd{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0;margin:0}.ad-fields .ad-address{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px}.ad-address code{border:0;padding:10px 12px;line-height:1.65}.ad-address button{min-width:118px}.ad-empty{padding:30px var(--pad)}.ad-empty p{color:var(--fg-2);margin:9px 0 18px}.ad-back{min-height:44px;margin-top:12px}@media(min-width:901px) and (min-height:650px){.ad-tools{position:sticky;top:var(--nav-h);z-index:3;background:var(--bg);padding:10px 0 13px;box-shadow:0 1px var(--line)}.ad-bar,.ad-item{scroll-margin-top:calc(var(--nav-h) + 78px)}.ad-item :is(a,button,summary){scroll-margin-top:calc(var(--nav-h) + 90px)}}@media(max-width:900px){.ad-head{grid-template-columns:1fr;gap:8px;margin:0 0 22px}.ad-note{font-size:14px;border-left:0;padding:0}.ad-note strong{margin-bottom:2px}.ad-item{grid-template-columns:minmax(0,1fr) minmax(205px,31%);row-gap:14px}.ad-actions{display:flex;flex-wrap:wrap;grid-column:2;grid-row:2;gap:6px}.ad-actions .btn{flex:auto;padding:6px 10px}.ad-details{grid-row:2;grid-column:1;margin-top:0}.ad-details summary{flex-wrap:wrap;gap:6px;align-content:center}.ad-fields{grid-template-columns:1fr;gap:5px}.ad-fields dt:not(:first-child){margin-top:8px}.ad-fields .ad-address{grid-template-columns:1fr}.ad-address button{justify-self:start}}@media(max-width:660px){.ad-head{gap:5px}.ad-head h1{font-size:clamp(31px,8.6vw,49px)}.ad-head nav{gap:0 14px;font-size:13.5px}.ad-tools{grid-template-columns:minmax(0,1fr) auto;gap:10px}.ad-tools label:first-child{grid-column:1/-1}.ad-tools button{padding-inline:15px}.ad-item{grid-template-columns:minmax(0,1fr);row-gap:12px}.ad-actions,.ad-details{grid-area:auto}.ad-price{border:0;padding:0}.ad-price small{margin:0}.ad-price strong{font-size:17px}.ad-actions{gap:10px}.ad-details summary{padding-bottom:4px}}@media(max-width:420px){.ad-details summary{padding:3px 0 6px}.ad-required{width:100%;padding-left:20px;border:0}.ad-bar{font-size:13px}}@media(prefers-reduced-motion:no-preference){.ad-actions .btn:hover{transform:translateY(-2px)}.ad-actions .btn:active{transform:translateY(1px)}.ad-details summary:before{transition:transform .17s var(--ease)}.ad-head nav a,.ad-back{transition:text-decoration-color .17s ease}.ad-fields{animation:ad-show .2s var(--ease)}@keyframes ad-show{from{opacity:.5;transform:translateY(-3px)}}}@media(scripting:none){.tb-util{display:none}}@media print{.ad-tools,.ad-back,.ad-address button{display:none}.ad-item{break-inside:avoid}.ad-list{box-shadow:none}}`;

const SPRITE = `<svg hidden aria-hidden="true">${['globe', 'vs', 'shield', 'cpu', 'file', 'search', 'ext', 'copy'].map((k) => {
  const inner = IC[k].replace(/^<svg[^>]*>|<\/svg>$/g, '');
  return `<symbol id="i-${k}" viewBox="0 0 24 24">${inner}</symbol>`;
}).join('')}</svg>`;
const useIc = (id) => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const icons = { Business: 'globe', Commerce: 'vs', Compliance: 'shield', Markets: 'cpu', Media: 'file', Research: 'search' };
const eventUnits = {
  'apify-default-dataset-item':'dataset item', 'domain-enriched':'enriched domain',
  'fda-record':'FDA record', 'kyb-record':'KYB record', 'lip-market':'LIP market',
  'podcast-enriched':'enriched podcast', 'reg-document':'regulatory document', 'url-audited':'audited URL',
};
const usd = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', minimumFractionDigits:2, maximumFractionDigits:10 });
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function formatUsd(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n >= 1000 || n < 0) return usd.format(n);
  const fixed = n.toFixed(10).replace(/0+$/, '');
  const dot = fixed.indexOf('.');
  if (dot === -1) return `$${fixed}.00`;
  const frac = fixed.slice(dot + 1);
  return `$${fixed.slice(0, dot)}.${frac.length < 2 ? frac.padEnd(2, '0') : frac}`;
}
function formatUtcDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
  if (!m) return new Date(isoDate + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const monthIdx = Number(m[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return String(isoDate);
  return `${Number(m[3])} ${MONTHS_SHORT[monthIdx]} ${m[1]}`;
}
const fields = names => names.map(name=>'<code>'+esc(name)+'</code>').join(' ');

function address(label, value, action, title) {
  return `<dt>${label}</dt><dd class="ad-address"><code>${esc(value)}</code><button hidden type="button" aria-label="${action} for ${esc(title)}">${useIc('copy')}${action}</button></dd>`;
}

function listing(actor) {
  const {title,slug,summary,category,required,inputs,keywords,build,id,store,openapi,event,start_usd,event_usd,rate_basis,mcp_server} = actor;
  const optional = inputs.filter(name=>!required.includes(name));
  const unit = eventUnits[event] || event.replaceAll('-',' ');
  return `<article class="ad-item" id="${esc(slug)}" aria-labelledby="title-${esc(slug)}" data-category="${esc(category)}" data-terms="${esc(keywords.join(' '))}"${start_usd===null?'':' data-start'}><div><div class="ad-meta"><span class="ad-kind">${useIc(icons[category] || 'file')}${esc(category)}</span>Build ${esc(build)}</div><h2 id="title-${esc(slug)}">${esc(title)}</h2><p class="ad-text">${esc(summary)}</p></div><div class="ad-price"><small>${rate_basis==='FREE' ? 'Apify FREE plan rates' : 'Flat event rate'} · USD</small><div><strong>${formatUsd(event_usd)}</strong> per ${esc(unit)}</div><div>${start_usd===null ? 'No separate start event' : '+ '+formatUsd(start_usd)+' per start event'}</div></div><div class="ad-actions"><a class="btn pri" href="${esc(store)}" aria-label="Apify Store for ${esc(title)}">Apify Store ${useIc('ext')}</a><a class="btn" href="${esc(openapi)}" aria-label="OpenAPI for ${esc(title)}">OpenAPI ${useIc('ext')}</a></div><details class="ad-details"><summary>Inputs &amp; ID <span class="ad-required">${required.length ? 'Required '+fields(required) : 'No fields marked required'}</span></summary><dl class="ad-fields">${optional.length ? '<dt>Optional inputs</dt><dd>'+fields(optional)+'</dd>' : ''}<dt>Billing event</dt><dd><code>${esc(event)}</code></dd>${address('Actor ID',id,'Copy ID',title)}${mcp_server ? address('MCP server',mcp_server,'Copy URL',title) : ''}</dl></details></article>`;
}

const client = String.raw`
(() => {
  const root=document.querySelector('.actors');
  const form=root.querySelector('.ad-tools');
  const input=form.querySelector('input'), category=form.querySelector('select');
  const output=root.querySelector('output'), empty=root.querySelector('.ad-empty');
  const clear=form.querySelector('button');
  const words=value=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/([a-z])([0-9])/g,'$1 $2').match(/[\p{L}\p{N}]+/gu) || [];
  const index=Array.from(root.querySelectorAll('.ad-item'),item=>{
    // Index exact input keys as well as their natural word boundaries. Ignore
    // the shared MCP host so address fragments never match the whole catalog.
    const keys=Array.from(item.querySelectorAll('code'),el=>el.textContent)
      .filter(key=>!key.startsWith('https://')).join(' ');
    const terms=[item.id,item.dataset.category,item.dataset.terms,item.querySelector('h2').textContent,
      item.querySelector('.ad-text').textContent,keys,keys.replace(/([a-z])([A-Z])/g,'$1 $2')];
    return {item,terms:words(terms.join(' '))};
  });
  function apply(event) {
    const offscreen=event && event.type!=='pageshow' && root.querySelector('.ad-bar').getBoundingClientRect().top < form.getBoundingClientRect().bottom;
    const query=words(input.value);
    const validQuery=!input.value.trim() || query.length>0;
    let n=0;
    for (const {item,terms} of index) {
      const ok=validQuery && (!category.value || category.value===item.dataset.category) &&
        query.every(part=>/^(sec|us|uk|eu|ai|fr)$/.test(part) ? terms.includes(part) : terms.some(word=>word.startsWith(part)));
      item.hidden=!ok;
      if(ok)n++;
    }
    output.textContent=n===index.length ? n+' Actors' : n+' of '+index.length+' Actors';
    empty.hidden=n!==0;
    clear.disabled=!input.value && !category.value;
    if(event && event.type!=='pageshow' && location.hash && index.some(({item})=>item.hidden && item.id===location.hash.slice(1))) {
      // A copied URL must not reopen a listing the current search just hid.
      history.replaceState(history.state,'',location.pathname+location.search);
    }
    if(offscreen)root.querySelector('.ad-bar').scrollIntoView({block:'start',behavior:'instant'});
    if(event?.type==='input' && input===document.activeElement && input.getBoundingClientRect().top<67) {
      form.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  function reset(event) {
    input.value='';
    category.value='';
    apply(event);
    input.focus();
  }
  form.addEventListener('submit',event=>event.preventDefault());
  input.addEventListener('input',apply);
  category.addEventListener('change',apply);
  clear.addEventListener('click',reset);
  empty.querySelector('button').addEventListener('click',reset);
  for(const button of root.querySelectorAll('.ad-address button')) {
    button.hidden=false;
    button.addEventListener('click',async()=>{
      const code=button.previousElementSibling;
      try {
        await navigator.clipboard.writeText(code.textContent);
        utToast(button.textContent.includes('ID') ? 'Actor ID copied' : 'MCP URL copied','ok');
      } catch {
        const range=document.createRange(), selection=window.getSelection();
        range.selectNodeContents(code);
        selection.removeAllRanges();
        selection.addRange(range);
        utToast('Selected the text. Use your device’s copy command.','bad');
      }
    });
  }
  function reveal() {
    const found=index.find(({item})=>item.id===location.hash.slice(1));
    if (!found) return;
    if(found.item.hidden) {
      input.value='';
      category.value='';
      apply();
    }
    found.item.querySelector('details').open=true;
    // Let fragment navigation, the disclosure and a possible mobile reflow
    // finish before aligning this entry below the sticky search controls.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!found.item.hidden && found.item.id===location.hash.slice(1)) {
        found.item.scrollIntoView({block:'start',behavior:'instant'});
      }
    }));
  }
  form.hidden=false;
  apply();
  reveal();
  window.addEventListener('hashchange',reveal);
  window.addEventListener('pageshow',apply);
})();
`;

export function renderActorsHtml(origin) {
  const { actors, as_of }=ACTOR_DIRECTORY;
  const catCounts = new Map();
  for (let i = 0; i < actors.length; i++) {
    const cat = actors[i].category;
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  }
  const categories = [...catCounts.keys()].sort();
  const options = categories.map((name) => `<option value="${esc(name)}">${esc(name)} (${catCounts.get(name)})</option>`).join('');
  const date = formatUtcDate(as_of);
  const title = 'Apify Actor directory · ' + actors.length + ' tools from Ultrathink Labs';
  const desc = 'Find an Apify Actor by task, source or input. Review required fields, dated event prices, the Store listing and OpenAPI schema for each tool.';
  return renderPage({
    origin, canonical:origin+'/actors', activeNav:'actors',
    title, desc,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: title, description: desc, url: origin + '/actors', numberOfItems: actors.length,
      publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin },
    },
    extraCss:cssTemplate(String(as_of).replace(/["\\]/g, '')), script:CLIENT_UTIL_JS+'\n'+client,
    bodyHtml:`${SPRITE}<div class="actors" id="actor-directory"><div class="ad-head"><div><div class="ad-label">Ultrathink Labs</div><h1>Apify Actor <em>directory</em></h1><nav aria-label="Actor resources"><a href="/integrations#apify">Setup guide</a><a href="/actors.json">Directory JSON</a><a href="/benchmarks">Free SEC demo</a></nav></div><div class="ad-note"><strong>USD rates as of <time datetime="${esc(as_of)}">${esc(date)}</time> UTC</strong>Apify’s FREE plan can incur charges. A run may include multiple start events. Check the latest Store price and set a spending limit before running.</div></div><form class="ad-tools" role="search" aria-label="Filter Apify Actors" hidden><label for="actor-search">Search Actors<span class="ad-search">${useIc('search')}<input id="actor-search" type="search" placeholder="Task, source or input" autocomplete="off" spellcheck="false" aria-controls="actor-list"/></span></label><label for="actor-category">Category<select id="actor-category" aria-controls="actor-list"><option value="">All categories</option>${options}</select></label><button type="button">Reset</button></form><div class="ad-bar"><output for="actor-search actor-category" aria-live="polite" aria-atomic="true">${actors.length} Actors</output><span>Browse without starting a run</span></div><div class="ad-list" id="actor-list">${actors.map(listing).join('')}<div class="ad-empty" hidden><h2>No matching Actors</h2><p>Try a broader term or search all categories.</p><button type="button">Show all Actors</button></div></div><a class="ad-back" href="#actor-directory">Back to top ↑</a></div>`,
  });
}
