// Page-local state. A changed input invalidates the old result and cancels pending work.
export const DESK_CLIENT = String.raw`
async function getResult(path, opts, signal) {
  const response = await fetch(path, { ...opts, signal, cache:'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Object.keys(data).length) {
    throw new Error(data.error || 'No usable response. Please try again.');
  }
  return data;
}
const warningList = (notes, cls) => notes?.length ?
  '<ul class="'+cls+'">'+notes.map(note => '<li>'+esc(note)+'</li>').join('')+'</ul>' : '';

function receipt(d) {
  const inv = d.invoice;
  const field = (title, value) => '<dt>'+esc(title)+'</dt><dd>'+esc(value || '—')+'</dd>';
  const money = amount => Number.isFinite(amount) ?
    amount.toLocaleString(document.documentElement.lang,{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(inv.currency || '') : '—';
  const notes = warningList(d.errors,'err')+warningList(d.warnings,'warn');
  if (!inv) return notes || text.fail;
  const payment = d.epc_girocode_payload ?
    '<details><summary>EPC SEPA · '+esc(inv.iban)+'</summary><pre>'+esc(d.epc_girocode_payload)+'</pre></details>' : '';
  return '<article class="receipt"><header><b>'+esc(inv.invoice_number || '—')+'</b><time>'+esc(inv.issue_date)+'</time></header>'+
    '<dl>'+field(text.seller,inv.seller_name)+field(text.buyer,inv.buyer_name)+'</dl>'+
    '<dl>'+field(text.net,money(inv.net_total))+field(text.tax,money(inv.tax_total))+field(text.gross,money(inv.gross_total))+
    (inv.prepaid_amount?field(text.prepaid||'Prepaid',money(inv.prepaid_amount)):'')+
    (inv.rounding_amount?field(text.rounding||'Rounding',money(inv.rounding_amount)):'')+'</dl>'+
    '<div class="balance"><span>'+text.due+'</span><b>'+esc(money(inv.amount_due))+'</b></div></article>'+
    '<p class="mut">'+esc(d.profile_detected)+' · '+esc(inv.buyer_reference || inv.seller_vat || d.syntax)+'</p>'+notes+payment;
}

function drawParcels(collection) {
  const svg = $('geoSvg');
  svg.replaceChildren();
  const shapes = [], pts = [];
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const feature of collection?.features || []) {
    const { type, coordinates } = feature.geometry;
    if (type === 'Point') pts.push(coordinates);
    else if (type === 'Polygon') shapes.push(coordinates);
    else if (type === 'MultiPolygon') shapes.push(...coordinates);
  }
  for (const [lon, lat] of pts.concat(shapes.flat(2))) {
    west = Math.min(west,lon); east = Math.max(east,lon);
    south = Math.min(south,lat); north = Math.max(north,lat);
  }
  const aspect = Math.cos((south + north) * Math.PI / 360);
  const scale = Math.min(360 / Math.max(1e-9,(east-west)*aspect), 164 / Math.max(1e-9,north-south));
  const x = lon => (200 + (lon-(west+east)/2)*scale*aspect).toFixed(2);
  const y = lat => (100 - (lat-(north+south)/2)*scale).toFixed(2);
  svg.innerHTML = shapes.map(rings => '<path fill-rule="evenodd" d="'+rings.map(ring =>
    'M'+ring.map(pt => x(pt[0])+','+y(pt[1])).join('L')+'Z').join(' ')+'"/>').join('') +
    pts.map(pt => '<circle r="4" cx="'+x(pt[0])+'" cy="'+y(pt[1])+'"/>').join('');
}

function plotReport(d) {
  return warningList(d.errors,'err')+warningList(d.pre_fixes_applied,'good')+(d.diagnostics || []).map(f =>
    '<section class="plot"><b>'+esc(f.plot_name)+'</b> · '+esc(f.geometry_type)+
    (d.repaired_geojson ? ' · '+esc(f.computed_area_ha)+' ha' : '')+
    warningList(f.errors,'err')+warningList(f.auto_fixes_applied,'good')+warningList(f.warnings,'warn')+'</section>').join('');
}

function desk(id, sample) {
  const el = suffix => $(id+suffix);
  const geo = id === 'geo', mode = geo ? 'eudr' : 'einvoice';
  const input = el('In'), status = el('Status'), out = $(geo ? 'eudrOut' : 'einvoiceOut');
  const original = out.innerHTML, meta = el('Meta').textContent;
  let exportData, task, revision = 0;
  const initial = () => {
    out.innerHTML = original;
    status.textContent = text.example;
    if (geo) drawParcels(JSON.parse(sample));
  };
  function editor(open) {
    el('Toggle').setAttribute('aria-expanded',String(open));
    el('Editor').hidden = !open;
    if (open) input.focus();
  }
  function invalidate() {
    revision++;
    task?.abort();
    task = null;
    exportData = null;
    el('Export').hidden = true;
    el('Run').disabled = el('Bulk').disabled = false;
    el('Clear').hidden = false;
    el('Sample').disabled = !!input.value.trim();
    status.textContent = '—';
    status.className = 'stamp';
    out.removeAttribute('aria-busy');
    out.textContent = text.wait;
    if (geo) drawParcels(null);
    el('Meta').textContent = meta;
  }
  function error(message) {
    status.textContent = text.fail;
    status.className = 'stamp err';
    out.textContent = message;
    utToast(message, 'bad');
  }
  async function load(files) {
    const file = files?.[0];
    if (!file) return;
    invalidate();
    input.value = '';
    el('Sample').disabled = false;
    if (files.length !== 1) return error(text.batch+' · 1–25');
    if (file.size > 1048576 || !file.size) return error('Select a non-empty file up to 1 MB.');
    const version = revision;
    try {
      const raw = await file.text();
      if (version !== revision) return;
      input.value = raw;
      el('Sample').disabled = true;
      el('Meta').textContent = file.name;
      el('Run').focus({preventScroll:true});
    } catch {
      if (version === revision) error('Could not read this file.');
    }
  }
  const drop = el('Drop');
  for (const event of ['dragenter','dragover','dragleave','drop']) {
    drop.addEventListener(event,e => {
      e.preventDefault();
      drop.classList.toggle('drag',event === 'dragenter' || event === 'dragover');
      if (event === 'drop') load(e.dataTransfer.files);
    });
  }
  el('File').onchange = event => { load(event.target.files); event.target.value = ''; };
  el('Toggle').onclick = () => editor(el('Editor').hidden);
  input.oninput = invalidate;
  el('Batch').onchange = invalidate;
  el('Clear').onclick = () => {
    input.value = el('Batch').value = '';
    invalidate(); initial(); editor(false); el('Clear').hidden = true;
    el('File').focus({preventScroll:true});
  };
  async function run(batch = false) {
    const files = [...el('Batch').files];
    if (!batch && !input.value.trim()) { editor(true); utToast(text.choose+' · '+text.paste,'bad'); return; }
    if (batch && !$('proKeyInput').value.trim()) {
      $('proKeyInput').focus();
      utToast('Enter a direct gateway key first.','bad');
      return;
    }
    const label = el('Meta').textContent;
    invalidate();
    el('Meta').textContent = label;
    if (batch && (!files.length || files.length > 25)) return error(text.batch+' · 1–25');
    if (batch && files.reduce((n,f)=>n+f.size,0)>1048576) return error('Batch limit · 1 MB');
    task = new AbortController();
    const active = task, timer = setTimeout(() => active.abort(),20000);
    status.textContent = '…';
    el('Run').disabled = el('Bulk').disabled = true;
    out.setAttribute('aria-busy','true');
    out.innerHTML = utSkel(3);
    try {
      const body = batch ? JSON.stringify({ mode, items: await Promise.all(files.map(f=>f.text())) }) : input.value;
      if (active !== task) return;
      if (new Blob([body]).size>1048576) throw new Error('1 MB maximum');
      const headers = { 'content-type':batch ? 'application/json' : 'text/plain' };
      if (batch) headers['x-api-key'] = $('proKeyInput').value.trim();
      const response = await getResult('/v1/compliance-'+(batch?'batch':'validate?mode='+mode),{method:'POST',headers,body},active.signal);
      if (active !== task) return;
      if (!response.data?.length) throw new Error(text.fail);
      const d = response.data[0];
      const valid = response.data.every(r => geo ? !!r.repaired_geojson : r.valid);
      const validCount = geo ? response.data.filter(r => !!r.repaired_geojson).length : (response.valid_count ?? response.data.filter(r => r.valid).length);
      exportData = geo ? (batch ? response.merged_geojson : d.repaired_geojson) :
        (batch ? response.combined_invoice_review_csv : d.invoice_review_csv);
      if (geo) drawParcels(exportData);
      const result = geo ? plotReport : receipt;
      out.innerHTML = batch ? response.data.map((item,i) => '<details><summary>'+
        esc(files[i].name)+' · '+((geo ? item.repaired_geojson : item.valid) ? text.pass : text.fail)+
        '</summary>'+result(item)+'</details>').join('') : result(d);
      const hasPartialExport = Boolean(batch && !geo && exportData && validCount > 0);
      status.className = 'stamp '+(valid ? 'good' : 'warn');
      status.textContent = batch ? (validCount+' / '+files.length+(valid ? '' : ' · '+text.fail)) : (!valid ? text.fail : geo ? response.data[0].total_area_ha+' ha' : text.pass);
      el('Export').hidden = !exportData || (!valid && !hasPartialExport);
      if (matchMedia('(max-width:800px)').matches) status.closest('.proof').scrollIntoView({block:'start'});
      utToast(status.textContent,valid?'ok':'bad');
    } catch(e) {
      if (active === task) error(e.name === 'AbortError' ? 'Timed out. Please try again.' : e.message);
    } finally {
      clearTimeout(timer);
      if (active === task) {
        el('Run').disabled = el('Bulk').disabled = false;
        out.removeAttribute('aria-busy');
        task = null;
      }
    }
  }
  el('Run').onclick = () => run();
  el('Bulk').onclick = () => run(true);
  el('Sample').onclick = () => {
    input.value = sample;
    el('Meta').textContent = text.example+' · '+(geo ? 'GeoJSON' : 'UBL');
    run();
  };
  el('Save').onclick = () => {
    if (!exportData) return;
    if (geo) dlBlob(JSON.stringify(exportData,null,2),'application/geo+json','plots.geojson');
    else dlBlob(exportData,'text/csv','invoice-review.csv');
  };
  initial();
}
desk('xml',sampleXml);
desk('geo',sampleGeo);
$('sampleDownload').onclick = () => dlBlob(sampleXml,'application/xml','sample-invoice.xml');
`;
