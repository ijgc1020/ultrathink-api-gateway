/** Wave-2 Gap-Breaker Pure Engines: EU GPSR Safety Block (Liquid-SSTI safe), WooCommerce UCP Pack, Shopify HTS CSV Sanitizer (v3.1). */

import { validateGs1Gtin } from './wave3_gap_tools.js';
import { generateUcpManifest } from './engines_ucp.js';
import { wooProfile } from './commerce_profiles.js';
import { assertSafePublicHttpUrl, escHtml, hasNonPrintableOrSurrogate } from './utils.js';

const escLiquid = (v) => escHtml(v).replace(/\{\{/g, '&#123;&#123;').replace(/\{%/g, '&#123;%').replace(/\}\}/g, '&#125;&#125;').replace(/%\}/g, '%&#125;');
const singleLine = (s, max = 140) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
const csvEscape = (val) => {
  const raw = String(val ?? '');
  const len = raw.length;
  if (!len) return '';
  let s = raw;
  const c0 = raw.charCodeAt(0);
  if (c0 === 61 || c0 === 43 || c0 === 64 || c0 === 45) {
    s = "'" + raw;
  } else if (c0 <= 32 || c0 >= 127) {
    if (/^[\s\p{Cf}\p{Cc}]*[=+\-@]/u.test(raw.normalize('NFKC'))) s = "'" + raw;
  }
  let needsQuote = false;
  let hasQuote = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 34) { needsQuote = true; hasQuote = true; break; }
    if (c === 44 || c === 10 || c === 13) needsQuote = true;
  }
  return needsQuote ? `"${hasQuote ? s.replaceAll('"', '""') : s}"` : s;
};

