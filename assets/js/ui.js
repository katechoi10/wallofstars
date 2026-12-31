(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // scroll-progress bar
  var bar = document.getElementById('progress');
  if (bar) {
    var tick = function () {
      var max = (root.scrollHeight - root.clientHeight) || 1;
      var sc = root.scrollTop || document.body.scrollTop || 0;
      bar.style.width = Math.min(100, (sc / max) * 100) + '%';
    };
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', tick);
    tick();
  }

  // reveal timeline entries on scroll
  var items = document.querySelectorAll('.vt-item');
  if (!items.length) return;
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }
})();
