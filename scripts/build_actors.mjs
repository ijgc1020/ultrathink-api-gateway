// Node 22. Offline by design. Supply three saved public metadata exports to
// compare or rebuild. No Actor requests, authentication or price estimates.
//   node scripts/build_actors.mjs [--check]
//   node scripts/build_actors.mjs --check eligibility.json store.json Actor-directory.json
//   node scripts/build_actors.mjs --write eligibility.json store.json Actor-directory.json
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const target = new URL('../data/actors.json', import.meta.url);
const owner = 'ultrathink-labs';
const startEvent = 'apify-actor-start';

// Describe the actual output and material limits. Listing titles, field names,
// prices, build numbers and observation dates must come from matching exports.
const descriptions = {
  'appstore-reviews-intelligence': [
    'Commerce', 'Sample Apple App Store reviews by country and flag complaints about crashes, billing and missing features.',
    ['iOS','app reviews','ratings','customer feedback','issue tracking'],
  ],
  'arxiv-ai-papers-digest': [
    'Research', 'Find arXiv preprints with authors, abstracts and any GitHub or Hugging Face links in the summary.',
    ['arXiv','papers with code','preprints','AI research','repositories'],
  ],
  'ats-direct-jobs-api': [
    'Business', 'Search company job boards by title or remote status and keep the original application links.',
    ['job postings','hiring','remote jobs','Greenhouse','Lever','Ashby'],
  ],
  'biotech-fda-catalyst-radar': [
    'Research', 'Track primary completion dates, sponsors and enrollment for industry-led Phase 3 studies on ClinicalTrials.gov.',
    ['clinical trials','biotech','phase III','trial calendar','drug development'],
  ],
  'defi-liquidation-radar': [
    'Markets', 'Compare debt, collateral and health factors for Morpho Blue positions or replay supplied snapshots.',
    ['DeFi','Morpho','liquidation risk','lending','collateral'],
  ],
  'deployer-reputation-heuristic': [
    'Markets', 'Group supplied token launch records by deployer and common funder. Check which clusters lack outcome labels.',
    ['token launches','deployer','shared funders','mint addresses','cluster analysis'],
  ],
  'eu-ctis-global-recalls-radar': [
    'Compliance', 'Search recall notices or EU clinical trial records. Match exact GTINs against French RappelConso notices.',
    ['product recalls','CPSC','US','RappelConso','FR France','GTIN','RASFF','CTIS'],
  ],
  'eu-einvoice-eudr-compliance-pro': [
    'Compliance', 'Check UBL or CII invoice totals, inspect EUDR GeoJSON boundaries or review public website compliance signals.',
    ['invoice validation','XRechnung','Factur-X','ZUGFeRD','EUDR','GeoJSON'],
  ],
  'eu-latam-kyb-company-registry': [
    'Compliance', 'Search public company records, trace French BODACC notices or validate a VAT number through VIES.',
    ['company registry','KYB','EU VAT','VIES','BODACC','FR France','GLEIF'],
  ],
  'eu-ted-procurement-tenders': [
    'Business', 'Find public procurement notices by buyer country, keyword and date. Review deadlines and source links.',
    ['EU procurement tenders','TED','UK Find a Tender','public contracts','procurement'],
  ],
  'federal-register-rules-monitor': [
    'Compliance', 'Track US regulatory publications by topic and document type with agency names, abstracts and source links.',
    ['Federal Register','proposed rules','regulations','executive orders','notices'],
  ],
  'github-repo-leads-velocity': [
    'Research', 'Compare public GitHub repositories by stars, forks, recent updates and average stars per day since creation.',
    ['GitHub','open source','repository search','stars per day','licenses'],
  ],
  'google-news-intelligence': [
    'Media', 'Group matching Google News articles across queries and retain the publisher, timestamp and search terms.',
    ['news search','Google News','headlines','RSS','media monitoring'],
  ],
  'hackernews-ai-trends-intel': [
    'Media', 'Rank sampled Hacker News stories by points per hour and open the original links and discussions.',
    ['Hacker News','Show HN','Ask HN','trending stories','discussion'],
  ],
  'internet-archive-wayback-intel': [
    'Media', 'Find Internet Archive collections or check public URLs for the nearest available Wayback capture and replay link.',
    ['Internet Archive','Wayback Machine','snapshot','archived pages','web history'],
  ],
  'kalshi-lip-intelligence': [
    'Markets', 'Compare Kalshi liquidity incentives with order book depth and fee classifications on both sides of a market.',
    ['Kalshi','prediction markets','liquidity incentives','order book','maker fees'],
  ],
  'onchain-proxy-upgrade-tracker': [
    'Markets', 'Trace proxy upgrades on Arbitrum and Plasma to transaction links, block numbers and log indexes.',
    ['smart contracts','proxy upgrades','Arbitrum','Plasma','Upgraded events'],
  ],
  'openfda-drug-device-recalls': [
    'Compliance', 'Look up FDA drug and medical device recalls or 510(k) decisions with dates and original records.',
    ['openFDA','drug recalls','device recalls','FDA enforcement','US','510(k)'],
  ],
  'podcast-leads-transcript-finder': [
    'Media', 'Find Apple Podcasts shows by topic and inspect recent RSS episodes for audio and published transcript links.',
    ['podcast search','Apple Podcasts','RSS','episodes','transcript links'],
  ],
  'sec-edgar-insider-clusters': [
    'Markets', 'Group SEC Form 4 non-derivative Code P purchases by issuer. Includes private purchases. Requires your organization and a real SEC contact email.',
    ['SEC Form 4','EDGAR insider clusters','insider trades','insider buying','Code P','issuer CIK','US'],
  ],
  'shopify-store-catalog-intel': [
    'Commerce', 'Compare variant prices, currencies and availability from public Shopify product catalogs.',
    ['Shopify catalog','product catalog','variant pricing','stock availability','ecommerce'],
  ],
  'spain-boe-china-modelscope-intel': [
    'Research', 'Search Spain’s official gazette by date or filter ModelScope listings by keyword and follow the source links.',
    ['Spain BOE','official gazette','ModelScope','AI models','China'],
  ],
  'steam-games-reviews-intel': [
    'Commerce', 'Compare Steam prices, discounts, player counts and publisher details for games in a selected market.',
    ['Steam','video games','game pricing','player counts','discounts'],
  ],
  'substack-newsletter-extractor': [
    'Media', 'Review posts in public Substack archives with author names, publication dates and available engagement counts.',
    ['Substack','newsletters','public posts','bylines','engagement'],
  ],
  'taiwan-semiconductor-monthly-revenue': [
    'Markets', 'Compare monthly and year-to-date TWSE revenue in thousands of TWD by company code or industry.',
    ['Taiwan revenue','TWSE','semiconductors','monthly sales','TWD'],
  ],
  'technical-seo-audit-pro': [
    'Business', 'Check page titles, headings, image descriptions, structured data and files that guide crawlers.',
    ['technical SEO','AI discovery','JSON-LD','robots.txt','llms.txt'],
  ],
  'tender-feed-normalizer': [
    'Business', 'Normalize tender records from CSV, JSON or OCDS. Flag duplicates, check deadlines and trace rejected rows.',
    ['tender data','procurement','OCDS','CSV cleanup','deduplication'],
  ],
  'us-uk-hts-tariff-duty-api': [
    'Commerce', 'Find candidate commodity codes and review US duty text, tariff notes and UK reference links.',
    ['HTS tariff','USITC','UK Trade Tariff','customs duties','commodity codes'],
  ],
  'website-contact-email-tech-extractor': [
    'Business', 'Audit public contact pages, email and phone link counts and CMS labels on your sites. Addresses are excluded.',
    ['website contacts','publisher metadata','CMS','MX records','website audit'],
  ],
};

