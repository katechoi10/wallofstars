(function () {
  var FIG = [], BY = {}, MARKERS = {}, ORDER = [], map = null, current = null, currentFilter = 'all';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function qs(s, c) { return (c || document).querySelector(s); }
  function qsa(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function endash(s) { return String(s || '').replace('-', '\u2013'); }
  function scrollToId(id) { var t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }

  var mapEl = document.getElementById('starmap');
  var src = (mapEl && mapEl.getAttribute('data-src')) || '/assets/spies.json';

  fetch(src)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      FIG = data;
      data.forEach(function (f) { BY[f.slug] = f; });
      ORDER = data.map(function (f) { return f.slug; });
      buildMap();
      buildDrawer();
      buildSearch();
      wireFilters();
      wireClicks();
      updateCounts('all');
    })
    .catch(function () { /* interactive layer unavailable; links still navigate */ });

  // ---------------- map ----------------
  function markerStyle(f, on) {
    var mem = !!f.memorial, fill = mem ? '#D4AF5A' : '#DCE2EE';
    return {
      pane: 'markers',
      radius: (mem ? 6.5 : 5.5) + (on ? 3 : 0),
      color: on ? (mem ? '#F4E4B0' : '#FFFFFF') : '#080B12',
      weight: on ? 3 : 1.5,
      fillColor: fill,
      fillOpacity: 1,
      opacity: 1
    };
  }
  function highlight(slug, on) {
    var m = MARKERS[slug];
    if (m && (!map || map.hasLayer(m))) { m.setStyle(markerStyle(BY[slug], on)); if (on) m.bringToFront(); }
    var link = qs('#regions a[data-slug="' + slug + '"]');
    if (link) link.classList.toggle('hl', on);
  }

  // split any polygon ring that jumps across the antimeridian, so no land
  // polygon smears a horizontal band across the map; drop stray slivers
  function fixAntimeridian(gj) {
    function crosses(ring) {
      for (var i = 1; i < ring.length; i++) { if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) return true; }
      return false;
    }
    function cut(ring) {
      var segs = [], cur = [ring[0]];
      for (var i = 1; i < ring.length; i++) {
        var a = ring[i - 1], b = ring[i], d = b[0] - a[0];
        if (Math.abs(d) > 180) {
          var sign = a[0] > 0 ? 1 : -1, bAdj = b[0] + (b[0] < 0 ? 360 : -360), denom = bAdj - a[0];
          var t = denom ? (sign * 180 - a[0]) / denom : 0;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          var lat = a[1] + t * (b[1] - a[1]);
          cur.push([sign * 180, lat]); segs.push(cur); cur = [[-sign * 180, lat], b];
        } else cur.push(b);
      }
      segs.push(cur);
      return segs.filter(function (s) {
        var lo = 180, hi = -180; s.forEach(function (p) { if (p[0] < lo) lo = p[0]; if (p[0] > hi) hi = p[0]; });
        return s.length > 2 && (hi - lo) <= 180;
      });
    }
    (gj.features || []).forEach(function (ft) {
      var g = ft.geometry; if (!g) return;
      if (g.type === 'Polygon' && g.coordinates.some(crosses)) {
        var pieces = [];
        g.coordinates.forEach(function (r) { cut(r).forEach(function (x) { pieces.push([x]); }); });
        g.type = 'MultiPolygon'; g.coordinates = pieces;
      } else if (g.type === 'MultiPolygon') {
        var mp = [];
        g.coordinates.forEach(function (poly) {
          if (!poly.some(crosses)) { mp.push(poly); return; }
          poly.forEach(function (r) { cut(r).forEach(function (x) { mp.push([x]); }); });
        });
        g.coordinates = mp;
      }
    });
    return gj;
  }

  function buildMap() {
    if (!mapEl || !window.L) return;
    map = L.map('starmap', { scrollWheelZoom: false, minZoom: 2, maxZoom: 7, worldCopyJump: false, maxBounds: [[-60, -180], [84, 180]], maxBoundsViscosity: 1.0 }).setView([30, 40], 2);
    map.createPane('markers'); map.getPane('markers').style.zIndex = 650;
    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then(function (r) { return r.json(); })
      .then(function (topo) {
        if (!window.topojson) return;
        var gj = fixAntimeridian(topojson.feature(topo, topo.objects.countries));
        L.geoJSON(gj, {
          noWrap: true,
          style: function () { return { color: '#3F4E69', weight: 0.8, fillColor: '#1C2536', fillOpacity: 1 }; },
          onEachFeature: function (feat, layer) {
            layer.on('mouseover', function () { layer.setStyle({ fillColor: '#263349', color: '#51628A' }); });
            layer.on('mouseout', function () { layer.setStyle({ fillColor: '#1C2536', color: '#3F4E69' }); });
          }
        }).addTo(map);
      }).catch(function () {});

    // fan out figures that share a city so every pin stays individually clickable
    var coordGroups = {};
    FIG.forEach(function (f) {
      if (f.lat == null || f.lon == null) return;
      var k = f.lat.toFixed(1) + ',' + f.lon.toFixed(1);
      (coordGroups[k] = coordGroups[k] || []).push(1);
    });
    var jIdx = {}, pts = [];
    FIG.forEach(function (f) {
      if (f.lat == null || f.lon == null) return;
      var lat = f.lat, lon = f.lon, k = lat.toFixed(1) + ',' + lon.toFixed(1), grp = coordGroups[k];
      if (grp && grp.length > 1) {
        var gi = (jIdx[k] = (jIdx[k] || 0)); jIdx[k]++;
        var ang = (gi / grp.length) * 2 * Math.PI, rr = 0.8;
        lat += Math.sin(ang) * rr;
        lon += Math.cos(ang) * rr / Math.max(0.35, Math.cos(f.lat * Math.PI / 180));
      }
      var m = L.circleMarker([lat, lon], markerStyle(f, false)).addTo(map);
      m.bindTooltip(
        '<strong>' + esc(f.name) + '</strong>' +
        '<span class="tt-meta">' + esc(endash(f.years)) + (f.years && f.region ? ' \u00b7 ' : '') + esc(f.region || '') + '</span>',
        { direction: 'top', offset: [0, -8], className: 'spy-tt', opacity: 1 });
      m.on('click', function () { openDrawer(f.slug); });
      m.on('mouseover', function () { highlight(f.slug, true); });
      m.on('mouseout', function () { highlight(f.slug, false); });
      MARKERS[f.slug] = m;
      pts.push([lat, lon]);
    });
    if (pts.length) map.fitBounds(pts, { padding: [42, 42] });

    qsa('#regions a[data-slug]').forEach(function (a) {
      var slug = a.getAttribute('data-slug');
      a.addEventListener('mouseenter', function () { highlight(slug, true); });
      a.addEventListener('mouseleave', function () { highlight(slug, false); });
    });
  }

  // ---------------- filter ----------------
  function matchFig(f, flt) {
    if (flt === 'all') return true;
    if (flt === 'mem') return !!f.memorial;
    if (flt === 'beyond') return !f.memorial;
    return (f.eras || []).indexOf(flt) >= 0;
  }
  function matchEl(el, flt) {
    if (flt === 'all') return true;
    if (flt === 'mem') return el.getAttribute('data-mem') === 'true';
    if (flt === 'beyond') return el.getAttribute('data-mem') !== 'true';
    return (el.getAttribute('data-eras') || '').split(' ').indexOf(flt) >= 0;
  }
  function applyFilter(flt) {
    if (map) {
      Object.keys(MARKERS).forEach(function (slug) {
        var m = MARKERS[slug], ok = matchFig(BY[slug], flt);
        if (ok && !map.hasLayer(m)) m.addTo(map);
        if (!ok && map.hasLayer(m)) map.removeLayer(m);
      });
    }
    qsa('.spotlight .spot').forEach(function (spot) {
      var vis = 0;
      qsa('li', spot).forEach(function (li) {
        var a = qs('a[data-slug]', li), ok = a ? matchEl(a, flt) : true;
        li.style.display = ok ? '' : 'none'; if (ok) vis++;
      });
      spot.style.display = vis ? '' : 'none';
    });
    qsa('.vtimeline .vt-item').forEach(function (item) {
      var show;
      if (flt === 'wwii' || flt === 'coldwar' || flt === 'modern') {
        show = item.getAttribute('data-era') === flt;
        qsa('.vt-spy', item).forEach(function (c) { c.style.display = ''; });
      } else if (flt === 'mem' || flt === 'beyond') {
        var any = false;
        qsa('.vt-spy', item).forEach(function (c) {
          var ok = matchEl(c, flt); c.style.display = ok ? '' : 'none'; if (ok) any = true;
        });
        show = any;
      } else {
        qsa('.vt-spy', item).forEach(function (c) { c.style.display = ''; });
        show = true;
      }
      item.style.display = show ? '' : 'none';
    });
  }
  function updateCounts(flt) {
    var total = FIG.length;
    var n = FIG.filter(function (f) { return matchFig(f, flt); }).length;
    var fc = document.getElementById('fbcount');
    if (fc) fc.textContent = flt === 'all' ? total + ' figures' : n + ' of ' + total;
    var ac = document.getElementById('archive-count');
    if (ac) ac.textContent = total + ' figures';
    var r = document.getElementById('fbreset'); if (r) r.hidden = (flt === 'all');
    var es = document.getElementById('emptystate'); if (es) es.hidden = (n > 0);
  }
  function setFilter(flt) {
    currentFilter = flt;
    qsa('#filterbar .fb').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-filter') === flt); });
    qsa('.ep').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-filter') === flt); });
    applyFilter(flt);
    updateCounts(flt);
  }
  function wireFilters() {
    qsa('#filterbar .fb').forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); }); });
    qsa('.ep').forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); scrollToId('regions'); }); });
    qsa('.era-rail button').forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); scrollToId('timeline'); }); });
    var r = document.getElementById('fbreset'); if (r) r.addEventListener('click', function () { setFilter('all'); });
    var es = document.getElementById('esreset'); if (es) es.addEventListener('click', function () { setFilter('all'); });
  }

  // ---------------- drawer ----------------
  function buildDrawer() {
    if (document.getElementById('drawer')) return;
    var back = document.createElement('div'); back.className = 'drawer-backdrop'; back.id = 'dbackdrop';
    var d = document.createElement('aside'); d.className = 'drawer'; d.id = 'drawer'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML =
      '<div class="drawer-top">' +
        '<div class="drawer-step"><button id="dprev" aria-label="Previous figure">&larr; Prev</button>' +
        '<button id="dnext" aria-label="Next figure">Next &rarr;</button></div>' +
        '<button class="drawer-close" id="dclose" aria-label="Close">&times;</button>' +
      '</div>' +
      '<div id="dportrait"></div>' +
      '<div class="drawer-meta" id="dmeta"></div>' +
      '<h2 class="drawer-name" id="dname"></h2>' +
      '<div class="drawer-role" id="drole"></div>' +
      '<div class="rec-head">Record &amp; Context</div>' +
      '<dl class="drawer-record" id="drecord"></dl>' +
      '<div class="drawer-tabs" id="dtabs"></div>' +
      '<div class="drawer-body" id="dbody"></div>' +
      '<a class="drawer-full" id="dfull" href="#">Open full dossier page &rarr;</a>';
    document.body.appendChild(back); document.body.appendChild(d);
    back.addEventListener('click', closeDrawer);
    qs('#dclose').addEventListener('click', closeDrawer);
    qs('#dprev').addEventListener('click', function () { step(-1); });
    qs('#dnext').addEventListener('click', function () { step(1); });
    document.addEventListener('keydown', function (e) {
      if (!d.classList.contains('open')) return;
      if (e.key === 'Escape') closeDrawer();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });
  }
  function setTab(tabs, i) {
    qsa('#dtabs .dtab').forEach(function (b, j) { b.classList.toggle('active', j === i); });
    qs('#dbody').innerHTML = tabs[i].html;
  }
  function openDrawer(slug) {
    var f = BY[slug]; if (!f) return;
    current = slug;
    var cls = f.memorial ? '\u2605 Memorial Wall officer' : '\u2022 Beyond the Wall';
    qs('#dmeta').textContent = cls;
    qs('#dname').textContent = f.name;
    qs('#drole').textContent = f.role || '';
    qs('#dfull').setAttribute('href', f.url);
    var recRows = [['Years', endash(f.years)], ['Theater', f.region], f.service ? ['Service', f.service] : null, ['Sources', (f.sources || []).length ? (f.sources.length + ' linked') : 'On page']].filter(Boolean);
    qs('#drecord').innerHTML = recRows.map(function (r) { return '<div class="rec-row"><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('');
    var dp = qs('#dportrait');
    var pimg = (window.PORTRAITS || {})[slug];
    dp.innerHTML = pimg ? '<img class="drawer-portrait" src="' + esc(pimg) + '" alt="' + esc(f.name) + '" loading="lazy">' : '';

    var tabs = [{ k: 'Overview', html: '<p>' + esc(f.overview || 'Overview coming soon.') + '</p>' }];
    if (f.impact) tabs.push({ k: 'Diplomatic Impact', html: '<p>' + esc(f.impact) + '</p>' });
    var srcs = (f.sources || []).map(function (s) {
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + '</a></li>';
    }).join('');
    tabs.push({ k: 'Sources', html: srcs ? '<ul class="drawer-src">' + srcs + '</ul>' : '<p>No sources listed.</p>' });

    var tb = qs('#dtabs'); tb.innerHTML = '';
    tabs.forEach(function (t, i) {
      var b = document.createElement('button'); b.className = 'dtab' + (i === 0 ? ' active' : ''); b.textContent = t.k;
      b.addEventListener('click', function () { setTab(tabs, i); });
      tb.appendChild(b);
    });
    setTab(tabs, 0);

    qs('#drawer').classList.add('open');
    qs('#drawer').setAttribute('aria-hidden', 'false');
    qs('#dbackdrop').classList.add('open');
    document.body.classList.add('no-scroll');
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'dossier', title: 'Dossier opened', event: true });
  }
  function closeDrawer() {
    var d = qs('#drawer'); if (!d) return;
    d.classList.remove('open'); d.setAttribute('aria-hidden', 'true');
    qs('#dbackdrop').classList.remove('open');
    document.body.classList.remove('no-scroll');
  }
  function step(dir) {
    if (!current) return;
    var i = ORDER.indexOf(current); if (i < 0) return;
    openDrawer(ORDER[(i + dir + ORDER.length) % ORDER.length]);
  }
  function wireClicks() {
    document.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      var a = e.target.closest ? e.target.closest('[data-slug]') : null;
      if (!a || !a.hasAttribute('data-slug')) return;
      var slug = a.getAttribute('data-slug');
      if (!BY[slug]) return;
      e.preventDefault();
      openDrawer(slug);
    });
  }

  // ---------------- search ----------------
  function buildSearch() {
    if (document.getElementById('soverlay')) return;
    var btn = document.getElementById('searchbtn');
    if (btn) btn.addEventListener('click', openSearch);

    var ov = document.createElement('div'); ov.className = 'search-overlay'; ov.id = 'soverlay'; ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML =
      '<div class="search-box">' +
        '<input id="sinput" type="text" autocomplete="off" spellcheck="false" placeholder="Search figures, events, regions\u2026">' +
        '<div class="search-results" id="sresults"></div>' +
        '<div class="search-hint"><kbd>\u2191</kbd><kbd>\u2193</kbd> move \u00b7 <kbd>\u21b5</kbd> open \u00b7 <kbd>Esc</kbd> close</div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeSearch(); });

    var index = buildIndex();
    var input = qs('#sinput'), results = qs('#sresults'), sel = 0, shown = [];

    function render(q) {
      q = (q || '').trim().toLowerCase();
      shown = (q ? index.filter(function (it) { return it.hay.indexOf(q) >= 0; }) : index).slice(0, 10);
      sel = 0;
      results.innerHTML = shown.map(function (it, i) {
        return '<div class="sr' + (i === 0 ? ' sel' : '') + '" data-i="' + i + '">' +
          '<span class="sr-label">' + esc(it.label) + '</span>' +
          '<span class="sr-kind">' + it.kind + (it.sub ? ' \u00b7 ' + esc(it.sub) : '') + '</span></div>';
      }).join('') || '<div class="sr-empty">No matches</div>';
      qsa('.sr', results).forEach(function (el) {
        el.addEventListener('mouseenter', function () { setSel(+el.getAttribute('data-i')); });
        el.addEventListener('click', function () { activate(shown[+el.getAttribute('data-i')]); });
      });
    }
    function setSel(i) { sel = i; qsa('.sr', results).forEach(function (el, j) { el.classList.toggle('sel', j === i); }); }
    function activate(it) {
      if (!it) return;
      if (it.type === 'figure') { closeSearch(); openDrawer(it.slug); }
      else if (it.type === 'event') { window.location.href = it.href; }
      else if (it.type === 'region') { closeSearch(); scrollToId('regions'); }
    }
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(sel + 1, shown.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(sel - 1, 0)); }
      else if (e.key === 'Enter') { e.preventDefault(); activate(shown[sel]); }
      else if (e.key === 'Escape') { closeSearch(); }
    });
    window._wosSearchRender = render;
  }
  function buildIndex() {
    var idx = FIG.map(function (f) {
      return { type: 'figure', kind: 'Figure', label: f.name, sub: f.region, slug: f.slug,
               hay: (f.name + ' ' + (f.region || '') + ' ' + (f.role || '')).toLowerCase() };
    });
    qsa('.vt-title a').forEach(function (a) {
      idx.push({ type: 'event', kind: 'Event', label: a.textContent.trim(), href: a.getAttribute('href'),
                 hay: a.textContent.trim().toLowerCase() });
    });
    var seen = {};
    qsa('.spot .spot-h span').forEach(function (h) {
      var name = h.textContent.replace('\u2192', '').trim();
      if (!name || /^\d+$/.test(name) || seen[name]) return; seen[name] = 1;
      idx.push({ type: 'region', kind: 'Region', label: name, hay: name.toLowerCase() });
    });
    return idx;
  }
  function openSearch() {
    var ov = qs('#soverlay'); if (!ov) return;
    ov.classList.add('open'); ov.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    if (window._wosSearchRender) window._wosSearchRender('');
    var inp = qs('#sinput'); if (inp) { inp.value = ''; setTimeout(function () { inp.focus(); }, 30); }
  }
  function closeSearch() {
    var ov = qs('#soverlay'); if (!ov) return;
    ov.classList.remove('open'); ov.setAttribute('aria-hidden', 'true');
    var dr = qs('#drawer');
    if (!dr || !dr.classList.contains('open')) document.body.classList.remove('no-scroll');
  }
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openSearch(); return; }
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') { e.preventDefault(); openSearch(); }
  });

  // expose for the hero stage
  window.WOS = { openDrawer: openDrawer, setFilter: setFilter };
})();
