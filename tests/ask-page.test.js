'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDocument, findAll, byClass } = require('./helpers/fake-dom.js');

// ---------------------------------------------------------------------
// Section 2c P3: their page, sakina.page/a/#<key> (src/ask-page.js).
// Founder-confirmed test list 2026-11-29, items 1–5 and 7–13 (item 6 is
// the layout checker, 14 the content file, 15–16 the app/server/e2e,
// 17 the existing suites + /get/ unchanged).
// ---------------------------------------------------------------------

const URL = 'https://proj.supabase.co/functions/v1/ask-page';
const KEY = 'OQeBgsm9ymTvYudcCbKEJWD2';
const STORE = 'sakina_ask_browser';

function freshModule() {
  delete require.cache[require.resolve('../src/ask-page.js')];
  return require('../src/ask-page.js');
}

function memoryStorage(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    map: m
  };
}

function reply(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body)
  });
}

const CATALOG = {
  version: 1,
  names: { 38: { ar: 'الشَّافِي', tr: 'Ash‑Shāfī' }, 15: { ar: 'الْحَيُّ', tr: 'Al‑Ḥayy' } },
  duas: {
    'illness-1': {
      ar_lines: ['أَذْهِبِ الْبَاسَ رَبَّ النَّاسِ،', 'اشْفِ وَأَنْتَ الشَّافِي،'],
      tr: 'Adh-hibil-ba\'sa Rabban-nas',
      en: 'Take away the disease, O the Lord of the people!',
      source: 'The Prophet’s du‘ā ﷺ · Bukhārī 5675'
    },
    'general-3': {
      ar_lines: ['رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً'],
      tr: 'Rabbana atina',
      en: 'Our Lord, give us good in this world',
      source: 'Qur’ān 2:201'
    },
    'grief-3': {
      ar_lines: ['اللَّهُمَّ اغْفِرْ لِي وَلَهُ'],
      tr: 'Allahummaghfir li wa lahu',
      en: 'O Allah, forgive me and him',
      source: 'The Prophet’s du‘ā ﷺ · Muslim 919'
    }
  }
};

const OPEN = {
  state: 'open',
  name_id: '38',
  tile_id: 'ill',
  dua_ref: 'illness-1',
  for_line: 'my mum’s surgery',
  asker_first_name: 'Ibrahim'
};

/** A fake ask-page endpoint: answers per action from `routes`; records calls. */
function fakeFetch(routes) {
  const calls = [];
  const fn = (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, options, body });
    const r = routes[body.action];
    if (typeof r === 'function') return r(body, calls);
    if (r === undefined) return reply(500, { error: 'server_error' });
    return reply(r[0], r[1]);
  };
  fn.calls = calls;
  return fn;
}

function env(over) {
  const doc = createDocument();
  const shell = doc.createElement('div');
  shell.className = 'page-shell ask-loading';
  const body = doc.createElement('body');
  const titles = [];
  const nav = [];
  const lit = [];
  let cleared = 0;
  const e = Object.assign(
    {
      document: doc,
      shell,
      body,
      url: URL,
      key: 'anon-key',
      fetch: fakeFetch({ view: [200, OPEN], ameen: [200, { ok: true }], name: [200, { ok: true }] }),
      storage: memoryStorage(),
      randomBytes: (n) => Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256),
      hash: '#' + KEY,
      // The old address-bar clear (removed 2026-12-01), kept as a spy: the page must never call it.
      clearHash: () => cleared++,
      setTitle: (t) => titles.push(t),
      reducedMotion: false,
      lanterns: (root) => lit.push(root),
      navigate: (u) => nav.push(u),
      catalog: () => Promise.resolve(CATALOG)
    },
    over
  );
  e.titles = titles;
  e.nav = nav;
  e.lit = lit;
  e.cleared = () => cleared;
  return e;
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const byId = (root, id) => findAll(root, (el) => el.getAttribute('id') === id)[0] || null;
const byBtn = (root, b) => findAll(root, (el) => el.getAttribute('data-btn') === b)[0] || null;
const shown = (el) => !!el && !el.hidden;
const text = (root, id) => {
  const el = byId(root, id);
  return el && !el.hidden ? el.textContent : null;
};

