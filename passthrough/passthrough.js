
(async function () {
  const root = document.querySelector('.viz-root');
  const $ = s => root.querySelector(s);
  const D = await d3.json('passthrough.json?v=' + (root.dataset.v || ''));
  const holder = $('.chart'), tip = $('.tooltip'), sel = $('.series'), note = $('.note');
  const css = getComputedStyle(root), col = v => css.getPropertyValue(v).trim();
  const C = {cpi: col('--a'), fx: col('--b'), before: col('--c'), after: col('--a')};
  const parse = d3.timeParse('%Y-%m'), fmtM = d3.timeFormat('%B %Y');
  const rows = D.monthly.map(r => ({d: parse(r[0]), m: r[0], cpi: r[1], fx: r[2], afn: r[3]}));
  let view = 'levels', series = 'cpi', item = D.cost.order[0], cur = 'afn';
  const itemSel = $('.item');
  itemSel.innerHTML = D.cost.order.map(k => `<option value="${k}">${D.cost.series[k].label}</option>`).join('');
  itemSel.addEventListener('change', () => { item = itemSel.value; draw(); });
  root.querySelectorAll('.cur button').forEach(b => b.addEventListener('click', () => {
    cur = b.dataset.c; root.querySelectorAll('.cur button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); }));
  function placeTip(px) {
    tip.hidden = false;
    const bb = root.getBoundingClientRect(), hb = holder.getBoundingClientRect();
    let left = hb.left - bb.left + px + 14;
    if (left + 270 > bb.width) left = Math.max(0, left - 300);
    tip.style.left = left + 'px'; tip.style.top = (hb.top - bb.top + 20) + 'px';
  }
  const f1 = d3.format('.1f');
  $('.source').textContent = D.source;
  sel.addEventListener('change', () => { series = sel.value; draw(); });

  root.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    view = b.dataset.v;
    root.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    draw();
  }));

  function stat(colour, k, v, s) {
    return `<div class="stat"><div class="k"><i style="background:${colour}"></i>${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  }

  function frame(h, r) {
    const w = holder.clientWidth || 700, narrow = w < 560;
    const m = {t: 14, r: narrow ? 18 : r, b: 34, l: 44};
    holder.innerHTML = '';
    const svg = d3.select(holder).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    return {svg, w, h, m, narrow, iw: w - m.l - m.r, ih: h - m.t - m.b,
            g: svg.append('g').attr('transform', `translate(${m.l},${m.t})`)};
  }

  function drawLevels() {
    const last = rows[rows.length - 1], ya = rows.find(r => r.m === D.yearAgo);
    $('.subtitle').textContent = 'Index, April 2015 = 100. A higher afghani line means a weaker afghani (more afghanis per US dollar).';
    $('.stats').innerHTML =
      stat(C.cpi, `Kabul prices, ${fmtM(last.d)}`, f1(last.cpi), `${d3.format('+.1f')((last.cpi / ya.cpi - 1) * 100)}% on a year earlier`) +
      stat(C.fx, `Afghanis per US dollar, ${fmtM(last.d)}`, f1(last.afn), `index ${f1(last.fx)}; weakest ${f1(D.fxPeak[1])}, ${fmtM(parse(D.fxPeak[0]))}`);
    $('.legend').innerHTML = `<span><span class="sw" style="background:${C.cpi}"></span>Kabul consumer prices</span>` +
      `<span><span class="sw" style="background:${C.fx}"></span>Afghanis per US dollar</span>`;
    note.hidden = true;
    const F = frame(Math.max(300, Math.min(420, (holder.clientWidth || 700) * 0.5)), 120);
    const data = rows;
    const x = d3.scaleTime().domain(d3.extent(data, r => r.d)).range([0, F.iw]);
    const y = d3.scaleLinear().domain([d3.min(data, r => Math.min(r.cpi, r.fx)) - 4, d3.max(data, r => Math.max(r.cpi, r.fx)) + 4]).nice().range([F.ih, 0]);
    F.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(6).tickSize(-F.iw).tickFormat(''));
    F.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(6));
    F.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${F.ih})`).call(d3.axisBottom(x).ticks(F.narrow ? 5 : 10).tickSizeOuter(0));
    F.g.append('line').attr('class', 'zero').attr('x1', 0).attr('x2', F.iw).attr('y1', y(100)).attr('y2', y(100)).attr('stroke-dasharray', '2 3');
    const brk = parse(D.breakMonth), a = F.g.append('g').attr('class', 'ann');
    a.append('line').attr('x1', x(brk)).attr('x2', x(brk)).attr('y1', 0).attr('y2', F.ih);
    a.append('text').attr('x', x(brk) - 5).attr('y', 12).attr('text-anchor', 'end').text('August 2021');
    const ln = k => d3.line().defined(r => r[k] != null).x(r => x(r.d)).y(r => y(r[k]));
    F.g.append('path').datum(data).attr('class', 'line').attr('stroke', C.cpi).attr('d', ln('cpi'));
    F.g.append('path').datum(data).attr('class', 'line').attr('stroke', C.fx).attr('d', ln('fx'));
    if (!F.narrow) {
      F.g.append('text').attr('class', 'lab').attr('x', F.iw + 6).attr('y', y(last.cpi) + 4).attr('fill', C.cpi).text('Kabul prices');
      F.g.append('text').attr('class', 'lab').attr('x', F.iw + 6).attr('y', y(last.fx) + 4).attr('fill', C.fx).text('Afghanis per $');
    }
    const cross = F.g.append('line').attr('class', 'cross').attr('y1', 0).attr('y2', F.ih).style('display', 'none');
    const dots = ['cpi', 'fx'].map(k => F.g.append('circle').attr('class', 'dot').attr('r', 4).attr('fill', C[k]).style('display', 'none'));
    F.svg.append('rect').attr('x', F.m.l).attr('y', F.m.t).attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('mousemove touchmove', ev => {
        const [px] = d3.pointer(ev, F.g.node()), t = x.invert(px);
        const i = d3.bisector(r => r.d).center(data, t), r = data[i];
        cross.attr('x1', x(r.d)).attr('x2', x(r.d)).style('display', null);
        ['cpi', 'fx'].forEach((k, j) => dots[j].attr('cx', x(r.d)).attr('cy', y(r[k])).style('display', null));
        const yb = data.find(q => q.d.getTime() === d3.timeMonth.offset(r.d, -12).getTime());
        const ch = k => yb ? `${d3.format('+.1f')((r[k] / yb[k] - 1) * 100)}% on a year earlier` : '';
        tip.innerHTML = `<div class="dt">${fmtM(r.d)}</div>` +
          `<div class="row"><span class="k" style="background:${C.cpi}"></span><span class="nm">Kabul prices</span><span class="v">${f1(r.cpi)}</span></div>` +
          `<div class="note">${ch('cpi')}</div>` +
          `<div class="row"><span class="k" style="background:${C.fx}"></span><span class="nm">Afghanis per $</span><span class="v">${f1(r.afn)}</span></div>` +
          `<div class="note">index ${f1(r.fx)}${yb ? '; ' + ch('afn') : ''}</div>`;
        tip.hidden = false;
        const bb = root.getBoundingClientRect(), hb = holder.getBoundingClientRect();
        let left = hb.left - bb.left + (x(r.d) + F.m.l) * hb.width / F.w + 14;
        if (left + 270 > bb.width) left -= 300;
        tip.style.left = left + 'px'; tip.style.top = (hb.top - bb.top + 20) + 'px';
      })
      .on('mouseleave touchend', () => { tip.hidden = true; cross.style('display', 'none'); dots.forEach(d => d.style('display', 'none')); });
  }

  function drawPT() {
    const P = D.pt[series], B = P.before, A = P.after, at = (p, k) => p.path[k];
    const pct = v => d3.format('.1f')(v * 10) + '%', clear = q => q[2] > 0 || q[3] < 0;
    $('.subtitle').textContent = `Rise in Kabul prices of ${D.labels[series]}, by months after a 10 per cent fall in the afghani against the US dollar. Shaded: 90 per cent confidence band.`;
    const st = (k, p, name) => {
      const y1 = at(p, 12), m6 = at(p, 6);
      return stat(C[k], `${name} (${p.label})`, clear(y1) ? pct(y1[1]) : 'No clear effect',
        `within a year: ${pct(y1[1])} (band ${pct(y1[2])} to ${pct(y1[3])}); after six months: ${pct(m6[1])}`);
    };
    $('.stats').innerHTML = st('before', B, 'Before August 2021') + st('after', A, 'Since September 2021');
    $('.legend').innerHTML = `<span><span class="sw" style="background:${C.before}"></span>Before August 2021</span>` +
      `<span><span class="sw" style="background:${C.after}"></span>Since September 2021</span>`;
    note.hidden = series === 'cpi';
    note.textContent = series === 'cpi' ? '' : D.notes[series];
    const F = frame(Math.max(280, Math.min(380, (holder.clientWidth || 700) * 0.45)), 120);
    const all = [...B.path, ...A.path];
    const x = d3.scaleLinear().domain([0, 12]).range([0, F.iw]);
    const y = d3.scaleLinear().domain([Math.min(-0.1, d3.min(all, p => p[2])), Math.max(0.6, d3.max(all, p => p[3]))]).nice().range([F.ih, 0]);
    F.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(6).tickSize(-F.iw).tickFormat(''));
    F.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(6).tickFormat(v => d3.format('.0f')(v * 10) + '%'));
    F.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${F.ih})`)
      .call(d3.axisBottom(x).tickValues([0, 3, 6, 9, 12]).tickFormat(d => d === 0 ? 'Same month' : d).tickSizeOuter(0))
      .call(a => a.selectAll('.tick text').filter(d => d === 0).attr('text-anchor', 'start'));
    F.g.append('text').attr('class', 'axt').attr('x', F.iw).attr('y', F.ih + 30).attr('text-anchor', 'end').text('Months after the fall');
    F.g.append('line').attr('class', 'zero').attr('x1', 0).attr('x2', F.iw).attr('y1', y(0)).attr('y2', y(0));
    const ends = [];
    [['before', B], ['after', A]].forEach(([k, p]) => {
      F.g.append('path').datum(p.path).attr('fill', C[k]).attr('opacity', k === 'before' ? 0.12 : 0.18)
        .attr('d', d3.area().x(q => x(q[0])).y0(q => y(q[2])).y1(q => y(q[3])));
      F.g.append('path').datum(p.path).attr('class', 'line').attr('stroke', C[k]).attr('d', d3.line().x(q => x(q[0])).y(q => y(q[1])));
      F.g.selectAll(null).data(p.path).join('circle').attr('class', 'dot').attr('r', 3.2).attr('fill', C[k]).attr('cx', q => x(q[0])).attr('cy', q => y(q[1]));
      ends.push({k, y: y(at(p, 12)[1])});
    });
    if (!F.narrow) {
      ends.sort((a, b) => a.y - b.y);
      if (ends[1].y - ends[0].y < 16) { const mid = (ends[0].y + ends[1].y) / 2; ends[0].y = mid - 8; ends[1].y = mid + 8; }
      ends.forEach(e => F.g.append('text').attr('class', 'lab').attr('fill', C[e.k]).attr('x', F.iw + 8).attr('y', e.y + 4)
        .text(e.k === 'before' ? 'Before Aug 2021' : 'Since Sep 2021'));
    }
  }

  function drawItems() {
    const I = D.items, pct = v => d3.format('.1f')(v * 10) + '%', band = q => `${pct(q[1])} to ${pct(q[2])}`;
    const CG = {imported: C.cpi, local: C.fx};
    $('.subtitle').textContent = 'Rise in the Kabul price of each item within a year of a 10 per cent fall in the afghani against the US dollar, with 90 per cent bands. Coloured: since September 2021. Grey: before August 2021 (bands are cut off at the edges of the chart).';
    const up = g => I.filter(d => d.group === g && d.a[1] > 0).length, n = g => I.filter(d => d.group === g).length;
    $('.stats').innerHTML =
      stat(CG.imported, 'Imported goods, since September 2021', `${up('imported')} of ${n('imported')} rise`, 'items whose whole band is above zero') +
      stat(CG.local, 'Local goods and services, since September 2021', `${up('local')} of ${n('local')} rise`, 'items whose whole band is above zero');
    $('.legend').innerHTML = `<span><span class="dotk" style="background:${CG.imported}"></span>Imported, since September 2021</span>` +
      `<span><span class="dotk" style="background:${CG.local}"></span>Local, since September 2021</span>` +
      `<span><span class="ring"></span>Before August 2021</span>`;
    note.hidden = false; note.textContent = D.notes.items;
    const w = holder.clientWidth || 700, narrow = w < 560, row = 28;
    const m = {t: 24, r: narrow ? 44 : 60, b: 8, l: narrow ? 154 : 170}, h = m.t + I.length * row + m.b, iw = w - m.l - m.r;
    holder.innerHTML = '';
    const svg = d3.select(holder).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    const g = svg.append('g').attr('class', 'items').attr('transform', `translate(${m.l},${m.t})`);
    const x = d3.scaleLinear().domain(D.itemDomain).range([0, iw]).clamp(true);
    g.append('g').attr('class', 'grid').call(d3.axisTop(x).ticks(narrow ? 4 : 7).tickSize(-I.length * row).tickFormat(''));
    g.append('g').attr('class', 'axis').call(d3.axisTop(x).ticks(narrow ? 4 : 7).tickFormat(v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 10) + '%').tickSize(0)).select('.domain').remove();
    g.append('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', I.length * row);
    const rows = g.selectAll('g.r').data(I).join('g').attr('class', 'r').attr('transform', (d, i) => `translate(0,${i * row + row / 2})`);
    rows.append('text').attr('class', 'lbl').attr('x', -10).attr('dy', '.35em').attr('text-anchor', 'end').text(d => d.label);
    rows.append('line').attr('x1', d => x(d.b[1])).attr('x2', d => x(d.b[2])).attr('y1', -5).attr('y2', -5).attr('stroke', C.before).attr('stroke-width', 1.5).attr('opacity', 0.6);
    rows.append('circle').attr('cx', d => x(d.b[0])).attr('cy', -5).attr('r', 3).attr('fill', '#fff').attr('stroke', C.before).attr('stroke-width', 1.5);
    rows.append('line').attr('x1', d => x(d.a[1])).attr('x2', d => x(d.a[2])).attr('y1', 4).attr('y2', 4).attr('stroke', d => CG[d.group]).attr('stroke-width', 3).attr('opacity', 0.35).attr('stroke-linecap', 'round');
    rows.append('circle').attr('cx', d => x(d.a[0])).attr('cy', 4).attr('r', 4.5).attr('fill', d => CG[d.group]);
    rows.append('text').attr('class', 'val').attr('x', iw + 8).attr('dy', '.35em').text(d => pct(d.a[0]));
    rows.append('rect').attr('x', -m.l).attr('y', -row / 2).attr('width', w).attr('height', row).attr('fill', 'transparent')
      .on('mousemove touchstart', (ev, d) => {
        tip.innerHTML = `<div class="dt">${d.label}</div>` +
          `<div class="row"><span class="k" style="background:${CG[d.group]};height:8px"></span><span class="nm">Since September 2021</span><span class="v">${pct(d.a[0])}</span></div>` +
          `<div class="note">band ${band(d.a)}; ${d.a[3]} months</div>` +
          `<div class="row"><span class="k" style="background:${C.before};height:8px"></span><span class="nm">Before August 2021</span><span class="v">${pct(d.b[0])}</span></div>` +
          `<div class="note">band ${band(d.b)}; ${d.b[3]} months</div>`;
        placeTip((m.l + x(d.a[0])) * holder.getBoundingClientRect().width / w);
      })
      .on('mouseleave touchend', () => { tip.hidden = true; });
  }

  function drawCost() {
    const S = D.cost.series[item], usd = cur === 'usd';
    const fa = v => v >= 1000 ? d3.format(',.0f')(v) : v >= 100 ? d3.format('.0f')(v) : d3.format('.1f')(v);
    const fu = v => v >= 100 ? d3.format(',.0f')(v) : d3.format('.2f')(v);
    const pts = D.cost.months.map((mo, i) => ({d: parse(mo), m: mo, afn: S.p[i], fx: D.cost.fx[i]})).filter(p => p.afn != null)
      .map(p => ({...p, usd: p.afn / p.fx, v: usd ? p.afn / p.fx : p.afn}));
    const last = pts[pts.length - 1], at = mo => pts.find(p => p.m === mo), ya = at(D.yearAgo), pre = at(D.preBreak);
    const fmt = usd ? fu : fa, name = usd ? 'US dollars' : 'afghanis', chg = p => p ? d3.format('+.0f')((last.v / p.v - 1) * 100) + '%' : 'n/a';
    $('.subtitle').textContent = `Average price in Kabul in ${usd ? "US dollars, converted at NSIA's average rate for the month" : 'afghanis'}, monthly since ${fmtM(pts[0].d)}.`;
    $('.stats').innerHTML =
      stat(C.cpi, `${S.label}, ${fmtM(last.d)}`, `${fmt(last.v)} ${name}`, `per ${S.unit}; ${usd ? fa(last.afn) + ' afghanis' : fu(last.usd) + ' US dollars'}`) +
      stat(C.before, 'On a year earlier', chg(ya), ya ? `${fmt(ya.v)} ${name} in ${fmtM(ya.d)}` : '') +
      stat(C.before, 'Since July 2021', chg(pre), pre ? `${fmt(pre.v)} ${name} in ${fmtM(pre.d)}` : '');
    $('.legend').innerHTML = '';
    note.hidden = true;
    const F = frame(Math.max(280, Math.min(400, (holder.clientWidth || 700) * 0.48)), 20);
    const x = d3.scaleTime().domain(d3.extent(pts, p => p.d)).range([0, F.iw]);
    const y = d3.scaleLinear().domain([0, d3.max(pts, p => p.v) * 1.08]).nice().range([F.ih, 0]);
    F.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(6).tickSize(-F.iw).tickFormat(''));
    F.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(6).tickFormat(d3.format('~s')));
    F.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${F.ih})`).call(d3.axisBottom(x).ticks(F.narrow ? 5 : 10).tickSizeOuter(0));
    const brk = parse(D.breakMonth);
    if (brk > pts[0].d) {
      const a = F.g.append('g').attr('class', 'ann');
      a.append('line').attr('x1', x(brk)).attr('x2', x(brk)).attr('y1', 0).attr('y2', F.ih);
      a.append('text').attr('x', x(brk) - 5).attr('y', 12).attr('text-anchor', 'end').text('August 2021');
    }
    F.g.append('path').datum(pts).attr('class', 'line').attr('stroke', C.cpi).attr('d', d3.line().x(p => x(p.d)).y(p => y(p.v)));
    const cross = F.g.append('line').attr('class', 'cross').attr('y1', 0).attr('y2', F.ih).style('display', 'none');
    const dot = F.g.append('circle').attr('class', 'dot').attr('r', 4).attr('fill', C.cpi).style('display', 'none');
    F.svg.append('rect').attr('x', F.m.l).attr('y', F.m.t).attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('mousemove touchmove', ev => {
        const [px] = d3.pointer(ev, F.g.node()), p = pts[d3.bisector(q => q.d).center(pts, x.invert(px))];
        cross.attr('x1', x(p.d)).attr('x2', x(p.d)).style('display', null);
        dot.attr('cx', x(p.d)).attr('cy', y(p.v)).style('display', null);
        tip.innerHTML = `<div class="dt">${S.label}, ${fmtM(p.d)}</div>` +
          `<div class="row"><span class="nm">Afghanis per ${S.unit}</span><span class="v">${fa(p.afn)}</span></div>` +
          `<div class="row"><span class="nm">US dollars</span><span class="v">${fu(p.usd)}</span></div>` +
          `<div class="row"><span class="nm">Afghanis per US dollar</span><span class="v">${d3.format('.1f')(p.fx)}</span></div>`;
        placeTip((x(p.d) + F.m.l) * holder.getBoundingClientRect().width / F.w);
      })
      .on('mouseleave touchend', () => { tip.hidden = true; cross.style('display', 'none'); dot.style('display', 'none'); });
  }

  function draw() {
    tip.hidden = true;
    $('.sel-series').hidden = view !== 'pt';
    $('.sel-cost').hidden = view !== 'cost';
    ({levels: drawLevels, pt: drawPT, items: drawItems, cost: drawCost})[view]();
  }
  draw();
  let lastW = holder.clientWidth;
  new ResizeObserver(() => { if (holder.clientWidth !== lastW) { lastW = holder.clientWidth; draw(); } }).observe(holder);

  if (new URLSearchParams(location.search).has('embed')) {
    document.body.classList.add('embed');
    const send = () => parent.postMessage({type: 'viz-height', page: 'passthrough.html',
      h: Math.ceil(document.documentElement.getBoundingClientRect().height)}, '*');
    new ResizeObserver(send).observe(document.documentElement);
    send();
  }
})();
