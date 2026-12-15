// SEC prices and shares can be fractional. Keep twelve decimal places in
// each factor, aggregate the products, then round the filing once to cents.
const FORM_SCALE = 10n**12n;
const USD_CENT = FORM_SCALE*FORM_SCALE/100n;
function invalidFiling() { throw new Error('SEC filing data unavailable or incomplete.'); }
function filingValue(block,name,optional=false) {
  const open = new RegExp('<'+name+'\\b','gi');
  const count = (block.match(open)||[]).length;
  if (!count && optional) return null;
  if (count!==1) invalidFiling();
  const field = block.match(new RegExp('<'+name+'\\s*>([\\s\\S]*?)</'+name+'\\s*>','i'))?.[1];
  if (!field || (field.match(/<value\b/gi)||[]).length!==1) invalidFiling();
  const value = field.match(/<value\s*>([^<]*)<\/value\s*>/i)?.[1]?.trim();
  return value || invalidFiling();
}
function filingNumber(block,name) {
  const raw = filingValue(block,name);
  if (!/^(?:\d{1,15}(?:\.\d{0,12})?|\.\d{1,12})$/.test(raw)) invalidFiling();
  const [whole,decimal=''] = raw.split('.');
  return BigInt(whole+decimal.padEnd(12,'0')) || invalidFiling();
}
export function tradeBlocks(xml,tag='nonDerivativeTransaction') {
  const opens = xml.match(new RegExp('<'+tag+'\\b','gi')) || [];
  const ends = xml.match(new RegExp('</'+tag+'\\s*>','gi')) || [];
  if (opens.length!==ends.length) invalidFiling();
  const blocks = [...xml.matchAll(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)</'+tag+'\\s*>','gi'))];
  if (blocks.length!==opens.length) invalidFiling();
  return blocks.map(([,block])=>{
    const codes = [...block.matchAll(/<transactionCode\s*>\s*([A-Z])\s*<\/transactionCode\s*>/gi)];
    if (codes.length!==1 || (block.match(/<transactionCode\b/gi)||[]).length!==1) invalidFiling();
    const code = codes[0][1].toUpperCase();
    const date = filingValue(block,'transactionDate',true);
    if (date!==null && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10)!==date)) invalidFiling();
    return {block,code,date};
  });
}

export function pricedTrade({block,code}) {
  const side = filingValue(block,'transactionAcquiredDisposedCode',true);
  if (side!==null && side!==(code==='P'?'A':'D')) invalidFiling();
  const quantity = filingNumber(block,'transactionShares');
  const price = filingNumber(block,'transactionPricePerShare');
  return {quantity,price,value:quantity*price};
}

export function dollars(amount) {
  const cents = (amount+USD_CENT/2n)/USD_CENT;
  if (cents>BigInt(Number.MAX_SAFE_INTEGER)) invalidFiling();
  return Number(cents)/100;
}
export const units = value => Number(value)/Number(FORM_SCALE);

export function transactionTotals(xml) {
  let shares=0n, amount=0n;
  const dates=new Set();
  for (const trade of tradeBlocks(xml)) {
    if (trade.code!=='P') continue;
    const {quantity,value}=pricedTrade(trade);
    shares+=quantity;
    amount+=value;
    if (trade.date) dates.add(trade.date);
  }
  if (!shares) return null;
  if (shares>BigInt(Number.MAX_SAFE_INTEGER)*FORM_SCALE) invalidFiling();
  const divisor = shares*FORM_SCALE;
  return {transaction_date:dates.size===1 ? [...dates][0] : '', transaction_dates:[...dates].sort(),
    transaction_code:'P', shares_bought:units(shares), total_usd:dollars(amount),
    price_per_share_usd:Number((amount*100n+divisor/2n)/divisor)/100};
}
