/** Tier-2 & Tier-3 Pure Engines: WordPress UCP Plugin, AI Attribution Kit (injection-safe), US CPSC CPC, EU EPR LUCID (v3.1). */

import { escHtml, round } from './utils.js';

import { wooProfile, indexPath } from './commerce_profiles.js';

export function renderWooCommercePluginPhp() {
  // Keep the plugin declaration identical to the downloadable JSON profile.
  const profile = JSON.stringify(wooProfile('https://store.example',true));
  return String.raw`<?php
/**
 * Plugin Name: Ultrathink Google UCP Catalog Discovery
 * Plugin URI: https://eurocompliancestudio.com/woocommerce-ucp-generator
 * Description: Publishes up to 50 visible product links, a UCP catalog profile, llms.txt and agents.md. No checkout or payment handler. Requires pretty permalinks and a public HTTPS store.
 * Version: 1.2.0
 * Author: Ultrathink Labs
 * License: MIT
 */
if (!defined('ABSPATH')) { exit; }

add_action('init', function () {
  $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
  $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
  $catalog = $path === '${indexPath}/products';
  if ((!$catalog && !in_array($path, ['/.well-known/ucp', '/llms.txt', '/agents.md'], true))
      || !in_array($method, ['GET','HEAD'], true) || !function_exists('wc_get_products')
      || !is_ssl() || is_user_logged_in() || '1' !== (string) get_option('blog_public', '1')
      || 'yes' === get_option('woocommerce_coming_soon', 'no')) { return; }

  $home = untrailingslashit(home_url());
  $base = $home . '${indexPath}';
  if (!preg_match('~^https://[a-z0-9.-]+$~iD', $home) || !get_option('permalink_structure')) { return; }
  $plain = static function ($text) {
    $single = preg_replace('/[\x00-\x1f\x7f\s]+/u', ' ', wp_strip_all_tags((string) $text));
    return trim(str_replace(['[',']','#','<','>'], '', $single ?? ''));
  };
  $site = $plain(get_bloginfo('name'));
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  if ($path === '/.well-known/ucp') {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    $doc = json_decode('${profile}');
    $doc->ucp->services->{'com.eurocompliancestudio.woocommerce'}[0]->endpoint = $base;
    if ($method === 'GET') echo wp_json_encode($doc, JSON_UNESCAPED_SLASHES);
    exit;
  }

  if ($path === '/llms.txt' || $catalog) {
    header($catalog ? 'Content-Type: application/json; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8');
    if ($catalog) header('Access-Control-Allow-Origin: *');
    $index = '# ' . $site . "\n\n> Public WooCommerce catalog. Check the storefront for availability.\n\n";
    $index .= "## Discovery\n- [Catalog profile](" . $home . "/.well-known/ucp)\n- [Products](" . $base . "/products)\n- [Agent notes](" . $home . "/agents.md)\n";
    $rows = [];
    try {
      $products = wc_get_products(['status'=>'publish','visibility'=>'visible','limit'=>50]);
      if (!is_array($products)) throw new RuntimeException();
      foreach ($products as $product) {
        if (!is_object($product)) throw new RuntimeException();
        $id = $product->get_id();
        if ('publish' !== get_post_status($id) || '' !== get_post_field('post_password', $id)
            || 'visible' !== $product->get_catalog_visibility() || !$product->is_visible()) continue;
        $url = get_permalink($id);
        if (!is_string($url) || strpos($url, $home . '/') !== 0 || preg_match('/[\s<>()]/', $url)) continue;
        $name = $plain($product->get_name());
        if ($name !== '') $rows[] = ['id'=>$id, 'name'=>$name, 'permalink'=>$url];
        if (count($rows) >= 50) break;
      }
      $json = $catalog ? wp_json_encode($rows, JSON_UNESCAPED_SLASHES) : null;
      if ($json === false) throw new RuntimeException();
    } catch (Throwable $error) {
      http_response_code(503);
      if ($method === 'GET') echo $catalog ? '{"error":"Catalog unavailable"}' : "Product listing temporarily unavailable.\n";
      exit;
    }
    if ($method === 'HEAD') exit;
    if ($catalog) { echo $json; exit; }
    echo $index;
    if ($rows) echo "\n## Public products\n";
    foreach ($rows as $row) echo '- [' . $row['name'] . '](' . $row['permalink'] . ")\n";
    exit;
  }
  header('Content-Type: text/markdown; charset=utf-8');
  if ($method === 'GET') {
    echo '# ' . $site . "\n\n- [Catalog profile](" . $home . "/.well-known/ucp)\n- [Product index](" . $home . "/llms.txt)\n\n";
    echo "Read-only product discovery. Consult the store's terms and robots.txt. This profile provides no checkout or payment service.\n";
  }
  exit;
}, 99);
`;
}

