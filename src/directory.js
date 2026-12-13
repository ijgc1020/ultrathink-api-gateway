export function directoryPanels(route, ui, links) {
  const recall = `<section class="lookup">
    <h2>RappelConso · France</h2>
    <div class="row"><label for="recallCode">GTIN / EAN</label>
      <input id="recallCode" type="text" inputmode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" placeholder="8, 12, 13 or 14 digits" maxlength="14" required/>
      <button class="pri" id="recallRun">${ui.run}</button></div>
    <div id="recallOut" class="mut" aria-live="polite">Exact barcode matches in France’s RappelConso feed. Other countries and unlisted lots are outside this search.</div>
  </section>`;
  const tariff = `<section class="lookup">
    <h2>Tariff lookup</h2>
    <div class="row"><select aria-label="Tariff schedule" id="schedule"><option value="US">US · HTS</option><option value="UK">UK · HMRC</option></select>
      <input id="tariff" aria-label="Product or tariff code" type="text" placeholder="Product or tariff code" maxlength="100" required/>
      <button class="pri" id="tariffRun">Search</button></div>
    <div id="tariffOut" class="mut" aria-live="polite">Find candidate headings. Verify the final classification with the source authority.</div>
  </section>`;
  const vat = `<section class="lookup">
    <h2>EU VAT number · VIES</h2>
    <div class="row"><input id="vat" type="text" aria-label="VAT number including country prefix" pattern="[A-Za-z]{2}[0-9A-Za-z ]{2,20}" maxlength="22" placeholder="VAT number with country prefix" required/>
      <button class="pri" id="vatRun">Look up number</button></div>
    <div id="vatOut" class="mut" aria-live="polite">Include the two-letter country prefix. The number is sent to the public VIES service.</div>
  </section>`;
  const api = `<section class="lookup"><h2>38 APIs · 36 MCP tools</h2><p>Remote MCP endpoint</p>
    <div class="row"><code id="mcpEndpoint">https://api.eurocompliancestudio.com/mcp</code><button onclick="copyTxt(document.getElementById('mcpEndpoint').textContent)">Copy URL</button>
    <a class="btn" href="https://github.com/ijgc1020/ultrathink-labs-hub" target="_blank" rel="noopener">Examples &amp; workflows ↗</a></div>
    <div class="row">${links}</div></section>`;
  const panels = new Map([['/gpsr-recall-checker',recall],['/eu-vat-vies-checker',vat],['/us-hts-tariff-checker',tariff],['/mcp-tools-directory',api]]);
  const selected = panels.get(route) || recall;
  return [selected,...[...panels.values()].filter(panel => panel!==selected)].join('');
}

export const LOOKUP_CLIENT = String.raw`
$('schedule').onchange = () => $('tariff').dispatchEvent(new Event('input'));
wireCheck('tariff','tariffRun','tariffOut',async signal => {
  const query=new URLSearchParams({country:$('schedule').value,keyword:$('tariff').value.trim(),limit:12});
  const out=$('tariffOut');
  out.innerHTML=utSkel(3);
  const {data}=await getResult('/v1/tariff-hts-lookup?'+query,{},signal);
  if(signal.aborted)return;
  out.innerHTML = data?.length ? data.map(row => '<div class="plot"><b>'+esc(row.hts_code||row.code||'—')+
    '</b> · '+esc(row.description||row.keyword||row.match_type||'')+
    (row.general_duty ? '<br>General rate · '+esc(row.general_duty) : '')+'</div>').join('') :
    'No tariff data returned. Check the keyword or retry later.';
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
`;
