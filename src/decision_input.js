import { assertSafePublicHttpUrl, hasAsciiControl } from './utils.js';
import { tokenTarget } from './engines_agent_desk.js';
import { normalizeVat, KybInvalidInput, registryTarget } from './engines_global.js';

// One canonical request for access checks, execution and cache identity.
// Never combine duplicate selectors, even if one name is a legacy alias.
const chainNames = new Map(Object.entries({sol:'solana',8453:'base',eth:'ethereum',1:'ethereum',42161:'arbitrum',137:'polygon',56:'bsc'}));
const aliases = {
  'prediction-edge': { q:'query', marketId:'market_id' },
  'company-compliance-dd': { query:'q', company:'q', domain:'url', vat:'vat_number', vatCountry:'vat_country', vatNumber:'vat_number' },
  'token-verdict': { mint:'address' },
  'web-extract': { maxChars:'max_chars' },
  'equity-dd': { transactionType:'transaction_type', formType:'form_type' },
  'insider-trades': { transactionType:'transaction_type', formType:'form_type' },
};
const invalid = error => ({error});
export function decisionInput(spec, input, mode) {
  const tool = spec.path.split('/').pop();
  const names = aliases[tool];
  const args = Object.create(null);
  const demo = mode === 'demo';
  const mcp = mode === 'mcp';
  if (mcp && (!input || Array.isArray(input) || typeof input !== 'object')) return invalid('Supply a JSON object of tool arguments.');
  for (const [field, raw] of mcp ? Object.entries(input) : input) {
    const key = Object.hasOwn(names,field) ? names[field] : field;
    if (!Object.hasOwn(spec.inputSchema,key)) return invalid('Unsupported parameter. Check the input schema for this route.');
    if (Object.hasOwn(args,key)) return invalid('Supply each parameter once, using a single spelling.');
    const rule = spec.inputSchema[key];
    if (rule.type === 'integer') {
      const lo = rule.minimum ?? 500;
      const hi = key === 'max_chars' && demo ? 12000 : rule.maximum;
      if ((mcp ? !Number.isSafeInteger(raw) : !/^[1-9]\d*$/.test(raw)) || +raw < lo || +raw > hi) {
        return invalid(`${key} must be an integer from ${lo} to ${hi}.`);
      }
      args[key] = +raw;
      continue;
    }
    if (typeof raw !== 'string' || !raw.trim() || hasAsciiControl(raw)) return invalid(`Provide a nonempty string for ${key}.`);
    const value = raw.trim();
    args[key] = ['country','vat_country','form_type','ticker'].includes(key) ? value.toUpperCase()
      : ['transaction_type','chain'].includes(key) ? value.toLowerCase() : value;
    if (key === 'chain') args.chain = chainNames.get(args.chain) ?? args.chain;
    if (rule.enum && key !== 'country' && !rule.enum.includes(args[key])) return invalid(`Use ${key} from ${rule.enum.join(', ')}.`);
  }
  // Bare GET is a public price challenge. An execution must identify a target.
  if (mode === 'quote' && !Object.keys(args).length) return {args};
  if (args.url) {
    try { assertSafePublicHttpUrl(args.url); }
    catch { return invalid('Target URL must be a public HTTP or HTTPS site.'); }
  }
  if (spec.inputSchema.ticker) {
    if (demo || mcp) args.ticker ||= 'NVDA';
    if (!args.ticker) return invalid('Specify ticker or CIK in ticker for SEC requests.');
    if (!/^[A-Z0-9]+(?:[.-][A-Z0-9]+)*$/.test(args.ticker) || args.ticker.length > 20 || /^0+(?:-USD)?$|^\d{11,}$/.test(args.ticker)) {
      return invalid('Provide a US ticker or CIK.');
    }
    args.limit ??= spec.inputSchema.limit.default;
  } else if (tool === 'prediction-edge') {
    if (args.slug && args.market_id) return invalid('Specify only one market ID or slug.');
    if (demo && !args.slug && !args.market_id) args.query ||= 'bitcoin';
  } else if (tool === 'token-verdict') {
    if (demo && !args.chain) args.address ||= 'So11111111111111111111111111111111111111112';
    if (!args.address) return invalid('Provide a token address.');
    const {error} = tokenTarget(args.chain,args.address);
    if (error) return invalid(error);
  } else if (tool === 'web-extract') {
    if (demo) args.url ||= 'https://eurocompliancestudio.com';
    if (!args.url) return invalid('Provide a public URL.');
    args.max_chars ??= demo ? 6000 : 12000;
  } else {
    if (args.vat_country && !args.vat_number) return invalid('Provide vat_number with vat_country.');
    if (demo && !args.url && !args.vat_number) args.q ||= 'mistral';
    if (!args.q && !args.url && !args.vat_number) return invalid('Provide a company name, public website or VAT number.');
    if (!args.vat_number) args.country ||= 'FR';
    if (!args.vat_number && !spec.inputSchema.country.enum.includes(args.country)) return invalid('Use a supported registry country or GLOBAL.');
    try {
      if (args.q && !args.vat_number) registryTarget(args.country,args.q);
      // A missing issuer is not the same as a French VAT number. Validate the
      // input before returning an unsigned challenge or consulting a cache.
      if (args.vat_number) normalizeVat({country:args.country,vatCountry:args.vat_country,vatNumber:args.vat_number});
    } catch (err) {
      if (err instanceof KybInvalidInput) return invalid(err.message);
      throw err;
    }
  }
  return {args};
}

export function decisionKey(spec,args) {
  if (args.vat_number || (args.url && /[?#@]/.test(args.url))) return '';
  return JSON.stringify([spec.inputSchema.ticker ? 'paid-sec-452' : spec.path.endsWith('/company-compliance-dd') ? 'paid-site-452' : 'paid',spec.path,Object.keys(args).sort().map(k => [k,args[k]])]);
}

// Preserve the route and field names without reflecting VAT IDs or private URLs.
export function upgradeDetails(origin,spec,args) {
  const path = origin + spec.path;
  return {
    x402_endpoint:path,
    ...(args.vat_number || args.url || args.q ? {} : {request_url:path + '?' + new URLSearchParams(args)}),
    request_fields:Object.keys(args),
    next_step:'GET the x402 endpoint with your original arguments to review the price. Only send a payment signature after approval.',
  };
}