/** AI Shopping & Crawler Attribution Kit (strict domain sanitization + JSON.stringify preventing JS/Nginx injection). */
export function buildAiAttributionKit(domain = 'yourstore.com') {
  const cleanDom = String(domain || 'yourstore.com')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split(/[/?#\s\r\n]/)[0]
    .replace(/[^A-Za-z0-9.-]/g, '')
    .slice(0, 120) || 'yourstore.com';
  const ga4Regex = '^(.*\\.)?(chatgpt\\.com|chat\\.openai\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com|you\\.com|phind\\.com)$';
  const cfWorkerSnippet = `// Cloudflare Worker — AI Bot & AI Shopping Referral Telemetry Logger for ${cleanDom}
const AI_BOT_RE = /(GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Google-Extended|Applebot-Extended)/i;
const AI_REF_RE = /(chatgpt\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com)/i;
export default {
  async fetch(request, env, ctx) {
    const ua = request.headers.get('user-agent') || '';
    const ref = request.headers.get('referer') || '';
    const bot = (ua.match(AI_BOT_RE) || [])[1] || '';
    const aiRef = (ref.match(AI_REF_RE) || [])[1] || '';
    const resp = await fetch(request);
    if ((bot || aiRef) && env.ANALYTICS_WEBHOOK) {
      ctx.waitUntil(fetch(env.ANALYTICS_WEBHOOK, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ domain: ${JSON.stringify(cleanDom)}, path: new URL(request.url).pathname, bot, aiRef, status: resp.status, ts: Date.now() }),
      }));
    }
    return resp;
  },
};`;
  const nginxMap = `# Nginx log filter for AI Shopping Crawlers (${cleanDom})\nmap $http_user_agent $is_ai_crawler {\n  default 0;\n  ~*(GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Google-Extended) 1;\n}\naccess_log /var/log/nginx/ai_crawlers.log combined if=$is_ai_crawler;`;
  return {
    domain: cleanDom, ga4_custom_channel_name: 'AI Search & Shopping Agents', ga4_source_regex: ga4Regex,
    cloudflare_worker_logger: cfWorkerSnippet, nginx_ai_log_filter: nginxMap,
    verify_bot_rules_url: `https://eurocompliancestudio.com/audit/${encodeURIComponent(cleanDom)}`,
  };
}

function cpcText(value, max = 300) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\uD800-\uDFFF]/u.test(value)) return '';
  return value.trim().replace(/\s+/g, ' ');
}

export function buildCpscCpc(input) {
  const data = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const fields = [
    'productName', 'sku', 'ageRange', 'batchCode', 'importerName', 'importerAddress', 'importerPhoneEmail',
    'recordsCustodian', 'mfgDateLocation', 'testDateLocation', 'laboratoryName', 'laboratoryAddress', 'laboratoryContact',
  ];
  const p = Object.fromEntries(fields.map(field => [field, cpcText(data[field])]));
  const citations = Array.isArray(data.citations) && data.citations.length <= 100
    ? Array.from(data.citations, item => cpcText(item, 240)) : [];
  const hasPhone = value => /(?:\d[ \-().]*){7,}/.test(value);
  const hasEmail = value => /[^\s@]+@[^\s@]+\.[^\s@]+/.test(value);
  const missing = [
    !p.productName && 'Identify the product.',
    (!citations.length || citations.some(item => !item)) && 'List each applicable safety rule in citations.',
    (!p.importerName || !p.importerAddress || !hasPhone(p.importerPhoneEmail)) &&
      'Supply the importer or domestic manufacturer name, postal address and phone number.',
    (!p.recordsCustodian || !hasPhone(p.recordsCustodian) || !hasEmail(p.recordsCustodian)) &&
      'Supply the records custodian name, mailing address, phone and email in recordsCustodian.',
    !p.mfgDateLocation && 'Supply the manufacture date and location.',
    !p.testDateLocation && 'Supply the testing date and location.',
    (!p.laboratoryName || !p.laboratoryAddress || !hasPhone(p.laboratoryContact)) &&
      'Supply the testing laboratory name, postal address and phone number.',
  ].filter(Boolean);
  const complete = missing.length === 0;
  const display = value => value ? escHtml(value) : '<em>Missing</em>';
  const details = [p.sku, p.ageRange].filter(Boolean).map(escHtml).join(' · ');
  const cpcHtml = `<article class="cpsc-cpc" style="max-width:780px;border:2px solid #0f172a;padding:24px;font-family:system-ui,sans-serif;color:#0f172a;background:#fff">
  <h2>Children's Product Certificate (CPC) · ${complete ? 'Draft' : 'Incomplete draft'}</h2>
  <p>Review all entries, applicable rules and laboratory acceptance against the original test reports before issuing a certificate.</p>
  <ol>
    <li><strong>Product:</strong> ${display(p.productName)}${details ? ' · ' + details : ''}</li>
    <li><strong>Safety rules cited:</strong> ${citations.length ? `<ul>${citations.map(item => `<li>${display(item)}</li>`).join('')}</ul>` : display('')}</li>
    <li><strong>Importer or domestic manufacturer:</strong> ${display(p.importerName)} · ${display(p.importerAddress)} · ${display(p.importerPhoneEmail)}</li>
    <li><strong>Records custodian:</strong> ${display(p.recordsCustodian)}</li>
    <li><strong>Manufacture date and location:</strong> ${display(p.mfgDateLocation)}${p.batchCode ? ' · ' + escHtml(p.batchCode) : ''}</li>
    <li><strong>Testing date and location:</strong> ${display(p.testDateLocation)}</li>
    <li><strong>Testing laboratory:</strong> ${display(p.laboratoryName)} · ${display(p.laboratoryAddress)} · ${display(p.laboratoryContact)}</li>
  </ol></article>`;
  return {
    compliant_7_elements: complete, missing_elements: missing, draft: true, laboratory_verified: false,
    validation_scope: 'Supplied field checklist only. This draft does not certify compliance or verify testing.',
    cpsc_recall_check_url: p.productName
      ? `https://api.eurocompliancestudio.com/v1/global-recalls?source=US&q=${encodeURIComponent(p.productName)}` : null,
    tracking_label_text: complete && p.batchCode && p.sku
      ? `Draft tracking label\n${p.importerName} · ${p.sku}\nBatch/Lot: ${p.batchCode} · Mfg: ${p.mfgDateLocation}\nContact: ${p.importerPhoneEmail}` : '',
    cpc_html: cpcHtml,
  };
}

