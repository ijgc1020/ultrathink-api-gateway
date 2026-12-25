import { secTableScript } from './sec_table.js';
import { FAVICON_URI, IC, THEME_INIT_JS } from './ssr_kit.js';
import { escHtml, getDirectProCheckoutUrl, safeJsonLd } from './utils.js';
import { BASE_NETWORK, BASE_USDC_ASSET, SOLANA_NETWORK, SOLANA_USDC_ASSET, getPayToConfig, X402_ROUTE_MAP } from './x402.js';

export const SEC_TRIAL_URL = 'https://eurocompliancestudio.com/benchmarks';

// Embedded verbatim. Use browser primitives only, including after bundling.
const trialScript = String.raw`(function trialApp() {
${secTableScript}
  const id = name => document.getElementById(name);
  const preview = id('preview'), quote = id('quote'), result = id('result'), price = id('price');
  const tabs = Array.from(document.querySelectorAll('[data-ticker]'));
  const config = JSON.parse(id('config').textContent);
  const source = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d+)\/\d+\/[\d-]+-index\.html?$/;
  const options = {credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'};
  let ticker = 'NVDA', epoch = 0;
  function node(tag,text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function filingSources(rows) {
    if (!rows.length) return node('p','No transaction rows in this sample.');
    const filings = new Map();
    for (const row of rows) {
      if (!filings.has(row.filing_url)) {
        filings.set(row.filing_url,{date:row.filing_date,names:new Set(),codes:new Map()});
      }
      const group = filings.get(row.filing_url);
      if (row.name.trim()) group.names.add(row.name.trim());
      const code = row.transaction_code + (row.table==='derivative' ? ' (derivative)' : '');
      group.codes.set(code,(group.codes.get(code) || 0)+1);
    }
    const detail = node('details','');
    detail.append(node('summary','Inspect filing sources (' + filings.size + ')'));
    let i=0;
    for (const [url,group] of filings) {
      const label = [++i+'. '+group.date,...group.names].join(' · ');
      const link = node('a',label+' ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(node('span',Array.from(group.codes,([code,n])=>code+' × '+n).join(' · ')));
      detail.append(link);
    }
    return detail;
  }
  const ledger = id('ledger');
  const number = new Intl.NumberFormat('en-US',{maximumFractionDigits:12});
  const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const format = (value,formatter) => value == null ? '—' : formatter.format(value);

  async function checkPreview(record) {
    if (record?.provider !== 'ultrathink-labs' || record.engine !== 'demo-equity-dd' ||
        record.schema_version !== '1.0.0' || record.fields_guaranteed !== true ||
        record.error || record.ok === false || record.success === false ||
        (Object.hasOwn(record,'partial') && typeof record.partial !== 'boolean') ||
        record.tier !== 'free_sandbox_demo' || record.company?.ticker !== ticker ||
        new Date(record.timestamp_utc).toISOString() !== record.timestamp_utc) throw Error();
    const {receipt_sha256:hash,...body} = record;
    const input = new TextEncoder().encode(JSON.stringify(body));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',input));
    if (Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('') !== hash) throw Error();
    return prepareSecTable(record);
  }

  function resetLedger() {
    ledger.hidden = true;
    ledger.replaceChildren();
  }

  function renderLedger(data,exported) {
    if (!exported.rows) return;
    const symbol = data.company.ticker;
    const top = node('div','');
    top.className = 'row';
    const title = node('div','');
    const label = node('p',exported.partial ? 'Partial coverage' : 'SEC ownership filings');
    label.className = 'eyebrow';
    title.append(label,node('h2',symbol + ' transactions'),
      node('p',exported.rows+' rows from '+exported.sources+' linked '+(exported.sources===1?'filing':'filings')+' · Checksum verified'));
    const action = node('div','');
    const button = node('button','Download CSV');
    button.id='download';
    button.className='primary';
    button.type='button';
    const state = node('span','');
    state.setAttribute('role','status');
    action.append(button,state);
    top.append(title,action);
    button.addEventListener('click',() => {
      if (!button.isConnected) return;
      let url;
      try {
        const a = node('a','');
        url = URL.createObjectURL(new Blob(['\uFEFF',exported.csv],{type:'text/csv;charset=utf-8'}));
        a.download = 'ultrathink-'+symbol+'-'+data.timestamp_utc.slice(0,10)+(exported.partial?'-partial':'')+'.csv';
        a.href = url;
        a.click();
        state.textContent='Download requested';
      } catch {
        state.textContent='Download unavailable. Open the free JSON instead.';
      } finally {
        if (url) setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
    });

    const detail = node('details','');
    detail.id='transactions';
    detail.append(node('summary','Review transactions'));
    const table = node('table','');
    table.setAttribute('aria-label',symbol+' SEC transactions in source order');
    const head = node('thead',''), line = node('tr',''), body = node('tbody','');
    const headers=['Transaction','Reported by','Code','Shares','Price (USD)','Value (USD)','Filing'];
    for (const name of headers) {
      const th = node('th',name);
      th.scope='col';
      line.append(th);
    }
    head.append(line);
    for (const t of data.insider_trades) {
      const tr = node('tr','');
      const values = [t.transaction_date || '—',t.name,t.transaction_code,
        format(t.transaction_shares,number),format(t.transaction_price_per_share,number),
        format(t.transaction_value_usd,money),''];
      for (const [i,value] of values.entries()) {
        const td = node('td',value);
        td.dataset.label = headers[i];
        if (i === 1) td.append(node('span',t.title+(t.ticker===symbol?'':' · Filed as '+t.ticker)));
        if (i === 2) td.append(node('span',t.table === 'derivative' ? 'Derivative' : 'Non-derivative'));
        if (i === 6) {
          const link = node('a',t.filing_date+' ↗');
          link.href = t.filing_url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.setAttribute('aria-label','Open SEC filing for '+t.name+' filed '+t.filing_date);
          td.append(link);
          if (t.form_type) td.append(node('span','Form '+t.form_type));
        }
        tr.append(td);
      }
      body.append(tr);
    }
    table.append(head,body);
    detail.append(table);
    const note = node('p','Values are rounded by row. Totals in the JSON round once, so the last cent may differ. A dash means no value was reported. Amendments can repeat earlier trades.');
    note.className='note';
    ledger.replaceChildren(top,detail,note);
    ledger.hidden=false;
  }

  function output(data,exported) {
    const summary = data.cluster_summary, rows = data.insider_trades;
    const cik = {NVDA:1045810,AAPL:320193,MSFT:789019,GOOGL:1652044,TSLA:1318605}[ticker];
    if (!/^\d{10}$/.test(data.company?.cik) || Number(data.company.cik) !== cik ||
        typeof data.company.name !== 'string' || !data.company.name.trim() ||
        typeof data.timestamp_utc !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(data.timestamp_utc)) throw Error();
    if (data.tier !== 'free_sandbox_demo' || data.company?.ticker !== ticker ||
        !Number.isInteger(summary?.filings_parsed) || summary.filings_parsed < 0 || summary.filings_parsed > 5 ||
        !Number.isInteger(summary.filings_unavailable) || summary.filings_unavailable < 0 ||
        summary.filings_parsed + summary.filings_unavailable > 5 ||
        !Array.isArray(rows) || rows.some(r => (r.ticker !== ticker && !(ticker === 'GOOGL' && r.ticker === 'GOOG')) || Number(source.exec(r.filing_url)?.[1]) !== cik ||
          typeof r.name !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(r.filing_date) ||
          !/^[A-Z]$/.test(r.transaction_code) || !['non_derivative','derivative'].includes(r.table))) throw Error();
    const partial = data.partial || summary.filings_unavailable > 0;
    const status = node('p', summary.filings_unavailable > 0 ? 'Partial sample · Some filings could not be read.'
      : partial ? 'Partial sample · Check source coverage in the JSON.' : 'Free preview · SEC ownership filings');
    status.className = partial ? 'warn' : 'eyebrow';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const heading = node('h2',ticker + ' · ' + data.company.name);
    const figures = node('div','');
    figures.className = 'figures';
    const counts = code => rows.filter(r => r.table === 'non_derivative' && r.transaction_code === code).length;
    for (const [label,value] of [['Filings read',summary.filings_parsed],['Transactions',rows.length],['P · Buys',counts('P')],['S · Sales',counts('S')]]) {
      const pair = node('div','');
      pair.append(node('strong',value),node('span',label));
      figures.append(pair);
    }
    const detail = filingSources(rows);
    const date = new Date(data.timestamp_utc);
    if (!Number.isFinite(+date)) throw Error();
    renderLedger(data,exported);
    result.replaceChildren(status,heading,figures,detail,node('small','Response issued ' + date.toISOString().slice(0,16).replace('T',' ') + ' UTC. Check each filing date.'));
  }
  function select(button) {
    epoch++;
    resetLedger();
    ticker = button.dataset.ticker;
    for (const tab of tabs) tab.setAttribute('aria-pressed',String(tab === button));
    preview.disabled = quote.disabled = false;
    preview.textContent = 'Preview ' + ticker;
    quote.textContent = 'Check price for ' + ticker;
    id('command').textContent = config.cli + ' equity ' + ticker + ' --free --json';
    id('unsigned').textContent = config.cli + ' quote insider-trades ' + ticker + ' --json';
    id('sample').href = '/v1/demo/equity-dd?ticker=' + ticker + '&limit=5';
    result.replaceChildren(node('h2',ticker),node('p','Select Preview to load up to five recent filings for this issuer.'));
    price.replaceChildren();
    for (const label of document.querySelectorAll('.copy-state')) label.textContent='';
  }
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const code = id(button.dataset.copy), label = button.previousElementSibling;
      const token = epoch;
      label.textContent='';
      try {
        await navigator.clipboard.writeText(code.textContent);
        if (token===epoch) label.textContent='Copied';
      } catch {
        if (token!==epoch) return;
        const range=document.createRange(), selection=window.getSelection();
        range.selectNodeContents(code);
        selection.removeAllRanges();
        selection.addRange(range);
        label.textContent='Selected. Copy manually.';
      }
    });
  }
  for (const tab of tabs) tab.addEventListener('click',() => select(tab));
  async function request(isQuote) {
    const token = epoch, btn = isQuote ? quote : preview, panel = isQuote ? price : result;
    const initialY = window.scrollY;
    if (isQuote) price.className='';
    else resetLedger();
    btn.disabled = true;
    const controller = new AbortController();
    const stop = setTimeout(() => controller.abort(),18000);
    const loadingLine = node('p',isQuote ? 'Checking the unsigned quote…' : 'Loading ' + ticker + ' filings…');
    if (!isQuote) { loadingLine.setAttribute('role','status'); loadingLine.setAttribute('aria-live','polite'); }
    panel.replaceChildren(loadingLine);
    try {
      const path = isQuote ? config.path + '?ticker=' + ticker + '&limit=10' : id('sample').href;
      const res = await fetch(path,{...options,signal:controller.signal});
      if (res.headers.has('content-range')) throw Error();
      const data = await res.json();
      if (token !== epoch) return;
      if (!isQuote) {
        if (res.status !== 200) throw Error();
        const exported = await checkPreview(data);
        if (token !== epoch) return;
        output(data,exported);
      } else {
        const matches = item => item?.x402Version === 2 && item.resource?.url === location.origin + config.path &&
          item.invalidReason == null && item.error === 'Payment Required' &&
          Array.isArray(item.accepts) && item.accepts.length >= config.terms.length &&
          config.terms.every(term => item.accepts.some(a => a.scheme === 'exact' && a.network === term.network &&
            a.asset === term.asset && a.payTo === term.payTo && a.amount === config.amount));
        if (res.status !== 402 || !matches(data) || !res.headers.has('payment-required')) throw Error();
        for (const name of ['payment-required','x-payment-required']) {
          const encoded = res.headers.get(name);
          if (encoded != null && !matches(JSON.parse(atob(encoded)))) throw Error();
        }
        price.replaceChildren(node('strong',ticker + ' · ' + config.usdc + ' USDC per request'),
          node('p','Base or Solana · Up to 10 filings. HTTP 402 received. No funds sent.'));
      }
    } catch {
      if (isQuote && token === epoch) price.className='failed';
      if (token === epoch) {
        const errLine = node('p',isQuote ?
          'Quote unavailable or terms changed. No funds sent. Try again.' :
          'Could not verify the ' + ticker + ' sample. Try the preview again or open the JSON response.');
        if (!isQuote) { errLine.setAttribute('role','status'); errLine.setAttribute('aria-live','polite'); }
        panel.replaceChildren(errLine);
      }
    } finally {
      clearTimeout(stop);
      if (token === epoch) btn.disabled = false;
      // Keep a low-screen price check in view without chasing readers who
      // have moved on or scrolling to a response for a different issuer.
      if (isQuote && token===epoch && Math.abs(window.scrollY-initialY)<16) {
        const bounds=btn.getBoundingClientRect();
        if (bounds.top>=0 && bounds.top<window.innerHeight && panel.getBoundingClientRect().bottom>window.innerHeight) {
          panel.scrollIntoView({block:'nearest',behavior:'instant'});
        }
      }
    }
  }
  preview.addEventListener('click',() => request(false));
  quote.addEventListener('click',() => request(true));
  const themeBtn = id('themeBtn');
  if (themeBtn && document.documentElement) {
    const syncTheme = () => themeBtn.setAttribute('aria-pressed', String(document.documentElement.dataset.theme === 'dark'));
    syncTheme();
    themeBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      syncTheme();
      try { localStorage.setItem('ec-theme', next); localStorage.setItem('ut_theme', next); } catch {}
    });
  }
  document.querySelectorAll('[data-script]').forEach(el => el.hidden = false);
})();`;

