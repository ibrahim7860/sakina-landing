/**
 * "Ask others for du‘ā" — their page (Section 2c P3), sakina.page/a/#<key>.
 *
 * Someone shared a du‘ā from the app; this page shows it (A3), records their
 * Ameen (A4), lets them leave a first name (A4b) and shows a closed link as
 * closed (A9 / A9b / A9c). The look is the approved prototype's, element for
 * element (a/styles.css); this file only builds those elements and talks to
 * the `ask-page` edge function.
 *
 * THE KEY IS THE ONLY SECRET. It is read from the URL fragment (never sent
 * to this site's server) and stays there, so a reload still opens the du‘ā
 * (founder decision 2026-12-01: the visitor already has the link, and the
 * page's no-referrer policy keeps it from other sites). It is never put in
 * storage, the title, a query string or the referrer. It leaves the browser
 * in exactly one place: the JSON body of a POST to the ask-page function.
 *
 * NO TRACKING. The server counts page opened / Ameen / name. This file
 * fetches nothing but the ask-page endpoint (the page's own catalog.json is
 * read by the caller) and stores one thing: a random browser id, so the
 * same browser's Ameen counts once.
 *
 * EVERY WORD FROM THE SERVER IS TEXT: nodes are built with createElement and
 * filled with textContent only (tests/ask-page.test.js fails on any markup
 * parsing API).
 *
 * No dependencies, no globals read: the page passes in document, fetch,
 * storage, randomness, the hash and the motion preference. Pinned by
 * tests/ask-page.test.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SakinaAskPage = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BROWSER_KEY = 'sakina_ask_browser';
  var KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
  var BROWSER_PATTERN = /^[A-Za-z0-9_-]{22,128}$/;
  var FALLBACK_DUA = 'general-3';
  var GET_URL = '/get/?src=ask_page';

  // Every user-visible string. The prototype's (board-approved) strings are
  // verbatim; the error and name-refusal lines are new (P3 report §strings).
  var COPY = {
    askedBy: function (n) { return n + ' asks for your du‘ā'; },
    nameOffEyebrow: 'Please make du‘ā',
    ownNamed: function (n) { return 'Written from ' + n + '’s words · not scripture'; },
    ownNameOff: 'Written for this du‘ā · not scripture',
    ameen: 'Ameen',
    headline: 'آمين',
    joinedNamed: function (n) { return 'Your Ameen is with ' + n + '’s du‘ā.'; },
    joinedNameOff: 'Your Ameen is with this du‘ā.',
    angelEyebrow: 'The Prophet ﷺ said',
    angelQuote: '“Whoever prays for his brother in his absence, the angel appointed to him says: Āmīn, and for you the same.”',
    angelSource: 'Ṣaḥīḥ Muslim 2732',
    ownDua: 'Bring your own du‘ā',
    nameLinkNamed: 'Leave your name for ',
    nameLinkNameOff: 'Leave your name',
    namePlaceholder: 'First name',
    leaveIt: 'Leave it',
    nameHintNamed: function (n) { return 'First name only. ' + n + ' sees it with your lantern.'; },
    nameHintNameOff: 'First name only. It shows with your lantern.',
    nameDoneNamed: function (asker, name) { return '✓ ' + asker + ' will see ' + name; },
    nameDoneNameOff: '✓ Your name is with your lantern.',
    alreadyNamed: 'Your name is already with your lantern.',
    nameRefused: {
      empty: 'Write your first name first.',
      too_long: 'That’s too long. Just your first name.',
      link: 'Just your first name, no links.',
      digit: 'Just your first name, no numbers.',
      emoji: 'Just your first name, no emoji.',
      blocked: 'Please use a different name.'
    },
    kickerNamed: function (n) { return n + '’s du‘ā'; },
    kickerNameOff: 'This du‘ā',
    fromNamed: function (n) { return 'From ' + n; },
    fromNameOff: 'A note of thanks',
    closedTitle: 'This du‘ā is closed.',
    answeredTitle: 'Alhamdulillah, answered',
    unreachable: 'Couldn’t reach Sakina. Try again.',
    tooMany: 'Too many tries just now. Try again in a minute.',
    tryAgain: 'Try again',
    titleOpenNameOff: 'Please make du‘ā',
    titleClosed: 'This du‘ā is closed',
    titleJoinedNamed: function (n) { return 'Your Ameen is with ' + n + '’s du‘ā'; }
  };

  // ── the key, the browser ──────────────────────────────────────────────

  /** '#<key>' → the key, or null when missing / garbled. */
  function parseKey(hash) {
    var k = String(hash == null ? '' : hash).replace(/^#/, '');
    return KEY_PATTERN.test(k) ? k : null;
  }

  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function base64url(bytes) {
    var out = '';
    for (var i = 0; i + 2 < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
    }
    return out;
  }

  /**
   * This browser's random id: 18 bytes from the injected CSPRNG → 24
   * URL-safe characters, kept under one storage key and reused for every
   * link. Storage unavailable → a fresh id for this page only.
   */
  function browserId(storage, randomBytes) {
    try {
      var saved = storage && storage.getItem(BROWSER_KEY);
      if (saved && BROWSER_PATTERN.test(saved)) return saved;
    } catch (_) {
      // Storage refused (private mode, blocked): fall through.
    }
    var id = base64url(randomBytes(18));
    try {
      if (storage) storage.setItem(BROWSER_KEY, id);
    } catch (_) {
      // In memory only.
    }
    return id;
  }

  // ── the endpoint ──────────────────────────────────────────────────────

  /**
   * cfg: { url, key (the public anon key), fetch }. Every call resolves (never
   * rejects) to { ok: true, body } or { ok: false, error } where error is
   * 'closed' (409), 'too_many' (429), 'bad_name' (+ reason, 422) or
   * 'unreachable' (no answer, 5xx, anything else).
   */
  function createApi(cfg) {
    function call(body) {
      var p;
      try {
        p = Promise.resolve(
          cfg.fetch(cfg.url, {
            method: 'POST',
            headers: {
              apikey: cfg.key,
              Authorization: 'Bearer ' + cfg.key,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(body),
            credentials: 'omit',
            cache: 'no-store',
            referrerPolicy: 'no-referrer'
          })
        );
      } catch (_) {
        return Promise.resolve({ ok: false, error: 'unreachable' });
      }
      return p.then(
        function (res) {
          if (res.status === 200) {
            return res.json().then(
              function (b) {
                return b && typeof b === 'object' ? { ok: true, body: b } : { ok: false, error: 'unreachable' };
              },
              function () {
                return { ok: false, error: 'unreachable' };
              }
            );
          }
          if (res.status === 409) return { ok: false, error: 'closed' };
          if (res.status === 429) return { ok: false, error: 'too_many' };
          if (res.status === 422) {
            return res.json().then(
              function (b) {
                return { ok: false, error: 'bad_name', reason: b && b.reason };
              },
              function () {
                return { ok: false, error: 'bad_name', reason: null };
              }
            );
          }
          return { ok: false, error: 'unreachable' };
        },
        function () {
          return { ok: false, error: 'unreachable' };
        }
      );
    }
    return {
      view: function (key) {
        return call({ action: 'view', key: key }).then(function (r) {
          if (r.ok && ['open', 'closed', 'answered', 'closed30'].indexOf(r.body.state) < 0) {
            return { ok: false, error: 'unreachable' };
          }
          return r;
        });
      },
      ameen: function (key, browser) {
        return call({ action: 'ameen', key: key, browser: browser });
      },
      name: function (key, browser, name) {
        return call({ action: 'name', key: key, browser: browser, name: name });
      }
    };
  }

  // ── what each page shows ──────────────────────────────────────────────

  function clean(s) {
    var t = s == null ? '' : String(s).trim();
    return t ? t : null;
  }

  /**
   * The server's view (+ the catalogue) → what to draw. Throws when the
   * catalogue cannot supply a du‘ā for an open link (the caller shows the
   * can't-reach line).
   */
  function pageModel(view, catalog) {
    var asker = clean(view.asker_first_name);
    var forLine = clean(view.for_line);
    var state = view.state;
    if (state === 'open') {
      var duas = (catalog && catalog.duas) || {};
      var d = duas[view.dua_ref] || duas[FALLBACK_DUA];
      if (!d) throw new Error('no_dua');
      var n = catalog && catalog.names && catalog.names[String(view.name_id)];
      var own = clean(view.own_words);
      return {
        screen: 'open',
        asker: asker,
        docTitle: asker ? COPY.askedBy(asker) : COPY.titleOpenNameOff,
        eyebrow: asker ? COPY.askedBy(asker) : COPY.nameOffEyebrow,
        forLine: forLine ? 'for ' + forLine : null,
        dua: { arLines: d.ar_lines.slice(), tr: d.tr, en: d.en, source: d.source },
        // The Name rides in the model; A3 as approved draws no Name (P3
        // report: a founder decision is pending).
        name: n ? { ar: n.ar, tr: n.tr } : null,
        own: own ? { label: asker ? COPY.ownNamed(asker) : COPY.ownNameOff, text: own } : null
      };
    }
    if (state === 'closed30') {
      return { screen: 'closed30', asker: null, docTitle: COPY.titleClosed, title: COPY.closedTitle, kicker: null, forLine: null, fromLabel: null, note: null, closedLine: null };
    }
    var note = clean(view.thank_note);
    var answered = state === 'answered';
    return {
      screen: answered ? 'answered' : 'closed',
      asker: asker,
      docTitle: COPY.titleClosed,
      kicker: asker ? COPY.kickerNamed(asker) : COPY.kickerNameOff,
      title: answered ? COPY.answeredTitle : COPY.closedTitle,
      forLine: forLine ? 'for ' + forLine : null,
      fromLabel: note ? (asker ? COPY.fromNamed(asker) : COPY.fromNameOff) : null,
      note: note ? '“' + note + '”' : null,
      closedLine: answered ? COPY.closedTitle : null
    };
  }

  // ── drawing (textContent only; the prototype's elements, ids, classes) ─

  function el(doc, tag, attrs, text) {
    var e = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') e.className = attrs[k];
        else e.setAttribute(k, attrs[k]);
      });
    }
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  function add(parent, child) {
    parent.appendChild(child);
    return child;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /** Text with every ﷺ wrapped in <span class="saw"> (the prototype's ASK_WRAP_SAW). */
  function sawText(doc, node, text) {
    String(text)
      .split('ﷺ')
      .forEach(function (part, i) {
        if (i > 0) add(node, el(doc, 'span', { class: 'saw' }, 'ﷺ'));
        if (part) node.appendChild(doc.createTextNode(part));
      });
    return node;
  }

  function on(node, fn) {
    node.addEventListener('click', function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      fn();
    });
  }

  /** A3: index.html's hero. Returns the parts the flow updates. */
  function drawOpen(doc, shell, m) {
    var hero = el(doc, 'main', { class: 'hero' });
    add(hero, el(doc, 'div', { class: 'lstr', 'data-pts': '-6,34|195,30|396,34', 'data-n': '6', 'data-cap': '12', 'data-sc': '1', 'aria-hidden': 'true' }));
    var inner = add(hero, el(doc, 'div', { class: 'hero-inner' }));
    add(inner, el(doc, 'p', { class: 'eyebrow', id: 'eyebrow' }, m.eyebrow));
    var forP = add(inner, el(doc, 'p', { class: 'for-line', id: 'forLine' }, m.forLine));
    if (!m.forLine) forP.hidden = true;
    // the well scrolls inside the arch; .dua-body centres when it fits
    var well = add(inner, el(doc, 'div', { class: 'dua-block' }));
    var block = add(well, el(doc, 'div', { class: 'dua-body' }));
    var ar = add(block, el(doc, 'div', { class: 'dua-ar', id: 'duaAr' }));
    m.dua.arLines.forEach(function (line) {
      add(ar, el(doc, 'div', null, line));
    });
    add(block, el(doc, 'p', { class: 'dua-translit', id: 'duaTranslit' }, m.dua.tr));
    add(block, el(doc, 'p', { class: 'dua-en', id: 'duaEn' }, m.dua.en));
    sawText(doc, add(block, el(doc, 'p', { class: 'dua-src', id: 'duaSrc' })), m.dua.source);
    var box = add(block, el(doc, 'div', { class: 'own-box', id: 'ownBox' }));
    box.hidden = true;
    add(box, el(doc, 'div', { class: 'h', id: 'ownLabel' }, m.own ? m.own.label : null));
    add(box, el(doc, 'p', { class: 'q', id: 'ownQuote' }, m.own ? m.own.text : null));
    if (m.own) box.hidden = false;
    var foot = add(hero, el(doc, 'div', { class: 'foot' }));
    var err = add(foot, el(doc, 'p', { class: 'ask-err', id: 'askErr', role: 'status' }));
    err.hidden = true;
    var btn = add(foot, el(doc, 'a', { class: 'btn', id: 'ameenBtn', 'data-btn': 'ameen', href: '#', role: 'button' }, COPY.ameen));
    add(shell, hero);
    wellFades(doc, well, block);
    return { root: hero, button: btn, err: err };
  }

  /**
   * The well's edge fades, as in the app's ArchDuaView: the top one ramps
   * in with the scroll offset (none at rest), the bottom one shows only
   * while there is more below; both at most 46px. A browser without the
   * measurements (or a test DOM) just never fades.
   */
  function wellFades(doc, well, body) {
    var BAND = 46;
    function paint() {
      if (typeof well.scrollHeight !== 'number' || !well.style || !well.style.setProperty) return;
      var top = Math.max(0, well.scrollTop || 0);
      var below = Math.max(0, well.scrollHeight - well.clientHeight - top);
      well.style.setProperty('--ft', Math.min(top, BAND) + 'px');
      well.style.setProperty('--fb', Math.min(below, BAND) + 'px');
    }
    well.addEventListener('scroll', paint, { passive: true });
    var win = doc.defaultView;
    // the font swap and a resize both change what fits
    if (win && typeof win.ResizeObserver === 'function') {
      var ro = new win.ResizeObserver(paint);
      ro.observe(well);
      ro.observe(body);
    }
    if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) doc.fonts.ready.then(paint);
    paint();
  }

  /**
   * The pool scene runs full height behind the sheet and anchors its
   * lanterns on the sheet's top, so it needs the sheet's height (--sheet
   * on the wrap). Kept current as the sheet grows (the name field) or the
   * screen resizes; offsetHeight ignores the rise animation's transform.
   * Without the measurement (a test DOM) the CSS default stands.
   */
  function sheetHeight(doc, wrap, sheet) {
    function paint() {
      if (typeof sheet.offsetHeight !== 'number' || !wrap.style || !wrap.style.setProperty) return;
      wrap.style.setProperty('--sheet', sheet.offsetHeight + 'px');
    }
    var win = doc.defaultView;
    if (win && typeof win.ResizeObserver === 'function') new win.ResizeObserver(paint).observe(sheet);
    paint();
  }

  /** A4 / A4b: joined.html's pool + sheet. */
  function drawJoined(doc, shell, m, animate) {
    var wrap = el(doc, 'div', { class: 'pool-wrap' });
    // --f: the plate row kept on the scene's bottom edge (under the 9
    // lanterns); --sky: where the header sits on the plate (a9 uses 133)
    var plate = add(wrap, el(doc, 'div', { class: 'pool-plate', style: '--f:540;--sky:120' }));
    add(plate, el(doc, 'div', {
      class: 'pool a4calm' + (animate ? ' land' : ''),
      id: 'pool', 'data-n': '9', 'data-hi': '0', 'data-tag': 'You', 'data-off': '1', 'data-band': '398,510', 'aria-hidden': 'true'
    }));
    var sky = add(plate, el(doc, 'div', { class: 'pool-sky' }));
    add(sky, el(doc, 'p', { class: 'ar', id: 'headline', style: 'font-size:44px;color:#F2D49A;' }, COPY.headline));
    add(sky, el(doc, 'p', { class: 's', id: 'sub', style: 'font-size:14.5px;font-weight:600;color:rgba(246,239,228,.86);margin-top:4px;' },
      m.asker ? COPY.joinedNamed(m.asker) : COPY.joinedNameOff));
    var sheet = add(wrap, el(doc, 'div', { class: 'sheet' + (animate ? ' will-rise' : ''), id: 'sheet' }));
    add(sheet, el(doc, 'div', { class: 'pw-grab' }));
    sawText(doc, add(sheet, el(doc, 'p', { class: 'sheet-eyebrow', id: 'angelEyebrow' })), COPY.angelEyebrow);
    add(sheet, el(doc, 'p', { class: 'sheet-quote', id: 'angelQuote' }, COPY.angelQuote));
    add(sheet, el(doc, 'p', { class: 'sheet-src', id: 'angelSrc' }, COPY.angelSource));
    var own = add(sheet, el(doc, 'button', { class: 'btn orange', id: 'ownDuaBtn', 'data-btn': 'own-dua', type: 'button' }, COPY.ownDua));
    var link = add(sheet, el(doc, 'a', { class: 'name-link', id: 'nameLink', href: '#' }));
    if (m.asker) {
      link.appendChild(doc.createTextNode(COPY.nameLinkNamed));
      add(link, el(doc, 'span', { id: 'nameLinkAsker' }, m.asker));
    } else {
      link.textContent = COPY.nameLinkNameOff;
    }
    var row = add(sheet, el(doc, 'div', { class: 'name-field-row', id: 'nameFieldRow' }));
    var input = add(row, el(doc, 'input', { type: 'text', id: 'nameInput', placeholder: COPY.namePlaceholder, autocomplete: 'given-name', maxlength: '30' }));
    var leave = add(row, el(doc, 'button', { class: 'leave-btn', id: 'leaveBtn', type: 'button' }, COPY.leaveIt));
    var hint = add(sheet, el(doc, 'p', { class: 'name-hint', id: 'nameHint' }, m.asker ? COPY.nameHintNamed(m.asker) : COPY.nameHintNameOff));
    var done = add(sheet, el(doc, 'p', { class: 'name-done', id: 'nameDone' }));
    add(shell, wrap);
    sheetHeight(doc, wrap, sheet);
    return { root: wrap, ownDua: own, link: link, row: row, input: input, leave: leave, hint: hint, done: done };
  }

  /** A9 / A9b / A9c (closed.html), and the can't-reach page in its shape. */
  function drawClosed(doc, shell, m, button) {
    var wrap = el(doc, 'div', { class: 'pool-wrap' });
    var plate = add(wrap, el(doc, 'div', { class: 'pool-plate', style: '--f:600;--sky:133' }));
    add(plate, el(doc, 'div', { class: 'pool a9still', id: 'pool', 'data-n': '40', 'data-band': '398,560', 'data-off': '3', 'aria-hidden': 'true' }));
    var sky = add(plate, el(doc, 'div', { class: 'pool-sky' }));
    function slot(parent, tag, cls, id, value, style) {
      var attrs = { class: cls, id: id };
      if (style) attrs.style = style;
      var e = add(parent, el(doc, tag, attrs, value));
      if (!value) e.hidden = true;
      return e;
    }
    slot(sky, 'p', 'closed-kicker', 'kicker', m.kicker);
    add(sky, el(doc, 'p', { class: 'closed-title', id: 'title' }, m.title));
    slot(sky, 'p', 'closed-for', 'forLine', m.forLine);
    var sheet = add(wrap, el(doc, 'div', { class: 'sheet', id: 'sheet' }));
    add(sheet, el(doc, 'div', { class: 'pw-grab' }));
    slot(sheet, 'p', 'sheet-eyebrow', 'fromLabel', m.fromLabel);
    slot(sheet, 'p', 'sheet-quote', 'note', m.note);
    slot(sheet, 'p', 'closed-line', 'closedLine', m.closedLine, 'color:var(--brown2);');
    var btn = add(sheet, el(doc, 'button', { class: 'btn orange', id: button.id, 'data-btn': button.data, type: 'button' }, button.label));
    add(shell, wrap);
    sheetHeight(doc, wrap, sheet);
    return { root: wrap, button: btn };
  }

  // ── the flow ──────────────────────────────────────────────────────────

  /**
   * env: { document, shell, body, url, key, fetch, storage, randomBytes,
   * hash, setTitle(t), reducedMotion, lanterns(root),
   * navigate(url), catalog() → Promise<catalog> }.
   * Resolves once the first page is drawn.
   */
  function start(env) {
    var doc = env.document;
    var api = createApi({ url: env.url, key: env.key, fetch: env.fetch });
    // The fragment is left as it is (founder 2026-12-01): a reload reads it again.
    var key = parseKey(env.hash);
    var browser = null;
    var catalogP = null;

    function browserOnce() {
      if (!browser) browser = browserId(env.storage, env.randomBytes);
      return browser;
    }

    function show(bodyClass, title, draw) {
      clear(env.shell);
      env.body.className = bodyClass;
      var parts = draw();
      env.shell.className = 'page-shell';
      env.setTitle(title);
      env.lanterns(parts.root);
      return parts;
    }

    function ownDua() {
      env.navigate(GET_URL);
    }

    function showClosed(m) {
      var parts = show('pg-pool', m.docTitle, function () {
        return drawClosed(doc, env.shell, m, { id: 'ownDuaBtn', data: 'own-dua', label: COPY.ownDua });
      });
      on(parts.button, ownDua);
    }

    function showError(line, retry) {
      var m = { title: line, kicker: null, forLine: null, fromLabel: null, note: null, closedLine: null };
      var parts = show('pg-pool', COPY.titleOpenNameOff, function () {
        return drawClosed(doc, env.shell, m, { id: 'retryBtn', data: 'retry', label: COPY.tryAgain });
      });
      on(parts.button, retry);
    }

    /** After a 409: read the link again and show it closed (never A3 again). */
    function showClosedNow(last) {
      return api.view(key).then(function (r) {
        var v = r.ok && r.body.state !== 'open' ? r.body : Object.assign({}, last, { state: 'closed' });
        showClosed(pageModel(v, null));
      });
    }

    function showJoined(m) {
      var animate = !env.reducedMotion;
      var parts = show('pg-pool', m.asker ? COPY.titleJoinedNamed(m.asker) : COPY.joinedNameOff, function () {
        return drawJoined(doc, env.shell, m, animate);
      });
      on(parts.ownDua, ownDua);
      on(parts.link, function () {
        parts.link.setAttribute('style', 'display: none;');
        parts.row.className = 'name-field-row open';
        parts.hint.className = 'name-hint open';
        if (typeof parts.input.focus === 'function') parts.input.focus({ preventScroll: true });
      });
      var busy = false;
      function finish(line) {
        parts.row.className = 'name-field-row';
        parts.hint.className = 'name-hint';
        parts.done.textContent = line;
        parts.done.className = 'name-done open';
      }
      on(parts.leave, function () {
        var name = String(parts.input.value || '').replace(/\s+/g, ' ').trim();
        if (!name || busy) return;
        busy = true;
        api.name(key, browserOnce(), name).then(function (r) {
          busy = false;
          parts.leave.textContent = COPY.leaveIt;
          if (r.ok) return finish(m.asker ? COPY.nameDoneNamed(m.asker, name) : COPY.nameDoneNameOff);
          if (r.error === 'bad_name' && r.reason === 'already_named') return finish(COPY.alreadyNamed);
          if (r.error === 'bad_name') {
            parts.hint.textContent = COPY.nameRefused[r.reason] || COPY.nameRefused.blocked;
            return;
          }
          if (r.error === 'closed') return showClosedNow(m.view);
          if (r.error === 'too_many') {
            parts.hint.textContent = COPY.tooMany;
            return;
          }
          parts.hint.textContent = COPY.unreachable;
          parts.leave.textContent = COPY.tryAgain;
        });
      });
    }

    function showOpen(m) {
      var parts = show('pg-open', m.docTitle, function () {
        return drawOpen(doc, env.shell, m);
      });
      var busy = false;
      on(parts.button, function () {
        if (busy) return;
        busy = true;
        api.ameen(key, browserOnce()).then(function (r) {
          busy = false;
          if (r.ok) return showJoined(m);
          if (r.error === 'closed') return showClosedNow(m.view);
          parts.err.hidden = false;
          if (r.error === 'too_many') {
            parts.err.textContent = COPY.tooMany;
            parts.button.textContent = COPY.ameen;
            return;
          }
          parts.err.textContent = COPY.unreachable;
          parts.button.textContent = COPY.tryAgain;
        });
      });
    }

    function load() {
      return api.view(key).then(function (r) {
        if (!r.ok) {
          showError(r.error === 'too_many' ? COPY.tooMany : COPY.unreachable, load);
          return;
        }
        var v = r.body;
        if (v.state !== 'open') {
          showClosed(pageModel(v, null));
          return;
        }
        if (!catalogP) catalogP = Promise.resolve().then(env.catalog);
        return catalogP.then(
          function (catalog) {
            var m = pageModel(v, catalog);
            m.view = v;
            showOpen(m);
          },
          function () {
            catalogP = null;
            showError(COPY.unreachable, load);
          }
        ).catch(function () {
          catalogP = null;
          showError(COPY.unreachable, load);
        });
      });
    }

    if (!key) {
      showClosed(pageModel({ state: 'closed30' }, null));
      return Promise.resolve();
    }
    return load();
  }

  return {
    COPY: COPY,
    BROWSER_KEY: BROWSER_KEY,
    parseKey: parseKey,
    browserId: browserId,
    createApi: createApi,
    pageModel: pageModel,
    start: start
  };
});
