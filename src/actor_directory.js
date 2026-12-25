import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
import { jsonResponse } from './utils.js';

// The source is a reviewed build artifact. Never fetch or run an Actor here.
export const ACTOR_URI = 'https://api.eurocompliancestudio.com/actors.json';
export const ACTOR_PAGE = 'https://eurocompliancestudio.com/actors';
const terms = 'Dated estimates in USD per event. FREE is an Apify plan and can carry charges. A start may incur multiple start events. Check the Store for current prices and set a run limit. Reading this directory starts no run.';
const DEFAULT_ACTOR_COUNT = 29;
const DEFAULT_AS_OF = '2026-12-15';

export const ACTOR_DIRECTORY = {
  schema_version: 1,
  count: DEFAULT_ACTOR_COUNT,
  as_of: DEFAULT_AS_OF,
  publisher: 'ultrathink-labs',
  pricing: terms,
  directory: ACTOR_PAGE,
  self: ACTOR_URI,
  actors: [],
};

let hydrated = false;
let json, resourceResult;

function hydrateActors(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.actors)) return;
  ACTOR_DIRECTORY.count = snapshot.actors.length;
  ACTOR_DIRECTORY.as_of = snapshot.as_of;
  ACTOR_DIRECTORY.actors = snapshot.actors.map((row) => {
    const id = 'ultrathink-labs/' + row.slug;
    return {
      ...row,
      id,
      store: 'https://apify.com/' + id,
      openapi: 'https://api.apify.com/v2/acts/ultrathink-labs~' + row.slug + '/builds/default/openapi.json',
      mcp_server: 'https://mcp.apify.com?tools=' + id,
    };
  });
  ACTOR_RESOURCE.description = `${ACTOR_DIRECTORY.count} Apify Actors with input fields, dated event rates and links to the Store and OpenAPI. Read-only. No run or purchase.`;
  actorGuide = buildActorGuide(ACTOR_DIRECTORY.count);
  json = undefined;
  resourceResult = undefined;
  hydrated = true;
}

function buildActorGuide(n) {
  return `## Apify datasets

- [Search ${n} Actors](${ACTOR_PAGE}) or read [the JSON catalog](${ACTOR_URI}). The same catalog is available through MCP resources/list and resources/read.
- Check each Actor’s required inputs and current OpenAPI schema. Billing is separate from gateway plans and x402 quotes. Review the current Store price and spending limit before authorizing any run.`;
}

export let actorGuide = buildActorGuide(DEFAULT_ACTOR_COUNT);

export const ACTOR_RESOURCE = {
  uri: ACTOR_URI, name: 'apify-actors', title: 'Ultrathink Labs Apify directory',
  mimeType: 'application/json',
  description: `${DEFAULT_ACTOR_COUNT} Apify Actors with input fields, dated event rates and links to the Store and OpenAPI. Read-only. No run or purchase.`,
};

const isValidActors = (d) => Boolean(d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.actors) && d.actors.length > 0);
const localRaw = readInternalAssetSync('actors.json');
if (localRaw) hydrateActors(JSON.parse(localRaw));

export async function ensureActors(assets) {
  if (hydrated) return ACTOR_DIRECTORY;
  hydrateActors(await readInternalAssetJson('actors.json', assets, isValidActors));
  return ACTOR_DIRECTORY;
}

export function actorJson() {
  return json ??= JSON.stringify(ACTOR_DIRECTORY);
}
export function actorsMarkdown() {
  const rows = ACTOR_DIRECTORY.actors.map((a) => [
    `### [${a.title}](${a.store})`, a.summary,
    `- ID \`${a.id}\` · [OpenAPI](${a.openapi})`,
    `- Required inputs: ${a.required.join(', ') || 'none marked in the schema'}`,
    `- ${a.rate_basis === 'FREE' ? 'Apify FREE plan' : 'Flat rate'}: $${a.event_usd} per ${a.event}` +
      (a.start_usd == null ? '' : ` plus $${a.start_usd} per start event`),
  ].join('\n'));
  return [`# Ultrathink Labs · ${ACTOR_DIRECTORY.count} Apify Actors`,
    `[Machine-readable catalog](${ACTOR_URI}) · ${ACTOR_DIRECTORY.as_of} UTC`, terms, ...rows].join('\n\n') + '\n';
}

// Resources are fixed public documents, never arbitrary URLs supplied by a client.
// Serialize the shared content once, keeping the JSON-RPC envelope per request.
const PRIVATE = { 'cache-control': 'private, no-store' };
export function actorResourceRequest(method, params, id) {
  const error = (code, message) => jsonResponse({ jsonrpc: '2.0', id, error: { code, message } }, 200, PRIVATE);
  const invalid = () => error(-32602, 'Invalid resource parameters.');
  if (params === null || (params !== undefined && (typeof params !== 'object' || Array.isArray(params)))) return invalid();
  if (method === 'resources/read') {
    if (typeof params?.uri !== 'string' || !params.uri.trim()) return invalid();
    if (params.uri !== ACTOR_URI) return error(-32002, 'Resource not found.');
    resourceResult ??= JSON.stringify({ contents: [{ uri: ACTOR_URI, mimeType: ACTOR_RESOURCE.mimeType, text: actorJson() }] });
    return jsonResponse(`{"jsonrpc":"2.0","id":${JSON.stringify(id)},"result":${resourceResult}}`, 200, PRIVATE);
  }
  if (params?.cursor !== undefined) return invalid();
  const result = method === 'resources/list' ? { resources: [ACTOR_RESOURCE] } : { resourceTemplates: [] };
  return jsonResponse({ jsonrpc: '2.0', id, result }, 200, PRIVATE);
}
