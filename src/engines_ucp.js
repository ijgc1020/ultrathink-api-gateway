import release from '../server.json' with { type: 'json' };
import { SEC_TRIAL_URL } from './trial.js';
import { ACTOR_RESOURCE } from './actor_directory.js';
/** Google UCP (/.well-known/ucp) Validator, Generator, MCP Discovery & SVG Trust/OG Cards (v3.1 — parallel 1-wave). */

import { assertSafePublicHttpUrl, DEFAULT_POLAR_CHECKOUT_URL, escHtml, isValidLlmsTxt, memoSet, parseBlockedAiBots, plainFile, safeFetchText } from './utils.js';

const UCP_VERSION_RE = /^\d{4}-\d{2}-\d{2}$/;
const UCP_FETCH_TIMEOUT_MS = 5500;
const LATEST_UCP_VERSION = '2026-08-25';
const UCP_AUDIT_MEMO = new Map();
const CANONICAL_API_ORIGIN = 'https://api.eurocompliancestudio.com';
const CANONICAL_MCP_SCHEMA = 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json';

export const SCOPED_MCP_ENDPOINTS = Object.freeze({
  desk: `${CANONICAL_API_ORIGIN}/mcp/desk`,
  sec: `${CANONICAL_API_ORIGIN}/mcp/sec`,
  markets: `${CANONICAL_API_ORIGIN}/mcp/markets`,
  crypto: `${CANONICAL_API_ORIGIN}/mcp/crypto`,
  eu: `${CANONICAL_API_ORIGIN}/mcp/eu`,
  web: `${CANONICAL_API_ORIGIN}/mcp/web`,
});

export function generateUcpManifest(origin) {
  const o = String(origin || 'https://example.com').replace(/\/+$/, '');
  return {
    ucp: {
      version: LATEST_UCP_VERSION,
      payment_handlers: {},
      services: { 'dev.ucp.shopping': [{ version: LATEST_UCP_VERSION, spec: `https://ucp.dev/${LATEST_UCP_VERSION}/specification/overview/`, transport: 'rest', schema: `https://ucp.dev/${LATEST_UCP_VERSION}/services/shopping/rest.openapi.json`, endpoint: `${o}/ucp` }] },
      capabilities: {
        'dev.ucp.shopping.checkout': [{ version: LATEST_UCP_VERSION, spec: `https://ucp.dev/${LATEST_UCP_VERSION}/specification/shopping/checkout/`, schema: `https://ucp.dev/${LATEST_UCP_VERSION}/schemas/shopping/checkout.json` }],
        'dev.ucp.shopping.fulfillment': [{ version: LATEST_UCP_VERSION, extends: ['dev.ucp.shopping.checkout'], schema: `https://ucp.dev/${LATEST_UCP_VERSION}/schemas/shopping/fulfillment.json` }],
      },
    },
    keys: [],
  };
}

export function buildSelfUcpManifest() {
  // Unify all UCP service/schema URLs under the canonical apex namespace authority.
  const authority = 'https://eurocompliancestudio.com';
  return {
    ucp: {
      version: LATEST_UCP_VERSION,
      payment_handlers: {},
      services: {
        'com.eurocompliancestudio.compliance': [
          { version: LATEST_UCP_VERSION, spec: `${authority}/openapi.json`, transport: 'rest', schema: `${authority}/openapi.json`, endpoint: authority },
          { version: LATEST_UCP_VERSION, spec: `${authority}/llms-full.txt`, transport: 'mcp', schema: `${authority}/.well-known/mcp.json`, endpoint: `${authority}/mcp` },
        ],
      },
      capabilities: {
        'com.eurocompliancestudio.compliance.einvoice_validate': [{ version: LATEST_UCP_VERSION, schema: `${authority}/schemas/einvoice-validate.json` }],
        'com.eurocompliancestudio.compliance.eudr_repair': [{ version: LATEST_UCP_VERSION, schema: `${authority}/schemas/eudr-repair.json` }],
        'com.eurocompliancestudio.commerce.ucp_audit': [{ version: LATEST_UCP_VERSION, schema: `${authority}/schemas/ucp-audit.json` }],
      },
    },
    keys: [],
  };
}