async function started(over) {
  const A = freshModule();
  const e = env(over);
  await A.start(e);
  await flush();
  return { A, e };
}

async function click(el) {
  assert.ok(el, 'element to click is missing');
  el.dispatch('click');
  await flush();
  await flush();
}

// ── A. 1–3 the link ───────────────────────────────────────────────────

test('1: #key asks the server ONCE (POST, anon key, the key only in the body) and shows A3 for open', async () => {
  const { e } = await started();
  assert.equal(e.fetch.calls.length, 1);
  const c = e.fetch.calls[0];
  assert.equal(c.url, URL);
  assert.equal(c.options.method, 'POST');
  assert.equal(c.options.headers.apikey, 'anon-key');
  assert.equal(c.options.headers.Authorization, 'Bearer anon-key');
  assert.equal(c.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(c.body, { action: 'view', key: KEY });
  assert.equal(byClass(e.shell, 'hero').length, 1, 'A3 hero');
  assert.ok(byBtn(e.shell, 'ameen'));
  assert.equal(e.shell.className, 'page-shell', 'the loading mask is lifted');
  assert.equal(e.body.className, 'pg-open', 'A3 is not a pool page');
  assert.equal(e.lit.length, 1, 'the lantern string is drawn once the view is in the page');
});

for (const [state, view, title, pool] of [
  ['closed', { state: 'closed', for_line: 'my mum’s surgery', asker_first_name: 'Ibrahim' }, 'This du‘ā is closed.', true],
  ['answered', { state: 'answered', for_line: 'my mum’s surgery', asker_first_name: 'Ibrahim', thank_note: 'She came home.' }, 'Alhamdulillah, answered', true],
  ['closed30', { state: 'closed30' }, 'This du‘ā is closed.', true]
]) {
  test(`1: a ${state} link shows its own page (A9 family), one request`, async () => {
    const { e } = await started({ fetch: fakeFetch({ view: [200, view] }) });
    assert.equal(e.fetch.calls.length, 1);
    assert.equal(text(e.shell, 'title'), title);
    assert.equal(byClass(e.shell, 'hero').length, 0);
    assert.equal(e.body.className, pool ? 'pg-pool' : 'pg-open');
    assert.ok(byBtn(e.shell, 'own-dua'));
  });
}

// Founder decision 2026-12-01 (SIMFIX B3): the key STAYS in the address
// bar's fragment, so a reload (pull-to-refresh, iOS restoring the tab)
// still opens the du‘ā. The visitor already has the link, and the page's
// no-referrer policy keeps it from other sites. It never reaches the title,
// storage, a query string or a referrer.
test('2: the key stays in the fragment (founder 2026-12-01); it is never in the title, storage, a query string or a referrer', async () => {
  const { e } = await started();
  assert.equal(e.cleared(), 0, 'the fragment is never cleared');
  await click(byBtn(e.shell, 'ameen'));
  await click(byId(e.shell, 'nameLink'));
  byId(e.shell, 'nameInput').value = 'Maryam';
  await click(byId(e.shell, 'leaveBtn'));
  assert.deepEqual([...e.storage.map.keys()], [STORE], 'one storage key: the browser id');
  for (const v of e.storage.map.values()) assert.ok(!v.includes(KEY));
  for (const t of e.titles) assert.ok(!t.includes(KEY), t);
  for (const c of e.fetch.calls) {
    assert.equal(c.url, URL, 'the key never rides in the URL');
    assert.ok(!c.url.includes('?'), 'no query string');
    assert.equal(c.body.key, KEY);
  }
  assert.equal(e.fetch.calls.length, 3);
});

// SIMFIX B3 (sim 2026-12-01, X3): Safari ↻ on an OPEN link showed "This
// du‘ā is closed." because the first load had cleared the fragment, so the
// reload found no key. The browser's address bar is modelled here: the old
// page's clearHash() emptied it; a reload re-runs start() with whatever the
// address bar still holds.
test('2: a reload of an open link (start() again with the address bar as left) shows the open page, not closed', async () => {
  const bar = { hash: '#' + KEY };
  const storage = memoryStorage();
  const load = () => started({ storage, hash: bar.hash, clearHash: () => { bar.hash = ''; } });
  const first = await load();
  assert.ok(byBtn(first.e.shell, 'ameen'), 'first load: A3');
  assert.equal(bar.hash, '#' + KEY, 'the key is still in the address bar');
  const reload = await load();
  assert.equal(reload.e.fetch.calls.length, 1, 'the reload asks the server for the same key');
  assert.deepEqual(reload.e.fetch.calls[0].body, { action: 'view', key: KEY });
  assert.equal(byClass(reload.e.shell, 'hero').length, 1, 'the reload shows A3');
  assert.ok(byBtn(reload.e.shell, 'ameen'), 'Ameen is still there');
  assert.notEqual(text(reload.e.shell, 'title'), 'This du‘ā is closed.');
});

test('2: the title is the page’s own words, never the key (named and name-off)', async () => {
  const named = await started();
  assert.deepEqual(named.e.titles, ['Ibrahim asks for your du‘ā']);
  const off = await started({ fetch: fakeFetch({ view: [200, Object.assign({}, OPEN, { asker_first_name: undefined })] }) });
  assert.deepEqual(off.e.titles, ['Please make du‘ā']);
});

test('3: a missing or garbled key shows the long-closed page without asking; an unknown one looks the same', async () => {
  const signature = (e) => [e.body.className, text(e.shell, 'kicker'), text(e.shell, 'title'), text(e.shell, 'forLine'), text(e.shell, 'note'), !!byBtn(e.shell, 'own-dua')];
  const unknown = await started({ fetch: fakeFetch({ view: [200, { state: 'closed30' }] }) });
  assert.equal(unknown.e.fetch.calls.length, 1);
  for (const hash of ['', '#', '#not a key!', '#short', '#' + 'A'.repeat(65), '#%3Cscript%3E']) {
    const { e } = await started({ hash });
    assert.equal(e.fetch.calls.length, 0, `no request for "${hash}"`);
    assert.deepEqual(signature(e), signature(unknown.e), `"${hash}"`);
  }
  assert.deepEqual(signature(unknown.e), ['pg-pool', null, 'This du‘ā is closed.', null, null, true]);
});

test('3: parseKey accepts only a URL-safe key of 16–64 characters', () => {
  const A = freshModule();
  assert.equal(A.parseKey('#' + KEY), KEY);
  assert.equal(A.parseKey(KEY), KEY);
  for (const bad of [null, undefined, '', '#', '#abc', '#' + KEY + '!', '#a b' + KEY]) {
    assert.equal(A.parseKey(bad), null, String(bad));
  }
});

// ── B. 4–5 the open page ──────────────────────────────────────────────

test('4: the open page: the du‘ā from the catalogue via dua_ref (one clause per line), its source (ﷺ marked), the for-line, the asker', async () => {
  const { e } = await started();
  assert.equal(text(e.shell, 'eyebrow'), 'Ibrahim asks for your du‘ā');
  assert.equal(text(e.shell, 'forLine'), 'for my mum’s surgery');
  const ar = byId(e.shell, 'duaAr');
  assert.deepEqual(ar.childNodes.map((d) => d.textContent), CATALOG.duas['illness-1'].ar_lines);
  assert.equal(text(e.shell, 'duaTranslit'), CATALOG.duas['illness-1'].tr);
  assert.equal(text(e.shell, 'duaEn'), CATALOG.duas['illness-1'].en);
  const src = byId(e.shell, 'duaSrc');
  assert.equal(src.textContent, 'The Prophet’s du‘ā ﷺ · Bukhārī 5675');
  assert.equal(byClass(src, 'saw').length, 1);
  assert.equal(byClass(src, 'saw')[0].textContent, 'ﷺ');
});

test('4: name off → the name-off wording, never a name', async () => {
  const v = Object.assign({}, OPEN);
  delete v.asker_first_name;
  const { e } = await started({ fetch: fakeFetch({ view: [200, v] }) });
  assert.equal(text(e.shell, 'eyebrow'), 'Please make du‘ā');
  assert.ok(!/Ibrahim/.test(e.shell.textContent));
});

test('4: the model resolves the Name (Arabic + marked transliteration) from name_id', () => {
  const A = freshModule();
  const m = A.pageModel(OPEN, CATALOG);
  assert.deepEqual(m.name, { ar: 'الشَّافِي', tr: 'Ash‑Shāfī' });
  assert.equal(A.pageModel(Object.assign({}, OPEN, { name_id: '9999' }), CATALOG).name, null);
});

test('4: another dua_ref shows that du‘ā; a missing or unknown one falls back to general-3 (the resolver’s own default)', () => {
  const A = freshModule();
  assert.equal(A.pageModel(Object.assign({}, OPEN, { dua_ref: 'grief-3' }), CATALOG).dua.source, 'The Prophet’s du‘ā ﷺ · Muslim 919');
  const none = Object.assign({}, OPEN);
  delete none.dua_ref;
  assert.equal(A.pageModel(none, CATALOG).dua.en, CATALOG.duas['general-3'].en);
  assert.equal(A.pageModel(Object.assign({}, OPEN, { dua_ref: 'nope-1' }), CATALOG).dua.en, CATALOG.duas['general-3'].en);
});

test('5: own words appear only when sent, labelled not scripture (named / name-off)', async () => {
  const plain = await started();
  assert.equal(byId(plain.e.shell, 'ownBox').hidden, true);
  const own = await started({ fetch: fakeFetch({ view: [200, Object.assign({}, OPEN, { own_words: 'Please remember her tonight.' })] }) });
  assert.equal(byId(own.e.shell, 'ownBox').hidden, false);
  assert.equal(text(own.e.shell, 'ownLabel'), 'Written from Ibrahim’s words · not scripture');
  assert.equal(text(own.e.shell, 'ownQuote'), 'Please remember her tonight.');
  const v = Object.assign({}, OPEN, { own_words: 'Words.' });
  delete v.asker_first_name;
  const off = await started({ fetch: fakeFetch({ view: [200, v] }) });
  assert.equal(text(off.e.shell, 'ownLabel'), 'Written for this du‘ā · not scripture');
});

test('every word from the server is TEXT (never parsed as markup)', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const { e } = await started({
    fetch: fakeFetch({ view: [200, Object.assign({}, OPEN, { own_words: evil, for_line: evil, asker_first_name: evil })] })
  });
  assert.equal(text(e.shell, 'ownQuote'), evil);
  assert.equal(findAll(e.shell, (el) => el.tagName === 'IMG').length, 0);
});

