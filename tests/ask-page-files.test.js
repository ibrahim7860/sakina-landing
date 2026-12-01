'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// ---------------------------------------------------------------------
// Section 2c P3: the static files of their page (a/).
//   14  a/catalog.json is byte-identical to the app's generated file
//       (flutter tool/ask_page/catalog.json, sha256 below) and covers every
//       reachable du‘ā and all 99 Names with no empty field.
//   2   the page is noindex, no-referrer; the key reaches no title/script.
//   5   (decision) no analytics script on the page.
//   1   (decision) the shared preview: og/twitter meta + a 1200x630 og.png.
//   17  /get/ is byte-unchanged (sha256 at 6eaa3b7).
// ---------------------------------------------------------------------

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// The app repo's generator output (feat/ask-others-ui 9ed9c771,
// GEN_ASK_CATALOG=1). Copy the file, then update this hash in the same
// commit; the app's drift test pins the other side.
const CATALOG_SHA256 = '51a89562906fd33545c9b8f4193bab4d2aeaebcfc896ef494cf8a4436b6145ee';
// Every id Send can carry: the 11 distinct tile defaults + general-3 +
// grief-1 + grief-3 (illness-1 is the ill tile's default).
const REACHABLE = [
  'anxiety-1', 'anxiety-5', 'family-1', 'family-3', 'general-3', 'grief-1', 'grief-3',
  'illness-1', 'loneliness-3', 'parenting-1', 'parenting-2', 'work-1', 'work-2'
];
const GET_SHA256 = 'bd5cde722f9da46ea831476931d622ac528602d04d03135a61bbd9a4d1e11680';

const page = () => read('a/index.html').toString('utf8');

// ── 14 the content file ───────────────────────────────────────────────

test('14: a/catalog.json is byte-identical to the app’s generated file', () => {
  assert.equal(sha(read('a/catalog.json')), CATALOG_SHA256);
});

test('14: 99 Names keyed 1–99 and every reachable du‘ā, no empty field', () => {
  const c = JSON.parse(read('a/catalog.json').toString('utf8'));
  assert.equal(c.version, 1);
  assert.deepEqual(Object.keys(c.names), Array.from({ length: 99 }, (_, i) => String(i + 1)));
  for (const [id, n] of Object.entries(c.names)) {
    assert.deepEqual(Object.keys(n).sort(), ['ar', 'tr'], id);
    assert.ok(n.ar.trim() && n.tr.trim(), id);
  }
  assert.deepEqual(Object.keys(c.duas).sort(), REACHABLE);
  for (const [id, d] of Object.entries(c.duas)) {
    assert.deepEqual(Object.keys(d).sort(), ['ar_lines', 'en', 'source', 'tr'], id);
    assert.ok(Array.isArray(d.ar_lines) && d.ar_lines.length > 0, id);
    for (const l of d.ar_lines) assert.ok(l.trim(), id);
    for (const f of ['tr', 'en', 'source']) assert.ok(d[f].trim(), `${id}.${f}`);
  }
  assert.equal(c.duas['illness-1'].source, 'The Prophet’s du‘ā ﷺ · Bukhārī 5675');
  assert.equal(c.duas['illness-1'].ar_lines.length, 4);
});

// ── 2 / 5 the page head and scripts ───────────────────────────────────

test('2: noindex,nofollow and no-referrer; a fixed title', () => {
  const html = page();
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /<title>Please make du‘ā<\/title>/);
});

test('2: the key is read from the fragment only; config is injected, never from the query string', () => {
  const html = page();
  assert.match(html, /hash: window\.location\.hash/);
  // Founder decision 2026-12-01 (SIMFIX B3): the key stays in the fragment
  // so a reload stays open; nothing rewrites the address bar.
  assert.doesNotMatch(html, /replaceState|pushState|clearHash/);
  assert.doesNotMatch(html, /location\.search\)?\s*[.;]?\s*(get|URLSearchParams)/);
  assert.doesNotMatch(html, /URLSearchParams|searchParams/);
  assert.match(html, /window\.SAKINA_ASK_CONFIG/);
});

test('1: a second link opened in the same tab (/a/ → /a/#key2, a fragment-only navigation) reloads and reads its own key', () => {
  const html = page();
  assert.match(html, /window\.addEventListener\('hashchange', function \(\) \{\s*if \(window\.location\.hash\.length > 1\) window\.location\.reload\(\);\s*\}\);/);
});

test('5: no analytics or third-party script; only our own files', () => {
  const html = page();
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ['assets/preload-fonts.js', 'assets/lab_parts.js', '../src/ask-page.js']);
  assert.doesNotMatch(html, /mixpanel|gtag|googletagmanager|landing-analytics|sendBeacon|https?:\/\/(?!smhvsqrxqoehqncphjrq\.supabase\.co|sakina\.page)/i);
});

test('the page reaches the module and the lantern renderer by the names they publish', () => {
  const html = page();
  assert.match(read('src/ask-page.js').toString('utf8'), /root\.SakinaAskPage = factory\(\)/);
  assert.match(html, /window\.SakinaAskPage/);
  assert.match(read('a/assets/lab_parts.js').toString('utf8'), /window\.SakinaLanterns/);
  assert.match(html, /window\.SakinaLanterns/);
});

// ── 1 (decision) the shared preview ───────────────────────────────────

test('preview: og/twitter meta, one shared picture, never the outcome', () => {
  const html = page();
  for (const tag of [
    '<meta property="og:title" content="Please make du‘ā">',
    '<meta property="og:description" content="Say the du‘ā, then Ameen. No app needed.">',
    '<meta property="og:image" content="https://sakina.page/a/og.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">'
  ]) {
    assert.ok(html.includes(tag), tag);
  }
  assert.doesNotMatch(html, /og:url/, 'no per-link preview (the key never goes in a URL the page publishes)');
});

test('preview: a/og.png is a 1200x630 PNG, and its template a/og.html is kept', () => {
  const png = read('a/og.png');
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  const og = read('a/og.html').toString('utf8');
  for (const s of ['آمين', 'Please make du‘ā', 'Say it, then Ameen']) assert.ok(og.includes(s), s);
});

// ── 17 /get/ unchanged ────────────────────────────────────────────────

test('17: /get/ is byte-unchanged', () => {
  assert.equal(sha(read('get/index.html')), GET_SHA256);
});
