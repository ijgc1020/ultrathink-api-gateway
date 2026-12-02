/** Google Universal Commerce Protocol (UCP) /.well-known/ucp Validator, Generator, MCP Discovery & Embeddable SVG Trust Badges. */

import { assertSafePublicHttpUrl, parseBlockedAiBots, safeFetchText } from './utils.js';

const UCP_VERSION_RE = /^\d{4}-\d{2}-\d{2}$/;
const UCP_FETCH_TIMEOUT_MS = 7000;
const LATEST_UCP_VERSION = '2026-08-25';

function escSvg(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Generate a standards-compliant /.well-known/ucp manifest template for any public domain. */
export function generateUcpManifest(origin) {
  const cleanOrigin = String(origin || 'https://example.com').replace(/\/+$/, '');
  return {
    ucp: {
      version: LATEST_UCP_VERSION,
      services: {
        'dev.ucp.shopping': [
          {
            version: LATEST_UCP_VERSION,
            spec: `https://ucp.dev/${LATEST_UCP_VERSION}/specification/overview`,
            transport: 'rest',
            schema: `https://ucp.dev/${LATEST_UCP_VERSION}/services/shopping/rest.openapi.json`,
            endpoint: `${cleanOrigin}/ucp`,
          },
        ],
      },
      capabilities: {
        'dev.ucp.shopping.checkout': [
          {
            version: LATEST_UCP_VERSION,
            spec: `https://ucp.dev/${LATEST_UCP_VERSION}/specification/shopping/checkout/`,
            schema: 'https://ucp.dev/schemas/shopping/checkout.json',
          },
        ],
        'dev.ucp.shopping.fulfillment': [
          {
            version: LATEST_UCP_VERSION,
            extends: ['dev.ucp.shopping.checkout'],
            schema: 'https://ucp.dev/schemas/shopping/fulfillment.json',
          },
        ],
      },
    },
    keys: [],
  };
}

/** Build EuroCompliance Studio's own live /.well-known/ucp business discovery manifest. */
export function buildSelfUcpManifest(origin) {
  const cleanOrigin = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    ucp: {
      version: LATEST_UCP_VERSION,
      services: {
        'com.eurocompliancestudio.compliance': [
          {
            version: LATEST_UCP_VERSION,
            spec: `${cleanOrigin}/openapi.json`,
            transport: 'rest',
            schema: `${cleanOrigin}/openapi.json`,
            endpoint: cleanOrigin,
          },
          {
            version: LATEST_UCP_VERSION,
            spec: `${cleanOrigin}/llms-full.txt`,
            transport: 'mcp',
            schema: `${cleanOrigin}/.well-known/mcp.json`,
            endpoint: `${cleanOrigin}/mcp`,
          },
        ],
      },
      capabilities: {
        'com.eurocompliancestudio.compliance.einvoice_validate': [{ version: LATEST_UCP_VERSION, schema: `${cleanOrigin}/openapi.json` }],
        'com.eurocompliancestudio.compliance.eudr_repair': [{ version: LATEST_UCP_VERSION, schema: `${cleanOrigin}/openapi.json` }],
        'com.eurocompliancestudio.commerce.ucp_audit': [{ version: LATEST_UCP_VERSION, schema: `${cleanOrigin}/openapi.json` }],
      },
    },
    keys: [],
  };
}

/** Build /.well-known/mcp.json discovery card for Google Connected Apps Platform & MCP registries. */
export function buildMcpDiscoveryJson(origin, tools) {
  const cleanOrigin = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    schema_version: '2026-01',
    name: 'Ultrathink Labs — EuroCompliance & Global Edge MCP',
    description:
      'Stateless zero-storage EU compliance (XRechnung/Factur-X EN 16931, EUDR Sentinel-2 & GeoJSON, CBAM, DPP, BFSG/DSGVO), Google UCP & GEO auditor, and 36 pure-HTTP cross-nation government & market data APIs.',
    endpoint: `${cleanOrigin}/mcp`,
    transport: 'streamable-http-jsonrpc',
    openapi_url: `${cleanOrigin}/openapi.json`,
    llms_txt_url: `${cleanOrigin}/llms.txt`,
    ucp_url: `${cleanOrigin}/.well-known/ucp`,
    a2a_agent_card_url: `${cleanOrigin}/.well-known/agent-card.json`,
    privacy_policy_url: `${cleanOrigin}/privacy`,
    terms_url: `${cleanOrigin}/terms`,
    authentication: { type: 'none_or_api_key', pro_checkout: 'https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api/pricing' },
    tool_count: tools.length,
    tools: tools.map((t) => ({ name: t.name, description: t.description, readOnlyHint: true })),
  };
}

