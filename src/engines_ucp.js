/** Google UCP (/.well-known/ucp) Validator, Generator, MCP Discovery & SVG Trust/OG Cards (v3.1 — parallel 1-wave). */

import { assertSafePublicHttpUrl, DEFAULT_PRO_CHECKOUT_URL, escHtml, isValidLlmsTxt, memoSet, parseBlockedAiBots, safeFetchText } from './utils.js';

const UCP_VERSION_RE = /^\d{4}-\d{2}-\d{2}$/;
const UCP_FETCH_TIMEOUT_MS = 5500;
const LATEST_UCP_VERSION = '2026-08-25';
const UCP_AUDIT_MEMO = new Map();
const UCP_INFLIGHT = new Map();

export function generateUcpManifest(origin) {
  const o = String(origin || 'https://example.com').replace(/\/+$/, '');
  return {
    ucp: {
      version: LATEST_UCP_VERSION,
      services: { 'dev.ucp.shopping': [{ version: LATEST_UCP_VERSION, spec: `https://ucp.dev/${LATEST_UCP_VERSION}/specification/overview`, transport: 'rest', schema: `https://ucp.dev/${LATEST_UCP_VERSION}/services/shopping/rest.openapi.json`, endpoint: `${o}/ucp` }] },
      capabilities: {
        'dev.ucp.shopping.checkout': [{ version: LATEST_UCP_VERSION, spec: `https://ucp.dev/${LATEST_UCP_VERSION}/specification/shopping/checkout/`, schema: 'https://ucp.dev/schemas/shopping/checkout.json' }],
        'dev.ucp.shopping.fulfillment': [{ version: LATEST_UCP_VERSION, extends: ['dev.ucp.shopping.checkout'], schema: 'https://ucp.dev/schemas/shopping/fulfillment.json' }],
      },
    },
    keys: [],
  };
}

export function buildSelfUcpManifest(origin) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    ucp: {
      version: LATEST_UCP_VERSION,
      services: {
        'com.eurocompliancestudio.compliance': [
          { version: LATEST_UCP_VERSION, spec: `${o}/openapi.json`, transport: 'rest', schema: `${o}/openapi.json`, endpoint: o },
          { version: LATEST_UCP_VERSION, spec: `${o}/llms-full.txt`, transport: 'mcp', schema: `${o}/.well-known/mcp.json`, endpoint: `${o}/mcp` },
        ],
      },
      capabilities: {
        'com.eurocompliancestudio.compliance.einvoice_validate': [{ version: LATEST_UCP_VERSION, schema: `${o}/openapi.json` }],
        'com.eurocompliancestudio.compliance.eudr_repair': [{ version: LATEST_UCP_VERSION, schema: `${o}/openapi.json` }],
        'com.eurocompliancestudio.commerce.ucp_audit': [{ version: LATEST_UCP_VERSION, schema: `${o}/openapi.json` }],
      },
    },
    keys: [],
  };
}

export function buildMcpDiscoveryJson(origin, tools) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    schema_version: '2026-01', name: 'Ultrathink Labs — EuroCompliance & Global Edge MCP',
    description: 'Stateless zero-storage EU compliance (XRechnung/Factur-X EN 16931, EUDR Sentinel-2 & GeoJSON, CBAM, DPP, BFSG/DSGVO), Google UCP & GEO auditor, and 36 pure-HTTP cross-nation government & market data APIs.',
    endpoint: `${o}/mcp`, transport: 'streamable-http-jsonrpc', openapi_url: `${o}/openapi.json`,
    llms_txt_url: `${o}/llms.txt`, ucp_url: `${o}/.well-known/ucp`, a2a_agent_card_url: `${o}/.well-known/agent-card.json`,
    privacy_policy_url: `${o}/privacy`, terms_url: `${o}/terms`,
    authentication: { type: 'none_or_api_key', pro_checkout: DEFAULT_PRO_CHECKOUT_URL },
    tool_count: tools.length,
    tools: tools.map((t) => ({ name: t.name, description: t.description, readOnlyHint: true })),
  };
}

