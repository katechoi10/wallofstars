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

  // convergence band: draw the triangle on entry, then start ambient motion
  var cv = document.getElementById('converge');
  if (cv) {
    var cvReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cvActivate = function () {
      cv.classList.add('in');
      if (!cvReduce) setTimeout(function () { cv.classList.add('live'); }, 1500);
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
    var setStat = function (k, v) { var el = statsEl.querySelector('[data-stat="' + k + '"]'); if (el && v != null && v !== '') el.textContent = v; };
    var countEls = function (sel) { var n = document.querySelectorAll(sel).length; return n ? n : null; };
    setStat('figures', countEls('#roster .idx-row'));
    setStat('stars', countEls('#officers .idx-row'));
    setStat('events', countEls('.vtimeline .vt-item'));
    setStat('essays', countEls('.essay-card'));
    fetch('https://' + GC + '.goatcounter.com/counter/TOTAL.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) { setStat('visits', d.count); setStat('visitors', d.count_unique); } })
      .catch(function () {});
    fetch('https://' + GC + '.goatcounter.com/counter/dossier.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) setStat('dossiers', d.count); })
      .catch(function () {});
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
