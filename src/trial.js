import { getFaviconUri, IC } from './ssr_kit.js';
import { fillTpl, getUiBundle } from './ui_bundle.js';
import { escHtml, getDirectProCheckoutUrl, safeJsonLd } from './utils.js';
import { BASE_NETWORK, BASE_USDC_ASSET, SOLANA_NETWORK, SOLANA_USDC_ASSET, getPayToConfig, X402_ROUTE_MAP } from './x402.js';

export const SEC_TRIAL_URL = 'https://eurocompliancestudio.com/benchmarks';

export function trialHtml(env, rows, method, paidRoutes = []) {
  const b = getUiBundle();
  const spec = X402_ROUTE_MAP.get('/v1/x402/insider-trades');
  const pay = getPayToConfig(env);
  const cli = 'npx -y ultrathink-decision-desk';
  const pageTitle = 'SEC filing preview and API benchmarks | Ultrathink Agent Decision Desk';
  const pageDesc = 'Inspect SEC ownership filings, download source-linked CSV rows and check an unsigned x402 quote. Includes free examples and measured API response times.';
  const ogImg = 'https://eurocompliancestudio.com/og/home.svg';
  const config = { cli, path: spec.path, amount: spec.amountAtomic, usdc: spec.priceUsd, terms: [
    { network: BASE_NETWORK, asset: BASE_USDC_ASSET, payTo: pay.base },
    { network: SOLANA_NETWORK, asset: SOLANA_USDC_ASSET, payTo: pay.solana },
  ] };
  const allPaid = paidRoutes.length ? paidRoutes : [...X402_ROUTE_MAP.values()];
  const paidTableRows = allPaid.map((r) => `<tr><td><code>${escHtml(r.path)}</code></td><td>${escHtml(r.title)}</td><td>$${r.priceUsd.toFixed(3)} USDC</td></tr>`).join('');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Ultrathink Agent Decision Desk — SEC Filing Preview & API Benchmarks',
    url: SEC_TRIAL_URL,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    description: pageDesc,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: 'https://eurocompliancestudio.com' },
  };
  return fillTpl(b.tpl.trialHtml, {
    __TITLE__: pageTitle,
    __DESC__: pageDesc,
    __URL__: SEC_TRIAL_URL,
    __FAV__: getFaviconUri(),
    __OG__: ogImg,
    __LD__: safeJsonLd(jsonLd),
    __THEME_JS__: b.js.themeInit,
    __STYLE__: b.css.trial,
    __SUN__: IC.sun,
    __MOON__: IC.moon,
    __TABS__: ['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA'].map((t) => `<button type="button" data-ticker="${t}" aria-pressed="${t === 'NVDA'}">${t}</button>`).join(''),
    __PRICE__: spec.priceUsd,
    __CLI__: cli,
    __BASE__: escHtml(pay.base),
    __SOL__: escHtml(pay.solana),
    __METHOD__: escHtml(method),
    __ROWS__: rows.map((r) => `<tr><td><a href="${r.ours.replace('/x402/', '/demo/')}">${escHtml(r.vertical)}</a></td><td>${r.miss_ms} ms</td><td>${r.hit_median_ms} ms</td></tr>`).join(''),
    __PRO__: escHtml(getDirectProCheckoutUrl(env)),
    __PAID__: paidTableRows,
    __CFG__: JSON.stringify(config).replaceAll('<', '\\u003c'),
    __APP_JS__: b.js.trialApp,
  });
}