// ── C. 7–9 Ameen and the name ─────────────────────────────────────────

test('7: Ameen records it (action ameen + this browser) and plays the landing; a double tap sends once', async () => {
  const { e } = await started();
  const btn = byBtn(e.shell, 'ameen');
  btn.dispatch('click');
  btn.dispatch('click');
  await flush();
  await flush();
  const ameens = e.fetch.calls.filter((c) => c.body.action === 'ameen');
  assert.equal(ameens.length, 1);
  assert.deepEqual(Object.keys(ameens[0].body).sort(), ['action', 'browser', 'key']);
  assert.match(ameens[0].body.browser, /^[A-Za-z0-9_-]{22,}$/);
  assert.equal(text(e.shell, 'headline'), 'آمين');
  assert.equal(text(e.shell, 'sub'), 'Your Ameen is with Ibrahim’s du‘ā.');
  assert.match(byId(e.shell, 'pool').className, /\bland\b/);
  assert.match(byId(e.shell, 'sheet').className, /\bwill-rise\b/);
  assert.equal(e.body.className, 'pg-pool');
  assert.deepEqual(e.titles.slice(-1), ['Your Ameen is with Ibrahim’s du‘ā']);
});

test('7: reduced motion → the joined page with the sheet already up, no landing', async () => {
  const { e } = await started({ reducedMotion: true });
  await click(byBtn(e.shell, 'ameen'));
  assert.doesNotMatch(byId(e.shell, 'pool').className, /\bland\b/);
  assert.doesNotMatch(byId(e.shell, 'sheet').className, /will-rise/);
});

