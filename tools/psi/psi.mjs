#!/usr/bin/env node
// Local reproduction of Google PageSpeed Insights (lab + field data).
//
//   node tools/psi/psi.mjs [--runs 3] [--desktop] [--pages all|home,kitchen,...]
//                          [--base https://aggelopouloscarpentry.com] [--compare-psi]
//                          [--cpu 4] [--chrome <path>] [--no-field] [--no-save] [--no-warmup]
//                          [--reuse-chrome] [--chrome-flags "--flag1 --flag2"]
//
// Lab:   Lighthouse 13.6.0 (same as PSI), default PSI settings: simulated throttling (Lantern),
//        mobile = Moto G Power 412x823 @1.75, Slow 4G (150 ms RTT, 1.6 Mbps, CPU x4);
//        desktop = 1350x940 @1, 40 ms RTT, 10 Mbps, CPU x1. Categories perf/a11y/bp/seo.
// Field: CrUX API (records:queryRecord), p75 for origin + URL, PHONE/DESKTOP (env CRUX_API_KEY).
// Keys are read from env only and are never printed or saved.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as chromeLauncher from 'chrome-launcher';
import puppeteer from 'puppeteer-core';
import lighthouse from 'lighthouse';
import * as LHC from 'lighthouse/core/config/constants.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const PAGES = {
  home: '/',
  kitchen: '/έπιπλα-κουζίνας/',
  wardrobe: '/έπιπλα-υπνοδωμάτιου/',
  bath: '/έπιπλα-μπάνιου/',
  doors: '/πόρτες-και-κουφώματα/',
  special: '/ειδικές-κατασκευές/',
  contact: '/επικοινωνία/',
};

// ---------- args ----------
function parseArgs(argv) {
  const a = {runs: 3, desktop: false, pages: 'all', base: 'https://aggelopouloscarpentry.com',
    comparePsi: false, cpu: null, chrome: process.env.CHROME_PATH || null, field: true, save: true, warmup: true, freshChrome: true, chromeFlags: []};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => argv[++i];
    if (k === '--runs') a.runs = Math.max(1, parseInt(next(), 10) || 3);
    else if (k === '--desktop') a.desktop = true;
    else if (k === '--mobile') a.desktop = false;
    else if (k === '--pages') a.pages = next();
    else if (k === '--base') a.base = next().replace(/\/+$/, '');
    else if (k === '--compare-psi') a.comparePsi = true;
    else if (k === '--cpu') a.cpu = parseFloat(next());
    else if (k === '--chrome') a.chrome = next();
    else if (k === '--no-field') a.field = false;
    else if (k === '--no-save') a.save = false;
    else if (k === '--no-warmup') a.warmup = false;
    else if (k === '--reuse-chrome') a.freshChrome = false;
    else if (k === '--chrome-flags') a.chromeFlags = next().split(/\s+/).filter(Boolean);
    else if (k === '-h' || k === '--help') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n'));
      process.exit(0);
    } else { console.error(`Unknown argument: ${k}`); process.exit(2); }
  }
  return a;
}
const args = parseArgs(process.argv.slice(2));
const MODE = args.desktop ? 'desktop' : 'mobile';

const pageKeys = args.pages === 'all' ? Object.keys(PAGES) : args.pages.split(',').map(s => s.trim()).filter(Boolean);
for (const k of pageKeys) if (!PAGES[k]) { console.error(`Unknown page "${k}". Known: ${Object.keys(PAGES).join(', ')}`); process.exit(2); }
// new URL() percent-encodes the Greek path exactly like a browser address bar does.
const urlFor = k => new URL(PAGES[k], args.base + '/').href;

// ---------- helpers ----------
const pad = n => String(n).padStart(2, '0');
const now = () => new Date();
const localStamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const dateDir = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const sec = ms => ms == null ? '-' : `${(ms / 1000).toFixed(1)} s`;
const msf = ms => ms == null ? '-' : `${Math.round(ms)} ms`;
const score = s => s == null ? '-' : String(Math.round(s * 100));

function findChrome() {
  if (args.chrome && fs.existsSync(args.chrome)) return args.chrome;
  try {
    const inst = chromeLauncher.Launcher.getInstallations();
    if (inst.length) return inst[0];
  } catch { /* none found */ }
  if (fs.existsSync(EDGE)) return EDGE;
  throw new Error('No Chrome/Edge found. Pass --chrome <path> or set CHROME_PATH.');
}