export function buildStrictMcpServerCard(origin, toolCount = 41) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    $schema: CANONICAL_MCP_SCHEMA,
    name: 'io.github.ijgc1020/ultrathink-api-gateway',
    version: release.version,
    protocolVersion: '2025-11-25',
    serverInfo: {
      name: 'ultrathink-labs-edge-mcp',
      title: 'Ultrathink Labs Edge MCP',
      version: release.version,
    },
    description: `${toolCount} read-only MCP tools for SEC filings, market depth, token safety, EU statutory compliance, and storefront audits.`,
    capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false }, logging: {} },
    remotes: [{
      type: 'streamable-http',
      url: `${CANONICAL_API_ORIGIN}/mcp`,
      supportedProtocolVersions: ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'],
    }],
    scoped_endpoints: SCOPED_MCP_ENDPOINTS,
    authentication: { type: 'none_or_api_key' },
    documentationUrl: `${o}/llms.txt`,
    privacyPolicyUrl: `${o}/privacy`,
    termsOfServiceUrl: `${o}/terms`,
  };
}

export function buildAiCatalogJson(origin, toolCount = 41) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    schema_version: '2026-01',
    provider: 'ultrathink-labs',
    version: release.version,
    mcp_server_card: `${o}/mcp/server-card`,
    mcp_endpoint: `${o}/mcp`,
    mcp_tool_count: toolCount,
    x402_catalog: `${o}/.well-known/x402`,
    a2a_agent_card: `${o}/.well-known/agent-card.json`,
    ucp_manifest: `${o}/.well-known/ucp`,
    api_catalog: `${o}/.well-known/api-catalog`,
    agent_skills: `${o}/.well-known/agent-skills/index.json`,
    openapi: `${o}/openapi.json`,
    llms_txt: `${o}/llms.txt`,
    skill_md: `${o}/skill.md`,
  };
}

export function buildApiCatalogJson(origin) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    linkset: [
      {
        anchor: o,
        'service-desc': [{ href: `${o}/openapi.json`, type: 'application/openapi+json' }],
        'service-doc': [
          { href: `${o}/llms.txt`, type: 'text/markdown' },
          { href: `${o}/skill.md`, type: 'text/markdown' },
        ],
        status: [{ href: `${o}/health`, type: 'application/json' }],
        describedby: [
          { href: `${o}/mcp/server-card`, type: 'application/mcp-server-card+json' },
          { href: `${o}/.well-known/x402`, type: 'application/json' },
          { href: `${o}/.well-known/ucp`, type: 'application/json' },
          { href: `${o}/.well-known/agent-card.json`, type: 'application/json' },
        ],
      },
    ],
  };
}

export function buildAgentSkillsIndex(origin) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  const rawBase = 'https://raw.githubusercontent.com/ijgc1020/ultrathink-api-gateway/main/skills';
  const items = [
    ['ultrathink-decision-desk', 'All 6 x402 v2 & 41 Remote MCP decision APIs + free sandbox onboarding.'],
    ['sec-insider-due-diligence', 'SEC EDGAR Form 4 insider clusters, XBRL financials, 8-K Item 4.02 & USAspending leads.'],
    ['polymarket-clob-edge', 'Polymarket 5-size CLOB VWAP slippage curves, dynamic taker fee & Kalshi cross-venue match.'],
    ['solana-base-token-safety', 'Dual-chain Solana + Base/EVM token risk verdict fusing GoPlus, DexScreener & RugCheck.'],
    ['eu-company-compliance-dd', 'Pan-EU/LATAM KYB, French BODACC insolvency, EU VIES VAT, BFSG/DSGVO & Google UCP audits.'],
  ];
  return {
    schema_version: '2026-01',
    provider: 'ultrathink-labs',
    version: release.version,
    install_command: 'npx skills add ijgc1020/ultrathink-api-gateway',
    primary_skill_md: `${o}/skill.md`,
    skills: items.map(([name, description]) => ({
      name,
      version: release.version,
      description,
      url: `${rawBase}/${name}/SKILL.md`,
      gateway_skill_md: `${o}/skill.md`,
    })),
  };
}

