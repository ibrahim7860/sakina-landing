'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// ---------------------------------------------------------------------
// The glue in index.html is the one part of the landing page no other
// test can see.
//
// Every other suite in this directory `require()`s a module directly, so
// they exercise the UMD *Node* branch and never touch the browser branch
// or the inline <script> that wires the modules together. That blind spot
// shipped a real bug: the analytics glue read `window.SakinaAppRedirect`
// while app-redirect.js registers itself as `window.AppRedirect`. `R` was
// undefined for every visitor, so `landing_redirect_attempted` and
// `landing_redirect_failed` — the two events added specifically to catch a
// silently-failing App Store escape out of Instagram and Threads — could
// never fire, and every visitor was reported as platform `other`.
//
// 45 green tests said nothing about it. These assertions are cheap and
// close exactly that gap: the names the page reaches for must be names the
// modules actually publish.
// ---------------------------------------------------------------------

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/** The identifier a UMD module attaches to `root` in its browser branch. */
function browserGlobalOf(relPath) {
  const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const m = src.match(/root\.([A-Za-z0-9_$]+)\s*=\s*factory\(\)/);
  assert.ok(m, `${relPath} has no UMD browser-branch registration`);
  return m[1];
}

/** Every `window.X` the page reads. */
function windowGlobalsReadBy(source) {
  const found = new Set();
  const re = /window\.([A-Za-z0-9_$]+)/g;
  let m;
  while ((m = re.exec(source)) !== null) found.add(m[1]);
  return found;
}

/**
 * Every local module the page loads, discovered from the page itself rather
 * than hardcoded — otherwise adding a script silently escapes these checks,
 * which is the whole failure mode being guarded against.
 */
function localScriptsLoadedBy(source) {
  const found = [];
  const re = /<script src="(src\/[^"]+)">/g;
  let m;
  while ((m = re.exec(source)) !== null) found.push(m[1]);
  return found;
}

test('index.html reads app-redirect.js by the name it actually publishes', () => {
  const published = browserGlobalOf('src/app-redirect.js');
  assert.ok(
    windowGlobalsReadBy(html).has(published),
    `index.html never reads window.${published} — the escape telemetry is dead code`
  );
});

test('index.html reads landing-analytics.js by the name it actually publishes', () => {
  const published = browserGlobalOf('src/landing-analytics.js');
  assert.ok(
    windowGlobalsReadBy(html).has(published),
    `index.html never reads window.${published} — no landing events fire at all`
  );
});

test('every module global the page reads is published by some loaded module', () => {
  // Catches the inverse typo: a name the page reaches for that nothing
  // defines. Browser built-ins the page legitimately uses are exempt.
  const BUILTINS = new Set(['location', 'open', 'addEventListener', 'scrollTo']);
  const published = new Set(localScriptsLoadedBy(html).map(browserGlobalOf));

  for (const name of windowGlobalsReadBy(html)) {
    if (BUILTINS.has(name)) continue;
    assert.ok(
      published.has(name),
      `index.html reads window.${name}, which no loaded module publishes`
    );
  }
});

test('every loaded module is actually reached by the page', () => {
  // A module that loads but is never read is dead weight at best and, more
  // often, a rename that only half landed.
  const read = windowGlobalsReadBy(html);
  for (const rel of localScriptsLoadedBy(html)) {
    const name = browserGlobalOf(rel);
    assert.ok(
      read.has(name),
      `${rel} publishes window.${name}, which index.html never reads`
    );
  }
});

test('both modules are actually included by the page', () => {
  // A correct name against a script that was never loaded fails the same way.
  for (const src of ['src/app-redirect.js', 'src/landing-analytics.js']) {
    assert.ok(
      html.includes(`<script src="${src}">`),
      `${src} is never loaded by index.html`
    );
  }
});

// /get/ forwards Android and desktop here, so one visit logs landing_viewed on
// both pages; and without in_app_browser ~40% of views read as "undefined".
test('the homepage view says which page and which in-app browser', () => {
  const call = html.slice(html.indexOf('A.track(A.EVENTS.viewed'));
  const body = call.slice(0, call.indexOf('});'));
  assert.match(body, /in_app_browser: inAppBrowser\(\)/);
  assert.match(body, /page: 'home'/);
});