function buildConfig() {
  // Start from Lighthouse's own defaults (= what PSI runs) and only restrict categories.
  const settings = args.desktop ? {
    formFactor: 'desktop',
    screenEmulation: LHC.screenEmulationMetrics.desktop,
    emulatedUserAgent: LHC.userAgents.desktop,
    throttling: {...LHC.throttling.desktopDense4G},
  } : {
    formFactor: 'mobile',
    screenEmulation: LHC.screenEmulationMetrics.mobile,
    emulatedUserAgent: LHC.userAgents.mobile,
    throttling: {...LHC.throttling.mobileSlow4G},
  };
  if (args.cpu) settings.throttling.cpuSlowdownMultiplier = args.cpu;
  return {
    extends: 'lighthouse:default',
    settings: {
      ...settings,
      throttlingMethod: 'simulate',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      locale: 'en-US',
    },
  };
}

async function pageHash(url) {
  try {
    const r = await fetch(url, {headers: {'cache-control': 'no-cache'}});
    // Cloudflare email obfuscation re-randomises these tokens on every response; strip them so the
    // hash only changes when the page itself changes (i.e. a new deploy).
    const t = (await r.text()).replace(/email-protection#[0-9a-f]+/g, '').replace(/data-cfemail="[0-9a-f]+"/g, '');
    return crypto.createHash('sha256').update(t).digest('hex').slice(0, 10);
  } catch { return 'n/a'; }
}

// Every run gets a brand-new Chrome with a fresh temp profile, like PSI. Measured on 2026-12-01:
// reusing one Chrome for several runs (--reuse-chrome) made kitchen LCP drop from ~4.0 s to 1.5 s
// (warm sockets/alt-svc/font state survive Lighthouse's cache clear) -> unrealistically optimistic.
// The `internal=1` cookie is set as a REAL cookie through CDP: the site checks document.cookie,
// which an extraHeaders "Cookie" header would not populate. Lighthouse's storage reset does not
// clear cookies (clearStorageTypes has no "cookies"), so it survives into every run.
let shared = null;
async function getChrome(chromePath, host) {
  if (shared && !args.freshChrome) return shared;
  const chrome = await chromeLauncher.launch({
    chromePath,
    chromeFlags: ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', ...args.chromeFlags],
  });
  const browser = await puppeteer.connect({browserURL: `http://127.0.0.1:${chrome.port}`, defaultViewport: null});
  const page = (await browser.pages())[0] || await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Network.setCookie', {name: 'internal', value: '1', domain: host, path: '/',
    secure: true, sameSite: 'Lax', expires: Math.floor(Date.now() / 1000) + 3600});
  await cdp.detach();
  await browser.disconnect();
  shared = {chrome};
  return shared;
}
async function closeChrome() {
  try { shared?.chrome.kill(); } catch { /* ignore */ }
  shared = null;
}

async function runOnce(url, chromePath) {
  const {chrome} = await getChrome(chromePath, new URL(url).hostname);
  try {
    const startedAt = now();
    const res = await lighthouse(url, {port: chrome.port, output: ['html'], logLevel: 'error'}, buildConfig());
    if (!res || !res.lhr) throw new Error('Lighthouse returned no result');
    if (res.lhr.runtimeError) throw new Error(`${res.lhr.runtimeError.code}: ${res.lhr.runtimeError.message}`);
    return {lhr: res.lhr, html: Array.isArray(res.report) ? res.report[0] : res.report, startedAt};
  } catch (e) {
    await closeChrome();
    throw e;
  } finally {
    if (args.freshChrome) await closeChrome();
  }
}

// ---------- extraction ----------
function findInDetails(details, pred, out = []) {
  if (!details || typeof details !== 'object') return out;
  if (pred(details)) out.push(details);
  for (const v of Object.values(details)) {
    if (Array.isArray(v)) v.forEach(x => findInDetails(x, pred, out));
    else if (v && typeof v === 'object') findInDetails(v, pred, out);
  }
  return out;
}