export function validateUcpManifestObject(doc) {
  const errors = [], warnings = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: ['UCP manifest must be a JSON object'], warnings };
  const ucp = doc.ucp;
  if (!ucp || typeof ucp !== 'object') return { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: ['Missing required root "ucp" object.'], warnings };
  const version = String(ucp.version || '');
  if (!UCP_VERSION_RE.test(version)) errors.push('Missing or invalid "ucp.version" (expected YYYY-MM-DD, e.g. 2026-08-25).');
  const transports = new Set();
  const services = ucp.services;
  if (!services || typeof services !== 'object' || !Object.keys(services).length) errors.push('Missing "ucp.services" registry with at least one service namespace.');
  else {
    for (const [ns, entries] of Object.entries(services)) {
      if (!ns.includes('.')) warnings.push(`Service namespace "${ns}" should use reverse-domain naming.`);
      for (const s of Array.isArray(entries) ? entries : [entries]) {
        if (s?.transport) transports.add(String(s.transport).toLowerCase());
        if (s?.endpoint && !String(s.endpoint).startsWith('https://')) errors.push(`Service "${ns}" endpoint must use HTTPS.`);
      }
    }
  }
  const capabilities = Array.isArray(ucp.capabilities)
    ? ucp.capabilities.map((c) => String(c?.name || c || '')).filter(Boolean)
    : ucp.capabilities && typeof ucp.capabilities === 'object' ? Object.keys(ucp.capabilities).filter(Boolean) : [];
  if (!capabilities.length) warnings.push('No capabilities declared in "ucp.capabilities".');
  const keys = Array.isArray(doc.keys) ? doc.keys : Array.isArray(doc.signing_keys) ? doc.signing_keys : [];
  if (!keys.length) warnings.push('No public JWK keys found in root "keys" array.');
  return { valid: errors.length === 0, version, transports: [...transports], capabilities, key_count: keys.length, errors, warnings };
}

const isA2aJson = (r) => Boolean(r?.ok && r.text.trim().startsWith('{') && /"skills"|"name"/i.test(r.text.slice(0, 600)));

