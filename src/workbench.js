import { IC } from './ssr_kit.js';
import { getUiBundle } from './ui_bundle.js';

export const labels = (lang) => {
  const copy = getUiBundle().i18n.workbench;
  return copy[lang] || copy.en;
};

function exampleInvoice(c) {
  return `<article class="receipt"><header><b>RE-2026-1048</b><time>01.12.2026</time></header><dl><dt>${c.seller}</dt><dd>Nordic Precision GmbH</dd><dt>${c.buyer}</dt><dd>AlpenTech Industrie AG</dd></dl><dl><dt>${c.net}</dt><dd>2,000.00 EUR</dd><dt>${c.tax}</dt><dd>380.00 EUR</dd></dl><div class="balance"><span>${c.due}</span><b>2,380.00 EUR</b></div></article>`;
}

export function documentPanel(c, geo, selected) {
  const id = geo ? 'geo' : 'xml', n = geo ? 2 : 1;
  const extensions = geo ? '.geojson,.json,.csv,.kml' : '.xml';
  const name = geo ? 'GeoJSON' : 'XML';
  const title = geo ? c.map : c.invoice;
  const out = geo ? 'eudrOut' : 'einvoiceOut';
  const map = `<svg id="geoSvg" class="map" viewBox="0 0 400 200" role="img" aria-label="${c.geo}"></svg>`;
  return `<section id="p${n}" class="panel${selected ? ' active' : ''}" role="tabpanel" aria-labelledby="tab-${n}"${selected ? '' : ' hidden'}><div class="desk"><div class="intake no-print"><h2>${title}</h2><p class="formats">${geo ? 'GeoJSON · KML · CSV' : 'XRechnung · ZUGFeRD · Factur-X · Peppol BIS'}</p><label id="${id}Drop" class="dropzone"><input id="${id}File" type="file" accept="${extensions}" aria-label="${title}"/>${IC.upload}<span><strong>${c.choose}</strong> ${c.drop}</span><span class="filemeta" id="${id}Meta">${name} · 1 MB</span></label><div class="entry-line"><button class="flat" type="button" aria-expanded="false" aria-controls="${id}Editor" id="${id}Toggle"><span aria-hidden="true">&lt;/&gt;</span> ${c.paste} ${name}</button><button class="flat" type="button" id="${id}Clear" hidden>${c.clear}</button></div><div id="${id}Editor" hidden><label for="${id}In">${name}</label><textarea id="${id}In" spellcheck="false" autocorrect="off" autocomplete="off" placeholder="${geo ? 'GeoJSON, KML, CSV' : 'UBL 2.1 / CII'}"></textarea></div><div class="row actions"><button type="button" class="pri" id="${id}Run">${geo ? c.checkMap : c.check} <span aria-hidden="true">→</span></button><button type="button" id="${id}Sample">${c.sample}</button></div><div class="privacy">${IC.shield}<span>${c.privacy}</span></div><details class="batch"><summary>${c.batch} <small>PRO</small></summary><div class="row"><input id="${id}Batch" type="file" multiple accept="${extensions}" aria-label="${c.batch}"/><button type="button" id="${id}Bulk">${c.run} (1–25)</button><a href="#access">API Key</a></div></details></div><div class="proof"><div class="report-head"><h3>${geo ? c.geo : c.preview}</h3><span class="stamp" id="${id}Status">${c.example}</span></div>${geo ? map : ''}<div id="${out}" aria-live="polite" aria-atomic="true">${geo ? '' : exampleInvoice(c)}</div><div class="row no-print" id="${id}Export" hidden><button type="button" id="${id}Save">${IC.dl}${geo ? 'GeoJSON' : 'CSV'}</button>${geo ? '' : `<button type="button" onclick="window.print()">${c.print}</button>`}</div><div class="hint">${geo ? 'WGS84 · RFC 7946' : c.guide}</div>${geo ? '' : `<button type="button" class="flat no-print" id="sampleDownload">${IC.dl}${c.example} UBL XML</button>`}</div></div></section>`;
}