function extract(lhr) {
  const A = lhr.audits;
  const num = id => A[id]?.numericValue ?? null;
  const cats = lhr.categories;
  const lcpAudit = A['lcp-breakdown-insight'];
  const node = findInDetails(lcpAudit?.details, d => d.type === 'node')[0];
  const phases = {};
  for (const it of findInDetails(lcpAudit?.details, d => typeof d.subpart === 'string')) phases[it.subpart] = it.duration;

  const perfIds = new Set(cats.performance.auditRefs.map(r => r.id));
  const opps = [];
  for (const id of perfIds) {
    const a = A[id];
    if (!a || a.score === null || a.score >= 0.9 || a.scoreDisplayMode === 'informative' && !a.metricSavings) continue;
    const ms = a.metricSavings || {};
    const lcp = ms.LCP || 0, fcp = ms.FCP || 0, tbt = ms.TBT || 0, cls = ms.CLS || 0;
    const overall = a.details?.overallSavingsMs || 0;
    const bytes = a.details?.overallSavingsBytes || 0;
    const rank = Math.max(lcp, fcp, overall) + tbt + cls * 10000;
    if (rank <= 0 && bytes <= 0) continue;
    const parts = [];
    if (lcp) parts.push(`LCP -${Math.round(lcp)}ms`);
    if (fcp) parts.push(`FCP -${Math.round(fcp)}ms`);
    if (tbt) parts.push(`TBT -${Math.round(tbt)}ms`);
    if (cls) parts.push(`CLS -${cls.toFixed(3)}`);
    if (!lcp && !fcp && overall) parts.push(`~${Math.round(overall)}ms`);
    if (bytes) parts.push(`${Math.round(bytes / 1024)} KiB`);
    opps.push({id, title: a.title, savings: parts.join(', '), rank: rank + bytes / 1e6});
  }
  opps.sort((x, y) => y.rank - x.rank);

  return {
    perf: cats.performance.score, a11y: cats.accessibility?.score, bp: cats['best-practices']?.score, seo: cats.seo?.score,
    fcp: num('first-contentful-paint'), lcp: num('largest-contentful-paint'), tbt: num('total-blocking-time'),
    cls: num('cumulative-layout-shift'), si: num('speed-index'),
    lcpElement: node ? (node.nodeLabel || node.snippet || node.selector) : null,
    lcpSnippet: node?.snippet || null,
    phases,
    opps: opps.slice(0, 3),
    benchmarkIndex: lhr.environment?.benchmarkIndex,
    lhVersion: lhr.lighthouseVersion,
    hostUA: lhr.environment?.hostUserAgent,
  };
}

