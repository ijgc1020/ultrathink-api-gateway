import { escHtml } from './utils.js';

const CURSOR_MCP_CFG = '{"mcpServers":{"ultrathink-decision-desk":{"url":"https://api.eurocompliancestudio.com/mcp"}}}';
const CLAUDE_MCP_CFG = '{"mcpServers":{"ultrathink-decision-desk":{"command":"npx","args":["-y","ultrathink-decision-desk","mcp","--free"]}}}';

export function directoryPanels(route, ui, links, mcpTools = []) {
  const recall = `<section class="lookup"><h2>RappelConso · France</h2><div class="row"><label for="recallCode">GTIN / EAN</label><input id="recallCode" type="text" inputmode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" placeholder="8, 12, 13 or 14 digits" maxlength="14" required/><button class="pri" id="recallRun">${ui.run}</button></div><div id="recallOut" class="mut" aria-live="polite">Exact barcode matches in France’s RappelConso feed. Other countries and unlisted lots are outside this search.</div></section>`;
  const tariff = `<section class="lookup"><h2>Tariff lookup</h2><div class="row"><select aria-label="Tariff schedule" id="schedule"><option value="US">US · HTS</option><option value="UK">UK · HMRC</option></select><input id="tariff" aria-label="Product or tariff code" type="text" placeholder="Product or tariff code" maxlength="100" required/><button class="pri" id="tariffRun">Search</button></div><div id="tariffOut" class="tariff-results" aria-live="polite">Search by product or code. Verify the final classification with the source authority.</div><p><a href="/us-import-duty-calculator">Estimate base duty with a 10-digit code</a></p></section>`;
  const vat = `<section class="lookup"><h2>EU VAT number · VIES</h2><div class="row"><input id="vat" type="text" aria-label="VAT number including country prefix" pattern="[A-Za-z]{2}[0-9A-Za-z ]{2,20}" maxlength="22" placeholder="VAT number with country prefix" required/><button class="pri" id="vatRun">Look up number</button></div><div id="vatOut" class="mut" aria-live="polite">Include the two-letter country prefix. The number is sent to the public VIES service.</div></section>`;
  const toolsList = mcpTools.length
    ? `<details class="mcp-cat" open><summary>Browse all ${mcpTools.length} read-only MCP tools</summary><div class="row" style="margin:10px 0"><input id="mcpFilter" type="search" placeholder="Filter MCP tools by name or task…" oninput="filterMcpTools(this.value)" aria-label="Filter MCP tools" aria-controls="mcpList" style="flex:1;min-width:200px"/><span id="mcpCount" class="mut" role="status">Showing ${mcpTools.length} of ${mcpTools.length} tools</span></div><ul id="mcpList" class="mcp-list">${mcpTools.map((t) => `<li><div class="mcp-hd"><code>${escHtml(t.name)}</code><span class="cmd-tag">read-only</span></div><span class="mut">${escHtml(t.description)}</span></li>`).join('')}</ul></details>`
    : `<p style="margin:10px 0 0"><a href="/mcp-tools-directory">Browse all 41 MCP tools &amp; client configs →</a></p>`;
  const clientCfgs = `<details class="mcp-cfg"><summary>Claude Desktop &amp; Cursor JSON config</summary><div class="mcp-cfg-grid"><div><strong>Cursor / Streamable HTTP</strong><pre>${escHtml(CURSOR_MCP_CFG)}</pre><button type="button" class="sm" onclick="copyTxt(this.previousElementSibling.textContent,'Copied Cursor MCP config')">Copy Cursor JSON</button></div><div><strong>Claude Desktop / Stdio Bridge</strong><pre>${escHtml(CLAUDE_MCP_CFG)}</pre><button type="button" class="sm" onclick="copyTxt(this.previousElementSibling.textContent,'Copied Claude Desktop config')">Copy Claude JSON</button></div></div></details>`;
  const api = `<section class="lookup"><h2>50 REST endpoints · 41 MCP tools</h2><p>Remote MCP endpoint</p><div class="row"><code id="mcpEndpoint">https://api.eurocompliancestudio.com/mcp</code><button onclick="copyTxt(document.getElementById('mcpEndpoint').textContent)">Copy URL</button><a class="btn" href="https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge" target="_blank" rel="noopener">What Agents Buy (Grade A) ↗</a><a class="btn" href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway" target="_blank" rel="noopener">Glama MCP connector ↗</a><a class="btn" href="https://github.com/ijgc1020/ultrathink-labs-hub" target="_blank" rel="noopener">Examples &amp; workflows ↗</a></div>${clientCfgs}${toolsList}<div class="row">${links}</div></section>`;
  const panels = new Map([['/gpsr-recall-checker',recall],['/eu-vat-vies-checker',vat],['/us-hts-tariff-checker',tariff],['/mcp-tools-directory',api]]);
  const selected = panels.get(route) || recall;
  return [selected,...[...panels.values()].filter(panel => panel!==selected)].join('');
}