// 64 of 70 App Store badge taps (2026-09-14..10-14) were Android phones,
// sent to the store page of an app they cannot install.
test('Android is not offered the App Store badge, and the hide actually applies', () => {
  assert.match(html, /if \(!R \|\| !R\.isAndroid\(\)\) return;\s*var links = document\.querySelectorAll\('a\.appstore-btn'\);/);
  // .store-btn is display:flex, which outranks the UA [hidden] rule.
  assert.match(html, /\.store-btn\[hidden\] \{ display: none; \}/);
});

// The homepage receives DM taps from /get/ (desktop, some Android) and, by
// mistake, from links pasted without /get/. Until 2026-10-29 it read ?src=
// but never ?r=, so those views had no reel and the iOS safety net dropped it
// on the way back to /get/.
test('the homepage loads campaign-link.js before its inline glue', () => {
  const tag = html.indexOf('<script src="src/campaign-link.js"></script>');
  assert.ok(tag > -1, 'campaign-link.js is never loaded by index.html');
  assert.ok(html.indexOf('<script>\n', tag) > tag, 'campaign-link.js must load before the glue');
  assert.match(html, /window\.SakinaCampaignLink/);
});

test('the homepage view says which reel the visitor came from', () => {
  const call = html.slice(html.indexOf('A.track(A.EVENTS.viewed'));
  const body = call.slice(0, call.indexOf('});'));
  assert.match(body, /reel: reel\(\)/);
});

// Runs the safety net itself against a stubbed iPhone, rather than pattern-
// matching its source: `'&r=' + src` would satisfy a regex and still be wrong.
function runSafetyNet(search, isIOS) {
  const start = html.indexOf('// ── Campaign link safety net');
  const iife = html.slice(html.indexOf('(function () {', start), html.indexOf('})();', start) + 5);
  const replaced = [];
  const location = { search, replace: (url) => replaced.push(url) };
  const window = {
    AppRedirect: { isIOS: () => isIOS },
    SakinaCampaignLink: require('../src/campaign-link.js')
  };
  new Function('window', 'location', iife)(window, location);
  return replaced;
}

test('the iOS safety net forwards the reel back to /get/', () => {
  assert.deepEqual(runSafetyNet('?src=ig_dm&r=18114548159510182', true),
    ['get/?src=ig_dm&r=18114548159510182']);
});

test('the iOS safety net drops an invalid reel and leaves non-iOS visitors alone', () => {
  assert.deepEqual(runSafetyNet('?src=ig_dm&r=1%262', true), ['get/?src=ig_dm']);
  assert.deepEqual(runSafetyNet('?src=ig_dm&r=123', false), []);
  assert.deepEqual(runSafetyNet('', true), []);
});

test('the homepage names the webview through app-redirect.js, so TikTok is reported', () => {
  assert.match(html, /R\.inAppBrowserName\(\)/);
  assert.doesNotMatch(html, /R\.isInstagramInApp\(\) \? 'instagram' : 'facebook'/);
});

// The homepage and the Android switch have to agree. While
// CONFIG.android.packageName is null there is no public Play listing, /get/
// hands every Android visitor to this page, and the waitlist is the one thing
// it can offer them: a Play badge here would send most of the reel traffic to
// "Not Found". The day the package is set the Play badges replace the
// waitlist, and this test steps aside.
test('while the Android switch is off, the homepage offers the waitlist and no Google Play link', (t) => {
  const redirect = fs.readFileSync(path.join(ROOT, 'src/app-redirect.js'), 'utf8');
  if (!/packageName:\s*null\b/.test(redirect)) {
    t.skip('Android is on: the Play badges replace the waitlist');
    return;
  }
  assert.doesNotMatch(html, /href="[^"]*play\.google\.com/, 'a Google Play link with no public listing');
  assert.doesNotMatch(html, /Get it on Google Play|iPhone and Android/);

  // In the hero, so it is in the first screen /get/ lands an Android visitor
  // on, and hidden until the script shows it.
  const hero = html.slice(html.indexOf('<section class="hero">'), html.indexOf('<div class="proof">'));
  assert.match(hero, /<div class="waitlist" id="hero-waitlist" hidden>/);
  assert.equal((html.match(/<form class="notify-form" [^>]*onsubmit="handleNotify\(event\)"/g) || []).length, 2);
  assert.ok(html.includes('<script src="src/waitlist.js">'), 'the forms cannot submit without waitlist.js');

  // Shown to everyone except iPhone: gating on isAndroid hid it from Android
  // visitors in desktop mode, the people it exists for.
  assert.match(html, /if \(R && R\.isIOS\(\)\) return;\s*var boxes = document\.querySelectorAll\('\.waitlist'\);/);
});