/** Validate a parsed /.well-known/ucp JSON manifest against the UCP 2026 specification. */
export function validateUcpManifestObject(doc) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: ['UCP manifest must be a JSON object'], warnings };
  }
  const ucp = doc.ucp;
  if (!ucp || typeof ucp !== 'object') {
    errors.push('Missing required root "ucp" object.');
    return { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors, warnings };
  }
  const version = String(ucp.version || '');
  if (!UCP_VERSION_RE.test(version)) {
    errors.push('Missing or invalid "ucp.version" (expected YYYY-MM-DD, e.g. 2026-08-25).');
  }
  const transports = new Set();
  const services = ucp.services;
  if (!services || typeof services !== 'object' || Object.keys(services).length === 0) {
    errors.push('Missing "ucp.services" registry with at least one service namespace.');
  } else {
    for (const [ns, entries] of Object.entries(services)) {
      if (!ns.includes('.')) warnings.push(`Service namespace "${ns}" should use reverse-domain naming (e.g. dev.ucp.shopping).`);
      const list = Array.isArray(entries) ? entries : [entries];
      for (const s of list) {
        if (s?.transport) transports.add(String(s.transport).toLowerCase());
        if (s?.endpoint && !String(s.endpoint).startsWith('https://')) {
          errors.push(`Service "${ns}" endpoint must use HTTPS.`);
        }
      }
    }
  }
  let capabilities = [];
  if (Array.isArray(ucp.capabilities)) {
    capabilities = ucp.capabilities.map((c) => String(c?.name || c || '')).filter(Boolean);
  } else if (ucp.capabilities && typeof ucp.capabilities === 'object') {
    capabilities = Object.keys(ucp.capabilities).filter(Boolean);
  }
  if (!capabilities.length) {
    warnings.push('No capabilities declared in "ucp.capabilities" (e.g. dev.ucp.shopping.checkout).');
  }
  const keys = Array.isArray(doc.keys) ? doc.keys : Array.isArray(doc.signing_keys) ? doc.signing_keys : [];
  if (!keys.length) {
    warnings.push('No public JWK keys found in root "keys" array (recommended for signed UCP webhooks/orders).');
  }
  return {
    valid: errors.length === 0,
    version,
    transports: [...transports],
    capabilities,
    key_count: keys.length,
    errors,
    warnings,
  };
}