test('7: the same browser again sends the same browser id (the server counts it once) and still shows joined', async () => {
  const storage = memoryStorage();
  const first = await started({ storage });
  await click(byBtn(first.e.shell, 'ameen'));
  const second = await started({ storage, randomBytes: () => { throw new Error('must reuse the stored id'); } });
  await click(byBtn(second.e.shell, 'ameen'));
  const a = first.e.fetch.calls.find((c) => c.body.action === 'ameen').body.browser;
  const b = second.e.fetch.calls.find((c) => c.body.action === 'ameen').body.browser;
  assert.equal(a, b);
  assert.equal(text(second.e.shell, 'headline'), 'آمين');
});

test('7: browserId — 24 URL-safe characters from the random source, kept under one key; storage down → in memory', () => {
  const A = freshModule();
  const s = memoryStorage();
  const id = A.browserId(s, (n) => Array.from({ length: n }, (_, i) => i * 13));
  assert.match(id, /^[A-Za-z0-9_-]{24}$/);
  assert.equal(s.getItem(STORE), id);
  assert.equal(A.browserId(s, () => { throw new Error('no'); }), id);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.match(A.browserId(broken, (n) => Array.from({ length: n }, () => 7)), /^[A-Za-z0-9_-]{24}$/);
  s.setItem(STORE, 'tampered value!');
  assert.notEqual(A.browserId(s, (n) => Array.from({ length: n }, () => 1)), 'tampered value!');
});

