'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// ---------------------------------------------------------------------
// Minimal DOM/BOM shims so app-redirect.js's UMD wrapper picks the
// Node (module.exports) branch, and so escape functions have somewhere
// to write without throwing. We rebuild + re-require the module fresh
// per test so navigator/location state never leaks between cases.
// ---------------------------------------------------------------------

function setNavigator(props) {
  Object.defineProperty(globalThis, 'navigator', {
    value: Object.assign({ userAgent: '', platform: '', maxTouchPoints: 0 }, props),
    configurable: true,
    writable: true
  });
}

function setLocation() {
  const loc = { href: '', replaced: [] };
  Object.defineProperty(globalThis, 'location', {
    value: new Proxy(loc, {
      set(target, prop, value) {
        target[prop] = value;
        return true;
      }
    }),
    configurable: true,
    writable: true
  });
  return loc;
}

function freshModule() {
  delete require.cache[require.resolve('../src/app-redirect.js')];
  return require('../src/app-redirect.js');
}

const UA = {
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15',
  iosInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Instagram 302.0.0.23.114',
  iosThreads:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Barcelona 285.0',
  iosFacebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/460.0.0]',
  iosMessenger:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Messenger',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0 Mobile Safari/537.36',
  androidInstagram:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Instagram 302.0.0.23.114',
  // Real TikTok webview tokens: musical_ly_<ver> on iOS, trill_<ver> +
  // AppName/musical_ly on Android, BytedanceWebview on both.
  iosTikTok:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US WKWebView/1 BytedanceWebview/d8a21c6',
  androidTikTok:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0 Mobile Safari/537.36 trill_340104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/34.1.4 ByteLocale/en BytedanceWebview/d8a21c6',
  desktopChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/125.0 Safari/537.36'
};

// ---------------------------------------------------------------------
// isIOS / isAndroid
// ---------------------------------------------------------------------

test('isIOS true for iPhone UA', () => {
  setNavigator({ userAgent: UA.iosSafari });
  const AR = freshModule();
  assert.equal(AR.isIOS(), true);
});

test('isIOS true for iPadOS 13+ masquerading as Mac', () => {
  setNavigator({ userAgent: UA.desktopChrome, platform: 'MacIntel', maxTouchPoints: 5 });
  const AR = freshModule();
  assert.equal(AR.isIOS(), true);
});

test('isIOS false for real desktop Mac', () => {
  setNavigator({ userAgent: UA.desktopChrome, platform: 'MacIntel', maxTouchPoints: 0 });
  const AR = freshModule();
  assert.equal(AR.isIOS(), false);
});

test('isAndroid true for Android UA', () => {
  setNavigator({ userAgent: UA.androidChrome });
  const AR = freshModule();
  assert.equal(AR.isAndroid(), true);
});

test('isAndroid false for iOS UA', () => {
  setNavigator({ userAgent: UA.iosSafari });
  const AR = freshModule();
  assert.equal(AR.isAndroid(), false);
});

// ---------------------------------------------------------------------
// isInstagramInApp / isFacebookInApp / isInAppBrowser
// ---------------------------------------------------------------------

test('isInstagramInApp true for Instagram token', () => {
  setNavigator({ userAgent: UA.iosInstagram });
  const AR = freshModule();
  assert.equal(AR.isInstagramInApp(), true);
});

test('isInstagramInApp true for Threads (Barcelona token)', () => {
  setNavigator({ userAgent: UA.iosThreads });
  const AR = freshModule();
  assert.equal(AR.isInstagramInApp(), true);
});

test('isFacebookInApp true for FBAN/FBAV token', () => {
  setNavigator({ userAgent: UA.iosFacebook });
  const AR = freshModule();
  assert.equal(AR.isFacebookInApp(), true);
});

test('isFacebookInApp true for Messenger token', () => {
  setNavigator({ userAgent: UA.iosMessenger });
  const AR = freshModule();
  assert.equal(AR.isFacebookInApp(), true);
});

test('isInAppBrowser false for plain mobile Safari', () => {
  setNavigator({ userAgent: UA.iosSafari });
  const AR = freshModule();
  assert.equal(AR.isInAppBrowser(), false);
});

test('isInAppBrowser true for Android Instagram', () => {
  setNavigator({ userAgent: UA.androidInstagram });
  const AR = freshModule();
  assert.equal(AR.isInAppBrowser(), true);
});

