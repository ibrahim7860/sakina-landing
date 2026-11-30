/* ask-page/assets/preload-fonts.js
 * Forces the self-hosted fonts to start loading as soon as the stylesheet
 * is parsed, instead of waiting for layout to discover which glyphs are
 * needed. Keeps `document.fonts.ready` deterministic (no race against
 * late DOM text insertion from mock.js), on every page.
 */
(function () {
  if (!window.FontFace || !document.fonts) return;
  ['Allo', 'Amiri', '"Aref Ruqaa"'].forEach(function (f) {
    document.fonts.load('16px ' + f).catch(function () {});
  });
})();
