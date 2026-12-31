(function () {
  var host = document.getElementById('timeline-graph');
  if (!host) return;
  var SVGNS = 'http://www.w3.org/2000/svg', XLINK = 'http://www.w3.org/1999/xlink';

  function el(name, attrs) {
    var e = document.createElementNS(SVGNS, name);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function link(href) {
    var a = el('a');
    a.setAttribute('href', href);
    a.setAttributeNS(XLINK, 'href', href);
    return a;
  }
  function trunc(s, max) { return s.length > max ? s.slice(0, max - 1) + '\u2026' : s; }

  var data = null;

  function render() {
    if (!data) return;
    host.innerHTML = '';

    var cw = host.clientWidth || 800;
    var width = Math.max(cw, 680);
    var leftW = Math.max(120, Math.min(210, Math.round(width * 0.30)));
    var rightPad = 16, headerH = 30, rowH = 32;

    var years = [];
    data.forEach(function (e) { years.push(e.year); years.push(e.end || e.year); });
    var minY = Math.min.apply(null, years), maxY = Math.max.apply(null, years);
    var axisMin = Math.floor(minY / 5) * 5, axisMax = Math.ceil(maxY / 5) * 5;
    var plotL = leftW, plotR = width - rightPad;
    function X(y) { return plotL + (y - axisMin) / (axisMax - axisMin) * (plotR - plotL); }

    var height = headerH + data.length * rowH + 12;
    var svg = el('svg', { width: width, height: height, viewBox: '0 0 ' + width + ' ' + height, 'class': 'tlsvg' });

    // decade gridlines + labels
    for (var yr = Math.ceil(axisMin / 10) * 10; yr <= axisMax; yr += 10) {
      var gx = X(yr);
      svg.appendChild(el('line', { x1: gx, y1: headerH - 6, x2: gx, y2: height - 6, 'class': 'tl-grid' }));
      var t = el('text', { x: gx, y: 16, 'text-anchor': 'middle', 'class': 'tl-axis' });
      t.textContent = yr; svg.appendChild(t);
    }
    svg.appendChild(el('line', { x1: 0, y1: headerH, x2: width, y2: headerH, 'class': 'tl-grid' }));

    data.forEach(function (e, i) {
      var rowY = headerH + i * rowH, cy = rowY + rowH / 2;

      // event glyph: era = band, point event = diamond
      if (e.end) {
        var x1 = X(e.year), x2 = X(e.end);
        svg.appendChild(el('rect', { x: x1, y: cy - 8, width: Math.max(3, x2 - x1), height: 16, rx: 3, 'class': 'tl-era' }));
      } else {
        var ex = X(e.year);
        var d = el('polygon', { points: [ex, cy - 6, ex + 6, cy, ex, cy + 6, ex - 6, cy].join(' '), 'class': 'tl-pt' });
        svg.appendChild(d);
      }

      // linked spies, placed at their own year; spread when they share a year
      var sps = e.spies || [], groups = {};
      sps.forEach(function (s) { var k = Math.round(X(s.date || e.year)); (groups[k] = groups[k] || []).push(s); });
      Object.keys(groups).forEach(function (k) {
        var arr = groups[k], n = arr.length;
        arr.forEach(function (s, j) {
          var cx = parseFloat(k) + (j - (n - 1) / 2) * 9;
          var sa = link(s.url);
          var ti = el('title'); ti.textContent = s.name + ' \u00b7 ' + (s.date || e.year); sa.appendChild(ti);
          sa.appendChild(el('circle', { cx: cx, cy: cy, r: 4, 'class': 'tl-dot ' + (s.memorial ? 'gold' : 'muted') }));
          svg.appendChild(sa);
        });
      });

      // event label (last, so it sits above the band) linking to the event page
      var la = link('/events/' + e.slug + '/');
      var lt = el('title'); lt.textContent = e.name + ' (' + e.when + ')'; la.appendChild(lt);
      var maxChars = Math.max(6, Math.floor((leftW - 12) / 7));
      var nm = el('text', { x: 6, y: cy - 2, 'class': 'tl-name' }); nm.textContent = trunc(e.name, maxChars);
      var wn = el('text', { x: 6, y: cy + 11, 'class': 'tl-when' }); wn.textContent = e.when;
      la.appendChild(nm); la.appendChild(wn); svg.appendChild(la);
    });

    host.appendChild(svg);
  }

  fetch(host.getAttribute('data-src') || '/assets/events.json')
    .then(function (r) { return r.json(); })
    .then(function (d) { data = d; render(); })
    .catch(function () { host.innerHTML = '<p class="section-note">Timeline data could not be loaded.</p>'; });

  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(render, 150); });
})();
