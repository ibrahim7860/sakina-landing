'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createDocument } = require('./helpers/fake-dom.js');

// ---------------------------------------------------------------------
// The password-reset page, sakina.page/reset/ (src/reset-page.js).
// Founder 2026-12-08: the recovery email links here with
// ?token_hash=<hash>&type=recovery; the page verifies it, takes a new
// password twice and saves it with updateUser.
// ---------------------------------------------------------------------

function freshModule() {
  delete require.cache[require.resolve('../src/reset-page.js')];
  return require('../src/reset-page.js');
}

const IDS = ['reset-checking', 'reset-form', 'reset-done', 'reset-problem', 'reset-problem-text',
  'reset-password', 'reset-confirm', 'reset-submit', 'reset-error'];

function page() {
  const doc = createDocument();
  const els = {};
  for (const id of IDS) els[id] = doc.createElement(id === 'reset-form' ? 'form' : 'div');
  for (const id of ['reset-form', 'reset-done', 'reset-problem', 'reset-error']) els[id].hidden = true;
  doc.getElementById = (id) => els[id] || null;
  return { doc, els };
}

function visible(els) {
  return ['reset-checking', 'reset-form', 'reset-done', 'reset-problem'].filter((id) => !els[id].hidden);
}

function fakeClient({ verify, update } = {}) {
  const calls = { verify: [], update: [] };
  return {
    calls,
    auth: {
      verifyOtp: async (p) => {
        calls.verify.push(p);
        return verify ? verify(p) : { data: { session: { access_token: 'x' }, user: {} }, error: null };
      },
      updateUser: async (p) => {
        calls.update.push(p);
        return update ? update(p) : { data: { user: {} }, error: null };
      }
    }
  };
}

const LINK = '?token_hash=pkce_0123456789abcdef0123456789abcdef&type=recovery';

// ── the link ──────────────────────────────────────────────────────────

test('parseLink: the token hash of a recovery link, PKCE-prefixed or plain', () => {
  const P = freshModule();
  assert.equal(P.parseLink(LINK), 'pkce_0123456789abcdef0123456789abcdef');
  assert.equal(P.parseLink('?type=recovery&token_hash=abcdef0123456789'), 'abcdef0123456789');
});

test('parseLink: anything else is not a link we sent', () => {
  const P = freshModule();
  for (const bad of ['', '?type=recovery', '?token_hash=abcdef0123456789',
    '?token_hash=abcdef0123456789&type=signup', '?token_hash=%3Cscript%3E&type=recovery',
    '?token_hash=short&type=recovery', '?token_hash=' + 'a'.repeat(201) + '&type=recovery']) {
    assert.equal(P.parseLink(bad), null, bad);
  }
});

test('checkPasswords: at least 8 characters, and the two must match', () => {
  const P = freshModule();
  assert.equal(P.checkPasswords('1234567', '1234567'), P.MESSAGES.tooShort);
  assert.equal(P.checkPasswords('12345678', '12345679'), P.MESSAGES.mismatch);
  assert.equal(P.checkPasswords('12345678', '12345678'), null);
});

// ── the flow ──────────────────────────────────────────────────────────

test('a good link: verifies with type recovery, strips the URL, shows the form', async () => {
  const P = freshModule();
  const { doc, els } = page();
  const client = fakeClient();
  let stripped = false;
  const out = await P.start({ document: doc, search: LINK, client, replaceUrl: () => { stripped = true; } });
  assert.equal(out, 'form');
  assert.deepEqual(client.calls.verify, [{ token_hash: 'pkce_0123456789abcdef0123456789abcdef', type: 'recovery' }]);
  assert.ok(stripped);
  assert.deepEqual(visible(els), ['reset-form']);
});