test('7: storage that throws still lets the page say Ameen', async () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const { e } = await started({ storage: broken });
  await click(byBtn(e.shell, 'ameen'));
  assert.equal(text(e.shell, 'headline'), 'آمين');
});

test('8: leave your name → the field → Leave it → action name → the done line', async () => {
  const { e } = await started();
  await click(byBtn(e.shell, 'ameen'));
  assert.equal(byId(e.shell, 'nameLink').textContent, 'Leave your name for Ibrahim');
  await click(byId(e.shell, 'nameLink'));
  assert.match(byId(e.shell, 'nameFieldRow').className, /\bopen\b/);
  assert.equal(text(e.shell, 'nameHint'), 'First name only. Ibrahim sees it with your lantern.');
  byId(e.shell, 'nameInput').value = '   ';
  await click(byId(e.shell, 'leaveBtn'));
  assert.equal(e.fetch.calls.filter((c) => c.body.action === 'name').length, 0, 'empty: nothing sent');
  byId(e.shell, 'nameInput').value = '  Maryam   bint  Ali ';
  await click(byId(e.shell, 'leaveBtn'));
  const sent = e.fetch.calls.filter((c) => c.body.action === 'name');
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body, { action: 'name', key: KEY, browser: e.fetch.calls[1].body.browser, name: 'Maryam bint Ali' });
  assert.equal(text(e.shell, 'nameDone'), '✓ Ibrahim will see Maryam bint Ali');
  assert.match(byId(e.shell, 'nameDone').className, /\bopen\b/);
  assert.doesNotMatch(byId(e.shell, 'nameFieldRow').className, /\bopen\b/);
});

test('8: name off → "Leave your name", its own hint and done line', async () => {
  const v = Object.assign({}, OPEN);
  delete v.asker_first_name;
  const { e } = await started({ fetch: fakeFetch({ view: [200, v], ameen: [200, { ok: true }], name: [200, { ok: true }] }) });
  await click(byBtn(e.shell, 'ameen'));
  assert.equal(text(e.shell, 'sub'), 'Your Ameen is with this du‘ā.');
  assert.equal(byId(e.shell, 'nameLink').textContent, 'Leave your name');
  await click(byId(e.shell, 'nameLink'));
  assert.equal(text(e.shell, 'nameHint'), 'First name only. It shows with your lantern.');
  byId(e.shell, 'nameInput').value = 'Huda';
  await click(byId(e.shell, 'leaveBtn'));
  assert.equal(text(e.shell, 'nameDone'), '✓ Your name is with your lantern.');
  assert.ok(!/Ibrahim/.test(e.shell.textContent));
});