// Both public tariff pages render the same source attribution and candidate fields.
export const TARIFF_CLIENT = String.raw`
function isDatedEdition(schedule) {
  return Boolean(schedule && schedule.status !== 'confirmed');
}
function tariffSource(country, schedule) {
  const uk = country === 'UK';
  const official = uk ? 'https://www.trade-tariff.service.gov.uk/' : 'https://hts.usitc.gov/';
  const anchor = (url, label) => '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>';
  let label = anchor(official, uk ? 'UK Trade Tariff' : 'US tariff schedule');
  if (schedule?.edition) {
    let edition = esc(schedule.edition);
    try {
      const url = new URL(schedule.archive || schedule.url);
      const allowed = uk ? ['www.trade-tariff.service.gov.uk'] : ['www.usitc.gov','hts.usitc.gov','usitc.gov'];
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port && allowed.includes(url.hostname)) {
        edition = anchor(url.href, schedule.edition);
      }
    } catch { /* Keep the edition as text when there is no official source link. */ }
    label += ' · ' + edition;
  }
  if (schedule?.published) label += ' · Published ' + esc(schedule.published);
  if (schedule?.catalog_updated) label += ' · Catalog checked ' + esc(schedule.catalog_updated);
  const warning = schedule?.status === 'superseded'
    ? 'A newer edition is listed'+(schedule.latest_edition ? ' ('+esc(schedule.latest_edition)+')' : '')+'.'
    : 'The latest edition could not be confirmed.';
  return (isDatedEdition(schedule) ? '<p class="warn"><strong>Dated reference only.</strong> '+warning+
    ' Automatic estimates are unavailable. Check the official schedule before using a rate.</p>' : '') +
    '<p class="mut">'+label+'</p>';
}
function tariffCandidate(row) {
  const code = row?.hts_code || row?.code;
  if (!code && !row?.description) return '';
  const notes = Array.isArray(row.footnotes) ? row.footnotes.filter(note => typeof note === 'string' && note.trim()) : [];
  const parents = Array.isArray(row.classification_path) ? row.classification_path : [];
  const provision = row.rate_provision && row.rate_provision !== code ? ' under '+esc(row.rate_provision) : '';
  return '<article class="tariff-line">'+(row.match_type==='suggestion' ? 'Suggested code · ' : '')+
    '<strong>'+esc(code || 'Heading')+'</strong>' +
    (row.description ? ' · '+esc(row.description) : '') +
    (row.general_duty ? '<div>General rate'+provision+' · '+esc(row.general_duty)+'</div>' : '') +
    (row.declarable === false ? '<div class="mut">Check the more specific commodity codes under this heading.</div>' : '') +
    (row.has_section_301_ch99_note ? '<div class="warn">Chapter 99 reference. Check which additional measures apply.</div>' : '') +
    (parents.length ? '<details><summary>Classification path</summary><ol>'+parents.map(text => '<li>'+esc(text)+'</li>').join('')+'</ol></details>' : '') +
    (notes.length ? '<details><summary>Schedule notes</summary><ul>'+notes.map(note => '<li>'+esc(note)+'</li>').join('')+'</ul></details>' : '') +
    '</article>';
}
`;

export const LOOKUP_CLIENT = TARIFF_CLIENT + String.raw`
$('schedule').onchange = () => $('tariff').dispatchEvent(new Event('input'));
wireCheck('tariff','tariffRun','tariffOut',async signal => {
  const country=$('schedule').value;
  const query=new URLSearchParams({country,keyword:$('tariff').value.trim(),limit:12});
  const out=$('tariffOut');
  out.innerHTML=utSkel(3);
  try {
    const {data,schedule}=await getResult('/v1/tariff-hts-lookup?'+query,{},signal);
    if(signal.aborted)return;
    const rows=Array.isArray(data) && data.map(tariffCandidate);
    if (!rows || rows.includes('')) throw new Error('The schedule returned incomplete results. Try again.');
    out.innerHTML = tariffSource(country,schedule || data[0]?.schedule) + (rows.length ?
      '<strong>Candidate classifications</strong>' + rows.join('') :
      'No matching codes in this schedule. Try a shorter product name or a different heading.');
  } catch(error) {
    if (signal.aborted) throw error;
    out.innerHTML='<p class="err">'+esc(error.message)+'</p>'+tariffSource(country);
  }
});
wireCheck('vat','vatRun','vatOut',async signal => {
  const id=$('vat').value.replace(/\s/g,'').toUpperCase(),out=$('vatOut');
  out.innerHTML=utSkel(2);
  const query=new URLSearchParams({vat_country:id.slice(0,2),vat_number:id});
  const result=await getResult('/v1/eu-kyb-registry?'+query,{},signal);
  if(signal.aborted)return;
  const record=result.data?.[0];
  const valid=record?.valid??record?.isValid;
  out.textContent=typeof valid !== 'boolean' || record?.userError && record.userError!=='VALID' && record.userError!=='INVALID' ?
    'VIES could not verify the number. Check the country and try again later.' :
    [id, valid?'Valid in VIES':'VIES returned invalid',record.name,record.requestDate].filter(Boolean).join(' · ');
});
$('llmsDownload').onclick = () => {
  const field=$('ucpUrl');
  if (!field.reportValidity()) return;
  let url;
  try { url=new URL(field.value); } catch {}
  if (!url || !/^https?:$/.test(url.protocol)) { field.focus(); utToast('Enter a public website URL.','bad'); return; }
  const links=$('llmsPages').value.split(/\r?\n/).filter(line=>line.trim());
  const lines=['# '+url.hostname,'','## Pages','','- [Home]('+url.origin+'/)'];
  for(const line of links) {
    try {
      const page=new URL(line.trim(),url.origin);
      if (page.origin!==url.origin || page.username || page.password) throw new Error();
      lines.push('- ['+page.pathname.replace(/[\[\]]/g,'')+']('+page.href.replaceAll('(','%28').replaceAll(')','%29')+')');
    } catch {utToast('Use links from the same website.','bad');return;}
  }
  dlBlob(lines.join('\n')+'\n','text/plain','llms.txt');
};
function filterMcpTools(q){
  const t=String(q||'').trim().toLowerCase(), items=document.querySelectorAll('#mcpList li');
  let vis=0;
  for(const li of items){const ok=!t||li.textContent.toLowerCase().includes(t);li.hidden=!ok;if(ok)vis++;}
  const c=document.querySelector('#mcpCount');
  if(c)c.textContent='Showing '+vis+' of '+items.length+' tools';
}
`;