function medianRun(runs) {
  // PSI guidance: run several times, report the median. We sort by performance score
  // (ties broken by LCP) and take the middle run; the HTML/JSON saved is that exact run.
  const sorted = [...runs].sort((a, b) => (a.m.perf - b.m.perf) || (b.m.lcp - a.m.lcp));
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

// ---------- field data (CrUX) ----------
const CRUX_THRESH = {
  largest_contentful_paint: ['LCP', 2500, 4000, v => sec(v)],
  interaction_to_next_paint: ['INP', 200, 500, v => msf(v)],
  cumulative_layout_shift: ['CLS', 0.1, 0.25, v => Number(v).toFixed(2)],
  first_contentful_paint: ['FCP', 1800, 3000, v => sec(v)],
  experimental_time_to_first_byte: ['TTFB', 800, 1800, v => sec(v)],
  time_to_first_byte: ['TTFB', 800, 1800, v => sec(v)],
};
const rating = (v, g, p) => v <= g ? 'good' : v <= p ? 'NI' : 'poor';

async function cruxQuery(body) {
  const r = await fetch('https://chromeuxreport.googleapis.com/v1/records:queryRecord', {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-goog-api-key': process.env.CRUX_API_KEY},
    body: JSON.stringify(body),
  });
  if (r.status === 404) return {none: true};
  if (!r.ok) return {error: `HTTP ${r.status}`};
  return r.json();
}

function formatCrux(rec) {
  if (rec.none) return '  (no CrUX data: not enough real-user traffic for this key)';
  if (rec.error) return `  (CrUX error ${rec.error})`;
  const lines = [];
  const metrics = rec.record?.metrics || {};
  for (const [key, [label, g, p, fmt]] of Object.entries(CRUX_THRESH)) {
    const m = metrics[key];
    if (!m) continue;
    const p75 = Number(m.percentiles?.p75);
    const d = (m.histogram || []).map(h => Math.round((h.density || 0) * 100));
    lines.push(`  ${label.padEnd(5)} p75 ${String(fmt(p75)).padStart(8)}  [${rating(p75, g, p)}]  good ${d[0] ?? '-'}% / NI ${d[1] ?? '-'}% / poor ${d[2] ?? '-'}%`);
  }
  const cp = rec.record?.collectionPeriod;
  if (cp) lines.push(`  period ${cp.firstDate.year}-${pad(cp.firstDate.month)}-${pad(cp.firstDate.day)} .. ${cp.lastDate.year}-${pad(cp.lastDate.month)}-${pad(cp.lastDate.day)} (28-day window)`);
  return lines.join('\n') || '  (no metrics)';
}

async function fieldData(urls) {
  if (!process.env.CRUX_API_KEY) {
    console.log('\nField data (CrUX): skipped. Set env var CRUX_API_KEY (see tools/psi/README.md) to see real-user p75 like PSI.');
    return '';
  }
  let out = '\n## Field data (CrUX, p75, 28 days)\n';
  const factors = args.desktop ? ['DESKTOP'] : ['PHONE'];
  for (const ff of factors) {
    const targets = [['origin', {origin: args.base}], ...urls.map(([k, u]) => [k, {url: u}])];
    for (const [label, q] of targets) {
      const rec = await cruxQuery({...q, formFactor: ff});
      const txt = `\n[${ff}] ${label}${label === 'origin' ? ` ${args.base}` : ''}\n${formatCrux(rec)}`;
      console.log(txt);
      out += '```' + txt + '\n```\n';
    }
  }
  return out;
}

// ---------- real PSI API (optional) ----------
async function realPsi(url) {
  const qs = new URLSearchParams({url, strategy: MODE});
  for (const c of ['performance', 'accessibility', 'best-practices', 'seo']) qs.append('category', c);
  const headers = process.env.PSI_API_KEY ? {'x-goog-api-key': process.env.PSI_API_KEY} : {};
  const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs}`, {headers});
  if (!r.ok) return {error: `HTTP ${r.status}${r.status === 429 ? ' (quota: set PSI_API_KEY)' : ''}`};
  const j = await r.json();
  return {m: extract(j.lighthouseResult), at: localStamp(now())};
}

// PSI's CPU is slower than a modern desktop. Lighthouse multiplies observed main-thread time by
// cpuSlowdownMultiplier, so a faster host => lower TBT/LCP. Suggest a calibrated multiplier.
function calibrationHint(localBench, psiBench) {
  if (!localBench || !psiBench) return '';
  const base = args.desktop ? 1 : 4;
  return `    CPU calibration: local benchmarkIndex ${Math.round(localBench)} vs PSI ${Math.round(psiBench)} -> try --cpu ${(base * localBench / psiBench).toFixed(1)}`;
}

// ---------- printing ----------
function printPage(key, url, runs, med, psi) {
  const m = med.m;
  console.log(`\n=== ${key} (${MODE}) ${decodeURI(url)}`);
  console.log(`    runs: ${runs.map(r => `${score(r.m.perf)} @ ${localStamp(r.startedAt).slice(11)}`).join(' | ')}  -> median ${score(m.perf)}  (html sha ${med.hash})`);
  const row = x => ({Perf: score(x.perf), A11y: score(x.a11y), BP: score(x.bp), SEO: score(x.seo),
    FCP: sec(x.fcp), LCP: sec(x.lcp), TBT: msf(x.tbt), CLS: x.cls == null ? '-' : x.cls.toFixed(3), SI: sec(x.si)});
  const table = {local: row(m)};
  if (psi?.m) table['PSI API'] = row(psi.m);
  else if (psi?.error) table['PSI API'] = {Perf: psi.error};
  console.table(table);
  console.log(`    LCP element: ${m.lcpElement ?? '-'}`);
  const p = m.phases;
  if (Object.keys(p).length) {
    console.log(`    LCP phases (observed trace, as PSI shows them): TTFB ${msf(p.timeToFirstByte)} | load delay ${msf(p.resourceLoadDelay)} | load time ${msf(p.resourceLoadDuration)} | render delay ${msf(p.elementRenderDelay)}`);
  }
  m.opps.forEach((o, i) => console.log(`    ${i + 1}. ${o.title}  (${o.savings})`));
  if (psi?.m) console.log(calibrationHint(m.benchmarkIndex, psi.m.benchmarkIndex));
}

function mdPage(key, url, runs, med, psi) {
  const m = med.m, p = m.phases;
  let s = `\n### ${key} — ${MODE}\n\n${decodeURI(url)}\n\n`;
  s += `Runs (perf @ local time): ${runs.map(r => `${score(r.m.perf)} @ ${localStamp(r.startedAt)}`).join(', ')}. Median run saved. HTML sha256: \`${med.hash}\`.\n\n`;
  s += '| | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | SI |\n|---|---|---|---|---|---|---|---|---|---|\n';
  const r = (n, x) => `| ${n} | ${score(x.perf)} | ${score(x.a11y)} | ${score(x.bp)} | ${score(x.seo)} | ${sec(x.fcp)} | ${sec(x.lcp)} | ${msf(x.tbt)} | ${x.cls?.toFixed(3) ?? '-'} | ${sec(x.si)} |\n`;
  s += r('local median', m);
  if (psi?.m) s += r(`PSI API (${psi.at})`, psi.m);
  s += `\n- LCP element: \`${(m.lcpElement || '-').replace(/`/g, "'")}\`\n`;
  if (Object.keys(p).length) s += `- LCP phases: TTFB ${msf(p.timeToFirstByte)}, load delay ${msf(p.resourceLoadDelay)}, load time ${msf(p.resourceLoadDuration)}, render delay ${msf(p.elementRenderDelay)}\n`;
  m.opps.forEach((o, i) => { s += `- Opportunity ${i + 1}: ${o.title} (${o.savings})\n`; });
  return s;
}

