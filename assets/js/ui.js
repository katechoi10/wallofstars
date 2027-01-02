(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // assemble the contact address in JS so it isn't plain text in the page source
  var ce = document.getElementById('contact-email');
  if (ce) {
    var u = 'contact', d = 'wallofstars.net';
    ce.innerHTML = '<a href="mailto:' + u + '@' + d + '">' + u + '@' + d + '</a>';
  }

  // portrait on the full figure page (same manifest, root-relative path)
  var fp = document.getElementById('figure-portrait');
  if (fp) {
    var slug = fp.getAttribute('data-slug');
    var fcode = fp.getAttribute('data-code') || '';
    var fmk = fp.getAttribute('data-memorial') === 'true' ? 'star' : 'dia';
    var p = (window.PORTRAITS || {})[slug];
    if (p) {
      var cred = (window.PORTRAIT_CREDITS || {})[slug] || 'Public domain, via Wikimedia Commons.';
      var nm = fp.getAttribute('data-name') || '';
      fp.innerHTML = '<img src="' + p + '" alt="' + nm + '" loading="lazy">' +
        (fcode ? '<span class="fh-code">' + fcode + '</span>' : '') +
        '<figcaption>' + cred + '</figcaption>';
      fp.hidden = false;
    } else {
      fp.innerHTML = '<div class="nophoto" data-mk="' + fmk + '">' +
        '<span class="np-mark">' + (fmk === 'star' ? '\u2605' : '\u25C6') + '</span>' +
        (fcode ? '<span class="np-code">' + fcode + '</span>' : '') +
        '<span class="np-note">No portrait on file</span></div>';
      fp.hidden = false;
    }
  }

  // render Creative Commons image credits (public-domain images need none)
  var ic = document.getElementById('img-credits');
  if (ic && window.PORTRAIT_CREDITS) {
    var keys = Object.keys(window.PORTRAIT_CREDITS);
    if (keys.length) {
      ic.innerHTML = '<span class="ic-h">Image credits</span>' +
        keys.map(function (k) { return '<span class="ic-i">' + window.PORTRAIT_CREDITS[k] + '</span>'; }).join('');
    }
  }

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

  // masthead active-section indicator (scroll spy)
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.navlinks a'));
  if (navLinks.length && 'IntersectionObserver' in window) {
    var secMap = {};
    navLinks.forEach(function (a) {
      var h = a.getAttribute('href') || '', id = h.indexOf('#') >= 0 ? h.split('#')[1] : '';
      var el = id && document.getElementById(id);
      if (el) secMap[id] = a;
    });
    if (Object.keys(secMap).length) {
      var spy = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            navLinks.forEach(function (l) { l.classList.remove('active'); });
            if (secMap[e.target.id]) secMap[e.target.id].classList.add('active');
          }
        });
      }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
      Object.keys(secMap).forEach(function (id) { spy.observe(document.getElementById(id)); });
    }
  }

  // copy-link / citation buttons (dossier drawer + figure pages)
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.copylink') : null;
    if (!b) return;
    e.preventDefault();
    var url = b.getAttribute('data-url') || window.location.href;
    var orig = b.textContent;
    var done = function () { b.textContent = 'Copied'; b.classList.add('copied'); setTimeout(function () { b.textContent = orig; b.classList.remove('copied'); }, 1400); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(done).catch(function () {}); }
    else { try { var ta = document.createElement('textarea'); ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); done(); } catch (_) {} }
  });

  // record gaps toggle: surfaces the verified unnamed-stars note (and any figure recordGap)
  var gapbtn = document.getElementById('gapbtn');
  if (gapbtn) {
    gapbtn.addEventListener('click', function () {
      var on = document.documentElement.classList.toggle('show-gaps');
      gapbtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      gapbtn.textContent = on ? 'Standard view' : 'Highlight record gaps';
    });
  }

  // convergence band: draw the triangle on entry, then start ambient motion
  var cv = document.getElementById('converge');
  if (cv) {
    var cvReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cvActivate = function () {
      cv.classList.add('in');
      if (!cvReduce) setTimeout(function () { cv.classList.add('live'); }, 3300);
    };
    if ('IntersectionObserver' in window) {
      var cio = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { cvActivate(); cio.disconnect(); } });
      }, { threshold: 0.3 });
      cio.observe(cv);
    } else {
      cvActivate();
    }

    // interactive focus: hover a vertex or pillar to light its axis; click to pin
    var cvHot = null, cvStuck = false;
    var cvSet = function (ax) { if (ax) cv.setAttribute('data-hot', ax); else cv.removeAttribute('data-hot'); };
    Array.prototype.forEach.call(cv.querySelectorAll('.cv-v, .cv-axis'), function (el) {
      var ax = el.getAttribute('data-axis');
      el.addEventListener('mouseenter', function () { if (!cvStuck) cvSet(ax); });
      el.addEventListener('mouseleave', function () { if (!cvStuck) cvSet(null); });
      el.addEventListener('click', function () {
        if (cvStuck && cvHot === ax) { cvStuck = false; cvHot = null; cvSet(null); }
        else { cvStuck = true; cvHot = ax; cvSet(ax); }
      });
    });
  }

  // "By the numbers" band: archive counts from the page, live visitor counts from GoatCounter
  var statsEl = document.getElementById('stats');
  if (statsEl) {
    var GC = 'wallofstars'; // GoatCounter account subdomain; must match the tracking script in default.html
    var statReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var statsSeen = false, pendingStats = {};
    var countUp = function (el, target) {
      var dur = 1100, t0 = null;
      var step = function (ts) {
        if (!t0) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * e).toLocaleString();
        if (p < 1) requestAnimationFrame(step); else el.textContent = target.toLocaleString();
      };
      requestAnimationFrame(step);
    };
    var setStat = function (k, v) {
      var el = statsEl.querySelector('[data-stat="' + k + '"]');
      if (!el || v == null || v === '') return;
      var num = (typeof v === 'number') ? v : parseInt(('' + v).replace(/[^0-9]/g, ''), 10);
      if (isNaN(num)) { el.textContent = v; return; }
      if (!statsSeen) { pendingStats[k] = num; return; }       // hold until the band scrolls into view
      if (statReduce) { el.textContent = num.toLocaleString(); } else { countUp(el, num); }
    };
    var countEls = function (sel) { var n = document.querySelectorAll(sel).length; return n ? n : null; };
    // archive counts are known now; stash them until the band is seen
    setStat('figures', countEls('#roster .idx-row'));
    setStat('stars', countEls('#officers .idx-row'));
    setStat('events', countEls('.vtimeline .vt-item'));
    setStat('essays', countEls('.essay-card'));
    var flushStats = function () {
      if (statsSeen) return;
      statsSeen = true;
      Object.keys(pendingStats).forEach(function (k) {
        var el = statsEl.querySelector('[data-stat="' + k + '"]'), num = pendingStats[k];
        if (!el) return;
        if (statReduce) el.textContent = num.toLocaleString(); else countUp(el, num);
      });
      pendingStats = {};
    };
    if ('IntersectionObserver' in window) {
      var sio = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { flushStats(); sio.disconnect(); } });
      }, { threshold: 0.25 });
      sio.observe(statsEl);
    } else { flushStats(); }
    fetch('https://' + GC + '.goatcounter.com/counter/TOTAL.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) { setStat('visits', d.count); setStat('visitors', d.count_unique); } })
      .catch(function () {});
    fetch('https://' + GC + '.goatcounter.com/counter/dossier.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) setStat('dossiers', d.count); })
      .catch(function () {});
  }

  // give small fixed groups a stagger index so they cascade in, not pop as a block
  [['.pillars', '.pillar'], ['.statgrid', '.stat'], ['.essay-list', '.essay-card']].forEach(function (g) {
    document.querySelectorAll(g[0]).forEach(function (c) {
      Array.prototype.forEach.call(c.querySelectorAll(g[1]), function (el, i) { el.style.setProperty('--ri', i); });
    });
  });

  // reveal timeline entries, feature photos, headings, callouts, rows, cards & star fields on scroll
  var items = document.querySelectorAll('.vt-item, .wall-figure, section h2, .kicker, .wall-lede, .section-note, .idx-row, .pillar, .essay-card, .stat, .wallfield, .beyondfield');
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

// mobile hamburger menu toggle
(function () {
  var header = document.querySelector('header'), btn = document.getElementById('navtoggle');
  if (!header || !btn) return;
  function close() { header.classList.remove('nav-open'); btn.setAttribute('aria-expanded', 'false'); }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    var open = header.classList.toggle('nav-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.querySelectorAll('#navrow .navlinks a').forEach(function (a) { a.addEventListener('click', close); });
  document.addEventListener('click', function (e) { if (header.classList.contains('nav-open') && !header.contains(e.target)) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', function () { if (window.innerWidth > 720) close(); });
})();

// mission: a constellation whose dot travels node to node as the statement scrolls
(function () {
  var sec = document.getElementById('mission');
  if (!sec) return;
  var nodes = Array.prototype.slice.call(sec.querySelectorAll('.mc-node'));
  var paras = Array.prototype.slice.call(sec.querySelectorAll('.mc-p'));
  var dot = sec.querySelector('.mc-dot');
  var svg = sec.querySelector('.mc-lines');
  if (!nodes.length || !paras.length) return;
  var pos = nodes.map(function (n) { return { x: parseFloat(n.style.left), y: parseFloat(n.style.top) }; });
  var NS = 'http://www.w3.org/2000/svg', lines = [];
  for (var i = 0; i < pos.length - 1; i++) {
    var ln = document.createElementNS(NS, 'line');
    ln.setAttribute('x1', pos[i].x); ln.setAttribute('y1', pos[i].y);
    ln.setAttribute('x2', pos[i + 1].x); ln.setAttribute('y2', pos[i + 1].y);
    if (svg) svg.appendChild(ln); lines.push(ln);
  }
  var cur = -1;
  function setActive(idx) {
    if (idx === cur) return; cur = idx;
    nodes.forEach(function (n, i) { n.classList.toggle('active', i === idx); n.classList.toggle('past', i < idx); });
    paras.forEach(function (p, i) { p.classList.toggle('active', i === idx); });
    lines.forEach(function (l, i) { l.classList.toggle('lit', i < idx); });
    if (dot && pos[idx]) { dot.style.left = pos[idx].x + '%'; dot.style.top = pos[idx].y + '%'; }
  }
  var ticking = false;
  function update() {
    ticking = false;
    var mid = (window.innerHeight || document.documentElement.clientHeight) * 0.5, best = 0, bestD = Infinity;
    paras.forEach(function (p, i) { var r = p.getBoundingClientRect(); var d = Math.abs(r.top + r.height / 2 - mid); if (d < bestD) { bestD = d; best = i; } });
    setActive(best);
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

// timeline: mark each entry by focus (Memorial vs beyond) and space entries by how close they sit in time
(function () {
  var items = Array.prototype.slice.call(document.querySelectorAll('.vtimeline .vt-item'));
  if (!items.length) return;
  // focus marker: gold star if mostly Memorial Wall figures, silver diamond if mostly beyond
  items.forEach(function (it) {
    var spies = it.querySelectorAll('.vt-spy');
    if (!spies.length) return;
    var mem = 0, bey = 0;
    Array.prototype.forEach.call(spies, function (s) { (s.getAttribute('data-mem') === 'true') ? mem++ : bey++; });
    if (mem > bey) it.classList.add('focus-mem');
    else if (bey > mem) it.classList.add('focus-beyond');
  });
  // proximity spacing: the vertical gap before each entry grows with the years since the previous one
  var ys = items.map(function (it) { return parseFloat(it.getAttribute('data-year')); });
  if (ys.every(function (y) { return !isNaN(y); })) {
    for (var i = 1; i < items.length; i++) {
      items[i - 1].style.marginBottom = '0';
      var gap = Math.max(0, ys[i] - ys[i - 1]);
      items[i].style.marginTop = Math.round(Math.max(8, Math.min(132, 10 + gap * 2.4))) + 'px';
    }
    items[items.length - 1].style.marginBottom = '0';
  }
})();

// timeline: a travelling, swirling marker + a progress fill down the centre rail
(function () {
  var tl = document.querySelector('.vtimeline');
  if (!tl) return;
  var reduceTl = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fill = document.createElement('span'); fill.className = 'vt-fill';
  var mark = document.createElement('span'); mark.className = 'vt-marker';
  tl.appendChild(fill); tl.appendChild(mark);
  var ticking = false;
  function update() {
    ticking = false;
    var rect = tl.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var h = tl.offsetHeight;
    var p = (vh * 0.5 - rect.top) / h;            // 0..1 as the viewport middle passes down the rail
    p = Math.max(0, Math.min(1, p));
    var y = 6 + p * (h - 12);                      // stay within the rail's 6px top/bottom insets
    fill.style.height = Math.max(0, y - 6) + 'px';
    mark.style.top = y + 'px';
    mark.style.transform = 'translate(-50%,-50%) rotate(' + (reduceTl ? 45 : 45 + p * 900) + 'deg)';
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

// light/dark theme toggle (persisted)
(function () {
  var btn = document.getElementById('themetoggle');
  if (!btn) return;
  btn.addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    if (isLight) { document.documentElement.removeAttribute('data-theme'); try { localStorage.setItem('wos-theme', 'dark'); } catch (e) {} }
    else { document.documentElement.setAttribute('data-theme', 'light'); try { localStorage.setItem('wos-theme', 'light'); } catch (e) {} }
  });
})();
