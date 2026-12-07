#!/usr/bin/env node
// Checks this machine can run OpenWick and which free data sources it can reach, through the proxy
// set in Settings → Network (or HTTPS_PROXY). Settings → Network → Test connection runs the same checks.
// Exit code 0 = ready (crypto + at least one stock source work), 1 = something needs fixing.
import { installProxy, proxyNote } from '../lib/proxy.js';
import { probeAll } from '../lib/providers.js';

installProxy();

const major = Number(process.versions.node.split('.')[0]);
const lines = [];
let ok = true;
lines.push(`Node.js ${process.version} on ${process.platform} (${process.arch})  ${major >= 18 ? 'OK' : 'TOO OLD: install Node 18 or newer from https://nodejs.org'}`);
if (major < 18) ok = false;
if (proxyNote()) lines.push(proxyNote());

const res = await probeAll();
const w = Math.max(...res.map((r) => r.source.length)), w2 = Math.max(...res.map((r) => r.what.length));
for (const r of res) lines.push(`${r.ok ? 'OK  ' : 'FAIL'}  ${r.source.padEnd(w)}  ${r.what.padEnd(w2)}  ${r.ok ? `${r.ms} ms` : r.error}`);
const by = Object.fromEntries(res.map((r) => [r.key, r]));
const crypto = by.binance.ok || by.coinbase.ok || by.kraken.ok;
if (!crypto) { ok = false; lines.push('No crypto source reachable. Check your internet connection, firewall or proxy.'); }
if (!by.yahoo.ok) lines.push('Yahoo is busy or rate limiting you, so stocks and indices may not load for a few minutes. Crypto still works.');
if (!by.binance.ok && crypto) lines.push('Binance is blocked from your location; crypto charts use Coinbase and Kraken automatically.');

console.log(`\nOpenWick doctor\n${'-'.repeat(40)}\n${lines.join('\n')}\n\n${ok ? 'READY: run "node scripts/launch.js"' : 'NOT READY: fix the FAIL lines above'}\n`);
process.exit(ok ? 0 : 1);
