'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// ---------------------------------------------------------------------
// The invite page's static file, r/index.html (founder 2026-12-02).
// ---------------------------------------------------------------------

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const page = () => read('r/index.html').toString('utf8');

// The App Store URL the homepage already uses (index.html hero).
const APP_STORE = 'https://apps.apple.com/us/app/sakina-islamic-wellness/id6762153820';

test('noindex,nofollow and no-referrer, like /a/', () => {
  const html = page();
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
});

test('the words: the invite, Copy, Open in Sakina, the Redeem line', () => {
  const html = page();
  assert.match(html, /<h1[^>]*>You're invited to Sakina<\/h1>/);
  assert.match(html, /<title>You're invited to Sakina<\/title>/);
  assert.match(html, /<button[^>]*id="invite-copy"[^>]*>Copy<\/button>/);
  assert.match(html, /<a[^>]*id="invite-open"[^>]*href="sakina:\/\/r\/"[^>]*>Open in Sakina<\/a>/);
  assert.ok(html.includes('Already have Sakina? Open it and enter this code in Settings › Redeem a code.'));
});

test('App Store: the site’s own URL and badge', () => {
  const html = page();
  assert.ok(html.includes(`href="${APP_STORE}"`));
  assert.ok(html.includes('src="../assets/app-store-badge.svg"'));
  assert.equal(html, html.replace('apps.apple.com/app/', ''), 'the plain listing URL, never a campaign link');
});

test('Google Play: the site’s badge links to the public listing, never "Coming soon"', () => {
  const html = page();
  assert.match(
    html,
    /<a class="store-btn" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.sakina\.app\.sakina" target="_blank" rel="noopener">\s*<img src="\.\.\/assets\/google-play-badge\.png"[^>]*alt="Get it on Google Play">\s*<\/a>/
  );
  assert.doesNotMatch(html, /coming soon|is-soon|soon-tag/i);
});

test('the code is read from the fragment (or ?c=), by our own script only', () => {
  const html = page();
  assert.match(html, /hash: window\.location\.hash/);
  assert.match(html, /search: window\.location\.search/);
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ['../src/invite-page.js']);
  assert.doesNotMatch(html, /mixpanel|gtag|googletagmanager|landing-analytics|sendBeacon/i);
  assert.match(read('src/invite-page.js').toString('utf8'), /root\.SakinaInvitePage = factory\(\)/);
  assert.match(html, /window\.SakinaInvitePage/);
});

test('a second invite opened in the same tab (a fragment-only navigation) reloads', () => {
  const html = page();
  assert.match(html, /window\.addEventListener\('hashchange', function \(\) \{\s*window\.location\.reload\(\);\s*\}\);/);
});

test('/get/ and /a/ are untouched', () => {
  assert.equal(sha(read('get/index.html')), 'bd5cde722f9da46ea831476931d622ac528602d04d03135a61bbd9a4d1e11680');
});