/** Deterministic EU GPSR Manufacturer / Responsible Person Safety Block Generator (HTML, Shopify Liquid & Markdown). */
export function buildEuGpsrBlock(input) {
  const data = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const limits = {
    productName: 140, sku: 64, gtin: 32, manufacturerName: 140, manufacturerAddress: 240, manufacturerEmail: 140,
    euRpName: 140, euRpAddress: 240, euRpEmail: 140, warnings: 600, ageGrade: 120,
  };
  const invalid = [];
  const p = {};
  for (const [key, limit] of Object.entries(limits)) {
    const value = data[key] === undefined ? '' : data[key];
    if (typeof value !== 'string' || value.length > limit || hasNonPrintableOrSurrogate(value)) {
      invalid.push(`${key} must contain up to ${limit} printable characters.`);
      p[key] = '';
    } else {
      p[key] = singleLine(value, limit);
    }
  }
  const email = value => /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(value);
  const validGtin = !p.gtin || validateGs1Gtin(p.gtin).valid;
  const missing = [
    ...invalid,
    !p.productName && 'Supply the product name.',
    !validGtin && 'Check the GTIN digits and checksum.',
    (!p.manufacturerName || !p.manufacturerAddress || !email(p.manufacturerEmail)) &&
      'Supply the manufacturer name, postal address and a valid email address.',
    (!p.euRpName || !p.euRpAddress || !email(p.euRpEmail)) &&
      'Supply the EU responsible person name, postal address and a valid email address.',
    !p.warnings && 'Supply the applicable safety warnings or instructions.',
  ].filter(Boolean);
  const result = {
    compliant_checklist: missing.length === 0, missing_fields: missing, fields: p,
    validation_scope: 'Supplied field checklist only. Review safety instructions and contact details before publication.',
    recall_check_url: validGtin && p.gtin ? `https://api.eurocompliancestudio.com/v1/global-recalls?gtin=${p.gtin}` : null,
  };
  if (missing.length) return { ...result, snippet_html: '', snippet_shopify_liquid: '', snippet_markdown: '' };
  const safeMail = (m) => encodeURIComponent(m.replace(/[\r\n]/g, '')).replace(/%40/g, '@');
  const html = `<section class="eu-gpsr-compliance" aria-label="EU GPSR Product Safety Information" style="border:1px solid #cbd5e1;border-radius:10px;padding:16px;font-family:system-ui,sans-serif;font-size:13px;line-height:1.5">
  <h3 style="margin:0 0 8px;font-size:15px">EU Product Safety Information (Regulation (EU) 2023/988 — GPSR)</h3>
  <p style="margin:4px 0"><strong>Product / Identifier:</strong> ${escHtml(p.productName)}${p.sku ? ` (SKU: ${escHtml(p.sku)})` : ''}${p.gtin ? ` · GTIN/EAN: ${escHtml(p.gtin)}` : ''}</p>
  <p style="margin:4px 0"><strong>Manufacturer:</strong> ${escHtml(p.manufacturerName)}, ${escHtml(p.manufacturerAddress)} · Contact: <a href="mailto:${safeMail(p.manufacturerEmail)}">${escHtml(p.manufacturerEmail)}</a></p>
  <p style="margin:4px 0"><strong>EU Responsible Person (Art. 16 GPSR):</strong> ${escHtml(p.euRpName)}, ${escHtml(p.euRpAddress)} · Contact: <a href="mailto:${safeMail(p.euRpEmail)}">${escHtml(p.euRpEmail)}</a></p>
  ${p.ageGrade ? `<p style="margin:4px 0"><strong>Target Age / Usage:</strong> ${escHtml(p.ageGrade)}</p>` : ''}
  <p style="margin:6px 0 0"><strong>Safety Warnings &amp; Instructions:</strong> ${escHtml(p.warnings)}</p>
</section>`;

  const shopifyLiquid = `{% comment %} EU GPSR Art. 19 Storefront Safety Block — EuroCompliance Studio {% endcomment %}
<details class="eu-gpsr-block" style="margin:14px 0;padding:12px;border:1px solid #e2e8f0;border-radius:8px">
  <summary style="font-weight:700;cursor:pointer">EU Product Safety &amp; GPSR Compliance Information</summary>
  <div style="margin-top:8px;font-size:13px;line-height:1.5">
    <p><strong>Product:</strong> {{ product.title | escape }} {% if product.selected_or_first_available_variant.sku != blank %}(SKU: {{ product.selected_or_first_available_variant.sku | escape }}){% endif %} {% if product.selected_or_first_available_variant.barcode != blank %}· GTIN: {{ product.selected_or_first_available_variant.barcode | escape }}{% endif %}</p>
    <p><strong>Manufacturer:</strong> ${escLiquid(p.manufacturerName)}, ${escLiquid(p.manufacturerAddress)} (${escLiquid(p.manufacturerEmail)})</p>
    <p><strong>EU Responsible Person:</strong> ${escLiquid(p.euRpName)}, ${escLiquid(p.euRpAddress)} (${escLiquid(p.euRpEmail)})</p>
    <p><strong>Safety Warnings:</strong> ${escLiquid(p.warnings)}</p>
  </div>
</details>`;

  const md = Object.fromEntries(Object.entries(p).map(([field, value]) => [
    field, escHtml(value).replace(/([\\`*_{}[\]()!|])/g, '\\$1'),
  ]));
  const markdown = `### EU Product Safety Information (GPSR Regulation (EU) 2023/988)\n- **Product:** ${md.productName}${md.sku ? ` (SKU: ${md.sku})` : ''}${md.gtin ? ` · GTIN/EAN: ${md.gtin}` : ''}\n- **Manufacturer:** ${md.manufacturerName}, ${md.manufacturerAddress} (${md.manufacturerEmail})\n- **EU Responsible Person (Art. 16):** ${md.euRpName}, ${md.euRpAddress} (${md.euRpEmail})${md.ageGrade ? `\n- **Age / Use:** ${md.ageGrade}` : ''}\n- **Safety Warnings:** ${md.warnings}`;
  return { ...result, snippet_html: html, snippet_shopify_liquid: shopifyLiquid, snippet_markdown: markdown };
}

/** Generate Non-Shopify / WooCommerce / Custom Store /.well-known/ucp + agents.md + Server Config Bundle. */
export function buildWooCommerceUcpBundle({ storeUrl = 'https://your-woo-store.com', storeName = 'My WooCommerce Store', platform = 'woocommerce' }) {
  const invalid = () => { throw Object.assign(new Error('Enter a public HTTPS store origin without a path, credentials, query or fragment.'),{statusCode:400}); };
  if (typeof storeUrl!=='string' || !storeUrl.trim() || storeUrl.length>253 || /[?#@\\\s]/.test(storeUrl)) invalid();
  let url;
  try { url = assertSafePublicHttpUrl(/^https?:\/\//i.test(storeUrl) ? storeUrl : 'https://'+storeUrl); }
  catch { invalid(); }
  if (url.protocol!=='https:' || url.port || url.pathname!=='/' || !url.hostname.includes('.') ||
      !/^[a-z0-9.-]+$/.test(url.hostname) || !/^(?:https:\/\/)?[a-z0-9.-]+(?::443)?\/?$/i.test(storeUrl)) invalid();
  const safeOrigin = url.origin;
  const safeName = singleLine(storeName || 'Store', 120).replace(/[[\]<>#]/g,'');
  const safePlat = singleLine(platform || 'woocommerce', 40).toLowerCase();
  const woo = safePlat==='woocommerce';
  if (!['woocommerce','nextjs','magento','custom'].includes(safePlat)) {
    throw Object.assign(new Error('Use woocommerce, nextjs, magento or custom.'),{statusCode:400});
  }
  const catalog = woo ? '- [Store products]('+safeOrigin+'/wp-json/wc/store/v1/products)\n' : '';
  return {
    store_url: safeOrigin, store_name: safeName, platform: safePlat,
    profile_scope: woo ? 'woocommerce_catalog' : 'merchant_example',
    installation_note: woo ? 'Manual catalog discovery only. Check the Store API as a signed-out visitor. It may include hidden or password-protected product names. The plugin serves a separate filtered profile. Choose only one installation method.'
      : 'Example only. Configure a working UCP service and remove unsupported capabilities before publishing.',
    ...(woo ? {plugin_manifest:wooProfile(safeOrigin,true)} : {}),
    ucp_manifest: woo ? wooProfile(safeOrigin) : generateUcpManifest(safeOrigin),
    agents_md: `# ${safeName}\n\n- [Storefront](${safeOrigin})\n- [Commerce profile](${safeOrigin}/.well-known/ucp)\n${catalog}\nConsult the store's terms and robots.txt for access policies.\n`,
    robots_txt_snippet: `# Keep your existing crawler rules. Review your access policy before changing them.\n# Commerce profile ${safeOrigin}/.well-known/ucp\n`,
    wordpress_functions_php: `<?php\n// Add to wp-content/themes/your-theme/functions.php (or Code Snippets plugin)\nadd_action('init', function () {\n  if (isset($_SERVER['REQUEST_URI']) && parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/.well-known/ucp') {\n    if (!is_readable(ABSPATH . '.well-known/ucp.json') || !in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET','HEAD'], true)) return;\n    header('Content-Type: application/json; charset=utf-8');\n    header('Access-Control-Allow-Origin: *');\n    header('Cache-Control: public, max-age=300');\n    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') readfile(ABSPATH . '.well-known/ucp.json');\n    exit;\n  }\n});\n`,
    nginx_location_block: `location = /.well-known/ucp {\n  default_type application/json;\n  add_header Access-Control-Allow-Origin "*";\n  add_header Cache-Control "public, max-age=3600";\n  alias /var/www/html/.well-known/ucp.json;\n}\n`,
    verify_url: `https://eurocompliancestudio.com/ucp-validator?url=${encodeURIComponent(safeOrigin)}`,
  };
}

/** Audit & Sanitize a Shopify products_export.csv for 10-digit HTS truncation & stripped leading zeros. */
export function auditAndSanitizeShopifyHtsCsv(rawCsv) {
  if (typeof rawCsv !== 'string') {
    return { valid: false, rows_checked: 0, issues: [], error: 'Supply CSV text as a string.' };
  }
  // Single-pass slice-based CSV parser keeping newlines inside quoted product descriptions in the same record.
  const text = rawCsv.charCodeAt(0) === 0xFEFF ? rawCsv.slice(1) : rawCsv;
  let hasUnquotedLf = false;
  if (text.includes('\n')) {
    let inQ = false;
    let atFieldStart = true;
    for (let k = 0; k < text.length; k++) {
      const c = text.charCodeAt(k);
      if (inQ) {
        if (c === 34) {
          if (k + 1 < text.length && text.charCodeAt(k + 1) === 34) { k++; continue; }
          inQ = false;
        }
      } else if (c === 34 && atFieldStart) {
        inQ = true;
        atFieldStart = false;
      } else if (c === 10) {
        hasUnquotedLf = true;
        break;
      } else if (c === 44 || c === 13) {
        atFieldStart = true;
      } else {
        atFieldStart = false;
      }
    }
  }
  const crOnly = !hasUnquotedLf && text.includes('\r');
  const len = text.length;
  const rows = [];
  let i = 0;
  let unclosed = false;
  while (i < len) {
    const row = [];
    const recStart = i;
    for (;;) {
      if (i < len && text.charCodeAt(i) === 34) {
        i++;
        let start = i;
        let cur = '';
        let escaped = false;
        let closed = false;
        while (i < len) {
          if (text.charCodeAt(i) === 34) {
            if (i + 1 < len && text.charCodeAt(i + 1) === 34) {
              cur += text.slice(start, i) + '"';
              escaped = true;
              i += 2;
              start = i;
              continue;
            }
            cur = escaped ? cur + text.slice(start, i) : text.slice(start, i);
            closed = true;
            i++;
            break;
          }
          i++;
        }
        if (!closed) { unclosed = true; break; }
        // Consume any stray characters before delimiter/newline (rare malformed CSV, including lone \r)
        if (i < len) {
          const ch = text.charCodeAt(i);
          const isLineBreak = ch === 10 || (ch === 13 && (crOnly || i + 1 >= len || text.charCodeAt(i + 1) === 10));
          if (ch !== 44 && !isLineBreak) {
            let inQ = false;
            while (i < len) {
              const c = text.charCodeAt(i);
              if (c === 34) {
                if (inQ && i + 1 < len && text.charCodeAt(i + 1) === 34) { cur += '"'; i += 2; continue; }
                inQ = !inQ;
                i++;
              } else if (!inQ && (c === 44 || c === 10 || (crOnly && c === 13))) break;
              else { cur += text[i]; i++; }
            }
            if (inQ) { unclosed = true; break; }
            if ((i >= len || text.charCodeAt(i) !== 44) && cur.endsWith('\r')) cur = cur.slice(0, -1);
          }
        }
        row.push(cur);
      } else {
        // RFC 4180 unquoted field: mid-field quotes (e.g. `10" Widget`) are literal characters, never quote toggles.
        const start = i;
        while (i < len) {
          const c = text.charCodeAt(i);
          if (c === 44 || c === 10 || (crOnly && c === 13)) break;
          i++;
        }
        const isRowEnd = i >= len || text.charCodeAt(i) !== 44;
        const end = isRowEnd && !crOnly && i > start && text.charCodeAt(i - 1) === 13 ? i - 1 : i;
        row.push(text.slice(start, end));
      }
      if (i < len && text.charCodeAt(i) === 44) { i++; continue; }
      if (i < len && text.charCodeAt(i) === 13) {
        i++;
        if (i < len && text.charCodeAt(i) === 10) i++;
      } else if (i < len && text.charCodeAt(i) === 10) i++;
      break;
    }
    if (unclosed) break;
    if (row.some((c) => c.trim())) {
      rows.push(row);
      if (rows.length > 2001) break;
    }
    if (i === recStart) break;
  }
  if (unclosed || rows.length > 2001) return {
    valid:false, rows_checked:0, issues:[],
    error:unclosed ? 'Unclosed CSV quotation. No rows exported.' : 'Split the file into batches of at most 2,000 products.',
  };
  if (rows.length < 2) return { valid: false, error: 'Supply a CSV with header row and at least 1 product row.', rows_checked: 0, issues: [] };
  const headers = rows[0];
  const lower = headers.map((h) => h.trim().toLowerCase());
  const hsIdx = lower.findIndex((h) => /harmonized|hts|hs[\s_-]*code|tariff/.test(h));
  const titleIdx = lower.findIndex((h) => /^title$|product/.test(h));
  const skuIdx = lower.findIndex((h) => /sku|handle/.test(h));
  if (hsIdx < 0) return { valid: false, error: 'No HTS / Harmonized System Code column found (expected e.g. "Variant HS Code").', headers, rows_checked: 0, issues: [] };

  const issues = [], fixedLines = [headers.map(csvEscape).join(',')];
  let autoFixedZeroStrips = 0, truncated6Digit = 0, valid10Digit = 0, emptyCodes = 0;
  for (let r = 1; r < rows.length && r <= 2000; r++) {
    const cols = rows[r];
    while (cols.length < headers.length) cols.push('');
    const rawHs = String(cols[hsIdx] || '').trim(), digits = rawHs.replace(/\D/g, '');
    const label = (titleIdx >= 0 && cols[titleIdx]) || (skuIdx >= 0 && cols[skuIdx]) || `Row ${r + 1}`;
    if (/[^0-9.\s]/.test(rawHs)) {
      issues.push({row:r+1,item:label,original:rawHs,severity:'error',code:'HTS-FORMAT',message:'Check nonnumeric characters in this code.'});
    } else if (!digits) { emptyCodes++; issues.push({ row: r + 1, item: label, original: rawHs, severity: 'warn', code: 'HTS-MISSING', message: 'Missing HS/HTS code.' }); }
    else if (digits.length === 9) {
      const f = `0${digits}`;
      cols[hsIdx] = `${f.slice(0, 4)}.${f.slice(4, 6)}.${f.slice(6)}`;
      autoFixedZeroStrips++;
      issues.push({ row: r + 1, item: label, original: rawHs, fixed: cols[hsIdx], severity: 'error', code: 'SHOPIFY-CSV-ZERO-STRIP', message: `Possible missing leading zero (${rawHs} -> ${cols[hsIdx]}). Review this suggestion.` });
    } else if (digits.length === 6) {
      truncated6Digit++;
      issues.push({ row: r + 1, item: label, original: rawHs, severity: 'error', code: 'HTS-6-DIGIT-TRUNCATED', message: `Only 6 digits (${rawHs}). Verify the destination schedule.` });
    } else if (digits.length === 10) {
      valid10Digit++;
      cols[hsIdx] = `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6)}`;
    } else {
      issues.push({ row: r + 1, item: label, original: rawHs, severity: 'warn', code: 'HTS-BAD-LENGTH', message: `Unexpected ${digits.length}-digit code (${rawHs}).` });
    }
    fixedLines.push(cols.map(csvEscape).join(','));
  }
  return {
    valid: issues.length === 0, hs_column: headers[hsIdx],
    rows_checked: Math.min(rows.length - 1, 2000), valid_10_digit_count: valid10Digit,
    auto_fixed_zero_strips: autoFixedZeroStrips, truncated_6_digit_count: truncated6Digit,
    missing_hts_count: emptyCodes, issues: issues.slice(0, 200), sanitized_csv: fixedLines.join('\n'),
  };
}
