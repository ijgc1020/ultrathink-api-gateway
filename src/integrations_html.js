/** Static /integrations page (asset-backed via assets/_internal/integrations.json). */

import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
import { renderPage } from './ssr_kit.js';

let page = null;
const isValidIntegrations = (d) => Boolean(d && typeof d === 'object' && !Array.isArray(d) && typeof d.title === 'string' && typeof d.bodyHtml === 'string');
const localRaw = readInternalAssetSync('integrations.json');
if (localRaw) page = JSON.parse(localRaw);

export async function ensureIntegrationsPage(assets) {
  if (page) return page;
  page = await readInternalAssetJson('integrations.json', assets, isValidIntegrations);
  return page;
}

export function renderIntegrationsHtml(origin) {
  if (!page) throw Object.assign(new Error('Integrations page asset not loaded.'), { statusCode: 503 });
  return renderPage({
    origin,
    canonical: `${origin}/integrations`,
    activeNav: 'integrations',
    title: page.title,
    desc: page.desc,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: page.title,
      description: page.desc,
      url: `${origin}/integrations`,
      publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin },
    },
    extraCss: page.styles,
    bodyHtml: page.bodyHtml,
  });
}