/** Live SSRF-safe 1-wave parallel audit of Google UCP, A2A (both paths in parallel!), /llms.txt & AI bots. */
export async function auditUcpAndAgenticCommerce(rawUrl) {
  let parsed;
  try { parsed = assertSafePublicHttpUrl(rawUrl); }
  catch (err) {
    return { url: String(rawUrl || ''), blocked_ssrf: true, http_status: 400, error: err.message, agentic_commerce_score: 0, has_ucp_manifest: false, ucp_valid: false, has_llms_txt: false, blocked_ai_bots: [], issues: [err.message] };
  }
  const origin = parsed.origin, domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (domain === 'eurocompliancestudio.com' || domain === 'api.eurocompliancestudio.com') {
    const selfDoc = buildSelfUcpManifest(origin), sv = validateUcpManifestObject(selfDoc);
    return {
      url: origin, domain, http_status: 200, agentic_commerce_score: 100, has_ucp_manifest: true,
      ucp_valid: sv.valid, ucp_version: sv.version, ucp_transports: sv.transports, ucp_capabilities: sv.capabilities,
      ucp_signing_keys_count: sv.key_count, has_llms_txt: true, has_a2a_agent_card: true, supports_markdown_for_agents: true,
      blocked_ai_bots: [], issues: [], generated_ucp_manifest: selfDoc,
      embed_badge_markdown: `[![Agentic Commerce & UCP Audited](https://eurocompliancestudio.com/badge/ucp?domain=${encodeURIComponent(domain)}&score=100)](https://eurocompliancestudio.com/audit/${encodeURIComponent(domain)})`,
    };
  }

  const mem = UCP_AUDIT_MEMO.get(origin);
  if (mem && mem.exp > Date.now()) return mem.data;
  if (UCP_INFLIGHT.has(origin)) return UCP_INFLIGHT.get(origin);

  const run = (async () => {
    const [ucpResp, llmsResp, robResp, a2aResp, legacyA2a, mdResp] = await Promise.all([
      safeFetchText(`${origin}/.well-known/ucp`, { timeoutMs: UCP_FETCH_TIMEOUT_MS, maxBytes: 131_072, cfCacheTtl: 300, headers: { accept: 'application/json' } }),
      safeFetchText(`${origin}/llms.txt`, { timeoutMs: UCP_FETCH_TIMEOUT_MS, maxBytes: 65_536, cfCacheTtl: 300 }),
      safeFetchText(`${origin}/robots.txt`, { timeoutMs: UCP_FETCH_TIMEOUT_MS, maxBytes: 65_536, cfCacheTtl: 300 }),
      safeFetchText(`${origin}/.well-known/agent-card.json`, { timeoutMs: 3800, maxBytes: 65_536, cfCacheTtl: 300, headers: { accept: 'application/json' } }),
      safeFetchText(`${origin}/.well-known/agent.json`, { timeoutMs: 3800, maxBytes: 65_536, cfCacheTtl: 300, headers: { accept: 'application/json' } }),
      safeFetchText(origin, { timeoutMs: 3800, maxBytes: 16_384, cfCacheTtl: 300, headers: { accept: 'text/markdown' } }),
    ]);
    const ssrfHit = [ucpResp, llmsResp, robResp, mdResp].find((r) => r.blocked_ssrf);
    if (ssrfHit) {
      return { url: origin, domain, blocked_ssrf: true, http_status: 400, error: ssrfHit.error, agentic_commerce_score: 0, has_ucp_manifest: false, ucp_valid: false, has_llms_txt: false, blocked_ai_bots: [], issues: [ssrfHit.error] };
    }
    const hasA2a = isA2aJson(a2aResp) || isA2aJson(legacyA2a);
    const supportsMarkdownForAgents = Boolean(mdResp.ok && String(mdResp.headers?.get?.('content-type') || '').toLowerCase().includes('text/markdown'));
    let hasUcp = false;
    let ucpVal = { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: [`No /.well-known/ucp manifest found (HTTP ${ucpResp.status || 0}).`], warnings: [] };
    if (ucpResp.ok && ucpResp.text.trim().startsWith('{')) {
      try { hasUcp = true; ucpVal = validateUcpManifestObject(JSON.parse(ucpResp.text)); }
      catch { ucpVal = { valid: false, version: '', transports: [], capabilities: [], key_count: 0, errors: ['/.well-known/ucp returned invalid JSON.'], warnings: [] }; }
    }
    const hasLlmsTxt = isValidLlmsTxt(llmsResp);
    const blockedAiBots = robResp.ok ? parseBlockedAiBots(robResp.text) : [];
    let score = 15 + (parsed.protocol === 'https:' ? 10 : 0) + (hasUcp ? 25 : 0) + (ucpVal.valid ? 15 : 0) + (ucpVal.key_count > 0 ? 5 : 0) + (hasLlmsTxt ? 20 : 0);
    score += blockedAiBots.length === 0 ? 10 : -Math.min(20, blockedAiBots.length * 7);
    score = Math.max(0, Math.min(100, score));
    const issues = [...ucpVal.errors, ...ucpVal.warnings];
    if (!hasLlmsTxt) issues.push('Missing /llms.txt AI discovery index for ChatGPT, Perplexity & Claude.');
    if (blockedAiBots.length) issues.push(`robots.txt blocks AI shopping crawlers: ${blockedAiBots.join(', ')}.`);

    const out = {
      url: origin, domain, http_status: ucpResp.status || 0, agentic_commerce_score: score,
      has_ucp_manifest: hasUcp, ucp_valid: ucpVal.valid, ucp_version: ucpVal.version,
      ucp_transports: ucpVal.transports, ucp_capabilities: ucpVal.capabilities, ucp_signing_keys_count: ucpVal.key_count,
      has_llms_txt: hasLlmsTxt, has_a2a_agent_card: hasA2a, supports_markdown_for_agents: supportsMarkdownForAgents,
      blocked_ai_bots: blockedAiBots, issues, generated_ucp_manifest: generateUcpManifest(origin),
      embed_badge_markdown: `[![Agentic Commerce & UCP Audited](https://eurocompliancestudio.com/badge/ucp?domain=${encodeURIComponent(domain)}&score=${score})](https://eurocompliancestudio.com/ucp-validator?url=${encodeURIComponent(origin)})`,
    };
    memoSet(UCP_AUDIT_MEMO, origin, { data: out, exp: Date.now() + 600_000 }, 256);
    return out;
  })();
  UCP_INFLIGHT.set(origin, run);
  try { return await run; } finally { UCP_INFLIGHT.delete(origin); }
}