export function buildMcpDiscoveryJson(origin, tools) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    $schema: CANONICAL_MCP_SCHEMA,
    schema_version: '2026-01',
    version: release.version,
    protocolVersion: '2025-11-25',
    name: 'io.github.ijgc1020/ultrathink-api-gateway',
    title: 'Ultrathink Labs Edge MCP',
    serverInfo: { name: 'ultrathink-labs-edge-mcp', version: release.version },
    description: `${tools.length} MCP tools for SEC filings, market data, public registries, document review and storefront checks. Try equity_dd_verdict with NVDA for free.`,
    capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false }, logging: {} },
    remotes: [{
      type: 'streamable-http',
      url: `${CANONICAL_API_ORIGIN}/mcp`,
      supportedProtocolVersions: ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'],
    }],
    scoped_endpoints: SCOPED_MCP_ENDPOINTS,
    sec_trial_url: SEC_TRIAL_URL,
    x402_catalog_url: `${o}/.well-known/x402`,
    usage: 'Call resources/list and resources/read for the Apify directory. Call tools/list for input schemas (or connect to /mcp/desk, /mcp/sec, /mcp/markets, /mcp/crypto, /mcp/eu, /mcp/web to cut schema tokens). Check result.isError on tools/call. If payment_required is true, request a separate unsigned GET quote on x402_endpoint with the original arguments.',
    endpoint: `${CANONICAL_API_ORIGIN}/mcp`, transport: 'streamable-http-jsonrpc', openapi_url: `${o}/openapi.json`,
    llms_txt_url: `${o}/llms.txt`, ucp_url: `${o}/.well-known/ucp`, a2a_agent_card_url: `${o}/.well-known/agent-card.json`,
    mcp_server_card_url: `${o}/.well-known/mcp/server-card.json`,
    privacy_policy_url: `${o}/privacy`, terms_url: `${o}/terms`,
    ecosystem: {
      whatagentsbuy_grade_a: 'https://whatagentsbuy.com/s/api.eurocompliancestudio.com',
      glama_connector: 'https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway',
      npm_cli: 'https://www.npmjs.com/package/ultrathink-decision-desk',
      npm_n8n_node: 'https://www.npmjs.com/package/n8n-nodes-ultrathink-data',
      chrome_web_store_v1_3_3: 'https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj',
      shopify_app: 'https://app.eurocompliancestudio.com/',
    },
    authentication: { type: 'none_or_api_key', pro_checkout: DEFAULT_POLAR_CHECKOUT_URL },
    resources: [ACTOR_RESOURCE],
    tool_count: tools.length,
    tools: tools.map((t) => ({
      name: t.name,
      ...(t.title ? { title: t.title } : {}),
      description: t.description,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        ...(typeof t.openWorldHint === 'boolean' ? { openWorldHint: t.openWorldHint } : {}),
      },
    })),
  };
}

