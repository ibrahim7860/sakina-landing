/**
 * The invite page, sakina.page/r/#<code> (founder 2026-12-02).
 *
 * The app's "Invite a friend" shares https://sakina.page/r/#CODE. This page
 * shows the code with Copy, offers the stores, and an "Open in Sakina"
 * button that tries sakina://r/CODE (the app captures the code from that
 * link and applies it at sign-up).
 *
 * WHY THE FRAGMENT: GitHub Pages serves files, not routes, so /r/CODE
 * cannot reach one page; /r/#CODE always serves r/index.html (the same
 * form as the ask page's /a/#key). ?c=CODE is read too, as a fallback.
 *
 * The code is checked against the app's own alphabet (ensure_referral_code:
 * A–Z without I/O, digits 2–9; at most 16, the app's cap) and is only ever
 * written as text. No tracking; nothing is fetched or stored.
 *
 * No globals read: the page passes in document, the hash, the query string
 * and the clipboard. Pinned by tests/invite-page.test.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SakinaInvitePage = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CODE_PATTERN = /^[A-HJ-NP-Z2-9]{1,16}$/;
  var APP_LINK = 'sakina://r/';

  function clean(raw) {
    if (!raw) return null;
    var text;
    try {
      text = decodeURIComponent(String(raw));
    } catch (_) {
      return null;
    }
    text = text.trim().toUpperCase();
    return CODE_PATTERN.test(text) ? text : null;
  }

  function fromSearch(search) {
    var q = String(search || '').replace(/^\?/, '');
    var parts = q ? q.split('&') : [];
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      if (kv[0] === 'c') return kv.slice(1).join('=');
    }
    return null;
  }

  /** The invite code from `#CODE` (preferred) or `?c=CODE`, or null. */
  function parseCode(hash, search) {
    var h = String(hash || '').replace(/^#/, '');
    if (h) return clean(h);
    return clean(fromSearch(search));
  }

  function start(opts) {
    var doc = opts.document;
    var el = function (id) {
      return doc && doc.getElementById ? doc.getElementById(id) : null;
    };
    var code = parseCode(opts.hash, opts.search);
    var hasCode = el('invite-has-code');
    var missing = el('invite-missing');
    if (!code) {
      if (hasCode) hasCode.hidden = true;
      if (missing) missing.hidden = false;
      return;
    }
    if (hasCode) hasCode.hidden = false;
    if (missing) missing.hidden = true;
    var shown = el('invite-code');
    if (shown) shown.textContent = code;
    var open = el('invite-open');
    if (open) open.setAttribute('href', APP_LINK + code);
    var copy = el('invite-copy');
    if (!copy) return;
    copy.addEventListener('click', function () {
      var clip = opts.clipboard;
      if (!clip || typeof clip.writeText !== 'function') return;
      var done;
      try {
        done = clip.writeText(code);
      } catch (_) {
        return;
      }
      if (done && typeof done.then === 'function') {
        done.then(
          function () {
            copy.textContent = 'Copied';
          },
          function () {}
        );
      }
    });
  }

  return { parseCode: parseCode, start: start };
});