// ---------------------------------------------------------------------
// fireEscape — verifies the exact escape scheme per environment
// ---------------------------------------------------------------------

test('fireEscape uses instagram://extbrowser on iOS Instagram, with raw url encoded', () => {
  setNavigator({ userAgent: UA.iosInstagram });
  const loc = setLocation();
  const AR = freshModule();
  const target = 'https://apps.apple.com/us/app/sakina-islamic-wellness/id6762153820';
  const attempted = AR.fireEscape(target);
  assert.equal(attempted, true);
  assert.equal(loc.href, 'instagram://extbrowser/?url=' + encodeURIComponent(target));
});

test('fireEscape uses instagram://extbrowser on iOS Threads too', () => {
  setNavigator({ userAgent: UA.iosThreads });
  const loc = setLocation();
  const AR = freshModule();
  const target = 'https://apps.apple.com/us/app/sakina-islamic-wellness/id6762153820';
  AR.fireEscape(target);
  assert.match(loc.href, /^instagram:\/\/extbrowser\/\?url=/);
});

test('fireEscape uses window.open("x-safari-...") on iOS Facebook', () => {
  setNavigator({ userAgent: UA.iosFacebook });
  setLocation();
  const AR = freshModule();
  let openedUrl = null;
  global.window = { open: (url) => { openedUrl = url; } };
  const target = 'https://apps.apple.com/us/app/sakina-islamic-wellness/id6762153820';
  const attempted = AR.fireEscape(target);
  assert.equal(attempted, true);
  assert.equal(openedUrl, 'x-safari-' + target);
  delete global.window;
});

test('fireEscape does NOT use x-safari- via location.href on Instagram (regression guard)', () => {
  setNavigator({ userAgent: UA.iosInstagram });
  const loc = setLocation();
  const AR = freshModule();
  AR.fireEscape('https://apps.apple.com/us/app/x/id1');
  assert.doesNotMatch(loc.href, /^x-safari-/);
});

// A Play link goes to the Play Store app by name (market scheme, package
// com.android.vending), keeping its query so the install referrer survives.
// An https intent with no package can resolve to Chrome instead, which opens
// the web listing inside a second browser and loses the one-tap install.
test('fireEscape sends a Play link to the Play Store app on Android, referrer intact', () => {
  setNavigator({ userAgent: UA.androidInstagram });
  const loc = setLocation();
  const AR = freshModule();
  AR.CONFIG.android.packageName = 'com.example.sakina';
  const target = 'https://play.google.com/store/apps/details?id=com.example.sakina' +
    '&referrer=utm_source%3Dig_dm%26utm_content%3D179';
  const attempted = AR.fireEscape(target);
  assert.equal(attempted, true);
  assert.equal(
    loc.href,
    'intent://details?id=com.example.sakina&referrer=utm_source%3Dig_dm%26utm_content%3D179' +
      '#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=' +
      encodeURIComponent(target) + ';end'
  );
});

test('fireEscape still uses a plain https intent on Android for a non-Play url', () => {
  setNavigator({ userAgent: UA.androidInstagram });
  const loc = setLocation();
  const AR = freshModule();
  AR.CONFIG.android.packageName = 'com.example.sakina';
  AR.fireEscape('https://example.com/path?x=1');
  assert.equal(loc.href, 'intent://example.com/path?x=1#Intent;scheme=https;end');
});

test('fireEscape is a no-op on Android when no package is configured (no Android app yet)', () => {
  setNavigator({ userAgent: UA.androidInstagram });
  setLocation();
  const AR = freshModule();
  AR.CONFIG.android.packageName = null;
  const attempted = AR.fireEscape('https://apps.apple.com/us/app/x/id1');
  assert.equal(attempted, false);
});

test('fireEscape is a no-op on plain desktop (nothing to escape)', () => {
  setNavigator({ userAgent: UA.desktopChrome, platform: 'MacIntel', maxTouchPoints: 0 });
  setLocation();
  const AR = freshModule();
  const attempted = AR.fireEscape('https://apps.apple.com/us/app/x/id1');
  assert.equal(attempted, false);
});

// ---------------------------------------------------------------------
// CONFIG defaults reflect the shipped state (Android live on Play since
// 2026-12-14; no attribution links yet), so nothing ships half-wired.
// ---------------------------------------------------------------------