const style = `
*{box-sizing:border-box}body{margin:0;background:#f5f5ee;color:#132d2a;font:16px/1.54 system-ui,sans-serif}
.wrap{max-width:1160px;padding-inline:clamp(18px,5vw,64px);margin:auto}
header,footer,.row,.tabs,.links,.title{display:flex;align-items:center;flex-wrap:wrap;gap:12px 22px}
header,footer,.row,.title{justify-content:space-between}header{min-height:84px;padding-block:14px;border-bottom:1px solid #c8d1c9}
.brand{display:flex;gap:10px;align-items:center;font-size:20px;letter-spacing:-.7px;text-decoration:none;font-weight:750}
a{color:#075b50;text-underline-offset:.23em}a:hover{text-decoration-thickness:2px}
nav a,footer a,.links a{display:inline-flex;align-items:center;min-height:44px;font-weight:600;font-size:14px}
nav{display:flex;align-items:center;flex-wrap:wrap;gap:2px 14px}nav a[aria-current=page]{text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:2px}.hdr-r{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.theme-btn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;min-height:44px;padding:0;border-radius:9px}.theme-btn .ic{width:17px;height:17px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}html[data-theme="dark"] .ic-moon,html:not([data-theme="dark"]) .ic-sun{display:none}button,summary{font:inherit;cursor:pointer;font-weight:640;min-height:46px}
button{border:1px solid #597268;padding:10px 17px;border-radius:9px;background:transparent;color:inherit;transition:background .16s,transform .16s}
button:hover{background:#e0e7dc}button:active{transform:translateY(1px)}button:disabled{cursor:progress;opacity:.75}
button[aria-pressed=true],.primary{background:#103c36;color:#fff;border-color:#103c36}.primary:hover{background:#1b5148}
:focus-visible{outline:3px solid #cb5600;outline-offset:4px}.sheet :focus-visible{outline-color:#f5d36c}.skip{position:absolute;left:-200vw}.skip:focus{left:10px;top:10px;background:white;color:#132d2a;padding:8px}
main{padding-block:clamp(38px,6vw,74px) 48px}h1,h2,h3,p{margin:0}h1,h2{letter-spacing:-.045em;line-height:1.07;text-wrap:balance}
h1{font-size:clamp(38px,5.7vw,68px);max-width:15ch;margin-block:16px 22px;font-weight:630}
h2{font-size:clamp(26px,3vw,36px);font-weight:640}h3{font-size:17px}
.lead{font-size:clamp(17px,1.7vw,20px);max-width:54ch;color:#38544f}
.eyebrow,th{font:600 12px/1.5 ui-monospace,Consolas,monospace;text-transform:uppercase;letter-spacing:.09em}
.grid{display:grid;grid-template-columns:1fr 1.05fr;gap:clamp(24px,4vw,50px);align-items:center}
.grid>*{min-width:0}.tabs{gap:6px;margin:28px 0 14px}.tabs button{font-size:14px;padding:9px 11px}
.sheet{color:#f1f8ef;background:#103c36;border-radius:19px;padding:clamp(20px,3.1vw,39px);overflow-wrap:anywhere;box-shadow:0 15px 30px -26px #133f39}
.sheet a,.sheet .eyebrow,.sheet summary{color:#c7f49f}.sheet small,.sheet p.note,.figures span{color:#d0ded9}
.sheet h2{margin-block:14px 22px}.sheet small{display:block;font-size:13px;margin-top:12px}.sheet details a{display:block;padding:11px 0}
.figures{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#40625b;border-block:1px solid #40625b}
.figures div{padding:12px 0;background:#103c36}.figures div:nth-child(even){padding-left:22px}
.figures strong{display:block;font-size:39px;font-weight:540;font-variant-numeric:tabular-nums;line-height:1.18}
.figures span,.note{font-size:14px}.note{margin-top:16px;color:#425c57}.warn{color:#ffdf99}summary{padding-block:13px}
section+section{border-top:1px solid #c8d1c9;margin-top:46px;padding-top:38px}
section h2+p,.row p{margin-top:12px;max-width:57ch}.row{gap:24px}.row button{white-space:normal}
#price:not(:empty){border-left:3px solid #227f5c;margin-top:22px;padding:12px 16px;background:#e4efdf}
code{display:block;overflow-wrap:anywhere;font:14px/1.65 ui-monospace,Consolas,monospace;margin:9px 0 23px;padding:16px;background:#e8ebe4;border-radius:9px}
summary{overflow-wrap:anywhere}.tbl-wrap{max-width:100%;overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin-top:16px}
td,th{border-bottom:1px solid #cdd5cd;text-align:right;padding:12px 6px}td:first-child,th:first-child{text-align:left}
footer{padding:20px 0 32px;border-top:1px solid #c8d1c9}footer a{overflow-wrap:anywhere}
.cli-head,.copy-tools{display:flex;align-items:center;justify-content:space-between;gap:4px 10px;flex-wrap:wrap}
.cli-head{margin-top:18px}.copy-tools{margin-left:auto}.copy-tools button{min-height:44px;padding:7px 13px;font-size:14px}
.copy-state{font-size:13px;color:#075b50}.cli-head+code{margin-top:4px;user-select:all;text-wrap:balance}
.sheet details a span{display:block;color:#d0ded9;font-size:14px}.sheet details a+a{border-top:1px solid #43635a}
#price{scroll-margin-bottom:14px}#price.failed{border-color:#b45309;background:#fcedd1}
#ledger{background:#e8efe5;border:1px solid #cad8ca;border-radius:18px;padding:clamp(16px,3vw,32px);margin-top:28px;overflow-wrap:anywhere}
#ledger h2{font-size:clamp(23px,3vw,32px);margin:5px 0 0}
#ledger .row{gap:14px}
#ledger .row p{margin-block:5px}
#ledger .row span{display:block;font-size:13px;margin-top:4px;max-width:25ch}
#ledger details{border-block:1px solid #b5cbbd;margin-top:18px}
#ledger summary{color:#075345}
#ledger summary:hover{text-decoration:underline;text-underline-offset:4px}
#ledger td{vertical-align:top;font-size:14px}
#ledger td span{display:block;font-size:12px;color:#425c57}
#ledger td a{min-height:44px;display:inline-flex;align-items:center;margin-block:-11px}
#ledger tbody tr:hover{background:#f4f7ec}
#ledger table{table-layout:fixed;margin-top:0}
#ledger tr:last-child td{border-bottom:none}
#ledger :is(td,th):nth-child(2){width:21%;text-align:left}
#ledger :is(td,th):nth-child(3){width:12%;text-align:left}
#ledger .note{margin-bottom:0}
@media(max-width:920px){
 #ledger table,#ledger tbody{display:block}
 #ledger thead{position:absolute;clip-path:inset(50%);height:1px;width:1px;overflow:hidden}
 #ledger tbody tr{display:block;padding:10px 0;border-top:1px solid #b5cbbd}
 #ledger tbody td:nth-child(n){display:block;position:relative;width:auto;text-align:right;border:0;padding:5px 0 5px 41%;min-height:30px}
 #ledger td::before{content:attr(data-label);position:absolute;left:0;top:6px;width:40%;text-align:left;color:#425c57;font-size:13px}
 #ledger td:last-child{margin-block:8px}
}
[hidden]{display:none!important}
@media(max-width:870px){.grid{grid-template-columns:1fr}.tabs{margin-top:22px}header{min-height:70px}h1{max-width:18ch}}
@media(max-width:480px){header{gap:6px 12px}.hdr-r{width:100%;justify-content:space-between}.brand{font-size:18px}.tabs button{flex:1 0 29%}th{font-size:11px}td{font-size:14px}td,th{padding:10px 6px}.links{gap:4px 16px}section+section{margin-top:30px;padding-top:26px}}
@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}
@media(prefers-reduced-motion:reduce){button{transition:none}}
html[data-theme="dark"]{color-scheme:dark}
html[data-theme="dark"] body{background:#0e1917;color:#eaf2ee}
html[data-theme="dark"] header,html[data-theme="dark"] footer,html[data-theme="dark"] section+section{border-color:#26403a}
html[data-theme="dark"] a,html[data-theme="dark"] .copy-state{color:#9ae6b4}
html[data-theme="dark"] .lead,html[data-theme="dark"] .note,html[data-theme="dark"] #ledger td span,html[data-theme="dark"] #ledger td::before{color:#b7ccc4}
html[data-theme="dark"] button{border-color:#7ba093;color:#eaf2ee}
html[data-theme="dark"] button:hover{background:#1b322d}
html[data-theme="dark"] button[aria-pressed=true],html[data-theme="dark"] .primary{background:#c7f49f;color:#0c2622;border-color:#c7f49f}
html[data-theme="dark"] .primary:hover{background:#dcf9c0}
html[data-theme="dark"] :focus-visible{outline-color:#f5d36c}
html[data-theme="dark"] .skip:focus{background:#103c36;color:#f1f8ef}
html[data-theme="dark"] .sheet{background:#0b2b26;border:1px solid #2b544c}
html[data-theme="dark"] .figures div{background:#0b2b26}
html[data-theme="dark"] code{background:#162623;color:#e2f0ea;border:1px solid #26403a}
html[data-theme="dark"] td,html[data-theme="dark"] th{border-color:#26403a}
html[data-theme="dark"] #price:not(:empty){background:#132e27;border-color:#4ade80}
html[data-theme="dark"] #price.failed{background:#34220f;border-color:#f59e0b}
html[data-theme="dark"] #ledger{background:#132421;border-color:#294640}
html[data-theme="dark"] #ledger details,html[data-theme="dark"] #ledger tbody tr{border-color:#294640}
html[data-theme="dark"] #ledger summary{color:#c7f49f}
html[data-theme="dark"] #ledger tbody tr:hover{background:#1a302c}
`;

