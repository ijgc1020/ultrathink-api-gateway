/** Internal static asset loader: sync Node fs for tests, env.ASSETS fetch for Cloudflare Workers. */

export function readInternalAssetSync(filename) {
  const fs = globalThis.process?.getBuiltinModule?.('node:fs');
  if (!fs) return null;
  try {
    return fs.readFileSync(new URL(`../assets/_internal/${filename}`, import.meta.url), 'utf8');
  } catch {
    return null;
  }
}

export async function readInternalAssetText(filename, assets) {
  if (assets && typeof assets.fetch === 'function') {
    const res = await assets.fetch(new Request(`https://assets.invalid/_internal/${filename}`));
    if (!res.ok) {
      res.body?.cancel?.().catch(() => {});
      throw Object.assign(new Error(`Internal asset ${filename} unavailable.`), { statusCode: 503 });
    }
    return res.text();
  }
  const local = readInternalAssetSync(filename);
  if (local !== null) return local;
  throw Object.assign(new Error(`Internal asset ${filename} binding unavailable.`), { statusCode: 503 });
}

export async function readInternalAssetJson(filename, assets, isValid = null) {
  const raw = await readInternalAssetText(filename, assets);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Object.assign(new Error(`Internal asset ${filename} malformed JSON.`), { statusCode: 503 });
  }
  if (typeof isValid === 'function' && !isValid(parsed)) {
    throw Object.assign(new Error(`Internal asset ${filename} unexpected schema.`), { statusCode: 503 });
  }
  return parsed;
}