// ---------- main ----------
async function main() {
  const chromePath = findChrome();
  const t0 = now();
  const outDir = path.join(HERE, 'reports', dateDir(t0));
  if (args.save) fs.mkdirSync(outDir, {recursive: true});
  const cfg = buildConfig().settings;
  console.log(`PSI-local | Lighthouse 13.6.0 | ${MODE} | ${cfg.throttling.rttMs} ms RTT, ${(cfg.throttling.throughputKbps / 1024).toFixed(1)} Mbps, CPU x${cfg.throttling.cpuSlowdownMultiplier} (simulated) | runs ${args.runs}`);
  console.log(`Browser: ${chromePath}`);
  console.log(`Started: ${localStamp(t0)}`);

  if (args.warmup) {
    // One discarded run: the first Chrome start on a cold machine (disk cache, JIT) inflates
    // main-thread time a lot (seen: TBT 2.6 s cold vs 0.3 s warm). PSI's workers are always warm.
    process.stdout.write('  warm-up run (discarded) ... ');
    try { await runOnce(urlFor(pageKeys[0]), chromePath); console.log('ok'); } catch (e) { console.log(`skipped (${e.message})`); }
  }

  let md = `\n## Run ${localStamp(t0)} — ${MODE}, ${args.runs} runs/page\n\nBrowser: \`${chromePath}\`\n`;
  const urls = [];
  for (const key of pageKeys) {
    const url = urlFor(key);
    urls.push([key, url]);
    const runs = [];
    for (let i = 0; i < args.runs; i++) {
      process.stdout.write(`  ${key} run ${i + 1}/${args.runs} ... `);
      try {
        const hash = await pageHash(url);
        const r = await runOnce(url, chromePath);
        r.m = extract(r.lhr); r.hash = hash;
        runs.push(r);
        console.log(`perf ${score(r.m.perf)}  LCP ${sec(r.m.lcp)}  TBT ${msf(r.m.tbt)}  (${localStamp(r.startedAt).slice(11)}, html ${hash}, benchmarkIndex ${Math.round(r.m.benchmarkIndex)})`);
      } catch (e) {
        console.log(`FAILED: ${e.message}`);
      }
    }
    if (!runs.length) { md += `\n### ${key}: all runs failed\n`; continue; }
    const med = medianRun(runs);
    const psi = args.comparePsi ? await realPsi(url) : null;
    printPage(key, url, runs, med, psi);
    md += mdPage(key, url, runs, med, psi);
    if (args.save) {
      fs.writeFileSync(path.join(outDir, `${key}-${MODE}.json`), JSON.stringify(med.lhr));
      fs.writeFileSync(path.join(outDir, `${key}-${MODE}.html`), med.html);
    }
  }

  await closeChrome();
  if (args.field) md += await fieldData(urls);
  md += `\nFinished: ${localStamp(now())}\n`;
  if (args.save) {
    const sumPath = path.join(outDir, 'summary.md');
    if (!fs.existsSync(sumPath)) fs.writeFileSync(sumPath, `# PSI-local summary ${dateDir(t0)}\n`);
    fs.appendFileSync(sumPath, md);
    console.log(`\nSaved: ${outDir}`);
  }
}

main().catch(async e => { await closeChrome(); console.error(e?.stack || e); process.exit(1); });
