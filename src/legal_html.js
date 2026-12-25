/** Static legal, contact, impressum & accessibility pages (asset-backed via assets/_internal/legal.json). */

import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
import { renderPage } from './ssr_kit.js';

let pages = null;
const isValidLegal = (d) => Boolean(d && typeof d === 'object' && !Array.isArray(d) && d.privacy?.bodyHtml && d.terms?.bodyHtml && d.contact?.bodyHtml && d.impressum?.bodyHtml && d.accessibility?.bodyHtml);
const localRaw = readInternalAssetSync('legal.json');
if (localRaw) pages = JSON.parse(localRaw);

export async function ensureLegalPages(assets) {
  if (pages) return pages;
  pages = await readInternalAssetJson('legal.json', assets, isValidLegal);
  return pages;
}

function renderLegal(key, origin) {
  if (!pages?.[key]) throw Object.assign(new Error('Legal page asset not loaded.'), { statusCode: 503 });
  const { path, title, desc, bodyHtml } = pages[key];
  return renderPage({
    origin,
    canonical: `${origin}${path}`,
    title,
    desc,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description: desc,
      url: `${origin}${path}`,
      publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin },
    },
    bodyHtml: bodyHtml.replaceAll('__ORIGIN__', origin),
  });
}

export const renderPrivacyHtml = (origin) => renderLegal('privacy', origin);
export const renderTermsHtml = (origin) => renderLegal('terms', origin);
export const renderContactHtml = (origin) => renderLegal('contact', origin);
export const renderImpressumHtml = (origin) => renderLegal('impressum', origin);
export const renderAccessibilityHtml = (origin) => renderLegal('accessibility', origin);