for (const [reason, line] of [
  ['empty', 'Write your first name first.'],
  ['too_long', 'That’s too long. Just your first name.'],
  ['link', 'Just your first name, no links.'],
  ['digit', 'Just your first name, no numbers.'],
  ['emoji', 'Just your first name, no emoji.'],
  ['blocked', 'Please use a different name.']
]) {
  test(`8: a refused name (${reason}) shows a plain reason and keeps the field open`, async () => {
    const { e } = await started({
      fetch: fakeFetch({ view: [200, OPEN], ameen: [200, { ok: true }], name: [422, { error: 'bad_name', reason }] })
    });
    await click(byBtn(e.shell, 'ameen'));
    await click(byId(e.shell, 'nameLink'));
    byId(e.shell, 'nameInput').value = 'x';
    await click(byId(e.shell, 'leaveBtn'));
    assert.equal(text(e.shell, 'nameHint'), line);
    assert.match(byId(e.shell, 'nameFieldRow').className, /\bopen\b/);
    assert.ok(!shown(byId(e.shell, 'nameDone')) || !/open/.test(byId(e.shell, 'nameDone').className));
  });
}

test('8: already_named → "Your name is already with your lantern." as the done line', async () => {
  const { e } = await started({
    fetch: fakeFetch({ view: [200, OPEN], ameen: [200, { ok: true }], name: [422, { error: 'bad_name', reason: 'already_named' }] })
  });
  await click(byBtn(e.shell, 'ameen'));
  await click(byId(e.shell, 'nameLink'));
  byId(e.shell, 'nameInput').value = 'Yusuf';
  await click(byId(e.shell, 'leaveBtn'));
  assert.equal(text(e.shell, 'nameDone'), 'Your name is already with your lantern.');
  assert.doesNotMatch(byId(e.shell, 'nameFieldRow').className, /\bopen\b/);
});

test('9: a link closed in the meantime: Ameen → 409 → the closed page (read again)', async () => {
  let views = 0;
  const { e } = await started({
    fetch: fakeFetch({
      view: () => reply(200, ++views === 1 ? OPEN : { state: 'closed', for_line: 'my mum’s surgery', asker_first_name: 'Ibrahim' }),
      ameen: [409, { error: 'closed' }]
    })
  });
  await click(byBtn(e.shell, 'ameen'));
  await flush();
  assert.equal(text(e.shell, 'title'), 'This du‘ā is closed.');
  assert.equal(text(e.shell, 'kicker'), 'Ibrahim’s du‘ā');
  assert.deepEqual(e.fetch.calls.map((c) => c.body.action), ['view', 'ameen', 'view']);
});

test('9: closed while naming → 409 → the closed page', async () => {
  let views = 0;
  const { e } = await started({
    fetch: fakeFetch({
      view: () => reply(200, ++views === 1 ? OPEN : { state: 'answered', asker_first_name: 'Ibrahim', thank_note: 'Thank you.' }),
      ameen: [200, { ok: true }],
      name: [409, { error: 'closed' }]
    })
  });
  await click(byBtn(e.shell, 'ameen'));
  await click(byId(e.shell, 'nameLink'));
  byId(e.shell, 'nameInput').value = 'Huda';
  await click(byId(e.shell, 'leaveBtn'));
  await flush();
  assert.equal(text(e.shell, 'title'), 'Alhamdulillah, answered');
});

test('9: a 409 whose fresh read still says open shows the plain closed page (never A3 again)', async () => {
  const { e } = await started({ fetch: fakeFetch({ view: [200, OPEN], ameen: [409, { error: 'closed' }] }) });
  await click(byBtn(e.shell, 'ameen'));
  await flush();
  assert.equal(text(e.shell, 'title'), 'This du‘ā is closed.');
  assert.equal(byClass(e.shell, 'hero').length, 0);
});

// ── D. 10–12 closed / answered / 30 days ──────────────────────────────

