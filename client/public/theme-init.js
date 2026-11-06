/* Runs synchronously in <head> (CSP-friendly: external file, no inline code) so the saved theme, motion,
   reading size, contrast and rail state apply before the first paint. Mirrors lib/theme/preferences.js. */
(function () {
  try {
    var root = document.documentElement;
    var theme = localStorage.getItem('learnish.theme');
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    var motion = localStorage.getItem('learnish.motion');
    var reduce = motion === 'reduce' || (motion !== 'full' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduce) root.classList.add('rm');
    var size = localStorage.getItem('learnish.readingSize');
    if (size === 's' || size === 'l' || size === 'xl') root.setAttribute('data-reading-size', size);
    if (localStorage.getItem('learnish.contrast') === 'more') root.setAttribute('data-contrast', 'more');
    if (localStorage.getItem('learnish.rail') === 'collapsed') root.setAttribute('data-rail', 'collapsed');
  } catch {
    /* storage blocked: the app falls back to the system preferences */
  }
})();