test('an expired or used link: the expired message, no form', async () => {
  const P = freshModule();
  const { doc, els } = page();
  const client = fakeClient({ verify: () => ({ data: {}, error: { status: 403, code: 'otp_expired' } }) });
  assert.equal(await P.start({ document: doc, search: LINK, client }), 'expired');
  assert.deepEqual(visible(els), ['reset-problem']);
  assert.equal(els['reset-problem-text'].textContent, 'This link has expired. Request a new one from the Sakina app.');
});

test('no token: the incomplete-link message and no network call', async () => {
  const P = freshModule();
  const { doc, els } = page();
  const client = fakeClient();
  assert.equal(await P.start({ document: doc, search: '', client }), 'missing');
  assert.equal(client.calls.verify.length, 0);
  assert.equal(els['reset-problem-text'].textContent, P.MESSAGES.missing);
});

test('supabase-js failed to load: ask for a reload, the token is not spent', async () => {
  const P = freshModule();
  const { doc, els } = page();
  assert.equal(await P.start({ document: doc, search: LINK, client: null }), 'network');
  assert.equal(els['reset-problem-text'].textContent, P.MESSAGES.network);
});

async function formReady(opts = {}) {
  const P = freshModule();
  const { doc, els } = page();
  const client = fakeClient(opts);
  const o = { document: doc, search: LINK, client };
  await P.start(o);
  const submit = async (a, b) => {
    els['reset-password'].value = a;
    els['reset-confirm'].value = b;
    els['reset-form'].dispatch('submit');
    return o.pending;
  };
  return { P, els, client, submit };
}

test('the form refuses short or mismatched passwords without calling the server', async () => {
  const { P, els, client, submit } = await formReady();
  await submit('short', 'short');
  assert.equal(els['reset-error'].textContent, P.MESSAGES.tooShort);
  assert.equal(els['reset-error'].hidden, false);
  await submit('longenough1', 'longenough2');
  assert.equal(els['reset-error'].textContent, P.MESSAGES.mismatch);
  assert.equal(client.calls.update.length, 0);
});

test('a good password: updateUser, then the done message', async () => {
  const { els, client, submit } = await formReady();
  assert.equal(await submit('new-password-1', 'new-password-1'), 'done');
  assert.deepEqual(client.calls.update, [{ password: 'new-password-1' }]);
  assert.deepEqual(visible(els), ['reset-done']);
  assert.equal(els['reset-password'].value, '');
});

test('the server refuses: same password and weak password say so; the form stays', async () => {
  let code = 'same_password';
  const { P, els, submit } = await formReady({ update: () => ({ data: {}, error: { status: 422, code } }) });
  assert.equal(await submit('new-password-1', 'new-password-1'), 'error');
  assert.equal(els['reset-error'].textContent, P.MESSAGES.samePassword);
  code = 'weak_password';
  await submit('new-password-1', 'new-password-1');
  assert.equal(els['reset-error'].textContent, P.MESSAGES.weakPassword);
  assert.deepEqual(visible(els), ['reset-form']);
  assert.equal(els['reset-submit'].disabled, false);
});

test('the session lapsed before saving: the expired message', async () => {
  const { P, els, submit } = await formReady({ update: () => ({ data: {}, error: { status: 403, code: 'session_not_found' } }) });
  assert.equal(await submit('new-password-1', 'new-password-1'), 'expired');
  assert.equal(els['reset-problem-text'].textContent, P.MESSAGES.expired);
});

// ── the static file ───────────────────────────────────────────────────

test('reset/index.html: noindex, no-referrer, memory-only session, anon key only', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'reset', 'index.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /persistSession: false/);
  assert.match(html, /detectSessionInUrl: false/);
  assert.match(html, /supabase-js@2\.\d+\.\d+\/dist\/umd\/supabase\.js/, 'a pinned v2, not a floating tag');
  assert.ok(!/service_role/.test(Buffer.from(html.match(/eyJ[\w-]+\.(eyJ[\w-]+)\./)[1], 'base64').toString()));
  assert.ok(html.includes('Your password is updated. Open Sakina and sign in with your new password.'));
  for (const id of IDS) assert.ok(html.includes(`id="${id}"`), id);
});