const slugs = Object.keys(descriptions).sort();
function indexBy(rows,key) {
  assert.ok(Array.isArray(rows) && rows.length === slugs.length,'Expected one source record per Actor');
  const map = new Map(rows.map(row=>[row[key], row]));
  assert.equal(map.size, slugs.length,'Duplicate Actor in public metadata');
  return map;
}

function usd(value) {
  assert.ok(Number.isFinite(value) && value >= 0 && value * 1e6 <= Number.MAX_SAFE_INTEGER,'Expected a published nonnegative USD price');
  return value;
}

function pricing(policy,verified) {
  assert.equal(policy?.pricingModel,'PAY_PER_EVENT');
  const events = policy.pricingPerEvent.actorChargeEvents;
  const keys = Object.keys(events).filter(k=>k!==startEvent);
  assert.equal(keys.length,1,'Review new or missing billing events before publishing');
  const event = keys[0], primary = events[event];
  assert.equal(primary.isPrimaryEvent,true);
  assert.equal(primary.isOneTimeEvent,false);
  const hasStart = Object.hasOwn(events,startEvent);
  if(hasStart) {
    assert.equal(events[startEvent].isOneTimeEvent,true);
    assert.ok(!Object.hasOwn(events[startEvent],'eventTieredPricingUsd'),'Review variable start fees before publishing');
  }
  const start_usd = hasStart ? usd(events[startEvent].eventPriceUsd) : null;
  const tiered = Object.hasOwn(primary,'eventTieredPricingUsd');
  assert.notEqual(tiered,Object.hasOwn(primary,'eventPriceUsd'),'Expected either a tiered rate or a flat rate');
  const event_usd = usd(tiered ? primary.eventTieredPricingUsd?.FREE?.tieredEventPriceUsd : primary.eventPriceUsd);
  assert.deepEqual(verified,{...(hasStart?{[startEvent]:start_usd}:{}),[event]:event_usd},'Public rates do not match the reviewed directory');
  return {start_usd,event,event_usd,rate_basis:tiered?'FREE':'flat'};
}

