import { ACTOR_DIRECTORY } from './actor_directory.js';
import { IC, renderPage } from './ssr_kit.js';
import { getUiBundle } from './ui_bundle.js';
import { escHtml as esc } from './utils.js';

const buildSprite = () => `<svg hidden aria-hidden="true">${['globe', 'vs', 'shield', 'cpu', 'file', 'search', 'ext', 'copy'].map((k) => {
  const inner = (IC[k] || '').replace(/^<svg[^>]*>|<\/svg>$/g, '');
  return `<symbol id="i-${k}" viewBox="0 0 24 24">${inner}</symbol>`;
}).join('')}</svg>`;
const useIc = (id) => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const icons = { Business: 'globe', Commerce: 'vs', Compliance: 'shield', Markets: 'cpu', Media: 'file', Research: 'search' };
const eventUnits = {
  'apify-default-dataset-item':'dataset item', 'domain-enriched':'enriched domain',
  'fda-record':'FDA record', 'kyb-record':'KYB record', 'lip-market':'LIP market',
  'podcast-enriched':'enriched podcast', 'reg-document':'regulatory document', 'url-audited':'audited URL',
};
let usdFmt = null;
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function formatUsd(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n >= 1000 || n < 0) {
    usdFmt ??= new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', minimumFractionDigits:2, maximumFractionDigits:10 });
    return usdFmt.format(n);
  }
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

export function renderActorsHtml(origin) {
  const b = getUiBundle();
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
    extraCss:b.css.actors.replaceAll('__AS_OF__', String(as_of).replace(/["\\]/g, '')), script:b.js.clientUtil+'\n'+b.js.actorsClient,
    bodyHtml:`${buildSprite()}<div class="actors" id="actor-directory"><div class="ad-head"><div><div class="ad-label">Ultrathink Labs</div><h1>Apify Actor <em>directory</em></h1><nav aria-label="Actor resources"><a href="/integrations#apify">Setup guide</a><a href="/actors.json">Directory JSON</a><a href="/benchmarks">Free SEC demo</a></nav></div><div class="ad-note"><strong>USD rates as of <time datetime="${esc(as_of)}">${esc(date)}</time> UTC</strong>Apify’s FREE plan can incur charges. A run may include multiple start events. Check the latest Store price and set a spending limit before running.</div></div><form class="ad-tools" role="search" aria-label="Filter Apify Actors" hidden><label for="actor-search">Search Actors<span class="ad-search">${useIc('search')}<input id="actor-search" type="search" placeholder="Task, source or input" autocomplete="off" spellcheck="false" aria-controls="actor-list"/></span></label><label for="actor-category">Category<select id="actor-category" aria-controls="actor-list"><option value="">All categories</option>${options}</select></label><button type="button">Reset</button></form><div class="ad-bar"><output for="actor-search actor-category" aria-live="polite" aria-atomic="true">${actors.length} Actors</output><span>Browse without starting a run</span></div><div class="ad-list" id="actor-list">${actors.map(listing).join('')}<div class="ad-empty" hidden><h2>No matching Actors</h2><p>Try a broader term or search all categories.</p><button type="button">Show all Actors</button></div></div><a class="ad-back" href="#actor-directory">Back to top ↑</a></div>`,
  });
}
