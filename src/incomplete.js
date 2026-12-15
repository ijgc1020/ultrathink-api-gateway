import {renderPage} from './ssr_kit.js';
import {escHtml} from './utils.js';

const checks = [
  ['ucp','UCP manifest','ucp_valid'], ['llms.txt','llms.txt','has_llms_txt'],
  ['a2a','A2A agent card','has_a2a_agent_card'], ['markdown','Markdown','supports_markdown_for_agents'],
  ['robots.txt','Crawler rules','blocked_ai_bots'],
];
const validScore = n => Number.isInteger(n) && n>=0 && n<=100;
export function incompleteUcp(site) {
  return !!(site.partial || site.error || site.unavailable?.length || !validScore(site.agentic_commerce_score) ||
    checks.some(([,,prop])=>site[prop]==null) || site.has_ucp_manifest==null);
}
export function incompleteEu(site) {
  return !!(site?.partial || site?.error || site?.unavailable?.length || !validScore(site?.compliance_score));
}
function state(site, id, prop) {
  if (site.unavailable?.includes(id) || site[prop]==null || (id==='ucp' && site.has_ucp_manifest==null)) return 'Unverified';
  if (id==='robots.txt') return site.blocked_ai_bots?.length ? 'Restrictions found' : 'No restrictions detected';
  if (id==='ucp' && site.has_ucp_manifest && !site.ucp_valid) return 'Needs review';
  return site[prop] ? 'Found' : 'Not detected';
}
export function incompleteReport(origin, sites, markdown, slug = '', eu = null) {
  const title = sites.map(s => s.domain).join(' vs ') + ' · Incomplete check';
  const desc = 'One or more sources did not respond reliably. Try again before using these results.';
  const rows = checks.map(([id,name,prop])=>[name,...sites.map(site=>state(site,id,prop))]);
  if (eu && incompleteEu(eu)) {
    const missing = eu.unavailable?.join(', ') || 'website';
    rows.push(['EU site checks','Unverified ('+missing+')']);
  }
  const labels = ['Discovery check', ...sites.map(s=>s.domain)];
  if (markdown) return ['# '+title,'',desc,'',labels.join(' | '), labels.map(()=>'---').join(' | '), ...rows.map(row=>row.join(' | '))].join('\n');
  const cells = (row,tag) => row.map(cell=>'<' + tag + '>' + escHtml(cell) + '</' + tag + '>').join('');
  const compare = sites.length > 1;
  const canonical = origin + (compare ? (slug ? '/compare/'+encodeURIComponent(slug) : '/compare?a='+sites[0].domain+'&b='+sites[1].domain) : '/audit/'+sites[0].domain);
  const bodyHtml = `<section class="spec-hd"><div class="kicker">Storefront discovery</div>
    <h1 style="overflow-wrap:anywhere">${escHtml(title)}</h1><p class="sub">${desc}</p></section>
    <div class="card"><div class="tbl-wrap"><table><thead><tr>${cells(labels,'th')}</tr></thead>
    <tbody>${rows.map(row=>'<tr>'+cells(row,'td')+'</tr>').join('')}</tbody></table></div>
    <div class="row" style="margin-top:18px"><a class="btn pri" href="${escHtml(canonical)}">Retry check</a>
    <a class="btn" href="/#commerce">Check a different store</a></div></div>
    ${compare ? `<div class="card"><h3>Compare stores</h3><form class="row" action="/compare" style="margin-top:12px">
      <input name="a" aria-label="First domain" value="${escHtml(sites[0].domain)}" style="min-width:0;flex:1 1 180px" required>
      <input name="b" aria-label="Second domain" value="${escHtml(sites[1].domain)}" style="min-width:0;flex:1 1 180px" required>
      <button type="submit" class="pri">Compare</button></form></div>` : ''}`;
  const extraCss = '.tbl-wrap table{table-layout:fixed;width:100%}.tbl-wrap th,.tbl-wrap td{white-space:normal;overflow-wrap:anywhere}' +
    '@media(max-width:440px){.tbl-wrap th,.tbl-wrap td{font-size:12px;padding:10px 4px}}';
  return renderPage({origin,canonical,robots:'noindex, follow',activeNav:compare?'compare':'leaderboard',title,desc,bodyHtml,extraCss});
}