test('10: closed: kicker, for-line under the title, the note (in quotes) from the asker; no answered line', async () => {
  const { e } = await started({
    fetch: fakeFetch({ view: [200, { state: 'closed', for_line: 'my mum’s surgery', asker_first_name: 'Ibrahim', thank_note: 'Jazākum Allāhu khayran for your Ameen.' }] })
  });
  assert.equal(text(e.shell, 'kicker'), 'Ibrahim’s du‘ā');
  assert.equal(text(e.shell, 'title'), 'This du‘ā is closed.');
  assert.equal(text(e.shell, 'forLine'), 'for my mum’s surgery');
  assert.equal(text(e.shell, 'fromLabel'), 'From Ibrahim');
  assert.equal(text(e.shell, 'note'), '“Jazākum Allāhu khayran for your Ameen.”');
  assert.equal(text(e.shell, 'closedLine'), null);
  assert.deepEqual(e.titles, ['This du‘ā is closed']);
});

test('10: closed with no note: no note and no "From"; name off: THIS DU‘Ā / A NOTE OF THANKS', async () => {
  const none = await started({ fetch: fakeFetch({ view: [200, { state: 'closed', for_line: 'x', asker_first_name: 'Ibrahim' }] }) });
  assert.equal(text(none.e.shell, 'note'), null);
  assert.equal(text(none.e.shell, 'fromLabel'), null);
  const off = await started({ fetch: fakeFetch({ view: [200, { state: 'closed', for_line: 'x', thank_note: 'Thanks.' }] }) });
  assert.equal(text(off.e.shell, 'kicker'), 'This du‘ā');
  assert.equal(text(off.e.shell, 'fromLabel'), 'A note of thanks');
});

test('11: "Alhamdulillah, answered" only for the answered state (Thank-Yes), with the closed line under the note', async () => {
  const { e } = await started({
    fetch: fakeFetch({ view: [200, { state: 'answered', for_line: 'my mum’s surgery', asker_first_name: 'Ibrahim', thank_note: 'She came home on Sunday.' }] })
  });
  assert.equal(text(e.shell, 'title'), 'Alhamdulillah, answered');
  assert.equal(text(e.shell, 'closedLine'), 'This du‘ā is closed.');
  const A = freshModule();
  for (const state of ['open', 'closed', 'closed30']) {
    assert.notEqual(A.pageModel({ state, thank_note: 'x' }, CATALOG).title, 'Alhamdulillah, answered', state);
  }
});

test('12: 30 days: only "This du‘ā is closed." and Bring your own du‘ā → /get/?src=ask_page', async () => {
  const { e } = await started({ fetch: fakeFetch({ view: [200, { state: 'closed30', asker_first_name: 'Ibrahim', for_line: 'x', thank_note: 'y' }] }) });
  assert.equal(text(e.shell, 'title'), 'This du‘ā is closed.');
  for (const id of ['kicker', 'forLine', 'fromLabel', 'note', 'closedLine']) assert.equal(text(e.shell, id), null, id);
  assert.ok(!/Ibrahim/.test(e.shell.textContent));
  const btn = byBtn(e.shell, 'own-dua');
  assert.equal(btn.textContent, 'Bring your own du‘ā');
  await click(btn);
  assert.deepEqual(e.nav, ['/get/?src=ask_page']);
});

test('12: Bring your own du‘ā goes to /get/?src=ask_page from the joined page too', async () => {
  const { e } = await started();
  await click(byBtn(e.shell, 'ameen'));
  await click(byBtn(e.shell, 'own-dua'));
  assert.deepEqual(e.nav, ['/get/?src=ask_page']);
});

// ── E. 13 errors ──────────────────────────────────────────────────────

test('13: the view can’t reach Sakina → the Try again line; Try again repeats the view and shows the page', async () => {
  let n = 0;
  const { e } = await started({
    fetch: fakeFetch({ view: () => (++n === 1 ? Promise.reject(new TypeError('Failed to fetch')) : reply(200, OPEN)) })
  });
  assert.equal(text(e.shell, 'title'), 'Couldn’t reach Sakina. Try again.');
  const retry = byBtn(e.shell, 'retry');
  assert.equal(retry.textContent, 'Try again');
  await click(retry);
  assert.equal(text(e.shell, 'eyebrow'), 'Ibrahim asks for your du‘ā');
  assert.deepEqual(e.fetch.calls.map((c) => c.body.action), ['view', 'view']);
});

