
(async function () {
  const root = document.querySelector('.viz-root');
  const $ = s => root.querySelector(s);
  const D = await d3.json('provinces.json?v=' + (root.dataset.v || ''));
  const holder = $('.chart'), tip = $('.tooltip'), slider = $('.month'), seriesSel = $('.series');
  const css = getComputedStyle(root), INK = css.getPropertyValue('--ink').trim(), MUTED = css.getPropertyValue('--muted').trim();
  const BLUE = '#2a78d6', ORANGE = '#eb6834';
  const parse = d3.timeParse('%Y-%m'), fmtM = d3.timeFormat('%B %Y'), fmtS = d3.timeFormat('%b %Y');
  const f1 = d3.format('.1f'), s0 = d3.format('+.0f');
  const pct = v => v == null ? 'no figure' : (v < 0 ? '−' : '') + f1(Math.abs(v)) + '%';
  const sp = v => (v > 0 ? '+' : v < 0 ? '−' : '') + d3.format('.0f')(Math.abs(v)) + '%';
  const M = D.months, nM = M.length, P = D.provinces, disp = n => D.display[n] || n;
  const colour = d3.scaleDiverging([-15, 0, 15], d3.interpolateRgbBasis(['#174f97', '#8fb9e8', '#f3f2ec', '#f2a073', '#b8471a'])).clamp(true);
  let view = 'map', series = 'overall', mi = nM - 1, hover = null;
  $('.source').textContent = D.source;
  slider.min = 0; slider.max = nM - 1; slider.value = mi;
  slider.addEventListener('input', () => { mi = +slider.value; draw(); });
  seriesSel.addEventListener('change', () => { series = seriesSel.value; draw(); });
  root.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    view = b.dataset.v;
    root.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    draw();
  }));
  const stat = (c, k, v, s) => `<div class="stat"><div class="k"><i style="background:${c}"></i>${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const val = (p, i) => D.infl[series][p][i];
  const showTip = (html, px, py) => {
    tip.innerHTML = html; tip.hidden = false;
    const bb = root.getBoundingClientRect();
    let left = px - bb.left + 14, top = py - bb.top + 14;
    if (left + 280 > bb.width) left = px - bb.left - 290;
    tip.style.left = Math.max(0, left) + 'px'; tip.style.top = top + 'px';
  };
  const hideTip = () => { tip.hidden = true; };

  function frame(h, m) {
    const w = holder.clientWidth || 700;
    holder.innerHTML = '';
    const svg = d3.select(holder).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    return {svg, w, h, m, narrow: w < 600, iw: w - m.l - m.r, ih: h - m.t - m.b, g: svg.append('g').attr('transform', `translate(${m.l},${m.t})`)};
  }

  function scaleLegend() {
    const ticks = [-15, -10, -5, 0, 5, 10, 15];
    const stops = d3.range(0, 1.01, 0.1).map(t => `${colour(-15 + 30 * t)} ${t * 100}%`).join(',');
    return `<span style="display:inline-flex;flex-direction:column;gap:2px"><span style="display:block;width:220px;height:10px;border-radius:2px;background:linear-gradient(90deg,${stops})"></span>` +
      `<span style="display:flex;justify-content:space-between;width:220px;font-size:11.5px">${ticks.map(t => `<span>${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(t)}</span>`).join('')}</span></span>` +
      `<span>Annual inflation, per cent (colours stop at \u00b115)</span><span><span class="band hatch"></span>Not surveyed</span>`;
  }

  function placeLabels(g, feats, path) {
    const L = feats.map(f => { const c = path.centroid(f); return {f, cx: c[0], cy: c[1], x: c[0], y: c[1]}; });
    const lead = g.append('g').attr('class', 'pleader');
    const t = g.selectAll('text.plab').data(L).join('text').attr('class', 'plab').attr('text-anchor', 'middle')
      .attr('dy', '.35em').attr('x', d => d.x).attr('y', d => d.y).text(d => d.f.properties.d);
    t.each(function (d) { const b = this.getBBox(); d.w = b.width + 4; d.h = b.height + 1; });
    for (let it = 0; it < 200; it++) {
      let moved = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j];
        const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (oy <= ox) { const s = a.y <= b.y ? 1 : -1; a.y -= s * (oy / 2 + 0.5); b.y += s * (oy / 2 + 0.5); }
        else { const s = a.x <= b.x ? 1 : -1; a.x -= s * (ox / 2 + 0.5); b.x += s * (ox / 2 + 0.5); }
      }
      if (!moved) break;
    }
    t.attr('x', d => d.x).attr('y', d => d.y);
    const far = L.filter(d => Math.hypot(d.x - d.cx, d.y - d.cy) > 5);
    const edge = d => { const dx = d.cx - d.x, dy = d.cy - d.y, k = Math.min(Math.abs((d.w / 2) / (dx || 1e-9)), Math.abs((d.h / 2) / (dy || 1e-9)), 1);
      return [d.x + dx * k, d.y + dy * k]; };
    lead.selectAll('line').data(far).join('line').attr('x1', d => d.cx).attr('y1', d => d.cy)
      .attr('x2', d => edge(d)[0]).attr('y2', d => edge(d)[1]);
    lead.selectAll('circle').data(far).join('circle').attr('cx', d => d.cx).attr('cy', d => d.cy).attr('r', 1.6);
  }
  function drawMap() {
    const m = M[mi], nat = val('National', mi);
    const ranked = P.map(p => ({p, v: val(p, mi)})).filter(r => r.v != null).sort((a, b) => b.v - a.v);
    const hi = ranked[0], lo = ranked[ranked.length - 1];
    const label = {overall: 'all items', food: 'food', nonfood: 'non-food items'}[series];
    $('.subtitle').textContent = `Annual inflation in the prices of ${label} in the 20 provinces NSIA surveys, per cent. Drag the slider to change the month.`;
    $('.mlab').textContent = fmtM(parse(m));
    $('.stats').innerHTML = stat(INK, `National, ${fmtM(parse(m))}`, pct(nat), `${D.nAbove[series][mi]} of ${ranked.length} provinces above it`) +
      stat(colour(hi.v), 'Highest', disp(hi.p), pct(hi.v)) + stat(colour(lo.v), 'Lowest', disp(lo.p), pct(lo.v));
    $('.legend').innerHTML = scaleLegend();
    const w = holder.clientWidth || 700, narrow = w < 600;
    const mapW = narrow ? w : w * 0.6, mapH = mapW * 0.72, listW = narrow ? w : w - mapW - 16, row = 18;
    const listH = P.length * row + 40, h = narrow ? mapH + listH + 10 : Math.max(mapH, listH);
    const F = frame(h, {t: 0, r: 0, b: 0, l: 0});
    const proj = d3.geoMercator().fitSize([mapW - 4, mapH - 4], D.geo), path = d3.geoPath(proj);
    const pat = F.svg.append('defs').append('pattern').attr('id', 'hatch').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 5).attr('height', 5).attr('patternTransform', 'rotate(45)');
    pat.append('rect').attr('width', 5).attr('height', 5).attr('fill', '#f7f6f2');
    pat.append('line').attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 5).attr('stroke', '#d6d5ce').attr('stroke-width', 1.5);
    const gm = F.g.append('g');
    const hl = p => { hover = p; gm.selectAll('path.prov').classed('hi', f => f.properties.n === hover); rank.selectAll('g.r').classed('hi', r => r.p === hover); };
    gm.selectAll('path').data(D.geo.features).join('path')
      .attr('class', f => 'prov' + (f.properties.s && val(f.properties.n, mi) != null ? '' : ' off')).attr('d', path)
      .attr('fill', f => f.properties.s && val(f.properties.n, mi) != null ? colour(val(f.properties.n, mi)) : null)
      .on('mousemove', (ev, f) => {
        hl(f.properties.n);
        if (!f.properties.s) { showTip(`<div class="dt">${f.properties.d}</div><div class="note" style="margin:0">NSIA does not survey prices here.</div>`, ev.clientX, ev.clientY); return; }
        const p = f.properties.n;
        showTip(`<div class="dt">${f.properties.d}, ${fmtM(parse(m))}</div>` +
          ['overall', 'food', 'nonfood'].map(s => `<div class="row"><span class="nm">${{overall: 'All items', food: 'Food', nonfood: 'Non-food'}[s]}</span><span class="v">${pct(D.infl[s][p][mi])}</span></div>`).join('') +
          `<div class="note">National, ${label}: ${pct(nat)}</div>`, ev.clientX, ev.clientY);
      })
      .on('mouseleave', () => { hl(null); hideTip(); });
    if (mapW > 480) placeLabels(gm, D.geo.features.filter(f => f.properties.s), path);
    const rank = F.g.append('g').attr('class', 'rank').attr('transform', narrow ? `translate(0,${mapH + 10})` : `translate(${mapW + 16},0)`);
    const lw = 92, vmax = Math.max(20, d3.max(ranked, r => Math.abs(r.v)));
    const x = d3.scaleLinear().domain([-vmax, vmax]).range([lw, listW - 44]);
    rank.append('text').attr('class', 'axt').attr('x', lw).attr('y', 11).text('Ranked, per cent');
    rank.append('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 20).attr('y2', 22 + P.length * row);
    rank.append('line').attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('x1', x(nat)).attr('x2', x(nat)).attr('y1', 20).attr('y2', 22 + P.length * row);
    const rows = rank.selectAll('g.r').data(ranked).join('g').attr('class', 'r').attr('transform', (r, i) => `translate(0,${22 + i * row})`)
      .on('mousemove', (ev, r) => { hl(r.p); showTip(`<div class="dt">${disp(r.p)}</div><div class="row"><span class="nm">${fmtM(parse(m))}</span><span class="v">${pct(r.v)}</span></div>`, ev.clientX, ev.clientY); })
      .on('mouseleave', () => { hl(null); hideTip(); });
    rows.append('rect').attr('x', 0).attr('y', 0).attr('width', listW).attr('height', row).attr('fill', 'transparent');
    rows.append('text').attr('class', 'lbl').attr('x', lw - 8).attr('y', 13).attr('text-anchor', 'end').text(r => disp(r.p));
    rows.append('rect').attr('x', r => Math.min(x(0), x(r.v))).attr('y', 4).attr('height', 11).attr('rx', 2)
      .attr('width', r => Math.abs(x(r.v) - x(0))).attr('fill', r => colour(r.v));
    rows.append('text').attr('class', 'val').attr('y', 13).attr('x', r => r.v >= 0 ? x(r.v) + 5 : x(0) + 5).text(r => pct(r.v));
    rank.append('text').attr('class', 'axt').attr('x', x(nat) + 4).attr('y', 22 + P.length * row + 2).attr('dy', '.8em').text('National ' + pct(nat));
    if (hover) hl(hover);
  }

  function drawSpread() {
    const B = D.band[series], last = B[nM - 1];
    const label = {overall: 'all items', food: 'food', nonfood: 'non-food items'}[series];
    $('.subtitle').textContent = `Annual inflation in the prices of ${label}: the national rate and its spread across the 20 provinces NSIA surveys, per cent.`;
    const lastM = fmtM(parse(M[nM - 1]));
    const iqr0 = d3.mean(B, b => b.q3 - b.q1);
    $('.stats').innerHTML = stat(INK, `National, ${lastM}`, pct(last.nat), `median province ${pct(last.med)}`) +
      stat(ORANGE, `Middle half of provinces, ${lastM}`, `${pct(last.q1)} to ${pct(last.q3)}`, `a ${f1(last.q3 - last.q1)} point gap; ${f1(iqr0)} on average since ${fmtS(parse(M[0]))}`) +
      stat(MUTED, `Full range, ${lastM}`, `${f1(last.max - last.min)} points`, `${disp(last.minP)} ${pct(last.min)} to ${disp(last.maxP)} ${pct(last.max)}`);
    $('.legend').innerHTML = `<span><span class="sw" style="background:${INK}"></span>National</span>` +
      `<span><span class="sw" style="background:${ORANGE}"></span>Median province</span>` +
      `<span><span class="band" style="background:${ORANGE};opacity:.35"></span>Middle half of provinces</span>` +
      `<span><span class="band" style="background:${ORANGE};opacity:.13"></span>Lowest to highest province</span>`;
    const F = frame(Math.max(300, Math.min(420, (holder.clientWidth || 700) * 0.5)), {t: 12, r: 110, b: 30, l: 40});
    if (F.narrow) { F.m.r = 12; F.iw = F.w - F.m.l - F.m.r; }
    const rows = B.map((b, i) => ({...b, d: parse(M[i])}));
    const x = d3.scaleTime().domain(d3.extent(rows, r => r.d)).range([0, F.iw]);
    const y = d3.scaleLinear().domain([d3.min(rows, r => r.min) - 1, d3.max(rows, r => r.max) + 1]).nice().range([F.ih, 0]);
    F.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(7).tickSize(-F.iw).tickFormat(''));
    F.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(7).tickFormat(v => (v < 0 ? '−' : '') + Math.abs(v) + '%'));
    F.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${F.ih})`)
      .call(d3.axisBottom(x).ticks(F.narrow ? 4 : 8).tickFormat(fmtS).tickSizeOuter(0));
    F.g.append('path').datum(rows).attr('fill', ORANGE).attr('opacity', 0.13).attr('d', d3.area().x(r => x(r.d)).y0(r => y(r.min)).y1(r => y(r.max)));
    F.g.append('path').datum(rows).attr('fill', ORANGE).attr('opacity', 0.35).attr('d', d3.area().x(r => x(r.d)).y0(r => y(r.q1)).y1(r => y(r.q3)));
    F.g.append('line').attr('class', 'zero').attr('x1', 0).attr('x2', F.iw).attr('y1', y(0)).attr('y2', y(0));
    const brk = parse('2021-08');
    if (brk > rows[0].d) {
      const an = F.g.append('g').attr('class', 'ann');
      an.append('line').attr('x1', x(brk)).attr('x2', x(brk)).attr('y1', 0).attr('y2', F.ih);
      an.append('text').attr('x', x(brk) - 5).attr('y', 10).attr('text-anchor', 'end').text('August 2021');
    }
    F.g.append('path').datum(rows).attr('class', 'line').attr('stroke', ORANGE).attr('d', d3.line().x(r => x(r.d)).y(r => y(r.med)));
    F.g.append('path').datum(rows).attr('class', 'line').attr('stroke', INK).attr('stroke-width', 2.4).attr('d', d3.line().x(r => x(r.d)).y(r => y(r.nat)));
    const lr = rows[rows.length - 1];
    [[lr.max, lr.maxP], [lr.min, lr.minP]].forEach(([v, p]) => {
      F.g.append('circle').attr('class', 'mk').attr('r', 4).attr('fill', ORANGE).attr('cx', x(lr.d)).attr('cy', y(v));
      if (!F.narrow) F.g.append('text').attr('class', 'axt').attr('x', F.iw + 8).attr('y', y(v)).attr('dy', '.35em').text(`${disp(p)} ${pct(v)}`);
    });
    if (!F.narrow) {
      const a = y(lr.nat), b = y(lr.med), apart = Math.abs(a - b) > 14;
      F.g.append('text').attr('class', 'lab').attr('x', F.iw + 8).attr('y', apart ? a : Math.min(a, b) - 4).attr('dy', '.35em').attr('fill', INK).text('National');
      F.g.append('text').attr('class', 'lab').attr('x', F.iw + 8).attr('y', apart ? b : Math.max(a, b) + 10).attr('dy', '.35em').attr('fill', ORANGE).text('Median');
    }
    const cross = F.g.append('line').attr('class', 'cross').attr('y1', 0).attr('y2', F.ih).style('display', 'none');
    F.svg.append('rect').attr('x', F.m.l).attr('y', F.m.t).attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('mousemove touchmove', ev => {
        const [px] = d3.pointer(ev, F.g.node());
        const i = d3.bisectCenter(rows.map(r => +r.d), +x.invert(px)), r = rows[i];
        cross.attr('x1', x(r.d)).attr('x2', x(r.d)).style('display', null);
        showTip(`<div class="dt">${fmtM(r.d)}</div>` +
          `<div class="row"><span class="k" style="background:${INK}"></span><span class="nm">National</span><span class="v">${pct(r.nat)}</span></div>` +
          `<div class="row"><span class="k" style="background:${ORANGE}"></span><span class="nm">Median province</span><span class="v">${pct(r.med)}</span></div>` +
          `<div class="row"><span class="k"></span><span class="nm">Middle half</span><span class="v">${pct(r.q1)} to ${pct(r.q3)}</span></div>` +
          `<div class="row"><span class="k"></span><span class="nm">Highest, ${disp(r.maxP)}</span><span class="v">${pct(r.max)}</span></div>` +
          `<div class="row"><span class="k"></span><span class="nm">Lowest, ${disp(r.minP)}</span><span class="v">${pct(r.min)}</span></div>`, ev.clientX, ev.clientY);
      })
      .on('mouseleave touchend', () => { cross.style('display', 'none'); hideTip(); });
  }

  function drawPrices() {
    const R = D.prices, pm = fmtM(parse(D.priceMonth));
    $('.subtitle').textContent = `Price of each item in each of the 20 provinces, per cent above or below the average of the 20, ${pm}. Sorted from the smallest spread to the largest.`;
    const first = R[0], lastR = R[R.length - 1];
    $('.stats').innerHTML = stat(BLUE, 'Smallest spread', first.label, `typical gap ${f1(first.cv)}% from the average`) +
      stat(ORANGE, 'Largest spread', lastR.label, `typical gap ${f1(lastR.cv)}% from the average`) +
      stat(MUTED, 'Wheat flour', `${D.flour.lo} to ${D.flour.hi} afghanis`, `a kilo, cheapest to dearest province`);
    $('.legend').innerHTML = `<span><span class="dot" style="background:${BLUE}"></span>Mostly imported</span>` +
      `<span><span class="dot" style="background:${ORANGE}"></span>Mostly produced or supplied locally</span><span>Hover a dot to follow one province across items</span>`;
    const w = holder.clientWidth || 700, narrow = w < 600, row = 30;
    const F = frame(R.length * row + 34, {t: 22, r: narrow ? 46 : 70, b: 12, l: narrow ? 104 : 150});
    const lim = Math.min(80, Math.ceil(d3.max(R, r => d3.max(r.v, v => Math.abs(v.d))) / 10) * 10);
    const x = d3.scaleLinear().domain([-lim, lim]).range([0, F.iw]).clamp(true);
    const g = F.g.attr('class', 'strip');
    g.append('g').attr('class', 'grid').attr('transform', `translate(0,${R.length * row})`)
      .call(d3.axisBottom(x).ticks(narrow ? 4 : 8).tickSize(-R.length * row - 6).tickFormat(''));
    g.append('g').attr('class', 'axis').attr('transform', 'translate(0,-8)')
      .call(d3.axisTop(x).ticks(narrow ? 4 : 8).tickFormat(v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%').tickSize(0)).select('.domain').remove();
    g.append('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', -4).attr('y2', R.length * row);
    if (!narrow) g.append('text').attr('class', 'axt').attr('x', F.iw + 8).attr('y', -12).text('Spread');
    const rows = g.selectAll('g.it').data(R).join('g').attr('class', 'it').attr('transform', (r, i) => `translate(0,${i * row + row / 2})`);
    rows.append('text').attr('class', 'lbl').attr('x', -10).attr('y', -1).attr('text-anchor', 'end').text(r => r.label);
    rows.append('text').attr('class', 'unit').attr('x', -10).attr('y', 11).attr('text-anchor', 'end').text(r => `avg ${d3.format(',.0f')(r.avg)} Afs a ${r.unit}`);
    rows.append('text').attr('class', 'cv').attr('x', F.iw + 8).attr('dy', '.35em').text(r => f1(r.cv) + '%');
    const hl = p => { hover = p; g.selectAll('circle').classed('hi', d => d.p === hover).attr('r', d => d.p === hover ? 6 : 4.5).filter(d => d.p === hover).raise(); };
    rows.selectAll('circle').data(r => r.v.map(v => ({...v, r}))).join('circle').attr('r', 4.5)
      .attr('cx', d => x(d.d)).attr('cy', 0).attr('fill', d => d.r.traded ? BLUE : ORANGE).attr('fill-opacity', 0.7)
      .on('mousemove', (ev, d) => {
        hl(d.p);
        showTip(`<div class="dt">${disp(d.p)}, ${d.r.label.toLowerCase()}</div>` +
          `<div class="row"><span class="nm">Price, ${pm}</span><span class="v">${d3.format(',.0f')(d.price)} Afs</span></div>` +
          `<div class="row"><span class="nm">Against the average</span><span class="v">${sp(d.d)}</span></div>`, ev.clientX, ev.clientY);
      })
      .on('mouseleave', () => { hl(null); hideTip(); });
    if (hover) hl(hover);
  }

  function drawGaps() {
    const Gp = D.gaps, ms = Gp.months.map(parse), n = ms.length, I = Gp.items;
    const avg = (tr, i) => d3.mean(I.filter(d => d.traded === tr), d => d.cv[i]);
    $('.subtitle').textContent = `How far the price of each item differs between provinces, month by month: the standard deviation across provinces as a percentage of the average price. ${fmtM(ms[0])} to ${fmtM(ms[n - 1])}.`;
    $('.stats').innerHTML =
      stat(BLUE, `Mostly imported goods, ${fmtM(ms[n - 1])}`, f1(avg(true, n - 1)) + '%', `average spread of ${I.filter(d => d.traded).length} goods; ${f1(avg(true, 0))}% in ${fmtM(ms[0])}`) +
      stat(ORANGE, `Local goods and services, ${fmtM(ms[n - 1])}`, f1(avg(false, n - 1)) + '%', `average spread of ${I.filter(d => !d.traded).length} items; ${f1(avg(false, 0))}% in ${fmtM(ms[0])}`);
    $('.legend').innerHTML = `<span><span class="dot" style="background:${BLUE}"></span>Mostly imported</span>` +
      `<span><span class="dot" style="background:${ORANGE}"></span>Mostly produced or supplied locally</span><span>${Gp.note}</span>`;
    const F = frame(Math.max(320, Math.min(440, (holder.clientWidth || 700) * 0.55)), {t: 12, r: 120, b: 30, l: 40});
    if (F.narrow) { F.m.r = 12; F.iw = F.w - F.m.l - F.m.r; }
    const x = d3.scaleTime().domain([ms[0], ms[n - 1]]).range([0, F.iw]);
    const y = d3.scaleLinear().domain([0, d3.max(I, d => d3.max(d.cv)) + 2]).nice().range([F.ih, 0]);
    F.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(6).tickSize(-F.iw).tickFormat(''));
    F.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(6).tickFormat(v => v + '%'));
    F.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${F.ih})`).call(d3.axisBottom(x).ticks(F.narrow ? 4 : 8).tickFormat(fmtS).tickSizeOuter(0));
    const col = d => d.traded ? BLUE : ORANGE;
    const lines = F.g.selectAll('path.gl').data(I).join('path').attr('class', 'gl').attr('stroke', col)
      .attr('d', d => d3.line().x((v, i) => x(ms[i])).y(v => y(v))(d.cv));
    const hl = k => { lines.classed('hi', d => d.label === k).classed('lo', d => k && d.label !== k); labs.classed('lo', d => k && d.label !== k); };
    const L = I.map(d => ({label: d.label, traded: d.traded, y: y(d.cv[n - 1])})).sort((a, b) => a.y - b.y);
    for (let i = 1; i < L.length; i++) if (L[i].y - L[i - 1].y < 12.5) L[i].y = L[i - 1].y + 12.5;
    const over = L[L.length - 1].y - F.ih;
    if (over > 0) L.forEach(d => { d.y -= over; });
    const labs = F.g.selectAll('text.glab').data(F.narrow ? [] : L).join('text').attr('class', 'glab').attr('x', F.iw + 8).attr('y', d => d.y).attr('dy', '.35em')
      .attr('fill', col).text(d => d.label).style('cursor', 'default')
      .on('mousemove', (ev, d) => hl(d.label)).on('mouseleave', () => hl(null));
    const cross = F.g.append('line').attr('class', 'cross').attr('y1', 0).attr('y2', F.ih).style('display', 'none');
    F.svg.append('rect').attr('x', F.m.l).attr('y', F.m.t).attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('mousemove touchmove', ev => {
        const [px, py] = d3.pointer(ev, F.g.node());
        const i = d3.bisectCenter(ms.map(d => +d), +x.invert(px));
        const near = d3.least(I, d => Math.abs(y(d.cv[i]) - py));
        hl(near.label);
        cross.attr('x1', x(ms[i])).attr('x2', x(ms[i])).style('display', null);
        showTip(`<div class="dt">${fmtM(ms[i])}</div>` + I.slice().sort((a, b) => a.cv[i] - b.cv[i]).map(d =>
          `<div class="row"><span class="k" style="background:${col(d)}"></span><span class="nm"${d === near ? ' style="font-weight:650;color:inherit"' : ''}>${d.label}</span><span class="v">${f1(d.cv[i])}%</span></div>`).join(''), ev.clientX, ev.clientY);
      })
      .on('mouseleave touchend', () => { cross.style('display', 'none'); hl(null); hideTip(); });
  }

  function draw() {
    hideTip();
    $('.slider').style.display = view === 'map' ? null : 'none';
    $('.controls').style.visibility = view === 'prices' || view === 'gaps' ? 'hidden' : 'visible';
    ({map: drawMap, spread: drawSpread, prices: drawPrices, gaps: drawGaps})[view]();
  }
  draw();
  let lastW = holder.clientWidth;
  new ResizeObserver(() => { if (holder.clientWidth !== lastW) { lastW = holder.clientWidth; draw(); } }).observe(holder);
  if (new URLSearchParams(location.search).has('embed')) {
    document.body.classList.add('embed');
    const send = () => parent.postMessage({type: 'viz-height', page: 'provinces.html',
      h: Math.ceil(document.documentElement.getBoundingClientRect().height)}, '*');
    new ResizeObserver(send).observe(document.documentElement);
    send();
  }
})();
