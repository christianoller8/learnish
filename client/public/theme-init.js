/* Runs synchronously in <head> (CSP-friendly: external file, no inline code) so the saved theme
   and motion preference apply before the first paint. Mirrors lib/theme/preferences.js. */
(function () {
  try {
    var root = document.documentElement;
    var theme = localStorage.getItem('learnish.theme');
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    var motion = localStorage.getItem('learnish.motion');
    var reduce = motion === 'reduce' || (motion !== 'full' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduce) root.classList.add('rm');
  } catch (e) {
    /* storage blocked: the app falls back to the system preferences */
  }
})();
