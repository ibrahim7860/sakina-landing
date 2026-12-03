'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDocument } = require('./helpers/fake-dom.js');

// ---------------------------------------------------------------------
// The invite page, sakina.page/r/#<code> (src/invite-page.js).
// Founder 2026-12-02: the app shares https://sakina.page/r/#CODE; the page
// opens the app (sakina://r/CODE) if installed, else offers the stores.
// GitHub Pages cannot route /r/CODE to one page, so the code rides in the
// fragment (the same form as /a/#key). ?c=CODE is read too.
// ---------------------------------------------------------------------

function freshModule() {
  delete require.cache[require.resolve('../src/invite-page.js')];
  return require('../src/invite-page.js');
}

// The page's own elements, as r/index.html has them (ids only).
function page() {
  const doc = createDocument();
  const els = {};
  for (const id of ['invite-code', 'invite-copy', 'invite-open', 'invite-has-code', 'invite-missing']) {
    els[id] = doc.createElement(id === 'invite-open' ? 'a' : 'div');
  }
  els['invite-copy'].textContent = 'Copy';
  els['invite-open'].setAttribute('href', 'sakina://r/');
  els['invite-missing'].hidden = true;
  doc.getElementById = (id) => els[id] || null;
  return { doc, els };
}

// ── the code ──────────────────────────────────────────────────────────

test('parseCode: the fragment form the app shares', () => {
  const P = freshModule();
  assert.equal(P.parseCode('#ABCD2345', ''), 'ABCD2345');
});

test('parseCode: ?c=CODE too; the fragment wins', () => {
  const P = freshModule();
  assert.equal(P.parseCode('', '?c=ABCD2345'), 'ABCD2345');
  assert.equal(P.parseCode('#WXYZ6789', '?c=ABCD2345'), 'WXYZ6789');
});

test('parseCode: typed lower-case and stray spaces are forgiven', () => {
  const P = freshModule();
  assert.equal(P.parseCode('#abcd2345', ''), 'ABCD2345');
  assert.equal(P.parseCode('#%20ABCD2345%20', ''), 'ABCD2345');
});

test('parseCode: the app’s alphabet and length only (A–Z without I/O, 2–9, ≤16)', () => {
  const P = freshModule();
  for (const bad of ['', '#', '#ABCD-345', '#AICD2345', '#A0CD2345', '#A1CD2345',
    '#' + 'A'.repeat(17), '#<script>', '#ABCD%2F2345', '#%E0%A4%A']) {
    assert.equal(P.parseCode(bad, ''), null, bad);
  }
  assert.equal(P.parseCode('#' + 'A'.repeat(16), ''), 'A'.repeat(16));
});

// ── the page ──────────────────────────────────────────────────────────

test('a code: shown large, "Open in Sakina" tries sakina://r/<code>', () => {
  const P = freshModule();
  const { doc, els } = page();
  P.start({ document: doc, hash: '#ABCD2345', search: '' });
  assert.equal(els['invite-code'].textContent, 'ABCD2345');
  assert.equal(els['invite-open'].getAttribute('href'), 'sakina://r/ABCD2345');
  assert.equal(els['invite-has-code'].hidden, false);
  assert.equal(els['invite-missing'].hidden, true);
});

test('Copy writes the code and says so', async () => {
  const P = freshModule();
  const { doc, els } = page();
  const written = [];
  P.start({
    document: doc,
    hash: '#ABCD2345',
    search: '',
    clipboard: { writeText: (t) => { written.push(t); return Promise.resolve(); } }
  });
  els['invite-copy'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(written, ['ABCD2345']);
  assert.equal(els['invite-copy'].textContent, 'Copied');
});

test('Copy with no clipboard (or a refusal) never throws and keeps “Copy”', async () => {
  const P = freshModule();
  for (const clipboard of [undefined, { writeText: () => Promise.reject(new Error('denied')) }]) {
    const { doc, els } = page();
    P.start({ document: doc, hash: '#ABCD2345', search: '', clipboard });
    assert.doesNotThrow(() => els['invite-copy'].dispatch('click'));
    await new Promise((r) => setImmediate(r));
    assert.equal(els['invite-copy'].textContent, 'Copy');
  }
});

test('no or a bad code: the code and Open are hidden, the stores stay', () => {
  const P = freshModule();
  for (const hash of ['', '#', '#not-a-code']) {
    const { doc, els } = page();
    P.start({ document: doc, hash, search: '' });
    assert.equal(els['invite-has-code'].hidden, true, hash);
    assert.equal(els['invite-missing'].hidden, false, hash);
    assert.equal(els['invite-code'].textContent, '', hash);
    assert.equal(els['invite-open'].getAttribute('href'), 'sakina://r/', hash);
  }
});

test('the code is text, never markup (fake-dom throws on any HTML parsing)', () => {
  const P = freshModule();
  const { doc } = page();
  assert.doesNotThrow(() => P.start({ document: doc, hash: '#ABCD2345', search: '' }));
});

test('missing elements are tolerated (a cached older page)', () => {
  const P = freshModule();
  const doc = createDocument();
  doc.getElementById = () => null;
  assert.doesNotThrow(() => P.start({ document: doc, hash: '#ABCD2345', search: '' }));
});
