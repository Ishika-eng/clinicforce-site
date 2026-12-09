(function () {
  var shader = document.getElementById('heroShader');
  if (shader && window.ShaderArt) {
    window.ShaderArt(shader, shader.closest('.hero'), {
      base: '#FBF8F2', accent: '#2a9a78', ink: '#9fc4b2', intensity: 1, speed: 1, scale: 0.95
    });
  }

  var PRESETS = {
    warm:  { base: '#FFFFFF', accent: '#E8743B', ink: '#f6c9a8', intensity: 0.55, speed: 0.7, scale: 1.1 },
    green: { base: '#F7F4EE', accent: '#2a9a78', ink: '#9fc4b2', intensity: 0.75, speed: 0.7, scale: 1.0 },
    dark:  { base: '#0A2220', accent: '#2fb08c', ink: '#1d5a4c', intensity: 0.9, speed: 0.6, scale: 1.0 }
  };
  document.querySelectorAll('[data-shader]').forEach(function (sec) {
    if (!window.ShaderArt) return;
    var wrap = document.createElement('div');
    wrap.className = 'shader-bg';
    wrap.setAttribute('aria-hidden', 'true');
    var cv = document.createElement('canvas');
    cv.tabIndex = -1;
    wrap.appendChild(cv);
    sec.insertBefore(wrap, sec.firstChild);
    window.ShaderArt(cv, sec, PRESETS[sec.getAttribute('data-shader')]);
  });

  var nav = document.getElementById('nav');
  var toggle = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');

  function onScroll() { nav.classList.toggle('scrolled', window.scrollY > 12); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  toggle.addEventListener('click', function () {
    var open = links.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  links.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') {
      links.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }
  });

  // Product screen tabs
  var tabs = document.querySelectorAll('.tab');
  var panes = document.querySelectorAll('.pane');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.remove('on'); t.setAttribute('aria-selected', 'false'); });
      panes.forEach(function (p) { p.classList.remove('on'); });
      tab.classList.add('on');
      tab.setAttribute('aria-selected', 'true');
      document.getElementById('pane-' + tab.dataset.tab).classList.add('on');
    });
  });

  // Scroll reveal
  var items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  items.forEach(function (el) { io.observe(el); });
})();
