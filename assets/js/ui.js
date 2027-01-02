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
    var p = (window.PORTRAITS || {})[slug];
    if (p) {
      var cred = (window.PORTRAIT_CREDITS || {})[slug] || 'Public domain, via Wikimedia Commons.';
      var nm = fp.getAttribute('data-name') || '';
      fp.innerHTML = '<img src="' + p + '" alt="' + nm + '" loading="lazy"><figcaption>' + cred + '</figcaption>';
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
