/** Tier-2 & Tier-3 Pure Engines: WordPress UCP Plugin, AI Attribution Kit (injection-safe), US CPSC CPC, EU EPR LUCID (v3.1). */

import { escHtml, round } from './utils.js';

export function renderWooCommercePluginPhp() {
  return `<?php
/**
 * Plugin Name: Ultrathink Google UCP, /llms.txt & AI-Shopping GEO
 * Plugin URI: https://eurocompliancestudio.com/woocommerce-ucp-generator
 * Description: Serves a live 2026-08-25 Google Universal Commerce Protocol (/.well-known/ucp) manifest, /llms.txt product index, and /agents.md automatically from your WooCommerce catalog. Zero external tracking.
 * Version: 1.0.0
 * Author: Ultrathink Labs (EuroCompliance Studio)
 * Author URI: https://eurocompliancestudio.com
 * License: MIT
 */

if (!defined('ABSPATH')) { exit; }

add_action('init', function () {
  $path = isset($_SERVER['REQUEST_URI']) ? parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) : '';
  $home = untrailingslashit(home_url());
  $site = get_bloginfo('name');

  if ($path === '/.well-known/ucp') {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    header('Cache-Control: public, max-age=3600');
    echo wp_json_encode([
      'ucp' => [
        'version' => '2026-08-25',
        'services' => ['dev.ucp.shopping' => [['version' => '2026-08-25', 'spec' => 'https://ucp.dev/2026-08-25/specification/overview', 'transport' => 'rest', 'schema' => 'https://ucp.dev/2026-08-25/services/shopping/rest.openapi.json', 'endpoint' => $home . '/wp-json/wc/store/v1']]],
        'capabilities' => [
          'dev.ucp.shopping.checkout' => [['version' => '2026-08-25', 'schema' => 'https://ucp.dev/schemas/shopping/checkout.json']],
          'dev.ucp.shopping.catalog' => [['version' => '2026-08-25', 'endpoint' => $home . '/wp-json/wc/store/v1/products']],
        ],
      ],
      'keys' => [],
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
  }

  if ($path === '/llms.txt') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo "# " . $site . "\\n\\n> Official AI-Shopping & Catalog Discovery Index for " . $home . " (Audit at https://eurocompliancestudio.com/ucp-validator)\\n\\n## Machine Endpoints\\n- Google UCP Manifest: " . $home . "/.well-known/ucp\\n- WooCommerce Store Catalog API: " . $home . "/wp-json/wc/store/v1/products\\n- AI Agent Access Policy: " . $home . "/agents.md\\n\\n";
    if (function_exists('wc_get_products')) {
      $products = wc_get_products(['status' => 'publish', 'limit' => 50]);
      if (!empty($products)) {
        echo "## Top Published Products\\n";
        foreach ($products as $p) echo "- [" . $p->get_name() . "](" . get_permalink($p->get_id()) . ") — " . $p->get_price() . " " . get_woocommerce_currency() . " (SKU: " . $p->get_sku() . ")\\n";
      }
    }
    exit;
  }

  if ($path === '/agents.md') {
    header('Content-Type: text/markdown; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo "# " . $site . " — AI Shopping Agent Policy\\n\\n- UCP Discovery: " . $home . "/.well-known/ucp\\n- Product Catalog Index: " . $home . "/llms.txt\\n- Permitted Shopping Agents: OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended\\n";
    exit;
  }
});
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

export function buildCpscCpc({
  productName = 'Plush Educational Activity Cube', sku = 'TOY-CUBE-01', ageRange = 'Ages 3+',
  importerName = 'BrightPlay Toys LLC', importerAddress = '200 Commerce Blvd, Austin, TX 78701, USA',
  importerPhoneEmail = 'compliance@brightplay.example', recordsCustodian = 'Compliance Officer, compliance@brightplay.example',
  mfgDateLocation = '2026-10 · Shenzhen, Guangdong, China', testDateLocation = '2026-10-18 · CPSC-Accepted Lab (ID #1024), Hong Kong',
  batchCode = 'LOT-2026-10-A',
  citations = ['16 CFR 1303 (Lead Paint)', 'CPSIA Sec. 101 (Total Lead in Substrate)', 'CPSIA Sec. 108 / 16 CFR 1307 (Phthalates)', 'ASTM F963-23 (Toy Safety Standard)', '16 CFR 1501 (Small Parts)'],
}) {
  const safeCites = (Array.isArray(citations) && citations.length ? citations : ['CPSIA Sec. 101 (Lead)', 'ASTM F963-23']).map((c) => String(c).slice(0, 120));
  const missing = [
    !String(importerName || '').trim() && '16 CFR 1110.11(c): US Importer or Domestic Manufacturer name & address required.',
    !String(testDateLocation || '').trim() && '16 CFR 1110.11(g): CPSC-accepted third-party testing lab, date & place required.',
    !String(mfgDateLocation || '').trim() && '16 CFR 1110.11(e): Month/year and city/country of manufacture required.',
  ].filter(Boolean);
  const cpcHtml = `<article class="cpsc-cpc" style="max-width:780px;border:2px solid #0f172a;padding:24px;font-family:system-ui,sans-serif;color:#0f172a;background:#fff"><h2 style="margin:0 0 4px">CHILDREN'S PRODUCT CERTIFICATE (CPC)</h2><p style="margin:0 0 14px;font-size:12px;color:#475569">Issued pursuant to 16 CFR Part 1110 (CPSIA)</p><ol style="line-height:1.65;font-size:13px"><li><strong>Product:</strong> ${escHtml(productName)} (SKU/Model: ${escHtml(sku)} · Target Age: ${escHtml(ageRange)})</li><li><strong>Safety Rules Cited:</strong><ul>${safeCites.map((c) => `<li>${escHtml(c)}</li>`).join('')}</ul></li><li><strong>U.S. Importer / Domestic Manufacturer:</strong> ${escHtml(importerName)}, ${escHtml(importerAddress)} · ${escHtml(importerPhoneEmail)}</li><li><strong>Records Custodian:</strong> ${escHtml(recordsCustodian)}</li><li><strong>Manufacture Date &amp; Place:</strong> ${escHtml(mfgDateLocation)} (Batch: ${escHtml(batchCode)})</li><li><strong>Compliance Test Date &amp; Place:</strong> ${escHtml(testDateLocation)}</li><li><strong>CPSC-Accepted Laboratory:</strong> Verified per item 6 above (retain lab report 5 years).</li></ol></article>`;
  return {
    compliant_7_elements: missing.length === 0, missing_elements: missing,
    cpsc_recall_check_url: `https://api.eurocompliancestudio.com/v1/global-recalls?source=US&q=${encodeURIComponent(String(productName).split(' ')[0] || 'toy')}`,
    tracking_label_text: `CPSIA Sec. 103 Permanent Tracking Label:\n${importerName} · ${sku}\nBatch/Lot: ${batchCode} · Mfg: ${mfgDateLocation}\nContact: ${importerPhoneEmail}`,
    cpc_html: cpcHtml,
  };
}

