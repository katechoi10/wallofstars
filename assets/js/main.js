(function () {
  var FIG = [], BY = {}, MARKERS = {}, ORDER = [], map = null, current = null, currentFilter = 'all';
  var CLUSTERS = {}, CLUSTER_PX = 24;
  var WORLD_PTS = null, resetBtn = null, initZoom = null;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function qs(s, c) { return (c || document).querySelector(s); }
  function qsa(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function endash(s) { return String(s || '').replace('-', '\u2013'); }
  function fmtCoord(lat, lon) {
    function part(v, pos, neg) { return Math.abs(v).toFixed(2) + '\u00b0 ' + (v >= 0 ? pos : neg); }
    return part(lat, 'N', 'S') + ' \u00b7 ' + part(lon, 'E', 'W');
  }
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
      buildWall();
      buildBeyond();
      wireFilters();
      wireClicks();
      wireLedger();
      updateCounts('all');
      focusFromURL();
    })
    .catch(function () { /* interactive layer unavailable; links still navigate */ });

  // ---------------- Double Exposure: Cover | Record -----------------
  // Delegated toggle: works in the drawer and on standalone dossier pages.
  function dexMarkup(cover, record) {
    return '<div class="dex-seg" role="group" aria-label="Cover or record">' +
      '<button type="button" class="dex-btn" data-dex-state="cover" aria-pressed="true">Cover</button>' +
      '<button type="button" class="dex-btn" data-dex-state="record" aria-pressed="false">Record</button>' +
      '</div><div class="dex-panels">' +
      '<p class="dex-panel" data-dex-panel="cover" data-active="true"><span class="dex-k">The cover</span>' + esc(cover) + '</p>' +
      '<p class="dex-panel" data-dex-panel="record" data-active="false" aria-hidden="true"><span class="dex-k">The record</span>' + esc(record) + '</p>' +
      '</div>';
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.dex-btn') : null;
    if (!btn) return;
    var root = btn.closest('.dex'); if (!root) return;
    var state = btn.getAttribute('data-dex-state');
    qsa('.dex-btn', root).forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    qsa('.dex-panel', root).forEach(function (p) {
      var on = p.getAttribute('data-dex-panel') === state;
      p.setAttribute('data-active', on ? 'true' : 'false');
      p.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
  });

  // ---------------- map ----------------
  function markerIcon(f) {
    var mem = !!f.memorial, fill = mem ? '#D4AF5A' : '#C8D0DF';
    var shape = mem
      ? '<circle cx="11" cy="11" r="6.3" fill="' + fill + '" stroke="#080B12" stroke-width="1.5"/>'
      : '<rect x="5" y="5" width="12" height="12" rx="1.5" transform="rotate(45 11 11)" fill="' + fill + '" stroke="#080B12" stroke-width="1.5"/>';
    return L.divIcon({
      className: 'mk ' + (mem ? 'mk-mem' : 'mk-beyond'),
      html: '<svg class="mk-svg" viewBox="0 0 22 22" width="22" height="22">' + shape + '</svg>',
      iconSize: [22, 22], iconAnchor: [11, 11]
    });
  }
  function highlight(slug, on) {
    var m = MARKERS[slug];
    if (m) { var el = m.getElement && m.getElement(); if (el) el.classList.toggle('hl', on); if (m.setZIndexOffset) m.setZIndexOffset(on ? 1000 : 0); }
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

  // living map: connect same-era figures into faint network threads across the globe
  var ARC_ERAS = ['wwii', 'coldwar', 'modern'];
  var ARCS = {};
  function arcPoints(a, b) {
    var dy = b[0] - a[0], dx = b[1] - a[1];
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var off = dist * 0.16;
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    var cx = mx + (dx / dist) * off, cy = my - (dy / dist) * off;
    var pts = [];
    for (var t = 0; t <= 1.0001; t += 1 / 20) { var u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]); }
    return pts;
  }
  function buildArcs() {
    if (!map || !window.L) return;
    map.createPane('arcs'); map.getPane('arcs').style.zIndex = 630;
    ARC_ERAS.forEach(function (era) {
      var figs = FIG.filter(function (f) { return f.lat != null && f.lon != null && (f.eras || []).indexOf(era) >= 0; }).sort(function (a, b) { return a.lon - b.lon; });
      var lines = [];
      for (var i = 0; i < figs.length - 1; i++) {
        var pl = L.polyline(arcPoints([figs[i].lat, figs[i].lon], [figs[i + 1].lat, figs[i + 1].lon]), { pane: 'arcs', color: '#6E86A8', weight: 1.1, opacity: 0, interactive: false, className: 'era-arc' });
        pl.addTo(map); lines.push(pl);
      }
      ARCS[era] = lines;
    });
    var revealed = false;
    function reveal() {
      if (revealed) return; revealed = true;
      var order = 0;
      ARC_ERAS.forEach(function (era) {
        (ARCS[era] || []).forEach(function (pl) {
          var el = pl._path;
          if (el && !reduce) {
            el.style.strokeDasharray = '2600'; el.style.strokeDashoffset = '2600';
            (function (e, d) { setTimeout(function () { e.style.transition = 'stroke-dashoffset 1.5s ease'; e.style.strokeDashoffset = '0'; }, d * 55); })(el, order++);
          }
        });
      });
      updateArcs(currentFilter);
    }
    if ('IntersectionObserver' in window && mapEl) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { reveal(); io.disconnect(); } }); }, { threshold: 0.18 });
      io.observe(mapEl);
    } else { reveal(); }
  }
  function updateArcs(flt) {
    var isEra = (flt === 'wwii' || flt === 'coldwar' || flt === 'modern');
    ARC_ERAS.forEach(function (era) {
      var op = flt === 'all' ? 0.2 : (isEra ? (era === flt ? 0.5 : 0) : 0.12);
      (ARCS[era] || []).forEach(function (pl) { pl.setStyle({ opacity: op }); });
    });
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

    // markers at true coordinates; overlapping same-city pins are resolved on
    // click by a multi-figure picker (pickOrOpen), so every figure stays reachable
    var pts = [];
    FIG.forEach(function (f) {
      if (f.lat == null || f.lon == null) return;
      var m = L.marker([f.lat, f.lon], { icon: markerIcon(f), pane: 'markers', keyboard: false }).addTo(map);
      m.on('click', function () { pickOrOpen(f.slug); });
      m.on('mouseover', function () { markersNear(f.slug).forEach(function (s) { highlight(s, true); }); });
      m.on('mouseout', function () { markersNear(f.slug).forEach(function (s) { highlight(s, false); }); });
      MARKERS[f.slug] = m;
      pts.push([f.lat, f.lon]);
      // route hook: if a figure later gets f.route = [[lat,lon],...], a dashed
      // hairline joins the posts on hover. Inert while no figure has a route.
      if (f.route && f.route.length > 1) {
        var rl = L.polyline(f.route, { color: '#3F4E69', weight: 1, dashArray: '4 5', opacity: 0, interactive: false }).addTo(map);
        m.on('mouseover', function () { rl.setStyle({ opacity: .85 }); });
        m.on('mouseout', function () { rl.setStyle({ opacity: 0 }); });
      }
    });
    WORLD_PTS = pts;
    buildArcs();
    map.on('zoomend moveend', recluster);
    if (pts.length) map.fitBounds(pts, { padding: [42, 42] });

    // "Reset world view" control, shown once the map is zoomed/panned in
    resetBtn = document.createElement('button');
    resetBtn.type = 'button'; resetBtn.className = 'map-reset'; resetBtn.textContent = 'Reset world view'; resetBtn.hidden = true;
    resetBtn.addEventListener('click', function () { closePicker(); if (WORLD_PTS) map.fitBounds(WORLD_PTS, { padding: [42, 42], animate: !reduce }); });
    mapEl.appendChild(resetBtn);
    map.once('moveend', function () { initZoom = map.getZoom(); });
    map.on('zoomend', function () { if (resetBtn && initZoom != null) resetBtn.hidden = (map.getZoom() <= initZoom + 0.3); });
    map.on('movestart zoomstart', closePicker);
    map.on('click', closePicker);

    qsa('#regions a[data-slug]').forEach(function (a) {
      var slug = a.getAttribute('data-slug');
      a.addEventListener('mouseenter', function () { highlight(slug, true); });
      a.addEventListener('mouseleave', function () { highlight(slug, false); });
    });
    // region cards pan the map to that region's figures
    qsa('.spotlight .spot').forEach(function (spot) {
      var nameEl = qs('.spot-h span', spot);
      if (!nameEl) return;
      var region = nameEl.textContent.replace('\u2192', '').trim();
      nameEl.classList.add('spot-pan');
      nameEl.setAttribute('role', 'button'); nameEl.setAttribute('tabindex', '0');
      nameEl.addEventListener('click', function () { panToRegion(region); });
      nameEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); panToRegion(region); } });
    });
    recluster();
  }

  // ---------------- map: multi-figure picker + region pan ----------------
  function grpRow(s) {
    var g = BY[s], mk = g.memorial ? '\u2605' : '\u25C6';
    return '<span class="tt-row"><span class="tt-mk ' + (g.memorial ? 'gold' : 'dia') + '">' + mk + '</span>' + esc(g.name) + '<em>' + esc(endash(g.years)) + '</em></span>';
  }
  function groupTip(group) {
    var regs = {}; group.forEach(function (s) { if (BY[s].region) regs[BY[s].region] = 1; });
    var keys = Object.keys(regs), where = keys.length === 1 ? esc(keys[0]) + ' \u00b7 ' : '';
    return '<span class="tt-grp">' + where + group.length + ' figures here</span>' + group.map(grpRow).join('');
  }
  function markerTip(slug) {
    var group = markersNear(slug);
    if (group.length > 1) return groupTip(group);
    var f = BY[slug];
    return '<strong>' + esc(f.name) + '</strong><span class="tt-meta">' + esc(endash(f.years)) + (f.years && f.region ? ' \u00b7 ' : '') + esc(f.region || '') + '</span>';
  }
  function clusterIcon(n, mem) {
    var fill = mem ? '#D4AF5A' : '#C8D0DF';
    if (mem) return L.divIcon({ className: 'mk mk-cluster mk-mem', html: '<span class="mk-cl mk-cl-circ" style="background:' + fill + '">' + n + '</span>', iconSize: [28, 28], iconAnchor: [14, 14] });
    return L.divIcon({ className: 'mk mk-cluster mk-beyond', html: '<span class="mk-cl mk-cl-dia" style="background:' + fill + '"><span class="mk-cl-n">' + n + '</span></span>', iconSize: [28, 28], iconAnchor: [14, 14] });
  }
  // greedy pixel clustering within one list of slugs
  function clusterGroups(list) {
    var pt = {}; list.forEach(function (s) { pt[s] = map.latLngToContainerPoint(MARKERS[s].getLatLng()); });
    var used = {}, out = [];
    list.forEach(function (s) {
      if (used[s]) return;
      var group = [s]; used[s] = true;
      list.forEach(function (t) {
        if (used[t]) return;
        if (Math.abs(pt[t].x - pt[s].x) < CLUSTER_PX && Math.abs(pt[t].y - pt[s].y) < CLUSTER_PX) { group.push(t); used[t] = true; }
      });
      out.push(group);
    });
    return out;
  }
  function addBadge(group, mem, placed) {
    var lat = 0, lon = 0;
    group.forEach(function (g) { var ll = MARKERS[g].getLatLng(); lat += ll.lat; lon += ll.lng; if (map.hasLayer(MARKERS[g])) map.removeLayer(MARKERS[g]); });
    var pos = L.latLng(lat / group.length, lon / group.length);
    // keep a star-cluster and a diamond-cluster at the same spot from stacking
    var p = map.latLngToContainerPoint(pos), guard = 0;
    while (guard++ < 8 && placed.some(function (q) { return Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 30; })) p = L.point(p.x, p.y + 30);
    if (guard > 1) pos = map.containerPointToLatLng(p);
    placed.push(p);
    var badge = L.marker(pos, { icon: clusterIcon(group.length, mem), pane: 'markers', keyboard: false });
    (function (grp, pp) {
      badge.on('mouseover', function () { grp.forEach(function (x) { highlight(x, true); }); });
      badge.on('mouseout', function () { grp.forEach(function (x) { highlight(x, false); }); });
      badge.on('click', function () { openPicker(grp, pp); });
    })(group, pos);
    badge.addTo(map);
    CLUSTERS[(mem ? 'm:' : 'b:') + group.join('|')] = badge;
  }
  // collapse overlapping markers into a count badge, keeping stars and
  // diamonds in separate badges; zooming in splits a badge into its figures
  function recluster() {
    if (!map) return;
    var keys = Object.keys(MARKERS);
    keys.forEach(function (s) { if (!matchFig(BY[s], currentFilter) && map.hasLayer(MARKERS[s])) map.removeLayer(MARKERS[s]); });
    Object.keys(CLUSTERS).forEach(function (id) { if (map.hasLayer(CLUSTERS[id])) map.removeLayer(CLUSTERS[id]); });
    CLUSTERS = {};
    var elig = keys.filter(function (s) { return matchFig(BY[s], currentFilter); });
    var placed = [];
    [[elig.filter(function (s) { return BY[s].memorial; }), true],
     [elig.filter(function (s) { return !BY[s].memorial; }), false]].forEach(function (pair) {
      clusterGroups(pair[0]).forEach(function (group) {
        if (group.length === 1) { var m = MARKERS[group[0]]; if (!map.hasLayer(m)) m.addTo(map); }
        else addBadge(group, pair[1], placed);
      });
    });
  }
  function markersNear(slug) {
    var m0 = MARKERS[slug]; if (!m0 || !map) return [slug];
    var p0 = map.latLngToContainerPoint(m0.getLatLng()), near = [];
    Object.keys(MARKERS).forEach(function (s) {
      var m = MARKERS[s]; if (!map.hasLayer(m)) return;
      var p = map.latLngToContainerPoint(m.getLatLng());
      if (Math.abs(p.x - p0.x) < 16 && Math.abs(p.y - p0.y) < 16) near.push(s);
    });
    return near.length ? near : [slug];
  }
  function pickOrOpen(slug) {
    var group = markersNear(slug);
    if (group.length > 1) openPicker(group, MARKERS[slug].getLatLng());
    else openDrawer(slug);
  }
  function closePicker() { var p = document.getElementById('mappicker'); if (p && p.parentNode) p.parentNode.removeChild(p); }
  function openPicker(slugs, latlng) {
    closePicker();
    var pt = map.latLngToContainerPoint(latlng);
    var card = document.createElement('div'); card.className = 'map-picker'; card.id = 'mappicker'; card.setAttribute('role', 'dialog');
    card.innerHTML = '<div class="mp-head">' + slugs.length + ' figures at this location</div>' +
      slugs.map(function (s) {
        var g = BY[s]; var mk = g.memorial ? '\u2605' : '\u25C6';
        return '<button type="button" class="mp-item" data-slug="' + esc(s) + '">' +
          '<span class="mp-mark' + (g.memorial ? ' mem' : '') + '">' + mk + '</span>' +
          '<span class="mp-nm">' + esc(g.name) + '</span>' +
          '<span class="mp-meta">' + esc(endash(g.years)) + (g.region ? ' \u00b7 ' + esc(g.region) : '') + '</span></button>';
      }).join('');
    mapEl.appendChild(card);
    var mw = mapEl.clientWidth, mh = mapEl.clientHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    card.style.left = Math.min(Math.max(8, pt.x + 14), Math.max(8, mw - cw - 8)) + 'px';
    card.style.top = Math.min(Math.max(8, pt.y + 14), Math.max(8, mh - ch - 8)) + 'px';
    qsa('.mp-item', card).forEach(function (b) {
      b.addEventListener('click', function () { var s = b.getAttribute('data-slug'); closePicker(); openDrawer(s); });
    });
    var first = card.querySelector('.mp-item'); if (first) first.focus();
  }
  function panToRegion(region) {
    if (!map) return;
    var rp = FIG.filter(function (f) { return f.region === region && f.lat != null && f.lon != null; }).map(function (f) { return [f.lat, f.lon]; });
    if (!rp.length) return;
    closePicker();
    map.fitBounds(rp, { padding: [60, 60], maxZoom: 5, animate: !reduce });
    if (resetBtn) resetBtn.hidden = false;
    scrollToId('regions');
  }

  // Arriving from a full dossier page's location link (/?focus=<slug>#regions):
  // reveal the map and zoom to that figure's theater, exactly as the preview
  // drawer's Theater link does.
  function focusFromURL() {
    var mt = /[?&]focus=([^&#]+)/.exec(window.location.search);
    if (!mt) return;
    var f = BY[decodeURIComponent(mt[1])];
    if (!f || !f.region) return;
    scrollToId('regions');
    setTimeout(function () { panToRegion(f.region); }, 520);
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
    if (map) { currentFilter = flt; recluster(); }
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
    qsa('.beyondfield .bstar').forEach(function (b) {
      var f = BY[b.getAttribute('data-slug')];
      b.classList.toggle('dim', !(f && matchFig(f, flt)));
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
    qsa('.era-rail button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-filter') === flt); });
    var isEra = (flt === 'wwii' || flt === 'coldwar' || flt === 'modern');
    qsa('.dipmile').forEach(function (b) {
      var era = b.getAttribute('data-filter');
      b.classList.toggle('on', isEra && era === flt);
      b.classList.toggle('dim', isEra && era !== flt);
    });
    var dr = document.getElementById('dipreset'); if (dr) dr.hidden = !isEra;
    applyFilter(flt);
    updateArcs(flt);
    updateCounts(flt);
  }
  function wireFilters() {
    qsa('#filterbar .fb').forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); }); });
    qsa('.ep').forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); scrollToId('regions'); }); });
    qsa('.era-rail button').forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-filter')); scrollToId('timeline'); }); });
    var r = document.getElementById('fbreset'); if (r) r.addEventListener('click', function () { setFilter('all'); });
    var es = document.getElementById('esreset'); if (es) es.addEventListener('click', function () { setFilter('all'); });
    qsa('.dipmile').forEach(function (b) {
      b.addEventListener('click', function () {
        var era = b.getAttribute('data-filter');
        setFilter(currentFilter === era ? 'all' : era);
        scrollToId('timeline');
      });
    });
    var dr = document.getElementById('dipreset'); if (dr) dr.addEventListener('click', function () { setFilter('all'); });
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
      '<div id="dex" class="dex" hidden></div>' +
      '<div class="rec-head"><span>Record &amp; Context</span><button class="copylink" type="button" id="dcopy">Copy link</button></div>' +
      '<dl class="drawer-record" id="drecord"></dl>' +
      '<div id="dgap"></div>' +
      '<div class="drawer-tabs" id="dtabs"></div>' +
      '<div class="drawer-body" id="dbody"></div>' +
      '<div class="drawer-actions"><button type="button" class="drawer-compare" id="dcompare">\u21c4 Compare with another figure</button>' +
      '<a class="drawer-full" id="dfull" href="#">Open full dossier page &rarr;</a></div>';
    document.body.appendChild(back); document.body.appendChild(d);
    back.addEventListener('click', closeDrawer);
    qs('#dclose').addEventListener('click', closeDrawer);
    qs('#dprev').addEventListener('click', function () { step(-1); });
    qs('#dnext').addEventListener('click', function () { step(1); });
    qs('#dcompare').addEventListener('click', function () { if (current) startCompare(current); });
    document.addEventListener('keydown', function (e) {
      if (!d.classList.contains('open')) return;
      if (e.key === 'Escape') closeDrawer();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });
  }
  function setTab(tabs, i) {
    qsa('#dtabs .dtab').forEach(function (b, j) { b.classList.toggle('active', j === i); });
    var body = qs('#dbody'); body.innerHTML = tabs[i].html;
    if (!reduce) { body.style.opacity = '0'; body.style.transition = 'opacity .16s ease'; requestAnimationFrame(function () { body.style.opacity = '1'; }); }
    else { body.style.opacity = '1'; }
  }
  function drawerSections() {
    return [qs('#drole'), qs('#drawer .rec-head'), qs('#drecord'), qs('#dgap'),
            qs('#dportrait'), qs('#dtabs'), qs('#dbody'), qs('#dcompare'),
            qs('#drawer .drawer-step'), qs('#dfull')];
  }
  // minimal drawer for the 32 unnamed stars: only the honest Cover / Record
  function openUnnamed(f) {
    qs('#dmeta').innerHTML = '<span class="meta-mk slate">\u2606</span> Unnamed Memorial Wall star';
    qs('#dname').innerHTML = 'An unnamed star<span class="name-void" aria-hidden="true"></span>';
    qs('#dname').classList.add('is-void');
    drawerSections().forEach(function (el) { if (el) el.hidden = true; });
    var dex = qs('#dex'); if (dex) { dex.innerHTML = dexMarkup(f.cover, f.record); dex.hidden = false; }
    qs('#drawer').classList.add('open'); qs('#drawer').setAttribute('aria-hidden', 'false');
    qs('#dbackdrop').classList.add('open'); document.body.classList.add('no-scroll');
  }
  function openDrawer(slug) {
    var f = BY[slug]; if (!f) return;
    if (compareA !== null && slug !== compareA) { openCompare(compareA, slug); return; }
    current = slug;
    if (f.unnamed) { openUnnamed(f); return; }
    drawerSections().forEach(function (el) { if (el) el.hidden = false; });
    qs('#dname').classList.remove('is-void');
    qs('#dmeta').innerHTML = f.memorial ? '<span class="meta-mk gold">\u2605</span> Memorial Wall officer' : '<span class="meta-mk dia">\u25C6</span> Beyond the Wall';
    qs('#dname').innerHTML = '<a class="dname-link" href="' + esc(f.url) + '">' + esc(f.name) + '</a>';
    qs('#drole').textContent = f.role || '';
    qs('#dfull').setAttribute('href', f.url);
    var dex = qs('#dex');
    if (dex) { if (f.cover && f.record) { dex.innerHTML = dexMarkup(f.cover, f.record); dex.hidden = false; } else { dex.innerHTML = ''; dex.hidden = true; } }
    var recRows = [['Years', endash(f.years), 'period'], ['Theater', f.region, 'post'], f.service ? ['Service', f.service, ''] : null, ['Sources', (f.sources || []).length ? (f.sources.length + ' linked') : 'On page', '']].filter(Boolean);
    qs('#drecord').innerHTML = recRows.map(function (r) {
      var dd = r[2] && r[1] ? '<button type="button" class="rec-link" data-act="' + r[2] + '">' + esc(r[1]) + '</button>' : esc(r[1] || '\u2014');
      if (r[0] === 'Theater' && f.lat != null && f.lon != null) {
        dd += '<span class="rec-coord">' + fmtCoord(f.lat, f.lon) + '</span>';
      }
      return '<div class="rec-row"><dt>' + r[0] + '</dt><dd>' + dd + '</dd></div>';
    }).join('');
    qsa('#drecord .rec-link').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        closeDrawer();
        if (act === 'post') { scrollToId('regions'); if (f.region) setTimeout(function () { panToRegion(f.region); }, 420); }
        else if (act === 'period') { scrollToId('timeline'); }
      });
    });
    var dg = qs('#dgap'); if (dg) dg.innerHTML = f.recordGap ? '<div class="drawer-gap"><span class="gapmark">\u2606</span> ' + esc(f.recordGap) + '</div>' : '';
    var dc = qs('#dcopy'); if (dc) dc.setAttribute('data-url', window.location.origin + f.url);
    var dp = qs('#dportrait');
    var pimg = (window.PORTRAITS || {})[slug];
    var pcred = (window.PORTRAIT_CREDITS || {})[slug] || 'Public domain, via Wikimedia Commons.';
    var dmk = f.memorial ? 'star' : 'dia';
    if (pimg) {
      dp.innerHTML = '<div class="dp-frame"><img class="drawer-portrait" src="' + esc(pimg) + '" alt="' + esc(f.name) + '" loading="lazy"></div>' +
        (f.code ? '<div class="dp-code">' + esc(f.code) + '</div>' : '') +
        '<figcaption class="dp-credit">' + pcred + '</figcaption>';
    } else {
      dp.innerHTML = '<div class="dp-nophoto" data-mk="' + dmk + '">' +
        '<span class="np-mark">' + (dmk === 'star' ? '\u2605' : '\u25C6') + '</span>' +
        (f.code ? '<span class="np-code">' + esc(f.code) + '</span>' : '') +
        '<span class="np-note">No portrait on file</span></div>';
    }

    var tabs = [{ k: 'Overview', html: '<p class="dov">' + esc(f.overview || 'Overview coming soon.') + '</p>' }];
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

  // ---------------- compare two figures (Module 1) ----------------
  var compareA = null, compareReturn = null, CMP = { a: null, b: null };
  function cmpGlyph(f) { return f.memorial ? '<span class="cmp-mk gold">\u2605</span>' : '<span class="cmp-mk dia">\u25C6</span>'; }
  function startCompare(slug) {
    compareA = slug;
    closeDrawer();
    var bar = qs('#comparebar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'comparebar'; bar.className = 'comparebar';
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<span class="cb-txt"></span><button type="button" class="cb-cancel" id="cbcancel">Cancel</button>';
      document.body.appendChild(bar);
      qs('#cbcancel').addEventListener('click', cancelCompare);
    }
    bar.querySelector('.cb-txt').innerHTML = 'Comparing <strong>' + esc(BY[slug].name) + '</strong> \u00b7 pick another figure to compare';
    bar.classList.add('show');
  }
  function cancelCompare() {
    compareA = null;
    var bar = qs('#comparebar'); if (bar) bar.classList.remove('show');
  }
  function cmpCol(slug) {
    var f = BY[slug];
    var pimg = (window.PORTRAITS || {})[slug];
    var pcred = (window.PORTRAIT_CREDITS || {})[slug] || 'Public domain, via Wikimedia Commons.';
    var port = pimg
      ? '<div class="dp-frame"><img class="drawer-portrait" src="' + esc(pimg) + '" alt="' + esc(f.name) + '" loading="lazy"></div><figcaption class="dp-credit">' + pcred + '</figcaption>'
      : '<div class="dp-frame dp-empty"><span>No portrait on file</span></div>';
    var rows = [['Years', endash(f.years)], ['Region', f.region], f.service ? ['Service', f.service] : null, f.role ? ['Role', f.role] : null].filter(Boolean);
    var rowsHtml = rows.map(function (r) { return '<div class="cmp-row"><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('');
    return '<div class="cmp-col">' + port +
      '<div class="cmp-mkname">' + cmpGlyph(f) + '<h3>' + esc(f.name) + '</h3></div>' +
      '<dl class="cmp-record">' + rowsHtml + '</dl>' +
      '<p class="cmp-ov">' + esc(f.overview || 'Overview coming soon.') + '</p>' +
      '<a class="drawer-full" href="' + esc(f.url) + '">Open full dossier page \u2192</a></div>';
  }
  function renderCompare() { qs('#cmpbody').innerHTML = cmpCol(CMP.a) + cmpCol(CMP.b); }
  function buildCompareModal() {
    if (document.getElementById('cmpmodal')) return;
    var back = document.createElement('div'); back.className = 'cmp-backdrop'; back.id = 'cmpback';
    var m = document.createElement('div'); m.className = 'cmp-modal'; m.id = 'cmpmodal';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Compare two figures');
    m.innerHTML =
      '<div class="cmp-top"><span class="cmp-title">Compare two figures</span>' +
      '<div class="cmp-ctrl"><button type="button" id="cmpswap">\u21c4 Swap</button>' +
      '<button type="button" class="cmp-x" id="cmpclose" aria-label="Close comparison">&times;</button></div></div>' +
      '<div class="cmp-grid" id="cmpbody"></div>';
    document.body.appendChild(back); document.body.appendChild(m);
    back.addEventListener('click', closeCompare);
    qs('#cmpclose').addEventListener('click', closeCompare);
    qs('#cmpswap').addEventListener('click', function () { var t = CMP.a; CMP.a = CMP.b; CMP.b = t; renderCompare(); });
    document.addEventListener('keydown', function (e) {
      if (!m.classList.contains('open')) return;
      if (e.key === 'Escape') closeCompare();
    });
  }
  function openCompare(a, b) {
    compareA = null;
    var bar = qs('#comparebar'); if (bar) bar.classList.remove('show');
    compareReturn = document.activeElement;
    buildCompareModal();
    CMP.a = a; CMP.b = b; renderCompare();
    qs('#cmpmodal').classList.add('open');
    qs('#cmpback').classList.add('open');
    document.body.classList.add('no-scroll');
    var c = qs('#cmpclose'); if (c) c.focus();
  }
  function closeCompare() {
    var m = qs('#cmpmodal'); if (!m) return;
    m.classList.remove('open'); qs('#cmpback').classList.remove('open');
    document.body.classList.remove('no-scroll');
    if (compareReturn && compareReturn.focus) { try { compareReturn.focus(); } catch (_) {} }
  }

  // ---------------- 140-star Memorial Wall field (Module 2) ----------------
  function buildWall() {
    var field = document.getElementById('wallfield');
    if (!field || field.childElementCount) return;
    var readout = document.getElementById('wallreadout');
    var DEFAULT = readout ? readout.textContent : '';
    var NAMED = 108, SLATE = 32;
    function setRead(msg) { if (readout) readout.innerHTML = msg; }
    function clearRead() { if (readout) readout.textContent = DEFAULT; }
    var officers = FIG.filter(function (f) { return f.memorial; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    var NOTE_NAMED = 'Named on the Memorial Wall; individual dossier not included in this archive.';
    var NOTE_SLATE = 'Unnamed star \u2014 this officer remains secret even in death.';
    var buttons = [];
    var i, b, of;
    for (i = 0; i < NAMED; i++) {
      of = officers[i];
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'wstar gold' + (of ? ' profiled' : '');
      b.textContent = '\u2605';
      if (of) {
        b.setAttribute('data-slug', of.slug);
        b.setAttribute('aria-label', of.name + ', ' + endash(of.years) + (of.region ? ', ' + of.region : '') + '. Open dossier.');
        (function (o) {
          var msg = '<strong>' + esc(o.name) + '</strong> \u00b7 ' + esc(endash(o.years)) + (o.region ? ' \u00b7 ' + esc(o.region) : '') + ' \u2014 open dossier';
          b.addEventListener('mouseenter', function () { setRead(msg); });
          b.addEventListener('focus', function () { setRead(msg); });
        })(of);
      } else {
        b.setAttribute('aria-label', NOTE_NAMED);
        b.addEventListener('mouseenter', function () { setRead(NOTE_NAMED); });
        b.addEventListener('focus', function () { setRead(NOTE_NAMED); });
      }
      b.addEventListener('mouseleave', clearRead);
      b.addEventListener('blur', clearRead);
      buttons.push(b);
    }
    // one shared entry behind all 32 unnamed stars: the honest Cover / Record
    BY['__unnamed__'] = { name: 'An unnamed star', memorial: true, unnamed: true,
      cover: 'Blank marble stars carved into the CIA Memorial Wall with no name, date, or public biography.',
      record: 'Public record ends here. The identities and operations behind these 32 stars remain classified, even in death.' };
    for (i = 0; i < SLATE; i++) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'wstar slate profiled';
      b.textContent = '\u2606';
      b.setAttribute('data-slug', '__unnamed__');
      b.setAttribute('aria-label', 'An unnamed Memorial Wall star \u2014 open its record.');
      b.addEventListener('mouseenter', function () { setRead(NOTE_SLATE); });
      b.addEventListener('focus', function () { setRead(NOTE_SLATE); });
      b.addEventListener('mouseleave', clearRead);
      b.addEventListener('blur', clearRead);
      buttons.push(b);
    }
    // lay the 140 stars out like the real Memorial Wall: a crown of 5 above the
    // engraved inscription, then six rows that each widen as they descend
    var ROWS = [5, 20, 21, 22, 23, 24, 25]; // sums to 140
    var ridx = 0;
    ROWS.forEach(function (n, ri) {
      var row = document.createElement('div');
      row.className = 'wall-row' + (ri === 0 ? ' wall-crown' : '');
      for (var k = 0; k < n && ridx < buttons.length; k++) row.appendChild(buttons[ridx++]);
      field.appendChild(row);
      if (ri === 0) {
        var ins = document.createElement('div');
        ins.className = 'wall-inscription';
        ins.setAttribute('aria-hidden', 'true');
        ins.innerHTML = 'In honor of those members<br>of the Central Intelligence Agency<br>who gave their lives in the service of their country';
        field.appendChild(ins);
      }
    });
    while (ridx < buttons.length) field.lastChild.appendChild(buttons[ridx++]); // safety
    field.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { clearRead(); if (document.activeElement && field.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur(); }
    });
  }

  // widening-pyramid row sizes for an arbitrary count: crown of 1, then each row one wider
  function pyramidRows(total) {
    var rows = [], n = 1, sum = 0;
    while (sum + n <= total) { rows.push(n); sum += n; n++; }
    if (total - sum > 0) rows[rows.length - 1] += (total - sum); // fold remainder into the widest row
    return rows.length ? rows : [total];
  }

  // ---------------- companion Beyond the Wall field (diamonds) ----------------
  function buildBeyond() {
    var field = document.getElementById('beyondfield');
    if (!field || field.childElementCount) return;
    var readout = document.getElementById('beyondreadout');
    var DEFAULT = readout ? readout.textContent : '';
    function setRead(m) { if (readout) readout.innerHTML = m; }
    function clearRead() { if (readout) readout.textContent = DEFAULT; }
    var figs = FIG.filter(function (f) { return !f.memorial; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    var dbtns = [];
    figs.forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'bstar'; b.textContent = '\u25C6';
      b.setAttribute('data-slug', f.slug);
      b.setAttribute('aria-label', f.name + ', ' + endash(f.years) + (f.region ? ', ' + f.region : '') + '. Open dossier.');
      var msg = '<strong>' + esc(f.name) + '</strong> \u00b7 ' + esc(endash(f.years)) + (f.region ? ' \u00b7 ' + esc(f.region) : '') + ' \u2014 open dossier';
      b.addEventListener('mouseenter', function () { setRead(msg); });
      b.addEventListener('focus', function () { setRead(msg); });
      b.addEventListener('mouseleave', clearRead);
      b.addEventListener('blur', clearRead);
      dbtns.push(b);
    });
    // Same layout as the Memorial Wall: a crown of five above the engraved
    // inscription, then rows that widen as they descend. The roster is still
    // being filled out, so the named figures take the top places and the rest
    // are left as blank engraved slots waiting to be filled.
    var BROWS = [5, 6, 7, 8]; // crown of 5 + three widening rows = 26 places
    var bi = 0;
    BROWS.forEach(function (n, ri) {
      var row = document.createElement('div');
      row.className = 'wall-row' + (ri === 0 ? ' wall-crown' : '');
      for (var k = 0; k < n; k++) {
        if (bi < dbtns.length) {
          row.appendChild(dbtns[bi++]);
        } else {
          var slot = document.createElement('span');
          slot.className = 'bslot';
          slot.textContent = '\u25C7'; // hollow diamond: an empty place
          slot.setAttribute('aria-hidden', 'true');
          row.appendChild(slot);
        }
      }
      field.appendChild(row);
      if (ri === 0) {
        var ins = document.createElement('div');
        ins.className = 'wall-inscription';
        ins.setAttribute('aria-hidden', 'true');
        ins.innerHTML = 'Beyond the wall, the wider record<br>of spies, defectors, and double agents<br>whose work shaped the secret life of states';
        field.appendChild(ins);
      }
    });
    // if the roster ever outgrows the layout, fold the overflow into a final row
    if (bi < dbtns.length) {
      var extra = document.createElement('div');
      extra.className = 'wall-row';
      while (bi < dbtns.length) extra.appendChild(dbtns[bi++]);
      field.appendChild(extra);
    }
    field.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { clearRead(); if (document.activeElement && field.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur(); }
    });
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

  // Shared Table: hovering (or focusing) a roster figure lights others who share
  // its theater or an era, and dims the rest — across both ledger columns.
  function wireLedger() {
    var rows = qsa('.fig-index .idx-row');
    if (!rows.length) return;
    var indexes = qsa('.fig-index');
    function eras(el) { return (el.getAttribute('data-eras') || '').split(' ').filter(Boolean); }
    function light(row) {
      var region = row.getAttribute('data-region') || '';
      var ers = eras(row);
      rows.forEach(function (r) {
        var match = r === row ||
          (region && r.getAttribute('data-region') === region) ||
          eras(r).some(function (e) { return ers.indexOf(e) >= 0; });
        r.classList.toggle('lit', match);
        r.classList.toggle('dim', !match);
      });
      indexes.forEach(function (fi) { fi.classList.add('xhl'); });
    }
    function clear() {
      rows.forEach(function (r) { r.classList.remove('lit', 'dim'); });
      indexes.forEach(function (fi) { fi.classList.remove('xhl'); });
    }
    rows.forEach(function (row) {
      row.addEventListener('mouseenter', function () { light(row); });
      row.addEventListener('mouseleave', clear);
      row.addEventListener('focus', function () { light(row); });
      row.addEventListener('blur', clear);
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
    if (e.key === 'Escape') closePicker();
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openSearch(); return; }
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') { e.preventDefault(); openSearch(); }
  });

  // expose for the hero stage
  window.WOS = { openDrawer: openDrawer, setFilter: setFilter };
})();
