
(async function () {
  const root = document.querySelector('.viz-root');
  const $ = s => root.querySelector(s);
  const D = await d3.json('coreinflation.json?v=' + (root.dataset.v || ''));
  const holder = $('.chart'), tip = $('.tooltip');
  const css = getComputedStyle(root), INK = css.getPropertyValue('--ink').trim(), MUTED = css.getPropertyValue('--muted').trim();
  const parse = d3.timeParse('%Y-%m'), fmtM = d3.timeFormat('%B %Y'), fmtS = d3.timeFormat('%b %Y'), fmtN = d3.timeFormat('%b %y');
  const G = D.groups, rows = D.months.map(r => ({d: parse(r.m), m: r.m, b: r.b, head: r.head, core: r.core, c: r.c}));
  const f1 = d3.format('.1f'), s1 = d3.format('+.1f');
  let view = 'contrib', range = 'long';
  root.querySelectorAll('.range button').forEach(b => b.addEventListener('click', () => {
    range = b.dataset.r; root.querySelectorAll('.range button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); }));
  $('.source').textContent = D.source;
  root.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    view = b.dataset.v;
    root.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    draw();
  }));
  const stat = (colour, k, v, s) => `<div class="stat"><div class="k"><i style="background:${colour}"></i>${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;

  function frame(h, right) {
    const w = holder.clientWidth || 700, narrow = w < 560;
    const m = {t: 16, r: narrow ? 10 : right, b: 30, l: 40};
    holder.innerHTML = '';
    const svg = d3.select(holder).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    return {svg, w, h, m, narrow, iw: w - m.l - m.r, ih: h - m.t - m.b, g: svg.append('g').attr('transform', `translate(${m.l},${m.t})`)};
  }

  function drawContrib() {
    const long = range === 'long';
    const R = long ? D.quarters.map(r => ({key: r.q, name: 'Q' + r.q.slice(6) + ' ' + r.q.slice(0, 4), b: r.b, head: r.head, core: r.core, c: r.c}))
                   : rows.slice(-36).map(r => ({key: r.m, name: fmtM(r.d), b: r.b, head: r.head, core: r.core, c: r.c}));
    const last = R[R.length - 1], ya = R[R.length - 1 - (long ? 4 : 12)];
    const top = G.map((g, i) => [g.name, last.c[i]]).sort((a, b) => b[1] - a[1])[0];
    $('.subtitle').textContent = (long
      ? 'Annual consumer price inflation by quarter (average prices over the quarter against the same quarter a year earlier), per cent,'
      : 'Annual consumer price inflation by month, per cent,') + ' and how much each category added to it (percentage points).';
    $('.stats').innerHTML =
      stat(INK, `Headline, ${last.name}`, f1(last.head) + '%', ya ? `${f1(ya.head)}% a year earlier` : '') +
      stat(MUTED, `Core, ${last.name}`, f1(last.core) + '%', 'excluding food and transport') +
      stat(G.find(g => g.name === top[0]).colour, `Largest contribution, ${last.name}`, top[0], `${f1(top[1])} of the ${f1(last.head)} points`);
    $('.legend').innerHTML = G.map(g => `<span><span class="sq" style="background:${g.colour}"></span>${g.name}</span>`).join('') +
      `<span><span class="sw" style="background:${INK}"></span>Headline</span><span><span class="dash"></span>Core</span>`;
    const F = frame(Math.max(300, Math.min(440, (holder.clientWidth || 700) * 0.52)), 60);
    const keys = G.map((_, i) => i);
    const series = d3.stack().keys(keys).value((r, k) => r.c[k]).offset(d3.stackOffsetDiverging)(R);
    const x = d3.scaleBand().domain(R.map(r => r.key)).range([0, F.iw]).padding(long ? 0.14 : 0.18);
    const lo = d3.min([d3.min(series, s => d3.min(s, p => p[0])), d3.min(R, r => Math.min(r.head, r.core))]);
    const hi = d3.max([d3.max(series, s => d3.max(s, p => p[1])), d3.max(R, r => Math.max(r.head, r.core))]);
    const y = d3.scaleLinear().domain([lo - 0.5, hi + 0.5]).nice().range([F.ih, 0]);
    F.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(7).tickSize(-F.iw).tickFormat(''));
    F.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(7).tickFormat(v => v + '%'));
    const every = F.narrow ? 6 : 3;
    const ticks = long ? R.filter(r => r.key.endsWith('Q1') && (!F.narrow || (+r.key.slice(0, 4)) % 2 === 0)).map(r => r.key)
                       : R.filter((r, i) => (R.length - 1 - i) % every === 0).map(r => r.key);
    F.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${F.ih})`)
      .call(d3.axisBottom(x).tickValues(ticks).tickFormat(k => long ? k.slice(0, 4) : (F.narrow ? fmtN : fmtS)(parse(k))).tickSizeOuter(0));
    F.g.selectAll('g.s').data(series).join('g').attr('fill', (s, i) => G[i].colour)
      .selectAll('rect').data(s => s).join('rect')
      .attr('x', p => x(p.data.key)).attr('width', x.bandwidth())
      .attr('y', p => y(Math.max(p[0], p[1]))).attr('height', p => Math.abs(y(p[0]) - y(p[1])));
    F.g.append('line').attr('class', 'zero').attr('x1', 0).attr('x2', F.iw).attr('y1', y(0)).attr('y2', y(0));
    const cx = r => x(r.key) + x.bandwidth() / 2;
    const a = F.g.append('g').attr('class', 'ann');
    (long ? [[D.basketSwitchQ, 'April 2015 basket', 0], [D.breakQ, 'August 2021', 0.5]] : [[D.breakMonth, 'August 2021', 0]]).forEach(([k, t, off], i) => {
      if (x(k) === undefined) return;
      const xx = x(k) - x.step() * x.padding() / 2 + off * x.step();
      a.append('line').attr('x1', xx).attr('x2', xx).attr('y1', -6).attr('y2', F.ih);
      if (!F.narrow || t === 'August 2021') a.append('text').attr('x', xx + 4).attr('y', 4).text(t);
    });
    F.g.append('path').datum(R).attr('class', 'line').attr('stroke', INK).attr('stroke-width', 2)
      .attr('d', d3.line().x(cx).y(r => y(r.head)));
    F.g.append('path').datum(R).attr('class', 'line').attr('stroke', INK).attr('stroke-dasharray', '4 3').attr('stroke-width', 1.5)
      .attr('d', d3.line().x(cx).y(r => y(r.core)));
    if (!F.narrow) {
      F.g.append('text').attr('class', 'lab').attr('x', F.iw + 6).attr('y', y(last.head) + (last.head > last.core ? -2 : 12)).attr('fill', INK).text('Headline');
      F.g.append('text').attr('class', 'lab').attr('x', F.iw + 6).attr('y', y(last.core) + (last.head > last.core ? 12 : -2)).attr('fill', INK).text('Core');
    }
    const cross = F.g.append('rect').attr('fill', '#000').attr('opacity', 0.06).style('display', 'none');
    F.svg.append('rect').attr('x', F.m.l).attr('y', F.m.t).attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('mousemove touchmove', ev => {
        const [px] = d3.pointer(ev, F.g.node());
        const i = Math.max(0, Math.min(R.length - 1, Math.floor(px / x.step()))), r = R[i];
        cross.attr('x', x(r.key) - x.step() * x.padding() / 2).attr('width', x.step()).attr('y', 0).attr('height', F.ih).style('display', null);
        tip.innerHTML = `<div class="dt">${r.name}</div>` +
          `<div class="row"><span class="k" style="background:${INK}"></span><span class="nm">Headline</span><span class="v">${f1(r.head)}%</span></div>` +
          `<div class="row"><span class="k" style="background:${INK};opacity:.5"></span><span class="nm">Core</span><span class="v">${f1(r.core)}%</span></div>` +
          `<div class="note" style="margin:4px 0 2px">Contributions, points (${r.b === '2015' ? 'April 2015' : 'March 2011'} basket)</div>` +
          G.map((g, k) => `<div class="row"><span class="k" style="background:${g.colour};height:8px"></span><span class="nm">${g.name}</span><span class="v">${s1(r.c[k])}</span></div>`).join('');
        tip.hidden = false;
        const bb = root.getBoundingClientRect(), hb = holder.getBoundingClientRect();
        let left = hb.left - bb.left + (cx(r) + F.m.l) * hb.width / F.w + 14;
        if (left + 270 > bb.width) left -= 300;
        tip.style.left = Math.max(0, left) + 'px'; tip.style.top = (hb.top - bb.top + 10) + 'px';
      })
      .on('mouseleave touchend', () => { tip.hidden = true; cross.style('display', 'none'); });
  }

  function drawBasket() {
    $('.subtitle').textContent = 'Share of each category in the national consumer price basket, per cent, as printed by NSIA: the April 2015 basket (used here from April 2016) and the March 2011 basket (used before).';
    const B = D.basket, food = B.filter(b => b.group === 'Food'), non = B.filter(b => b.group !== 'Food');
    const share = (a, k) => d3.sum(a, b => b[k]) * 100;
    $('.stats').innerHTML = stat(G[1].colour, 'Food and non-alcoholic drinks', f1(share(food, 'w')) + '%', `${f1(share(food, 'w0'))}% in the March 2011 basket`) +
      stat(G[2].colour, 'Housing', f1(B.find(b => b.code === '4').w * 100) + '%', `${f1(B.find(b => b.code === '4').w0 * 100)}% in the March 2011 basket`);
    $('.legend').innerHTML = `<span><span class="sq" style="background:${G[2].colour}"></span>April 2015 basket</span>` +
      `<span><span class="sq" style="background:#d6d5ce"></span>March 2011 basket</span>`;
    const list = [{h: 'Food'}, ...food.sort((a, b) => b.w - a.w), {h: 'Non-food'}, ...non.sort((a, b) => b.w - a.w)];
    const row = 24, F = frame(list.length * row + 10, 10);
    const lw = F.narrow ? 150 : 210;
    const x = d3.scaleLinear().domain([0, d3.max(B, b => Math.max(b.w, b.w0))]).range([0, F.iw - lw - 50]);
    const g = F.g.attr('class', 'basket');
    list.forEach((b, i) => {
      const yy = i * row + 14;
      if (b.h) { g.append('text').attr('class', 'grp').attr('x', 0).attr('y', yy).text(b.h); return; }
      g.append('text').attr('class', 'lbl').attr('x', lw - 8).attr('y', yy).attr('text-anchor', 'end').text(b.name);
      g.append('rect').attr('x', lw).attr('y', yy - 12).attr('height', 10).attr('width', x(b.w)).attr('rx', 2)
        .attr('fill', (G.find(gr => gr.codes.includes(b.code)) || {}).colour);
      g.append('rect').attr('x', lw).attr('y', yy - 1).attr('height', 5).attr('width', x(b.w0)).attr('rx', 1).attr('fill', '#d6d5ce');
      g.append('text').attr('class', 'val').attr('x', lw + x(Math.max(b.w, b.w0)) + 6).attr('y', yy).text(`${f1(b.w * 100)} (${f1(b.w0 * 100)})`);
    });
  }

  function draw() { tip.hidden = true; $('.range').hidden = view !== 'contrib'; view === 'contrib' ? drawContrib() : drawBasket(); }
  draw();
  let lastW = holder.clientWidth;
  new ResizeObserver(() => { if (holder.clientWidth !== lastW) { lastW = holder.clientWidth; draw(); } }).observe(holder);
  if (new URLSearchParams(location.search).has('embed')) {
    document.body.classList.add('embed');
    const send = () => parent.postMessage({type: 'viz-height', page: 'coreinflation.html',
      h: Math.ceil(document.documentElement.getBoundingClientRect().height)}, '*');
    new ResizeObserver(send).observe(document.documentElement);
    send();
  }
})();
