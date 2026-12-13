import { IC } from './ssr_kit.js';

const copy = {
  en: {
    sub:'Review electronic invoices, check plot boundaries and test your storefront. No account needed for individual checks.',
    tabs:['E-invoices','EUDR maps','Website checks','Commerce','APIs & data'],
    invoice:'Check an invoice', map:'Review a plot', choose:'Choose a file', drop:'or drop it here',
    paste:'Paste', check:'Check invoice', checkMap:'Check geometry', sample:'Try example', example:'Example',
    clear:'Clear', print:'Print', preview:'Invoice preview', geo:'Plot preview', seller:'From', buyer:'To', net:'Net', tax:'Tax', gross:'Gross', prepaid:'Prepaid', rounding:'Rounding', due:'Amount due',
    privacy:'Processed on our server when you run a check. Files are not saved.',
    guide:'These checks cover selected fields and totals. Verify accounts 4400 and 70000 in the CSV before posting.',
    batch:'Process multiple files', tools:'More tools', wait:'Run a check to see the result here.', pass:'Checks passed', fail:'Needs review',
    search:'Find a tool', empty:'No matching tools.', pro:'Verify key', run:'Run check',
  },
  de: {
    sub:'E-Rechnungen prüfen, Flächen abgleichen und den eigenen Shop testen. Einzelprüfungen ohne Anmeldung.',
    tabs:['E-Rechnung','EUDR-Karten','Webseite','Handel','APIs & Daten'],
    invoice:'Rechnung prüfen', map:'Fläche prüfen', choose:'Datei wählen', drop:'oder hier ablegen',
    paste:'Einfügen', check:'Rechnung prüfen', checkMap:'Geometrie prüfen', sample:'Beispiel testen', example:'Beispiel',
    clear:'Leeren', print:'Drucken', preview:'Rechnungsvorschau', geo:'Kartenvorschau', seller:'Von', buyer:'An', net:'Netto', tax:'Steuer', gross:'Brutto', prepaid:'Anzahlung', rounding:'Rundung', due:'Offener Betrag',
    privacy:'Verarbeitung auf dem Server erst bei der Prüfung. Keine Dateispeicherung.',
    guide:'Vorprüfung für die E-Rechnungspflicht (ausgewählte Felder und Summen). Vor dem Buchen Original sowie die DATEV-Konten 4400 und 70000 in der CSV prüfen.',
    batch:'Mehrere Dateien prüfen', tools:'Weitere Werkzeuge', wait:'Nach der Prüfung erscheint hier das Ergebnis.', pass:'Prüfungen bestanden', fail:'Prüfung erforderlich',
    search:'Werkzeug suchen', empty:'Keine Treffer.', pro:'Schlüssel prüfen', run:'Prüfen',
  },
  fr: {
    sub:'Vérifiez vos factures électroniques, les limites de vos parcelles et votre boutique. Les contrôles individuels sont sans inscription.',
    tabs:['Factur-X','Cartes RDUE','Site web','Commerce','API et données'],
    invoice:'Vérifier une facture', map:'Vérifier une parcelle', choose:'Choisir un fichier', drop:'ou le déposer ici',
    paste:'Coller', check:'Vérifier la facture', checkMap:'Vérifier le tracé', sample:'Essayer un exemple', example:'Exemple',
    clear:'Effacer', print:'Imprimer', preview:'Aperçu de la facture', geo:'Aperçu du tracé', seller:'De', buyer:'À', net:'HT', tax:'TVA', gross:'TTC', prepaid:'Acompte', rounding:'Arrondi', due:'Solde à payer',
    privacy:'Traitement sur le serveur au lancement du contrôle. Aucun fichier conservé.',
    guide:'Seuls certains champs et montants sont vérifiés. Vérifiez l’original ainsi que les comptes DATEV 4400 et 70000 dans le CSV avant saisie.',
    batch:'Traiter plusieurs fichiers', tools:'Autres outils', wait:'Lancez le contrôle pour afficher le résultat.', pass:'Contrôles réussis', fail:'À vérifier',
    search:'Rechercher un outil', empty:'Aucun résultat.', pro:'Vérifier la clé', run:'Vérifier',
  },
  es: {
    sub:'Revisa facturas electrónicas, comprueba los límites de parcelas y analiza tu tienda. Las consultas individuales no requieren registro.',
    tabs:['Facturas','Mapas EUDR','Sitio web','Comercio','API y datos'],
    invoice:'Revisa una factura', map:'Revisa una parcela', choose:'Elige un archivo', drop:'o suéltalo aquí',
    paste:'Pegar', check:'Revisar factura', checkMap:'Revisar geometría', sample:'Probar ejemplo', example:'Ejemplo',
    clear:'Borrar', print:'Imprimir', preview:'Vista de la factura', geo:'Vista de la parcela', seller:'De', buyer:'Para', net:'Neto', tax:'IVA', gross:'Bruto', prepaid:'Anticipo', rounding:'Redondeo', due:'Por pagar',
    privacy:'Procesamos el archivo en el servidor al iniciar la revisión. No se guarda.',
    guide:'Revisamos campos y totales específicos. Verifica el original y las cuentas DATEV 4400 y 70000 en el CSV antes de contabilizar.',
    batch:'Procesar varios archivos', tools:'Más herramientas', wait:'Ejecuta una revisión para ver el resultado.', pass:'Revisión superada', fail:'Requiere atención',
    search:'Buscar herramienta', empty:'Sin resultados.', pro:'Verificar clave', run:'Revisar',
  },
};
export const labels = lang => copy[lang] || copy.en;

