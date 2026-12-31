(function () {
  var host = document.getElementById('stage');
  var ring = document.getElementById('stagering');
  if (!host || !ring) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function endash(s) { return String(s || '').replace('-', '\u2013'); }
  var P = window.PORTRAITS || {};

  function cardHTML(f) {
    var cls = 'scard' + (f.memorial ? '' : ' archive');
    var mark = f.memorial ? '\u2605' : '\u2022';
    var img = P[f.slug] ? '<div class="scard-img" style="background-image:url(' + esc(P[f.slug]) + ')"></div>' : '';
    return '<div class="' + cls + '" data-s="' + esc(f.slug) + '">' + img +
      '<div class="scard-inner">' +
        '<span class="scard-mark">' + mark + '</span>' +
        '<div class="scard-name">' + esc(f.name) + '</div>' +
        '<div class="scard-meta">' + esc(endash(f.years)) + (f.region ? ' \u00b7 ' + esc(f.region) : '') + '</div>' +
      '</div></div>';
  }
  function open(slug) { if (window.WOS && window.WOS.openDrawer) window.WOS.openDrawer(slug); }

  fetch('/assets/spies.json').then(function (r) { return r.json(); }).then(function (data) {
    if (!data.length) return;

    // reduced motion / coarse fallback: a simple horizontal strip
    if (reduce) {
      host.classList.add('ready', 'flat');
      ring.innerHTML = data.map(cardHTML).join('');
      ring.className = 'stage-flat';
      wireClicks();
      return;
    }

    host.classList.add('ready');
    ring.innerHTML = data.map(cardHTML).join('');
    var cards = Array.prototype.slice.call(ring.querySelectorAll('.scard'));
    var N = cards.length;
    var step = 360 / N;
    var cw = 150;
    var radius = Math.round((cw * 1.05) / (2 * Math.tan(Math.PI / N)));
    radius = Math.max(radius, 260);
    cards.forEach(function (c, i) { c._a = i * step; c.style.transform = 'rotateY(' + c._a + 'deg) translateZ(' + radius + 'px)'; });

    var rot = 0, vel = 0.03, dragging = false, moved = 0, lastX = 0, raf;
    function frame() {
      if (!dragging) rot += vel;
      ring.style.transform = 'translateZ(-' + radius + 'px) rotateY(' + rot + 'deg)';
      for (var i = 0; i < N; i++) {
        var world = ((rot + cards[i]._a) % 360 + 540) % 360 - 180; // -180..180, 0 = front
        var f = (Math.cos(world * Math.PI / 180) + 1) / 2;         // 1 front, 0 back
        cards[i].style.opacity = (0.14 + 0.86 * f).toFixed(3);
        cards[i].style.pointerEvents = f > 0.55 ? 'auto' : 'none';
        cards[i].style.zIndex = Math.round(f * 100);
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    // pause when the hero scrolls out of view
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { if (!raf) raf = requestAnimationFrame(frame); }
          else { if (raf) { cancelAnimationFrame(raf); raf = null; } }
        });
      }, { threshold: 0 }).observe(host);
    }

    // drag to spin
    function down(x) { dragging = true; moved = 0; lastX = x; vel = 0; }
    function move(x) { if (!dragging) return; var dx = x - lastX; lastX = x; moved += Math.abs(dx); rot += dx * 0.35; }
    function up() { if (!dragging) return; dragging = false; vel = 0.03; }
    ring.addEventListener('mousedown', function (e) { down(e.clientX); e.preventDefault(); });
    window.addEventListener('mousemove', function (e) { move(e.clientX); });
    window.addEventListener('mouseup', up);
    ring.addEventListener('touchstart', function (e) { down(e.touches[0].clientX); }, { passive: true });
    ring.addEventListener('touchmove', function (e) { move(e.touches[0].clientX); }, { passive: true });
    ring.addEventListener('touchend', up);

    wireClicks(function () { return moved > 6; });
  }).catch(function () {});

  function wireClicks(wasDrag) {
    ring.querySelectorAll('.scard').forEach(function (c) {
      c.addEventListener('click', function (e) {
        if (wasDrag && wasDrag()) return;
        e.stopPropagation();
        open(c.getAttribute('data-s'));
      });
    });
  }
})();