export function trialHtml(env,rows,method,paidRoutes=[]) {
  const spec = X402_ROUTE_MAP.get('/v1/x402/insider-trades');
  const pay = getPayToConfig(env);
  const cli = 'npx -y ultrathink-decision-desk';
  const pageTitle = 'SEC filing preview and API benchmarks | Ultrathink Agent Decision Desk';
  const pageDesc = 'Inspect SEC ownership filings, download source-linked CSV rows and check an unsigned x402 quote. Includes free examples and measured API response times.';
  const ogImg = 'https://eurocompliancestudio.com/og/home.svg';
  const config = {cli,path:spec.path,amount:spec.amountAtomic,usdc:spec.priceUsd,terms:[
    {network:BASE_NETWORK,asset:BASE_USDC_ASSET,payTo:pay.base},
    {network:SOLANA_NETWORK,asset:SOLANA_USDC_ASSET,payTo:pay.solana},
  ]};
  const allPaid = paidRoutes.length ? paidRoutes : [...X402_ROUTE_MAP.values()];
  const paidTableRows = allPaid.map((r) => `<tr><td><code>${escHtml(r.path)}</code></td><td>${escHtml(r.title)}</td><td>$${r.priceUsd.toFixed(3)} USDC</td></tr>`).join('');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Ultrathink Agent Decision Desk — SEC Filing Preview & API Benchmarks',
    url: SEC_TRIAL_URL,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    description: pageDesc,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: 'https://eurocompliancestudio.com' },
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f5f5ee" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0e1917" media="(prefers-color-scheme: dark)">
<title>${pageTitle}</title>
<meta name="description" content="${pageDesc}">
<link rel="canonical" href="${SEC_TRIAL_URL}"><link rel="icon" type="image/svg+xml" href="${FAVICON_URI}">
<meta property="og:type" content="website"><meta property="og:title" content="${pageTitle}"><meta property="og:description" content="${pageDesc}"><meta property="og:url" content="${SEC_TRIAL_URL}"><meta property="og:image" content="${ogImg}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${pageTitle}"><meta name="twitter:description" content="${pageDesc}"><meta name="twitter:image" content="${ogImg}">
<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>
<script id="ut-theme-init">${THEME_INIT_JS}</script><style>${style}</style></head>
<body><a class="skip" href="#main">Skip to preview</a><div class="wrap">
<header><a href="https://eurocompliancestudio.com/" class="brand"><svg width="31" height="31" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#103c36"/><path d="M8 8v9a8 8 0 0016 0V8m-8 0v9" stroke="#c7f49f" stroke-width="3" fill="none"/></svg>Ultrathink</a>
<div class="hdr-r"><nav aria-label="Primary navigation"><a href="https://eurocompliancestudio.com/">Studio</a><a href="/ucp-leaderboard">Leaderboard</a><a href="/compare">Compare</a><a href="/benchmarks" aria-current="page">Benchmarks</a><a href="/mcp-tools-directory">API &amp; MCP</a><a href="/actors">Actors</a><a href="/integrations">Integrations</a><a href="#integrate">CLI</a><a href="#timings">Timings</a></nav><button type="button" id="themeBtn" class="theme-btn" aria-label="Toggle color theme" aria-pressed="false" title="Toggle light/dark theme">${IC.sun}${IC.moon}</button></div></header>
<main id="main"><section class="grid">
<div><p class="eyebrow">Agent Decision Desk / SEC</p><h1>Read the filings behind the trades.</h1>
<p class="lead">Preview up to five recent ownership filings for free. See purchases and sales, open each SEC record or download a source-linked CSV.</p>
<div class="tabs" role="group" aria-label="Issuer" data-script hidden>${['NVDA','AAPL','MSFT','GOOGL','TSLA'].map(t=>`<button type="button" data-ticker="${t}" aria-pressed="${t==='NVDA'}">${t}</button>`).join('')}</div>
<div class="links"><button type="button" class="primary" id="preview" data-script hidden>Preview NVDA</button><a id="sample" href="/v1/demo/equity-dd?ticker=NVDA&amp;limit=5">Open free JSON ↗</a></div>
<p class="note">No account or wallet needed. The preview and price check cannot sign a payment.</p></div>
<div class="sheet"><div id="result">
<p class="eyebrow" role="status" aria-live="polite">Saved example · 15 Dec 2026 UTC</p><h2>NVDA · NVIDIA CORP</h2>
<div class="figures"><div><strong>5</strong><span>Filings read</span></div><div><strong>8</strong><span>Transactions</span></div><div><strong>0</strong><span>P · Buys</span></div><div><strong>3</strong><span>S · Sales</span></div></div>
<small>The other five rows used code F for payment of an exercise price or tax liability. <a href="https://www.sec.gov/Archives/edgar/data/1045810/000124382126000011/0001243821-26-000011-index.htm">View one filing ↗</a></small></div>
<p class="note">P and S count non-derivative transactions, including private trades. One filing can contain several rows. <a href="https://www.sec.gov/files/form4.pdf#page=11">SEC code guide ↗</a></p></div></section>
<section id="ledger" aria-label="Transaction export" hidden></section>
<section id="terms"><div class="row"><div><h2>Check the price first</h2><p>The insider trades endpoint covers other SEC issuers and up to 10 filings for ${spec.priceUsd} USDC per request. Choose Base or Solana in your own payment client.</p></div>
<button type="button" id="quote" data-script hidden>Check price for NVDA</button></div><div id="price" role="status" aria-live="polite"></div></section>
<section id="integrate"><h2>Try it in your terminal</h2><p>Run the free preview, then request the unsigned terms. Neither command sends a payment signature.</p>
<div class="cli-head"><h3>Free equity preview</h3><div class="copy-tools"><span class="copy-state" role="status"></span><button type="button" aria-label="Copy free equity preview command" data-copy="command" data-script hidden>Copy</button></div></div>
<code id="command">${cli} equity NVDA --free --json</code>
<div class="cli-head"><h3>Insider trades quote</h3><div class="copy-tools"><span class="copy-state" role="status"></span><button type="button" aria-label="Copy insider trades quote command" data-copy="unsigned" data-script hidden>Copy</button></div></div>
<code id="unsigned">${cli} quote insider-trades NVDA --json</code>
<p>Verify the amount, asset, network and recipient before signing. If settlement is uncertain, check the transaction before retrying.</p>
<div class="links"><a href="/.well-known/x402">Payment catalog</a><a href="/skill.md">Agent guide</a><a href="https://eurocompliancestudio.com/actors#sec-edgar-insider-clusters">SEC purchases on Apify</a><a href="/openapi.json">OpenAPI</a><a href="https://github.com/ijgc1020/ultrathink-decision-desk">CLI &amp; SDK ↗</a></div>
<details><summary>Published recipients</summary>Base<code>${escHtml(pay.base)}</code>Solana<code>${escHtml(pay.solana)}</code></details></section>
<section id="timings"><h2>API benchmarks &amp; x402 / MPP routes</h2><p>${escHtml(method)}</p>
<div class="tbl-wrap" tabindex="0"><table aria-label="Historical free demo latency"><thead><tr><th>Free JSON</th><th>Miss</th><th>Warm median</th></tr></thead>
<tbody>${rows.map(r=>`<tr><td><a href="${r.ours.replace('/x402/','/demo/')}">${escHtml(r.vertical)}</a></td><td>${r.miss_ms} ms</td><td>${r.hit_median_ms} ms</td></tr>`).join('')}</tbody></table></div>
<h3 style="margin-top:28px">All 6 x402 v2 &amp; Tempo MPP paid routes (keyless USDC, zero signup)</h3>
<p class="note" style="margin-top:6px">Free 5-asset sandbox costs $0 with no key. Query any ticker, market, token, company, or URL immediately via keyless x402 (Base/Solana USDC) or Tempo MPP, via <a href="${escHtml(getDirectProCheckoutUrl(env))}" target="_blank" rel="noopener">Direct Pro ($9/mo via Polar)</a>, or via RapidAPI (<code>*.p.rapidapi.com</code> only).</p>
<div class="tbl-wrap" tabindex="0"><table aria-label="All six paid x402 and MPP routes"><thead><tr><th>Route</th><th>Capability</th><th>USDC / call</th></tr></thead>
<tbody>${paidTableRows}</tbody></table></div>
<div class="links"><a href="/benchmarks?format=json">Benchmark JSON</a><a href="/.well-known/x402">x402 Catalog</a><a href="https://github.com/ijgc1020/ultrathink-api-gateway">Method and source ↗</a></div></section>
</main><footer><span>Ultrathink Agent Decision Desk</span><div class="links"><a href="https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge">What Agents Buy (Grade A) ↗</a><a href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway">Glama MCP connector ↗</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/llms.txt">/llms.txt</a></div></footer></div>
<script type="application/json" id="config">${JSON.stringify(config).replaceAll('<','\\u003c')}</script>
<script>${trialScript}</script></body></html>`;
}
