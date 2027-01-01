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
    var mark = f.memorial ? '\u2605' : '\u25C6';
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

    // Touch or small screens get the clean horizontal strip. Every desktop,
    // reduced-motion included, gets the same 3D fan so the look is identical
    // across Mac and Windows; the idle auto-spin is the only thing gated on
    // reduced motion (see IDLE below), so a reduced-motion machine shows the
    // same fan, just static until dragged.
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse || window.innerWidth < 760) {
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
    cards.forEach(function (c, i) { c._a = i * step; });

    // Deterministic fanned carousel. Each card's position/scale/opacity comes from
    // its signed distance (in card-steps) from the focused center, so cards keep
    // clean horizontal separation (no overlap, no text clipping across neighbors)
    // and Windows renders the same curve as macOS. STEP (px between neighbors)
    // stays wider than the card so adjacent cards never collide.
    var VIS = 4, IDLE = reduce ? 0 : 4;             // visible half-window; idle deg/sec (no idle spin under reduced motion)
    function fitStep() { var w = host.clientWidth || 960; return Math.max(126, Math.min(150, w / 5)); }
    var STEP = fitStep();
    window.addEventListener('resize', function () { STEP = fitStep(); });
    var rot = 0, vel = IDLE, dragging = false, moved = 0, lastX = 0, lastDX = 0, prevT = 0, raf = null;

    function render() {
      for (var i = 0; i < N; i++) {
        var world = ((rot + cards[i]._a) % 360 + 540) % 360 - 180; // -180..180, 0 = front
        var o = world / step;                        // signed distance in card-steps
        var ao = Math.abs(o);
        var c = cards[i];
        if (ao > VIS) { c.style.opacity = '0'; c.style.pointerEvents = 'none'; c.classList.remove('front'); continue; }
        var scale = Math.max(0.64, 1.06 - 0.135 * ao); // center ~1.06 -> ~0.64 edges (stronger center emphasis)
        var x = o * STEP;
        var z = -ao * 24;
        var ry = Math.max(-22, Math.min(22, -o * 4.5));
        c.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,' + z.toFixed(2) + 'px) rotateY(' + ry.toFixed(2) + 'deg) scale(' + scale.toFixed(3) + ')';
        c.style.opacity = (ao <= VIS - 1 ? 1 : (VIS - ao)).toFixed(3);
        c.style.zIndex = Math.round(300 - ao * 10);
        c.style.pointerEvents = 'auto'; // every visible card is clickable, edges included
        c.classList.toggle('front', ao < 0.6);
      }
    }

    function frame(now) {
      var dt = prevT ? Math.min(0.05, (now - prevT) / 1000) : 0.016; prevT = now;
      if (!dragging) {
        rot += vel * dt;
        vel += (IDLE - vel) * Math.min(1, dt * 2.2);           // inertia eases back to idle
      }
      render();
      // reduced motion has no idle spin: once a drag settles, stop the loop
      if (reduce && !dragging && Math.abs(vel) < 0.03) { raf = null; return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    // pause when the hero scrolls out of view
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { if (!raf) { prevT = 0; raf = requestAnimationFrame(frame); } }
          else { if (raf) { cancelAnimationFrame(raf); raf = null; } }
        });
      }, { threshold: 0 }).observe(host);
    }

    // Drag + click without pointer capture. Capturing the pointer on the ring
    // retargets the follow-up click to the ring, so a card's own click handler
    // never fires and the dossier never opens. Instead: track the drag on
    // window, and on release treat a near-still press as a click, hit-testing
    // the point to find the card under it (elementFromPoint skips the faded,
    // pointer-events:none side cards and returns the front one).
    var downX = 0, downY = 0;
    function down(x, y) { dragging = true; moved = 0; lastX = x; downX = x; downY = y; lastDX = 0; vel = 0; if (!raf) { prevT = 0; raf = requestAnimationFrame(frame); } }
    function move(x) { if (!dragging) return; var dx = x - lastX; lastX = x; lastDX = dx; moved += Math.abs(dx); rot += dx * 0.3; }
    function up() {
      if (!dragging) return;
      dragging = false;
      vel = Math.max(-240, Math.min(240, lastDX * 22));
      if (moved <= 6) {
        var el = document.elementFromPoint(downX, downY);
        var card = el && el.closest ? el.closest('.scard') : null;
        if (card) open(card.getAttribute('data-s'));
      }
    }
    if (window.PointerEvent) {
      ring.addEventListener('pointerdown', function (e) { down(e.clientX, e.clientY); });
      window.addEventListener('pointermove', function (e) { move(e.clientX); });
      window.addEventListener('pointerup', up);
    } else {
      ring.addEventListener('mousedown', function (e) { down(e.clientX, e.clientY); });
      window.addEventListener('mousemove', function (e) { move(e.clientX); });
      window.addEventListener('mouseup', up);
      ring.addEventListener('touchstart', function (e) { var t = e.touches[0]; down(t.clientX, t.clientY); }, { passive: true });
      ring.addEventListener('touchmove', function (e) { move(e.touches[0].clientX); }, { passive: true });
      ring.addEventListener('touchend', up);
    }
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
