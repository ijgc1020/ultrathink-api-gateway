/** Sync-in-Node / lazy-env.ASSETS loader for assets/_internal/ui_bundle.json. */
import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';

let uiBundle = null;
const syncRaw = readInternalAssetSync('ui_bundle.json');
if (syncRaw) {
  try { uiBundle = JSON.parse(syncRaw); } catch { uiBundle = null; }
}

const hydrateHooks = [];
export function onUiBundleHydrate(fn) {
  hydrateHooks.push(fn);
  if (uiBundle) fn(uiBundle);
}

export function getUiBundle() {
  if (!uiBundle) throw Object.assign(new Error('UI bundle asset not loaded.'), { statusCode: 503 });
  return uiBundle;
}

export function getUiBundleIfLoaded() {
  return uiBundle;
}

export function fillTpl(tpl, vars) {
  let out = tpl;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(k, String(v ?? ''));
  return out;
}

export async function ensureUiBundle(assets) {
  if (uiBundle) return uiBundle;
  const parsed = await readInternalAssetJson(
    'ui_bundle.json',
    assets,
    (d) => Boolean(d && typeof d === 'object' && d.css && d.js && d.icons && d.prose && d.tpl && Array.isArray(d.x402)),
  );
  uiBundle = parsed;
  for (const fn of hydrateHooks) fn(uiBundle);
  return uiBundle;
}
