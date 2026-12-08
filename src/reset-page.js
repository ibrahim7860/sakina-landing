/**
 * The password-reset page, sakina.page/reset/ (founder 2026-12-08).
 *
 * The app's "Forgot password?" sends Supabase's recovery email. The email's
 * button links here with ?token_hash=<hash>&type=recovery (the recovery email
 * template in the Supabase dashboard builds that URL from {{ .TokenHash }}).
 *
 * WHY A TOKEN HASH, NOT THE DEFAULT LINK: the app's supabase_flutter uses
 * PKCE, so the default {{ .ConfirmationURL }} link ends in a ?code= that only
 * the requesting phone can exchange. A token hash can be verified anywhere,
 * so this page can do the whole reset in the browser:
 *   1. verifyOtp({ token_hash, type: 'recovery' }) gives a short-lived session;
 *   2. the person types a new password twice;
 *   3. updateUser({ password }) saves it; they sign in to the app with it.
 *
 * The session lives in memory only (the page builds the client with
 * persistSession off), and the token is stripped from the address bar once
 * used. No analytics. No globals read: the page passes in document, the query
 * string, the Supabase client and replaceUrl. Pinned by
 * tests/reset-page.test.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SakinaResetPage = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_LENGTH = 8;
  // GoTrue token hashes are hex, with a "pkce_" prefix when the request came
  // from a PKCE client (the app). Anything else is not a link we sent.
  var TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,200}$/;

  var MESSAGES = {
    expired: 'This link has expired. Request a new one from the Sakina app.',
    missing: 'This link is incomplete. Request a new one from the Sakina app.',
    network: 'Something went wrong. Check your connection and reload this page.',
    tooShort: 'Use at least ' + MIN_LENGTH + ' characters.',
    mismatch: 'The two passwords don’t match.',
    samePassword: 'That’s your current password. Choose a new one.',
    weakPassword: 'Choose a stronger password.',
    saveFailed: 'Your password wasn’t saved. Please try again.'
  };

  /** The token hash from ?token_hash=...&type=recovery, or null. */
  function parseLink(search) {
    var params;
    try {
      params = new URLSearchParams(String(search || ''));
    } catch (_) {
      return null;
    }
    var hash = params.get('token_hash');
    if (params.get('type') !== 'recovery' || !hash) return null;
    hash = hash.trim();
    return TOKEN_PATTERN.test(hash) ? hash : null;
  }

  /** A message for the form, or null when the two entries are fine. */
  function checkPasswords(password, confirm) {
    if (String(password || '').length < MIN_LENGTH) return MESSAGES.tooShort;
    if (password !== confirm) return MESSAGES.mismatch;
    return null;
  }

  function errorCode(error) {
    return error && (error.code || error.error_code || '');
  }

  // A used, expired or forged token; or a session that has since lapsed.
  function isExpired(error) {
    var code = errorCode(error);
    if (code === 'otp_expired' || code === 'session_not_found' ||
        code === 'session_expired' || code === 'bad_jwt' ||
        code === 'user_not_found') {
      return true;
    }
    var status = error && error.status;
    return status === 401 || status === 403 || status === 404;
  }

  function start(opts) {
    var doc = opts.document;
    var client = opts.client;
    var el = function (id) {
      return doc.getElementById(id);
    };
    var sections = ['reset-checking', 'reset-form', 'reset-done', 'reset-problem'];

    function show(id) {
      sections.forEach(function (s) {
        var node = el(s);
        if (node) node.hidden = s !== id;
      });
    }

    function problem(text) {
      el('reset-problem-text').textContent = text;
      show('reset-problem');
    }

    function formError(text) {
      var node = el('reset-error');
      node.textContent = text || '';
      node.hidden = !text;
    }

    var tokenHash = parseLink(opts.search);
    if (!tokenHash) {
      problem(MESSAGES.missing);
      return Promise.resolve('missing');
    }
    // supabase-js comes from a CDN; if it failed to load, the link is
    // still good (nothing was spent), so ask for a reload.
    if (!client) {
      problem(MESSAGES.network);
      return Promise.resolve('network');
    }

    show('reset-checking');
    return Promise.resolve()
      .then(function () {
        return client.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
      })
      .then(
        function (res) {
          var error = res && res.error;
          if (error || !(res.data && res.data.session)) {
            problem(error && !isExpired(error) && !error.status ? MESSAGES.network : MESSAGES.expired);
            return 'expired';
          }
          // The token is spent now; keep it out of history and screenshots.
          if (opts.replaceUrl) opts.replaceUrl();
          wireForm();
          show('reset-form');
          return 'form';
        },
        function () {
          problem(MESSAGES.network);
          return 'network';
        }
      );

    function wireForm() {
      var form = el('reset-form');
      var submit = el('reset-submit');
      var busy = false;
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (busy) return;
        var password = el('reset-password').value;
        var bad = checkPasswords(password, el('reset-confirm').value);
        if (bad) {
          formError(bad);
          return;
        }
        formError('');
        busy = true;
        submit.disabled = true;
        opts.pending = Promise.resolve()
          .then(function () {
            return client.auth.updateUser({ password: password });
          })
          .then(
            function (res) {
              var error = res && res.error;
              if (!error) {
                el('reset-password').value = '';
                el('reset-confirm').value = '';
                show('reset-done');
                return 'done';
              }
              var code = errorCode(error);
              if (code === 'same_password') formError(MESSAGES.samePassword);
              else if (code === 'weak_password') formError(MESSAGES.weakPassword);
              else if (isExpired(error)) {
                problem(MESSAGES.expired);
                return 'expired';
              } else formError(MESSAGES.saveFailed);
              return 'error';
            },
            function () {
              formError(MESSAGES.saveFailed);
              return 'error';
            }
          )
          .then(function (outcome) {
            busy = false;
            submit.disabled = false;
            return outcome;
          });
      });
    }
  }

  return {
    MIN_LENGTH: MIN_LENGTH,
    MESSAGES: MESSAGES,
    parseLink: parseLink,
    checkPasswords: checkPasswords,
    start: start
  };
});