// Android is live on Google Play since 2026-12-14, so the switch ships on.
test('CONFIG defaults: android package is the live Play listing, attribution map is empty', () => {
  setNavigator({ userAgent: UA.desktopChrome });
  const AR = freshModule();
  assert.equal(AR.CONFIG.android.packageName, 'com.sakina.app.sakina');
  assert.deepEqual(AR.CONFIG.attribution, {});
});

test('CONFIG default: iOS store url is the raw apps.apple.com link, not a tracking redirect', () => {
  setNavigator({ userAgent: UA.desktopChrome });
  const AR = freshModule();
  assert.match(AR.CONFIG.ios.storeUrl, /^https:\/\/apps\.apple\.com\//);
});

// ---------------------------------------------------------------------
// TikTok (2026-11-09). Its webview refuses to hand apps.apple.com to the App
// Store — a real iPhone showed "Action can't be completed" on a blank
// tiktoklinksafety.us page — and until now this file did not know TikTok was
// an in-app browser at all, so it treated it as Safari.
// ---------------------------------------------------------------------

test('isTikTokInApp true for the iOS and Android TikTok webviews', () => {
  for (const ua of [UA.iosTikTok, UA.androidTikTok]) {
    setNavigator({ userAgent: ua });
    assert.equal(freshModule().isTikTokInApp(), true, ua);
  }
});

// Yawm's detector also matches a bare "TikTok" token; a TikTok webview with
// none of musical_ly / trill_ / BytedanceWebview reached /get/ as Safari
// (screenshot, 2026-11-19).
test('isTikTokInApp true for a UA that only says TikTok', () => {
  setNavigator({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 TikTok/42.1.0' });
  assert.equal(freshModule().isTikTokInApp(), true);
});

test('isTikTokInApp false outside TikTok', () => {
  for (const ua of [UA.iosSafari, UA.iosInstagram, UA.iosFacebook, UA.androidChrome, UA.desktopChrome]) {
    setNavigator({ userAgent: ua });
    assert.equal(freshModule().isTikTokInApp(), false, ua);
  }
});

test('TikTok counts as an in-app browser', () => {
  setNavigator({ userAgent: UA.iosTikTok });
  assert.equal(freshModule().isInAppBrowser(), true);
});

// x-safari- does not get out of TikTok either: 131 of 133 "Open in Safari"
// taps on /get/ ended in redirect_failed (Mixpanel, 2026-11-10..19), and the
// two that "left" are as likely the visitor closing the webview. No escape is
// known to work from TikTok's iOS webview, so none is fired.
test('fireEscape fires nothing on iOS TikTok: no escape works there', () => {
  setNavigator({ userAgent: UA.iosTikTok });
  const loc = setLocation();
  const AR = freshModule();
  let opened = null;
  global.window = { open: (url) => { opened = url; } };
  assert.equal(AR.fireEscape('https://apps.apple.com/us/app/sakina-islamic-wellness/id6762153820'), false);
  assert.equal(opened, null, 'x-safari- failed 131 of 133 times in TikTok');
  assert.equal(loc.href, '', 'never a plain navigation: that is the one TikTok blocks');
  delete global.window;
});

// Screenshot from TikTok, 2026-11-19: the generic "Tap below to continue"
// fallback, so a TikTok webview whose UA carried none of TikTok's tokens.
// Safari, Chrome, Firefox and SFSafariViewController all send "Safari/";
// an app's bare WKWebView does not.
test('isIOSWebView true for a bare iOS WKWebView, false for real browsers', () => {
  const realSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const chromeIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
  const bareWebView = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  for (const [ua, want] of [[bareWebView, true], [UA.iosTikTok, true], [realSafari, false], [chromeIOS, false], [UA.androidChrome, false]]) {
    setNavigator({ userAgent: ua });
    assert.equal(freshModule().isIOSWebView(), want, ua);
  }
});

test('inAppBrowserName names every webview the pages report', () => {
  const cases = [
    [UA.iosInstagram, 'instagram'], [UA.iosThreads, 'instagram'],
    [UA.iosFacebook, 'facebook'], [UA.iosTikTok, 'tiktok'],
    [UA.androidTikTok, 'tiktok'], [UA.iosSafari, 'none']
  ];
  for (const [ua, name] of cases) {
    setNavigator({ userAgent: ua });
    assert.equal(freshModule().inAppBrowserName(), name, ua);
  }
});