export function renderTrustBadgeSvg(label, value, colorHex = '#06b6d4') {
  const sl = escHtml(String(label || 'EuroCompliance').slice(0, 36));
  const sv = escHtml(String(value || 'Verified').slice(0, 32));
  const sc = /^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : '#06b6d4';
  const lw = Math.round(Math.max(76, sl.length * 6.8 + 16)), rw = Math.round(Math.max(66, sv.length * 6.8 + 16)), tw = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="22" role="img" aria-label="${sl}: ${sv}"><linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-opacity=".18"/></linearGradient><clipPath id="r"><rect width="${tw}" height="22" rx="4" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="22" fill="#0f172a"/><rect x="${lw}" width="${rw}" height="22" fill="${sc}"/><rect width="${tw}" height="22" fill="url(#s)"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="700"><text x="${Math.round(lw / 2)}" y="15">${sl}</text><text x="${Math.round(lw + rw / 2)}" y="15">${sv}</text></g></svg>`;
}

export function renderOgCardSvg(title, subtitle = 'Zero-Storage EU Compliance · Google UCP Validator · 36 Remote MCP Tools', badge = 'ULTRATHINK LABS · EUROCOMPLIANCESTUDIO.COM') {
  const st = escHtml(String(title || 'EuroCompliance Studio').slice(0, 62));
  const ss = escHtml(String(subtitle || '').slice(0, 95));
  const sb = escHtml(String(badge || '').slice(0, 52));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><radialGradient id="bg" cx="84%" cy="14%" r="82%"><stop offset="0%" stop-color="#0f3454"/><stop offset="62%" stop-color="#070d1a"/><stop offset="100%" stop-color="#050912"/></radialGradient><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#94a3b8" fill-opacity=".16"/></pattern></defs><rect width="1200" height="630" fill="url(#bg)"/><rect width="1200" height="630" fill="url(#dots)"/><rect x="48" y="48" width="1104" height="534" rx="26" fill="#0b1326" fill-opacity=".94" stroke="#334155" stroke-width="1.5"/><rect x="92" y="106" width="460" height="40" rx="20" fill="#22d3ee1c" stroke="#22d3ee77" stroke-width="1.5"/><text x="116" y="132" fill="#22d3ee" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="15" font-weight="800" letter-spacing="1.8">${sb}</text><text x="92" y="255" fill="#f8fafc" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="46" font-weight="900">${st}</text><text x="92" y="325" fill="#94a3b8" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="23" font-weight="500">${ss}</text><rect x="92" y="430" width="244" height="56" rx="12" fill="#22d3ee"/><text x="214" y="466" text-anchor="middle" fill="#031521" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="20" font-weight="800">Try Free Live Tool →</text><rect x="358" y="430" width="268" height="56" rx="12" fill="#10b9811e" stroke="#34d39988" stroke-width="1.5"/><text x="492" y="466" text-anchor="middle" fill="#6ee7b7" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="18" font-weight="700">100% Zero Server Storage</text><text x="92" y="544" fill="#64748b" font-family="ui-monospace,Consolas,monospace" font-size="16">https://eurocompliancestudio.com · /.well-known/ucp · POST /mcp</text></svg>`;
}