test('13: a server_error (500), a bad answer or a missing catalogue read as can’t reach', async () => {
  for (const over of [
    { fetch: fakeFetch({ view: [500, { error: 'server_error' }] }) },
    { fetch: fakeFetch({ view: () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new Error('bad json')) }) }) },
    { catalog: () => Promise.reject(new Error('404')) }
  ]) {
    const { e } = await started(over);
    assert.equal(text(e.shell, 'title'), 'Couldn’t reach Sakina. Try again.');
  }
});

test('13: too many (429) on the view → the wait line', async () => {
  const { e } = await started({ fetch: fakeFetch({ view: [429, { error: 'too_many' }] }) });
  assert.equal(text(e.shell, 'title'), 'Too many tries just now. Try again in a minute.');
});

test('13: Ameen can’t reach → the line + Try again on the button; the retry sends Ameen again and lands', async () => {
  let n = 0;
  const { e } = await started({
    fetch: fakeFetch({ view: [200, OPEN], ameen: () => (++n === 1 ? Promise.reject(new TypeError('offline')) : reply(200, { ok: true })) })
  });
  await click(byBtn(e.shell, 'ameen'));
  assert.equal(text(e.shell, 'askErr'), 'Couldn’t reach Sakina. Try again.');
  assert.equal(byBtn(e.shell, 'ameen').textContent, 'Try again');
  await click(byBtn(e.shell, 'ameen'));
  assert.equal(text(e.shell, 'headline'), 'آمين');
  assert.deepEqual(e.fetch.calls.map((c) => c.body.action), ['view', 'ameen', 'ameen']);
});

test('13: Ameen too many → the wait line; the button stays Ameen', async () => {
  const { e } = await started({ fetch: fakeFetch({ view: [200, OPEN], ameen: [429, { error: 'too_many' }] }) });
  await click(byBtn(e.shell, 'ameen'));
  assert.equal(text(e.shell, 'askErr'), 'Too many tries just now. Try again in a minute.');
  assert.equal(byBtn(e.shell, 'ameen').textContent, 'Ameen');
});

test('13: the name can’t reach → the line in the hint + Try again; the retry sends it again', async () => {
  let n = 0;
  const { e } = await started({
    fetch: fakeFetch({ view: [200, OPEN], ameen: [200, { ok: true }], name: () => (++n === 1 ? reply(500, { error: 'server_error' }) : reply(200, { ok: true })) })
  });
  await click(byBtn(e.shell, 'ameen'));
  await click(byId(e.shell, 'nameLink'));
  byId(e.shell, 'nameInput').value = 'Huda';
  await click(byId(e.shell, 'leaveBtn'));
  assert.equal(text(e.shell, 'nameHint'), 'Couldn’t reach Sakina. Try again.');
  assert.equal(byId(e.shell, 'leaveBtn').textContent, 'Try again');
  await click(byId(e.shell, 'leaveBtn'));
  assert.equal(text(e.shell, 'nameDone'), '✓ Ibrahim will see Huda');
});

test('13: the name too many → the wait line in the hint', async () => {
  const { e } = await started({ fetch: fakeFetch({ view: [200, OPEN], ameen: [200, { ok: true }], name: [429, { error: 'too_many' }] }) });
  await click(byBtn(e.shell, 'ameen'));
  await click(byId(e.shell, 'nameLink'));
  byId(e.shell, 'nameInput').value = 'Huda';
  await click(byId(e.shell, 'leaveBtn'));
  assert.equal(text(e.shell, 'nameHint'), 'Too many tries just now. Try again in a minute.');
});

// ── no client analytics (decision 5) ──────────────────────────────────

test('5 (decision): the page talks only to the ask-page endpoint — nothing else is fetched', async () => {
  const { e } = await started();
  await click(byBtn(e.shell, 'ameen'));
  for (const c of e.fetch.calls) assert.equal(c.url, URL);
  const src = require('node:fs').readFileSync(require.resolve('../src/ask-page.js'), 'utf8');
  assert.doesNotMatch(src, /mixpanel|gtag|analytics|sendBeacon|innerHTML|insertAdjacentHTML|document\.write/i);
});
