#!/usr/bin/env node
/**
 * Ultrathink Solana & Base Token Rug Shield (Zero dependencies, Node 18+)
 *
 * Usage:
 *   node examples/solana-rug-shield.mjs
 *   node examples/solana-rug-shield.mjs So11111111111111111111111111111111111111112 solana
 */

const BASE = process.env.ULTRATHINK_BASE_URL || 'https://api.eurocompliancestudio.com';
const DEMO_ADDRS = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  '0x4200000000000000000000000000000000000006',
].map((a) => a.toLowerCase()));

const address = process.argv[2] || 'So11111111111111111111111111111111111111112';
const chain = process.argv[3] || (address.startsWith('0x') ? 'base' : 'solana');
const isDemo = DEMO_ADDRS.has(address.toLowerCase()) && !process.env.ULTRATHINK_API_KEY && !process.env.X402_PAYMENT_SIGNATURE;
const path = isDemo ? '/v1/demo/token-verdict' : '/v1/x402/token-verdict';

const headers = { 'user-agent': 'ultrathink-example-rugshield/4.0' };
if (process.env.ULTRATHINK_API_KEY) headers['x-api-key'] = process.env.ULTRATHINK_API_KEY;
if (process.env.X402_PAYMENT_SIGNATURE) headers['payment-signature'] = process.env.X402_PAYMENT_SIGNATURE;

const t0 = performance.now();
const res = await fetch(`${BASE}${path}?address=${encodeURIComponent(address)}&chain=${encodeURIComponent(chain)}`, { headers });
const ms = Math.round(performance.now() - t0);
const payload = await res.json();

console.log(`Status: ${res.status} | Latency: ${ms}ms | Cache: ${res.headers.get('x-ultrathink-cache') || 'n/a'}`);
console.log(JSON.stringify(payload.data?.[0] || payload, null, 2));