const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const namespace = /^[a-z](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9_-]*[a-z0-9_])?)+$/;
function validVersion(value) {
  if (typeof value!=='string' || !UCP_VERSION_RE.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===value;
}
function httpsUrl(value) {
  if (typeof value!=='string' || !/^https:\/\/[^/\s\\]+(?:[/?#]|$)/i.test(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch { return false; }
}

// Inspect public declarations only. No network requests or key material in diagnostics.
const declaredCurves = new Map([
  ['P-256',['EC','ES256',32]], ['P-384',['EC','ES384',48]], ['Ed25519',['OKP','EdDSA',32]],
]);

// False signals a malformed declaration. Unknown algorithms are allowed
// for forward compatibility but do not count toward the signing score.
function publicKey(key) {
  if (!record(key) || ['d','p','q','dp','dq','qi','oth','k'].some(k=>k in key)) return false;
  if (![key.kid,key.kty].every(v=>typeof v==='string' && v.trim())) return false;
  if (['use','alg','crv','x','y','n','e'].some(k=>k in key && typeof key[k]!=='string')) return false;
  const coordinate = v=>typeof v==='string' && /^[A-Za-z0-9_-]+$/.test(v);
  const canonicalB64Url = v => {
    if (!coordinate(v)) return false;
    const rem = v.length % 4;
    if (rem === 1) return false;
    if (rem === 2) return /[AQgw]$/.test(v);
    if (rem === 3) return /[AEIMQUYcgkosw048]$/.test(v);
    return true;
  };
  if (key.kty==='EC' || key.kty==='OKP') {
    if (!coordinate(key.crv) || !coordinate(key.x) || (key.kty==='EC' && !coordinate(key.y))) return false;
    if (key.kty==='OKP' && 'y' in key) return false;
    const curve=declaredCurves.get(key.crv);
    if (!curve) return null;
    const [type,alg,bytes]=curve;
    if (type!==key.kty || (key.alg!==undefined && key.alg!==alg)) return false;
    const width=v=>bytes===32 ? v.length===43 && /[AEIMQUYcgkosw048]$/.test(v) : v.length===64;
    if (!width(key.x) || (type==='EC' && !width(key.y))) return false;
  } else if (key.kty==='RSA') {
    if (!canonicalB64Url(key.n) || !canonicalB64Url(key.e) || key.n.length<342 || key.e.length<2) return false;
    try {
      const eStd = key.e.replace(/-/g, '+').replace(/_/g, '/');
      const eBin = atob(eStd + '='.repeat((4 - (eStd.length % 4)) % 4));
      if (!eBin.length || eBin.charCodeAt(0) === 0) return false;
      if (eBin.length === 1 && eBin.charCodeAt(0) < 3) return false;
      if ((eBin.charCodeAt(eBin.length - 1) & 1) === 0) return false;
    } catch { return false; }
    if (key.alg!==undefined && !/^(?:PS|RS)(?:256|384|512)$/.test(key.alg)) return null;
  } else return null;
  return key.use===undefined || key.use==='sig' ? true : null;
}

export function validateUcpManifestObject(doc) {
  const errors = [], warnings = [], transports = new Set(), capabilities = [];
  const ucp = doc?.ucp;
  const version = typeof ucp?.version==='string' ? ucp.version : '';
  const issue = msg=>{ if (!errors.includes(msg)) errors.push(msg); };
  if (!record(ucp)) issue('Missing required root "ucp" object.');
  if (!validVersion(version)) issue('Use a calendar date for ucp.version (YYYY-MM-DD).');
  const current = version >= LATEST_UCP_VERSION;
  if (ucp?.status!==undefined && ucp.status!=='success') issue('The profile did not report successful status.');
  if (ucp?.map_order!==undefined && (!record(ucp.map_order) || Object.values(ucp.map_order).some(
    order=>!Array.isArray(order) || order.some(k=>typeof k!=='string')))) issue('Invalid map order.');
  if (ucp?.supported_versions!==undefined && (!record(ucp.supported_versions) ||
      Object.entries(ucp.supported_versions).some(([v,url])=>!validVersion(v) || !httpsUrl(url)))) issue('Invalid supported version or profile link.');
  if (!record(ucp?.services) || !Object.keys(ucp.services).length) issue('Declare at least one service.');
  if (current && !record(ucp?.payment_handlers)) issue('Supply ucp.payment_handlers. Use an empty object for no payment handlers.');
  for (const field of ['services','capabilities','payment_handlers']) {
    const entries=ucp?.[field];
    if (entries===undefined) continue;
    if (!record(entries)) { issue('Expected an object for ucp.'+field+'.'); continue; }
    for (const [name,bindings] of Object.entries(entries)) {
      if (!namespace.test(name)) { issue('Use reverse-domain names in ucp.'+field+'.'); continue; }
      if (field==='capabilities') capabilities.push(name);
      const rows=!current && record(bindings) ? [bindings] : bindings;
      if (!Array.isArray(rows) || !rows.length) { issue('Supply a nonempty array for each binding in ucp.'+field+'.'); continue; }
      for (const entry of rows) {
        if (!record(entry)) { issue('Every binding must be an object.'); continue; }
        if ((current || entry.version!==undefined) && !validVersion(entry.version)) issue('Missing or invalid binding version.');
        if (entry.config!==undefined && !record(entry.config)) issue('Binding config must be an object.');
        if (entry.id!==undefined && typeof entry.id!=='string') issue('Binding id must be a string.');
        if (field==='capabilities' && entry.extends!==undefined) {
          const parents=Array.isArray(entry.extends) ? entry.extends : [entry.extends];
          if (!parents.length || parents.some(v=>typeof v!=='string' || !namespace.test(v))) issue('Invalid parent capability.');
        }
        if (field==='payment_handlers' && entry.available_instruments!==undefined &&
            (!Array.isArray(entry.available_instruments) || !entry.available_instruments.length ||
              !entry.available_instruments.every(record))) issue('Declared instruments must be a nonempty list of objects.');
        if (entry.spec!==undefined && !httpsUrl(entry.spec)) issue('Specification links must use HTTPS.');
        if ((current && field==='capabilities') || entry.schema!==undefined) {
          if (!httpsUrl(entry.schema)) issue('Use an HTTPS schema URL for each capability or declared schema.');
        }
        if (field==='payment_handlers' && (typeof entry.id!=='string' || !entry.id.trim())) issue('A payment handler needs an id.');
        if (field!=='services') continue;
        if (!['rest','mcp','a2a','embedded'].includes(entry.transport)) { issue('Unsupported or missing service transport.'); continue; }
        transports.add(entry.transport);
        if ((entry.transport!=='embedded' || entry.endpoint!==undefined) && !httpsUrl(entry.endpoint)) {
          issue('A service requires a valid HTTPS endpoint.');
        }
      }
    }
  }
  if (!capabilities.length) warnings.push('No capabilities declared in "ucp.capabilities".');
  const keys = doc?.keys ?? (current ? [] : doc?.signing_keys ?? []);
  const seen = new Set(), usable = new Set();
  if (doc?.keys!==undefined && !Array.isArray(doc.keys)) issue('Expected a public key array in keys.');
  if (Array.isArray(keys)) for (const key of keys) {
    const accepted=publicKey(key);
    if (accepted===false || seen.has(key.kid)) issue('Check public key fields and unique key identifiers.');
    else if (accepted) usable.add(key.kid);
    if (key?.kid) seen.add(key.kid);
  }
  if (!usable.size) warnings.push('No recognized public signing keys. Keys are optional.');
  return { valid: errors.length===0, version, transports:[...transports], capabilities, key_count:usable.size, errors, warnings };
}

// A positive observation, confirmed absence (404/410), and unavailable probe
// have distinct meanings. Only complete observations can earn a score.
function observe(response, absent, parse) {
  if (response.headers?.has('content-range') || response.headers?.get('cf-mitigated') === 'challenge') return null;
  if ([404, 410].includes(response.status)) return absent;
  if (response.status !== 200 || !response.ok) return null;
  return parse(response);
}

function usableDocument(doc) {
  return record(doc) && !doc.error && (!doc.errors || (Array.isArray(doc.errors) && !doc.errors.length)) &&
    doc.ok!==false && doc.success!==false && doc.complete!==false && !doc.partial && !doc.incomplete &&
    !doc.truncated && !/^(error|failed|denied|unavailable|incomplete|partial)$/i.test(doc.status);
}

function documentJson(response) {
  if (/^text\/html\b/i.test(response.headers?.get('content-type') || '')) return null;
  let doc;
  try { doc = JSON.parse(response.text); } catch { return null; }
  return usableDocument(doc) ? doc : null;
}

function manifest(response) {
  const doc = documentJson(response);
  if (!usableDocument(doc?.ucp)) return null;
  return validateUcpManifestObject(doc);
}

function agentCard(response) {
  const doc = documentJson(response);
  return typeof doc?.name === 'string' && doc.name.trim() && Array.isArray(doc.skills) ? true : null;
}

function auditResult(origin, domain, status, ucp, llms, robots, a2a, markdown, generated) {
  const signals = { ucp, 'llms.txt': llms, 'robots.txt': robots, a2a, markdown };
  const unavailable = Object.keys(signals).filter(key => signals[key] === null);
  const partial = unavailable.length > 0;
  const issues = ucp ? [...ucp.errors, ...ucp.warnings] : [];
  if (partial) issues.unshift('Unverified sources: ' + unavailable.join(', ') + '. Retry before comparing scores.');
  if (ucp === false) issues.push('No /.well-known/ucp manifest found (HTTP ' + status + ').');
  if (llms === false) issues.push('Missing /llms.txt AI discovery index for ChatGPT, Perplexity & Claude.');
  if (robots?.length) issues.push('robots.txt blocks AI shopping crawlers: ' + robots.join(', ') + '.');

  let score = null;
  if (!partial) {
    score = 15 + (origin.startsWith('https:') ? 10 : 0) + (ucp ? 25 : 0) +
      (ucp?.valid ? 15 : 0) + (ucp?.valid && ucp.key_count > 0 ? 5 : 0) + (llms ? 20 : 0);
    score += robots.length === 0 ? 10 : -Math.min(20, robots.length * 7);
    score = Math.max(0, Math.min(100, score));
  }
  return {
    url: origin, domain, http_status: status, agentic_commerce_score: score,
    has_ucp_manifest: ucp === null ? null : Boolean(ucp),
    ucp_valid: ucp === false ? false : ucp?.valid ?? null,
    ucp_version: ucp === false ? '' : ucp?.version ?? null,
    ucp_transports: ucp === false ? [] : ucp?.transports ?? null,
    ucp_capabilities: ucp === false ? [] : ucp?.capabilities ?? null,
    ucp_signing_keys_count: ucp === false ? 0 : ucp?.key_count ?? null,
    has_llms_txt: llms, has_a2a_agent_card: a2a, supports_markdown_for_agents: markdown,
    blocked_ai_bots: robots, issues, partial, unavailable, generated_ucp_manifest: generated,
    embed_badge_markdown: partial ? '' : `[![Agentic Commerce & UCP Audited](https://eurocompliancestudio.com/badge/ucp?domain=${encodeURIComponent(domain)}&score=${score})](https://eurocompliancestudio.com/ucp-validator?url=${encodeURIComponent(origin)})`,
  };
}

function blockedAudit(url, error) {
  return { ...auditResult(url, undefined, 400, null, null, null, null, null, null),
    blocked_ssrf: true, error, issues: [error] };
}

/** Live SSRF-safe parallel discovery checks. */
export async function auditUcpAndAgenticCommerce(rawUrl, shared = null, signal = null) {
  let parsed;
  try { parsed = assertSafePublicHttpUrl(rawUrl); }
  catch (err) { return blockedAudit(String(rawUrl || ''), err.message); }
  const origin = parsed.origin, domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (domain === 'eurocompliancestudio.com' || domain === 'api.eurocompliancestudio.com') {
    const selfDoc = buildSelfUcpManifest(origin);
    return auditResult(origin, domain, 200, validateUcpManifestObject(selfDoc), true, [], true, true, selfDoc);
  }

  const noCacheReq = Boolean(shared?.noCache);
  const readOnlyReq = Boolean(shared?.readOnly);
  if (!noCacheReq) {
    const mem = UCP_AUDIT_MEMO.get(origin);
    if (mem) {
      if (mem.exp > Date.now()) return readOnlyReq ? mem.data : structuredClone(mem.data);
      UCP_AUDIT_MEMO.delete(origin);
    }
  }

  const sharedHit = shared?.origin === origin ? shared : null;
  const runGate = typeof shared?.gate === 'function' ? shared.gate : (fn) => fn();
  const file = (path, maxBytes, timeoutMs, accept) => runGate(() => safeFetchText(origin + path, {
    timeoutMs, maxBytes, requireFull200: true, headers: accept ? { accept } : {}, signal,
  }));
  // Chain legacy /.well-known/agent.json directly off agent-card.json so slow UCP/robots probes never stall A2A discovery.
  // Skip sequential legacy fallback when agent-card.json timed out (0) or was blocked (403/429).
  const a2aChain = file('/.well-known/agent-card.json', 65_536, 3800, 'application/json').then(async (a2aResp) => {
    const modernObs = a2aResp.blocked_ssrf ? null : observe(a2aResp, false, agentCard);
    const modernA2a = modernObs === true;
    const skipLegacy = modernA2a || a2aResp.blocked_ssrf || a2aResp.status === 0 || a2aResp.status === 403 || a2aResp.status === 429;
    const legacyA2a = skipLegacy
      ? { ok: false, status: a2aResp.status || 0, text: '' }
      : await file('/.well-known/agent.json', 65_536, 3800, 'application/json');
    return { a2aResp, modernObs, modernA2a, legacyA2a };
  });
  const [ucpResp, llmsResp, robResp, { a2aResp, modernObs, modernA2a, legacyA2a }, mdResp] = await Promise.all([
    file('/.well-known/ucp', 131_072, UCP_FETCH_TIMEOUT_MS, 'application/json'),
    sharedHit?.llms || runGate(() => safeFetchText(origin + '/llms.txt', {
      timeoutMs: UCP_FETCH_TIMEOUT_MS, maxBytes: 16_384, requireFull200: false, signal,
    })),
    sharedHit?.robots || file('/robots.txt', 524_288, UCP_FETCH_TIMEOUT_MS),
    a2aChain,
    // This check only observes the negotiated MIME type. A full homepage may exceed the prefix.
    runGate(() => safeFetchText(origin, { timeoutMs: 3800, maxBytes: 16_384, headers: { accept: 'text/markdown' }, signal })),
  ]);
  const ssrfHit = [ucpResp, llmsResp, robResp, a2aResp, legacyA2a, mdResp].find(r => r.blocked_ssrf);
  if (ssrfHit) return { ...blockedAudit(origin, ssrfHit.error), domain };
  const a2a = modernA2a ? true : (() => {
    const legacyObs = observe(legacyA2a, false, agentCard);
    return (modernObs === true || legacyObs === true) ? true : (modernObs === null || legacyObs === null) ? null : false;
  })();
  const ucp = observe(ucpResp, false, manifest);
  const llms = observe(llmsResp, false, (r) => {
    const clean = r.capped ? { ...r, text: r.text.replace(/\ufffd$/, '') } : r;
    return plainFile(clean) && isValidLlmsTxt(clean) ? true : null;
  });
  const robots = observe(robResp, [], r => plainFile(r) && (!r.text.trim() || /^\s*(?:user-agent|sitemap)\s*:/im.test(r.text))
    ? parseBlockedAiBots(r.text) : null);
  const markdown = observe(mdResp, false, r => /^text\/markdown\b/i.test(r.headers.get('content-type') || ''));
  const out = auditResult(origin, domain, ucpResp.status || 0, ucp, llms, robots, a2a, markdown, generateUcpManifest(origin));
  const upstreamNoStore = [ucpResp, llmsResp, robResp, a2aResp, legacyA2a, mdResp]
    .some((r) => r?.status === 200 && /\b(no-store|private)\b/i.test(r?.headers?.get?.('cache-control') || ''));
  if (upstreamNoStore) Object.defineProperty(out, '__privateUpstream', { value: true, enumerable: false });
  if (out.partial || noCacheReq || upstreamNoStore) return out;
  memoSet(UCP_AUDIT_MEMO, origin, { data: structuredClone(out), exp: Date.now() + 600_000 }, 256);
  return out;
}

export function renderTrustBadgeSvg(label, value, colorHex = '#047857') {
  const sl = escHtml(String(label || 'EuroCompliance').slice(0, 36));
  const sv = escHtml(String(value || 'Verified').slice(0, 32));
  const sc = /^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : '#047857';
  const lw = Math.round(Math.max(76, sl.length * 6.8 + 16)), rw = Math.round(Math.max(66, sv.length * 6.8 + 16)), tw = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="22" role="img" aria-label="${sl}: ${sv}"><clipPath id="r"><rect width="${tw}" height="22" rx="4" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="22" fill="#14161a"/><rect x="${lw}" width="${rw}" height="22" fill="${sc}"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="700"><text x="${Math.round(lw / 2)}" y="15">${sl}</text><text x="${Math.round(lw + rw / 2)}" y="15">${sv}</text></g></svg>`;
}

export function renderOgCardSvg(title, subtitle = 'Zero-Storage EU Compliance · Google UCP Validator · 41 Remote MCP Tools', badge = 'ULTRATHINK LABS · EUROCOMPLIANCESTUDIO.COM') {
  const st = escHtml(String(title || 'EuroCompliance Studio').slice(0, 62));
  const ss = escHtml(String(subtitle || '').slice(0, 95));
  const sb = escHtml(String(badge || '').slice(0, 52));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0d0e11"/><rect x="48" y="48" width="1104" height="534" rx="16" fill="#14161a" stroke="#2c303a" stroke-width="1.5"/><circle cx="100" cy="118" r="5" fill="#10b981"/><text x="118" y="123" fill="#8e949f" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="700" letter-spacing="1.8">${sb}</text><line x1="92" y1="150" x2="1108" y2="150" stroke="#252932"/><text x="92" y="256" fill="#f3f2ee" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="46" font-weight="800">${st}</text><text x="92" y="324" fill="#c7c9ce" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="22" font-weight="400">${ss}</text><rect x="92" y="424" width="236" height="52" rx="8" fill="#f3f2ee"/><text x="210" y="457" text-anchor="middle" fill="#0d0e11" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="18" font-weight="700">Open Live Studio →</text><rect x="348" y="424" width="268" height="52" rx="8" fill="#101216" stroke="#2c303a" stroke-width="1.5"/><text x="482" y="457" text-anchor="middle" fill="#34d399" font-family="ui-monospace,Consolas,monospace" font-size="16" font-weight="600">0 B Server Storage</text><text x="92" y="544" fill="#8e949f" font-family="ui-monospace,Consolas,monospace" font-size="15">https://eurocompliancestudio.com · /.well-known/ucp · POST /mcp</text></svg>`;
}