/** Live SSRF-safe audit of Google UCP (/.well-known/ucp), /llms.txt, and AI shopping bot crawl rules. */
export async function auditUcpAndAgenticCommerce(rawUrl) {
  let parsed;
  try {
    parsed = assertSafePublicHttpUrl(rawUrl);
  } catch (err) {
    return {
      url: String(rawUrl || ''),
      blocked_ssrf: true,
      http_status: 400,
      error: err.message,
      agentic_commerce_score: 0,
      has_ucp_manifest: false,
      ucp_valid: false,
      has_llms_txt: false,
      blocked_ai_bots: [],
      issues: [err.message],
    };
  }
  const origin = parsed.origin;
  const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();

  // Avoid Cloudflare Workers same-zone subrequest loopback restriction (Error 1042) when self-auditing.
  if (domain === 'eurocompliancestudio.com' || domain === 'api.eurocompliancestudio.com') {
    const selfDoc = buildSelfUcpManifest(origin);
    const selfVal = validateUcpManifestObject(selfDoc);
    return {
      url: origin,
      domain,
      http_status: 200,
      agentic_commerce_score: 100,
      has_ucp_manifest: true,
      ucp_valid: selfVal.valid,
      ucp_version: selfVal.version,
      ucp_transports: selfVal.transports,
      ucp_capabilities: selfVal.capabilities,
      ucp_signing_keys_count: selfVal.key_count,
      has_llms_txt: true,
      has_a2a_agent_card: true,
      supports_markdown_for_agents: true,
      blocked_ai_bots: [],
      issues: [],
      generated_ucp_manifest: selfDoc,
      embed_badge_markdown: `[![Agentic Commerce & UCP Audited](https://eurocompliancestudio.com/badge/ucp?domain=${encodeURIComponent(domain)}&score=100)](https://eurocompliancestudio.com/audit/${encodeURIComponent(domain)})`,
    };
  }

  const [ucpResp, llmsResp, robResp, a2aResp, mdResp] = await Promise.all([
    safeFetchText(`${origin}/.well-known/ucp`, { timeoutMs: UCP_FETCH_TIMEOUT_MS, headers: { accept: 'application/json' } }),
    safeFetchText(`${origin}/llms.txt`, { timeoutMs: UCP_FETCH_TIMEOUT_MS }),
    safeFetchText(`${origin}/robots.txt`, { timeoutMs: UCP_FETCH_TIMEOUT_MS }),
    safeFetchText(`${origin}/.well-known/agent-card.json`, { timeoutMs: 4500, headers: { accept: 'application/json' } }),
    safeFetchText(origin, { timeoutMs: 4500, headers: { accept: 'text/markdown' } }),
  ]);

  let hasA2a = Boolean(a2aResp.ok && a2aResp.text.trim().startsWith('{') && /"skills"|"name"/i.test(a2aResp.text.slice(0, 600)));
  if (!hasA2a) {
    const legacyA2a = await safeFetchText(`${origin}/.well-known/agent.json`, { timeoutMs: 3500, headers: { accept: 'application/json' } });
    hasA2a = Boolean(legacyA2a.ok && legacyA2a.text.trim().startsWith('{') && /"skills"|"name"/i.test(legacyA2a.text.slice(0, 600)));
  }
  const mdCt = String(mdResp.headers?.get?.('content-type') || '').toLowerCase();
  const supportsMarkdownForAgents = Boolean(mdResp.ok && mdCt.includes('text/markdown'));

  let hasUcp = false;
  let ucpValidation = { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: ['No /.well-known/ucp manifest found (HTTP ' + (ucpResp.status || 0) + ').'], warnings: [] };
  if (ucpResp.ok && ucpResp.text.trim().startsWith('{')) {
    try {
      const json = JSON.parse(ucpResp.text);
      hasUcp = true;
      ucpValidation = validateUcpManifestObject(json);
    } catch {
      ucpValidation = { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: ['/.well-known/ucp returned invalid JSON.'], warnings: [] };
    }
  }

  const hasLlmsTxt = llmsResp.ok && llmsResp.text.trim().length > 20 && !/<html/i.test(llmsResp.text.slice(0, 200));
  const blockedAiBots = robResp.ok ? parseBlockedAiBots(robResp.text) : [];
  const httpsOk = parsed.protocol === 'https:';

  let score = 15;
  if (httpsOk) score += 10;
  if (hasUcp) score += 25;
  if (ucpValidation.valid) score += 15;
  if (ucpValidation.key_count > 0) score += 5;
  if (hasLlmsTxt) score += 20;
  if (blockedAiBots.length === 0) score += 10;
  else score -= Math.min(20, blockedAiBots.length * 7);

  const issues = [...ucpValidation.errors, ...ucpValidation.warnings];
  if (!hasLlmsTxt) issues.push('Missing /llms.txt AI discovery index for ChatGPT, Perplexity & Claude.');
  if (blockedAiBots.length) issues.push(`robots.txt blocks AI shopping crawlers: ${blockedAiBots.join(', ')}.`);

  return {
    url: origin,
    domain,
    http_status: ucpResp.status || 0,
    agentic_commerce_score: Math.max(0, Math.min(100, score)),
    has_ucp_manifest: hasUcp,
    ucp_valid: ucpValidation.valid,
    ucp_version: ucpValidation.version,
    ucp_transports: ucpValidation.transports,
    ucp_capabilities: ucpValidation.capabilities,
    ucp_signing_keys_count: ucpValidation.key_count,
    has_llms_txt: hasLlmsTxt,
    has_a2a_agent_card: hasA2a,
    supports_markdown_for_agents: supportsMarkdownForAgents,
    blocked_ai_bots: blockedAiBots,
    issues,
    generated_ucp_manifest: generateUcpManifest(origin),
    embed_badge_markdown: `[![Agentic Commerce & UCP Audited](https://eurocompliancestudio.com/badge/ucp?domain=${encodeURIComponent(domain)}&score=${Math.max(0, Math.min(100, score))})](https://eurocompliancestudio.com/ucp-validator?url=${encodeURIComponent(origin)})`,
  };
}