function exampleInvoice(c) {
  return `<article class="receipt">
    <header><b>RE-2026-1048</b><time>01.12.2026</time></header>
    <dl><dt>${c.seller}</dt><dd>Nordic Precision GmbH</dd><dt>${c.buyer}</dt><dd>AlpenTech Industrie AG</dd></dl>
    <dl><dt>${c.net}</dt><dd>2,000.00 EUR</dd><dt>${c.tax}</dt><dd>380.00 EUR</dd></dl>
    <div class="balance"><span>${c.due}</span><b>2,380.00 EUR</b></div>
  </article>`;
}

export function documentPanel(c, geo, selected) {
  const id = geo ? 'geo' : 'xml', n = geo ? 2 : 1;
  const extensions = geo ? '.geojson,.json,.csv,.kml' : '.xml';
  const name = geo ? 'GeoJSON' : 'XML';
  const title = geo ? c.map : c.invoice;
  const out = geo ? 'eudrOut' : 'einvoiceOut';
  const map = `<svg id="geoSvg" class="map" viewBox="0 0 400 200" role="img" aria-label="${c.geo}"></svg>`;
  return `<section id="p${n}" class="panel${selected ? ' active' : ''}" role="tabpanel" aria-labelledby="tab-${n}"${selected ? '' : ' hidden'}>
    <div class="desk">
      <div class="intake no-print">
        <h2>${title}</h2>
        <p class="formats">${geo ? 'GeoJSON · KML · CSV' : 'XRechnung · ZUGFeRD · Factur-X · Peppol BIS'}</p>
        <label id="${id}Drop" class="dropzone">
          <input id="${id}File" type="file" accept="${extensions}" aria-label="${title}"/>
          ${IC.upload}<span><strong>${c.choose}</strong> ${c.drop}</span>
          <span class="filemeta" id="${id}Meta">${name} · 1 MB</span>
        </label>
        <div class="entry-line">
          <button class="flat" type="button" aria-expanded="false" aria-controls="${id}Editor" id="${id}Toggle"><span aria-hidden="true">&lt;/&gt;</span> ${c.paste} ${name}</button>
          <button class="flat" id="${id}Clear" hidden>${c.clear}</button>
        </div>
        <div id="${id}Editor" hidden><label for="${id}In">${name}</label>
          <textarea id="${id}In" spellcheck="false" autocorrect="off" autocomplete="off" placeholder="${geo ? 'GeoJSON, KML, CSV' : 'UBL 2.1 / CII'}"></textarea></div>
        <div class="row actions"><button class="pri" id="${id}Run">${geo ? c.checkMap : c.check} <span aria-hidden="true">→</span></button>
          <button id="${id}Sample">${c.sample}</button></div>
        <div class="privacy">${IC.shield}<span>${c.privacy}</span></div>
        <details class="batch"><summary>${c.batch} <small>PRO</small></summary>
          <div class="row"><input id="${id}Batch" type="file" multiple accept="${extensions}" aria-label="${c.batch}"/>
          <button id="${id}Bulk">${c.run} (1–25)</button><a href="#access">API Key</a></div></details>
      </div>
      <div class="proof">
        <div class="report-head"><h3>${geo ? c.geo : c.preview}</h3><span class="stamp" id="${id}Status">${c.example}</span></div>
        ${geo ? map : ''}
        <div id="${out}" aria-live="polite" aria-atomic="true">${geo ? '' : exampleInvoice(c)}</div>
        <div class="row no-print" id="${id}Export" hidden>
          <button id="${id}Save">${IC.dl}${geo ? 'GeoJSON' : 'DATEV CSV'}</button>
          ${geo ? '' : `<button onclick="window.print()">${c.print}</button>`}</div>
        <div class="hint">${geo ? 'WGS84 · RFC 7946' : c.guide}</div>
        ${geo ? '' : `<button class="flat no-print" id="sampleDownload">${IC.dl}${c.example} UBL XML</button>`}
      </div>
    </div>
  </section>`;
}