const MATERIALS = [
  ['paperCardboardGrams', 'paper_cardboard_kg', 0.22],
  ['plasticGrams', 'plastic_kg', 1.45],
  ['glassGrams', 'glass_kg', 0.14],
  ['aluminumGrams', 'aluminum_kg', 1.35],
  ['woodGrams', 'wood_kg', 0.18],
];

export function calculateEuEprLucid(input) {
  const invalid = error => ({ __httpError: true, status: 400, code: 'INVALID_DOCUMENT_INPUT', error });
  const { annualOrders, shipsToGermany = false, shipsToFrance = false } = input || {};
  const orders = typeof annualOrders === 'string' && /^\d+$/.test(annualOrders.trim()) ? Number(annualOrders) : annualOrders;
  if (!Number.isSafeInteger(orders) || orders < 0) return invalid('annualOrders must be a non-negative integer.');
  if (typeof shipsToGermany !== 'boolean' || typeof shipsToFrance !== 'boolean') {
    return invalid('Use booleans for shipsToGermany and shipsToFrance.');
  }
  const kg = {};
  let milligrams = 0;
  let fee = 0;
  for (const [field, label, rate] of MATERIALS) {
    const grams = input[field] === undefined ? 0 : input[field];
    const text = typeof grams === 'number' || typeof grams === 'string' ? String(grams).trim() : '';
    if (!/^\d{1,12}(?:\.\d{1,3})?$/.test(text)) return invalid(`${field} must be a non-negative number with up to three decimal places.`);
    const mass = Math.round(Number(text) * 1000) * orders;
    milligrams += mass;
    if (!Number.isSafeInteger(milligrams)) return invalid('Combined mass exceeds the supported precision.');
    kg[label] = mass / 1000000;
    fee += kg[label] * rate;
  }
  const totalKg = milligrams / 1000000;
  const obligations = [];
  if (totalKg > 0 && shipsToGermany) {
    obligations.push('Germany. Check LUCID registration, dual-system participation and volume reporting for your packaging.');
    if (kg.paper_cardboard_kg >= 50000 || kg.plastic_kg + kg.aluminum_kg >= 30000 || kg.glass_kg >= 80000) {
      obligations.push('Review whether the German declaration of completeness applies for the reporting year.');
    }
  }
  if (totalKg > 0 && shipsToFrance) obligations.push('France. Review relevant EPR registration, reporting and packaging label requirements.');
  return {
    annual_orders: orders, annual_packaging_mass_kg: kg, total_packaging_mass_kg: totalKg,
    estimated_de_dual_system_fee_eur_yr: totalKg > 0 && shipsToGermany ? round(Math.max(49, fee), 2) : 0,
    obligations_checklist: obligations,
    disclaimer: 'Unspecified materials count as zero. Fees are illustrative and assume all stated volume goes to the selected destination. Verify costs with your provider.',
  };
}