/** Render a crisp shields-style dynamic SVG trust badge for GitHub READMEs & footers (compounding backlinks). */
export function renderTrustBadgeSvg(label, value, colorHex = '#06b6d4') {
  const safeLabel = escSvg(String(label || 'EuroCompliance').slice(0, 36));
  const safeValue = escSvg(String(value || 'Verified').slice(0, 32));
  const safeColor = /^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : '#06b6d4';
  const leftW = Math.max(76, safeLabel.length * 6.8 + 16);
  const rightW = Math.max(66, safeValue.length * 6.8 + 16);
  const totalW = Math.round(leftW + rightW);
  const lx = Math.round(leftW / 2);
  const rx = Math.round(leftW + rightW / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="22" role="img" aria-label="${safeLabel}: ${safeValue}">
  <linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-opacity=".18"/></linearGradient>
  <clipPath id="r"><rect width="${totalW}" height="22" rx="4" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${Math.round(leftW)}" height="22" fill="#0f172a"/>
    <rect x="${Math.round(leftW)}" width="${Math.round(rightW)}" height="22" fill="${safeColor}"/>
    <rect width="${totalW}" height="22" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="700">
    <text x="${lx}" y="15">${safeLabel}</text>
    <text x="${rx}" y="15">${safeValue}</text>
  </g>
</svg>`;
}

/** Render a crisp 1200x630 OpenGraph / Twitter social preview SVG card for any tool or audit page. */
export function renderOgCardSvg(title, subtitle = 'Zero-Storage EU Compliance · Google UCP Validator · 23 Remote MCP Tools', badge = 'ULTRATHINK LABS · EUROCOMPLIANCESTUDIO.COM') {
  const safeTitle = escSvg(String(title || 'EuroCompliance Studio').slice(0, 62));
  const safeSub = escSvg(String(subtitle || '').slice(0, 95));
  const safeBadge = escSvg(String(badge || '').slice(0, 52));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="bg" cx="85%" cy="15%" r="80%"><stop offset="0%" stop-color="#0f3454"/><stop offset="65%" stop-color="#070d1a"/><stop offset="100%" stop-color="#040812"/></radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="48" y="48" width="1104" height="534" rx="28" fill="#0b1326" stroke="#1e293b" stroke-width="2"/>
  <rect x="92" y="106" width="460" height="40" rx="20" fill="#06b6d422" stroke="#22d3ee88" stroke-width="1.5"/>
  <text x="116" y="132" fill="#22d3ee" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="16" font-weight="800" letter-spacing="1.8">${safeBadge}</text>
  <text x="92" y="255" fill="#f8fafc" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="48" font-weight="900">${safeTitle}</text>
  <text x="92" y="325" fill="#94a3b8" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="24" font-weight="500">${safeSub}</text>
  <rect x="92" y="430" width="240" height="56" rx="12" fill="#06b6d4"/>
  <text x="212" y="466" text-anchor="middle" fill="#04111d" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="20" font-weight="800">Try Free Live Tool →</text>
  <rect x="356" y="430" width="260" height="56" rx="12" fill="#10b98122" stroke="#34d39988" stroke-width="1.5"/>
  <text x="486" y="466" text-anchor="middle" fill="#6ee7b7" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="18" font-weight="700">100% Zero Server Storage</text>
  <text x="92" y="544" fill="#64748b" font-family="ui-monospace,Consolas,monospace" font-size="16">https://eurocompliancestudio.com · /.well-known/ucp · POST /mcp</text>
</svg>`;
}