export function buildCatalog(eligibility,store,directory) {
  const records = indexBy(eligibility,'actor'), listings = indexBy(store,'name');
  const reviewed = indexBy(directory.actors,'actor');
  const dates = new Set();
  const actors = slugs.map(slug=>{
    const name = owner+'/'+slug;
    const e=records.get(slug), s=listings.get(slug), d=reviewed.get(name);
    assert.ok(e && s && d,'Missing metadata for '+slug);
    assert.ok(e.ok===true && e.public===true && e.deprecated===false && e.permission==='LIMITED_PERMISSIONS',slug);
    assert.ok(e.status==='SUCCEEDED' && e.defaultBuild==='latest' && e.latest===e.id && e.id,slug);
    assert.ok(e.run_schema===true && e.dataset_schema===true,slug);
    assert.equal(s.username,owner);
    assert.equal(e.url,'https://apify.com/'+name);
    assert.equal(s.url,e.url);
    assert.equal(e.api,'https://api.apify.com/v2/acts/'+owner+'~'+slug);
    assert.equal(s.title,e.title);
    assert.equal(d.visible_pricing_matches_archive,true);
    assert.deepEqual([d.title,d.build,d.permission,d.store,d.openapi,d.verified_at],
      [e.title,e.build,e.permission,e.url,e.api+'/builds/default/openapi.json',e.inspected],slug);
    assert.deepEqual([d.required_fields,d.available_fields],[e.required,e.fields],slug);
    assert.match(e.inspected,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/);
    const day = e.inspected.slice(0,10);
    assert.equal(new Date(e.inspected).toISOString().slice(0,10),day);
    dates.add(day);
    const [category,summary,keywords]=descriptions[slug];
    return {slug,title:e.title,category,summary,required:e.required,inputs:e.fields,keywords,build:e.build,
      ...pricing(s.currentPricingInfo,d.free_plan_or_flat_usd_per_event)};
  });
  assert.equal(dates.size,1,'Supply observations from the same UTC day');
  const data={as_of:[...dates][0],actors};
  checkCatalog(data);
  return data;
}

function checkCatalog(data) {
  assert.deepEqual(Object.keys(data),['as_of','actors']);
  assert.match(data.as_of,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(data.as_of).toISOString().slice(0,10),data.as_of);
  assert.deepEqual(data.actors.map(a=>a.slug),slugs,'Unexpected or missing Actors');
  for(const row of data.actors) {
    assert.deepEqual(Object.keys(row),['slug','title','category','summary','required','inputs','keywords','build','start_usd','event','event_usd','rate_basis']);
    assert.deepEqual([row.category,row.summary,row.keywords],descriptions[row.slug]);
    assert.match(row.title,/^[^<>\x00-\x1f]{1,120}$/);
    assert.ok(row.title.trim().length>0);
    assert.match(row.build,/^\d+\.\d+\.\d+$/);
    for(const keys of [row.inputs,row.required]){
      assert.ok(Array.isArray(keys) && new Set(keys).size===keys.length);
      for(const key of keys) assert.match(key,/^[A-Za-z][A-Za-z0-9_]*$/);
    }
    assert.ok(row.inputs.length>0 && row.required.every(key=>row.inputs.includes(key)));
    assert.match(row.event,/^[a-z][a-z0-9-]+$/);
    assert.ok(['FREE','flat'].includes(row.rate_basis));
    if(row.start_usd!==null) usd(row.start_usd);
    usd(row.event_usd);
  }
}

async function main([mode='--check',...paths]) {
  assert.ok((mode==='--check' && !paths.length) || (['--check','--write'].includes(mode) && paths.length===3),
    'Use --check or supply --check/--write eligibility.json store.json Actor-directory.json');
  const read = async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
  const catalog = paths.length ? buildCatalog(...await Promise.all(paths.map(read))) : await read(target);
  checkCatalog(catalog);
  const json = JSON.stringify(catalog,null,2)+'\n';
  if(mode==='--write') await writeFile(target,json);
  else assert.equal((await readFile(target,'utf8')).replaceAll('\r\n','\n'),json,'Stale Actor catalog');
  console.log(catalog.actors.length+' public Actors checked for '+catalog.as_of+' UTC.');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) await main(process.argv.slice(2));
