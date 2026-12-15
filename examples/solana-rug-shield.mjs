#!/usr/bin/env node
// Token observations only. Missing provider data cannot establish safety.
import { demo, scan } from './demo.mjs';

const address = process.argv[2] || 'So11111111111111111111111111111111111111112';
const chain = process.argv[3] || (address.startsWith('0x') ? 'base' : 'solana');
await scan([address], async () => {
  const d = await demo('token-verdict', { address, chain });
  const normalize = value => chain === 'base' ? value?.toLowerCase() : value;
  if (d.chain !== chain || normalize(d.address) !== normalize(address)
      || !Array.isArray(d.hard_vetoes) || !Array.isArray(d.warnings)) {
    throw new Error('Incomplete or mismatched token record.');
  }
  return {
    chain, address, classification: d.verdict,
    warnings: d.warnings.join(', '),
    vetoes: d.hard_vetoes.join(', '),
    coverage: d.sources_checked.join(', '),
  };
});