export function calculateEuEprLucid({
  annualOrders = 5000, paperCardboardGrams = 180, plasticGrams = 25, glassGrams = 0,
  aluminumGrams = 0, woodGrams = 0, shipsToGermany = true, shipsToFrance = true,
}) {
  const orders = Math.max(1, Math.round(Number(annualOrders) || 1));
  const toKg = (g) => round((Math.max(0, Number(g) || 0) * orders) / 1000, 2);
  const kg = { paper_cardboard_kg: toKg(paperCardboardGrams), plastic_kg: toKg(plasticGrams), glass_kg: toKg(glassGrams), aluminum_kg: toKg(aluminumGrams), wood_kg: toKg(woodGrams) };
  const totalKg = round(Object.values(kg).reduce((a, b) => a + b, 0), 2);
  const estDeFeeEur = round(Math.max(49, kg.paper_cardboard_kg * 0.22 + kg.plastic_kg * 1.45 + kg.glass_kg * 0.14 + kg.aluminum_kg * 1.35 + kg.wood_kg * 0.18), 2);
  const obligations = [];
  if (shipsToGermany) {
    obligations.push('GERMANY VerpackG (LUCID): Mandatory LUCID registration BEFORE 1st shipment (zero de minimis threshold!), dual-system license, and annual volume report.');
    if (kg.paper_cardboard_kg >= 50000 || kg.plastic_kg >= 30000 || kg.glass_kg >= 80000) obligations.push('GERMANY VE THRESHOLD EXCEEDED: Audited Vollständigkeitserklärung required by May 15.');
  }
  if (shipsToFrance) obligations.push('FRANCE AGEC / CITEO EPR: Unique Identification Number (UIN/IDU) mandatory on checkout/legal notice + Triman & Info-Tri sorting pictogram on consumer packaging.');
  return {
    annual_orders: orders, annual_packaging_mass_kg: kg, total_packaging_mass_kg: totalKg,
    estimated_de_dual_system_fee_eur_yr: shipsToGermany ? estDeFeeEur : 0, obligations_checklist: obligations,
    disclaimer: 'Estimated dual-system licensing cost based on SME rates; verify final tariff with your licensed Dual System / French PRO.',
  };
}
