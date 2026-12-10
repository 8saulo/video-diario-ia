/* Motor de cenas: cada quadro é renderAt(t). Nada depende do relógio real. */
(function () {
  'use strict';
  let ST = null, STAGE = null, SCN = null, HUD = {}, BG = {};
  const T = {};

  // ---------- utilidades ----------
  function el(tag, cls, parent, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  function css(e, o) { Object.assign(e.style, o); return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  const NF = {};
  function fmt(v, d) { d = d || 0; NF[d] = NF[d] || new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); return NF[d].format(v); }
  function norm(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9%$]/g, ''); }
  function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /* Reduz a fonte até o bloco caber em maxW × maxH (medido sem transformações). */
  function fit(e, maxF, minF, maxW, maxH) {
    let f = maxF;
    e.style.fontSize = f + 'px';
    for (let i = 0; i < 60; i++) {
      const r = e.getBoundingClientRect();
      const rg = document.createRange(); rg.selectNodeContents(e);
      const cw = rg.getBoundingClientRect().width;
      const over = e.scrollWidth > e.clientWidth + 1 || (maxW && cw > maxW + 1) || (maxH && r.height > maxH + 1);
      if (!over || f <= minF) break;
      f = Math.max(minF, f * 0.95);
      e.style.fontSize = f + 'px';
    }
    return f;
  }
  function wordSpans(parent, text, hl) {
    const H = (hl || []).map(norm).filter(Boolean);
    const out = [];
    words(text).forEach((w, i) => {
      if (i) parent.appendChild(document.createTextNode(' '));
      const s = el('span', 'w' + (H.includes(norm(w)) ? ' hl' : ''), parent);
      s.textContent = w;
      out.push(s);
    });
    return out;
  }
  function iconTile(parent, name, size) {
    const w = el('div', '', parent);
    css(w, { width: size + 'px', height: size + 'px', position: 'relative', flex: 'none' });
    const t = el('div', 'tile chk', w, window.iconSVG(name, 2.6));
    return { wrap: w, tile: t, svg: t.querySelector('svg') };
  }
  function drawOn(tl, svg, at, dur) {
    svg.querySelectorAll('path,circle,rect,ellipse').forEach((p, i) => {
      const L = (p.getTotalLength ? p.getTotalLength() : 120) + 2;
      p.style.strokeDasharray = L + ' ' + L;
      tl.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut' }, at + i * 0.07);
    });
  }
  function popIn(tl, e, at, extra) {
    tl.fromTo(e, Object.assign({ autoAlpha: 0, scale: 0.6, y: 30 }, (extra && extra.from) || {}),
      Object.assign({ autoAlpha: 1, scale: 1, y: 0, duration: 0.55, ease: 'back.out(1.7)' }, (extra && extra.to) || {}), at);
  }
  function riseIn(tl, e, at, dist) {
    tl.fromTo(e, { autoAlpha: 0, y: dist == null ? 40 : dist }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out' }, at);
  }
  function wordsIn(tl, spans, at, stagger) {
    if (!spans.length) return;
    tl.fromTo(spans, { autoAlpha: 0, y: 46, filter: 'blur(10px)' },
      { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.5, ease: 'power3.out', stagger: stagger == null ? 0.06 : stagger }, at);
  }
  function numBlock(parent, p, cls) {
    const d = el('div', 'num chk ' + (cls || ''), parent);
    const px = el('span', 'px', d); px.textContent = p.prefix || '';
    const n = el('span', 'n', d);
    const sx = el('span', 'sx', d); sx.textContent = p.suffix || '';
    // sem decimals: usa as casas do próprio valor (até 2); 0,03 arredondado para 0 inventa um número
    const dec = p.decimals != null ? p.decimals : (isNum(p.value) && !Number.isInteger(p.value)
      ? Math.min(2, (String(p.value).split('.')[1] || '').length) : 0);
    const ano = isNum(p.value) && Number.isInteger(p.value) && p.value >= 1900 && p.value <= 2100 && !p.prefix && !p.suffix;
    if (ano) { n.textContent = String(p.value); return { d, n, dec, ano: true }; }
    if (isNum(p.value)) n.textContent = fmt(p.value, dec); else n.textContent = String(p.text || p.value || '');
    return { d, n, dec };
  }
  function countUp(c, nb, p, at, dur) {
    const neg = /[-−]/.test(p.prefix || '') || (isNum(p.value) && p.value < 0);
    if (p.count === false || neg) return;  // negativo (ex.: −27 dBm) contando a partir de "−0" parece defeito
    if (isNum(p.value) && !nb.ano) c.counters.push({ el: nb.n, from: isNum(p.from) ? p.from : 0, to: p.value, dec: nb.dec, at, dur: dur || 1.3 });
  }
  function hlColor(tl, spans, at) {
    spans.forEach((s, i) => {
      if (s.classList.contains('hl')) tl.fromTo(s, { color: '#fafafa' }, { color: getAcc(), duration: 0.3 }, at + i * 0.06 + 0.35);
    });
  }
  function applyTheme(root) {
    const a = ST.theme.accent, m = /^#?([0-9a-f]{6})$/i.exec(a || '');
    root.style.setProperty('--acc', a); root.style.setProperty('--acc2', ST.theme.accent2);
    if (m) {
      const n = parseInt(m[1], 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
      root.style.setProperty('--acc-rgb', r + ',' + g + ',' + b);
      const L = v => Math.round(v + (255 - v) * 0.35);
      if (!ST.theme.accentSoft) root.style.setProperty('--acc-soft', 'rgb(' + L(r) + ',' + L(g) + ',' + L(b) + ')');
    }
    if (ST.theme.accentSoft) root.style.setProperty('--acc-soft', ST.theme.accentSoft);
    // cores de base da paleta (ex.: paleta "claude": fundo grafite quente, texto creme)
    Object.entries(ST.theme.vars || {}).forEach(([k, v]) => root.style.setProperty(k, v));
  }
  // 3D: "gpon" = cena fixa de fibra óptica (scene3d.js); qualquer outro valor = objetos do tema por cena (tema3d.js)
  function modulo3d() {
    // cena própria de um vídeo (engine/videos/<nome>.js): cada vídeo gera os seus elementos
    if (ST && String(ST.scene3d || '').startsWith('video:')) return (window.VIDEO3D || {})[ST.scene3d.slice(6)];
    return ST && ST.scene3d === 'gpon' ? window.W3D : ST && ST.scene3d === 'planta' ? window.WPL : ST && ST.scene3d === 'rota' ? window.WRT : window.W3T; }
  function getAcc() { return (ST && ST.theme && ST.theme.accent) || '#ff4f12'; }

  // ---------- templates ----------
  T.headline = function (c, p) {
    const wrap = el('div', '', c.box);
    const ic = p.icon ? true : false;
    css(wrap, { display: 'flex', flexDirection: c.port ? 'column' : 'row', alignItems: 'center', gap: c.port ? '56px' : '80px' });
    let tile = null;
    const isz = c.port ? 300 : 360;
    if (ic) tile = iconTile(wrap, p.icon, isz);
    const col = el('div', '', wrap);
    css(col, { display: 'flex', flexDirection: 'column', alignItems: ic && !c.port ? 'flex-start' : 'center', gap: '34px' });
    let eb = null;
    if (p.eyebrow) eb = el('div', 'eyebrow chk', col, '<span class="dot"></span>' + esc(p.eyebrow));
    const h = el('div', 'h1 chk', col);
    const maxW = ic && !c.port ? c.cw - isz - 80 : c.cw;
    css(h, { width: maxW + 'px', textAlign: ic && !c.port ? 'left' : 'center' });
    const spans = wordSpans(h, p.text, p.highlight);
    let sub = null;
    if (p.sub) { sub = el('div', 'sub chk', col); sub.textContent = p.sub; css(sub, { width: maxW + 'px', textAlign: ic && !c.port ? 'left' : 'center' }); fit(sub, c.port ? 42 : 40, 26, maxW, 120); }
    const avail = c.ch - (eb ? 90 : 0) - (sub ? sub.getBoundingClientRect().height + 34 : 0) - (ic && c.port ? isz + 56 : 0);
    fit(h, c.port ? 120 : 132, 46, maxW, avail);
    if (eb) popIn(c.tl, eb, 0.05);
    if (tile) { popIn(c.tl, tile.tile, 0.08); drawOn(c.tl, tile.svg, 0.25, 0.9); c.tl.fromTo(tile.wrap, { y: -10 }, { y: 10, duration: c.d, ease: 'sine.inOut' }, 0); }
    wordsIn(c.tl, spans, 0.15);
    hlColor(c.tl, spans, 0.15);
    if (sub) riseIn(c.tl, sub, 0.5 + spans.length * 0.05);
  };
  T.statement = T.headline;

  T.bignumber = function (c, p) {
    const rw = el('div', 'abs', c.cam, null); css(rw, { inset: '0' }); c.cam.insertBefore(rw, c.box);
    const rays = el('div', 'rays', rw);
    c.tl.fromTo(rw, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0);
    c.tl.fromTo(rays, { rotation: 0 }, { rotation: 24, duration: c.d, ease: 'none' }, 0);
    const col = el('div', '', c.box);
    css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '26px' });
    let tile = null;
    if (p.icon) tile = iconTile(col, p.icon, c.port ? 200 : 170);
    let eb = null;
    if (p.label) eb = el('div', 'eyebrow chk', col, '<span class="dot"></span>' + esc(p.label));
    const nb = numBlock(col, p);
    const sub = p.sub ? el('div', 'sub chk', col) : null;
    if (sub) { sub.textContent = p.sub; css(sub, { width: c.cw + 'px' }); fit(sub, c.port ? 48 : 46, 28, c.cw, 150); }
    const used = (tile ? (c.port ? 226 : 196) : 0) + (eb ? 90 : 0) + (sub ? sub.getBoundingClientRect().height + 26 : 0);
    fit(nb.d, c.port ? 300 : 320, 90, c.cw, c.ch - used);
    const ring = el('div', 'ring', c.box); css(ring, { width: '640px', height: '640px', left: '50%', top: '50%', marginLeft: '-320px', marginTop: '-320px', opacity: 0, visibility: 'hidden' });
    if (tile) { popIn(c.tl, tile.tile, 0.05); drawOn(c.tl, tile.svg, 0.15, 0.8); }
    if (eb) popIn(c.tl, eb, 0.1);
    c.tl.fromTo(nb.d, { autoAlpha: 0, scale: 0.72 }, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, 0.25);
    countUp(c, nb, p, 0.3, 1.3);
    c.tl.fromTo(ring, { autoAlpha: 0.9, scale: 0.35 }, { autoAlpha: 0, scale: 1.7, duration: 0.9, ease: 'power2.out', immediateRender: false }, 1.45);
    c.tl.fromTo(nb.d, { textShadow: '0 0 0px rgba(var(--acc-rgb),0)' }, { textShadow: '0 0 60px rgba(var(--acc-rgb),.55)', duration: 0.4 }, 1.5);
    if (sub) riseIn(c.tl, sub, 1.2);
  };

  T.compare = function (c, p) {
    const col = el('div', '', c.box);
    css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: c.port ? '40px' : '50px', width: '100%' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: c.cw + 'px', textAlign: 'center' }); fit(ttl, c.port ? 74 : 70, 38, c.cw, 170); }
    const row = el('div', '', col);
    css(row, { position: 'relative', display: 'flex', flexDirection: c.port ? 'column' : 'row', gap: c.port ? '70px' : '110px', alignItems: 'stretch' });
    const cardW = c.port ? c.cw : Math.min(700, (c.cw - 110) / 2);
    const sides = [p.left || {}, p.right || {}];
    const cards = sides.map((s, i) => {
      const k = el('div', 'card chk' + ((p.winner === (i ? 'right' : 'left')) ? ' hot' : ''), row);
      css(k, { width: cardW + 'px', padding: c.port ? '40px 48px' : '50px 54px', display: 'flex', flexDirection: 'column', gap: '18px' });
      const lb = el('div', '', k); lb.textContent = s.label || '';
      css(lb, { fontWeight: 800, fontSize: '34px', letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--fog-200)' });
      fit(lb, 34, 22, cardW - 110, 90);
      const nb = numBlock(k, s);
      css(nb.d, { color: 'var(--fog-50)' });
      fit(nb.d, c.port ? 140 : 150, 56, cardW - 110, 170);
      let note = null;
      if (s.note) { note = el('div', 'sub', k); note.textContent = s.note; css(note, { textAlign: 'left', fontSize: '32px' }); fit(note, 32, 22, cardW - 110, 100); }
      let bd = null;
      if (s.tone === 'good' || s.tone === 'bad') {
        bd = el('div', 'badge ' + (s.tone === 'good' ? 'ok' : 'no'), k, window.iconSVG(s.tone === 'good' ? 'check' : 'cross', 4).replace('<circle cx="24" cy="24" r="19"/>', ''));
        css(bd, { right: '-22px', top: '-22px' });
      }
      return { k, nb, s, bd };
    });
    const vs = el('div', 'chip', row, 'VS');
    css(vs, { position: 'absolute', width: '120px', height: '120px', borderRadius: '50%', fontSize: '52px', left: '50%', top: '50%', marginLeft: '-60px', marginTop: '-60px', boxShadow: '0 0 0 10px var(--ink-900), 0 0 40px rgba(var(--acc-rgb),.5)' });
    // limita altura total
    const total = col.getBoundingClientRect().height;
    if (total > c.ch) css(col, { transform: 'scale(' + (c.ch / total).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.05);
    cards.forEach((o, i) => {
      const at = 0.2 + i * 0.45;
      c.tl.fromTo(o.k, c.port ? { autoAlpha: 0, y: i ? 80 : -80 } : { autoAlpha: 0, x: i ? 110 : -110 }, { autoAlpha: 1, x: 0, y: 0, duration: 0.6, ease: 'power3.out' }, at);
      countUp(c, o.nb, o.s, at + 0.15, 1.1);
      if (o.bd) popIn(c.tl, o.bd, at + 1.0, { from: { scale: 0, y: 0 }, to: { ease: 'back.out(3)' } });
    });
    popIn(c.tl, vs, 0.5, { from: { scale: 0, y: 0, rotation: -90 }, to: { rotation: 0 } });
  };

  T.list = function (c, p) {
    const items = (p.items || []).slice(0, 5);
    const col = el('div', '', c.box);
    const W = Math.min(c.cw, c.port ? c.cw : 1400);
    css(col, { display: 'flex', flexDirection: 'column', gap: '22px', width: W + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: W + 'px', marginBottom: '14px' }); fit(ttl, c.port ? 76 : 72, 40, W, 180); }
    const rows = items.map((txt, i) => {
      const r = el('div', 'card chk', col);
      css(r, { display: 'flex', alignItems: 'center', gap: '30px', padding: '22px 34px 22px 22px', borderRadius: '28px' });
      const gw = el('div', 'abs', r); css(gw, { inset: '0' });
      const glow = el('div', 'abs', gw); css(glow, { inset: '0', borderRadius: '28px', boxShadow: 'inset 0 0 0 3px var(--acc), 0 0 40px rgba(var(--acc-rgb),.22)' });
      const ch = el('div', 'chip', r, p.numbered === false ? window.iconSVG('check', 4).replace('<circle cx="24" cy="24" r="19"/>', '') : String(i + 1));
      css(ch, { width: '84px', height: '84px', fontSize: '50px', position: 'relative' });
      if (p.numbered === false) css(ch.querySelector('svg'), { width: '56px', height: '56px' });
      const tx = el('div', '', r); tx.textContent = txt;
      css(tx, { fontWeight: 700, lineHeight: 1.18, position: 'relative', flex: '1' });
      return { r, gw, glow, tx, ch };
    });
    const avail = c.ch - (ttl ? ttl.getBoundingClientRect().height + 36 : 0) - rows.length * 22;
    const perRow = avail / Math.max(1, rows.length);
    rows.forEach(o => fit(o.tx, 46, 26, W - 170, Math.max(50, perRow - 44)));
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.05);
    const n = rows.length;
    const step = Math.min(1.4, Math.max(0.35, (c.d - 1.4) / Math.max(1, n)));
    rows.forEach((o, i) => {
      const at = 0.35 + i * step;
      c.tl.fromTo(o.r, { autoAlpha: 0, x: -70 }, { autoAlpha: 1, x: 0, duration: 0.5, ease: 'power3.out' }, at);
      popIn(c.tl, o.ch, at + 0.1, { from: { y: 0, scale: 0.3 } });
      c.tl.fromTo(o.glow, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 }, at + 0.1);
      if (i < n - 1) c.tl.fromTo(o.gw, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3, immediateRender: false }, 0.35 + (i + 1) * step);
    });
  };

  T.bars = function (c, p) {
    const bars = (p.bars || []).slice(0, 6);
    const col = el('div', '', c.box);
    const W = Math.min(c.cw, 1500);
    css(col, { display: 'flex', flexDirection: 'column', gap: c.port ? '30px' : '24px', width: W + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: W + 'px', marginBottom: '10px' }); fit(ttl, c.port ? 72 : 68, 38, W, 170); }
    const mx = Math.max.apply(null, bars.map(b => Math.abs(b.value) || 0).concat([1e-9]));
    const labW = c.port ? W : Math.round(W * 0.27);
    const rows = bars.map((b, i) => {
      const r = el('div', 'chk', col);
      css(r, { display: 'flex', flexDirection: c.port ? 'column' : 'row', alignItems: c.port ? 'stretch' : 'center', gap: c.port ? '12px' : '28px' });
      const lb = el('div', '', r); lb.textContent = b.label || '';
      css(lb, { width: labW + 'px', fontWeight: 700, fontSize: '36px', color: b.highlight ? 'var(--fog-50)' : 'var(--fog-200)', textAlign: c.port ? 'left' : 'right' });
      fit(lb, 36, 22, labW, 92);
      const tr = el('div', '', r);
      css(tr, { position: 'relative', flex: c.port ? 'none' : '1', height: c.port ? '70px' : '74px', borderRadius: '18px', background: 'var(--ink-700)', boxShadow: 'inset 0 0 0 2px var(--ink-600)' });
      const fill = el('div', 'abs', tr);
      const frac = Math.max(0.04, Math.abs(b.value || 0) / mx);
      css(fill, { left: '0', top: '0', bottom: '0', width: (frac * 100).toFixed(2) + '%', borderRadius: '18px', transformOrigin: '0 50%',
        background: b.highlight ? 'linear-gradient(90deg, var(--acc), var(--acc-soft))' : 'linear-gradient(90deg, var(--ink-500), var(--fog-600))',
        boxShadow: b.highlight ? '0 0 34px rgba(var(--acc-rgb),.45)' : 'none' });
      const vb = numBlock(tr, { value: b.value, prefix: b.prefix || p.prefix, suffix: b.suffix || p.suffix || '', decimals: b.decimals != null ? b.decimals : p.decimals, text: b.text });
      const inside = frac > 0.55;
      css(vb.d, { position: 'absolute', top: '50%', transform: 'translateY(-50%)', fontSize: '50px', color: inside ? 'var(--ink-950)' : 'var(--fog-50)',
        left: inside ? 'auto' : 'calc(' + (frac * 100).toFixed(2) + '% + 20px)', right: inside ? 'calc(' + ((1 - frac) * 100).toFixed(2) + '% + 22px)' : 'auto' });
      vb.d.querySelectorAll('.px,.sx').forEach(s => { s.style.color = 'inherit'; });
      return { r, fill, vb, b };
    });
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.05);
    rows.forEach((o, i) => {
      const at = 0.3 + i * 0.28;
      riseIn(c.tl, o.r, at, 24);
      c.tl.fromTo(o.fill, { scaleX: 0 }, { scaleX: 1, duration: 1.0, ease: 'power3.out' }, at + 0.1);
      countUp(c, o.vb, Object.assign({}, o.b, { value: o.b.value }), at + 0.1, 1.0);
      c.tl.fromTo(o.vb.d, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, at + 0.35);
    });
  };

  T.quote = function (c, p) {
    const W = c.port ? c.cw : Math.min(c.cw, 1450);
    const k = el('div', 'card chk', c.box);
    css(k, { width: W + 'px', padding: c.port ? '90px 56px 56px' : '80px 90px 64px', display: 'flex', flexDirection: 'column', gap: '40px' });
    const bar = el('div', 'abs', k); css(bar, { left: '0', top: '40px', bottom: '40px', width: '8px', borderRadius: '8px', background: 'var(--acc)' });
    const qm = el('div', 'abs', k, '“'); css(qm, { left: c.port ? '30px' : '46px', top: '-110px', fontFamily: 'Anton', fontSize: '300px', lineHeight: 1, color: 'var(--acc)' });
    const tx = el('div', 'h2', k); css(tx, { fontWeight: 750, letterSpacing: '-.025em', lineHeight: 1.16, width: (W - (c.port ? 112 : 180)) + 'px' });
    const spans = wordSpans(tx, p.text, p.highlight);
    spans.forEach(s => { s.style.display = 'inline-block'; });
    const au = el('div', '', k); css(au, { display: 'flex', alignItems: 'center', gap: '24px' });
    const ini = words(p.author || '?').slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const av = el('div', 'chip', au, esc(ini)); css(av, { width: '92px', height: '92px', borderRadius: '50%', fontSize: '40px', background: 'var(--acc2)' });
    const nm = el('div', '', au, '<div style="font-weight:800;font-size:38px">' + esc(p.author || '') + '</div><div style="font-weight:500;font-size:28px;color:var(--fog-400)">' + esc(p.role || '') + '</div>');
    css(nm, { flex: '1' });
    let tag = null;
    if (p.paraphrase) { tag = el('div', 'pill', au, 'PARÁFRASE'); css(tag, { fontSize: '24px', padding: '12px 24px', letterSpacing: '.14em', background: 'rgba(255,214,10,.14)', color: 'var(--sun)', boxShadow: 'inset 0 0 0 2px rgba(255,214,10,.5)' }); }
    fit(tx, c.port ? 64 : 66, 34, W - (c.port ? 112 : 180), c.ch - 300);
    c.tl.fromTo(k, { autoAlpha: 0, y: 60, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: 'power3.out' }, 0.05);
    c.tl.fromTo(qm, { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(2)' }, 0.3);
    const st = Math.min(0.08, Math.max(0.025, (c.d * 0.5) / Math.max(1, spans.length)));
    c.tl.fromTo(spans, { autoAlpha: 0.12 }, { autoAlpha: 1, duration: 0.2, stagger: st }, 0.45);
    hlColor(c.tl, spans, 0.45);
    riseIn(c.tl, au, 0.6, 20);
    if (tag) popIn(c.tl, tag, 1.0);
  };

  T.timeline = function (c, p) {
    const ev = (p.events || []).slice(0, 5);
    const col = el('div', '', c.box);
    css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '40px', width: c.cw + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: c.cw + 'px', textAlign: 'center' }); fit(ttl, c.port ? 74 : 70, 38, c.cw, 170); }
    const wrap = el('div', '', col);
    const n = ev.length || 1;
    let line, items = [];
    if (!c.port) {
      css(wrap, { position: 'relative', width: c.cw + 'px', height: '380px' });
      line = el('div', 'abs', wrap); css(line, { left: '30px', right: '30px', top: '170px', height: '6px', borderRadius: '6px', background: 'linear-gradient(90deg,var(--acc),var(--acc2))', transformOrigin: '0 50%' });
      const cw = c.cw / n;
      ev.forEach((e, i) => {
        const x = cw * (i + 0.5);
        const g = el('div', 'abs', wrap); css(g, { left: (x - cw / 2 + 10) + 'px', width: (cw - 20) + 'px', top: '0', height: '380px' });
        const dt = el('div', 'num chk', g); dt.textContent = e.date || ''; css(dt, { position: 'absolute', left: '0', right: '0', top: '40px', textAlign: 'center', color: 'var(--acc)' });
        fit(dt, 70, 30, cw - 20, 100);
        const dot = el('div', 'abs', g); css(dot, { left: '50%', top: '154px', width: '38px', height: '38px', marginLeft: '-19px', borderRadius: '50%', background: 'var(--ink-900)', boxShadow: 'inset 0 0 0 8px var(--acc2), 0 0 24px rgba(212,255,58,.6)' });
        const lb = el('div', 'chk', g); lb.textContent = e.label || ''; css(lb, { position: 'absolute', left: '0', right: '0', top: '226px', textAlign: 'center', fontWeight: 700, lineHeight: 1.18 });
        fit(lb, 34, 20, cw - 20, 150);
        items.push({ dt, dot, lb });
      });
    } else {
      css(wrap, { position: 'relative', width: c.cw + 'px', display: 'flex', flexDirection: 'column', gap: '36px', paddingLeft: '90px' });
      line = el('div', 'abs', wrap); css(line, { left: '30px', top: '10px', bottom: '10px', width: '6px', borderRadius: '6px', background: 'linear-gradient(180deg,var(--acc),var(--acc2))', transformOrigin: '50% 0' });
      ev.forEach(e => {
        const r = el('div', 'chk', wrap); css(r, { position: 'relative' });
        const dot = el('div', 'abs', r); css(dot, { left: '-79px', top: '14px', width: '38px', height: '38px', borderRadius: '50%', background: 'var(--ink-900)', boxShadow: 'inset 0 0 0 8px var(--acc2)' });
        const dt = el('div', 'num', r); dt.textContent = e.date || ''; css(dt, { color: 'var(--acc)' }); fit(dt, 64, 30, c.cw - 100, 80);
        const lb = el('div', '', r); lb.textContent = e.label || ''; css(lb, { fontWeight: 700, lineHeight: 1.18 }); fit(lb, 40, 24, c.cw - 100, 110);
        items.push({ dt, dot, lb });
      });
    }
    if (ttl) riseIn(c.tl, ttl, 0.05);
    const dl = Math.min(1.6, c.d * 0.35);
    c.tl.fromTo(line, c.port ? { scaleY: 0 } : { scaleX: 0 }, c.port ? { scaleY: 1, duration: dl, ease: 'power2.inOut' } : { scaleX: 1, duration: dl, ease: 'power2.inOut' }, 0.2);
    const step = Math.min(1.2, Math.max(0.3, (c.d - 1.5) / n));
    items.forEach((o, i) => {
      const at = 0.35 + i * step;
      popIn(c.tl, o.dot, at, { from: { y: 0, scale: 0 }, to: { ease: 'back.out(3)' } });
      riseIn(c.tl, o.dt, at + 0.08, -24);
      riseIn(c.tl, o.lb, at + 0.18, 24);
    });
  };

  T.kpis = function (c, p) {
    const its = (p.items || []).slice(0, 4);
    const col = el('div', '', c.box);
    css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '40px', width: c.cw + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: c.cw + 'px', textAlign: 'center' }); fit(ttl, c.port ? 74 : 70, 38, c.cw, 170); }
    const n = its.length;
    const cols = c.port ? (n > 2 ? 2 : 1) : (n === 4 ? 2 : n);
    const gap = 36;
    const tw = Math.min(c.port ? 900 : 620, (c.cw - gap * (cols - 1)) / cols);
    const grid = el('div', '', col); css(grid, { display: 'grid', gridTemplateColumns: 'repeat(' + cols + ',' + tw + 'px)', gap: gap + 'px' });
    const tiles = its.map(it => {
      const k = el('div', 'card chk', grid); css(k, { padding: '40px 40px 36px', display: 'flex', flexDirection: 'column', gap: '14px' });
      let ic = null;
      if (it.icon) { ic = el('div', '', k, window.iconSVG(it.icon, 3)); css(ic, { width: '70px', height: '70px', color: 'var(--acc)' }); }
      const nb = numBlock(k, it); fit(nb.d, c.port ? 120 : 112, 46, tw - 80, 140);
      const lb = el('div', '', k); lb.textContent = it.label || ''; css(lb, { fontWeight: 600, color: 'var(--fog-200)', lineHeight: 1.2 }); fit(lb, 32, 20, tw - 80, 120);
      return { k, nb, it, ic };
    });
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.05);
    tiles.forEach((o, i) => { const at = 0.25 + i * 0.3; popIn(c.tl, o.k, at, { from: { scale: 0.85 } }); countUp(c, o.nb, o.it, at + 0.1, 1.1); });
  };

  T.chat = function (c, p) {
    const W = c.port ? c.cw : Math.min(1300, c.cw);
    const win = el('div', 'card chk', c.box);
    css(win, { width: W + 'px', borderRadius: '30px', overflow: 'hidden' });
    const bar = el('div', '', win); css(bar, { height: '70px', display: 'flex', alignItems: 'center', gap: '12px', padding: '0 28px', background: 'var(--ink-700)' });
    ['var(--rec)', 'var(--sun)', 'var(--green)'].forEach(col => { const d = el('div', '', bar); css(d, { width: '18px', height: '18px', borderRadius: '50%', background: col }); });
    const tt = el('div', '', bar, '<span style="color:var(--acc)">✦</span> ' + esc(p.app || 'Assistente de IA')); css(tt, { flex: '1', textAlign: 'center', fontWeight: 700, fontSize: '24px', color: 'var(--fog-400)', marginRight: '78px' });
    const body = el('div', '', win); css(body, { padding: '40px', display: 'flex', flexDirection: 'column', gap: '30px' });
    const ub = el('div', '', body); ub.textContent = p.prompt || '';
    css(ub, { alignSelf: 'flex-end', maxWidth: '80%', padding: '24px 32px', borderRadius: '30px 30px 8px 30px', background: 'var(--acc)', color: 'var(--ink-950)', fontWeight: 700, lineHeight: 1.22 });
    fit(ub, 38, 24, W * 0.8 - 80, 220);
    const slot = el('div', '', body); css(slot, { position: 'relative', alignSelf: 'flex-start', maxWidth: '86%' });
    const ab = el('div', '', slot); css(ab, { padding: '26px 32px', borderRadius: '30px 30px 30px 8px', background: 'var(--ink-700)', fontWeight: 500, lineHeight: 1.28 });
    const spans = wordSpans(ab, p.answer || '', p.highlight);
    spans.forEach(s => { s.style.display = 'inline-block'; });
    fit(ab, 36, 22, W * 0.86 - 80, Math.max(140, c.ch - ub.getBoundingClientRect().height - 220));
    const typing = el('div', 'abs', slot); css(typing, { left: '0', top: '0', padding: '30px 34px', borderRadius: '30px 30px 30px 8px', background: 'var(--ink-700)', display: 'flex', gap: '12px' });
    const dots = [0, 1, 2].map(() => { const d = el('div', '', typing); css(d, { width: '16px', height: '16px', borderRadius: '50%', background: 'var(--fog-400)' }); return d; });
    c.tl.fromTo(win, { autoAlpha: 0, y: 70, scale: 0.95 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: 'power3.out' }, 0.05);
    c.tl.fromTo(ub, { autoAlpha: 0, x: 60 }, { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power3.out' }, 0.45);
    const tStart = 1.0, tEnd = Math.min(2.0, c.d * 0.35);
    c.tl.fromTo(typing, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, tStart);
    dots.forEach((d, i) => c.tl.fromTo(d, { y: 0 }, { y: -12, duration: 0.25, repeat: 5, yoyo: true, ease: 'sine.inOut' }, tStart + i * 0.1));
    c.tl.fromTo(ab, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, tEnd);
    const wrapHide = el('div', 'abs', slot); wrapHide.appendChild(typing); css(wrapHide, { left: '0', top: '0' });
    c.tl.fromTo(wrapHide, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.15 }, tEnd);
    const st = Math.min(0.07, Math.max(0.02, (c.d - tEnd - 0.8) / Math.max(1, spans.length)));
    c.tl.fromTo(spans, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12, stagger: st }, tEnd + 0.05);
    hlColor(c.tl, spans, tEnd);
  };

  T.icons = function (c, p) {
    const its = (p.items || []).slice(0, 4);
    const col = el('div', '', c.box);
    css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '50px', width: c.cw + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: c.cw + 'px', textAlign: 'center' }); fit(ttl, c.port ? 76 : 72, 38, c.cw, 170); }
    const n = its.length;
    const cols = c.port && n > 2 ? 2 : n;
    const sz = c.port ? 250 : Math.min(260, (c.cw - 60 * (n - 1)) / n - 40);
    const cellW = c.port ? (c.cw - 40) / cols : (c.cw - 60 * (n - 1)) / n;
    const grid = el('div', '', col); css(grid, { display: 'grid', gridTemplateColumns: 'repeat(' + cols + ',' + cellW + 'px)', gap: (c.port ? '50px 40px' : '60px') });
    const cells = its.map(it => {
      const g = el('div', '', grid); css(g, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '28px' });
      const t = iconTile(g, it.icon || 'ia', sz);
      const lb = el('div', 'chk', g); lb.textContent = it.label || ''; css(lb, { width: cellW + 'px', textAlign: 'center', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-.02em' });
      fit(lb, c.port ? 44 : 42, 24, cellW, 110);
      return { t, lb };
    });
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.05);
    const step = Math.min(0.9, Math.max(0.25, (c.d - 1.5) / Math.max(1, n)));
    cells.forEach((o, i) => { const at = 0.25 + i * step; popIn(c.tl, o.t.tile, at); drawOn(c.tl, o.t.svg, at + 0.1, 0.8); riseIn(c.tl, o.lb, at + 0.2, 20); });
  };

  T.question = function (c, p) {
    const bgq = el('div', 'abs', c.cam, '?'); c.cam.insertBefore(bgq, c.box);
    css(bgq, { left: '0', right: '0', top: c.port ? '120px' : '-140px', textAlign: 'center', fontFamily: 'Anton', fontSize: c.port ? '1300px' : '1200px', lineHeight: 1, color: 'rgba(255,255,255,.05)' });
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '56px' });
    const W = c.port ? c.cw : Math.min(1400, c.cw);
    const b = el('div', 'chk', col); css(b, { width: W + 'px', padding: c.port ? '50px 54px' : '56px 70px', borderRadius: '56px 56px 56px 12px', background: 'var(--fog-50)', color: 'var(--ink-950)', fontWeight: 900, letterSpacing: '-.035em', lineHeight: 1.06, boxShadow: '0 30px 80px rgba(0,0,0,.55)' });
    const spans = wordSpans(b, p.text, p.highlight);
    spans.forEach(s => { s.style.display = 'inline-block'; if (s.classList.contains('hl')) s.style.color = 'var(--acc)'; });
    const opts = (p.options || []).slice(0, 2);
    let row = null, pills = [];
    if (opts.length) {
      row = el('div', '', col); css(row, { display: 'flex', gap: '40px', flexWrap: 'wrap', justifyContent: 'center' });
      pills = opts.map((o, i) => { const q = el('div', 'pill chk', row); q.textContent = o; css(q, { fontSize: c.port ? '52px' : '50px', background: i ? 'var(--acc2)' : 'var(--acc)', color: 'var(--ink-950)', boxShadow: '0 20px 50px rgba(0,0,0,.45)' }); return q; });
    }
    fit(b, c.port ? 92 : 88, 44, W, c.ch - (row ? 190 : 0));
    c.tl.fromTo(bgq, { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'power2.out' }, 0);
    c.tl.fromTo(b, { autoAlpha: 0, scale: 0.85, rotation: -2 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.5, ease: 'back.out(1.6)' }, 0.1);
    c.tl.fromTo(spans, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.05, ease: 'power2.out' }, 0.3);
    pills.forEach((q, i) => popIn(c.tl, q, 0.6 + spans.length * 0.05 + i * 0.25));
  };

  T.gauge = function (c, p) {
    const v = Math.max(0, Math.min(100, Number(p.value) || 0));
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: c.port ? 'column' : 'row', alignItems: 'center', gap: c.port ? '40px' : '100px' });
    const S = c.port ? 560 : Math.min(560, c.ch - 20);
    const g = el('div', 'chk', col); css(g, { position: 'relative', width: S + 'px', height: S + 'px', flex: 'none' });
    const r = 220, Cc = 2 * Math.PI * r;
    g.innerHTML = '<svg viewBox="0 0 520 520" style="width:100%;height:100%;transform:rotate(-90deg)"><circle cx="260" cy="260" r="220" fill="none" stroke="#212126" stroke-width="40"/>' +
      '<circle class="arc" cx="260" cy="260" r="220" fill="none" stroke="' + getAcc() + '" stroke-width="40" stroke-linecap="round" stroke-dasharray="' + Cc + ' ' + Cc + '" style="filter:drop-shadow(0 0 14px rgba(var(--acc-rgb),.6))"/></svg>';
    const arc = g.querySelector('.arc');
    const center = el('div', 'abs', g); css(center, { inset: '0', display: 'grid', placeItems: 'center' });
    const nb = numBlock(center, { value: v, suffix: p.suffix == null ? '%' : p.suffix, decimals: p.decimals });
    fit(nb.d, S * 0.3, 50, S * 0.7, S * 0.4);
    const tx = el('div', '', col); css(tx, { display: 'flex', flexDirection: 'column', gap: '20px', alignItems: c.port ? 'center' : 'flex-start' });
    const tw = c.port ? c.cw : c.cw - S - 100;
    const lb = el('div', 'h2 chk', tx); lb.textContent = p.label || ''; css(lb, { width: tw + 'px', textAlign: c.port ? 'center' : 'left' }); fit(lb, 76, 36, tw, 260);
    let sub = null; if (p.sub) { sub = el('div', 'sub chk', tx); sub.textContent = p.sub; css(sub, { width: tw + 'px', textAlign: c.port ? 'center' : 'left' }); fit(sub, 40, 24, tw, 160); }
    popIn(c.tl, g, 0.05, { from: { y: 0, scale: 0.7 } });
    c.tl.fromTo(arc, { strokeDashoffset: Cc }, { strokeDashoffset: Cc * (1 - v / 100), duration: 1.4, ease: 'power3.out' }, 0.3);
    countUp(c, nb, { value: v }, 0.3, 1.4);
    riseIn(c.tl, lb, 0.35);
    if (sub) riseIn(c.tl, sub, 0.6);
  };

  T.flow = function (c, p) {
    const st = (p.steps || []).slice(0, 4);
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '50px', width: c.cw + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: c.cw + 'px', textAlign: 'center' }); fit(ttl, c.port ? 74 : 70, 38, c.cw, 170); }
    const row = el('div', '', col); css(row, { display: 'flex', flexDirection: c.port ? 'column' : 'row', alignItems: 'center', gap: '0' });
    const n = st.length || 1;
    const arW = c.port ? 70 : 110;
    const nodeW = c.port ? Math.min(760, c.cw) : (c.cw - arW * (n - 1)) / n;
    const nodes = [], arrows = [];
    st.forEach((s, i) => {
      if (i) {
        const a = el('div', '', row, c.port
          ? '<svg viewBox="0 0 40 70" style="width:40px;height:70px"><path d="M20 4v54M8 46l12 14 12-14" fill="none" stroke="' + getAcc() + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
          : '<svg viewBox="0 0 110 40" style="width:110px;height:40px"><path d="M6 20h90M82 8l14 12-14 12" fill="none" stroke="' + getAcc() + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>');
        arrows.push(a.querySelector('svg'));
      }
      const k = el('div', 'card chk', row); css(k, { width: nodeW + 'px', padding: '34px 30px', display: 'flex', flexDirection: c.port ? 'row' : 'column', alignItems: 'center', gap: '22px' });
      const label = typeof s === 'string' ? s : s.label;
      const icon = typeof s === 'string' ? null : s.icon;
      let ic = null;
      if (icon) { ic = el('div', '', k, window.iconSVG(icon, 3)); css(ic, { width: '96px', height: '96px', color: 'var(--acc)', flex: 'none' }); }
      const nm = el('div', '', k); css(nm, { fontFamily: 'Anton', fontSize: '34px', color: 'var(--acc2)' }); nm.textContent = String(i + 1).padStart(2, '0');
      if (c.port) k.insertBefore(nm, k.firstChild);
      const lb = el('div', '', k); lb.textContent = label || ''; css(lb, { fontWeight: 800, lineHeight: 1.12, textAlign: c.port ? 'left' : 'center', flex: c.port ? '1' : 'none' });
      fit(lb, 40, 22, nodeW - (c.port ? 230 : 60), 140);
      nodes.push({ k, ic });
    });
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.05);
    const step = Math.min(1.2, Math.max(0.35, (c.d - 1.4) / n));
    nodes.forEach((o, i) => {
      const at = 0.3 + i * step;
      if (i) drawOn(c.tl, arrows[i - 1], at - 0.3, 0.35);
      popIn(c.tl, o.k, at, { from: { scale: 0.8 } });
      if (o.ic) drawOn(c.tl, o.ic.querySelector('svg'), at + 0.1, 0.7);
    });
  };

  // ---------- rede/telecom: terminal, topologia e faixa de nível ----------
  const TOM = { good: 'var(--green, #3ddc84)', bad: 'var(--rec, #ff4d4d)', warn: '#ffb020', neutral: 'var(--acc)' };
  function tomCor(t) { return TOM[t] || TOM.neutral; }
  // cenas técnicas não têm objeto 3D: ocupam a caixa inteira mesmo no modo 3D (que reserva espaço para o objeto)
  function caixaCheia(c) {
    if (!STAGE.classList.contains('mode3d')) return;
    // no cenário "rota" o cartão técnico fica no alto e a estação 3D continua visível embaixo
    const emCena = ST.scene3d === 'rota' || String(ST.scene3d || '').startsWith('video:');
    css(c.box, c.port ? { top: '250px', bottom: emCena ? '880px' : '700px' } : { right: emCena ? '760px' : '130px' });
    const r = c.box.getBoundingClientRect(); c.cw = r.width; c.ch = r.height;
  }

  /* Terminal: o comando é digitado letra a letra e a saída aparece linha a linha; as linhas que contêm
     um dos trechos de "highlight" ganham uma faixa colorida (tone). */
  T.terminal = function (c, p) {
    caixaCheia(c);
    const W = c.port ? c.cw : Math.min(1500, c.cw);
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '34px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: W + 'px', textAlign: 'center' }); fit(ttl, c.port ? 64 : 62, 34, W, 150); }
    const win = el('div', 'term-win chk', col); css(win, { width: W + 'px' });
    const bar = el('div', 'term-bar', win);
    ['#ff5f57', '#febc2e', '#28c840'].forEach(cor => css(el('span', 'term-dot', bar), { background: cor }));
    el('span', 'term-host', bar, esc(p.host || 'terminal'));
    const body = el('div', 'term-body', win);
    const cmdL = el('div', 'term-line term-cmd', body);
    el('span', 'term-prompt', cmdL, esc(p.prompt || ((p.host || '$') + (/[#>$]$/.test(p.host || '') ? '' : ' $'))));
    cmdL.appendChild(document.createTextNode(' '));
    const chars = [];
    String(p.command || '').split('').forEach(ch => { const s = el('span', 'term-ch', cmdL); s.textContent = ch; chars.push(s); });
    const cur = el('span', 'term-cursor', cmdL);
    const H = (p.highlight || []).map(x => String(x).toLowerCase()).filter(Boolean);
    const outs = (p.lines || []).slice(0, 9).map(t => {
      const d = el('div', 'term-line', body); d.textContent = String(t);
      const hot = H.some(h => String(t).toLowerCase().includes(h));
      if (hot) d.classList.add('hot');
      return { d, hot };
    });
    const fs = c.port ? Math.max(22, Math.min(38, Math.floor((W - 60) / Math.max(22, ...[p.command || ''].concat(p.lines || []).map(s => String(s).length + 4)) * 1.65))) : 34;
    css(body, { fontSize: fs + 'px' });
    let note = null;
    if (p.note) {
      note = el('div', 'term-note chk', col); note.textContent = p.note;
      css(note, { borderColor: tomCor(p.tone), color: tomCor(p.tone), maxWidth: W + 'px' }); fit(note, c.port ? 44 : 42, 24, W, 140);
    }
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.02);
    popIn(c.tl, win, 0.08, { from: { scale: 0.9, y: 40 } });
    const tDig = Math.min(1.6, Math.max(0.4, chars.length * 0.045));
    c.tl.set(chars, { autoAlpha: 0 }, 0);
    chars.forEach((s, i) => c.tl.set(s, { autoAlpha: 1 }, 0.4 + (i / Math.max(1, chars.length)) * tDig));
    c.tl.fromTo(cur, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.25, repeat: Math.max(1, Math.floor(c.d / 0.5)), yoyo: true, ease: 'steps(1)' }, 0);
    const t0 = 0.55 + tDig;
    const passo = Math.min(0.22, Math.max(0.08, (c.d * 0.45) / Math.max(1, outs.length)));
    outs.forEach((o, i) => {
      c.tl.fromTo(o.d, { autoAlpha: 0, x: -14 }, { autoAlpha: 1, x: 0, duration: 0.2, ease: 'power2.out' }, t0 + i * passo);
      if (o.hot) c.tl.fromTo(o.d, { backgroundColor: 'rgba(0,0,0,0)', color: '#e8ecf2' },
        { backgroundColor: p.tone === 'bad' ? 'rgba(255,77,77,.85)' : p.tone === 'warn' ? 'rgba(255,176,32,.85)' : 'rgba(var(--acc-rgb),.85)', color: '#0b0d12', duration: 0.3 },
        t0 + outs.length * passo + 0.25);
    });
    if (note) popIn(c.tl, note, t0 + outs.length * passo + 0.5);
  };

  /* Topologia: equipamentos (nós) ligados por enlaces; um pacote percorre o caminho "path".
     Enlace com highlight brilha na cor de destaque; enlace "down" fica vermelho tracejado com um X. */
  T.topologia = function (c, p) {
    caixaCheia(c);
    const nodes = (p.nodes || []).slice(0, 6);
    const links = (p.links || []).filter(l => l && l.from != null && l.to != null).slice(0, 8);
    const W = c.cw, port = c.port;
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px', width: W + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: W + 'px', textAlign: 'center' }); fit(ttl, port ? 64 : 62, 34, W, 150); }
    const Hh = Math.max(380, c.ch - (ttl ? ttl.getBoundingClientRect().height + 24 : 0) - (p.note ? 150 : 0));
    const area = el('div', '', col); css(area, { position: 'relative', width: W + 'px', height: Hh + 'px', flex: 'none' });
    const ids = nodes.map((n, i) => String(n.id != null ? n.id : i));
    const idx = id => ids.indexOf(String(id));
    const n = nodes.length;
    const cadeia = links.length === n - 1 && links.every((l, i) => idx(l.from) === i && idx(l.to) === i + 1);
    const pos = [];
    const nw = port ? 300 : 250, nh = port ? (n > 4 ? 170 : 200) : 180;
    if (p.layout === 'linha' || (p.layout !== 'anel' && (cadeia || n <= 2))) {
      // 9:16: a cadeia desce pela tela (reta até 4 nós, em zigue-zague com 5 ou 6), como o sinal descendo da OLT ao cliente
      if (port) nodes.forEach((_, i) => pos.push([n > 4 ? W * (i % 2 ? 0.7 : 0.3) : W / 2, nh / 2 + (Hh - nh) * (n === 1 ? 0.5 : i / (n - 1))]));
      else nodes.forEach((_, i) => pos.push([nw / 2 + (W - nw) * (n === 1 ? 0.5 : i / (n - 1)), Hh / 2]));
    } else {
      const rx = (W - nw) / 2, ry = (Hh - nh) / 2;
      nodes.forEach((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; pos.push([W / 2 + rx * Math.cos(a), Hh / 2 + ry * Math.sin(a)]); });
    }
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
    css(svg, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: Hh + 'px', overflow: 'visible' }); area.appendChild(svg);
    const linkEls = links.map(l => {
      const a = pos[idx(l.from)], b = pos[idx(l.to)];
      if (!a || !b) return null;
      const ln = document.createElementNS(svgNS, 'path');
      ln.setAttribute('d', 'M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1]);
      const cor = l.down ? '#ff4d4d' : l.highlight ? getAcc() : '#56606f';
      ln.setAttribute('stroke', cor); ln.setAttribute('stroke-width', l.highlight ? 10 : 7); ln.setAttribute('fill', 'none'); ln.setAttribute('stroke-linecap', 'round');
      if (l.highlight) ln.style.filter = 'drop-shadow(0 0 12px ' + cor + ')';
      svg.appendChild(ln);
      let lab = null;
      if (l.label) {
        lab = el('div', 'topo-lab chk', area); lab.textContent = l.label;
        const vert = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]);  // enlace em pé: rótulo ao lado da linha, não em cima
        css(lab, { left: (a[0] + b[0]) / 2 + 'px', top: (a[1] + b[1]) / 2 + 'px', transform: vert ? 'translate(28px, -50%)' : '', color: l.down ? '#ff8080' : l.highlight ? 'var(--acc-soft)' : '#c6ccd6' });
      }
      let x = null;
      if (l.down) { x = el('div', 'topo-x', area, '✕'); css(x, { left: (a[0] + b[0]) / 2 + 'px', top: (a[1] + b[1]) / 2 + 'px' }); }
      return { ln, lab, x, down: !!l.down };
    });
    const nodeEls = nodes.map((nd, i) => {
      const k = el('div', 'topo-node card chk', area);
      css(k, { left: pos[i][0] - nw / 2 + 'px', top: pos[i][1] - nh / 2 + 'px', width: nw + 'px', height: nh + 'px' });
      const ic = el('div', '', k, window.iconSVG(nd.icon || 'server', 3)); css(ic, { width: port ? '92px' : '88px', height: port ? '92px' : '88px', color: 'var(--acc)' });
      const lb = el('div', 'topo-nome', k); lb.textContent = nd.label || ids[i]; fit(lb, port ? 40 : 34, 18, nw - 24, 60);
      if (nd.sub) { const sb = el('div', 'topo-sub', k); sb.textContent = nd.sub; fit(sb, 24, 14, nw - 24, 34); }
      return { k, ic };
    });
    let note = null;
    if (p.note) { note = el('div', 'term-note chk', col); note.textContent = p.note; css(note, { borderColor: tomCor(p.tone), color: tomCor(p.tone), maxWidth: W + 'px' }); fit(note, port ? 42 : 40, 22, W, 130); }
    if (ttl) riseIn(c.tl, ttl, 0.02);
    nodeEls.forEach((o, i) => { popIn(c.tl, o.k, 0.12 + i * 0.12, { from: { scale: 0.6 } }); drawOn(c.tl, o.ic.querySelector('svg'), 0.2 + i * 0.12, 0.6); });
    const tL = 0.25 + n * 0.12;
    linkEls.forEach((o, i) => {
      if (!o) return;
      const L = o.ln.getTotalLength ? o.ln.getTotalLength() : 400;
      o.ln.style.strokeDasharray = L + ' ' + L;
      c.tl.fromTo(o.ln, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, tL + i * 0.1);
      if (o.down) c.tl.set(o.ln, { strokeDasharray: '18 16' }, tL + i * 0.1 + 0.5);
      if (o.lab) riseIn(c.tl, o.lab, tL + i * 0.1 + 0.3, 14);
      if (o.x) popIn(c.tl, o.x, tL + i * 0.1 + 0.55);
    });
    // pacote: percorre os nós de "path" na ordem, em loop até o fim da cena
    const caminho = (p.path || []).map(idx).filter(i => i >= 0);
    if (caminho.length >= 2) {
      const dot = el('div', 'topo-pkt', area);
      const t0 = tL + links.length * 0.1 + 0.4, seg = 0.55;
      const volta = caminho.length - 1;
      const voltas = Math.max(1, Math.floor((c.d - t0) / (volta * seg + 0.3)));
      for (let v = 0; v < voltas; v++) {
        const base = t0 + v * (volta * seg + 0.3);
        c.tl.set(dot, { autoAlpha: 1, x: pos[caminho[0]][0], y: pos[caminho[0]][1] }, base);
        for (let j = 1; j < caminho.length; j++)
          c.tl.to(dot, { x: pos[caminho[j]][0], y: pos[caminho[j]][1], duration: seg, ease: 'power1.inOut' }, base + (j - 1) * seg);
        c.tl.to(dot, { autoAlpha: 0, duration: 0.2 }, base + volta * seg);
      }
      c.tl.set(dot, { autoAlpha: 0 }, 0);
    }
    if (note) popIn(c.tl, note, tL + links.length * 0.1 + 0.6);
  };

  /* Faixa de nível (ex.: potência óptica em dBm): régua com zonas coloridas e um marcador que desliza até o valor. */
  T.faixa = function (c, p) {
    caixaCheia(c);
    const W = c.port ? c.cw : Math.min(1500, c.cw);
    const lo = Number(p.min), hi = Number(p.max);
    const ok = isFinite(lo) && isFinite(hi) && hi !== lo;
    const a = ok ? lo : 0, b = ok ? hi : 100;
    const frac = v => Math.max(0, Math.min(1, (Number(v) - a) / (b - a)));
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '40px', width: W + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', col); ttl.textContent = p.title; css(ttl, { width: W + 'px', textAlign: 'center' }); fit(ttl, c.port ? 66 : 64, 34, W, 160); }
    const val = Number(p.value);
    const temV = isFinite(val);
    let nb = null;
    if (temV) {
      nb = numBlock(col, { value: val, suffix: p.unit ? ' ' + p.unit : '', decimals: p.decimals, prefix: '' });
      fit(nb.d, c.port ? 200 : 190, 70, W, 230);
    }
    const reg = el('div', 'faixa chk', col); css(reg, { width: W + 'px' });
    const zonas = (p.zones || []).slice(0, 5);
    const segs = zonas.map(z => {
      const x0 = frac(z.from), x1 = frac(z.to), L = Math.min(x0, x1), R = Math.max(x0, x1);
      const s = el('div', 'faixa-zona', reg); css(s, { left: L * 100 + '%', width: (R - L) * 100 + '%', background: tomCor(z.tone) });
      if (z.label) { const t = el('div', 'faixa-rot', s); t.textContent = z.label; }
      return s;
    });
    segs.forEach(s => {  // zona estreita: o rótulo não cabe e invadia a vizinha ("ATENÇÃ|CRÍTICO"); a cor já diz
      const t = s.querySelector('.faixa-rot'); if (t && t.scrollWidth > s.clientWidth - 8) t.style.display = 'none';
    });
    const esc0 = el('div', 'faixa-esc', reg); esc0.textContent = (ok ? fmt(a, 0) : '') + (p.unit ? ' ' + p.unit : '');
    const esc1 = el('div', 'faixa-esc', reg); esc1.textContent = (ok ? fmt(b, 0) : '') + (p.unit ? ' ' + p.unit : ''); css(esc1, { left: 'auto', right: '0' });
    const mk = el('div', 'faixa-mk', reg);
    let lb = null;
    if (p.label) { lb = el('div', 'sub chk', col); lb.textContent = p.label; css(lb, { width: W + 'px' }); fit(lb, c.port ? 46 : 44, 24, W, 150); }
    const tot = col.getBoundingClientRect().height;
    if (tot > c.ch) css(col, { transform: 'scale(' + (c.ch / tot).toFixed(3) + ')' });
    if (ttl) riseIn(c.tl, ttl, 0.02);
    popIn(c.tl, reg, 0.15, { from: { scale: 0.92 } });
    segs.forEach((s, i) => c.tl.fromTo(s, { scaleX: 0, transformOrigin: '0 50%' }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, 0.25 + i * 0.15));
    if (temV) {
      c.tl.fromTo(mk, { left: '0%', autoAlpha: 0 }, { left: frac(val) * 100 + '%', autoAlpha: 1, duration: 1.2, ease: 'power3.out' }, 0.5 + segs.length * 0.15);
      c.tl.fromTo(nb.d, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.4 }, 0.45);
      countUp(c, nb, { value: val }, 0.5 + segs.length * 0.15, 1.2);
    } else c.tl.set(mk, { autoAlpha: 0 }, 0);
    if (lb) riseIn(c.tl, lb, 1.0 + segs.length * 0.15);
  };

  /* Diagrama técnico 2D que "se abre" por cima do 3D (painel de vidro escuro; o cenário continua ao fundo, desfocado).
     p.tipo: dio | ceo | splitter | cto. Linhas se desenham, rótulos aparecem na ordem e a luz percorre o caminho. */
  /* Fotos reais do item, rápidas (polaroide quadrada com carimbo do nome): entram, ficam ~1,6 s e saem.
     p.fotos = [{src, rotulo, credito?, em?, inteira?}] — em segundos dentro da cena (padrão: uma depois da outra).
     inteira: moldura em pé (3:4) e foto sem corte (contain sobre o fundo da foto), para objeto alto como um medidor. */
  function fotosFlash(c, fotos) {
    (fotos || []).slice(0, 3).forEach((f, i) => {
      const lado = c.port ? 380 : 340, at = f.em != null ? f.em : 0.35 + i * 1.75, fica = f.dur || 1.6;
      const card = el('div', 'flash-card', c.root);
      const dir = i % 2 ? -1 : 1;
      const jw = f.inteira ? Math.round(lado * 0.82) : lado, jh = f.inteira ? Math.round(lado * 1.15) : lado;
      css(card, { width: jw + 28 + 'px', left: (c.port ? ST.w - jw - 80 : ST.w - jw - 160) + 'px', top: (c.port ? 770 - (f.inteira ? 30 : 0) : 200) + 'px' });  // entre o título e a legenda, sem cobrir o texto
      const jan = el('div', 'flash-janela' + (f.inteira ? ' inteira' : ''), card); css(jan, { width: jw + 'px', height: jh + 'px' });
      if (f.inteira) css(jan, { background: f.fundo || '#ffffff' });
      const im = el('img', '', jan); im.src = f.src; im.alt = '';
      if (f.rotulo) { const cb = el('div', 'flash-carimbo', jan); cb.textContent = f.rotulo; }
      const leg = el('div', 'flash-legenda', card); leg.textContent = f.legenda || 'FOTO REAL';
      if (f.credito) { const cr = el('div', 'flash-credito', card); cr.textContent = f.credito; }
      c.tl.fromTo(card, { autoAlpha: 0, x: dir * 220, rotation: dir * 14, scale: 0.8 }, { autoAlpha: 1, x: 0, rotation: dir * 4, scale: 1, duration: 0.45, ease: 'back.out(1.6)' }, at);
      const cbEl = card.querySelector('.flash-carimbo');
      if (cbEl) c.tl.fromTo(cbEl, { autoAlpha: 0, scale: 2.2 }, { autoAlpha: 1, scale: 1, duration: 0.25, ease: 'power4.in' }, at + 0.45);
      c.tl.to(card, { autoAlpha: 0, x: -dir * 260, rotation: -dir * 10, duration: 0.35, ease: 'power2.in' }, at + fica);
    });
  }

  T.diagrama = function (c, p) {
    caixaCheia(c);
    const W = c.cw, Hh = c.ch, NS = 'http://www.w3.org/2000/svg';
    const painel = el('div', 'diag-painel', c.box); css(painel, { width: W + 'px', height: Hh + 'px' });
    let ttl = null;
    if (p.title) { ttl = el('div', 'h2 chk', painel); ttl.textContent = p.title; css(ttl, { width: (W - 60) + 'px', textAlign: 'center', margin: '26px auto 0' }); fit(ttl, c.port ? 58 : 54, 30, W - 60, 130); }
    const th = ttl ? ttl.getBoundingClientRect().height + 30 : 20;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 1000 1000'); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    css(svg, { position: 'absolute', left: '20px', top: th + 'px', width: (W - 40) + 'px', height: (Hh - th - 20) + 'px', overflow: 'visible' }); painel.appendChild(svg);
    const ACCc = getAcc(), ACC2c = (ST.theme && ST.theme.accent2) || '#3dff9a', BR = '#c9d2df', DIM = '#56606f', OK = '#3dff9a', RUIM = '#ff4d4d';
    const itens = [];  // [elemento, instante, tipo]
    function add(tag, at, attrs, t0, kind) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.appendChild(e); itens.push([e, t0 || 0, kind || (tag === 'text' ? 'fade' : 'draw')]); return e; }
    const L = (x1, y1, x2, y2, cor, w, t0) => add('path', 0, { d: `M${x1} ${y1}L${x2} ${y2}`, stroke: cor || BR, 'stroke-width': w || 6, fill: 'none', 'stroke-linecap': 'round' }, t0);
    const Pth = (d, cor, w, t0) => add('path', 0, { d, stroke: cor || BR, 'stroke-width': w || 6, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, t0);
    const Rr = (x, y, w, h, cor, t0, fill) => add('rect', 0, { x, y, width: w, height: h, rx: 16, stroke: cor || BR, 'stroke-width': 5, fill: fill || 'rgba(255,255,255,.03)' }, t0);
    const Tx = (s, x, y, t0, o) => { o = o || {}; const e = add('text', 0, { x, y, fill: o.cor || '#e8ecf2', 'font-size': Math.round((o.tam || 34) * 1.35), 'font-weight': o.peso || 800, 'text-anchor': o.al || 'middle', 'font-family': o.mono ? 'DejaVu Sans Mono, monospace' : 'Figtree, sans-serif' }, t0, 'fade'); e.textContent = s; return e; };
    const Tag = (s, x, y, cor, t0) => { const w = s.length * 25 + 40; add('rect', 0, { x: x - w / 2, y: y - 38, width: w, height: 58, rx: 14, fill: cor }, t0, 'pop'); Tx(s, x, y + 2, t0, { cor: '#0b0d12', tam: 28, peso: 900, mono: true }); };
    const pulsos = [];  // luz percorrendo um caminho (lista de pontos)
    const Luz = (pts, t0, cor, r, atraso) => pulsos.push({ pts, t0, cor: cor || ACC2c, r: r || 12, atraso: atraso || 0 });
    const tipo = p.tipo;
    if (tipo === 'dio') {
      // OLT -> cordão -> adaptador do DIO -> pigtail -> fusão na bandeja -> cabo da rua
      Rr(30, 140, 220, 150, ACCc, 0.2); Tx('OLT', 140, 205, 0.3, { tam: 40 }); Tx('PON 3', 140, 252, 0.35, { tam: 26, mono: true, cor: BR });
      Rr(330, 60, 600, 420, BR, 0.5); Tx('DIO (rack 19")', 630, 108, 0.6, { tam: 32, cor: BR });
      for (let i = 0; i < 12; i++) add('rect', 0, { x: 370 + (i % 6) * 48, y: 150 + Math.floor(i / 6) * 60, width: 34, height: 40, rx: 6, fill: i === 2 ? '#2fae5b' : 'rgba(47,174,91,.35)', stroke: 'none' }, 0.7 + i * 0.03, 'pop');
      Pth('M250 215 C300 215 320 172 386 172', '#f2c230', 9, 0.9);                         // cordão da OLT
      Pth('M402 172 C520 172 560 330 700 330', '#f2c230', 6, 1.4);                          // pigtail (atrás do painel)
      Rr(690, 290, 200, 90, ACC2c, 1.6); Tx('bandeja', 790, 330, 1.7, { tam: 26 }); Tx('fusão', 790, 362, 1.75, { tam: 24, cor: OK });
      Pth('M890 335 C940 335 960 420 960 560', '#2b2f36', 16, 2.0); Tx('cabo para a rua', 960, 600, 2.1, { tam: 26, cor: BR, al: 'end' });
      Tag('conector −0,5 dB', 394, 120, '#ffb020', 2.3); Tag('emenda −0,1 dB', 790, 440, ACC2c, 2.6);
      Tx('Cada encaixe no caminho cobra potência', 500, 760, 2.9, { tam: 34 }); Tx('cordão + pigtail = 2 conectores ≈ −1,0 dB', 500, 815, 3.1, { tam: 28, mono: true, cor: '#ffb020' });
      Luz([[250, 215], [386, 172], [402, 172], [700, 330], [890, 335], [960, 560]], 1.2);
    } else if (tipo === 'ceo') {
      // corte da CEO: cabo entra por baixo, bandejas empilhadas, emendas, splitter e saídas
      Pth('M330 960 L330 180 Q330 60 500 60 Q670 60 670 180 L670 960', BR, 6, 0.1); Tx('CEO (caixa de emenda)', 500, 30, 0.2, { tam: 30, cor: BR });
      const bandejas = [[360, 150], [360, 330], [360, 510], [360, 690]];
      bandejas.forEach(([x, y], k) => { Rr(x, y, 280, 140, k === 1 ? ACC2c : DIM, 0.4 + k * 0.25); });
      // bandeja 2 em destaque: folga acomodada, emendas e splitter
      add('ellipse', 0, { cx: 430, cy: 400, rx: 50, ry: 38, stroke: '#f2c230', 'stroke-width': 4, fill: 'none' }, 1.5);
      add('ellipse', 0, { cx: 430, cy: 400, rx: 36, ry: 26, stroke: '#f2c230', 'stroke-width': 4, fill: 'none' }, 1.6);
      for (let i = 0; i < 3; i++) add('rect', 0, { x: 500, y: 360 + i * 26, width: 60, height: 14, rx: 6, fill: '#cfefff' }, 1.8 + i * 0.1, 'pop');
      Rr(575, 365, 50, 70, ACCc, 2.1, 'rgba(25,195,255,.25)'); Tx('1:8', 600, 408, 2.2, { tam: 22, mono: true });
      Pth('M500 980 L500 880 C500 820 420 470 430 440', '#2b2f36', 12, 0.3); Tx('cabo alimentador', 500, 1000, 0.4, { tam: 24, cor: BR });
      for (let i = 0; i < 4; i++) Pth(`M670 ${380 + i * 10} C760 ${380 + i * 10} 800 ${600 + i * 60} 880 ${600 + i * 60}`, '#f2c230', 4, 2.4 + i * 0.08);
      Tx('para as CTOs', 880, 860, 2.8, { tam: 24, cor: BR, al: 'end' });
      Tag('bandejas', 210, 260, DIM === DIM ? '#7fdcff' : DIM, 2.9); L(270, 250, 355, 220, '#7fdcff', 3, 2.9);
      Tag('folga acomodada', 190, 420, '#f2c230', 3.2); L(290, 410, 380, 400, '#f2c230', 3, 3.2);
      Tag('emendas', 820, 300, '#cfefff', 3.5); L(760, 305, 565, 370, '#cfefff', 3, 3.5);
      Tag('splitter 1:8', 820, 470, ACCc, 3.8); L(730, 470, 628, 410, ACCc, 3, 3.8);
      Luz([[500, 980], [500, 880], [430, 440], [600, 400], [670, 400], [880, 640]], 2.2);
    } else if (tipo === 'splitter') {
      // árvore 1 -> 2 -> 4 -> 8: a cada divisão a luz cai pela metade (−3 dB) e o chip soma perdas
      const X = [120, 380, 620, 860], ys = n => Array.from({ length: n }, (_, i) => 500 + (i - (n - 1) / 2) * (760 / Math.max(1, n)));
      Tx('entrada', 120, 450, 0.2, { tam: 28, cor: BR }); add('circle', 0, { cx: 120, cy: 500, r: 22, fill: ACC2c }, 0.2, 'pop');
      [1, 2, 4].forEach((n, k) => { const a = ys(n), b = ys(n * 2); a.forEach((y, i) => { [b[i * 2], b[i * 2 + 1]].forEach(y2 => Pth(`M${X[k]} ${y} C${X[k] + 120} ${y} ${X[k + 1] - 120} ${y2} ${X[k + 1]} ${y2}`, ACCc, 7 - k * 1.5, 0.5 + k * 0.6)); }); });
      ys(8).forEach((y, i) => { add('circle', 0, { cx: 860, cy: y, r: 12, fill: ACC2c, opacity: 0.55 }, 2.4 + i * 0.05, 'pop'); });
      Tag('1:2  −3,5 dB', 380, 140, '#7fdcff', 1.0); Tag('1:4  −7,2 dB', 620, 100, '#7fdcff', 1.6); Tag('1:8  −10,5 dB', 860, 60, ACC2c, 2.2);
      Tx('cada saída leva 1/8 da luz (−9 dB)', 500, 930, 2.8, { tam: 30 }); Tx('+ perdas do chip ≈ −10,5 dB', 500, 980, 3.0, { tam: 28, mono: true, cor: '#ffb020' });
      [[[120, 500], [380, 405], [620, 357], [860, 333]], [[120, 500], [380, 595], [620, 643], [860, 857]]].forEach((pts, k) => Luz(pts, 1.0 + k * 0.4, ACC2c, 14));
    } else if (tipo === 'cto') {
      Rr(250, 120, 500, 560, BR, 0.1); Tx('CTO (no poste)', 500, 95, 0.2, { tam: 30, cor: BR });
      Pth('M500 0 L500 160', '#2b2f36', 12, 0.3); Tx('da CEO', 540, 40, 0.35, { tam: 24, cor: BR, al: 'start' });
      Rr(420, 200, 160, 110, ACCc, 0.6, 'rgba(25,195,255,.2)'); Tx('splitter 1:8', 500, 265, 0.7, { tam: 26 });
      for (let i = 0; i < 8; i++) { const x = 290 + i * 60; Pth(`M500 310 C500 400 ${x + 20} 420 ${x + 20} 520`, '#f2c230', 3, 1.0 + i * 0.05); add('rect', 0, { x, y: 520, width: 40, height: 60, rx: 6, fill: '#2fae5b' }, 1.3 + i * 0.05, 'pop'); }
      Tx('8 portas SC/APC', 500, 640, 1.8, { tam: 28 });
      [[310, 820, 'cliente 1'], [500, 860, 'cliente 2'], [690, 820, 'cliente 3']].forEach(([x, y, n], k) => { Pth(`M${290 + 20 + k * 180} 580 C${x} 680 ${x} 720 ${x} ${y - 40}`, '#1b1f26', 9, 2.1 + k * 0.15); Tx('⌂ ' + n, x, y + 10, 2.3 + k * 0.15, { tam: 28 }); });
      Tag('drop', 820, 720, '#f2c230', 2.6); Tag('−10,5 dB (1:8)', 820, 255, ACC2c, 2.9); Tag('conector −0,5 dB', 180, 550, '#ffb020', 3.1);
      Luz([[500, 0], [500, 160], [500, 310], [330, 520], [310, 780]], 1.6);
    }
    else if (tipo === 'olt128') {
      // uma fibra da OLT -> splitter 1:8 (CEO) -> oito 1:16 (CTOs) -> 128 casas que acendem
      Rr(20, 440, 150, 120, ACCc, 0.1); Tx('OLT', 95, 512, 0.15, { tam: 34, peso: 900 });
      Pth('M170 500 L285 500', ACC2c, 10, 0.3); Tx('1 fibra', 228, 470, 0.35, { tam: 24, cor: ACC2c });
      add('circle', 0, { cx: 300, cy: 500, r: 22, fill: ACCc }, 0.5, 'pop'); Tx('1:8', 300, 560, 0.55, { tam: 26, peso: 900 }); Tx('CEO', 300, 595, 0.55, { tam: 22, cor: BR });
      const ys = Array.from({ length: 8 }, (_, i) => 95 + i * 117);
      ys.forEach((y, i) => { Pth(`M322 500 C380 500 400 ${y} 455 ${y}`, '#f2c230', 4, 0.7 + i * 0.05);
        add('circle', 0, { cx: 468, cy: y, r: 13, fill: '#ffb020' }, 0.95 + i * 0.05, 'pop'); });
      Tx('1:16', 468, 40, 1.0, { tam: 24, peso: 900, cor: '#ffb020' }); Tx('CTOs', 468, 1000, 1.0, { tam: 22, cor: BR });
      const casa = (x, y, t) => add('path', 0, { d: `M${x - 9} ${y + 8} L${x - 9} ${y - 2} L${x} ${y - 10} L${x + 9} ${y - 2} L${x + 9} ${y + 8} Z`, fill: ACC2c, stroke: 'none' }, t, 'pop');
      ys.forEach((y, i) => { for (let k = 0; k < 16; k++) { const col = k % 8, lin = Math.floor(k / 8), x = 545 + col * 55, yy = y - 22 + lin * 44;
        Pth(`M481 ${y} C510 ${y} 515 ${yy} ${x - 14} ${yy}`, 'rgba(242,194,48,.45)', 1.5, 1.3 + i * 0.08); casa(x, yy, 1.6 + i * 0.12 + k * 0.012); } });
      const cont = Tx('0', 905, 1000, 1.5, { tam: 40, peso: 900, cor: ACC2c, al: 'end' });
      const obj = { v: 0 }; c.tl.to(obj, { v: 128, duration: 1.4, ease: 'power1.out', onUpdate: () => { cont.textContent = Math.round(obj.v) + ' casas'; } }, 0.35 + 1.6 * Math.min(1, Math.max(0.55, (c.d - 1.2) / 4)));
      Luz([[170, 500], [300, 500], [455, 95 + 3 * 117], [468, 95 + 3 * 117], [740, 95 + 3 * 117]], 0.4, ACC2c, 13);
    } else if (tipo === 'potencia_arvore') {
      // potência em cada nível com +3 dBm na entrada (1 -> 2 -> 4 -> 8)
      const X = [110, 370, 610, 860], ys = n => Array.from({ length: n }, (_, i) => 520 + (i - (n - 1) / 2) * (720 / Math.max(1, n)));
      Tx('entrada', 110, 455, 0.2, { tam: 26, cor: BR }); Tag('+3,0 dBm', 110, 600, ACC2c, 0.3); add('circle', 0, { cx: 110, cy: 520, r: 24, fill: ACC2c }, 0.2, 'pop');
      [1, 2, 4].forEach((n, k) => { const a = ys(n), b = ys(n * 2); a.forEach((y, i) => { [b[i * 2], b[i * 2 + 1]].forEach(y2 => Pth(`M${X[k]} ${y} C${X[k] + 110} ${y} ${X[k + 1] - 110} ${y2} ${X[k + 1]} ${y2}`, ACCc, 8 - k * 2, 0.5 + k * 0.7)); }); });
      [[370, '−0,5 dBm', 1.1], [610, '−4,2 dBm', 1.8], [860, '−7,5 dBm', 2.5]].forEach(([x, s, t]) => Tag(s, x, 110, x === 860 ? '#ffb020' : '#7fdcff', t));
      ys(8).forEach((y, i) => add('circle', 0, { cx: 860, cy: y, r: 13, fill: ACC2c, opacity: 0.5 }, 2.5 + i * 0.05, 'pop'));
      Tx('cada saída do 1:8 recebe ~1/8 da luz', 500, 950, 2.9, { tam: 30 });
      Luz([[110, 520], [370, 340], [610, 430], [860, 475]], 1.0, ACC2c, 14);
    } else if (tipo === 'formula') {
      Tx('Perda ideal = 10 × log₁₀(N)', 500, 110, 0.2, { tam: 46, peso: 900, cor: '#fff' });
      Tx('N = número de saídas', 500, 175, 0.5, { tam: 28, cor: BR });
      const linhas = [['1:2', '3,0', '3,5'], ['1:4', '6,0', '7,2'], ['1:8', '9,0', '10,5'], ['1:16', '12,0', '13,8'], ['1:32', '15,0', '17,1'], ['1:64', '18,1', '20,5']];
      Tx('divisão', 200, 290, 0.8, { tam: 26, cor: BR }); Tx('ideal', 520, 290, 0.8, { tam: 26, cor: '#7fdcff' }); Tx('real (com o chip)', 800, 290, 0.8, { tam: 26, cor: '#ffb020' });
      linhas.forEach(([n, i, r], k) => { const y = 370 + k * 95, t = 1.0 + k * 0.25;
        add('rect', 0, { x: 60, y: y - 50, width: 880, height: 80, rx: 14, fill: k === 2 ? 'rgba(61,255,154,.12)' : 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        Tx(n, 200, y, t, { tam: 34, peso: 900 }); Tx(i + ' dB', 520, y, t + 0.1, { tam: 32, mono: true, cor: '#7fdcff' }); Tx(r + ' dB', 800, y, t + 0.2, { tam: 32, mono: true, cor: '#ffb020' }); });
      Tx('o chip soma de 0,5 a 2,5 dB de perda extra', 500, 960, 2.8, { tam: 28, cor: BR });
    } else if (tipo === 'balanceado') {
      // 50/50 (balanceado) x 10/90 (desbalanceado)
      [[250, 'BALANCEADO 50/50', [['50%', '−3,5 dB', 'saída 1'], ['50%', '−3,5 dB', 'saída 2']], ACCc], [750, 'DESBALANCEADO 10/90', [['90%', '−0,5 dB', 'segue na rede'], ['10%', '−10,5 dB', 'derivação']], '#ffb020']].forEach(([cx, nome, saidas, cor], k) => {
        const t = 0.2 + k * 1.4;
        Tx(nome, cx, 120, t, { tam: 28, peso: 900, cor });
        add('circle', 0, { cx, cy: 260, r: 22, fill: ACC2c }, t + 0.1, 'pop');
        saidas.forEach(([pc, db, rot], i) => { const x2 = cx + (i ? 140 : -140), w = k ? (i ? 3 : 12) : 8;
          Pth(`M${cx} 260 C${cx} 420 ${x2} 460 ${x2} 640`, cor, w, t + 0.3 + i * 0.2);
          Tag(pc, x2, 700, cor, t + 0.6 + i * 0.2); Tx(db, x2, 790, t + 0.7 + i * 0.2, { tam: 30, mono: true }); Tx(rot, x2, 850, t + 0.8 + i * 0.2, { tam: 24, cor: BR }); });
        Luz([[cx, 260], [cx, 420], [cx + (k ? -140 : -140), 640]], t + 0.4, ACC2c, 13);
      });
      Tx('o 10/90 alimenta várias caixas ao longo da rua (rede linear)', 500, 960, 3.2, { tam: 26, cor: BR });
    } else if (tipo === 'cascata') {
      // centralizado 1:32 x distribuído 1:4 + 1:8
      const bloco = (y, rot, t, cor) => { Rr(380, y - 50, 240, 100, cor, t, 'rgba(25,195,255,.15)'); Tx(rot, 500, y + 12, t + 0.1, { tam: 30, peso: 900 }); };
      Tx('CENTRALIZADO', 500, 70, 0.2, { tam: 30, peso: 900, cor: ACCc });
      Pth('M120 200 L380 200', '#f2c230', 7, 0.3); Tx('OLT', 90, 210, 0.3, { tam: 26, al: 'end' }); bloco(200, '1:32', 0.5, ACCc);
      for (let i = 0; i < 6; i++) Pth(`M620 200 C700 200 760 ${120 + i * 32} 900 ${120 + i * 32}`, '#f2c230', 3, 0.8 + i * 0.05);
      Tag('−17,1 dB', 500, 310, ACCc, 1.1);
      Tx('DISTRIBUÍDO', 500, 470, 1.6, { tam: 30, peso: 900, cor: '#ffb020' });
      Pth('M120 600 L250 600', '#f2c230', 7, 1.7); Tx('OLT', 90, 610, 1.7, { tam: 26, al: 'end' });
      Rr(250, 550, 170, 100, '#ffb020', 1.9, 'rgba(255,176,32,.15)'); Tx('1:4', 335, 612, 2.0, { tam: 30, peso: 900 }); Tx('CEO', 335, 690, 2.0, { tam: 22, cor: BR });
      [520, 600, 680, 760].forEach((y, i) => { Pth(`M420 600 C480 600 500 ${y} 580 ${y}`, '#f2c230', 4, 2.2 + i * 0.05); });
      Rr(580, 720, 170, 80, '#ffb020', 2.5, 'rgba(255,176,32,.15)'); Tx('1:8', 665, 772, 2.6, { tam: 28, peso: 900 }); Tx('CTO', 665, 830, 2.6, { tam: 22, cor: BR });
      for (let i = 0; i < 4; i++) Pth(`M750 760 C800 760 820 ${700 + i * 30} 900 ${700 + i * 30}`, '#f2c230', 3, 2.8 + i * 0.05);
      Tag('−7,2 − 10,5 = −17,7 dB', 500, 900, '#ffb020', 3.1);
      Luz([[120, 200], [380, 200], [620, 200], [900, 152]], 0.9, ACC2c, 12); Luz([[120, 600], [250, 600], [420, 600], [580, 760], [750, 760], [900, 730]], 2.4, ACC2c, 12);
    } else if (tipo === 'plc_fbt') {
      const linhas = [['construção', 'chip de vidro', 'fibras fundidas'], ['divisões', 'até 1:64', 'melhor até 1:4'], ['comprimento de onda', 'estável', 'varia'], ['temperatura', 'estável', 'sensível'], ['preço', 'maior', 'menor']];
      Tx('PLC', 600, 110, 0.2, { tam: 44, peso: 900, cor: ACC2c }); Tx('FBT', 860, 110, 0.4, { tam: 44, peso: 900, cor: '#ffb020' });
      linhas.forEach(([a, b, d], k) => { const y = 230 + k * 140, t = 0.7 + k * 0.4;
        add('rect', 0, { x: 40, y: y - 55, width: 920, height: 110, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        Tx(a, 70, y + 10, t, { tam: 30, al: 'start', cor: BR }); Tx(b, 600, y + 10, t + 0.1, { tam: 30, peso: 900 }); Tx(d, 860, y + 10, t + 0.2, { tam: 30, peso: 900 }); });
      Tx('rede GPON com 1:8 e 1:16 → PLC', 500, 960, 2.9, { tam: 30, cor: ACC2c });
    } else if (tipo === 'polimento') {
      // perfil das pontas: UPC (reta com leve domo) x APC (plano a 8°)
      const VERDE = '#2fae5b', AZUL = '#3d8bff';
      [[250, 'UPC', AZUL, 'M120 760 L120 330 Q250 300 380 330 L380 760', 'reta + leve domo', 0.2], [750, 'APC', VERDE, 'M620 760 L620 360 L880 323 L880 760', 'ângulo de 8°', 1.4]].forEach(([cx, nome, cor, d, sub, t]) => {
        Tx(nome, cx, 120, t, { tam: 54, peso: 900, cor });
        Pth(d, BR, 7, t + 0.2); add('path', 0, { d: d + ' Z', fill: 'rgba(241,239,232,.10)', stroke: 'none' }, t + 0.3, 'pop');
        L(cx, 780, cx, 300, ACC2c, 5, t + 0.5); Tx('núcleo', cx, 830, t + 0.6, { tam: 24, cor: ACC2c });
        Tag(sub, cx, 230, cor, t + 0.8);
      });
      Pth('M880 323 L960 323', DIM, 3, 2.0); Pth('M940 323 A 60 60 0 0 1 938 315', '#ffb020', 4, 2.1); Tx('8°', 960, 300, 2.2, { tam: 34, peso: 900, cor: '#ffb020', al: 'start' });
      Tx('ferrolho de cerâmica · fibra no centro', 500, 940, 2.6, { tam: 28, cor: BR });
    } else if (tipo === 'reflexao') {
      // corte das duas conexões: UPC (reflexo volta pelo núcleo) x APC (reflexo vai para a casca)
      const VERDE = '#2fae5b', AZUL = '#3d8bff', RET = '#ff5a3c';
      [[260, 'UPC', AZUL, 0, 0.2], [700, 'APC', VERDE, 1, 1.6]].forEach(([y, nome, cor, ang, t]) => {
        Tx(nome, 60, y - 110, t, { tam: 40, peso: 900, cor, al: 'start' });
        add('rect', 0, { x: 60, y: y - 70, width: 880, height: 140, rx: 20, fill: 'rgba(159,214,255,.08)', stroke: '#9fd6ff', 'stroke-width': 3 }, t, 'pop');
        L(60, y, 940, y, ACC2c, 10, t + 0.1);
        if (ang) L(484, y + 70, 516, y - 70, BR, 5, t + 0.3); else L(500, y + 70, 500, y - 70, BR, 5, t + 0.3);
        if (ang) { Pth(`M500 ${y} L250 ${y - 66} L150 ${y - 140}`, RET, 6, t + 0.8); Tag('reflexo sai pela casca', 520, y + 130, RET, t + 1.0); }
        else { Pth(`M500 ${y + 18} L80 ${y + 18}`, RET, 6, t + 0.8); Tag('reflexo volta ao laser', 520, y + 130, RET, t + 1.0); }
      });
      Luz([[60, 260], [500, 260]], 0.4, ACC2c, 13); Luz([[500, 278], [80, 278]], 1.0, RET, 11);
      Luz([[60, 700], [500, 700]], 1.8, ACC2c, 13); Luz([[500, 700], [250, 634], [150, 560]], 2.4, RET, 11);
      Tx('o ângulo de 8° desvia o reflexo do núcleo', 500, 960, 3.0, { tam: 28, cor: BR });
    } else if (tipo === 'mistura') {
      // APC encaixado num UPC: vão de ar em cunha e as consequências
      const VERDE = '#2fae5b', AZUL = '#3d8bff';
      Rr(60, 160, 380, 220, VERDE, 0.2, 'rgba(47,174,91,.15)'); Tx('APC', 250, 285, 0.3, { tam: 40, peso: 900 });
      Rr(560, 160, 380, 220, AZUL, 0.5, 'rgba(61,139,255,.15)'); Tx('UPC', 750, 285, 0.6, { tam: 40, peso: 900 });
      Pth('M440 160 L470 380', BR, 6, 0.8); add('path', 0, { d: 'M470 160 L560 160 L560 380 L470 380 Z', fill: 'rgba(255,77,77,.25)', stroke: 'none' }, 1.0, 'pop');
      Tag('vão de ar', 510, 110, RUIM, 1.2);
      L(60, 270, 940, 270, ACC2c, 8, 0.9);
      [['perda > 3 dB', 1.8], ['mais reflexo', 2.3], ['ponta marcada', 2.8]].forEach(([s, t], i) => { Tag(s, 500, 520 + i * 120, i ? '#ffb020' : RUIM, t); });
      Tx('cordão trocado = cliente sem sinal', 500, 940, 3.3, { tam: 32, peso: 900, cor: RUIM });
      Luz([[60, 270], [460, 270]], 1.2, ACC2c, 13);
    } else if (tipo === 'apc_upc') {
      const linhas = [['cor do corpo', 'verde', 'azul'], ['polimento', '8° (ângulo)', 'reto'], ['perda de retorno', '≥ 60 dB', '≥ 50 dB'], ['perda de inserção', '≤ 0,5 dB', '≤ 0,5 dB'], ['onde usar', 'GPON / FTTH', 'equipamentos UPC']];
      Tx('APC', 600, 110, 0.2, { tam: 44, peso: 900, cor: '#2fae5b' }); Tx('UPC', 860, 110, 0.4, { tam: 44, peso: 900, cor: '#3d8bff' });
      linhas.forEach(([a, b, d], k) => { const y = 230 + k * 140, t = 0.7 + k * 0.4;
        add('rect', 0, { x: 40, y: y - 55, width: 920, height: 110, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        Tx(a, 70, y + 10, t, { tam: 30, al: 'start', cor: BR }); Tx(b, 600, y + 10, t + 0.1, { tam: 30, peso: 900 }); Tx(d, 860, y + 10, t + 0.2, { tam: 30, peso: 900 }); });
      Tx('nunca encaixe verde no azul', 500, 960, 2.9, { tam: 30, cor: RUIM });
    } else if (tipo === 'reflexao_total') {
      // #05: de raspão a luz reflete na fronteira núcleo/casca; de frente (passou do ângulo limite) ela atravessa
      const CAS = '#9fd6ff';
      [[150, 'de raspão: volta', OK, 0.2], [600, 'de frente: escapa', RUIM, 1.7]].forEach(([y0, tag, cor, t]) => {
        add('rect', 0, { x: 40, y: y0, width: 920, height: 260, rx: 24, fill: 'rgba(159,214,255,.07)', stroke: CAS, 'stroke-width': 3 }, t, 'pop');
        add('rect', 0, { x: 40, y: y0 + 85, width: 920, height: 90, fill: 'rgba(61,255,154,.10)', stroke: 'none' }, t + 0.1, 'pop');
        L(40, y0 + 85, 960, y0 + 85, DIM, 3, t + 0.2); L(40, y0 + 175, 960, y0 + 175, DIM, 3, t + 0.2);
        Tx('casca', 900, y0 + 50, t + 0.3, { tam: 22, cor: CAS, al: 'end' }); Tx('núcleo', 900, y0 + 140, t + 0.3, { tam: 22, cor: ACC2c, al: 'end' });
        Tag(tag, 500, y0 + 330, cor, t + 1.0);
      });
      const zig = [[40, 230], [210, 238], [370, 322], [530, 238], [690, 322], [840, 250]];
      Pth('M' + zig.map(p => p.join(' ')).join(' L'), ACC2c, 6, 0.6); Luz(zig, 0.6, ACC2c, 13);
      const sai = [[40, 700], [190, 760], [270, 640], [300, 578]];
      Pth('M' + sai.slice(0, 2).map(p => p.join(' ')).join(' L'), ACC2c, 6, 2.1); Pth('M190 760 L270 640 L300 578', RUIM, 6, 2.4); Luz(sai, 2.1, RUIM, 13);
      Pth('M190 760 L190 680', DIM, 3, 2.6); Tx('ângulo limite', 210, 670, 2.7, { tam: 24, cor: '#ffb020', al: 'start' });
    } else if (tipo === 'macro_micro') {
      // #05: macro (curva visível) em cima, micro (pressão, ondinhas escondidas) embaixo
      Tx('MACRO', 70, 140, 0.2, { tam: 46, peso: 900, cor: ACC2c, al: 'start' }); Tx('curva visível', 930, 140, 0.3, { tam: 26, cor: BR, al: 'end' });
      Pth('M70 230 L520 230 A 95 95 0 0 1 520 420 L70 420', '#f2c230', 14, 0.4);
      [[-0.9, 0], [-0.45, 1], [0, 2], [0.45, 3], [0.9, 4]].forEach(([a, i]) => { const x0 = 520 + 105 * Math.cos(a), y0 = 325 + 105 * Math.sin(a); L(x0, y0, x0 + 70 * Math.cos(a), y0 + 70 * Math.sin(a), RUIM, 5, 0.9 + i * 0.08); });
      Tag('cordão dobrado', 820, 260, '#ffb020', 1.2); Tag('drop na quina', 820, 390, '#ffb020', 1.4);
      Tx('MICRO', 70, 560, 1.8, { tam: 46, peso: 900, cor: ACC2c, al: 'start' }); Tx('pequena e escondida', 930, 560, 1.9, { tam: 26, cor: BR, al: 'end' });
      add('rect', 0, { x: 70, y: 640, width: 860, height: 100, rx: 50, fill: 'rgba(20,24,30,.8)', stroke: DIM, 'stroke-width': 3 }, 2.0, 'pop');
      let d = 'M90 690'; for (let x = 90; x <= 910; x += 10) { const w = Math.exp(-Math.pow((x - 330) / 70, 2)) + Math.exp(-Math.pow((x - 690) / 60, 2)); d += ` L${x} ${(690 + 16 * w * Math.sin(x / 6)).toFixed(1)}`; }
      Pth(d, ACC2c, 5, 2.2);
      Rr(305, 615, 50, 150, '#f2f2ee', 2.5, 'rgba(242,242,238,.25)'); Pth('M640 760 L640 625 L740 625 L740 760', '#d9dde2', 7, 2.6);
      Tag('abraçadeira', 330, 840, RUIM, 2.8); Tag('grampo', 690, 840, RUIM, 3.0); Tx('cabo esmagado também', 500, 960, 3.2, { tam: 28, cor: BR });
    } else if (tipo === 'perda_onda') {
      // #05: na MESMA curva a perda cresce com o comprimento de onda (barras qualitativas, sem dB inventado)
      const linhas = [['1310 nm', 'upload', 0.18, OK], ['1490 nm', 'download', 0.55, '#ffb020'], ['1550 nm', '', 1.0, RUIM]];
      linhas.forEach(([nm, papel, f, cor], k) => { const y = 230 + k * 210, t = 0.3 + k * 0.6;
        Tx(nm, 60, y, t, { tam: 40, peso: 900, al: 'start' }); if (papel) Tx(papel, 60, y + 52, t + 0.1, { tam: 24, cor: BR, al: 'start' });
        add('rect', 0, { x: 330, y: y - 45, width: 610, height: 70, rx: 14, fill: 'rgba(255,255,255,.05)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 330, y: y - 45, width: Math.round(610 * f), height: 70, rx: 14, fill: cor, stroke: 'none' }, t + 0.3, 'pop'); });
      Tx('perda na mesma curva →', 635, 890, 2.3, { tam: 26, cor: BR }); Tx('onda maior = luz menos presa ao núcleo', 500, 960, 2.6, { tam: 28, cor: ACC2c });
    } else if (tipo === 'dois_lambdas') {
      // #05: medir nas duas janelas; perda bem maior em 1550 nm denuncia a curva (valores de exemplo)
      [[160, '1310 nm', '0,3 dB', OK, 0.3], [420, '1550 nm', '1,8 dB', RUIM, 1.0]].forEach(([y, nm, v, cor, t]) => {
        Rr(60, y, 880, 200, cor, t, 'rgba(255,255,255,.04)');
        Tx(nm, 110, y + 120, t + 0.1, { tam: 44, peso: 900, al: 'start' }); Tx('perda', 600, y + 85, t + 0.2, { tam: 24, cor: BR }); Tx(v, 600, y + 150, t + 0.3, { tam: 56, peso: 900, cor, mono: true });
      });
      Tag('1550 ≫ 1310 = curva', 500, 740, '#ffb020', 2.0);
      Tx('emenda e conector perdem quase igual nas duas', 500, 860, 2.5, { tam: 25, cor: BR }); Tx('valores de exemplo', 500, 950, 2.7, { tam: 22, cor: DIM });
    } else if (tipo === 'raio_minimo') {
      // #05: círculos em escala (30 mm, 10 mm, 7,5 mm de raio) e a lata de referência
      const cx = 330, cy = 520, esc = 8.2;
      [[30, 'fibra comum · G.652', '≈ 30 mm', BR, 0.3], [10, 'drop · G.657.A1', '10 mm', ACC2c, 1.3], [7.5, 'drop · G.657.A2', '7,5 mm', OK, 2.0]].forEach(([r, nome, v, cor, t], k) => {
        add('circle', 0, { cx, cy, r: r * esc, fill: 'none', stroke: cor, 'stroke-width': 5, 'stroke-dasharray': k ? '0' : '14 10' }, t);
        L(cx, cy, cx + r * esc * 0.71, cy - r * esc * 0.71, cor, 3, t + 0.2);
        Tx(v, 760, 300 + k * 200, t + 0.2, { tam: 44, peso: 900, cor }); Tx(nome, 760, 350 + k * 200, t + 0.3, { tam: 22, cor: BR });
      });
      Tx('lata ≈ 33 mm de raio', 330, 840, 2.6, { tam: 26, cor: '#ffb020' }); Tx('raio = do centro até a fibra', 500, 950, 2.8, { tam: 26, cor: DIM });
    } else if (tipo === 'lambda_certo') {
      // #06: o medidor é calibrado por comprimento de onda; a luz de 1490 lida com o medidor em 1310 sai errada
      [[150, 'medidor em 1490 nm', '-18,4 dBm', 'leitura certa', OK, 0.3], [520, 'medidor em 1310 nm', '-19,3 dBm', 'leitura errada', RUIM, 1.4]].forEach(([y, ttl2, v, tag, cor, t]) => {
        Rr(60, y, 880, 280, cor, t, 'rgba(255,255,255,.04)');
        Tx('luz de 1490 nm chegando', 100, y + 60, t + 0.1, { tam: 24, cor: BR, al: 'start' }); Tx(ttl2, 100, y + 120, t + 0.15, { tam: 34, peso: 900, al: 'start' });
        Tx(v, 900, y + 190, t + 0.3, { tam: 56, peso: 900, cor, mono: true, al: 'end' }); Tag(tag, 260, y + 220, cor, t + 0.5);
      });
      Luz([[60, 290], [940, 290]], 0.4, ACC2c, 12);
      Tx('ajuste o λ antes de medir', 500, 930, 2.4, { tam: 30, cor: '#ffb020' }); Tx('valores de exemplo', 500, 990, 2.6, { tam: 20, cor: DIM });
    } else if (tipo === 'regua_dbm') {
      // #06: faixas de potência recebida na ONU (GPON): satura > -8, bom -8 a -25 (ideal -15 a -24), atenção -25 a -27, crítico < -27
      const X0 = 80, X1 = 920, v2x = v => X0 + (X1 - X0) * (-v - 4) / 28;   // escala de -4 a -32 dBm
      const faixas = [[-4, -8, RUIM, 'satura'], [-8, -25, OK, 'bom'], [-25, -27, '#ffb020', 'atenção'], [-27, -32, RUIM, 'crítico']];
      faixas.forEach(([a, b, cor, n], k) => { const t = 0.3 + k * 0.35;
        add('rect', 0, { x: v2x(a), y: 360, width: v2x(b) - v2x(a), height: 110, fill: cor, opacity: n === 'bom' ? 0.55 : 0.85, stroke: 'none' }, t, 'pop');
        Tx(n, (v2x(a) + v2x(b)) / 2, k % 2 ? 560 : 330, t + 0.1, { tam: 26, peso: 900, cor }); });
      add('rect', 0, { x: v2x(-15), y: 345, width: v2x(-24) - v2x(-15), height: 140, rx: 10, fill: 'none', stroke: '#ffffff', 'stroke-width': 5 }, 1.8, 'pop');
      Tag('ideal: −15 a −24', (v2x(-15) + v2x(-24)) / 2, 250, '#e8ecf2', 2.0);
      [-8, -15, -24, -27].forEach((v, i) => { L(v2x(v), 480, v2x(v), 510, BR, 3, 0.6 + i * 0.1); Tx(String(v), v2x(v), 640 + (i % 2) * 50, 0.7 + i * 0.1, { tam: 26, cor: BR, mono: true }); });
      Tx('dBm recebidos na ONU (1490 nm)', 500, 820, 2.4, { tam: 28, cor: BR }); Tx('← mais forte        mais fraco →', 500, 900, 2.6, { tam: 24, cor: DIM });
      Luz([[v2x(-18.4), 300], [v2x(-18.4), 360]], 2.2, ACC2c, 14);
      Tx('referência · o mínimo e o máximo estão na ficha da ONU/ONT', 500, 960, 2.8, { tam: 22, cor: '#ffb020' });
    } else if (tipo === 'dbm_db') {
      // #06: dBm = potência num ponto; dB = perda entre dois pontos (ex.: -21,5 na CTO e -27,8 na casa = 6,3 dB no drop)
      Rr(60, 170, 380, 190, ACC2c, 0.3, 'rgba(61,255,154,.06)'); Tx('CTO', 250, 230, 0.35, { tam: 28, cor: BR }); Tx('−21,5 dBm', 250, 310, 0.45, { tam: 44, peso: 900, cor: ACC2c, mono: true });
      Rr(560, 170, 380, 190, RUIM, 0.9, 'rgba(255,77,77,.06)'); Tx('casa', 750, 230, 0.95, { tam: 28, cor: BR }); Tx('−27,8 dBm', 750, 310, 1.05, { tam: 44, peso: 900, cor: RUIM, mono: true });
      L(440, 265, 560, 265, BR, 6, 1.3); Luz([[440, 265], [560, 265]], 1.3, ACC2c, 11);
      Tag('perda no drop: 6,3 dB', 500, 470, '#ffb020', 1.7);
      Tx('dBm = potência num ponto', 500, 640, 2.2, { tam: 34, peso: 900, cor: ACC2c }); Tx('dB = perda entre dois pontos', 500, 730, 2.5, { tam: 34, peso: 900, cor: '#ffb020' });
      Tx('valores de exemplo', 500, 940, 2.8, { tam: 22, cor: DIM });
    } else if (tipo === 'power_meter_resumo') {
      const linhas = [['comprimento de onda', '1490 nm', ACC2c], ['conector', 'limpo e inspecionado', BR], ['faixa aceita', 'ficha da ONU/ONT', '#ffb020'], ['ideal (referência)', '−15 a −24 dBm', OK], ['crítico (típico)', 'abaixo de −27', RUIM], ['satura (típico)', 'acima de −8', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 170 + k * 135, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 54, width: 920, height: 108, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 54, width: 12, height: 108, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 12, t, { tam: 30, al: 'start', cor: BR }); Tx(b, 930, y + 12, t + 0.1, { tam: 30, peso: 900, al: 'end', cor }); });
    } else if (tipo === 'curvatura_resumo') {
      const linhas = [['curva fechada', 'a luz escapa', RUIM], ['1490 e 1550 nm', 'sofrem mais', '#ffb020'], ['teste', '1550 ≫ 1310 = curva', ACC2c], ['raio mínimo', '≈ 30 mm · drop 10 mm', BR], ['na reserva', 'voltas largas', OK]];
      linhas.forEach(([a, b, cor], k) => { const y = 200 + k * 150, t = 0.4 + k * 0.4;
        add('rect', 0, { x: 40, y: y - 58, width: 920, height: 116, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 58, width: 12, height: 116, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 12, t, { tam: 32, al: 'start', cor: BR }); Tx(b, 930, y + 12, t + 0.1, { tam: 32, peso: 900, al: 'end', cor }); });
    } else if (tipo === 'otdr_conta') {
      // #07: o pulso vai até o evento e volta; o aparelho cronometra a ida e volta e divide por dois
      const X0 = 230, X1 = 940, k2x = k => X0 + (X1 - X0) * k / 3;    // régua de 0 a 3 km
      Rr(30, 150, 170, 130, ACCc, 0.1); Tx('OTDR', 115, 228, 0.15, { tam: 30 });
      L(200, 215, X1, 215, '#f2c230', 8, 0.25);
      [0, 0.5, 1, 1.5, 2, 2.5, 3].forEach((k, i) => { L(k2x(k), 240, k2x(k), 262, BR, 3, 0.35 + i * 0.04); Tx(String(k).replace('.', ','), k2x(k), 310, 0.4 + i * 0.04, { tam: 27, cor: BR, mono: true }); });
      Tx('km', X1, 345, 0.7, { tam: 20, cor: DIM, al: 'end' });
      add('path', 0, { d: `M${k2x(1.5)} 170 L${k2x(1.5)} 260`, stroke: RUIM, 'stroke-width': 7, fill: 'none', 'stroke-linecap': 'round' }, 0.6);
      Tag('rompimento', k2x(1.5), 140, RUIM, 0.75);
      Tx('ida', k2x(0.75), 190, 0.9, { tam: 27, cor: ACC2c }); Tx('volta', k2x(0.75), 262, 1.4, { tam: 27, cor: '#ffb020' });
      Luz([[200, 205], [k2x(1.5), 205]], 0.9, ACC2c, 13); Luz([[k2x(1.5), 228], [200, 228]], 1.45, '#ffb020', 10);
      // cronômetro
      add('circle', 0, { cx: 170, cy: 560, r: 115, fill: 'rgba(255,255,255,.04)', stroke: BR, 'stroke-width': 6 }, 1.6, 'pop');
      add('path', 0, { d: 'M170 560 L170 465', stroke: '#ffb020', 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round' }, 1.7);
      add('path', 0, { d: 'M170 445 A115 115 0 0 1 270 503', stroke: ACC2c, 'stroke-width': 14, fill: 'none', 'stroke-linecap': 'round' }, 1.8);
      Tx('15 µs', 170, 735, 1.9, { tam: 44, peso: 900, mono: true }); Tx('ida + volta', 170, 790, 2.0, { tam: 28, cor: BR });
      // conta
      Rr(340, 430, 620, 400, ACC2c, 2.1, 'rgba(61,255,154,.05)');
      Tx('distância = velocidade × tempo ÷ 2', 650, 500, 2.2, { tam: 27, peso: 800 });
      Tx('200.000 km/s × 15 µs ÷ 2', 650, 580, 2.5, { tam: 31, peso: 900, cor: '#ffb020', mono: true });
      add('rect', 0, { x: 400, y: 625, width: 500, height: 130, rx: 18, fill: 'rgba(61,255,154,.12)', stroke: ACC2c, 'stroke-width': 5 }, 2.9, 'pop');
      Tx('= 1,5 km', 650, 718, 3.0, { tam: 66, peso: 900, cor: ACC2c, mono: true });
      Tx('÷ 2: o tempo é de ida e volta', 650, 800, 3.2, { tam: 28, cor: BR });
      Tx('luz na fibra ≈ 2/3 da velocidade no vácuo', 500, 930, 3.4, { tam: 30, cor: BR });
    } else if (tipo === 'otdr_curva') {
      // #07: mesmo traço em 1310 e 1550 nm; a emenda perde igual nas duas, a curva cresce muito em 1550 (valores de exemplo)
      const X0 = 90, X1 = 950, k2x = k => X0 + (X1 - X0) * k / 3, Yb = 200, esc = 70;
      L(X0, 120, X0, 600, DIM, 3, 0.05); L(X0, 600, X1, 600, DIM, 3, 0.05);
      const traco = (sl, e1, e2) => { const y0 = Yb, y = (k, p) => y0 + esc * (sl * k + p);
        return `M${k2x(0)} ${y(0, 0)} L${k2x(0.9)} ${y(0.9, 0)} L${k2x(0.9)} ${y(0.9, e1)} L${k2x(1.9)} ${y(1.9, e1)} L${k2x(1.9)} ${y(1.9, e1 + e2)} L${k2x(3)} ${y(3, e1 + e2)}`; };
      Pth(traco(0.35 * 2.2, 0.06 * 5, 0.1 * 5), ACC2c, 6, 0.3);
      Pth(traco(0.2 * 2.2, 0.06 * 5, 0.9 * 5), '#ffb020', 6, 1.0);
      Tx('1310 nm', X1, 395, 0.6, { tam: 32, peso: 900, cor: ACC2c, al: 'end' }); Tx('1550 nm', X1, 565, 1.3, { tam: 32, peso: 900, cor: '#ffb020', al: 'end' });
      Tag('emenda', k2x(0.9), 140, '#e8ecf2', 1.6); Tag('curva', k2x(1.9), 140, RUIM, 2.0);
      Rr(40, 660, 440, 270, '#e8ecf2', 2.3, 'rgba(255,255,255,.04)'); Tx('EMENDA', 260, 720, 2.35, { tam: 34, peso: 900 });
      Tx('1310 nm: 0,06 dB', 260, 780, 2.45, { tam: 28, cor: BR, mono: true }); Tx('1550 nm: 0,06 dB', 260, 830, 2.5, { tam: 28, cor: BR, mono: true }); Tx('igual nas duas', 260, 895, 2.55, { tam: 30, cor: OK });
      Rr(520, 660, 440, 270, RUIM, 2.7, 'rgba(255,77,77,.06)'); Tx('CURVA', 740, 720, 2.75, { tam: 34, peso: 900, cor: RUIM });
      Tx('1310 nm: 0,1 dB', 740, 780, 2.85, { tam: 28, cor: BR, mono: true }); Tx('1550 nm: 0,9 dB', 740, 830, 2.9, { tam: 28, cor: BR, mono: true }); Tx('1550 ≫ 1310', 740, 895, 2.95, { tam: 30, cor: '#ffb020' });
      Tx('valores de exemplo', 500, 985, 3.2, { tam: 26, cor: BR });
    } else if (tipo === 'otdr_media') {
      // #07: emenda entre fibras diferentes "dá ganho" num sentido e perde mais no outro: a perda real é a média dos dois
      const bloco = (y, rot, sobe, val, cor, t) => {
        Tx(rot, 80, y, t, { tam: 38, peso: 900, al: 'start' });
        const yb = y + 90, d = sobe ? -45 : 70;
        Pth(`M80 ${yb} L480 ${yb + 30} L480 ${yb + 30 + d} L920 ${yb + 66 + d}`, cor, 6, t + 0.15);
        Tag(val, 700, yb - 10 + (sobe ? -20 : 30), cor, t + 0.5);
      };
      bloco(130, 'A → B', true, 'perda −0,06 dB', '#ffb020', 0.3);
      bloco(420, 'B → A', false, 'perda 0,20 dB', ACC2c, 1.2);
      Rr(80, 690, 840, 200, OK, 2.0, 'rgba(61,255,154,.06)');
      Tx('(−0,06 + 0,20) ÷ 2', 500, 765, 2.2, { tam: 38, peso: 900, cor: '#e8ecf2', mono: true });
      Tx('= 0,07 dB de perda real', 500, 850, 2.6, { tam: 44, peso: 900, cor: OK });
      Tx('valores de exemplo', 500, 965, 2.9, { tam: 26, cor: BR });
    } else if (tipo === 'otdr_resumo') {
      const linhas = [['tempo', 'vira distância (÷ 2)', ACC2c], ['inclinação', 'perda da fibra (dB/km)', BR], ['degrau', 'emenda ou curva', '#e8ecf2'], ['pico + degrau', 'conector', '#ffb020'], ['queda no ruído', 'fim ou rompimento', RUIM], ['rede ativa', '1625 ou 1650 nm', OK]];
      linhas.forEach(([a, b, cor], k) => { const y = 170 + k * 135, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 54, width: 920, height: 108, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 54, width: 12, height: 108, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 35, al: 'start', cor: BR }); Tx(b, 930, y + 14, t + 0.1, { tam: 35, peso: 900, al: 'end', cor }); });
    } else if (tipo === 'onu_los') {
      // #08: LOS = perda de sinal óptico: sem luz (fibra cortada) ou luz fraca demais (abaixo da sensibilidade)
      const onu = (y, t) => { Rr(700, y - 70, 250, 140, BR, t, 'rgba(255,255,255,.05)'); Tx('ONU', 825, y - 10, t + 0.05, { tam: 30 });
        add('circle', 0, { cx: 805, cy: y + 35, r: 16, fill: RUIM, stroke: 'none' }, t + 0.1, 'pop'); Tx('LOS', 832, y + 47, t + 0.1, { tam: 22, cor: RUIM, al: 'start' }); };
      Tx('sem luz', 60, 200, 0.2, { tam: 34, peso: 900, al: 'start', cor: RUIM });
      L(60, 290, 380, 290, '#f2c230', 9, 0.3); L(460, 290, 700, 290, '#f2c230', 9, 0.3);
      Luz([[60, 290], [380, 290]], 0.5, ACC2c, 13);
      Pth('M390 255 L450 325 M450 255 L390 325', RUIM, 9, 0.8); Tx('fibra rompida', 420, 380, 0.9, { tam: 24, cor: RUIM });
      onu(290, 0.4);
      Tx('luz fraca demais', 60, 520, 1.4, { tam: 34, peso: 900, al: 'start', cor: '#ffb020' });
      L(60, 610, 700, 610, '#f2c230', 9, 1.5); Luz([[60, 610], [700, 610]], 1.7, 'rgba(160,230,255,.45)', 6);
      onu(610, 1.6);
      Tag('−30 dBm', 380, 700, '#ffb020', 2.0); Tx('a ONU enxerga até uns −28', 380, 775, 2.2, { tam: 26, cor: BR });
      add('rect', 0, { x: 120, y: 840, width: 760, height: 110, rx: 20, fill: 'rgba(255,77,77,.10)', stroke: RUIM, 'stroke-width': 5 }, 2.6, 'pop');
      Tx('reiniciar não resolve', 500, 912, 2.7, { tam: 44, peso: 900, cor: RUIM });
    } else if (tipo === 'onu_los_causas') {
      // #08: onde procurar quando o LOS acende: drop, conector, curva e porta da CTO (no caminho CTO → casa)
      Rr(40, 160, 150, 120, BR, 0.1); Tx('CTO', 115, 232, 0.15, { tam: 28 });
      Pth('M190 220 C 330 300, 520 300, 640 220 L 640 380 Q 640 430, 690 430 L 820 430', '#5c6370', 10, 0.2);
      Rr(820, 380, 140, 100, BR, 0.3); Tx('ONU', 890, 445, 0.35, { tam: 26 });
      const ponto = (n, x, y, t) => { add('circle', 0, { cx: x, cy: y, r: 30, fill: '#ffb020', stroke: '#0b0d12', 'stroke-width': 4 }, t, 'pop'); Tx(String(n), x, y + 12, t, { tam: 26, peso: 900, cor: '#0b0d12' }); };
      ponto(1, 415, 280, 0.6); ponto(2, 800, 430, 0.9); ponto(3, 640, 410, 1.2); ponto(4, 190, 220, 1.5);
      const cards = [['1', 'drop rompido', 'árvore, poste, carro'], ['2', 'conector sujo', 'ou mal encaixado'], ['3', 'curva fechada', 'no canto, no grampo'], ['4', 'porta da CTO', 'com defeito ou trocada']];
      cards.forEach(([n, a, b], k) => { const x = k % 2 ? 520 : 50, y = 560 + Math.floor(k / 2) * 200, t = 0.7 + k * 0.3;
        add('rect', 0, { x, y, width: 430, height: 170, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: 'rgba(255,176,32,.6)', 'stroke-width': 3 }, t, 'pop');
        Tx(n, x + 45, y + 72, t, { tam: 40, peso: 900, cor: '#ffb020' }); Tx(a, x + 90, y + 72, t + 0.05, { tam: 30, peso: 900, al: 'start' }); Tx(b, x + 90, y + 128, t + 0.1, { tam: 24, al: 'start', cor: BR }); });
    } else if (tipo === 'onu_faixa_rx') {
      // #08: termômetro vertical da potência recebida na ONU (1490 nm): bom −8 a −25, atenção até −27, crítico abaixo
      const Y0 = 150, Y1 = 900, v2y = v => Y0 + (Y1 - Y0) * (-v - 5) / 27;   // de −5 (topo) a −32 (base)
      const zonas = [[-5, -8, RUIM, 'satura'], [-8, -25, OK, 'bom'], [-25, -27, '#ffb020', 'atenção'], [-27, -32, RUIM, 'crítico']];
      zonas.forEach(([a, b, cor, n], k) => { const t = 0.3 + k * 0.35;
        add('rect', 0, { x: 300, y: v2y(a), width: 120, height: v2y(b) - v2y(a), fill: cor, opacity: n === 'bom' ? 0.6 : 0.85, stroke: 'none' }, t, 'pop');
        Tx(n, 470, (v2y(a) + v2y(b)) / 2 + 12, t + 0.1, { tam: n === 'bom' ? 44 : 30, peso: 900, cor, al: 'start' }); });
      [-8, -25, -27].forEach((v, i) => { L(270, v2y(v), 300, v2y(v), BR, 4, 0.7 + i * 0.1); Tx(String(v).replace('-', '−'), 255, v2y(v) + 12, 0.75 + i * 0.1, { tam: 30, cor: BR, mono: true, al: 'end' }); });
      Pth(`M300 ${v2y(-28)} L420 ${v2y(-28)}`, '#ffffff', 4, 1.6); Tx('sensibilidade ≈ −28', 640, v2y(-28) + 10, 1.7, { tam: 24, cor: BR, al: 'start' });
      add('path', 0, { d: `M430 ${v2y(-30.6)} L470 ${v2y(-30.6) - 22} L470 ${v2y(-30.6) + 22} Z`, fill: '#ffffff', stroke: 'none' }, 2.1, 'pop');
      Tag('−30,6: a do cliente', 700, v2y(-30.6) + 12, RUIM, 2.2);
      Tx('dBm na ONU · 1490 nm', 360, 990, 2.5, { tam: 26, cor: BR });
    } else if (tipo === 'onu_registro') {
      // #08: a luz chega, mas a OLT não libera: número de série não cadastrado ou senha de autenticação errada
      Rr(40, 170, 260, 170, BR, 0.1); Tx('ONU', 170, 240, 0.15, { tam: 32 }); Tx('SN 4E4F5531A7C2', 170, 300, 0.2, { tam: 20, cor: BR, mono: true });
      Rr(700, 170, 260, 170, ACCc, 0.3); Tx('OLT', 830, 240, 0.35, { tam: 32 }); Tx('cadastro', 830, 300, 0.4, { tam: 24, cor: BR });
      L(300, 230, 700, 230, '#f2c230', 8, 0.5); Luz([[300, 230], [700, 230]], 0.6, ACC2c, 12); Tx('luz chega ✓', 500, 200, 0.7, { tam: 26, cor: OK });
      Pth('M700 290 L300 290', RUIM, 6, 1.1); Tx('não autorizada ✗', 500, 340, 1.2, { tam: 26, cor: RUIM });
      const caixa = (y, a, b, t) => { add('rect', 0, { x: 60, y, width: 880, height: 150, rx: 18, fill: 'rgba(255,176,32,.07)', stroke: '#ffb020', 'stroke-width': 4 }, t, 'pop');
        Tx(a, 100, y + 62, t, { tam: 32, peso: 900, al: 'start' }); Tx(b, 100, y + 115, t + 0.1, { tam: 24, al: 'start', cor: BR }); };
      caixa(420, 'número de série não liberado', 'a ONU não está cadastrada naquela porta da OLT', 1.5);
      caixa(600, 'senha de autenticação errada', 'o perfil cadastrado não bate com o da ONU', 1.9);
      add('rect', 0, { x: 120, y: 810, width: 760, height: 120, rx: 20, fill: 'rgba(61,255,154,.10)', stroke: OK, 'stroke-width': 5 }, 2.4, 'pop');
      Tx('resolve no sistema, não no poste', 500, 885, 2.5, { tam: 36, peso: 900, cor: OK });
    } else if (tipo === 'onu_resumo') {
      const linhas = [['LOS vermelho', 'luz: fibra, conector, CTO', RUIM, 'fixo'], ['PON piscando', 'registro na OLT', '#ffb020', 'pisca'], ['PON aceso', 'fibra boa e ONU registrada', OK, 'fixo'], ['LAN apagado', 'cabo até o roteador', DIM, 'off']];
      linhas.forEach(([a, b, cor, modo], k) => { const y = 220 + k * 185, t = 0.4 + k * 0.45;
        add('rect', 0, { x: 40, y: y - 70, width: 920, height: 140, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('circle', 0, { cx: 115, cy: y, r: 30, fill: modo === 'off' ? 'none' : cor, stroke: cor, 'stroke-width': 5 }, t, 'pop');
        if (modo === 'pisca') add('circle', 0, { cx: 115, cy: y, r: 46, fill: 'none', stroke: cor, 'stroke-width': 3, 'stroke-dasharray': '8 8' }, t + 0.1, 'pop');
        Tx(a, 175, y - 6, t, { tam: 34, peso: 900, al: 'start' }); Tx(b, 175, y + 46, t + 0.1, { tam: 27, al: 'start', cor: BR }); });
    } else if (tipo === 'fusao_abrir') {
      // #09: abrir o cabo, separar os tubos loose e limpar o gel das fibras (gel na fibra estraga decapar, clivar e fundir)
      Pth('M40 260 L380 260', '#2a2e36', 70, 0.1); Tx('cabo', 200, 200, 0.15, { tam: 28, cor: BR });
      const cores = ['#2f7bff', '#ff8a1e', '#2fd36b', '#a0522d'];
      cores.forEach((cor, k) => Pth(`M380 ${236 + k * 16} C 470 ${236 + k * 16}, 520 ${150 + k * 70}, 640 ${150 + k * 70} L 940 ${150 + k * 70}`, cor, 12, 0.4 + k * 0.12));
      Tx('tubos loose', 790, 120, 0.9, { tam: 26, cor: BR });
      [0, 1, 2, 3, 4, 5].forEach(k => add('circle', 0, { cx: 700 + (k % 3) * 80, cy: 165 + Math.floor(k / 3) * 140, r: 16, fill: 'rgba(242,194,48,.55)', stroke: 'none' }, 1.1 + k * 0.05, 'pop'));
      Tx('gel', 940, 400, 1.3, { tam: 28, peso: 900, cor: '#f2c230', al: 'end' });
      Rr(60, 520, 410, 330, '#ffb020', 1.6, 'rgba(255,176,32,.06)'); Tx('com gel', 265, 590, 1.7, { tam: 34, peso: 900, cor: '#ffb020' });
      Tx('decapa mal', 265, 670, 1.8, { tam: 28, cor: BR }); Tx('clivagem suja', 265, 730, 1.85, { tam: 28, cor: BR }); Tx('bolha na fusão', 265, 790, 1.9, { tam: 28, cor: RUIM });
      Rr(530, 520, 410, 330, OK, 2.3, 'rgba(61,255,154,.06)'); Tx('limpa', 735, 590, 2.4, { tam: 34, peso: 900, cor: OK });
      Tx('produto de limpeza', 735, 670, 2.5, { tam: 28, cor: BR }); Tx('fibra por fibra', 735, 730, 2.55, { tam: 28, cor: BR }); Tx('pronta para decapar', 735, 790, 2.6, { tam: 28, cor: OK });
    } else if (tipo === 'fusao_decapar') {
      // #09: camadas da fibra: revestimento colorido 250 µm, vidro 125 µm (casca) e núcleo 9 µm; o alicate tira só o revestimento
      const cy = 330;
      add('rect', 0, { x: 60, y: cy - 60, width: 420, height: 120, rx: 60, fill: '#2f7bff', stroke: 'none' }, 0.2, 'pop');
      add('rect', 0, { x: 380, y: cy - 30, width: 560, height: 60, rx: 30, fill: 'rgba(200,235,255,.35)', stroke: '#bfe6ff', 'stroke-width': 3 }, 0.6, 'pop');
      L(380, cy, 940, cy, '#7fe0ff', 8, 0.9);
      Pth('M470 160 L430 250 M520 160 L560 250', '#f2c230', 10, 1.2); Tx('alicate decapador', 495, 130, 1.25, { tam: 26, cor: '#f2c230' });
      Tag('revestimento 250 µm', 270, cy + 140, '#2f7bff', 1.5); Tag('vidro 125 µm', 690, cy + 140, '#bfe6ff', 1.8);
      Tx('núcleo 9 µm: por onde a luz anda', 690, cy + 225, 2.0, { tam: 26, cor: '#7fe0ff' });
      add('rect', 0, { x: 120, y: 760, width: 760, height: 140, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 4 }, 2.4, 'pop');
      Tx('125 µm ≈ um fio de cabelo', 500, 845, 2.5, { tam: 40, peso: 900, cor: OK });
    } else if (tipo === 'fusao_limpar') {
      // #09: álcool isopropílico + lenço que não solta fiapo, um passe só; depois de limpo, não encosta em nada
      add('rect', 0, { x: 80, y: 300, width: 840, height: 46, rx: 23, fill: 'rgba(200,235,255,.35)', stroke: '#bfe6ff', 'stroke-width': 3 }, 0.2, 'pop');
      [0, 1, 2, 3, 4].forEach(k => add('circle', 0, { cx: 260 + k * 120, cy: 323, r: 10, fill: '#8a6a3a', stroke: 'none' }, 0.4 + k * 0.05, 'pop'));
      Rr(110, 230, 150, 190, '#ffffff', 0.8, 'rgba(255,255,255,.18)'); Tx('lenço', 185, 470, 0.9, { tam: 26, cor: BR });
      Pth('M270 200 L860 200', ACC2c, 5, 1.0); add('path', 0, { d: 'M860 180 L900 200 L860 220 Z', fill: ACC2c, stroke: 'none' }, 1.3, 'pop'); Tx('um passe só, para fora', 580, 170, 1.1, { tam: 26, cor: ACC2c });
      Tag('álcool isopropílico', 500, 580, '#5fd7ff', 1.6);
      const nao = (s, x, t) => { Rr(x, 680, 270, 200, RUIM, t, 'rgba(255,77,77,.07)'); Pth(`M${x + 30} 710 L${x + 70} 750 M${x + 70} 710 L${x + 30} 750`, RUIM, 6, t + 0.1); Tx(s, x + 135, 820, t + 0.1, { tam: 30, peso: 900 }); };
      nao('dedo', 50, 2.0); nao('bancada', 365, 2.2); nao('assoprar', 680, 2.4);
    } else if (tipo === 'fusao_clivador') {
      // #09: o clivador por fora: vidro limpo na régua, garras, tampa e lâmina; o caco vai para o coletor
      Rr(120, 150, 760, 300, BR, 0.1, 'rgba(255,255,255,.04)'); Tx('clivador', 500, 205, 0.15, { tam: 26, cor: BR });
      Pth('M60 330 L330 330', '#2f7bff', 14, 0.3); Pth('M330 330 L760 330', '#bfe6ff', 7, 0.5);
      [[260, 'garra'], [640, 'garra']].forEach(([x, s], k) => { add('rect', 0, { x: x - 40, y: 296, width: 80, height: 22, rx: 6, fill: '#3a4048', stroke: 'none' }, 0.7 + k * 0.1, 'pop'); add('rect', 0, { x: x - 40, y: 342, width: 80, height: 22, rx: 6, fill: '#3a4048', stroke: 'none' }, 0.7 + k * 0.1, 'pop'); });
      add('circle', 0, { cx: 470, cy: 410, r: 42, fill: 'none', stroke: RUIM, 'stroke-width': 6 }, 1.0, 'pop'); Tx('lâmina', 470, 500, 1.05, { tam: 26, cor: RUIM });
      Pth('M330 260 L470 260', '#ffb020', 4, 1.2); Tx('medida da régua', 400, 245, 1.25, { tam: 22, cor: '#ffb020' });
      const passos = [['1', 'vidro limpo na régua'], ['2', 'garras e tampa fechadas'], ['3', 'a lâmina risca e parte'], ['4', 'caco no coletor']];
      passos.forEach(([n, b], k) => { const y = 600 + k * 100, tt = 1.5 + k * 0.4;
        add('circle', 0, { cx: 110, cy: y, r: 32, fill: ACCc, stroke: 'none' }, tt, 'pop'); Tx(n, 110, y + 13, tt, { tam: 30, peso: 900, cor: '#0b0d12' });
        Tx(b, 170, y + 13, tt + 0.1, { tam: 34, peso: 900, al: 'start' }); });
    } else if (tipo === 'fusao_clivar') {
      // #09: o clivador corta em ângulo reto (≤ 1°); corte torto, lascado ou com ressalto vira perda ou bolha
      const ponta = (x, y, d, cor, t, rot) => { add('rect', 0, { x, y: y - 22, width: 300, height: 44, rx: 6, fill: 'rgba(200,235,255,.30)', stroke: '#bfe6ff', 'stroke-width': 3 }, t, 'pop'); Pth(d, cor, 8, t + 0.2); Tx(rot, x + 150, y + 100, t + 0.3, { tam: 30, peso: 900, cor }); };
      ponta(60, 230, 'M360 200 L360 260', OK, 0.3, 'reto: até 1°');
      ponta(560, 230, 'M850 200 L870 260', RUIM, 0.9, 'torto');
      ponta(60, 520, 'M360 490 L352 505 L362 520 L354 540', RUIM, 1.4, 'lascado');
      ponta(560, 520, 'M860 490 L860 512 L872 512 L872 550', RUIM, 1.8, 'com ressalto');
      add('rect', 0, { x: 90, y: 760, width: 820, height: 150, rx: 20, fill: 'rgba(255,176,32,.08)', stroke: '#ffb020', 'stroke-width': 4 }, 2.3, 'pop');
      Tx('o corte decide a emenda', 500, 830, 2.4, { tam: 40, peso: 900, cor: '#ffb020' }); Tx('lâmina limpa e bem regulada', 500, 885, 2.5, { tam: 26, cor: BR });
    } else if (tipo === 'fusao_colocar') {
      // #09: as duas pontas clivadas nos sulcos em V, com a ponta entre os eletrodos (sem encostar), garras e tampa fechadas
      add('rect', 0, { x: 60, y: 300, width: 880, height: 90, rx: 10, fill: 'rgba(255,255,255,.05)', stroke: '#5c6370', 'stroke-width': 3 }, 0.1, 'pop');
      Pth('M100 345 L420 345', '#bfe6ff', 12, 0.3); Pth('M580 345 L900 345', '#bfe6ff', 12, 0.5);
      add('path', 0, { d: 'M500 200 L485 290 L515 290 Z', fill: BR, stroke: 'none' }, 0.8, 'pop'); add('path', 0, { d: 'M500 490 L485 400 L515 400 Z', fill: BR, stroke: 'none' }, 0.8, 'pop');
      Tx('eletrodos', 640, 220, 0.9, { tam: 26, cor: BR }); Tx('sulco em V', 260, 440, 1.0, { tam: 26, cor: BR });
      Tx('sem encostar a ponta', 500, 560, 1.2, { tam: 30, peso: 900, cor: '#ffb020' });
      const passos = [['1', 'fibra no sulco em V'], ['2', 'ponta entre os eletrodos'], ['3', 'garras e tampa fechadas']];
      passos.forEach(([n, b], k) => { const y = 680 + k * 105, tt = 1.5 + k * 0.4;
        add('circle', 0, { cx: 110, cy: y, r: 32, fill: ACCc, stroke: 'none' }, tt, 'pop'); Tx(n, 110, y + 13, tt, { tam: 30, peso: 900, cor: '#0b0d12' });
        Tx(b, 170, y + 13, tt + 0.1, { tam: 34, peso: 900, al: 'start' }); });
    } else if (tipo === 'fusao_fundir') {
      // #09: a máquina alinha os núcleos (câmeras X e Y), confere o corte, dispara o arco e funde
      const passos = [['alinha os núcleos', 'câmeras X e Y'], ['confere o corte', 'ângulo e face'], ['dispara o arco', 'eletrodos'], ['funde', 'em poucos segundos']];
      passos.forEach(([a, b], k) => { const y = 160 + k * 150, t = 0.3 + k * 0.5;
        add('circle', 0, { cx: 110, cy: y, r: 42, fill: k === 3 ? OK : 'rgba(255,255,255,.06)', stroke: k === 3 ? OK : ACCc, 'stroke-width': 5 }, t, 'pop');
        Tx(String(k + 1), 110, y + 14, t, { tam: 34, peso: 900, cor: k === 3 ? '#0b0d12' : '#e8ecf2' });
        Tx(a, 180, y - 4, t + 0.05, { tam: 34, peso: 900, al: 'start' }); Tx(b, 180, y + 44, t + 0.1, { tam: 25, al: 'start', cor: BR }); });
      add('rect', 0, { x: 100, y: 800, width: 330, height: 40, rx: 8, fill: 'rgba(200,235,255,.30)', stroke: '#bfe6ff', 'stroke-width': 3 }, 2.4, 'pop');
      add('rect', 0, { x: 570, y: 800, width: 330, height: 40, rx: 8, fill: 'rgba(200,235,255,.30)', stroke: '#bfe6ff', 'stroke-width': 3 }, 2.4, 'pop');
      L(500, 700, 500, 770, BR, 10, 2.5); L(500, 870, 500, 940, BR, 10, 2.5);
      Pth('M500 772 L488 795 L512 808 L494 828 L506 868', '#cfe8ff', 6, 2.8); Tx('arco', 600, 735, 2.9, { tam: 28, cor: '#cfe8ff' });
    } else if (tipo === 'fusao_perda') {
      // #09: perda estimada na tela: boa 0,05 a 0,1 dB; acima disso, refaz; confirma no OTDR (#07)
      Rr(220, 140, 560, 300, ACCc, 0.2, 'rgba(10,20,30,.6)'); Tx('perda estimada', 500, 230, 0.3, { tam: 30, cor: BR });
      Tx('0,03 dB', 500, 360, 0.6, { tam: 80, peso: 900, cor: OK, mono: true });
      const Y = 560, x = v => 120 + v * 3800;   // 0 a 0,2 dB
      add('rect', 0, { x: x(0), y: Y, width: x(0.1) - x(0), height: 60, fill: OK, opacity: 0.55, stroke: 'none' }, 1.0, 'pop');
      add('rect', 0, { x: x(0.1), y: Y, width: x(0.2) - x(0.1), height: 60, fill: RUIM, opacity: 0.7, stroke: 'none' }, 1.3, 'pop');
      [[0, '0'], [0.05, '0,05'], [0.1, '0,1'], [0.2, '0,2 dB']].forEach(([v, s], i) => { L(x(v), Y + 60, x(v), Y + 85, BR, 4, 1.4 + i * 0.08); Tx(s, x(v), Y + 130, 1.45 + i * 0.08, { tam: 26, cor: BR, mono: true }); });
      Tx('boa emenda', (x(0) + x(0.1)) / 2, Y - 25, 1.7, { tam: 30, peso: 900, cor: OK }); Tx('refaça', (x(0.1) + x(0.2)) / 2, Y - 25, 1.9, { tam: 30, peso: 900, cor: RUIM });
      add('rect', 0, { x: 120, y: 820, width: 760, height: 120, rx: 20, fill: 'rgba(255,255,255,.04)', stroke: ACCc, 'stroke-width': 4 }, 2.3, 'pop');
      Tx('é estimativa: confirme no OTDR', 500, 895, 2.4, { tam: 36, peso: 900, cor: '#e8ecf2' });
    } else if (tipo === 'fusao_erros') {
      // #09: o que a tela mostra quando dá errado e o que fazer
      const caso = (y, desenho, a, b, t) => { add('rect', 0, { x: 40, y, width: 920, height: 250, rx: 20, fill: 'rgba(255,255,255,.04)', stroke: 'rgba(255,77,77,.6)', 'stroke-width': 3 }, t, 'pop'); desenho(y, t); Tx(a, 470, y + 100, t + 0.1, { tam: 32, peso: 900, al: 'start', cor: RUIM }); Tx(b, 470, y + 160, t + 0.15, { tam: 26, al: 'start', cor: BR }); };
      caso(130, (y, t) => { add('rect', 0, { x: 80, y: y + 105, width: 320, height: 40, rx: 8, fill: 'rgba(200,235,255,.30)', stroke: '#bfe6ff', 'stroke-width': 3 }, t, 'pop'); add('circle', 0, { cx: 240, cy: y + 125, r: 16, fill: 'none', stroke: RUIM, 'stroke-width': 5 }, t + 0.2, 'pop'); }, 'bolha', 'sujeira: limpe e clive de novo', 0.3);
      caso(420, (y, t) => { Pth(`M80 ${y + 105} L200 ${y + 105} Q240 ${y + 125} 280 ${y + 105} L400 ${y + 105} M80 ${y + 145} L200 ${y + 145} Q240 ${y + 125} 280 ${y + 145} L400 ${y + 145}`, '#bfe6ff', 4, t); }, 'fibra afinada', 'sujeira ou arco forte: refaça', 1.0);
      caso(710, (y, t) => { add('rect', 0, { x: 80, y: y + 105, width: 140, height: 40, rx: 6, fill: 'rgba(200,235,255,.30)', stroke: '#bfe6ff', 'stroke-width': 3 }, t, 'pop'); Pth(`M220 ${y + 100} L232 ${y + 150}`, RUIM, 6, t + 0.1); add('rect', 0, { x: 260, y: y + 105, width: 140, height: 40, rx: 6, fill: 'rgba(200,235,255,.30)', stroke: '#bfe6ff', 'stroke-width': 3 }, t, 'pop'); }, 'corte recusado', 'clivagem torta: clive de novo', 1.7);
    } else if (tipo === 'fusao_bandeja') {
      // #09: bandeja da caixa de emenda: tubete no berço e sobra em voltas largas (raio ≥ 30 mm), sem curva fechada
      Rr(80, 140, 840, 560, BR, 0.1, 'rgba(255,255,255,.03)'); Tx('bandeja', 500, 200, 0.15, { tam: 28, cor: BR });
      Pth('M200 420 C 200 270, 800 270, 800 420 C 800 580, 200 580, 200 420', '#2f7bff', 7, 0.4);
      Pth('M230 420 C 230 300, 770 300, 770 420 C 770 550, 230 550, 230 420', '#ff8a1e', 7, 0.6);
      [0, 1, 2, 3].forEach(k => add('rect', 0, { x: 420, y: 395 + k * 18 - 30, width: 160, height: 12, rx: 6, fill: 'rgba(230,240,255,.8)', stroke: 'none' }, 0.9 + k * 0.08, 'pop'));
      Tx('tubetes no berço', 500, 630, 1.2, { tam: 26, cor: '#e8ecf2' });
      Rr(80, 760, 400, 170, OK, 1.6, 'rgba(61,255,154,.06)'); Tx('volta larga', 280, 830, 1.7, { tam: 32, peso: 900, cor: OK }); Tx('raio ≥ 30 mm', 280, 885, 1.75, { tam: 26, cor: BR });
      Rr(520, 760, 400, 170, RUIM, 2.0, 'rgba(255,77,77,.06)'); Tx('curva fechada', 720, 830, 2.1, { tam: 32, peso: 900, cor: RUIM }); Tx('vira perda (1550 nm)', 720, 885, 2.15, { tam: 26, cor: BR });
    } else if (tipo === 'fusao_resumo') {
      const linhas = [['1', 'limpe o gel', BR], ['2', 'passe o tubete', '#ffb020'], ['3', 'decape e limpe com álcool', BR], ['4', 'clive reto', ACC2c], ['5', 'funda e confira a perda', OK], ['6', 'forno e bandeja', BR]];
      linhas.forEach(([n, b, cor], k) => { const y = 160 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('circle', 0, { cx: 110, cy: y, r: 34, fill: cor, stroke: 'none' }, t, 'pop'); Tx(n, 110, y + 13, t, { tam: 32, peso: 900, cor: '#0b0d12' });
        Tx(b, 175, y + 14, t + 0.1, { tam: 36, peso: 900, al: 'start' }); });
    } else if (tipo === 'pon_arvore') {
      // #10: a rede PON de cima para baixo: OLT (porta) → CEO 1:8 (ramos) → 8 CTOs 1:16 → casas
      Rr(380, 40, 240, 110, ACCc, 0.1, 'rgba(25,195,255,.12)'); Tx('OLT', 500, 92, 0.15, { tam: 34, peso: 900 }); Tx('porta PON', 500, 132, 0.2, { tam: 22, cor: BR, mono: true });
      Pth('M500 150 L500 330', ACC2c, 12, 0.4); Tx('tronco', 530, 250, 0.5, { tam: 24, cor: ACC2c, al: 'start' });
      add('circle', 0, { cx: 500, cy: 360, r: 34, fill: ACCc }, 0.7, 'pop'); Tx('1:8', 500, 372, 0.75, { tam: 26, peso: 900, cor: '#0b0d12' }); Tx('CEO', 570, 372, 0.75, { tam: 26, cor: BR, al: 'start' });
      const xs = Array.from({ length: 8 }, (_, i) => 70 + i * 123);
      xs.forEach((x, i) => { Pth(`M500 394 C500 480 ${x} 470 ${x} 560`, '#f2c230', 5, 1.0 + i * 0.06); add('rect', 0, { x: x - 30, y: 560, width: 60, height: 50, rx: 10, fill: '#ffb020' }, 1.4 + i * 0.05, 'pop'); Tx('1:16', x, 594, 1.45 + i * 0.05, { tam: 18, peso: 900, cor: '#0b0d12', mono: true });
        for (let j = 0; j < 16; j++) { const a = (j - 7.5) * 0.11, cx = x + Math.sin(a) * 120 * 0.45, cy = 640 + Math.cos(a) * 150 * (0.4 + 0.6 * (j % 2)); 
          L(x, 610, cx, cy, 'rgba(242,194,48,.45)', 2, 1.8 + i * 0.05); add('rect', 0, { x: cx - 5, y: cy - 5, width: 10, height: 10, rx: 2, fill: ACC2c }, 2.0 + i * 0.05 + j * 0.01, 'pop'); } });
      Tx('porta → ramos → clientes', 500, 900, 2.6, { tam: 36, peso: 900 }); Tx('1 porta · 8 CTOs · 128 casas', 500, 960, 2.8, { tam: 28, cor: BR, mono: true });
      // a luz se divide como no download: 1 pulso no tronco, 8 saem da CEO e 128 das CTOs, no mesmo compasso;
      // começa em 1,5 para a primeira onda chegar nas casas já desenhadas
      // (3 pontos = 2 trechos de 0,45 s; cada nível entra quando o anterior chega no splitter)
      Luz([[500, 150], [500, 272], [500, 394]], 1.5, ACC2c, 13);
      xs.forEach((x, i) => { Luz([[500, 394], [(2000 + 4 * x) / 8, 475.5], [x, 560]], 1.5, ACC2c, 9, 0.9);
        for (let j = 0; j < 16; j++) { const a = (j - 7.5) * 0.11, cx = x + Math.sin(a) * 120 * 0.45, cy = 640 + Math.cos(a) * 150 * (0.4 + 0.6 * (j % 2));
          Luz([[x, 610], [(x + cx) / 2, (610 + cy) / 2], [cx, cy]], 1.5, ACC2c, 5, 1.8); } });
    } else if (tipo === 'pon_divisao') {
      // #10: 8 × 16 = 128 clientes; perdas 10,5 + 13,8 = 24,3 dB; com fibra e conectores, só a classe C+ (32 dB) fecha a conta
      Tx('8', 200, 230, 0.2, { tam: 120, peso: 900, cor: ACCc }); Tx('CEO 1:8', 200, 300, 0.25, { tam: 26, cor: BR });
      Tx('×', 360, 220, 0.5, { tam: 80, peso: 900, cor: BR });
      Tx('16', 520, 230, 0.6, { tam: 120, peso: 900, cor: '#ffb020' }); Tx('CTO 1:16', 520, 300, 0.65, { tam: 26, cor: BR });
      Tx('=', 680, 220, 0.9, { tam: 80, peso: 900, cor: BR }); Tx('128', 840, 230, 1.0, { tam: 120, peso: 900, cor: OK }); Tx('clientes', 840, 300, 1.05, { tam: 26, cor: BR });
      const x = v => 80 + v * 26;   // dB → px (0 a 32 dB)
      add('rect', 0, { x: x(0), y: 430, width: x(10.5) - x(0), height: 80, fill: ACCc, opacity: 0.85, stroke: 'none' }, 1.5, 'pop'); Tx('10,5 dB', (x(0) + x(10.5)) / 2, 482, 1.55, { tam: 26, peso: 900, cor: '#0b0d12', mono: true });
      add('rect', 0, { x: x(10.5), y: 430, width: x(24.3) - x(10.5), height: 80, fill: '#ffb020', opacity: 0.9, stroke: 'none' }, 1.9, 'pop'); Tx('13,8 dB', (x(10.5) + x(24.3)) / 2, 482, 1.95, { tam: 26, peso: 900, cor: '#0b0d12', mono: true });
      add('rect', 0, { x: x(24.3), y: 430, width: x(28) - x(24.3), height: 80, fill: DIM, opacity: 0.9, stroke: 'none' }, 2.2, 'pop'); Tx('fibra', (x(24.3) + x(28)) / 2, 482, 2.25, { tam: 20, peso: 900, cor: '#e8ecf2' });
      Tag('splitters: 24,3 dB', x(12.15), 590, '#ffb020', 2.4);
      [[28, 'B+', RUIM], [32, 'C+', OK]].forEach(([v, n, cor], i) => { L(x(v), 400, x(v), 660, cor, 5, 2.8 + i * 0.4); Tx(n + ' · ' + v + ' dB', x(v), 710, 2.85 + i * 0.4, { tam: 26, peso: 900, cor, mono: true }); });
      add('rect', 0, { x: 120, y: 810, width: 760, height: 120, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 3.6, 'pop');
      Tx('128 por porta pede óptica C+', 500, 885, 3.7, { tam: 36, peso: 900, cor: OK });
    } else if (tipo === 'pon_download') {
      // #10: download 1490 nm: a OLT manda tudo para todos; cada ONU abre só o que é dela (criptografado)
      Rr(40, 420, 180, 130, ACCc, 0.1, 'rgba(25,195,255,.12)'); Tx('OLT', 130, 478, 0.15, { tam: 32, peso: 900 }); Tx('1490 nm', 130, 522, 0.2, { tam: 22, cor: ACCc, mono: true });
      Pth('M220 485 L380 485', ACCc, 10, 0.3); add('circle', 0, { cx: 400, cy: 485, r: 22, fill: ACCc }, 0.5, 'pop');
      const cores = [ACC2c, '#ffb020', '#c58bff', '#ff6b9a'];
      const ys = [180, 380, 590, 790];
      ys.forEach((y, k) => { Pth(`M422 485 C520 485 540 ${y} 640 ${y}`, ACCc, 6, 0.7 + k * 0.08);
        Rr(650, y - 60, 300, 120, k === 0 ? OK : BR, 0.9 + k * 0.1, k === 0 ? 'rgba(61,255,154,.08)' : 'rgba(255,255,255,.03)');
        Tx('ONU ' + (k + 1), 720, y + 10, 1.0 + k * 0.1, { tam: 26, peso: 900, al: 'start' });
        Tx(k === 0 ? 'abre ✓' : 'cifrado', 900, y + 12, 1.6 + k * 0.1, { tam: 26, peso: 900, cor: k === 0 ? OK : DIM });
        Luz([[220, 485], [400, 485], [640, y], [700, y]], 0.6 + k * 0.05, ACCc, 11); });
      [0, 1, 2, 3].forEach(k => add('rect', 0, { x: 250 + k * 30, y: 445, width: 22, height: 22, rx: 4, fill: cores[k] }, 0.4 + k * 0.05, 'pop'));
      Tx('todos recebem tudo, criptografado', 500, 960, 2.2, { tam: 32, peso: 900 });
    } else if (tipo === 'pon_upload') {
      // #10: upload 1310 nm: TDMA — a OLT dá a vez, cada ONU fala só na sua janela de tempo
      Rr(40, 420, 180, 130, ACCc, 0.1, 'rgba(25,195,255,.12)'); Tx('OLT', 130, 478, 0.15, { tam: 32, peso: 900 }); Tx('1310 nm', 130, 522, 0.2, { tam: 22, cor: '#ffb020', mono: true });
      const cores = [ACC2c, '#ffb020', '#c58bff', '#ff6b9a'], ys = [180, 380, 590, 790];
      ys.forEach((y, k) => { Rr(700, y - 55, 250, 110, BR, 0.3 + k * 0.08); Tx('ONU ' + (k + 1), 825, y + 10, 0.35 + k * 0.08, { tam: 26, peso: 900 });
        Pth(`M700 ${y} C600 ${y} 560 485 440 485`, 'rgba(242,194,48,.6)', 5, 0.5 + k * 0.08);
        Luz([[700, y], [560, y], [440, 485], [220, 485]], 1.2 + k * 0.45, cores[k], 12); });
      L(220, 485, 440, 485, '#ffb020', 10, 0.4);
      // linha do tempo com as janelas
      const Y = 660; Tx('tempo →', 900, Y - 20, 1.0, { tam: 22, cor: BR, al: 'end' });
      for (let k = 0; k < 8; k++) add('rect', 0, { x: 260 + k * 82, y: Y, width: 70, height: 46, rx: 8, fill: cores[k % 4] }, 1.2 + k * 0.12, 'pop');
      Tx('cada uma na sua vez', 500, 960, 2.4, { tam: 34, peso: 900 });
    } else if (tipo === 'pon_onu_rogue') {
      // #10: ONU com defeito falando fora da vez: as janelas colidem e a porta inteira cai
      const cores = [ACC2c, '#ffb020', '#c58bff'];
      const Y = 250; Tx('normal', 80, Y - 30, 0.1, { tam: 26, peso: 900, al: 'start', cor: OK });
      for (let k = 0; k < 9; k++) add('rect', 0, { x: 80 + k * 95, y: Y, width: 80, height: 60, rx: 8, fill: cores[k % 3] }, 0.2 + k * 0.06, 'pop');
      const Y2 = 470; Tx('ONU com defeito', 80, Y2 - 30, 1.0, { tam: 26, peso: 900, al: 'start', cor: RUIM });
      for (let k = 0; k < 9; k++) add('rect', 0, { x: 80 + k * 95, y: Y2, width: 80, height: 60, rx: 8, fill: cores[k % 3], opacity: 0.5 }, 1.1 + k * 0.04, 'pop');
      add('rect', 0, { x: 80, y: Y2 + 18, width: 840, height: 24, rx: 12, fill: RUIM }, 1.6, 'pop');
      for (let k = 0; k < 4; k++) Tx('✗', 170 + k * 200, Y2 - 2, 1.9 + k * 0.1, { tam: 40, peso: 900, cor: RUIM });
      add('rect', 0, { x: 120, y: 650, width: 760, height: 130, rx: 20, fill: 'rgba(255,77,77,.10)', stroke: RUIM, 'stroke-width': 5 }, 2.4, 'pop');
      Tx('a porta inteira cai', 500, 732, 2.5, { tam: 44, peso: 900, cor: RUIM });
      Tx('sintoma: a PON inteira junto', 500, 880, 2.8, { tam: 30, cor: BR });
    } else if (tipo === 'pon_resumo') {
      const linhas = [['1 porta PON', 'onde a PON começa', ACCc], ['1:8 × 1:16', '128 clientes · 24,3 dB · C+', '#ffb020'], ['rede passiva', 'splitter é só vidro', BR], ['↓ 1490 nm', 'para todos, criptografado', ACCc], ['↑ 1310 nm', 'cada ONU na sua vez', '#ffb020'], ['caiu tudo junto?', 'olhe a PON inteira', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 520, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'vlan_tag') {
      // #11: o quadro Ethernet com a tag 802.1Q (4 bytes) entre o MAC de origem e o tipo; dentro, o VLAN ID (12 bits)
      const campos = [['destino', 6, BR], ['origem', 6, BR], ['802.1Q', 4, '#2f7bff'], ['tipo', 2, BR], ['dados', 10, DIM], ['FCS', 4, BR]];
      let x = 40; const esc = 920 / 32, Y = 260;
      campos.forEach(([n, b, cor], k) => { const w = b * esc, tg = n === '802.1Q', t = tg ? 1.4 : 0.2 + k * 0.12;
        add('rect', 0, { x, y: Y, width: w - 6, height: 120, rx: 10, fill: tg ? 'rgba(47,123,255,.35)' : 'rgba(255,255,255,.05)', stroke: cor, 'stroke-width': tg ? 6 : 3 }, t, 'pop');
        Tx(n, x + (w - 6) / 2, Y + 72, t + 0.05, { tam: tg ? 24 : 22, peso: 900, cor: tg ? '#e8ecf2' : BR });
        Tx(b + ' B', x + (w - 6) / 2, Y + 160, t + 0.1, { tam: 20, cor: DIM, mono: true }); x += w; });
      Tx('quadro Ethernet', 500, 200, 0.1, { tam: 30, cor: BR });
      const tx0 = 40 + 12 * esc, tx1 = tx0 + 4 * esc - 6;
      Pth(`M${tx0} ${Y + 120} L120 560 M${tx1} ${Y + 120} L880 560`, '#2f7bff', 4, 1.8);
      const sub = [['TPID 0x8100', 16, BR], ['PRI', 3, '#ffb020'], ['', 1, DIM], ['VLAN ID', 12, OK]];
      let x2 = 120; const e2 = 760 / 32;
      sub.forEach(([n, b, cor], k) => { const w = b * e2, t = 2.1 + k * 0.2;
        add('rect', 0, { x: x2, y: 560, width: w - 4, height: 110, rx: 8, fill: n === 'VLAN ID' ? 'rgba(61,255,154,.18)' : 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': n === 'VLAN ID' ? 6 : 3 }, t, 'pop');
        if (n) Tx(n, x2 + (w - 4) / 2, 625, t + 0.05, { tam: 22, peso: 900, cor }); if (b > 1) Tx(b + ' bits', x2 + (w - 4) / 2, 710, t + 0.1, { tam: 18, cor: DIM, mono: true }); x2 += w; });
      add('rect', 0, { x: 120, y: 810, width: 760, height: 120, rx: 20, fill: 'rgba(47,123,255,.10)', stroke: '#2f7bff', 'stroke-width': 5 }, 3.0, 'pop');
      Tx('4 bytes com o número da VLAN', 500, 885, 3.1, { tam: 36, peso: 900 });
    } else if (tipo === 'vlan_ids') {
      // #11: 12 bits = 4096 valores; 0 e 4095 reservados → 1 a 4094; exemplo de plano por serviço
      Tx('1 a 4094', 500, 220, 0.2, { tam: 110, peso: 900, cor: OK });
      Tx('12 bits = 4096 números · 0 e 4095 reservados', 500, 300, 0.5, { tam: 24, cor: BR, mono: true });
      [[100, 'internet', '#2f7bff'], [200, 'telefone', '#ff8a1e'], [300, 'TV', '#b06bff']].forEach(([v, n, cor], k) => { const y = 420 + k * 170, t = 1.0 + k * 0.45;
        add('rect', 0, { x: 120, y, width: 760, height: 130, rx: 20, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 5 }, t, 'pop');
        add('rect', 0, { x: 150, y: y + 25, width: 200, height: 80, rx: 14, fill: cor }, t + 0.05, 'pop');
        Tx(String(v), 250, y + 82, t + 0.1, { tam: 50, peso: 900, cor: '#0b0d12', mono: true }); Tx(n, 400, y + 82, t + 0.15, { tam: 40, peso: 900, al: 'start' }); });
      Tx('exemplo: cada provedor tem o seu plano', 500, 960, 2.4, { tam: 26, cor: BR });
    } else if (tipo === 'vlan_nativa') {
      // #11: no trunk, a nativa passa sem etiqueta; nativa diferente nas pontas = tráfego cai na VLAN errada
      const ponta = (x, n, nat, t, cor) => { Rr(x, 200, 240, 170, cor, t); Tx(n, x + 120, 268, t + 0.05, { tam: 30, peso: 900 }); Tx('nativa ' + nat, x + 120, 330, t + 0.1, { tam: 26, cor: cor === RUIM ? RUIM : BR, mono: true }); };
      ponta(40, 'switch A', 1, 0.2, BR); ponta(720, 'switch B', 1, 0.3, BR);
      L(280, 285, 720, 285, '#e8ecf2', 10, 0.5); Tx('trunk', 500, 250, 0.55, { tam: 24, cor: BR });
      add('rect', 0, { x: 470, y: 262, width: 60, height: 46, rx: 8, fill: '#b98a52' }, 0.9, 'pop'); Tx('sem tag', 500, 350, 1.0, { tam: 22, cor: BR, mono: true });
      Tx('igual nas duas pontas ✓', 500, 440, 1.3, { tam: 32, peso: 900, cor: OK });
      Rr(40, 560, 240, 170, BR, 1.9); Tx('switch A', 160, 628, 1.95, { tam: 30, peso: 900 }); Tx('nativa 1', 160, 690, 2.0, { tam: 26, cor: BR, mono: true });
      Rr(720, 560, 240, 170, RUIM, 2.1); Tx('switch B', 840, 628, 2.15, { tam: 30, peso: 900 }); Tx('nativa 99', 840, 690, 2.2, { tam: 26, cor: RUIM, mono: true });
      L(280, 645, 720, 645, '#e8ecf2', 10, 2.3); add('rect', 0, { x: 470, y: 622, width: 60, height: 46, rx: 8, fill: '#b98a52' }, 2.5, 'pop');
      Tx('VLAN 1 vira VLAN 99 ✗', 500, 800, 2.8, { tam: 34, peso: 900, cor: RUIM });
      Tx('tráfego cai na VLAN errada', 500, 900, 3.1, { tam: 28, cor: BR });
    } else if (tipo === 'vlan_servicos') {
      // #11: OLT/switch → trunk → roteador do provedor; cada VLAN segue para o seu servidor
      Rr(40, 430, 200, 140, BR, 0.1); Tx('OLT', 140, 495, 0.15, { tam: 32, peso: 900 }); Tx('clientes', 140, 540, 0.2, { tam: 22, cor: BR });
      L(240, 500, 440, 500, '#e8ecf2', 12, 0.4); Tx('trunk', 340, 470, 0.45, { tam: 24, cor: BR });
      add('circle', 0, { cx: 470, cy: 500, r: 34, fill: ACCc }, 0.6, 'pop'); Tx('SW', 470, 512, 0.65, { tam: 26, peso: 900, cor: '#0b0d12' });
      [[180, 'concentrador', 'internet · 100', '#2f7bff'], [500, 'central de voz', 'telefone · 200', '#ff8a1e'], [820, 'servidor de vídeo', 'TV · 300', '#b06bff']].forEach(([y, a, b, cor], k) => { const t = 1.0 + k * 0.4;
        Pth(`M504 500 C600 500 600 ${y} 660 ${y}`, cor, 8, t); Rr(660, y - 70, 300, 140, cor, t + 0.15, 'rgba(255,255,255,.04)');
        Tx(a, 810, y - 8, t + 0.2, { tam: 26, peso: 900 }); Tx(b, 810, y + 40, t + 0.25, { tam: 22, cor, mono: true });
        Luz([[240, 500], [440, 500], [504, 500], [660, y]], 0.8 + k * 0.3, cor, 11); });
      Tx('problema numa não derruba a outra', 500, 1000, 2.4, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'vlan_broadcast') {
      // #11: broadcast inunda só as portas da mesma VLAN
      Rr(330, 380, 340, 160, BR, 0.1); Tx('switch', 500, 470, 0.15, { tam: 34, peso: 900 });
      const ps = [[90, 160, 100], [300, 160, 100], [700, 160, 200], [910, 160, 200], [90, 820, 300], [300, 820, 100], [700, 820, 300], [910, 820, 200]];
      const cor = { 100: '#2f7bff', 200: '#ff8a1e', 300: '#b06bff' };
      ps.forEach(([x, y, v], k) => { const t = 0.3 + k * 0.06; Pth(`M${x} ${y < 500 ? y + 50 : y - 50} L${Math.max(350, Math.min(650, x))} ${y < 500 ? 380 : 540}`, cor[v], 5, t);
        add('rect', 0, { x: x - 60, y: y - 50, width: 120, height: 100, rx: 14, fill: 'rgba(255,255,255,.04)', stroke: cor[v], 'stroke-width': 4 }, t + 0.1, 'pop'); Tx(String(v), x, y + 12, t + 0.15, { tam: 28, peso: 900, cor: cor[v], mono: true }); });
      Luz([[90, 210], [350, 380]], 1.2, '#ffffff', 14);
      [[300, 210], [300, 770]].forEach(([x, y], k) => Luz([[500, 460], [x, y]], 1.6 + k * 0.1, '#2f7bff', 14));
      Tx('broadcast da VLAN 100', 500, 90, 1.0, { tam: 30, peso: 900, cor: '#2f7bff' });
      add('rect', 0, { x: 120, y: 940, width: 760, height: 90, rx: 20, fill: 'rgba(47,123,255,.10)', stroke: '#2f7bff', 'stroke-width': 4 }, 2.2, 'pop');
      Tx('só as portas da VLAN 100 recebem', 500, 998, 2.3, { tam: 30, peso: 900 });
    } else if (tipo === 'vlan_resumo') {
      const linhas = [['VLAN', 'redes separadas no mesmo cabo', ACCc], ['tag 802.1Q', '4 bytes com o número (1 a 4094)', '#2f7bff'], ['access', 'uma VLAN, sem etiqueta', '#ffb020'], ['trunk', 'várias VLANs, etiquetadas', '#e8ecf2'], ['nativa', 'igual nas duas pontas', '#b06bff'], ['sem IP?', 'confira a VLAN do serviço', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 340, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'cabo_94') {
      // #12: link de 100 Mbps menos os cabeçalhos (Ethernet + IP + TCP ≈ 6%) = ~94 no teste; o mesmo em 1 giga dá ~940
      Tx('link de 100 Mbps', 500, 150, 0.2, { tam: 34, peso: 900, cor: BR });
      add('rect', 0, { x: 100, y: 200, width: 800, height: 110, rx: 14, fill: 'rgba(255,255,255,.05)', stroke: BR, 'stroke-width': 4 }, 0.3, 'pop');
      add('rect', 0, { x: 100, y: 200, width: 752, height: 110, rx: 14, fill: '#ffb020', stroke: 'none' }, 0.8, 'pop');
      add('rect', 0, { x: 852, y: 200, width: 48, height: 110, rx: 8, fill: DIM, stroke: 'none' }, 1.1, 'pop');
      Tx('94 dados', 470, 272, 0.9, { tam: 36, peso: 900, cor: '#0b0d12' }); Tx('cabeçalhos ≈ 6%', 876, 370, 1.2, { tam: 24, cor: BR, al: 'end' });
      Tx('94', 500, 590, 1.6, { tam: 190, peso: 900, cor: '#ffb020' }); Tx('= assinatura do link de 100', 500, 680, 1.9, { tam: 34, peso: 900 });
      add('rect', 0, { x: 120, y: 800, width: 760, height: 130, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 2.4, 'pop');
      Tx('link de 1 giga: ~940 no teste', 500, 882, 2.5, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'cabo_pares') {
      // #12: 4 pares, 8 fios (pinos T568B); 100BASE-TX usa laranja (1-2) e verde (3-6); 1000BASE-T usa os quatro, nos dois sentidos
      const pares = [['laranja', '1 · 2', '#ff7a1a', true], ['verde', '3 · 6', '#22b14c', true], ['azul', '4 · 5', '#2f6fe0', false], ['marrom', '7 · 8', '#9a6a44', false]];
      Tx('100 Mbps', 330, 120, 0.2, { tam: 32, peso: 900, cor: '#ffb020' }); Tx('1 Gbps', 790, 120, 0.3, { tam: 32, peso: 900, cor: OK });
      pares.forEach(([n, pin, cor, usa100], k) => { const y = 220 + k * 170, t = 0.4 + k * 0.2;
        Tx(n, 40, y + 12, t, { tam: 28, peso: 900, al: 'start', cor }); Tx('pinos ' + pin, 40, y + 56, t, { tam: 20, al: 'start', cor: DIM, mono: true });
        const rompido = n === 'azul';   // o mesmo par azul rompido do 3D: o fio liso tem um vão com o cobre exposto nas pontas
        if (rompido) {
          Pth(`M230 ${y - 10} C300 ${y - 30} 340 ${y + 10} 386 ${y - 5}`, cor, 9, t + 0.1);
          Pth(`M476 ${y - 4} C510 ${y + 6} 560 ${y + 10} 620 ${y - 10}`, cor, 9, t + 0.1);
          L(386, y - 5, 404, y - 6, "#d07a3a", 6, t + 0.2); L(458, y - 3, 476, y - 4, "#d07a3a", 6, t + 0.2);
          Tag('rompido', 431, y + 54, RUIM, t + 0.3);   // embaixo do fio: em cima fica o traço da coluna 100
        } else Pth(`M230 ${y - 10} C300 ${y - 30} 340 ${y + 10} 420 ${y - 10} S560 ${y + 10} 620 ${y - 10}`, cor, 9, t + 0.1);
        Pth(`M230 ${y + 14} C300 ${y + 34} 340 ${y - 6} 420 ${y + 14} S560 ${y - 6} 620 ${y + 14}`, '#eef0ee', 7, t + 0.15);
        Tx(usa100 ? '✓' : '—', 330, y - 40, 1.5 + k * 0.1, { tam: 30, peso: 900, cor: usa100 ? '#ffb020' : DIM });
        Tx(rompido ? '✗' : '✓ ⇄', 790, y + 14, 2.3 + k * 0.1, { tam: 36, peso: 900, cor: rompido ? RUIM : OK });
        if (usa100) Luz([[230, y], [620, y]], 1.6, '#ffb020', 10);
        Luz([[230, y + 8], [rompido ? 386 : 620, y + 8]], 2.6, rompido ? RUIM : OK, 9); });   // no azul a luz para no rompimento
      add('rect', 0, { x: 60, y: 900, width: 880, height: 100, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 4 }, 3.0, 'pop');
      Tx('giga precisa dos 4: azul rompido = 100', 500, 965, 3.1, { tam: 32, peso: 900, cor: RUIM });
    } else if (tipo === 'cabo_crimpagem') {
      // #12: ordem T568B dos 8 fios até os contatos; destrançado de no máximo ~13 mm; o mesmo padrão nas duas pontas
      const fios = [['#ff7a1a', 1], ['#ff7a1a', 0], ['#22b14c', 1], ['#2f6fe0', 0], ['#2f6fe0', 1], ['#22b14c', 0], ['#9a6a44', 1], ['#9a6a44', 0]];
      Rr(250, 120, 500, 330, BR, 0.2, 'rgba(216,236,255,.06)'); Tx('RJ45 · T568B', 500, 100, 0.25, { tam: 26, cor: BR });
      fios.forEach(([cor, br], i) => { const x = 300 + i * 57, t = 0.4 + i * 0.08;
        add('rect', 0, { x: x - 14, y: 140, width: 28, height: 60, rx: 4, fill: '#d4a640', stroke: 'none' }, t + 0.6, 'pop');
        Tx(String(i + 1), x, 240, t + 0.7, { tam: 22, peso: 900, cor: '#0b0d12', mono: true });
        L(x, 260, x, 600, br ? '#eef0ee' : cor, 22, t);
        if (br) for (let y = 280; y < 600; y += 36) L(x - 9, y, x + 9, y + 18, cor, 7, t + 0.05); });
      Pth('M790 450 L820 450 L820 600 L790 600', OK, 5, 1.8); Tx('≤ 13 mm', 840, 540, 1.9, { tam: 30, peso: 900, cor: OK, al: 'start' }); Tx('destrançado', 840, 580, 1.95, { tam: 22, cor: BR, al: 'start' });
      add('rect', 0, { x: 260, y: 600, width: 480, height: 150, rx: 18, fill: '#9aa3ad', stroke: 'none' }, 1.2, 'pop'); Tx('capa dentro do conector', 500, 690, 1.3, { tam: 24, peso: 900, cor: '#0b0d12' });
      add('rect', 0, { x: 120, y: 820, width: 760, height: 130, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 2.4, 'pop');
      Tx('A ou B: o mesmo nas duas pontas', 500, 902, 2.5, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'cabo_cca') {
      // #12: cobre maciço x CCA (alumínio revestido de cobre): resistência maior, mais perda, link cai para 100
      const corte = (cx, nome, cca, cor, t) => {
        add('circle', 0, { cx, cy: 330, r: 150, fill: '#2f6fe0', stroke: 'none' }, t, 'pop');
        add('circle', 0, { cx, cy: 330, r: 88, fill: cca ? '#d07a3a' : '#d07a3a', stroke: 'none' }, t + 0.1, 'pop');
        if (cca) add('circle', 0, { cx, cy: 330, r: 76, fill: '#c9ced6', stroke: 'none' }, t + 0.2, 'pop');
        Tx(nome, cx, 560, t + 0.2, { tam: 34, peso: 900, cor }); };
      corte(260, 'cobre maciço', false, OK, 0.2); corte(740, 'CCA', true, RUIM, 0.9);
      Tx('alumínio', 740, 342, 1.2, { tam: 24, peso: 900, cor: '#0b0d12' }); Tx('casca de cobre', 740, 150, 1.3, { tam: 22, cor: '#ffb020' });
      [['resistência', '1×', '≈ 1,5×'], ['perda', 'baixa', 'alta'], ['gigabit', 'segura', 'cai para 100']].forEach(([a, b, c2], k) => { const y = 660 + k * 90, t = 1.8 + k * 0.3;
        Tx(a, 500, y, t, { tam: 26, cor: BR }); Tx(b, 260, y, t + 0.05, { tam: 30, peso: 900, cor: OK }); Tx(c2, 740, y, t + 0.1, { tam: 30, peso: 900, cor: RUIM }); });
      Tx('na bobina: procure "cobre" ou "Cu"', 500, 970, 2.8, { tam: 28, peso: 900 });
    } else if (tipo === 'cabo_link') {
      // #12: onde ler a velocidade negociada: status da placa no computador e tela das portas no roteador
      Rr(60, 110, 880, 330, BR, 0.2); Tx('computador · status da placa de rede', 500, 170, 0.3, { tam: 26, cor: BR });
      Tx('Velocidade', 120, 290, 0.5, { tam: 34, peso: 900, al: 'start', cor: BR });
      add('rect', 0, { x: 520, y: 235, width: 360, height: 90, rx: 14, fill: OK, stroke: 'none' }, 0.8, 'pop'); Tx('1,0 Gbps', 700, 296, 0.85, { tam: 40, peso: 900, cor: '#0b0d12', mono: true });
      Tx('100 Mbps = link de 100', 500, 400, 1.1, { tam: 26, cor: '#ffb020' });
      Rr(60, 520, 880, 330, BR, 1.4); Tx('roteador · tela das portas', 500, 580, 1.5, { tam: 26, cor: BR });
      [['LAN1', '1000M', OK], ['LAN2', '100M', '#ffb020'], ['LAN3', '—', DIM], ['LAN4', '—', DIM]].forEach(([p, v, cor], k) => { const x = 140 + k * 210, t = 1.7 + k * 0.15;
        add('rect', 0, { x: x - 80, y: 640, width: 160, height: 150, rx: 14, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 5 }, t, 'pop');
        Tx(p, x, 700, t + 0.05, { tam: 26, peso: 900 }); Tx(v, x, 760, t + 0.1, { tam: 28, peso: 900, cor, mono: true }); });
      Tx('tem que aparecer mil', 500, 960, 2.6, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'cabo_resumo') {
      const linhas = [['94 Mbps', 'é link de 100', '#ffb020'], ['1 giga', 'precisa dos 4 pares', OK], ['crimpagem', 'mesmo padrão, destrance pouco', ACCc], ['categoria', 'Cat5e ou Cat6, nada de CCA', '#e8ecf2'], ['distância', 'até 100 m por lance', '#b06bff'], ['portas', 'gigabit nas duas pontas', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 340, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'ip_octetos') {
      // #14: IPv4 = 4 números (octetos) de 0 a 255 separados por ponto; 8 bits cada, 32 no total
      Tx('192.168.1.10', 500, 190, 0.2, { tam: 86, peso: 900, mono: true, cor: '#e8ecf2' });
      ['192', '168', '1', '10'].forEach((n, k) => { const x = 140 + k * 240, t = 0.8 + k * 0.3;
        add('rect', 0, { x: x - 95, y: 320, width: 190, height: 150, rx: 18, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 5 }, t, 'pop');
        Tx(n, x, 420, t + 0.05, { tam: 56, peso: 900, mono: true, cor: ACCc });
        Tx('0 a 255', x, 530, t + 0.1, { tam: 26, peso: 900, cor: BR }); Tx('8 bits', x, 580, t + 0.15, { tam: 22, cor: DIM });
        if (k < 3) Tx('.', x + 120, 430, t + 0.1, { tam: 70, peso: 900, cor: BR }); });
      add('rect', 0, { x: 120, y: 700, width: 760, height: 140, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 2.2, 'pop');
      Tx('4 números · separados por ponto', 500, 787, 2.3, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'ip_mascara') {
      // #14: a máscara 255.255.255.0 marca os 3 primeiros números como rede e o último como aparelho
      const col = (k) => 150 + k * 233;
      Tx('IP', 60, 230, 0.2, { tam: 28, peso: 900, al: 'start', cor: DIM }); Tx('máscara', 60, 420, 0.3, { tam: 28, peso: 900, al: 'start', cor: DIM });
      ['192', '168', '1', '10'].forEach((n, k) => Tx(n, col(k) + 90, 230, 0.4 + k * 0.1, { tam: 52, peso: 900, mono: true, cor: k < 3 ? ACCc : OK }));
      ['255', '255', '255', '0'].forEach((n, k) => Tx(n, col(k) + 90, 420, 0.9 + k * 0.1, { tam: 52, peso: 900, mono: true, cor: k < 3 ? ACCc : OK }));
      add('rect', 0, { x: col(0) - 10, y: 140, width: 3 * 233 - 20, height: 330, rx: 22, fill: 'rgba(25,195,255,.07)', stroke: ACCc, 'stroke-width': 4 }, 1.5, 'pop');
      add('rect', 0, { x: col(3) - 10, y: 140, width: 210, height: 330, rx: 22, fill: 'rgba(61,255,154,.07)', stroke: OK, 'stroke-width': 4 }, 1.9, 'pop');
      Tag('rede', col(0) + 340, 560, ACCc, 1.7); Tag('aparelho', col(3) + 95, 560, OK, 2.1);
      Tx('255 = parte da rede', 500, 720, 2.5, { tam: 32, peso: 900, cor: ACCc }); Tx('0 = parte do aparelho', 500, 790, 2.7, { tam: 32, peso: 900, cor: OK });
    } else if (tipo === 'ip_hosts') {
      // #14: numa /24, o último número vai de 0 a 255: .0 é a rede, .255 o broadcast, sobram 254 aparelhos (.1 a .254)
      const caixa = (x, w, top, sub, cor, t) => { add('rect', 0, { x, y: 200, width: w, height: 230, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 5 }, t, 'pop');
        Tx(top, x + w / 2, 300, t + 0.05, { tam: 40, peso: 900, mono: true, cor }); Tx(sub, x + w / 2, 380, t + 0.1, { tam: 26, peso: 900, cor: BR }); };
      Tx('192.168.1.___', 500, 130, 0.2, { tam: 44, peso: 900, mono: true, cor: ACCc });
      caixa(40, 200, '.0', 'a rede', DIM, 0.5); caixa(270, 460, '.1 … .254', 'aparelhos', OK, 1.0); caixa(760, 200, '.255', 'broadcast', '#ffb020', 1.6);
      Tx('254', 500, 640, 2.2, { tam: 170, peso: 900, cor: OK }); Tx('aparelhos cabem numa /24', 500, 740, 2.4, { tam: 34, peso: 900 });
      for (let i = 0; i < 12; i++) add('circle', 0, { cx: 300 + i * 36, cy: 860, r: 11, fill: OK, stroke: 'none' }, 2.6 + i * 0.05, 'pop');
    } else if (tipo === 'ip_faixas') {
      // #14: 192.168.1.10/24 e 192.168.0.20/24: o terceiro número muda, então são redes diferentes (sem ping direto).
      // Prévia 1 (09/12): o destaque estava fora do terceiro número. O IP é escrito em 3 pedaços em fonte mono
      // (avanço de 0,602 em por caractere) e o quadro do destaque usa a mesma conta, então cai em cima do número.
      const TAM = 32, CW = 0.602 * Math.round(TAM * 1.35);
      const disp = (x, nome, ip, t, ruim) => { Rr(x, 150, 400, 300, ruim ? RUIM : ACCc, t);
        Tx(nome, x + 200, 220, t + 0.05, { tam: 30, peso: 900 });
        const [a, b, c, d] = ip.split('.'), cor = ruim ? RUIM : ACCc, x0 = x + 200 - ip.length * CW / 2, xo = x0 + (a.length + b.length + 2) * CW;
        add('rect', 0, { x: xo - 8, y: 274, width: c.length * CW + 16, height: 66, rx: 10, fill: 'rgba(255,176,32,.22)', stroke: '#ffb020', 'stroke-width': 4 }, 1.4, 'pop');
        Tx(`${a}.${b}.`, x0, 320, t + 0.1, { tam: TAM, peso: 900, mono: true, al: 'start', cor });
        Tx(c, xo, 320, t + 0.1, { tam: TAM, peso: 900, mono: true, al: 'start', cor: '#ffb020' });
        Tx(`.${d}`, xo + c.length * CW, 320, t + 0.1, { tam: TAM, peso: 900, mono: true, al: 'start', cor });
        Tx('/24', x + 200, 395, t + 0.15, { tam: 28, peso: 900, mono: true, cor: BR }); };
      disp(60, 'notebook', '192.168.1.10', 0.3, false); disp(540, 'computador', '192.168.0.20', 0.7, true);   // os mesmos IPs da mesa em 3D
      Tx('o terceiro número muda: 1 ≠ 0', 500, 540, 1.6, { tam: 34, peso: 900, cor: '#ffb020' });
      Pth('M260 640 L740 640', DIM, 8, 2.0); Tx('✗', 500, 660, 2.3, { tam: 80, peso: 900, cor: RUIM }); Luz([[260, 640], [470, 640]], 2.0, RUIM, 12);
      add('rect', 0, { x: 120, y: 780, width: 760, height: 140, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.6, 'pop');
      Tx('redes diferentes: sem ping', 500, 867, 2.7, { tam: 34, peso: 900, cor: RUIM });
    } else if (tipo === 'ip_gateway_errado') {
      // #14: gateway errado: dentro de casa tudo funciona (mesma rede), mas a saída para a internet não
      Rr(60, 110, 880, 150, BR, 0.2); Tx('computador', 230, 175, 0.3, { tam: 28, peso: 900 }); Tx('gateway: 192.168.1.254', 230, 225, 0.4, { tam: 22, mono: true, cor: RUIM });
      Tx('roteador', 720, 175, 0.5, { tam: 28, peso: 900 }); Tx('192.168.1.1', 720, 225, 0.6, { tam: 22, mono: true, cor: OK });
      Rr(80, 400, 300, 150, OK, 1.0); Tx('impressora', 230, 485, 1.1, { tam: 30, peso: 900, cor: OK });
      Pth('M230 260 L230 400', OK, 7, 1.0); Luz([[230, 262], [230, 398]], 1.2, OK, 11); Tx('✓', 300, 340, 1.4, { tam: 50, peso: 900, cor: OK });
      Rr(620, 400, 300, 150, RUIM, 1.6); Tx('internet', 770, 485, 1.7, { tam: 32, peso: 900, cor: RUIM });
      Pth('M330 230 C500 320 600 330 720 400', DIM, 7, 1.8); Luz([[330, 232], [520, 316]], 2.0, RUIM, 11); Tx('✗', 560, 330, 2.3, { tam: 60, peso: 900, cor: RUIM });
      add('rect', 0, { x: 80, y: 680, width: 840, height: 230, rx: 20, fill: 'rgba(255,176,32,.08)', stroke: '#ffb020', 'stroke-width': 5 }, 2.7, 'pop');
      Tx('casa funciona, internet não', 500, 770, 2.8, { tam: 36, peso: 900, cor: '#ffb020' }); Tx('confira o gateway: o IP do roteador', 500, 850, 3.0, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'ip_duplicado') {
      // #14: dois aparelhos com o mesmo IP brigam pelo endereço: a conexão cai e volta, ora num, ora no outro
      [[70, 'celular', 0.3], [560, 'notebook', 0.7]].forEach(([x, n, t]) => { Rr(x, 160, 370, 260, '#ffb020', t);
        Tx(n, x + 185, 240, t + 0.05, { tam: 30, peso: 900 }); Tx('192.168.1.50', x + 185, 330, t + 0.1, { tam: 36, peso: 900, mono: true, cor: '#ffb020' }); });
      Tx('=', 500, 320, 1.2, { tam: 80, peso: 900, cor: RUIM });
      [['conectado', 'caiu', 1.6], ['caiu', 'conectado', 2.2], ['conectado', 'caiu', 2.8]].forEach(([a, b, t], k) => { const y = 520 + k * 80;
        Tx(a, 255, y, t, { tam: 28, peso: 900, cor: a === 'caiu' ? RUIM : OK }); Tx(b, 745, y, t, { tam: 28, peso: 900, cor: b === 'caiu' ? RUIM : OK }); });
      add('rect', 0, { x: 120, y: 790, width: 760, height: 140, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 3.2, 'pop');
      Tx('um IP para cada aparelho', 500, 877, 3.3, { tam: 34, peso: 900, cor: RUIM });
    } else if (tipo === 'ip_resumo') {
      const linhas = [['IP', 'identifica o aparelho', ACCc], ['máscara', 'separa rede e aparelho', OK], ['/24', '255.255.255.0', '#e8ecf2'], ['mesma rede', 'mesma faixa e máscara', '#ffb020'], ['gateway', 'a saída: o roteador (.1)', '#b06bff'], ['ipconfig', 'mostra os três', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 370, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (['dhcp_discover', 'dhcp_offer', 'dhcp_request', 'dhcp_ack'].includes(tipo)) {
      // #15: o DORA como troca de mensagens entre o notebook e o roteador (servidor DHCP). Cada cena acende a sua
      // mensagem; as anteriores ficam apagadas em cima e as seguintes ainda não aparecem.
      const k = ['dhcp_discover', 'dhcp_offer', 'dhcp_request', 'dhcp_ack'].indexOf(tipo), AM = '#ffb020';
      Rr(40, 110, 330, 150, BR, 0.1); Tx('notebook', 205, 175, 0.15, { tam: 30, peso: 900 }); Tx(k === 3 ? '192.168.1.105' : 'sem IP', 205, 225, k === 3 ? 1.6 : 0.2, { tam: 24, peso: 900, mono: true, cor: k === 3 ? OK : RUIM });
      Rr(630, 110, 330, 150, ACCc, 0.2); Tx('roteador', 795, 175, 0.25, { tam: 30, peso: 900 }); Tx('servidor DHCP', 795, 225, 0.3, { tam: 24, peso: 900, cor: ACCc });
      Pth('M205 270 L205 790', DIM, 4, 0.3); Pth('M795 270 L795 790', DIM, 4, 0.3);
      const msg = [['Discover', 'para todos', AM, 1], ['Offer', 'oferta', OK, -1], ['Request', 'para todos', ACCc, 1], ['Ack', 'confirmado', OK, -1]];
      msg.forEach(([n, sub, cor, dir], i) => { if (i > k) return;
        const y = 350 + i * 120, at = i === k, c2 = at ? cor : DIM, t = at ? 0.6 : 0.35 + i * 0.05, x0 = dir > 0 ? 215 : 785, x1 = dir > 0 ? 785 : 215;
        Pth(`M${x0} ${y} L${x1 - dir * 22} ${y}`, c2, at ? 8 : 5, t);
        add('path', 0, { d: `M${x1} ${y} l${-dir * 30} -16 l0 32 z`, fill: c2, stroke: 'none' }, t + 0.3, 'pop');
        Tx(`${i + 1}. ${n}`, 500, y - 24, t, { tam: at ? 36 : 28, peso: 900, cor: c2 });
        Tx(sub, 500, y + 44, t + 0.1, { tam: 22, peso: 900, cor: at ? BR : DIM });
        if (at) Luz([[x0, y], [x1, y]], 0.9, cor, 13); });
      const det = [['grito para a rede inteira:', 'tem servidor DHCP aí?'], ['IP 192.168.1.105 · máscara /24', 'gateway e DNS 192.168.1.1'], ['aceito o 192.168.1.105', 'e aviso a rede inteira'], ['confirmado: o IP é seu', 'Discover, Offer, Request, Ack = DORA']][k];
      add('rect', 0, { x: 60, y: 820, width: 880, height: 140, rx: 20, fill: 'rgba(255,255,255,.04)', stroke: msg[k][2], 'stroke-width': 5 }, 1.4, 'pop');
      Tx(det[0], 500, 878, 1.5, { tam: 32, peso: 900, cor: msg[k][2] }); Tx(det[1], 500, 932, 1.6, { tam: 26, peso: 900, cor: BR });
    } else if (tipo === 'dhcp_sem_resposta') {
      // #15: o Discover sai e ninguém responde (169.254); as quatro causas mais comuns
      Rr(60, 130, 300, 150, RUIM, 0.2); Tx('notebook', 210, 195, 0.25, { tam: 30, peso: 900 }); Tx('Discover…', 210, 245, 0.3, { tam: 24, peso: 900, cor: '#ffb020' });
      Rr(640, 130, 300, 150, DIM, 0.4); Tx('servidor DHCP', 790, 205, 0.45, { tam: 28, peso: 900, cor: DIM }); Tx('?', 790, 255, 0.5, { tam: 40, peso: 900, cor: DIM });
      Pth('M370 205 L630 205', DIM, 6, 0.6); Luz([[370, 205], [480, 205]], 0.6, '#ffb020', 11); Tx('✗', 500, 225, 1.0, { tam: 64, peso: 900, cor: RUIM });
      [['DHCP desligado', 'no roteador'], ['cabo ou porta', 'com defeito'], ['VLAN errada', 'no caminho até o servidor'], ['faixa esgotada', 'todos os IPs emprestados']].forEach(([a, b], i) => {
        const x = 60 + (i % 2) * 460, y = 360 + Math.floor(i / 2) * 200, t = 1.3 + i * 0.35;
        add('rect', 0, { x, y, width: 420, height: 170, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: '#ffb020', 'stroke-width': 4 }, t, 'pop');
        Tx(a, x + 210, y + 75, t + 0.05, { tam: 34, peso: 900, cor: '#ffb020' }); Tx(b, x + 210, y + 125, t + 0.1, { tam: 24, peso: 900, cor: BR }); });
      add('rect', 0, { x: 120, y: 790, width: 760, height: 140, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.9, 'pop');
      Tx('resultado: 169.254.x.x', 500, 877, 3.0, { tam: 38, peso: 900, mono: true, cor: RUIM });
    } else if (tipo === 'dhcp_dois_servidores') {
      // #15: um segundo roteador ligado pela porta LAN também é servidor DHCP: metade da casa pega 10.0.0.x, sem internet
      const AM = '#ffb020';
      Rr(40, 110, 400, 170, OK, 0.2); Tx('roteador', 240, 180, 0.25, { tam: 32, peso: 900, cor: OK }); Tx('192.168.1.x', 240, 228, 0.3, { tam: 22, peso: 900, mono: true, cor: OK }); Tx('com internet', 240, 262, 0.35, { tam: 18, peso: 900, cor: BR });
      Rr(560, 110, 400, 170, AM, 0.9); Tx('2º roteador', 760, 180, 0.95, { tam: 32, peso: 900, cor: AM }); Tx('10.0.0.x', 760, 228, 1.0, { tam: 22, peso: 900, mono: true, cor: AM }); Tx('sem internet', 760, 262, 1.05, { tam: 18, peso: 900, cor: BR });
      Pth('M440 195 L560 195', AM, 7, 1.1); Tx('LAN', 500, 175, 1.2, { tam: 22, peso: 900, cor: AM });
      [['notebook', '192.168.1.105', OK, 140], ['celular', '192.168.1.106', OK, 380], ['TV', '10.0.0.12', AM, 620], ['videogame', '10.0.0.13', AM, 860]].forEach(([n, ip, cor, x], i) => {
        const t = 1.6 + i * 0.3, y = 520, de = cor === OK ? 240 : 760;
        Pth(`M${de} 280 L${x} ${y - 80}`, cor, 5, t - 0.2); Luz([[de, 282], [x, y - 82]], t, cor, 10);
        add('rect', 0, { x: x - 110, y: y - 80, width: 220, height: 170, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 5 }, t, 'pop');
        Tx(n, x, y - 10, t + 0.05, { tam: 26, peso: 900 }); Tx(ip, x, y + 50, t + 0.1, { tam: 17, peso: 900, mono: true, cor }); });
      Tx('metade da casa com IP errado', 500, 710, 2.9, { tam: 34, peso: 900, cor: AM });
      add('rect', 0, { x: 100, y: 790, width: 800, height: 140, rx: 20, fill: 'rgba(255,176,32,.08)', stroke: AM, 'stroke-width': 5 }, 3.2, 'pop');
      Tx('no 2º roteador: DHCP desligado', 500, 877, 3.3, { tam: 34, peso: 900, cor: AM });
    } else if (tipo === 'dhcp_resumo') {
      const linhas = [['DHCP', 'IP, máscara, gateway e DNS', ACCc], ['DORA', 'Discover Offer Request Ack', OK], ['concessão', 'tem prazo, renova na metade', '#e8ecf2'], ['169.254', 'o DHCP não respondeu', RUIM], ['dois DHCP', 'parte da casa com IP errado', '#ffb020'], ['ipconfig', '/release e /renew', '#b06bff']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 340, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'dns_consulta') {
      // #16: o aparelho pergunta o IP do nome ao servidor DNS e só depois conecta no site
      const AM = '#ffb020';
      Rr(40, 120, 280, 150, BR, 0.2); Tx('aparelho', 180, 190, 0.25, { tam: 30, peso: 900 }); Tx('192.168.1.105', 180, 238, 0.3, { tam: 20, peso: 900, mono: true, cor: DIM });
      Rr(680, 120, 280, 150, ACCc, 0.3); Tx('servidor DNS', 820, 190, 0.35, { tam: 30, peso: 900, cor: ACCc }); Tx('agenda', 820, 238, 0.4, { tam: 22, peso: 900, cor: BR });
      Pth('M330 180 L670 180', AM, 6, 0.6); Luz([[330, 180], [670, 180]], 0.7, AM, 12); Tx('exemplo.com.br = ?', 500, 160, 0.7, { tam: 26, peso: 900, mono: true, cor: AM });
      Pth('M670 235 L330 235', OK, 6, 1.4); Luz([[670, 235], [330, 235]], 1.5, OK, 12); Tx('203.0.113.10', 500, 280, 1.5, { tam: 28, peso: 900, mono: true, cor: OK });
      add('rect', 0, { x: 120, y: 380, width: 760, height: 120, rx: 20, fill: 'rgba(25,195,255,.06)', stroke: ACCc, 'stroke-width': 4 }, 2.0, 'pop');
      Tx('nome que a gente decora', 500, 432, 2.1, { tam: 28, peso: 900, cor: BR }); Tx('→ IP que a rede usa', 500, 478, 2.2, { tam: 28, peso: 900, cor: ACCc });
      Rr(40, 600, 280, 150, BR, 2.5); Tx('aparelho', 180, 690, 2.55, { tam: 30, peso: 900 });
      Rr(680, 600, 280, 150, OK, 2.6); Tx('site', 820, 670, 2.65, { tam: 30, peso: 900, cor: OK }); Tx('203.0.113.10', 820, 715, 2.7, { tam: 20, peso: 900, mono: true, cor: BR });
      Pth('M330 675 L670 675', OK, 7, 2.8); Luz([[330, 675], [670, 675]], 2.9, OK, 12);
      Tx('só depois da resposta ele conecta', 500, 860, 3.1, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'dns_hierarquia') {
      // #16: o servidor que não sabe pergunta em ordem: raiz, depois o do final (.br), depois o do domínio
      const AM = '#ffb020', RX = '#b06bff';
      Rr(330, 110, 340, 130, ACCc, 0.2); Tx('DNS do provedor', 500, 165, 0.25, { tam: 28, peso: 900, cor: ACCc }); Tx('não sabe ainda', 500, 210, 0.3, { tam: 22, peso: 900, cor: BR });
      [['. raiz', 'quem cuida do .br?', RX, 160], ['.br', 'quem cuida do exemplo?', OK, 500], ['exemplo.com.br', 'IP: 203.0.113.10', AM, 840]].forEach(([n, r, cor, x], i) => {
        const t = 0.9 + i * 0.8, y = 470;
        Pth(`M500 240 L${x} ${y - 80}`, cor, 5, t - 0.2); Luz([[500, 242], [x, y - 82]], t, cor, 11);
        add('rect', 0, { x: x - 150, y: y - 80, width: 300, height: 150, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 5 }, t, 'pop');
        Tx(`${i + 1}º`, x, y - 22, t + 0.05, { tam: 26, peso: 900, cor: DIM }); Tx(n, x, y + 28, t + 0.05, { tam: n.length > 6 ? 26 : 38, peso: 900, mono: true, cor });
        Tx(r, x, y + 130, t + 0.2, { tam: 20, peso: 900, cor: BR }); });
      add('rect', 0, { x: 120, y: 760, width: 760, height: 150, rx: 20, fill: 'rgba(255,176,32,.08)', stroke: AM, 'stroke-width': 5 }, 3.4, 'pop');
      Tx('raiz → .br → domínio', 500, 830, 3.5, { tam: 38, peso: 900, cor: AM }); Tx('o último responde o IP', 500, 880, 3.6, { tam: 26, peso: 900, cor: BR });
    } else if (tipo === 'dns_cache') {
      // #16: a resposta fica guardada (cache) por um tempo; a segunda visita nem sai de casa
      const AM = '#ffb020';
      Tx('1ª visita', 120, 160, 0.2, { tam: 30, peso: 900, al: 'start', cor: AM });
      [['aparelho', 140], ['DNS', 420], ['raiz · .br · domínio', 760]].forEach(([n, x], i) => { Rr(x - 120, 190, 240, 100, BR, 0.3 + i * 0.1); Tx(n, x, 250, 0.35 + i * 0.1, { tam: n.length > 10 ? 18 : 26, peso: 900 }); });
      Pth('M260 240 L300 240', AM, 5, 0.7); Pth('M540 240 L640 240', AM, 5, 0.8); Luz([[260, 240], [300, 240], [540, 240], [640, 240]], 0.9, AM, 10);
      Tx('demora mais', 500, 350, 1.2, { tam: 26, peso: 900, cor: AM });
      add('rect', 0, { x: 150, y: 410, width: 700, height: 130, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.6, 'pop');
      Tx('cache', 500, 460, 1.7, { tam: 30, peso: 900, cor: OK }); Tx('exemplo.com.br → 203.0.113.10', 500, 510, 1.8, { tam: 26, peso: 900, mono: true, cor: BR });
      Tx('2ª visita', 120, 630, 2.2, { tam: 30, peso: 900, al: 'start', cor: OK });
      Rr(20, 660, 240, 100, BR, 2.3); Tx('aparelho', 140, 720, 2.35, { tam: 26, peso: 900 });
      Rr(300, 660, 240, 100, OK, 2.4); Tx('cache', 420, 720, 2.45, { tam: 26, peso: 900, cor: OK });
      Pth('M260 710 L300 710', OK, 6, 2.5); Luz([[260, 710], [300, 710]], 2.6, OK, 10);
      Tx('resposta na hora', 780, 720, 2.6, { tam: 30, peso: 900, cor: OK });
      Tx('guardada por um tempo (TTL)', 500, 870, 3.0, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'dns_teste_ping') {
      // #16: o teste prometido: ping num IP fixo responde, ping num nome não encontra o host -> é DNS
      Rr(40, 110, 920, 260, OK, 0.2); Tx('1. ping 8.8.8.8', 80, 180, 0.3, { tam: 34, peso: 900, mono: true, al: 'start', cor: BR });
      Tx('Resposta: tempo=14ms', 80, 250, 0.6, { tam: 30, peso: 900, mono: true, al: 'start', cor: OK }); Tx('✓', 880, 250, 0.8, { tam: 60, peso: 900, cor: OK });
      Tx('a conexão está lá', 80, 320, 0.9, { tam: 24, peso: 900, al: 'start', cor: DIM });
      Rr(40, 410, 920, 260, RUIM, 1.4); Tx('2. ping exemplo.com.br', 80, 480, 1.5, { tam: 34, peso: 900, mono: true, al: 'start', cor: BR });
      Tx('não encontrou o host', 80, 550, 1.8, { tam: 30, peso: 900, mono: true, al: 'start', cor: RUIM }); Tx('✗', 880, 550, 2.0, { tam: 60, peso: 900, cor: RUIM });
      Tx('o nome não virou IP', 80, 620, 2.1, { tam: 24, peso: 900, al: 'start', cor: DIM });
      add('rect', 0, { x: 120, y: 750, width: 760, height: 150, rx: 20, fill: 'rgba(255,176,32,.08)', stroke: '#ffb020', 'stroke-width': 5 }, 2.6, 'pop');
      Tx('IP responde, nome não = DNS', 500, 840, 2.7, { tam: 36, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'dns_nslookup') {
      // #16: o nslookup mostra qual servidor respondeu e o IP do nome (ou o tempo esgotado, se não respondeu)
      Rr(40, 110, 920, 420, BR, 0.2); Tx('C:\\> nslookup exemplo.com.br', 80, 180, 0.3, { tam: 28, peso: 900, mono: true, al: 'start', cor: BR });
      Tx('Servidor:', 80, 270, 0.7, { tam: 28, peso: 900, mono: true, al: 'start', cor: DIM }); Tx('dns.provedor', 340, 270, 0.75, { tam: 28, peso: 900, mono: true, al: 'start', cor: '#b06bff' });
      Tx('Nome:', 80, 360, 1.0, { tam: 28, peso: 900, mono: true, al: 'start', cor: DIM }); Tx('exemplo.com.br', 340, 360, 1.05, { tam: 28, peso: 900, mono: true, al: 'start', cor: BR });
      Tx('Address:', 80, 450, 1.3, { tam: 28, peso: 900, mono: true, al: 'start', cor: DIM }); Tx('203.0.113.10', 340, 450, 1.35, { tam: 28, peso: 900, mono: true, al: 'start', cor: OK });
      Tag('quem respondeu', 770, 270, '#b06bff', 1.8); Tag('a resposta', 770, 450, OK, 2.1);
      add('rect', 0, { x: 80, y: 640, width: 840, height: 220, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.6, 'pop');
      Tx('sem resposta:', 500, 720, 2.7, { tam: 30, peso: 900, cor: BR }); Tx('"Tempo limite esgotado"', 500, 790, 2.8, { tam: 32, peso: 900, mono: true, cor: RUIM });
    } else if (tipo === 'dns_flush') {
      // #16: trocou o DNS e o site continua estranho: limpar o cache do aparelho
      Rr(40, 120, 920, 260, BR, 0.2); Tx('C:\\> ipconfig /flushdns', 80, 200, 0.3, { tam: 32, peso: 900, mono: true, al: 'start', cor: BR });
      Tx('Liberação bem-sucedida do', 80, 270, 0.9, { tam: 28, peso: 900, mono: true, al: 'start', cor: OK }); Tx('Cache do DNS Resolver.', 80, 320, 1.0, { tam: 28, peso: 900, mono: true, al: 'start', cor: OK });
      Rr(60, 470, 380, 200, RUIM, 1.5); Tx('cache velho', 250, 545, 1.55, { tam: 30, peso: 900, cor: RUIM }); Tx('IP antigo do site', 250, 600, 1.6, { tam: 22, peso: 900, cor: BR });
      Pth('M450 570 L550 570', BR, 7, 1.9); add('path', 0, { d: 'M560 570 l-26 -16 l0 32 z', fill: BR, stroke: 'none' }, 2.0, 'pop');
      Rr(560, 470, 380, 200, OK, 2.2); Tx('cache limpo', 750, 545, 2.25, { tam: 30, peso: 900, cor: OK }); Tx('pergunta de novo', 750, 600, 2.3, { tam: 22, peso: 900, cor: BR });
      Tx('só limpa o cache do aparelho', 500, 800, 2.7, { tam: 30, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'dns_resumo') {
      const linhas = [['DNS', 'transforma nome em IP', ACCc], ['ordem', 'raiz, .br, domínio', '#b06bff'], ['cache', 'guarda a resposta um tempo', OK], ['teste', 'IP responde, nome não = DNS', '#ffb020'], ['nslookup', 'quem respondeu e o IP', '#e8ecf2'], ['flushdns', 'limpa o cache do aparelho', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 340, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'ping_eco') {
      // #17: o ping manda um pacote e espera o eco; volta = alcançável, não volta = esgotado o tempo limite
      const AM = '#ffb020';
      Rr(40, 120, 280, 140, BR, 0.2); Tx('notebook', 180, 200, 0.25, { tam: 30, peso: 900 });
      Rr(680, 120, 280, 140, OK, 0.3); Tx('destino', 820, 200, 0.35, { tam: 30, peso: 900, cor: OK });
      Pth('M330 170 L670 170', ACCc, 6, 0.6); Luz([[330, 170], [670, 170]], 0.7, ACCc, 12); Tx('pedido de eco', 500, 150, 0.7, { tam: 24, peso: 900, cor: ACCc });
      Pth('M670 225 L330 225', OK, 6, 1.2); Luz([[670, 225], [330, 225]], 1.3, OK, 12); Tx('resposta', 500, 270, 1.3, { tam: 24, peso: 900, cor: OK });
      add('rect', 0, { x: 80, y: 340, width: 840, height: 160, rx: 20, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.8, 'pop');
      Tx('Resposta de 203.0.113.10: tempo=14ms', 500, 410, 1.9, { tam: 24, peso: 900, mono: true, cor: OK }); Tx('voltou: o destino é alcançável', 500, 465, 2.0, { tam: 26, peso: 900, cor: BR });
      Rr(40, 600, 280, 140, BR, 2.4); Tx('notebook', 180, 680, 2.45, { tam: 30, peso: 900 });
      Rr(680, 600, 280, 140, RUIM, 2.5); Tx('destino', 820, 680, 2.55, { tam: 30, peso: 900, cor: RUIM });
      Pth('M330 670 L670 670', DIM, 6, 2.6); Luz([[330, 670], [480, 670]], 2.7, ACCc, 12); Tx('✗', 500, 690, 2.9, { tam: 60, peso: 900, cor: RUIM });
      add('rect', 0, { x: 80, y: 800, width: 840, height: 130, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 3.1, 'pop');
      Tx('Esgotado o tempo limite.', 500, 880, 3.2, { tam: 30, peso: 900, mono: true, cor: RUIM });
    } else if (tipo === 'ping_tempo') {
      // #17: o tempo é ida e volta; valores de referência: na casa, no cabo, < 1 ms; até o provedor, poucos ms
      Tx('tempo = ida + volta', 500, 160, 0.2, { tam: 40, peso: 900, cor: ACCc });
      [['dentro da casa (cabo)', '< 1 ms', OK, 0.6], ['até o provedor', 'poucos ms', OK, 1.1], ['site no Brasil', '10 a 30 ms', '#ffb020', 1.6]].forEach(([a, b, cor, t], k) => { const y = 300 + k * 170;
        add('rect', 0, { x: 60, y: y - 60, width: 880, height: 130, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 4 }, t, 'pop');
        Tx(a, 100, y + 18, t + 0.05, { tam: 30, peso: 900, al: 'start', cor: BR }); Tx(b, 900, y + 18, t + 0.1, { tam: 36, peso: 900, al: 'end', mono: true, cor }); });
      Tx('Resposta de 192.168.1.1: tempo<1ms', 500, 870, 2.4, { tam: 26, peso: 900, mono: true, cor: OK });
    } else if (tipo === 'ping_ttl') {
      // #17: o TTL é um contador; cada roteador tira 1. Na resposta, quanto faltou dá a pista dos saltos
      const caixas = ['64', '63', '62', '61', '60'];
      Tx('cada roteador tira 1', 500, 160, 0.2, { tam: 36, peso: 900, cor: ACCc });
      caixas.forEach((v, k) => { const x = 110 + k * 195, t = 0.6 + k * 0.35;
        add('rect', 0, { x: x - 75, y: 250, width: 150, height: 130, rx: 18, fill: 'rgba(255,176,32,.08)', stroke: '#ffb020', 'stroke-width': 5 }, t, 'pop');
        Tx(v, x, 335, t + 0.05, { tam: 46, peso: 900, mono: true, cor: '#ffb020' });
        if (k < 4) { Pth(`M${x + 80} 315 L${x + 115} 315`, BR, 5, t + 0.1); Tx('−1', x + 97, 420, t + 0.15, { tam: 24, peso: 900, cor: DIM }); } });
      Tx('TTL', 500, 230, 0.4, { tam: 24, peso: 900, cor: DIM });
      add('rect', 0, { x: 80, y: 560, width: 840, height: 300, rx: 20, fill: 'rgba(25,195,255,.06)', stroke: ACCc, 'stroke-width': 4 }, 2.6, 'pop');
      Tx('Resposta: TTL=56', 500, 650, 2.7, { tam: 34, peso: 900, mono: true, cor: OK });
      Tx('saiu com 64, chegou com 56', 500, 730, 2.9, { tam: 28, peso: 900, cor: BR }); Tx('≈ 8 saltos no caminho', 500, 800, 3.1, { tam: 30, peso: 900, cor: ACCc });
    } else if (tipo === 'trace_ttl') {
      // #17: o truque do traceroute: TTL 1 morre no 1º roteador (que avisa), TTL 2 no 2º... e o mapa vai se montando
      const xs = [210, 450, 690]; Rr(20, 120, 120, 120, BR, 0.1); Tx('PC', 80, 192, 0.15, { tam: 30, peso: 900 });
      xs.forEach((x, k) => { Rr(x - 70, 120, 140, 120, '#ffb020', 0.2 + k * 0.1); Tx(String(k + 1), x, 196, 0.25 + k * 0.1, { tam: 44, peso: 900, cor: '#ffb020' }); });
      Rr(840, 120, 140, 120, OK, 0.5); Tx('site', 910, 192, 0.55, { tam: 28, peso: 900, cor: OK });
      [0, 1, 2].forEach(k => { const y = 340 + k * 170, t = 0.9 + k * 0.9, xm = xs[k];
        Tx(`TTL ${k + 1}`, 30, y + 10, t, { tam: 30, peso: 900, al: 'start', mono: true, cor: ACCc });
        Pth(`M150 ${y} L${xm - 10} ${y}`, ACCc, 6, t); Luz([[150, y], [xm - 10, y]], t + 0.1, ACCc, 11);
        Tx('✗', xm, y + 20, t + 0.4, { tam: 54, peso: 900, cor: RUIM });
        Pth(`M${xm - 20} ${y + 50} L150 ${y + 50}`, '#ffb020', 4, t + 0.5); Tx('avisa: "sou o ' + (k + 1) + '"', (150 + xm) / 2 + 60, y + 95, t + 0.6, { tam: 22, peso: 900, cor: '#ffb020' }); });
      Tx('salto por salto, monta o mapa', 500, 910, 3.6, { tam: 32, peso: 900, cor: OK });
    } else if (tipo === 'trace_saida') {
      // #17: cada linha é um salto com 3 medidas; tracert no Windows, traceroute no Linux
      Rr(30, 110, 940, 560, BR, 0.2); Tx('C:\\> tracert exemplo.com.br', 60, 175, 0.3, { tam: 26, peso: 900, mono: true, al: 'start', cor: BR });
      [['1', '<1', '<1', '<1', '192.168.1.1'], ['2', '3', '4', '3', '100.64.0.1'], ['3', '5', '5', '6', '172.16.5.1'], ['4', '12', '11', '12', '198.51.100.1'], ['5', '14', '14', '15', '203.0.113.10']].forEach((l, k) => { const y = 250 + k * 80, t = 0.6 + k * 0.3;
        Tx(l[0], 70, y, t, { tam: 26, peso: 900, mono: true, al: 'start', cor: '#ffb020' });
        [1, 2, 3].forEach(j => Tx(l[j] + ' ms', 130 + (j - 1) * 145, y, t + 0.05, { tam: 24, peso: 900, mono: true, al: 'start', cor: OK }));
        Tx(l[4], 580, y, t + 0.1, { tam: 24, peso: 900, mono: true, al: 'start', cor: BR }); });
      Tag('salto', 110, 720, '#ffb020', 2.4); Tag('3 medidas', 380, 720, OK, 2.6); Tag('quem respondeu', 760, 720, '#b06bff', 2.8);
      Tx('Windows: tracert  ·  Linux: traceroute', 500, 880, 3.1, { tam: 28, peso: 900, cor: ACCc });
    } else if (tipo === 'trace_salto') {
      // #17: o padrão importa: atraso que começa num salto e continua até o fim é real; pico num salto só não é
      const bloco = (y0, vals, cores, txt, cor, t) => { Tx(txt, 500, y0 - 20, t, { tam: 30, peso: 900, cor });
        vals.forEach((v, k) => { const x = 110 + k * 195, h = Math.min(220, 20 + v * 2.2), tk = t + 0.2 + k * 0.12;
          add('rect', 0, { x: x - 60, y: y0 + 240 - h, width: 120, height: h, rx: 10, fill: cores[k], stroke: 'none' }, tk, 'pop');
          Tx(v + ' ms', x, y0 + 280, tk, { tam: 22, peso: 900, mono: true, cor: BR }); Tx(String(k + 1), x, y0 + 315, tk, { tam: 20, peso: 900, cor: DIM }); }); };
      bloco(130, [1, 4, 85, 92, 95], [OK, OK, RUIM, RUIM, RUIM], 'sobe e continua: o atraso é ali', RUIM, 0.3);
      bloco(560, [1, 4, 90, 12, 14], [OK, OK, '#ffb020', OK, OK], 'sobe e volta: só aquele roteador', '#ffb020', 2.0);
    } else if (tipo === 'trace_trava') {
      // #17: do salto 4 em diante tudo vira asterisco e o destino nunca chega: o caminho para ali
      Rr(30, 110, 940, 520, BR, 0.2); Tx('C:\\> tracert exemplo.com.br', 60, 175, 0.3, { tam: 26, peso: 900, mono: true, al: 'start', cor: BR });
      [['1', '<1 ms', OK], ['2', '4 ms', OK], ['3', '5 ms', OK], ['4', '*   *   *', RUIM], ['5', '*   *   *', RUIM]].forEach(([n, v, cor], k) => { const y = 250 + k * 75, t = 0.5 + k * 0.35;
        Tx(n, 70, y, t, { tam: 26, peso: 900, mono: true, al: 'start', cor: '#ffb020' }); Tx(v, 140, y, t + 0.05, { tam: 26, peso: 900, mono: true, al: 'start', cor });
        if (cor === RUIM) Tx('Esgotado o tempo limite', 480, y, t + 0.1, { tam: 22, peso: 900, mono: true, al: 'start', cor: RUIM }); });
      add('rect', 0, { x: 40, y: 455, width: 920, height: 4, rx: 2, fill: RUIM, stroke: 'none' }, 2.3, 'pop');
      add('rect', 0, { x: 100, y: 720, width: 800, height: 170, rx: 20, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.6, 'pop');
      Tx('o caminho para depois do 3', 500, 795, 2.7, { tam: 34, peso: 900, cor: RUIM }); Tx('e o destino nunca chega', 500, 850, 2.8, { tam: 26, peso: 900, cor: BR });
    } else if (tipo === 'ping_trace_resumo') {
      const linhas = [['ping', 'chega? quanto demora?', ACCc], ['tempo', 'ida e volta, em ms', OK], ['TTL', 'cada roteador tira 1', '#ffb020'], ['tracert', 'o caminho salto a salto', '#b06bff'], ['asterisco', 'nem sempre é problema', '#e8ecf2'], ['o que vale', 'atraso que vai até o fim', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 34, peso: 900, al: 'start', cor }); Tx(b, 340, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'lat_latencia') {
      // #18: latência = ida e volta, o número do ping; menor é melhor
      const AM = '#ffb020';
      Rr(40, 150, 260, 140, BR, 0.2); Tx('PC', 170, 232, 0.25, { tam: 34, peso: 900 });
      Rr(700, 150, 260, 140, OK, 0.3); Tx('servidor', 830, 232, 0.35, { tam: 30, peso: 900, cor: OK });
      Pth('M310 195 L690 195', ACCc, 6, 0.6); Luz([[310, 195], [690, 195]], 0.7, ACCc, 12); Tx('ida', 500, 175, 0.7, { tam: 24, peso: 900, cor: ACCc });
      Pth('M690 250 L310 250', OK, 6, 1.1); Luz([[690, 250], [310, 250]], 1.2, OK, 12); Tx('volta', 500, 295, 1.2, { tam: 24, peso: 900, cor: OK });
      add('rect', 0, { x: 120, y: 400, width: 760, height: 200, rx: 24, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 5 }, 1.7, 'pop');
      Tx('latência = 18 ms', 500, 520, 1.8, { tam: 52, peso: 900, mono: true, cor: ACCc });
      [['8 ms', OK, 2.4], ['40 ms', AM, 2.6], ['150 ms', RUIM, 2.8]].forEach(([v, c, t], k) => { const x = 190 + k * 310; Rr(x - 120, 700, 240, 120, c, t); Tx(v, x, 778, t + 0.05, { tam: 36, peso: 900, mono: true, cor: c }); });
      Tx('menor = resposta mais rápida', 500, 900, 3.1, { tam: 30, peso: 900, cor: BR });
    } else if (tipo === 'lat_valores_jogo') {
      // #18: referência para jogo online: < 50 excelente, até 100 joga, acima disso o atraso aparece
      [['abaixo de 50 ms', 'excelente', OK, 0.4], ['50 a 100 ms', 'dá para jogar', '#ffb020', 1.0], ['acima de 100 ms', 'atraso aparece', RUIM, 1.6]].forEach(([a, b, cor, t], k) => { const y = 230 + k * 220;
        add('rect', 0, { x: 60, y: y - 80, width: 880, height: 170, rx: 22, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 5 }, t, 'pop');
        add('rect', 0, { x: 60, y: y - 80, width: 18, height: 170, rx: 9, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 110, y - 5, t + 0.05, { tam: 38, peso: 900, al: 'start', mono: true, cor }); Tx(b, 110, y + 55, t + 0.1, { tam: 30, peso: 900, al: 'start', cor: BR }); });
      Tx('jogo online', 500, 900, 2.2, { tam: 30, peso: 900, cor: DIM });
    } else if (tipo === 'lat_jitter') {
      // #18: jitter = variação; pacotes em intervalos irregulares viram voz robotizada
      Tx('saindo: um a cada 20 ms', 500, 170, 0.2, { tam: 30, peso: 900, cor: OK });
      [0, 1, 2, 3, 4, 5].forEach(k => add('rect', 0, { x: 90 + k * 140, y: 210, width: 90, height: 90, rx: 14, fill: OK, stroke: 'none' }, 0.4 + k * 0.1, 'pop'));
      Tx('chegando: 20, 120, 25, 90 ms…', 500, 420, 1.3, { tam: 30, peso: 900, cor: '#ffb020' });
      [0, 60, 330, 400, 640, 700].forEach((x, k) => add('rect', 0, { x: 90 + x, y: 460, width: 90, height: 90, rx: 14, fill: '#ffb020', stroke: 'none' }, 1.5 + k * 0.12, 'pop'));
      add('rect', 0, { x: 100, y: 650, width: 800, height: 220, rx: 22, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.5, 'pop');
      Tx('jitter = a variação', 500, 735, 2.6, { tam: 40, peso: 900, cor: RUIM }); Tx('voz robotizada na chamada', 500, 810, 2.8, { tam: 30, peso: 900, cor: BR });
    } else if (tipo === 'lat_jitter_valor') {
      // #18: para voz e vídeo, jitter abaixo de uns 30 ms
      add('rect', 0, { x: 100, y: 200, width: 800, height: 260, rx: 26, fill: 'rgba(61,255,154,.07)', stroke: OK, 'stroke-width': 6 }, 0.3, 'pop');
      Tx('jitter < 30 ms', 500, 345, 0.5, { tam: 64, peso: 900, mono: true, cor: OK }); Tx('chamada limpa', 500, 420, 0.7, { tam: 30, peso: 900, cor: BR });
      [['voz', 1.2], ['vídeo', 1.4], ['reunião', 1.6]].forEach(([s, t], k) => Tag(s, 220 + k * 280, 620, OK, t));
      Tx('acima disso: picota e robotiza', 500, 820, 2.0, { tam: 30, peso: 900, cor: RUIM });
    } else if (tipo === 'lat_perda') {
      // #18: perda = pacote que não chega; ideal zero, acima de 1% já picota
      Rr(40, 160, 220, 120, BR, 0.2); Tx('PC', 150, 235, 0.25, { tam: 32, peso: 900 });
      Rr(740, 160, 220, 120, OK, 0.3); Tx('jogo', 850, 235, 0.35, { tam: 32, peso: 900, cor: OK });
      Pth('M270 220 L730 220', DIM, 5, 0.5);
      [0, 1, 2, 3, 4].forEach(k => { const x = 320 + k * 90, perdido = k === 2; add('rect', 0, { x: x - 25, y: 195, width: 50, height: 50, rx: 10, fill: perdido ? 'none' : ACCc, stroke: perdido ? RUIM : 'none', 'stroke-width': 4, 'stroke-dasharray': perdido ? '8 6' : '' }, 0.7 + k * 0.15, 'pop'); if (perdido) Tx('✗', x, 238, 1.2, { tam: 46, peso: 900, cor: RUIM }); });
      [['0%', 'ideal', OK, 1.6], ['1%', 'já picota', '#ffb020', 1.9], ['5%', 'teleporte no jogo', RUIM, 2.2]].forEach(([v, d, c, t], k) => { const y = 430 + k * 160;
        add('rect', 0, { x: 100, y: y - 60, width: 800, height: 120, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 4 }, t, 'pop');
        Tx(v, 150, y + 18, t + 0.05, { tam: 44, peso: 900, al: 'start', mono: true, cor: c }); Tx(d, 860, y + 16, t + 0.1, { tam: 30, peso: 900, al: 'end', cor: BR }); });
    } else if (tipo === 'lat_cabo_wifi') {
      // #18: o mesmo ping no cabo (firme) e no Wi-Fi (variando): achou o culpado
      const linha = (y0, vals, cor, nome, t) => { Tx(nome, 80, y0 - 20, t, { tam: 34, peso: 900, al: 'start', cor });
        const pts = vals.map((v, k) => [100 + k * 80, y0 + 230 - v * 2]); Pth('M' + pts.map(p => p.join(' ')).join(' L'), cor, 6, t + 0.2);
        pts.forEach(([x, y], k) => add('rect', 0, { x: x - 7, y: y - 7, width: 14, height: 14, rx: 7, fill: cor, stroke: 'none' }, t + 0.2 + k * 0.04, 'pop')); };
      linha(130, [2, 2, 3, 2, 2, 2, 3, 2, 2, 2, 2], OK, 'cabo: 2 ms, firme', 0.3);
      linha(520, [8, 40, 15, 95, 10, 60, 12, 85, 9, 30, 70], '#ffb020', 'Wi-Fi: 8 a 95 ms', 1.4);
      Tx('variou só no Wi-Fi? achou o culpado', 500, 920, 2.6, { tam: 30, peso: 900, cor: ACCc });
    } else if (tipo === 'lat_carga') {
      // #18: download grande lota a fila do roteador; o pacote do jogo espera atrás
      Rr(330, 150, 340, 140, BR, 0.2); Tx('roteador', 500, 232, 0.25, { tam: 32, peso: 900 });
      Tx('fila', 500, 360, 0.5, { tam: 28, peso: 900, cor: DIM });
      for (let k = 0; k < 9; k++) add('rect', 0, { x: 90 + k * 92, y: 390, width: 76, height: 76, rx: 12, fill: k === 8 ? ACCc : '#ffb020', stroke: 'none' }, 0.6 + k * 0.1, 'pop');
      Tx('download', 400, 520, 1.6, { tam: 26, peso: 900, cor: '#ffb020' }); Tx('jogo', 865, 520, 1.6, { tam: 26, peso: 900, cor: ACCc });
      add('rect', 0, { x: 100, y: 620, width: 800, height: 240, rx: 22, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.0, 'pop');
      Tx('ping: 18 ms → 350 ms', 500, 715, 2.1, { tam: 40, peso: 900, mono: true, cor: RUIM }); Tx('a fila lota e todo o resto espera', 500, 800, 2.3, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'lat_onde') {
      // #18: medir por partes: até o roteador, depois até o provedor
      const caixas = [['PC', BR, 110], ['roteador', OK, 500], ['provedor', ACCc, 890]];
      caixas.forEach(([n, c, x], k) => { Rr(x - 110, 170, 220, 130, c, 0.2 + k * 0.15); Tx(n, x, 248, 0.25 + k * 0.15, { tam: 28, peso: 900, cor: c }); });
      Pth('M220 340 L390 340', OK, 6, 0.9); Tx('1º', 305, 395, 1.0, { tam: 34, peso: 900, cor: OK });
      Pth('M220 450 L780 450', ACCc, 6, 1.5); Tx('2º', 500, 505, 1.6, { tam: 34, peso: 900, cor: ACCc });
      add('rect', 0, { x: 80, y: 620, width: 840, height: 240, rx: 22, fill: 'rgba(255,176,32,.08)', stroke: '#ffb020', 'stroke-width': 5 }, 2.2, 'pop');
      Tx('perda já no 1º trecho?', 500, 715, 2.3, { tam: 36, peso: 900, cor: '#ffb020' }); Tx('o problema é dentro de casa', 500, 790, 2.5, { tam: 30, peso: 900, cor: BR });
    } else if (tipo === 'lat_resumo') {
      const linhas = [['latência', 'o tempo de ida e volta', ACCc], ['jitter', 'a variação do tempo', '#ffb020'], ['perda', 'o pacote que some', RUIM], ['Wi-Fi', 'suspeito número um', '#b06bff'], ['fila', 'download lota o roteador', '#e8ecf2'], ['jogo e chamada', 'valem mais que velocidade', OK]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 32, peso: 900, al: 'start', cor }); Tx(b, 400, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'wifi_alcance' || tipo === 'wifi_velocidade') {
      // #19: as duas faixas lado a lado; cada cena acende a sua (alcance = 2,4; velocidade = 5)
      const AM = '#ffb020', v = tipo === 'wifi_velocidade';
      Rr(470, 430, 60, 60, BR, 0.1); Tx('📶', 500, 472, 0.1, { tam: 24 });
      const arco = (r, cor, t, w) => Pth(`M${500 - r} 460 A${r} ${r} 0 0 1 ${500 + r} 460`, cor, w, t);
      arco(400, v ? DIM : AM, 0.3, v ? 3 : 8); arco(200, v ? ACCc : DIM, 0.5, v ? 8 : 3);
      Tx('2,4 GHz', 500, 70 + 28, 0.4, { tam: 30, peso: 900, cor: v ? DIM : AM }); Tx('5 GHz', 500, 285, 0.6, { tam: 30, peso: 900, cor: v ? ACCc : DIM });
      const lin = (y, a, b, cor, t) => { add('rect', 0, { x: 80, y: y - 56, width: 840, height: 112, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 4 }, t, 'pop'); Tx(a, 120, y + 14, t + 0.05, { tam: 30, peso: 900, al: 'start', cor: BR }); Tx(b, 880, y + 14, t + 0.1, { tam: 32, peso: 900, al: 'end', cor }); };
      if (!v) { lin(620, 'alcance', 'longe', OK, 1.0); lin(760, 'paredes', 'atravessa melhor', OK, 1.3); lin(900, 'velocidade', 'menor', AM, 1.6); }
      else { lin(620, 'velocidade', 'bem maior', OK, 1.0); lin(760, 'alcance', 'perde com a distância', RUIM, 1.3); lin(900, 'paredes', 'cada uma pesa mais', RUIM, 1.6); }
    } else if (tipo === 'wifi_paredes') {
      // #19: mesmo cômodo: 5 ganha; duas ou três paredes depois: 2,4 chega melhor
      const AM = '#ffb020';
      const bloco = (y0, titulo, paredes, v5, v24, t) => { Tx(titulo, 500, y0, t, { tam: 32, peso: 900, cor: BR });
        Rr(60, y0 + 30, 120, 90, BR, t); Tx('roteador', 120, y0 + 85, t, { tam: 18, peso: 900 });
        for (let k = 0; k < paredes; k++) add('rect', 0, { x: 360 + k * 90, y: y0 + 20, width: 22, height: 110, rx: 4, fill: '#8a919c', stroke: 'none' }, t + 0.2 + k * 0.1, 'pop');
        Rr(820, y0 + 30, 120, 90, BR, t); Tx('celular', 880, y0 + 85, t, { tam: 18, peso: 900 });
        add('rect', 0, { x: 100, y: y0 + 160, width: 800, height: 64, rx: 14, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 3 }, t + 0.5, 'pop'); Tx('5 GHz  ' + v5, 130, y0 + 204, t + 0.55, { tam: 28, peso: 900, al: 'start', mono: true, cor: ACCc });
        add('rect', 0, { x: 100, y: y0 + 240, width: 800, height: 64, rx: 14, fill: 'rgba(255,176,32,.08)', stroke: AM, 'stroke-width': 3 }, t + 0.6, 'pop'); Tx('2,4 GHz  ' + v24, 130, y0 + 284, t + 0.65, { tam: 28, peso: 900, al: 'start', mono: true, cor: AM }); };
      bloco(110, 'mesmo cômodo', 0, '620 Mb/s ✓', '110 Mb/s', 0.3);
      bloco(520, 'três paredes depois', 3, '25 Mb/s', '85 Mb/s ✓', 1.8);
    } else if (tipo === 'wifi_canais_bandas') {
      // #19: 2,4 GHz só tem 3 canais que não se sobrepõem (1, 6, 11); 5 GHz tem muito mais espaço
      const AM = '#ffb020';
      Tx('2,4 GHz', 80, 150, 0.2, { tam: 32, peso: 900, al: 'start', cor: AM });
      Pth('M60 380 L940 380', DIM, 3, 0.3);
      [['1', 230], ['6', 500], ['11', 770]].forEach(([n, x], k) => { Pth(`M${x - 170} 380 Q${x} 150 ${x + 170} 380`, AM, 6, 0.5 + k * 0.25); Tx(n, x, 430, 0.6 + k * 0.25, { tam: 30, peso: 900, mono: true, cor: AM }); });
      Tx('só 3 sem se sobrepor', 500, 500, 1.4, { tam: 28, peso: 900, cor: BR });
      Tx('5 GHz', 80, 600, 1.8, { tam: 32, peso: 900, al: 'start', cor: ACCc });
      Pth('M60 820 L940 820', DIM, 3, 1.9);
      for (let k = 0; k < 12; k++) { const x = 100 + k * 72; Pth(`M${x - 30} 820 Q${x} 660 ${x + 30} 820`, ACCc, 4, 2.0 + k * 0.06); }
      Tx('muito mais espaço, menos interferência', 500, 900, 2.9, { tam: 28, peso: 900, cor: OK });
    } else if (tipo === 'wifi_so_24') {
      // #19: muita lâmpada e tomada inteligente e câmera barata só falam 2,4
      const AM = '#ffb020';
      [['lâmpada inteligente', 0.4], ['tomada inteligente', 0.7], ['câmera barata', 1.0]].forEach(([n, t], k) => { const y = 190 + k * 170;
        add('rect', 0, { x: 80, y: y - 60, width: 840, height: 130, rx: 20, fill: 'rgba(255,176,32,.06)', stroke: AM, 'stroke-width': 4 }, t, 'pop');
        Tx(n, 120, y + 18, t + 0.05, { tam: 32, peso: 900, al: 'start', cor: BR }); Tag('só 2,4', 800, y + 12, AM, t + 0.15); });
      add('rect', 0, { x: 120, y: 700, width: 760, height: 170, rx: 22, fill: 'rgba(61,255,154,.07)', stroke: OK, 'stroke-width': 5 }, 1.6, 'pop');
      Tx('por isso o 2,4 continua ligado', 500, 800, 1.7, { tam: 32, peso: 900, cor: OK });
    } else if (tipo === 'wifi_band_steering') {
      // #19: mesmo nome nas duas faixas; o roteador escolhe a melhor para cada aparelho
      const AM = '#ffb020';
      Rr(330, 130, 340, 140, OK, 0.2); Tx('CasaWiFi', 500, 200, 0.25, { tam: 34, peso: 900, cor: OK }); Tx('um nome, duas faixas', 500, 245, 0.3, { tam: 20, peso: 900, cor: DIM });
      Rr(60, 560, 330, 150, ACCc, 0.8); Tx('celular perto', 225, 625, 0.85, { tam: 26, peso: 900 }); Tx('→ 5 GHz', 225, 680, 0.9, { tam: 30, peso: 900, cor: ACCc });
      Rr(610, 560, 330, 150, AM, 1.1); Tx('lâmpada longe', 775, 625, 1.15, { tam: 26, peso: 900 }); Tx('→ 2,4 GHz', 775, 680, 1.2, { tam: 30, peso: 900, cor: AM });
      Pth('M440 280 L240 550', ACCc, 6, 0.9); Luz([[440, 280], [240, 550]], 1.0, ACCc, 11);
      Pth('M560 280 L760 550', AM, 6, 1.2); Luz([[560, 280], [760, 550]], 1.3, AM, 11);
      Tx('o cliente nem precisa escolher', 500, 850, 1.8, { tam: 30, peso: 900, cor: BR });
    } else if (tipo === 'wifi_teste_bandas') {
      // #19: teste de velocidade nas duas faixas, no mesmo lugar
      const AM = '#ffb020';
      Tx('mesmo lugar, duas faixas', 500, 160, 0.2, { tam: 32, peso: 900, cor: BR });
      [['sala', 610, 110, 0.5], ['quarto', 25, 85, 1.5]].forEach(([c, a, b, t], k) => { const y0 = 260 + k * 330;
        Tx(c, 80, y0, t, { tam: 30, peso: 900, al: 'start', cor: DIM });
        [['5 GHz', a, ACCc], ['2,4 GHz', b, AM]].forEach(([n, v, cor], j) => { const y = y0 + 40 + j * 110;
          add('rect', 0, { x: 80, y, width: 840, height: 80, rx: 14, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t + 0.1 + j * 0.15, 'pop');
          add('rect', 0, { x: 80, y, width: Math.max(170, 840 * v / 700), height: 80, rx: 14, fill: cor, stroke: 'none' }, t + 0.2 + j * 0.15, 'pop');
          Tx(n, 110, y + 54, t + 0.25 + j * 0.15, { tam: 26, peso: 900, al: 'start', cor: '#0b0d12' }); Tx(v + ' Mb/s', 900, y - 14, t + 0.3 + j * 0.15, { tam: 28, peso: 900, al: 'end', mono: true, cor: BR }); }); });
    } else if (tipo === 'wifi_bandas_resumo') {
      const linhas = [['2,4 GHz', 'alcance, atravessa parede', '#ffb020'], ['5 GHz', 'velocidade, menos interferência', ACCc], ['perto', '5 GHz', OK], ['longe', '2,4 GHz', OK], ['casa inteligente', 'só 2,4: deixe ligado', '#b06bff'], ['na visita', 'meça nos cômodos', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 32, peso: 900, al: 'start', cor }); Tx(b, 400, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'canal_faixa_24' || tipo === 'canal_1_6_11') {
      // #20: 13 canais a 5 MHz de distância, cada rede ocupa ~20 MHz; só 1, 6 e 11 não se sobrepõem
      const tres = tipo === 'canal_1_6_11', X = (c) => 90 + (c - 1) * 68, base = 560, AM = '#ffb020';
      Pth(`M50 ${base} L950 ${base}`, DIM, 3, 0.1);
      for (let c = 1; c <= 13; c++) Tx(String(c), X(c), base + 45, 0.15 + c * 0.03, { tam: 22, peso: 900, mono: true, cor: [1, 6, 11].includes(c) ? BR : DIM });
      const arco = (c, cor, w, t) => Pth(`M${X(c) - 136} ${base} Q${X(c)} ${base - 330} ${X(c) + 136} ${base}`, cor, w, t);
      if (!tres) { [1, 2, 3, 4, 5].forEach((c, k) => arco(c, [ACCc, AM, RUIM, '#b06bff', OK][k], 5, 0.6 + k * 0.25)); Tx('5 MHz entre canais', 500, 700, 1.9, { tam: 30, peso: 900, cor: BR }); Tx('cada rede ocupa ~20 MHz', 500, 760, 2.1, { tam: 30, peso: 900, cor: AM }); Tx('um canal pisa no outro', 500, 860, 2.5, { tam: 32, peso: 900, cor: RUIM }); }
      else { [[1, ACCc], [6, OK], [11, '#b06bff']].forEach(([c, cor], k) => arco(c, cor, 8, 0.5 + k * 0.4)); Tx('não se sobrepõem', 500, 720, 1.9, { tam: 34, peso: 900, cor: OK }); [['1', ACCc], ['6', OK], ['11', '#b06bff']].forEach(([n, cor], k) => Tag(n, 330 + k * 170, 840, cor, 2.2 + k * 0.15)); }
    } else if (tipo === 'canal_sobreposto') {
      // #20: mesmo canal = dividem a vez (se enxergam); canal sobreposto = um vira ruído para o outro
      const bloco = (y0, a, b, cor, txt, sub, t, ruim) => { Tx(txt, 500, y0, t, { tam: 32, peso: 900, cor });
        Rr(80, y0 + 30, 300, 120, ACCc, t + 0.1); Tx('canal 1', 230, y0 + 102, t + 0.15, { tam: 28, peso: 900, cor: ACCc });
        Rr(620, y0 + 30, 300, 120, b, t + 0.2); Tx(a, 770, y0 + 102, t + 0.25, { tam: 28, peso: 900, cor: b });
        if (!ruim) { Pth(`M390 ${y0 + 70} L610 ${y0 + 70}`, OK, 5, t + 0.4); Pth(`M610 ${y0 + 110} L390 ${y0 + 110}`, OK, 5, t + 0.5); Tx('“sua vez”', 500, y0 + 200, t + 0.6, { tam: 26, peso: 900, cor: OK }); }
        else for (let k = 0; k < 10; k++) Tx('✶', 410 + (k % 5) * 45, y0 + 60 + Math.floor(k / 5) * 60, t + 0.4 + k * 0.04, { tam: 30, peso: 900, cor: RUIM });
        Tx(sub, 500, y0 + 260, t + 0.7, { tam: 28, peso: 900, cor: BR }); };
      bloco(120, 'canal 1', ACCc, OK, 'mesmo canal', 'se enxergam e dividem a vez', 0.3, false);
      bloco(540, 'canal 3', RUIM, RUIM, 'canal sobreposto', 'um vira ruído: os dois perdem', 2.0, true);
    } else if (tipo === 'canal_largura_24' || tipo === 'canal_largura_5') {
      // #20: largura no 2,4 = 20 MHz (40 ocupa quase tudo); no 5 = 80 MHz costuma ser o equilíbrio
      const cinco = tipo === 'canal_largura_5', AM = '#ffb020';
      Tx(cinco ? 'faixa de 5 GHz' : 'faixa de 2,4 GHz', 500, 150, 0.2, { tam: 30, peso: 900, cor: DIM });
      add('rect', 0, { x: 60, y: 200, width: 880, height: 90, rx: 14, fill: 'rgba(255,255,255,.04)', stroke: DIM, 'stroke-width': 3 }, 0.3, 'pop');
      const opc = cinco ? [['20 MHz', 0.12, BR], ['40 MHz', 0.24, BR], ['80 MHz', 0.48, OK], ['160 MHz', 0.96, AM]] : [['20 MHz', 0.28, OK], ['40 MHz', 0.6, RUIM]];
      opc.forEach(([n, f, cor], k) => { const y = 380 + k * (cinco ? 120 : 170), t = 0.7 + k * 0.4;
        add('rect', 0, { x: 60, y: y - 45, width: 880 * f, height: 80, rx: 14, fill: cor, stroke: 'none', opacity: 0.85 }, t, 'pop');
        Tx(n, 80, y + 10, t + 0.05, { tam: 30, peso: 900, al: 'start', cor: '#0b0d12' }); });
      if (!cinco) { Tx('use 20: sobra espaço', 500, 760, 1.8, { tam: 32, peso: 900, cor: OK }); Tx('40 ocupa quase a faixa inteira', 500, 830, 2.0, { tam: 28, peso: 900, cor: RUIM }); }
      else Tx('80 MHz: velocidade x interferência', 500, 900, 2.4, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'canal_dfs') {
      // #20: canais DFS do 5 GHz dividem espaço com radar; ao detectar, o roteador troca de canal sozinho
      Tx('5 GHz', 80, 150, 0.2, { tam: 30, peso: 900, al: 'start', cor: ACCc });
      const blocos = [['36-48', ACCc], ['52-64', '#ffb020'], ['100-144', '#ffb020'], ['149-165', ACCc]];
      blocos.forEach(([n, cor], k) => { const x = 60 + k * 225, t = 0.4 + k * 0.2; add('rect', 0, { x, y: 200, width: 205, height: 110, rx: 14, fill: 'rgba(255,255,255,.04)', stroke: cor, 'stroke-width': 4 }, t, 'pop'); Tx(n, x + 102, 268, t + 0.05, { tam: 26, peso: 900, mono: true, cor }); });
      Tag('DFS: com radar', 500, 380, '#ffb020', 1.3);
      add('rect', 0, { x: 80, y: 480, width: 840, height: 360, rx: 22, fill: 'rgba(255,77,77,.06)', stroke: RUIM, 'stroke-width': 5 }, 1.8, 'pop');
      Tx('detectou radar', 500, 560, 1.9, { tam: 34, peso: 900, cor: RUIM }); Tx('→ troca de canal sozinho', 500, 640, 2.1, { tam: 30, peso: 900, cor: BR }); Tx('→ a rede pisca', 500, 720, 2.3, { tam: 30, peso: 900, cor: BR });
      Tx('canal 52 → 36', 500, 800, 2.5, { tam: 30, peso: 900, mono: true, cor: '#ffb020' });
    } else if (tipo === 'canal_escolha') {
      // #20: entre 1, 6 e 11, o canal com menos redes fortes
      [['1', 3, ACCc], ['6', 3, OK], ['11', 1, '#b06bff']].forEach(([c, n, cor], k) => { const y = 200 + k * 190, t = 0.4 + k * 0.4, livre = n === 1;
        add('rect', 0, { x: 60, y: y - 70, width: 880, height: 150, rx: 20, fill: livre ? 'rgba(61,255,154,.08)' : 'rgba(255,255,255,.04)', stroke: livre ? OK : cor, 'stroke-width': livre ? 6 : 3 }, t, 'pop');
        Tx('canal ' + c, 100, y + 18, t + 0.05, { tam: 38, peso: 900, al: 'start', cor });
        for (let j = 0; j < n; j++) add('rect', 0, { x: 470 + j * 90, y: y - 30, width: 70, height: 70, rx: 35, fill: cor, stroke: 'none' }, t + 0.1 + j * 0.08, 'pop');
        Tx(n + (n === 1 ? ' rede' : ' redes'), 900, y + 18, t + 0.3, { tam: 28, peso: 900, al: 'end', cor: BR }); });
      Tag('escolha o 11', 500, 790, OK, 1.9);
      Tx('no 5 GHz: o mais vazio', 500, 900, 2.3, { tam: 30, peso: 900, cor: ACCc });
    } else if (tipo === 'canal_resumo') {
      const linhas = [['2,4 GHz', 'só 1, 6 e 11', ACCc], ['largura 2,4', '20 MHz', OK], ['sobreposto', 'pior que canal igual', RUIM], ['5 GHz', '80 MHz, cuidado com DFS', '#ffb020'], ['analisador', 'mostra o mais livre', '#b06bff'], ['automático', 'nem sempre acerta', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 32, peso: 900, al: 'start', cor }); Tx(b, 400, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'pppoe_descoberta' || tipo === 'pppoe_autentica' || tipo === 'pppoe_ip') {
      // #21: as três etapas em escada: roteador, concentrador e servidor de autenticação; cada cena acende a sua
      const AM = '#ffb020', et = tipo === 'pppoe_descoberta' ? 0 : tipo === 'pppoe_autentica' ? 1 : 2;
      const col = [[150, 'roteador', BR], [500, 'concentrador', ACCc], [850, 'autenticação', OK]];
      col.forEach(([x, n, c], k) => { Rr(x - 140, 110, 280, 90, c, 0.1 + k * 0.1); Tx(n, x, 168, 0.15 + k * 0.1, { tam: 24, peso: 900, cor: c }); Pth(`M${x} 210 L${x} 900`, DIM, 3, 0.3); });
      const seta = (y, x1, x2, txt, cor, t, on) => { Pth(`M${x1} ${y} L${x2} ${y}`, on ? cor : DIM, on ? 6 : 3, t); if (on) Luz([[x1, y], [x2, y]], t + 0.1, cor, 11); Tx(txt, (x1 + x2) / 2, y - 16, t + 0.05, { tam: 22, peso: 900, cor: on ? cor : DIM }); };
      seta(290, 150, 500, 'procura (PADI)', ACCc, 0.5, et === 0); seta(370, 500, 150, 'responde (PADO)', OK, 0.8, et === 0); seta(450, 150, 500, 'combina a sessão', ACCc, 1.1, et === 0);
      seta(560, 150, 500, 'usuário e senha', AM, et === 1 ? 0.5 : 1.4, et >= 1); seta(630, 500, 850, 'confere', AM, et === 1 ? 0.9 : 1.5, et >= 1); seta(700, 850, 500, 'aceito', OK, et === 1 ? 1.3 : 1.6, et >= 1);
      seta(810, 500, 150, 'IP 100.64.12.34', OK, et === 2 ? 0.6 : 1.8, et === 2);
      if (et === 2) Tx('só agora navega', 500, 900, 1.2, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'pppoe_erro_senha' || tipo === 'pppoe_erro_vlan') {
      // #21: o log conta onde parou: falha de autenticação = cadastro; sem resposta = VLAN / ONU
      const senha = tipo === 'pppoe_erro_senha', AM = '#ffb020';
      Rr(40, 110, 920, 440, BR, 0.2); Tx('log do roteador', 70, 170, 0.25, { tam: 24, peso: 900, al: 'start', cor: DIM });
      const L = senha ? [['PADI enviado', BR], ['PADO recebido', OK], ['sessão aberta', OK], ['falha de autenticação', RUIM]] : [['PADI enviado', BR], ['PADI enviado', BR], ['PADI enviado', BR], ['sem resposta (timeout)', RUIM]];
      L.forEach(([s, c], k) => Tx(s, 80, 250 + k * 80, 0.5 + k * 0.35, { tam: 30, peso: 900, mono: true, al: 'start', cor: c }));
      add('rect', 0, { x: 80, y: 630, width: 840, height: 260, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 2.2, 'pop');
      if (senha) { Tx('usuário ou senha errados', 500, 720, 2.3, { tam: 32, peso: 900, cor: BR }); Tx('ou cadastro bloqueado', 500, 790, 2.5, { tam: 32, peso: 900, cor: BR }); Tag('confira o cadastro', 500, 860, AM, 2.7); }
      else { Tx('o pedido nem chega', 500, 720, 2.3, { tam: 32, peso: 900, cor: BR }); Tx('ao concentrador', 500, 780, 2.4, { tam: 32, peso: 900, cor: BR }); Tag('VLAN ou ONU', 500, 860, AM, 2.7); }
    } else if (tipo === 'pppoe_cabecalho') {
      // #21: o PPPoE soma 8 bytes de cabeçalho; 1500 - 8 = 1492
      Tx('MTU da rede: 1500 bytes', 500, 160, 0.2, { tam: 32, peso: 900, cor: BR });
      add('rect', 0, { x: 80, y: 220, width: 840, height: 120, rx: 14, fill: 'rgba(25,195,255,.15)', stroke: ACCc, 'stroke-width': 4 }, 0.4, 'pop'); Tx('dados: 1500', 500, 295, 0.45, { tam: 34, peso: 900, mono: true, cor: ACCc });
      add('rect', 0, { x: 80, y: 420, width: 110, height: 120, rx: 14, fill: 'rgba(255,77,77,.3)', stroke: RUIM, 'stroke-width': 4 }, 1.0, 'pop'); Tx('8', 135, 495, 1.05, { tam: 34, peso: 900, mono: true, cor: RUIM });
      add('rect', 0, { x: 190, y: 420, width: 840, height: 120, rx: 14, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 4, 'stroke-dasharray': '12 8' }, 1.2, 'pop'); Tx('1508: não cabe', 560, 495, 1.3, { tam: 32, peso: 900, mono: true, cor: RUIM });
      add('rect', 0, { x: 80, y: 620, width: 110, height: 120, rx: 14, fill: 'rgba(255,77,77,.3)', stroke: RUIM, 'stroke-width': 4 }, 1.9, 'pop'); Tx('8', 135, 695, 1.95, { tam: 34, peso: 900, mono: true, cor: RUIM });
      add('rect', 0, { x: 190, y: 620, width: 730, height: 120, rx: 14, fill: 'rgba(61,255,154,.12)', stroke: OK, 'stroke-width': 4 }, 2.1, 'pop'); Tx('dados: 1492', 555, 695, 2.2, { tam: 34, peso: 900, mono: true, cor: OK });
      Tx('1500 − 8 = 1492', 500, 860, 2.6, { tam: 44, peso: 900, mono: true, cor: OK });
    } else if (tipo === 'pppoe_mtu_sintoma') {
      // #21: MTU errado: conecta, ping funciona, mas sites grandes não carregam ou carregam pela metade
      [['conexão sobe', OK, '✓'], ['ping funciona', OK, '✓'], ['alguns sites não carregam', RUIM, '✗'], ['ou carregam pela metade', RUIM, '✗']].forEach(([s, c, m2], k) => { const y = 200 + k * 160, t = 0.4 + k * 0.4;
        add('rect', 0, { x: 80, y: y - 60, width: 840, height: 120, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 4 }, t, 'pop');
        Tx(s, 120, y + 14, t + 0.05, { tam: 32, peso: 900, al: 'start', cor: BR }); Tx(m2, 880, y + 18, t + 0.1, { tam: 44, peso: 900, al: 'end', cor: c }); });
      Tx('pacote pequeno passa, o grande trava', 500, 870, 2.2, { tam: 28, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'pppoe_resumo') {
      const linhas = [['PPPoE', 'o login do cliente', ACCc], ['etapas', 'descoberta, senha, IP', '#e8ecf2'], ['falha de autenticação', 'cadastro', RUIM], ['sem resposta', 'VLAN ou ONU', '#ffb020'], ['MTU', '1492', OK], ['na visita', 'usuário, VLAN, MTU', '#b06bff']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 560, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'nat_privado') {
      // #22: as faixas privadas não existem na internet
      const AM = '#ffb020';
      Tx('IP privado: só dentro de casa', 500, 150, 0.2, { tam: 32, peso: 900, cor: BR });
      [['192.168.x.x', OK, 0.5], ['10.x.x.x', OK, 0.8], ['172.16 a 172.31', OK, 1.1]].forEach(([s, c, t], k) => { const y = 280 + k * 150;
        add('rect', 0, { x: 120, y: y - 60, width: 760, height: 120, rx: 18, fill: 'rgba(61,255,154,.07)', stroke: c, 'stroke-width': 4 }, t, 'pop'); Tx(s, 500, y + 16, t + 0.05, { tam: 40, peso: 900, mono: true, cor: c }); });
      add('rect', 0, { x: 120, y: 720, width: 760, height: 150, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 1.7, 'pop');
      Tx('não existem na internet', 500, 810, 1.8, { tam: 36, peso: 900, cor: RUIM });
    } else if (tipo === 'nat_traducao') {
      // #22: NAT troca o IP privado pelo IP público do roteador; vários aparelhos, um endereço
      const AM = '#ffb020';
      [['celular', '192.168.1.10'], ['câmera', '192.168.1.20'], ['notebook', '192.168.1.30']].forEach(([n, ip], k) => { const y = 200 + k * 170, t = 0.3 + k * 0.2;
        Rr(40, y - 60, 340, 120, OK, t); Tx(n, 210, y - 8, t + 0.05, { tam: 26, peso: 900 }); Tx(ip, 210, y + 38, t + 0.1, { tam: 22, peso: 900, mono: true, cor: OK });
        Pth(`M380 ${y} L560 370`, DIM, 4, t + 0.3); });
      Rr(560, 300, 200, 140, ACCc, 1.0); Tx('NAT', 660, 385, 1.05, { tam: 40, peso: 900, cor: ACCc });
      Pth('M760 370 L960 370', ACCc, 7, 1.3); Luz([[760, 370], [960, 370]], 1.4, ACCc, 12);
      add('rect', 0, { x: 120, y: 700, width: 760, height: 180, rx: 22, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 5 }, 1.7, 'pop');
      Tx('todos saem como', 500, 770, 1.8, { tam: 30, peso: 900, cor: BR }); Tx('198.51.100.23', 500, 840, 1.9, { tam: 44, peso: 900, mono: true, cor: ACCc });
    } else if (tipo === 'nat_porta') {
      // #22: abrir porta = avisar ao roteador que a porta X vai para o IP interno Y
      Tx('de fora', 150, 170, 0.2, { tam: 28, peso: 900, cor: DIM });
      Rr(40, 200, 220, 120, BR, 0.3); Tx('celular', 150, 272, 0.35, { tam: 28, peso: 900 });
      Pth('M260 260 L440 260', '#ffb020', 6, 0.6); Luz([[260, 260], [440, 260]], 0.7, '#ffb020', 11); Tx(':554', 350, 240, 0.7, { tam: 24, peso: 900, mono: true, cor: '#ffb020' });
      Rr(440, 190, 220, 140, ACCc, 0.8); Tx('roteador', 550, 270, 0.85, { tam: 28, peso: 900, cor: ACCc });
      Pth('M660 260 L800 260', OK, 6, 1.2); Luz([[660, 260], [800, 260]], 1.3, OK, 11);
      Rr(800, 200, 160, 120, OK, 1.3); Tx('câmera', 880, 272, 1.35, { tam: 26, peso: 900, cor: OK });
      add('rect', 0, { x: 80, y: 480, width: 840, height: 300, rx: 22, fill: 'rgba(255,176,32,.07)', stroke: '#ffb020', 'stroke-width': 5 }, 1.8, 'pop');
      Tx('regra de abrir porta', 500, 560, 1.9, { tam: 30, peso: 900, cor: DIM }); Tx('porta 554', 500, 640, 2.0, { tam: 40, peso: 900, mono: true, cor: '#ffb020' }); Tx('→ 192.168.1.20', 500, 720, 2.2, { tam: 40, peso: 900, mono: true, cor: OK });
    } else if (tipo === 'nat_cgnat') {
      // #22: segundo NAT no provedor: vários clientes dividem o mesmo IP público
      const AM = '#ffb020';
      [['casa 1', '100.64.12.34'], ['casa 2', '100.64.12.35'], ['casa 3', '100.64.12.36']].forEach(([n, ip], k) => { const y = 190 + k * 170, t = 0.3 + k * 0.2;
        Rr(40, y - 60, 340, 120, AM, t); Tx(n, 210, y - 8, t + 0.05, { tam: 26, peso: 900 }); Tx(ip, 210, y + 38, t + 0.1, { tam: 22, peso: 900, mono: true, cor: AM }); Pth(`M380 ${y} L540 360`, DIM, 4, t + 0.3); });
      Rr(540, 280, 220, 160, ACCc, 1.0); Tx('CGNAT', 650, 350, 1.05, { tam: 36, peso: 900, cor: ACCc }); Tx('provedor', 650, 400, 1.1, { tam: 22, peso: 900, cor: DIM });
      Pth('M760 360 L960 360', ACCc, 7, 1.3); Luz([[760, 360], [960, 360]], 1.4, ACCc, 12);
      add('rect', 0, { x: 120, y: 700, width: 760, height: 180, rx: 22, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 5 }, 1.7, 'pop');
      Tx('todos dividem', 500, 770, 1.8, { tam: 30, peso: 900, cor: BR }); Tx('203.0.113.7', 500, 840, 1.9, { tam: 44, peso: 900, mono: true, cor: ACCc });
    } else if (tipo === 'nat_faixa_100') {
      // #22: 100.64.0.0/10 = de 100.64 a 100.127, reservada para CGNAT
      const AM = '#ffb020';
      add('rect', 0, { x: 80, y: 170, width: 840, height: 220, rx: 24, fill: 'rgba(255,176,32,.08)', stroke: AM, 'stroke-width': 6 }, 0.3, 'pop');
      Tx('100.64.0.0', 500, 260, 0.4, { tam: 46, peso: 900, mono: true, cor: AM }); Tx('até 100.127.255.255', 500, 340, 0.6, { tam: 36, peso: 900, mono: true, cor: AM });
      Tx('reservada para CGNAT', 500, 480, 1.0, { tam: 34, peso: 900, cor: BR });
      Rr(80, 580, 240, 120, BR, 1.4); Tx('roteador', 200, 652, 1.45, { tam: 26, peso: 900 }); Pth('M320 640 L680 640', AM, 6, 1.6); Tx('100.64.x.x', 500, 620, 1.7, { tam: 28, peso: 900, mono: true, cor: AM }); Rr(680, 580, 240, 120, ACCc, 1.8); Tx('provedor', 800, 652, 1.85, { tam: 26, peso: 900, cor: ACCc });
      Tx('nem privada de casa, nem pública', 500, 830, 2.2, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'nat_comparar') {
      // #22: WAN do roteador x "meu IP" do site: diferentes = outro NAT no caminho
      const AM = '#ffb020';
      Rr(60, 160, 400, 200, AM, 0.3); Tx('WAN do roteador', 260, 230, 0.35, { tam: 26, peso: 900, cor: DIM }); Tx('100.64.12.34', 260, 310, 0.45, { tam: 34, peso: 900, mono: true, cor: AM });
      Rr(540, 160, 400, 200, ACCc, 0.6); Tx('site "meu IP"', 740, 230, 0.65, { tam: 26, peso: 900, cor: DIM }); Tx('203.0.113.7', 740, 310, 0.75, { tam: 34, peso: 900, mono: true, cor: ACCc });
      Tx('≠', 500, 290, 1.1, { tam: 70, peso: 900, cor: RUIM });
      add('rect', 0, { x: 100, y: 500, width: 800, height: 200, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 1.5, 'pop');
      Tx('diferentes?', 500, 580, 1.6, { tam: 36, peso: 900, cor: RUIM }); Tx('tem outro NAT no caminho', 500, 650, 1.8, { tam: 32, peso: 900, cor: BR });
      Tx('iguais: o IP público é seu', 500, 840, 2.3, { tam: 28, peso: 900, cor: OK });
    } else if (tipo === 'nat_porta_falha') {
      // #22: o pedido de fora chega no NAT do provedor, que não sabe para qual cliente mandar
      const AM = '#ffb020';
      Rr(40, 180, 220, 120, BR, 0.2); Tx('de fora', 150, 252, 0.25, { tam: 28, peso: 900 });
      Pth('M260 240 L420 240', AM, 6, 0.5); Luz([[260, 240], [420, 240]], 0.6, AM, 11);
      Rr(420, 160, 260, 160, ACCc, 0.7); Tx('CGNAT', 550, 235, 0.75, { tam: 34, peso: 900, cor: ACCc }); Tx('203.0.113.7', 550, 285, 0.8, { tam: 22, peso: 900, mono: true, cor: ACCc });
      [0, 1, 2].forEach(k => { const y = 440 + k * 120; Pth(`M550 330 L800 ${y}`, DIM, 4, 1.1 + k * 0.1); Rr(800, y - 45, 160, 90, DIM, 1.2 + k * 0.1); Tx('casa ' + (k + 1), 880, y + 10, 1.25 + k * 0.1, { tam: 22, peso: 900, cor: DIM }); Tx('?', 650, (330 + y) / 2 - 14, 1.4 + k * 0.1, { tam: 40, peso: 900, cor: RUIM }); });   // ? no meio de cada linha (prints 1: em cima das casas)
      add('rect', 0, { x: 60, y: 780, width: 700, height: 120, rx: 20, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 2.0, 'pop');
      Tx('para qual casa?', 410, 855, 2.1, { tam: 34, peso: 900, cor: RUIM });
    } else if (tipo === 'nat_solucoes') {
      [['1', 'IP público com o provedor', ACCc], ['2', 'IPv6', OK], ['3', 'acesso remoto de dentro para fora', '#b06bff']].forEach(([n, s, c], k) => { const y = 230 + k * 200, t = 0.4 + k * 0.5;
        add('rect', 0, { x: 60, y: y - 75, width: 880, height: 150, rx: 22, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 5 }, t, 'pop');
        add('rect', 0, { x: 60, y: y - 75, width: 110, height: 150, rx: 22, fill: c, stroke: 'none' }, t, 'pop'); Tx(n, 115, y + 22, t + 0.05, { tam: 54, peso: 900, cor: '#0b0d12' });
        Tx(s, 200, y + 14, t + 0.1, { tam: 30, peso: 900, al: 'start', cor: BR }); });
    } else if (tipo === 'nat_resumo') {
      const linhas = [['IP privado', 'só dentro de casa', OK], ['NAT', 'a casa num IP público', ACCc], ['abrir porta', 'porta → IP interno', '#ffb020'], ['CGNAT', 'IP dividido entre clientes', '#b06bff'], ['WAN 100.64', 'porta não abre', RUIM], ['saídas', 'IP público, IPv6, acesso remoto', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 380, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'v6_tamanho') {
      // #23: 32 bits contra 128 bits, em quadradinhos
      const AM = '#ffb020';
      Tx('IPv4', 120, 190, 0.2, { tam: 34, peso: 900, cor: AM, al: 'start' }); Tx('32 bits', 880, 190, 0.3, { tam: 30, peso: 900, cor: AM, al: 'end' });
      for (let i = 0; i < 32; i++) add('rect', 0, { x: 120 + (i % 16) * 48, y: 220 + Math.floor(i / 16) * 48, width: 40, height: 40, rx: 6, fill: AM, stroke: 'none' }, 0.4 + i * 0.01, 'pop');
      Tx('IPv6', 120, 420, 1.0, { tam: 34, peso: 900, cor: ACCc, al: 'start' }); Tx('128 bits', 880, 420, 1.1, { tam: 30, peso: 900, cor: ACCc, al: 'end' });
      for (let i = 0; i < 128; i++) add('rect', 0, { x: 120 + (i % 16) * 48, y: 450 + Math.floor(i / 16) * 48, width: 40, height: 40, rx: 6, fill: ACCc, stroke: 'none' }, 1.2 + i * 0.006, 'pop');
    } else if (tipo === 'v6_quantidade') {
      // #23: cada bit dobra a conta
      const AM = '#ffb020';
      add('rect', 0, { x: 80, y: 160, width: 840, height: 200, rx: 22, fill: 'rgba(255,176,32,.07)', stroke: AM, 'stroke-width': 5 }, 0.3, 'pop');
      Tx('IPv4: 2³²', 500, 235, 0.4, { tam: 34, peso: 900, cor: AM }); Tx('uns 4 bilhões', 500, 310, 0.6, { tam: 40, peso: 900, cor: BR });
      add('rect', 0, { x: 80, y: 420, width: 840, height: 280, rx: 22, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 5 }, 1.0, 'pop');
      Tx('IPv6: 2¹²⁸', 500, 495, 1.1, { tam: 34, peso: 900, cor: ACCc }); Tx('número com 39 dígitos', 500, 575, 1.3, { tam: 38, peso: 900, cor: BR });
      Tx('340.282.366.920.938.463.463...', 500, 645, 1.5, { tam: 26, peso: 900, mono: true, cor: DIM });
      Tx('endereço que não acaba', 500, 820, 2.0, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'v6_escrita') {
      // #23 (o truque prometido): oito blocos; zeros à esquerda somem; zeros seguidos viram ::
      const AM = '#ffb020';
      Tx('8 blocos hexadecimais', 500, 160, 0.2, { tam: 30, peso: 900, cor: DIM });
      Tx('2001:0db8:00a1:0042:', 500, 240, 0.4, { tam: 40, peso: 900, mono: true, cor: BR }); Tx('0000:0000:0000:0020', 500, 300, 0.5, { tam: 40, peso: 900, mono: true, cor: BR });
      add('rect', 0, { x: 80, y: 360, width: 840, height: 150, rx: 20, fill: 'rgba(255,255,255,.04)', stroke: DIM, 'stroke-width': 3 }, 1.0, 'pop');
      Tx('1. zeros à esquerda somem', 500, 410, 1.1, { tam: 30, peso: 900, cor: OK }); Tx('0db8 → db8   00a1 → a1', 500, 470, 1.3, { tam: 30, peso: 900, mono: true, cor: OK });
      add('rect', 0, { x: 80, y: 540, width: 840, height: 150, rx: 20, fill: 'rgba(255,176,32,.06)', stroke: AM, 'stroke-width': 3 }, 1.8, 'pop');
      Tx('2. blocos de zero seguidos', 500, 590, 1.9, { tam: 30, peso: 900, cor: AM }); Tx('viram ::  (uma vez só)', 500, 650, 2.1, { tam: 30, peso: 900, mono: true, cor: AM });
      add('rect', 0, { x: 80, y: 740, width: 840, height: 130, rx: 22, fill: 'rgba(25,195,255,.1)', stroke: ACCc, 'stroke-width': 5 }, 2.6, 'pop');
      Tx('2001:db8:a1:42::20', 500, 822, 2.7, { tam: 46, peso: 900, mono: true, cor: ACCc });
    } else if (tipo === 'v6_prefixo') {
      // #23: a primeira metade diz a rede, a segunda o aparelho
      add('rect', 0, { x: 60, y: 200, width: 430, height: 160, rx: 18, fill: 'rgba(25,195,255,.12)', stroke: ACCc, 'stroke-width': 5 }, 0.3, 'pop');
      Tx('2001:db8:a1:42', 275, 292, 0.4, { tam: 34, peso: 900, mono: true, cor: ACCc });
      add('rect', 0, { x: 510, y: 200, width: 430, height: 160, rx: 18, fill: 'rgba(61,255,154,.1)', stroke: OK, 'stroke-width': 5 }, 0.9, 'pop');
      Tx('::a', 725, 292, 1.0, { tam: 40, peso: 900, mono: true, cor: OK });
      Tx('prefixo: a rede', 275, 430, 1.3, { tam: 30, peso: 900, cor: ACCc }); Tx('64 bits', 275, 480, 1.4, { tam: 26, peso: 900, cor: DIM });
      Tx('final: o aparelho', 725, 430, 1.6, { tam: 30, peso: 900, cor: OK }); Tx('64 bits', 725, 480, 1.7, { tam: 26, peso: 900, cor: DIM });
      Tx('como rua e número da casa', 500, 700, 2.2, { tam: 32, peso: 900, cor: BR });
    } else if (tipo === 'v6_delegacao') {
      // #23: o provedor delega um bloco; o roteador tira um /64 para a casa; cada aparelho monta o seu
      Rr(300, 150, 400, 120, BR, 0.2); Tx('provedor', 500, 205, 0.25, { tam: 28, peso: 900 }); Tx('entrega 2001:db8:a1::/56', 500, 248, 0.35, { tam: 22, peso: 900, mono: true, cor: ACCc });
      Pth('M500 270 L500 360', ACCc, 6, 0.6); Luz([[500, 270], [500, 360]], 0.7, ACCc, 11);
      Rr(300, 360, 400, 120, ACCc, 0.9); Tx('roteador', 500, 415, 0.95, { tam: 28, peso: 900, cor: ACCc }); Tx('LAN 2001:db8:a1:42::/64', 500, 458, 1.05, { tam: 22, peso: 900, mono: true, cor: ACCc });
      [['celular', '::a'], ['TV', '::b'], ['notebook', '::c']].forEach(([n, s], k) => { const x = 180 + k * 320, t = 1.4 + k * 0.3;
        Pth(`M500 480 L${x} 600`, OK, 4, t - 0.1); Rr(x - 140, 600, 280, 130, OK, t); Tx(n, x, 655, t + 0.05, { tam: 26, peso: 900 }); Tx(s, x, 705, t + 0.1, { tam: 30, peso: 900, mono: true, cor: OK }); });
      Tx('cada aparelho monta o próprio', 500, 830, 2.5, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'v6_sem_nat') {
      const AM = '#ffb020';
      Tx('IPv4', 250, 170, 0.2, { tam: 32, peso: 900, cor: AM }); Tx('IPv6', 750, 170, 0.3, { tam: 32, peso: 900, cor: ACCc });
      Pth('M500 140 L500 760', DIM, 2, 0.3);
      Rr(110, 210, 280, 100, AM, 0.4); Tx('192.168.1.20', 250, 272, 0.45, { tam: 24, peso: 900, mono: true, cor: AM });
      Pth('M250 310 L250 380', AM, 5, 0.6); Rr(150, 380, 200, 90, AM, 0.7); Tx('NAT', 250, 438, 0.75, { tam: 30, peso: 900, cor: AM }); Pth('M250 470 L250 540', AM, 5, 0.9);
      Rr(110, 540, 280, 100, AM, 1.0); Tx('203.0.113.7', 250, 602, 1.05, { tam: 24, peso: 900, mono: true, cor: AM });
      Rr(590, 210, 320, 100, ACCc, 1.3); Tx('2001:db8:a1:42::a', 750, 272, 1.35, { tam: 22, peso: 900, mono: true, cor: ACCc });
      Pth('M750 310 L750 540', ACCc, 6, 1.6); Luz([[750, 310], [750, 540]], 1.7, ACCc, 11);
      Rr(590, 540, 320, 100, ACCc, 1.9); Tx('o mesmo endereço', 750, 602, 1.95, { tam: 24, peso: 900, cor: ACCc });
      add('rect', 0, { x: 560, y: 700, width: 380, height: 110, rx: 18, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 4 }, 2.3, 'pop'); Tx('sem CGNAT no caminho', 750, 768, 2.4, { tam: 26, peso: 900, cor: OK });
    } else if (tipo === 'v6_pilha_dupla') {
      const AM = '#ffb020';
      Rr(330, 160, 340, 120, BR, 0.2); Tx('aparelho', 500, 232, 0.25, { tam: 30, peso: 900 });
      Pth('M440 280 L230 420', AM, 6, 0.5); Pth('M560 280 L770 420', ACCc, 6, 0.6);
      Rr(60, 420, 340, 130, AM, 0.8); Tx('IPv4', 230, 475, 0.85, { tam: 32, peso: 900, cor: AM }); Tx('site só com v4', 230, 520, 0.95, { tam: 22, peso: 900, cor: DIM });
      Rr(600, 420, 340, 130, ACCc, 1.0); Tx('IPv6', 770, 475, 1.05, { tam: 32, peso: 900, cor: ACCc }); Tx('site com v6', 770, 520, 1.15, { tam: 22, peso: 900, cor: DIM });
      add('rect', 0, { x: 120, y: 650, width: 760, height: 130, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.6, 'pop');
      Tx('pilha dupla: os dois juntos', 500, 728, 1.7, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'v6_resumo') {
      const linhas = [['tamanho', '128 bits', ACCc], ['escrita', '8 blocos, :: encurta', '#ffb020'], ['na casa', 'prefixo /64', OK], ['NAT', 'não precisa', '#b06bff'], ['firewall', 'continua bloqueando', RUIM], ['pilha dupla', 'v4 e v6 juntos', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 380, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'mtu_tamanho') {
      // #24: MTU = o maior pacote que passa num enlace
      const AM = '#ffb020';
      Rr(120, 190, 760, 150, OK, 0.3); Tx('pacote', 260, 280, 0.35, { tam: 30, peso: 900 }); Tx('1500 bytes', 660, 280, 0.45, { tam: 40, peso: 900, mono: true, cor: OK });
      Pth('M120 420 L880 420', DIM, 3, 0.7); Tx('tamanho máximo no enlace', 500, 480, 0.8, { tam: 30, peso: 900, cor: BR });
      add('rect', 0, { x: 200, y: 580, width: 600, height: 170, rx: 24, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.2, 'pop');
      Tx('rede comum', 500, 650, 1.3, { tam: 28, peso: 900, cor: DIM }); Tx('MTU 1500', 500, 715, 1.4, { tam: 46, peso: 900, mono: true, cor: OK });
    } else if (tipo === 'mtu_maior') {
      // #24: trecho com MTU menor: fragmenta ou descarta
      const AM = '#ffb020';
      Rr(60, 180, 260, 110, OK, 0.2); Tx('1500', 190, 248, 0.25, { tam: 34, peso: 900, mono: true, cor: OK });
      Pth('M320 235 L420 235', DIM, 4, 0.4); Rr(420, 170, 200, 130, AM, 0.5); Tx('trecho', 520, 225, 0.55, { tam: 24, peso: 900, cor: AM }); Tx('1492', 520, 268, 0.6, { tam: 30, peso: 900, mono: true, cor: AM });
      Tx('não cabe', 790, 248, 0.8, { tam: 32, peso: 900, cor: RUIM });
      add('rect', 0, { x: 60, y: 400, width: 420, height: 300, rx: 22, fill: 'rgba(25,195,255,.07)', stroke: ACCc, 'stroke-width': 4 }, 1.2, 'pop');
      Tx('fragmenta', 270, 470, 1.3, { tam: 32, peso: 900, cor: ACCc }); Rr(110, 530, 150, 90, ACCc, 1.5); Rr(280, 530, 150, 90, ACCc, 1.6); Tx('pedaços', 270, 670, 1.7, { tam: 24, peso: 900, cor: DIM });
      add('rect', 0, { x: 520, y: 400, width: 420, height: 300, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 4 }, 1.9, 'pop');
      Tx('ou descarta', 730, 470, 2.0, { tam: 32, peso: 900, cor: RUIM }); Tx('✕', 730, 610, 2.2, { tam: 90, peso: 900, cor: RUIM });
    } else if (tipo === 'mtu_df') {
      // #24: não fragmentar: o roteador descarta e devolve o aviso
      const AM = '#ffb020';
      Rr(60, 200, 280, 130, RUIM, 0.2); Tx('1500', 200, 255, 0.25, { tam: 32, peso: 900, mono: true, cor: BR }); Tx('não fragmentar', 200, 300, 0.3, { tam: 22, peso: 900, cor: RUIM });
      Pth('M340 265 L560 265', BR, 5, 0.5); Luz([[340, 265], [560, 265]], 0.6, BR, 10);
      Rr(560, 190, 360, 150, AM, 0.8); Tx('roteador', 740, 250, 0.85, { tam: 28, peso: 900, cor: AM }); Tx('MTU 1492', 740, 300, 0.9, { tam: 26, peso: 900, mono: true, cor: AM });
      Tx('✕ descarta', 740, 400, 1.2, { tam: 30, peso: 900, cor: RUIM });
      Pth('M740 450 C740 560 200 560 200 450', '#ff9a3d', 5, 1.5); Luz([[740, 450], [470, 560], [200, 450]], 1.6, '#ff9a3d', 11);
      add('rect', 0, { x: 120, y: 640, width: 760, height: 150, rx: 22, fill: 'rgba(255,154,61,.08)', stroke: '#ff9a3d', 'stroke-width': 5 }, 2.0, 'pop');
      Tx('aviso: grande demais', 500, 728, 2.1, { tam: 34, peso: 900, cor: '#ff9a3d' });
    } else if (tipo === 'mtu_sintoma') {
      const AM = '#ffb020';
      [['ping', 'pequeno', OK, '✓'], ['começo da conexão', 'pequeno', OK, '✓'], ['página do site', 'grande', RUIM, '✕']].forEach(([a, b, c, s], k) => { const y = 230 + k * 180, t = 0.3 + k * 0.5;
        add('rect', 0, { x: 80, y: y - 70, width: 840, height: 140, rx: 20, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 4 }, t, 'pop');
        Tx(a, 120, y - 6, t + 0.05, { tam: 32, peso: 900, al: 'start', cor: BR }); Tx(b, 120, y + 38, t + 0.1, { tam: 24, peso: 900, al: 'start', cor: DIM }); Tx(s, 860, y + 20, t + 0.15, { tam: 60, peso: 900, cor: c }); });
      Tx('pequeno passa, grande some', 500, 820, 2.0, { tam: 30, peso: 900, cor: AM });
    } else if (tipo === 'mtu_teste_ping') {
      // #24 (o teste prometido): ping com tamanho fixo e não fragmentar
      const AM = '#ffb020';
      add('rect', 0, { x: 50, y: 180, width: 900, height: 140, rx: 18, fill: '#0b0f16', stroke: DIM, 'stroke-width': 3 }, 0.2, 'pop');
      Tx('ping 203.0.113.10 -f -l 1472', 500, 265, 0.4, { tam: 36, peso: 900, mono: true, cor: BR });
      [['-f', 'não fragmentar', RUIM, 330], ['-l', 'tamanho do pacote', ACCc, 670]].forEach(([a, b, c, x], k) => { const t = 1.0 + k * 0.5;
        Rr(x - 150, 400, 300, 170, c, t); Tx(a, x, 470, t + 0.05, { tam: 48, peso: 900, mono: true, cor: c }); Tx(b, x, 530, t + 0.1, { tam: 24, peso: 900, cor: BR }); });
      Tx('no Windows', 500, 700, 2.0, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'mtu_28') {
      const AM = '#ffb020';
      add('rect', 0, { x: 250, y: 170, width: 500, height: 110, rx: 14, fill: 'rgba(25,195,255,.2)', stroke: ACCc, 'stroke-width': 4 }, 0.3, 'pop'); Tx('cabeçalho: 28', 500, 238, 0.35, { tam: 32, peso: 900, cor: ACCc });
      add('rect', 0, { x: 250, y: 280, width: 500, height: 280, rx: 14, fill: 'rgba(196,154,106,.25)', stroke: '#c49a6a', 'stroke-width': 4 }, 0.6, 'pop'); Tx('dados: 1472', 500, 430, 0.65, { tam: 36, peso: 900, cor: BR });
      Tx('20 do IP + 8 do ICMP', 500, 630, 1.0, { tam: 26, peso: 900, cor: DIM });
      add('rect', 0, { x: 200, y: 700, width: 600, height: 140, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.4, 'pop');
      Tx('1472 + 28 = 1500', 500, 790, 1.5, { tam: 44, peso: 900, mono: true, cor: OK });
    } else if (tipo === 'mtu_desce') {
      const linhas = [['1472', 'precisa fragmentar', RUIM], ['1468', 'precisa fragmentar', RUIM], ['1464', 'resposta ok', OK]];
      linhas.forEach(([a, b, c], k) => { const y = 220 + k * 150, t = 0.3 + k * 0.6;
        add('rect', 0, { x: 80, y: y - 55, width: 840, height: 110, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 4 }, t, 'pop');
        Tx('-l ' + a, 130, y + 14, t + 0.05, { tam: 34, peso: 900, mono: true, al: 'start', cor: BR }); Tx(b, 880, y + 12, t + 0.1, { tam: 28, peso: 900, al: 'end', cor: c }); });
      add('rect', 0, { x: 120, y: 690, width: 760, height: 160, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 2.2, 'pop');
      Tx('o maior que passa + 28', 500, 755, 2.3, { tam: 28, peso: 900, cor: DIM }); Tx('= MTU real do caminho', 500, 815, 2.4, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'mtu_resumo') {
      const linhas = [['MTU', 'tamanho máximo do pacote', ACCc], ['rede comum', '1500', OK], ['PPPoE', '1492', '#ffb020'], ['não fragmentar', 'descarta e avisa', RUIM], ['aviso bloqueado', 'site trava', '#b06bff'], ['teste', 'ping -f -l + 28', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 420, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'loop_cabo') {
      // #25: dois caminhos entre os mesmos pontos = loop
      const AM = '#ffb020';
      Rr(380, 160, 240, 100, BR, 0.2); Tx('switch A', 500, 222, 0.25, { tam: 28, peso: 900 });
      Rr(120, 420, 240, 100, BR, 0.4); Tx('switch B', 240, 482, 0.45, { tam: 28, peso: 900 });
      Rr(640, 420, 240, 100, BR, 0.5); Tx('switch C', 760, 482, 0.55, { tam: 28, peso: 900 });
      Pth('M440 260 L260 420', ACCc, 6, 0.7); Pth('M560 260 L740 420', ACCc, 6, 0.8);
      Pth('M360 470 L640 470', '#ffd21a', 8, 1.2); Tx('o cabo a mais', 500, 440, 1.3, { tam: 26, peso: 900, cor: '#ffd21a' });
      add('rect', 0, { x: 120, y: 640, width: 760, height: 160, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 1.8, 'pop');
      Tx('mais de um caminho', 500, 705, 1.9, { tam: 32, peso: 900, cor: RUIM }); Tx('ou cabo saindo e voltando no mesmo switch', 500, 760, 2.1, { tam: 24, peso: 900, cor: BR });
    } else if (tipo === 'loop_broadcast') {
      // #25: o broadcast é repetido em todas as portas e volta
      Rr(380, 160, 240, 100, BR, 0.2); Tx('switch', 500, 222, 0.25, { tam: 30, peso: 900 });
      [180, 500, 820].forEach((x, k) => { Pth(`M500 260 L${x} 420`, ACCc, 5, 0.5 + k * 0.15); Luz([[500, 260], [x, 420]], 0.6 + k * 0.15, ACCc, 10); Rr(x - 90, 420, 180, 80, ACCc, 0.8 + k * 0.15); Tx('cópia', x, 470, 0.85 + k * 0.15, { tam: 24, peso: 900, cor: ACCc }); });
      Pth('M820 500 C820 620 180 620 180 500', RUIM, 5, 1.6); Tx('volta pelo loop', 500, 650, 1.8, { tam: 28, peso: 900, cor: RUIM });
      add('rect', 0, { x: 200, y: 720, width: 600, height: 130, rx: 22, fill: 'rgba(255,77,77,.08)', stroke: RUIM, 'stroke-width': 5 }, 2.1, 'pop');
      Tx('e nunca para', 500, 800, 2.2, { tam: 38, peso: 900, cor: RUIM });
    } else if (tipo === 'loop_sem_ttl') {
      const AM = '#ffb020';
      Rr(60, 170, 420, 230, OK, 0.2); Tx('pacote IP', 270, 235, 0.25, { tam: 30, peso: 900, cor: OK }); Tx('TTL: 64 → 0', 270, 300, 0.35, { tam: 30, peso: 900, mono: true, cor: BR }); Tx('um dia morre', 270, 360, 0.45, { tam: 24, peso: 900, cor: DIM });
      Rr(520, 170, 420, 230, RUIM, 0.7); Tx('quadro (camada 2)', 730, 235, 0.75, { tam: 28, peso: 900, cor: RUIM }); Tx('sem TTL', 730, 300, 0.85, { tam: 30, peso: 900, mono: true, cor: BR }); Tx('roda para sempre', 730, 360, 0.95, { tam: 24, peso: 900, cor: DIM });
      [1, 2, 4, 8].forEach((n, k) => { const x = 170 + k * 220; Tx('volta ' + (k + 1), x, 520, 1.3 + k * 0.3, { tam: 24, peso: 900, cor: DIM }); Tx('×' + n, x, 590, 1.35 + k * 0.3, { tam: 44, peso: 900, mono: true, cor: k > 1 ? RUIM : AM }); });
      Tx('e se multiplica a cada volta', 500, 760, 2.6, { tam: 32, peso: 900, cor: RUIM });
    } else if (tipo === 'loop_tabela_mac') {
      add('rect', 0, { x: 120, y: 160, width: 760, height: 340, rx: 20, fill: '#0b0f16', stroke: DIM, 'stroke-width': 3 }, 0.2, 'pop');
      Tx('tabela de endereços', 500, 220, 0.3, { tam: 28, peso: 900, cor: DIM });
      Tx('PC do caixa → porta 1', 500, 310, 0.6, { tam: 32, peso: 900, mono: true, cor: OK });
      Tx('PC do caixa → porta 2', 500, 380, 1.2, { tam: 32, peso: 900, mono: true, cor: RUIM });
      Tx('PC do caixa → porta 1', 500, 450, 1.8, { tam: 32, peso: 900, mono: true, cor: '#ffb020' });
      add('rect', 0, { x: 120, y: 600, width: 760, height: 170, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 2.3, 'pop');
      Tx('o mesmo aparelho', 500, 670, 2.4, { tam: 32, peso: 900, cor: RUIM }); Tx('pula de porta em porta', 500, 730, 2.5, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'stp_raiz') {
      // #25: raiz eleita, melhor caminho, a porta do loop bloqueada
      const AM = '#ffb020';
      Rr(380, 160, 240, 100, '#ffc21a', 0.2); Tx('A · raiz', 500, 222, 0.25, { tam: 28, peso: 900, cor: '#ffc21a' });
      Rr(120, 420, 240, 100, BR, 0.4); Tx('B', 240, 482, 0.45, { tam: 30, peso: 900 });
      Rr(640, 420, 240, 100, BR, 0.5); Tx('C', 760, 482, 0.55, { tam: 30, peso: 900 });
      Pth('M440 260 L260 420', OK, 6, 0.8); Pth('M560 260 L740 420', OK, 6, 0.9);
      Pth('M360 470 L640 470', AM, 6, 1.3); Tx('✕', 500, 492, 1.5, { tam: 54, peso: 900, cor: AM }); Tx('porta bloqueada', 500, 570, 1.6, { tam: 28, peso: 900, cor: AM });
      Tx('melhor caminho até a raiz', 500, 760, 2.0, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'stp_reserva') {
      const AM = '#ffb020';
      Rr(380, 160, 240, 100, '#ffc21a', 0.2); Tx('A · raiz', 500, 222, 0.25, { tam: 28, peso: 900, cor: '#ffc21a' });
      Rr(120, 420, 240, 100, BR, 0.3); Tx('B', 240, 482, 0.35, { tam: 30, peso: 900 }); Rr(640, 420, 240, 100, BR, 0.35); Tx('C', 760, 482, 0.4, { tam: 30, peso: 900 });
      Pth('M440 260 L260 420', RUIM, 6, 0.6); Tx('✕ caiu', 300, 330, 0.9, { tam: 30, peso: 900, cor: RUIM });
      Pth('M560 260 L740 420', OK, 6, 0.7); Pth('M360 470 L640 470', OK, 6, 1.3); Luz([[640, 470], [360, 470]], 1.4, OK, 11); Tx('liberada', 500, 440, 1.5, { tam: 28, peso: 900, cor: OK });
      add('rect', 0, { x: 120, y: 640, width: 760, height: 160, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.9, 'pop');
      Tx('a rede continua', 500, 705, 2.0, { tam: 34, peso: 900, cor: OK }); Tx('no modo rápido: poucos segundos', 500, 760, 2.2, { tam: 24, peso: 900, cor: BR });
    } else if (tipo === 'stp_bpdu_guard') {
      const AM = '#ffb020';
      Rr(330, 160, 340, 110, ACCc, 0.2); Tx('switch do provedor', 500, 225, 0.25, { tam: 26, peso: 900, cor: ACCc });
      Pth('M500 270 L500 420', '#ff8a1a', 6, 0.5); Rr(380, 420, 240, 100, '#ff8a1a', 0.7); Tx('porta do cliente', 500, 480, 0.75, { tam: 24, peso: 900, cor: '#ff8a1a' });
      [['detecção de loop', 200], ['BPDU guard', 800]].forEach(([s, x], k) => { add('rect', 0, { x: x - 170, y: 580, width: 340, height: 110, rx: 18, fill: 'rgba(255,138,26,.08)', stroke: '#ff8a1a', 'stroke-width': 4 }, 1.1 + k * 0.3, 'pop'); Tx(s, x, 645, 1.2 + k * 0.3, { tam: 26, peso: 900, cor: BR }); });
      Tx('a porta cai sozinha', 500, 800, 1.9, { tam: 32, peso: 900, cor: OK }); Tx('antes de derrubar o resto', 500, 850, 2.0, { tam: 24, peso: 900, cor: DIM });
    } else if (tipo === 'loop_resumo') {
      const linhas = [['loop', 'caminho duplicado', '#ffd21a'], ['broadcast', 'roda para sempre', RUIM], ['tabela MAC', 'enlouquece', '#ffb020'], ['STP', 'bloqueia a porta repetida', OK], ['reserva', 'libera se cair', ACCc], ['no campo', 'um cabo por vez', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 380, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'rota_tabela') {
      // #26: cada linha: para esta rede, por este próximo salto
      add('rect', 0, { x: 60, y: 160, width: 880, height: 90, rx: 14, fill: 'rgba(255,255,255,.06)', stroke: 'none' }, 0.2, 'pop');
      Tx('destino', 120, 218, 0.25, { tam: 28, peso: 900, al: 'start', cor: DIM }); Tx('saída', 640, 218, 0.3, { tam: 28, peso: 900, al: 'start', cor: DIM });
      [['10.20.30.0/24', 'link 1', ACCc], ['10.20.0.0/16', 'link 2', OK], ['0.0.0.0/0', 'provedor', '#ffb020']].forEach(([a, b, c], k) => { const y = 330 + k * 120, t = 0.5 + k * 0.4;
        add('rect', 0, { x: 60, y: y - 50, width: 880, height: 100, rx: 14, fill: 'rgba(255,255,255,.03)', stroke: c, 'stroke-width': 3 }, t, 'pop');
        Tx(a, 120, y + 12, t + 0.05, { tam: 32, peso: 900, mono: true, al: 'start', cor: BR }); Tx('→ ' + b, 640, y + 12, t + 0.1, { tam: 32, peso: 900, al: 'start', cor: c }); });
      Tx('próximo salto ou interface', 500, 760, 1.9, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'rota_mais_especifica') {
      Tx('destino: 10.20.30.5', 500, 190, 0.2, { tam: 36, peso: 900, mono: true, cor: BR });
      Rr(60, 260, 420, 180, ACCc, 0.5); Tx('10.20.30.0/24', 270, 335, 0.55, { tam: 30, peso: 900, mono: true, cor: ACCc }); Tx('prefixo maior', 270, 395, 0.65, { tam: 24, peso: 900, cor: DIM });
      Rr(520, 260, 420, 180, DIM, 0.7); Tx('10.20.0.0/16', 730, 335, 0.75, { tam: 30, peso: 900, mono: true, cor: DIM }); Tx('também serve', 730, 395, 0.85, { tam: 24, peso: 900, cor: DIM });
      Tx('✓', 270, 520, 1.2, { tam: 70, peso: 900, cor: OK });
      add('rect', 0, { x: 120, y: 620, width: 760, height: 160, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.5, 'pop');
      Tx('ganha a mais específica', 500, 685, 1.6, { tam: 34, peso: 900, cor: OK }); Tx('/24 vence /16', 500, 745, 1.7, { tam: 30, peso: 900, mono: true, cor: BR });
    } else if (tipo === 'rota_padrao') {
      Tx('destino: 203.0.113.10', 500, 190, 0.2, { tam: 34, peso: 900, mono: true, cor: BR });
      [['10.20.30.0/24', '✕'], ['10.20.0.0/16', '✕']].forEach(([a, s], k) => { const y = 300 + k * 110; Tx(a, 420, y, 0.4 + k * 0.2, { tam: 30, peso: 900, mono: true, cor: DIM }); Tx(s, 700, y, 0.5 + k * 0.2, { tam: 36, peso: 900, cor: RUIM }); });
      add('rect', 0, { x: 120, y: 500, width: 760, height: 200, rx: 22, fill: 'rgba(255,176,32,.08)', stroke: '#ffb020', 'stroke-width': 5 }, 1.0, 'pop');
      Tx('0.0.0.0/0', 500, 580, 1.1, { tam: 46, peso: 900, mono: true, cor: '#ffb020' }); Tx('rota padrão: pega o resto', 500, 650, 1.3, { tam: 30, peso: 900, cor: BR });
      Tx('→ provedor', 500, 790, 1.6, { tam: 34, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'rota_estatica_falha') {
      Rr(60, 200, 240, 110, BR, 0.2); Tx('R1', 180, 268, 0.25, { tam: 32, peso: 900 });
      Pth('M300 255 L470 255', RUIM, 6, 0.5); Tx('✕', 520, 275, 0.8, { tam: 60, peso: 900, cor: RUIM }); Pth('M570 255 L700 255', RUIM, 6, 0.6); Rr(700, 200, 240, 110, BR, 0.4); Tx('filial', 820, 268, 0.45, { tam: 30, peso: 900 });
      Pth('M180 310 C180 420 820 420 820 310', DIM, 4, 0.9); Tx('reserva: ninguém usa', 500, 440, 1.1, { tam: 26, peso: 900, cor: DIM });
      add('rect', 0, { x: 100, y: 540, width: 800, height: 220, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 1.4, 'pop');
      Tx('S 10.20.30.0/24 → link 1', 500, 620, 1.5, { tam: 30, peso: 900, mono: true, cor: RUIM }); Tx('continua lá, apontando', 500, 680, 1.6, { tam: 28, peso: 900, cor: BR }); Tx('para um caminho morto', 500, 730, 1.7, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'rota_dinamica_desvio') {
      // #26 (o desvio prometido)
      Rr(60, 200, 240, 110, BR, 0.2); Tx('R1', 180, 268, 0.25, { tam: 32, peso: 900 });
      Pth('M300 255 L470 255', RUIM, 6, 0.4); Tx('✕', 520, 275, 0.6, { tam: 60, peso: 900, cor: RUIM }); Pth('M570 255 L700 255', RUIM, 6, 0.45); Rr(700, 200, 240, 110, BR, 0.3); Tx('filial', 820, 268, 0.35, { tam: 30, peso: 900 });
      Pth('M820 310 C820 380 180 380 180 310', '#b06bff', 4, 0.9); Tx('aviso: caiu', 500, 395, 1.0, { tam: 26, peso: 900, cor: '#b06bff' });
      Pth('M180 310 C180 470 820 470 820 310', OK, 7, 1.4); Luz([[180, 330], [500, 450], [820, 330]], 1.5, OK, 12);
      add('rect', 0, { x: 100, y: 560, width: 800, height: 200, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.9, 'pop');
      Tx('O 10.20.30.0/24 → link 2', 500, 640, 2.0, { tam: 30, peso: 900, mono: true, cor: OK }); Tx('recalcula sozinho', 500, 705, 2.1, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'rota_quando') {
      add('rect', 0, { x: 60, y: 170, width: 420, height: 520, rx: 22, fill: 'rgba(255,176,32,.06)', stroke: '#ffb020', 'stroke-width': 4 }, 0.3, 'pop');
      Tx('estática', 270, 240, 0.35, { tam: 36, peso: 900, cor: '#ffb020' }); Tx('rede pequena', 270, 330, 0.5, { tam: 26, peso: 900, cor: BR }); Tx('uma saída só', 270, 380, 0.6, { tam: 26, peso: 900, cor: BR }); Tx('roteador do cliente', 270, 470, 0.7, { tam: 24, peso: 900, cor: DIM }); Tx('0.0.0.0/0 → provedor', 270, 560, 0.8, { tam: 22, peso: 900, mono: true, cor: '#ffb020' });
      add('rect', 0, { x: 520, y: 170, width: 420, height: 520, rx: 22, fill: 'rgba(176,107,255,.06)', stroke: '#b06bff', 'stroke-width': 4 }, 1.0, 'pop');
      Tx('dinâmica', 730, 240, 1.05, { tam: 36, peso: 900, cor: '#b06bff' }); Tx('vários caminhos', 730, 330, 1.2, { tam: 26, peso: 900, cor: BR }); Tx('redundância', 730, 380, 1.3, { tam: 26, peso: 900, cor: BR }); Tx('OSPF, BGP', 730, 470, 1.4, { tam: 26, peso: 900, cor: DIM });
    } else if (tipo === 'rota_misto') {
      Rr(330, 160, 340, 110, '#b06bff', 0.2); Tx('núcleo: dinâmica', 500, 225, 0.25, { tam: 28, peso: 900, cor: '#b06bff' });
      Pth('M400 270 L250 420', '#b06bff', 4, 0.5); Pth('M600 270 L750 420', '#b06bff', 4, 0.6); Pth('M250 470 L750 470', '#b06bff', 4, 0.7);
      Rr(130, 420, 240, 100, '#b06bff', 0.6); Rr(630, 420, 240, 100, '#b06bff', 0.7);
      [180, 320, 680, 820].forEach((x, k) => { Pth(`M${x < 500 ? 250 : 750} 520 L${x} 650`, '#ffb020', 3, 1.0 + k * 0.1); Rr(x - 60, 650, 120, 70, '#ffb020', 1.1 + k * 0.1); Tx('cliente', x, 692, 1.15 + k * 0.1, { tam: 18, peso: 900, cor: '#ffb020' }); });
      Tx('na ponta: estática', 500, 800, 1.6, { tam: 28, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'rota_resumo') {
      const linhas = [['tabela', 'decide o caminho', ACCc], ['mais específica', 'prefixo maior vence', OK], ['rota padrão', '0.0.0.0/0 pega o resto', '#ffb020'], ['estática', 'simples, não vê falha', '#ffb020'], ['dinâmica', 'desvia sozinha', '#b06bff'], ['no campo', 'show ip route', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 400, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'ospf_custo_soma') {
      // #27: custo por enlace; vence a menor soma
      const AM = '#ffb020';
      Rr(40, 380, 180, 100, BR, 0.2); Tx('R1', 130, 442, 0.25, { tam: 32, peso: 900 }); Rr(410, 160, 180, 100, BR, 0.3); Tx('R3', 500, 222, 0.35, { tam: 32, peso: 900 }); Rr(780, 380, 180, 100, BR, 0.4); Tx('R2', 870, 442, 0.45, { tam: 32, peso: 900 });
      Pth('M200 380 L430 260', ACCc, 6, 0.6); Pth('M570 260 L800 380', ACCc, 6, 0.7); Tx('10', 290, 300, 0.8, { tam: 34, peso: 900, cor: ACCc }); Tx('10', 710, 300, 0.85, { tam: 34, peso: 900, cor: ACCc });
      Pth('M220 450 L780 450', AM, 4, 0.9); Tx('100', 500, 500, 1.0, { tam: 34, peso: 900, cor: AM });
      add('rect', 0, { x: 100, y: 600, width: 800, height: 200, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.4, 'pop');
      Tx('10 + 10 = 20  ×  100', 500, 680, 1.5, { tam: 36, peso: 900, mono: true, cor: BR }); Tx('vence a menor soma', 500, 750, 1.7, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'ospf_formula') {
      add('rect', 0, { x: 100, y: 220, width: 800, height: 260, rx: 24, fill: 'rgba(25,195,255,.08)', stroke: ACCc, 'stroke-width': 5 }, 0.3, 'pop');
      Tx('custo =', 500, 300, 0.4, { tam: 38, peso: 900, cor: BR }); Tx('referência', 500, 370, 0.6, { tam: 40, peso: 900, cor: ACCc }); Pth('M300 395 L700 395', BR, 4, 0.7); Tx('banda do enlace', 500, 450, 0.8, { tam: 36, peso: 900, cor: '#ffb020' });
      Tx('enlace mais rápido, custo menor', 500, 640, 1.3, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'ospf_ref_100') {
      add('rect', 0, { x: 80, y: 170, width: 840, height: 130, rx: 18, fill: '#0b0f16', stroke: DIM, 'stroke-width': 3 }, 0.2, 'pop');
      Tx('referência padrão: 100 Mbps', 500, 250, 0.3, { tam: 34, peso: 900, mono: true, cor: '#ffb020' });
      [['100 M', '100 / 100', '1', OK], ['1 G', '100 / 1000', '0,1 → 1', RUIM], ['10 G', '100 / 10000', '0,01 → 1', RUIM]].forEach(([a, b, c, cor], k) => { const y = 400 + k * 120, t = 0.6 + k * 0.4;
        Tx(a, 170, y, t, { tam: 32, peso: 900, cor: BR }); Tx(b, 470, y, t + 0.05, { tam: 28, peso: 900, mono: true, cor: DIM }); Tx(c, 780, y, t + 0.1, { tam: 34, peso: 900, mono: true, cor }); });
      Tx('o custo não fica abaixo de 1', 500, 800, 2.0, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'ospf_empate') {
      const AM = '#ffb020';
      Rr(40, 380, 180, 100, BR, 0.2); Tx('R1', 130, 442, 0.25, { tam: 32, peso: 900 }); Rr(410, 160, 180, 100, BR, 0.3); Tx('R3', 500, 222, 0.35, { tam: 32, peso: 900 }); Rr(780, 380, 180, 100, BR, 0.4); Tx('R2', 870, 442, 0.45, { tam: 32, peso: 900 });
      Pth('M200 380 L430 260', DIM, 6, 0.6); Pth('M570 260 L800 380', DIM, 6, 0.7); Tx('10G: 1', 260, 290, 0.8, { tam: 28, peso: 900, cor: DIM }); Tx('10G: 1', 740, 290, 0.85, { tam: 28, peso: 900, cor: DIM });
      Pth('M220 450 L780 450', AM, 7, 0.9); Luz([[220, 450], [780, 450]], 1.0, AM, 12); Tx('1G: 1', 500, 500, 1.0, { tam: 30, peso: 900, cor: AM });
      add('rect', 0, { x: 100, y: 600, width: 800, height: 200, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 1.4, 'pop');
      Tx('1 + 1 = 2  ×  1', 500, 680, 1.5, { tam: 36, peso: 900, mono: true, cor: BR }); Tx('o 10G fica sem uso', 500, 750, 1.7, { tam: 30, peso: 900, cor: RUIM });
    } else if (tipo === 'ospf_ref_100g') {
      // #27 (o ajuste prometido)
      add('rect', 0, { x: 80, y: 170, width: 840, height: 130, rx: 18, fill: '#0b0f16', stroke: OK, 'stroke-width': 4 }, 0.2, 'pop');
      Tx('referência: 100 Gbps', 500, 250, 0.3, { tam: 36, peso: 900, mono: true, cor: OK });
      [['1 G', '100', '#ffb020'], ['10 G', '10', ACCc], ['100 G', '1', OK]].forEach(([a, c, cor], k) => { const y = 400 + k * 120, t = 0.6 + k * 0.4;
        Tx(a, 300, y, t, { tam: 34, peso: 900, cor: BR }); Tx('custo ' + c, 640, y, t + 0.1, { tam: 34, peso: 900, mono: true, cor }); });
      Tx('agora 10 + 10 = 20 vence 100', 500, 800, 2.0, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'ospf_custo_manual') {
      add('rect', 0, { x: 80, y: 170, width: 840, height: 190, rx: 18, fill: '#0b0f16', stroke: DIM, 'stroke-width': 3 }, 0.2, 'pop');
      Tx('interface do enlace reserva', 500, 235, 0.3, { tam: 26, peso: 900, cor: DIM }); Tx('ip ospf cost 200', 500, 310, 0.5, { tam: 40, peso: 900, mono: true, cor: OK });
      Rr(100, 460, 360, 160, ACCc, 1.0); Tx('principal', 280, 525, 1.05, { tam: 30, peso: 900, cor: ACCc }); Tx('soma 20', 280, 580, 1.1, { tam: 28, peso: 900, mono: true, cor: BR });
      Rr(540, 460, 360, 160, '#ffb020', 1.3); Tx('reserva', 720, 525, 1.35, { tam: 30, peso: 900, cor: '#ffb020' }); Tx('custo 200', 720, 580, 1.4, { tam: 28, peso: 900, mono: true, cor: BR });
      Tx('força o caminho principal', 500, 760, 1.8, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'ospf_ecmp') {
      Rr(40, 380, 180, 100, BR, 0.2); Tx('R1', 130, 442, 0.25, { tam: 32, peso: 900 }); Rr(780, 380, 180, 100, BR, 0.3); Tx('R2', 870, 442, 0.35, { tam: 32, peso: 900 });
      Pth('M220 400 C400 200 600 200 780 400', ACCc, 6, 0.6); Luz([[220, 400], [500, 250], [780, 400]], 0.7, ACCc, 11); Tx('soma 20', 500, 230, 0.8, { tam: 30, peso: 900, cor: ACCc });
      Pth('M220 460 C400 660 600 660 780 460', '#ffb020', 6, 0.9); Luz([[220, 460], [500, 610], [780, 460]], 1.0, '#ffb020', 11); Tx('soma 20', 500, 680, 1.1, { tam: 30, peso: 900, cor: '#ffb020' });
      add('rect', 0, { x: 150, y: 740, width: 700, height: 120, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.5, 'pop'); Tx('divide o tráfego entre os dois', 500, 812, 1.6, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'ospf_resumo') {
      const linhas = [['escolha', 'menor soma de custos', ACCc], ['custo', 'referência ÷ banda', OK], ['padrão 100M', '1G e 10G empatam', RUIM], ['corrigir', 'referência 100G', '#3dff9a'], ['em todos', 'a mesma referência', '#ffb020'], ['iguais', 'divide o tráfego', '#e8ecf2']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 400, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'bgp_as') {
      // #28: a internet como várias redes independentes
      const RX = '#b06bff';
      [[200, 260, 'provedor', OK], [500, 200, 'operadora', ACCc], [800, 260, 'empresa', '#ffb020'], [320, 520, 'operadora', ACCc], [680, 520, 'provedor', OK]].forEach(([x, y, n, c], k) => { const t = 0.3 + k * 0.25;
        add('rect', 0, { x: x - 120, y: y - 60, width: 240, height: 120, rx: 60, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 4 }, t, 'pop'); Tx(n, x, y + 10, t + 0.05, { tam: 26, peso: 900, cor: c }); });
      Pth('M320 260 L380 220', DIM, 3, 1.5); Pth('M620 220 L680 260', DIM, 3, 1.55); Pth('M260 320 L300 460', DIM, 3, 1.6); Pth('M740 320 L700 460', DIM, 3, 1.65); Pth('M440 520 L560 520', DIM, 3, 1.7);
      Tx('cada uma é um sistema autônomo', 500, 720, 1.9, { tam: 30, peso: 900, cor: BR });
    } else if (tipo === 'bgp_asn') {
      add('rect', 0, { x: 120, y: 170, width: 760, height: 520, rx: 26, fill: 'rgba(61,255,154,.05)', stroke: OK, 'stroke-width': 4 }, 0.2, 'pop');
      Tx('AS 64500', 500, 270, 0.3, { tam: 54, peso: 900, mono: true, cor: OK }); Tx('o número do provedor', 500, 330, 0.45, { tam: 26, peso: 900, cor: DIM });
      Pth('M200 380 L800 380', DIM, 2, 0.6);
      Tx('blocos registrados:', 500, 450, 0.8, { tam: 28, peso: 900, cor: BR });
      Tx('203.0.113.0/24', 500, 530, 1.0, { tam: 34, peso: 900, mono: true, cor: ACCc }); Tx('2001:db8::/32', 500, 600, 1.2, { tam: 34, peso: 900, mono: true, cor: ACCc });
    } else if (tipo === 'bgp_anuncio') {
      Rr(380, 170, 240, 100, OK, 0.2); Tx('AS 64500', 500, 232, 0.25, { tam: 30, peso: 900, mono: true, cor: OK });
      Tx('“203.0.113.0/24 está comigo”', 500, 330, 0.5, { tam: 28, peso: 900, cor: BR });
      Pth('M440 270 L240 440', OK, 5, 0.8); Pth('M560 270 L760 440', OK, 5, 0.9);
      Rr(120, 440, 240, 100, ACCc, 1.0); Tx('vizinho', 240, 502, 1.05, { tam: 28, peso: 900, cor: ACCc }); Rr(640, 440, 240, 100, ACCc, 1.1); Tx('vizinho', 760, 502, 1.15, { tam: 28, peso: 900, cor: ACCc });
      Pth('M240 540 L240 640', OK, 4, 1.4); Pth('M760 540 L760 640', OK, 4, 1.5); Luz([[240, 540], [240, 640]], 1.5, OK, 10); Luz([[760, 540], [760, 640]], 1.6, OK, 10);
      Tx('repassam adiante', 500, 700, 1.7, { tam: 30, peso: 900, cor: OK }); Tx('o mundo aprende o caminho', 500, 760, 1.9, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'bgp_as_path') {
      [[120, 'AS 64500', OK], [420, 'AS 64501', ACCc], [720, 'AS 64503', '#b06bff']].forEach(([x, n, c], k) => { Rr(x, 200, 200, 100, c, 0.2 + k * 0.3); Tx(n, x + 100, 262, 0.25 + k * 0.3, { tam: 26, peso: 900, mono: true, cor: c }); });
      Pth('M320 250 L420 250', OK, 4, 0.9); Pth('M620 250 L720 250', OK, 4, 1.0);
      add('rect', 0, { x: 100, y: 380, width: 800, height: 120, rx: 18, fill: '#0b0f16', stroke: DIM, 'stroke-width': 3 }, 1.2, 'pop');
      Tx('caminho: 64501 64500', 500, 452, 1.3, { tam: 34, peso: 900, mono: true, cor: BR });
      add('rect', 0, { x: 160, y: 580, width: 680, height: 160, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.6, 'pop');
      Tx('um critério: preferir', 500, 645, 1.7, { tam: 28, peso: 900, cor: BR }); Tx('o caminho mais curto', 500, 700, 1.8, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'bgp_transito') {
      Rr(60, 380, 220, 110, OK, 0.2); Tx('provedor', 170, 445, 0.25, { tam: 28, peso: 900, cor: OK });
      Rr(400, 200, 240, 110, ACCc, 0.4); Tx('operadora', 520, 265, 0.45, { tam: 28, peso: 900, cor: ACCc }); Rr(400, 560, 240, 110, ACCc, 0.5); Tx('operadora', 520, 625, 0.55, { tam: 28, peso: 900, cor: ACCc });
      Pth('M280 410 L400 270', ACCc, 6, 0.7); Pth('M280 460 L400 600', ACCc, 6, 0.8);
      Tx('internet', 840, 445, 1.0, { tam: 34, peso: 900, cor: BR }); Pth('M640 255 L770 420', DIM, 4, 1.1); Pth('M640 615 L770 470', DIM, 4, 1.15);
      Tx('compra trânsito: leva a qualquer destino', 500, 790, 1.4, { tam: 28, peso: 900, cor: ACCc });
    } else if (tipo === 'bgp_ptt') {
      const AM = '#ffb020';
      add('rect', 0, { x: 360, y: 340, width: 280, height: 150, rx: 75, fill: 'rgba(255,176,32,.08)', stroke: AM, 'stroke-width': 5 }, 0.3, 'pop'); Tx('PTT', 500, 430, 0.35, { tam: 44, peso: 900, cor: AM });
      [[120, 200], [880, 200], [120, 640], [880, 640], [500, 160]].forEach(([x, y], k) => { const t = 0.6 + k * 0.2; Rr(x - 90, y - 45, 180, 90, BR, t); Tx('rede', x, y + 10, t + 0.05, { tam: 24, peso: 900 }); Pth(`M${x} ${y} L500 415`, AM, 3, t + 0.1); });
      Tx('caminho mais curto e mais barato', 500, 790, 1.8, { tam: 28, peso: 900, cor: OK });
    } else if (tipo === 'bgp_prefixo_minimo') {
      [['IPv4', '/24', '203.0.113.0/24'], ['IPv6', '/48', '2001:db8:a::/48']].forEach(([v, p, ex], k) => { const x = 270 + k * 460, t = 0.3 + k * 0.5;
        add('rect', 0, { x: x - 200, y: 180, width: 400, height: 300, rx: 22, fill: 'rgba(61,255,154,.06)', stroke: OK, 'stroke-width': 4 }, t, 'pop');
        Tx(v, x, 250, t + 0.05, { tam: 30, peso: 900, cor: DIM }); Tx(p, x, 350, t + 0.1, { tam: 64, peso: 900, mono: true, cor: OK }); Tx(ex, x, 430, t + 0.15, { tam: 22, peso: 900, mono: true, cor: BR }); });
      add('rect', 0, { x: 140, y: 580, width: 720, height: 170, rx: 22, fill: 'rgba(255,77,77,.07)', stroke: RUIM, 'stroke-width': 5 }, 1.4, 'pop');
      Tx('menor que isso', 500, 650, 1.5, { tam: 30, peso: 900, cor: BR }); Tx('muita gente descarta', 500, 710, 1.6, { tam: 30, peso: 900, cor: RUIM });
    } else if (tipo === 'bgp_resumo') {
      const linhas = [['sistema autônomo', 'rede independente', '#b06bff'], ['ASN', 'o número de cada uma', OK], ['BGP', 'anuncia os prefixos', ACCc], ['caminho de AS', 'lista por onde passou', '#e8ecf2'], ['duas saídas', 'redundância', '#ffb020'], ['filtros', 'no que entra e sai', RUIM]];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 440, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'vel_wifi') {
      // #29: o Wi-Fi é o primeiro gargalo
      Rr(60, 360, 200, 110, BR, 0.2); Tx('roteador', 160, 425, 0.25, { tam: 26, peso: 900 });
      [380, 560].forEach((x, k) => add('rect', 0, { x, y: 300, width: 26, height: 230, rx: 6, fill: '#8a7a68', stroke: 'none' }, 0.5 + k * 0.2, 'pop'));
      Tx('parede', 393, 570, 0.6, { tam: 20, peso: 900, cor: DIM }); Tx('parede', 573, 570, 0.8, { tam: 20, peso: 900, cor: DIM });
      Pth('M260 415 L740 415', '#ffb020', 4, 0.9); Rr(740, 360, 200, 110, '#ffb020', 1.0); Tx('celular', 840, 425, 1.05, { tam: 26, peso: 900, cor: '#ffb020' });
      [['distância', 0], ['paredes', 1], ['o próprio aparelho', 2]].forEach(([s, k]) => Tx(s, 500, 660 + k * 56, 1.3 + k * 0.2, { tam: 28, peso: 900, cor: BR }));
    } else if (tipo === 'vel_porta_100') {
      Rr(80, 200, 360, 160, RUIM, 0.2); Tx('porta 100 Mbps', 260, 270, 0.25, { tam: 30, peso: 900, cor: RUIM }); Tx('para em ~94', 260, 320, 0.35, { tam: 26, peso: 900, mono: true, cor: BR });
      Rr(560, 200, 360, 160, OK, 0.5); Tx('porta 1 Gbps', 740, 270, 0.55, { tam: 30, peso: 900, cor: OK }); Tx('passa dos 500', 740, 320, 0.65, { tam: 26, peso: 900, mono: true, cor: BR });
      add('rect', 0, { x: 100, y: 470, width: 800, height: 240, rx: 22, fill: 'rgba(255,255,255,.04)', stroke: DIM, 'stroke-width': 3 }, 1.0, 'pop');
      Tx('confira a velocidade negociada', 500, 550, 1.1, { tam: 30, peso: 900, cor: BR }); Tx('cabo ruim ou placa antiga', 500, 610, 1.3, { tam: 26, peso: 900, cor: DIM }); Tx('derrubam para 100', 500, 660, 1.4, { tam: 26, peso: 900, cor: DIM });
    } else if (tipo === 'vel_aparelho') {
      [['celular antigo', RUIM], ['placa fraca', '#ffb020'], ['muito programa aberto', '#ffb020']].forEach(([s, c], k) => { const y = 230 + k * 140, t = 0.3 + k * 0.35;
        add('rect', 0, { x: 120, y: y - 55, width: 760, height: 110, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 4 }, t, 'pop'); Tx(s, 500, y + 12, t + 0.05, { tam: 32, peso: 900, cor: c }); });
      Tx('não alcançam os 500', 500, 720, 1.5, { tam: 32, peso: 900, cor: BR });
    } else if (tipo === 'vel_servidor') {
      Rr(380, 380, 240, 110, BR, 0.2); Tx('cliente', 500, 445, 0.25, { tam: 28, peso: 900 });
      Rr(80, 180, 260, 110, OK, 0.5); Tx('perto', 210, 230, 0.55, { tam: 28, peso: 900, cor: OK }); Tx('dentro do provedor', 210, 270, 0.6, { tam: 20, peso: 900, cor: DIM }); Pth('M300 290 L420 380', OK, 6, 0.7); Luz([[300, 290], [420, 380]], 0.8, OK, 10);
      Rr(700, 140, 240, 110, RUIM, 0.9); Tx('longe ou lotado', 820, 205, 0.95, { tam: 24, peso: 900, cor: RUIM }); Pth('M760 250 C700 330 640 360 600 380', RUIM, 3, 1.0);
      Tx('servidor longe derruba o resultado', 500, 640, 1.4, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'vel_uso') {
      Rr(380, 160, 240, 100, BR, 0.2); Tx('500 Mbps', 500, 222, 0.25, { tam: 30, peso: 900, mono: true, cor: OK });
      [['TV streaming', 150, RUIM], ['download do jogo', 500, RUIM], ['backup do celular', 850, '#ffb020'], ['o teste', 500, ACCc]].forEach(([s, x, c], k) => { const y = k < 3 ? 440 : 640, t = 0.5 + k * 0.3;
        Pth(`M500 260 L${x} ${y - 50}`, c, 3, t); Rr(x - 140, y - 50, 280, 100, c, t + 0.05); Tx(s, x, y + 10, t + 0.1, { tam: 22, peso: 900, cor: c }); });
      Tx('tudo divide a banda', 500, 790, 1.8, { tam: 30, peso: 900, cor: BR });
    } else if (tipo === 'vel_cabecalho') {
      Tx('contratado', 300, 220, 0.2, { tam: 28, peso: 900, cor: DIM }); Tx('500', 300, 300, 0.3, { tam: 64, peso: 900, mono: true, cor: BR });
      Tx('medido', 700, 220, 0.5, { tam: 28, peso: 900, cor: DIM }); Tx('~470', 700, 300, 0.6, { tam: 64, peso: 900, mono: true, cor: OK });
      add('rect', 0, { x: 100, y: 400, width: 800, height: 70, rx: 12, fill: 'rgba(25,195,255,.15)', stroke: 'none' }, 0.9, 'pop'); add('rect', 0, { x: 846, y: 400, width: 54, height: 70, rx: 12, fill: 'rgba(255,176,32,.6)', stroke: 'none' }, 1.1, 'pop');
      Tx('dados', 470, 445, 1.0, { tam: 26, peso: 900, cor: ACCc }); Tx('cabeçalhos', 820, 520, 1.2, { tam: 24, peso: 900, cor: '#ffb020' });
      add('rect', 0, { x: 200, y: 600, width: 600, height: 130, rx: 22, fill: 'rgba(61,255,154,.08)', stroke: OK, 'stroke-width': 5 }, 1.5, 'pop'); Tx('isso é normal', 500, 678, 1.6, { tam: 34, peso: 900, cor: OK });
    } else if (tipo === 'vel_cabo_wifi') {
      // #29 (o teste prometido)
      add('rect', 0, { x: 60, y: 180, width: 420, height: 400, rx: 24, fill: 'rgba(61,255,154,.06)', stroke: OK, 'stroke-width': 5 }, 0.3, 'pop');
      Tx('cabo', 270, 260, 0.35, { tam: 36, peso: 900, cor: OK }); Tx('470', 270, 420, 0.5, { tam: 96, peso: 900, mono: true, cor: OK }); Tx('Mbps', 270, 500, 0.55, { tam: 26, peso: 900, cor: DIM });
      add('rect', 0, { x: 520, y: 180, width: 420, height: 400, rx: 24, fill: 'rgba(255,176,32,.06)', stroke: '#ffb020', 'stroke-width': 5 }, 0.8, 'pop');
      Tx('Wi-Fi', 730, 260, 0.85, { tam: 36, peso: 900, cor: '#ffb020' }); Tx('180', 730, 420, 1.0, { tam: 96, peso: 900, mono: true, cor: '#ffb020' }); Tx('Mbps', 730, 500, 1.05, { tam: 26, peso: 900, cor: DIM });
      Tx('a internet chega:', 500, 680, 1.5, { tam: 30, peso: 900, cor: BR }); Tx('o gargalo está dentro de casa', 500, 740, 1.7, { tam: 30, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'vel_latencia') {
      Rr(80, 200, 380, 200, OK, 0.3); Tx('rede parada', 270, 270, 0.35, { tam: 26, peso: 900, cor: DIM }); Tx('12 ms', 270, 350, 0.45, { tam: 54, peso: 900, mono: true, cor: OK });
      Rr(540, 200, 380, 200, RUIM, 0.7); Tx('rede carregada', 730, 270, 0.75, { tam: 26, peso: 900, cor: DIM }); Tx('85 ms', 730, 350, 0.85, { tam: 54, peso: 900, mono: true, cor: RUIM });
      Tx('jogo e chamada sentem a latência', 500, 560, 1.3, { tam: 30, peso: 900, cor: BR }); Tx('mais que os 500', 500, 620, 1.45, { tam: 30, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'vel_resumo') {
      const linhas = [['no cabo', 'direto no roteador', ACCc], ['porta', 'de gigabit', OK], ['servidor', 'perto, no provedor', OK], ['rede', 'sem ninguém usando', '#ffb020'], ['repetir', 'mais de uma vez', '#e8ecf2'], ['mostrar', 'cabo e Wi-Fi lado a lado', '#ffb020']];
      linhas.forEach(([a, b, cor], k) => { const y = 150 + k * 140, t = 0.4 + k * 0.35;
        add('rect', 0, { x: 40, y: y - 56, width: 920, height: 112, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        add('rect', 0, { x: 40, y: y - 56, width: 12, height: 112, rx: 6, fill: cor, stroke: 'none' }, t, 'pop');
        Tx(a, 80, y + 14, t, { tam: 30, peso: 900, al: 'start', cor }); Tx(b, 360, y + 14, t + 0.1, { tam: 28, al: 'start', cor: '#e8ecf2' }); });
    } else if (tipo === 'dns_mais_perto') {
      // #16 (10/12): sem DNS fixado, vale o que o roteador entrega (o do provedor, perto); o público responde pela cópia mais próxima
      Rr(60, 190, 220, 100, BR, 0.2); Tx('aparelho', 170, 250, 0.25, { tam: 28, peso: 900 });
      Pth('M280 240 L400 240', DIM, 4, 0.4); Rr(400, 190, 200, 100, BR, 0.45); Tx('roteador', 500, 250, 0.5, { tam: 26, peso: 900 });
      Tx('DNS pelo DHCP', 500, 330, 0.7, { tam: 22, peso: 900, cor: ACCc });
      Pth('M600 240 L720 240', OK, 6, 0.9); Luz([[600, 240], [720, 240]], 1.0, OK, 10);
      Rr(720, 180, 230, 120, OK, 1.0); Tx('provedor', 835, 235, 1.05, { tam: 26, peso: 900, cor: OK }); Tx('perto', 835, 275, 1.1, { tam: 22, peso: 900, cor: BR });
      add('rect', 0, { x: 60, y: 420, width: 880, height: 300, rx: 22, fill: 'rgba(25,195,255,.05)', stroke: ACCc, 'stroke-width': 3 }, 1.5, 'pop');
      Tx('DNS público: o mesmo endereço em vários lugares', 500, 475, 1.6, { tam: 24, peso: 900, cor: ACCc });
      [[200, 600, OK, 'cópia perto', '5 ms'], [500, 600, DIM, 'cópia', '60 ms'], [800, 600, '#ffb020', 'cópia longe', '180 ms']].forEach(([x, y, c, n, ms], k) => { const t = 1.9 + k * 0.25;
        add('rect', 0, { x: x - 120, y: y - 70, width: 240, height: 140, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': k === 0 ? 5 : 3 }, t, 'pop');
        Tx(n, x, y - 15, t + 0.05, { tam: 24, peso: 900, cor: c }); Tx(ms, x, y + 35, t + 0.1, { tam: 30, peso: 900, mono: true, cor: BR }); });
      Tx('a rede leva você à mais próxima', 500, 790, 2.7, { tam: 28, peso: 900, cor: OK });
    } else if (tipo === 'check_potencia') {
      // #30 (1. potência): CTO e ONU medidas em 1490 nm; faixa ideal de −15 a −24 dBm
      Rr(60, 190, 230, 110, BR, 0.2); Tx('CTO', 175, 245, 0.25, { tam: 32, peso: 900 }); Tx('−17 dBm', 175, 340, 0.5, { tam: 30, peso: 900, mono: true, cor: OK });
      Pth('M290 245 Q500 300 710 245', ACCc, 6, 0.6); Tx('drop', 500, 250, 0.7, { tam: 22, peso: 900, cor: DIM });
      Rr(710, 190, 230, 110, BR, 0.8); Tx('ONU', 825, 245, 0.85, { tam: 32, peso: 900 }); Tx('−19 dBm', 825, 340, 1.0, { tam: 30, peso: 900, mono: true, cor: OK });
      Tx('em 1490 nm', 500, 430, 1.2, { tam: 28, peso: 900, cor: ACCc });
      [[90, 330, RUIM, 'forte demais'], [330, 670, OK, 'ideal'], [670, 910, RUIM, 'fraco']].forEach(([a, b, c, n], k) => { add('rect', 0, { x: a, y: 520, width: b - a, height: 60, rx: 10, fill: c, 'fill-opacity': 0.25, stroke: c, 'stroke-width': 3 }, 1.4 + k * 0.15, 'pop'); Tx(n, (a + b) / 2, 620, 1.5 + k * 0.15, { tam: 22, peso: 900, cor: c }); });
      Tx('−15', 330, 500, 1.9, { tam: 24, peso: 900, mono: true, cor: BR }); Tx('−24', 670, 500, 1.95, { tam: 24, peso: 900, mono: true, cor: BR });
      [[431, '#3dff9a'], [500, '#3dff9a']].forEach(([x, c], k) => add('rect', 0, { x: x - 5, y: 505, width: 10, height: 90, rx: 4, fill: c, stroke: 'none' }, 2.1 + k * 0.15, 'pop'));
      Tx('meça nas duas pontas', 500, 720, 2.4, { tam: 30, peso: 900, cor: OK });
    } else if (tipo === 'check_conectores') {
      // #30 (2. conectores): limpar antes; verde (APC) só com verde; nada de APC com UPC
      Rr(60, 180, 880, 110, ACCc, 0.2); Tx('limpe antes de encaixar', 500, 245, 0.3, { tam: 32, peso: 900, cor: ACCc });
      const con = (x, y, c, n, t) => { add('rect', 0, { x: x - 60, y: y - 40, width: 120, height: 80, rx: 12, fill: c, stroke: 'none' }, t, 'pop'); Tx(n, x, y + 10, t + 0.05, { tam: 24, peso: 900, cor: '#0b0f16' }); };
      con(200, 420, '#2fd36b', 'APC', 0.6); Pth('M260 420 L340 420', BR, 6, 0.7); con(400, 420, '#2fd36b', 'APC', 0.8); Tx('✓', 520, 435, 1.0, { tam: 64, peso: 900, cor: OK });
      con(200, 600, '#2fd36b', 'APC', 1.2); Pth('M260 600 L340 600', BR, 6, 1.3); con(400, 600, '#2f7ae0', 'UPC', 1.4); Tx('✕', 520, 615, 1.6, { tam: 64, peso: 900, cor: RUIM });
      Tx('verde com verde', 760, 430, 1.1, { tam: 30, peso: 900, cor: OK }); Tx('nunca misturar', 760, 610, 1.7, { tam: 30, peso: 900, cor: RUIM });
      Tx('conector sujo derruba a potência', 500, 750, 2.1, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'check_drop') {
      // #30 (3. drop): bem preso, curva aberta, sem dobra na entrada da casa
      Rr(60, 180, 420, 400, OK, 0.2); Tx('curva aberta', 270, 240, 0.3, { tam: 30, peso: 900, cor: OK });
      Pth('M120 520 Q120 330 300 330 L420 330', OK, 8, 0.5); Tx('✓', 270, 470, 0.9, { tam: 64, peso: 900, cor: OK });
      Rr(520, 180, 420, 400, RUIM, 1.0); Tx('curva fechada', 730, 240, 1.1, { tam: 30, peso: 900, cor: RUIM });
      Pth('M580 520 L640 340 L880 330', RUIM, 8, 1.3); Tx('✕', 730, 470, 1.7, { tam: 64, peso: 900, cor: RUIM });
      Tx('bem preso, sem dobra na entrada', 500, 660, 2.0, { tam: 30, peso: 900, cor: BR }); Tx('curva mal feita hoje = chamado amanhã', 500, 730, 2.2, { tam: 28, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'check_onu') {
      // #30 (4. ONU): PON aceso fixo, LOS apagado
      const led = (x, y, n, c, aceso, t) => { add('circle', 0, { cx: x, cy: y, r: 26, fill: aceso ? c : 'rgba(255,255,255,.06)', stroke: c, 'stroke-width': 4 }, t, 'pop'); Tx(n, x, y + 70, t + 0.05, { tam: 24, peso: 900, cor: BR }); };
      Rr(80, 180, 840, 230, OK, 0.2); Tx('certo', 160, 230, 0.25, { tam: 24, peso: 900, cor: OK, al: 'start' });
      led(260, 300, 'PWR', OK, true, 0.4); led(420, 300, 'PON', OK, true, 0.5); led(580, 300, 'LOS', RUIM, false, 0.6); led(740, 300, 'LAN', OK, true, 0.7);
      Tx('fixo', 420, 260, 0.8, { tam: 20, peso: 900, cor: OK }); Tx('apagado', 580, 260, 0.85, { tam: 20, peso: 900, cor: DIM });
      Rr(80, 460, 840, 230, RUIM, 1.2); Tx('errado', 160, 510, 1.25, { tam: 24, peso: 900, cor: RUIM, al: 'start' });
      led(260, 580, 'PWR', OK, true, 1.4); led(420, 580, 'PON', '#ffb020', true, 1.5); led(580, 580, 'LOS', RUIM, true, 1.6); led(740, 580, 'LAN', OK, true, 1.7);
      Tx('piscando', 420, 540, 1.8, { tam: 20, peso: 900, cor: '#ffb020' }); Tx('aceso', 580, 540, 1.85, { tam: 20, peso: 900, cor: RUIM });
      Tx('diferente disso: não feche a visita', 500, 770, 2.2, { tam: 30, peso: 900, cor: '#ffb020' });
    } else if (tipo === 'check_roteador') {
      // #30 (5. roteador): PPPoE, VLAN, IP na WAN e IPv6 se o provedor entrega
      [['PPPoE', 'conectado', OK], ['VLAN', 'a certa do provedor', OK], ['WAN', 'com IP', OK], ['IPv6', 'se o provedor entrega', ACCc]].forEach(([a, b, c], k) => { const y = 230 + k * 130, t = 0.3 + k * 0.4;
        add('rect', 0, { x: 80, y: y - 50, width: 840, height: 100, rx: 16, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 3 }, t, 'pop');
        Tx('✓', 130, y + 16, t + 0.1, { tam: 44, peso: 900, cor: c }); Tx(a, 190, y + 14, t + 0.1, { tam: 34, peso: 900, al: 'start', cor: c }); Tx(b, 430, y + 12, t + 0.15, { tam: 28, al: 'start', cor: BR }); });
      Tx('confira na tela de status', 500, 770, 2.0, { tam: 28, peso: 900, cor: DIM });
    } else if (tipo === 'check_wifi') {
      // #30 (6. Wi-Fi): canal livre, duas faixas, sinal medido nos cômodos que o cliente usa
      Rr(80, 180, 400, 150, OK, 0.2); Tx('2,4 GHz', 280, 240, 0.25, { tam: 32, peso: 900, cor: OK }); Tx('ligada', 280, 295, 0.3, { tam: 24, peso: 900, cor: BR });
      Rr(520, 180, 400, 150, OK, 0.5); Tx('5 GHz', 720, 240, 0.55, { tam: 32, peso: 900, cor: OK }); Tx('ligada', 720, 295, 0.6, { tam: 24, peso: 900, cor: BR });
      Tx('canal livre', 500, 400, 0.9, { tam: 30, peso: 900, cor: ACCc });
      [['sala', '−45 dBm', OK], ['quarto', '−62 dBm', '#ffb020'], ['escritório', '−55 dBm', OK]].forEach(([n, v, c], k) => { const x = 200 + k * 300, t = 1.2 + k * 0.3;
        add('rect', 0, { x: x - 130, y: 470, width: 260, height: 170, rx: 18, fill: 'rgba(255,255,255,.04)', stroke: c, 'stroke-width': 3 }, t, 'pop'); Tx(n, x, 530, t + 0.05, { tam: 28, peso: 900, cor: c }); Tx(v, x, 600, t + 0.1, { tam: 28, peso: 900, mono: true, cor: BR }); });
      Tx('meça onde o cliente mais usa', 500, 740, 2.2, { tam: 28, peso: 900, cor: OK });
    } else if (tipo === 'check_teste') {
      // #30 (7. teste): primeiro no cabo, depois no Wi-Fi, com o cliente olhando
      add('rect', 0, { x: 60, y: 180, width: 420, height: 360, rx: 24, fill: 'rgba(61,255,154,.06)', stroke: OK, 'stroke-width': 5 }, 0.3, 'pop');
      Tx('1º no cabo', 270, 250, 0.35, { tam: 32, peso: 900, cor: OK }); Tx('470', 270, 400, 0.5, { tam: 90, peso: 900, mono: true, cor: OK }); Tx('Mbps', 270, 470, 0.55, { tam: 24, peso: 900, cor: DIM });
      add('rect', 0, { x: 520, y: 180, width: 420, height: 360, rx: 24, fill: 'rgba(255,176,32,.06)', stroke: '#ffb020', 'stroke-width': 5 }, 0.9, 'pop');
      Tx('2º no Wi-Fi', 730, 250, 0.95, { tam: 32, peso: 900, cor: '#ffb020' }); Tx('180', 730, 400, 1.1, { tam: 90, peso: 900, mono: true, cor: '#ffb020' }); Tx('Mbps', 730, 470, 1.15, { tam: 24, peso: 900, cor: DIM });
      Tx('com o cliente olhando', 500, 640, 1.6, { tam: 32, peso: 900, cor: BR }); Tx('ele vê os dois números e entende', 500, 710, 1.8, { tam: 28, peso: 900, cor: OK });
    } else if (tipo === 'check_registro') {
      // #30 (8. registro): fotos da potência, dos LEDs e do teste, no sistema
      [['potência', '−19 dBm', OK], ['LEDs', 'PON fixo', OK], ['teste', '470 / 180', ACCc]].forEach(([n, v, c], k) => { const x = 200 + k * 300, t = 0.3 + k * 0.35;
        add('rect', 0, { x: x - 125, y: 190, width: 250, height: 250, rx: 18, fill: 'rgba(255,255,255,.05)', stroke: c, 'stroke-width': 4 }, t, 'pop');
        Tx('foto', x, 260, t + 0.05, { tam: 22, peso: 900, cor: DIM }); Tx(n, x, 330, t + 0.1, { tam: 30, peso: 900, cor: c }); Tx(v, x, 390, t + 0.15, { tam: 24, peso: 900, mono: true, cor: BR }); });
      Pth('M500 470 L500 540', DIM, 4, 1.5); Rr(260, 540, 480, 110, OK, 1.6); Tx('no sistema', 500, 610, 1.7, { tam: 34, peso: 900, cor: OK });
      Tx('o colega sabe como você deixou', 500, 740, 2.0, { tam: 28, peso: 900, cor: BR });
    } else if (tipo === 'check_resumo') {
      const linhas = [['1', 'potência', '−15 a −24 dBm', OK], ['2', 'conectores', 'limpos, APC com APC', OK], ['3', 'drop', 'sem curva fechada', OK], ['4', 'ONU', 'PON fixo, LOS apagado', OK], ['5', 'roteador', 'PPPoE, VLAN, WAN', ACCc], ['6', 'Wi-Fi', 'duas faixas, cômodos', ACCc], ['7', 'teste', 'cabo e Wi-Fi', '#ffb020'], ['8', 'registro', 'fotos no sistema', '#ffb020']];
      linhas.forEach(([n, a, b, cor], k) => { const y = 140 + k * 84, t = 0.3 + k * 0.22;
        add('rect', 0, { x: 40, y: y - 36, width: 920, height: 72, rx: 14, fill: 'rgba(255,255,255,.04)', stroke: 'none' }, t, 'pop');
        Tx('✓', 80, y + 12, t + 0.05, { tam: 34, peso: 900, cor }); Tx(n + '. ' + a, 120, y + 11, t + 0.05, { tam: 28, peso: 900, al: 'start', cor }); Tx(b, 470, y + 10, t + 0.1, { tam: 24, al: 'start', cor: '#e8ecf2' }); });
    }
    // abertura do painel e desenho das linhas
    c.tl.fromTo(painel, { scaleY: 0.02, autoAlpha: 0 }, { scaleY: 1, autoAlpha: 1, duration: 0.5, ease: 'power3.out' }, 0);
    if (ttl) riseIn(c.tl, ttl, 0.25);
    const vel = Math.min(1, Math.max(0.55, (c.d - 1.2) / 4));  // cenas curtas desenham mais rápido
    itens.forEach(([e, t0, k]) => {
      const at = 0.35 + t0 * vel;
      if (k === 'draw' && e.getTotalLength) { const Lg = e.getTotalLength() + 2; e.style.strokeDasharray = Lg + ' ' + Lg; c.tl.fromTo(e, { strokeDashoffset: Lg }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' }, at); }
      else if (k === 'pop') c.tl.fromTo(e, { opacity: 0, scale: 0.6, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, at);
      else c.tl.fromTo(e, { opacity: 0 }, { opacity: 1, duration: 0.35 }, at);
    });
    pulsos.forEach(o => {
      const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', o.r); dot.setAttribute('fill', o.cor); dot.style.filter = 'drop-shadow(0 0 10px ' + o.cor + ')'; svg.appendChild(dot);
      const t0 = 0.35 + o.t0 * vel + o.atraso, seg = 0.45, volta = (o.pts.length - 1) * seg + 0.3;
      c.tl.set(dot, { attr: { cx: o.pts[0][0], cy: o.pts[0][1] }, opacity: 0 }, 0);
      for (let v = 0; t0 + v * volta < c.d - 0.3; v++) {
        const b = t0 + v * volta; c.tl.set(dot, { attr: { cx: o.pts[0][0], cy: o.pts[0][1] }, opacity: 1 }, b);
        o.pts.slice(1).forEach((q, j) => c.tl.to(dot, { attr: { cx: q[0], cy: q[1] }, duration: seg, ease: 'none' }, b + j * seg));
        c.tl.to(dot, { opacity: 0, duration: 0.2 }, b + (o.pts.length - 1) * seg);
      }
    });
  };

  /* Ilustração contínua (planta.js): a cena em si é desenhada no fundo; aqui só o título curto no alto
     (e as 2 opções, no CTA). A ilustração muda conforme params.passo. */
  T.planta = function (c, p) {
    const top = el('div', 'abs', c.root);
    const W = ST.w - (c.port ? 100 : 260);
    css(top, { left: '50%', top: c.port ? '238px' : '70px', width: W + 'px', marginLeft: -W / 2 + 'px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '22px' });
    const h = el('div', 'h1 chk', top); css(h, { width: W + 'px', textShadow: '0 4px 24px rgba(0,0,0,.8)' });
    const spans = wordSpans(h, p.titulo || p.text || '', p.highlight);
    fit(h, c.port ? 78 : 70, 36, W, c.port ? 170 : 150);
    wordsIn(c.tl, spans, 0.05, 0.05);
    hlColor(c.tl, spans, 0.05);
    const opts = (p.options || []).slice(0, 2);
    if (opts.length) {
      const row = el('div', '', top); css(row, { display: 'flex', gap: '30px' });
      opts.forEach((o, i) => { const b = el('div', 'pill chk', row); b.textContent = o; css(b, { fontSize: c.port ? '46px' : '42px', background: i ? 'var(--acc2)' : 'var(--acc)', color: 'var(--ink-950)' }); popIn(c.tl, b, 0.5 + i * 0.2); });
    }
  };

  T.cta = function (c, p) {
    const col = el('div', '', c.box); css(col, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '46px' });
    const h = el('div', 'h1 chk', col); css(h, { width: c.cw + 'px' });
    const spans = wordSpans(h, p.text || 'Comenta aí!', p.highlight);
    let sub = null; if (p.sub) { sub = el('div', 'sub chk', col); sub.textContent = p.sub; css(sub, { width: c.cw + 'px' }); fit(sub, 42, 26, c.cw, 120); }
    const kind = p.kind || 'comment';
    const opts = (p.options || []).slice(0, 2);
    const row = el('div', '', col); css(row, { display: 'flex', gap: '36px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' });
    let btns = [];
    if (opts.length) {
      btns = opts.map((o, i) => { const b = el('div', 'pill chk', row); b.textContent = o; css(b, { fontSize: '50px', background: i ? 'var(--acc2)' : 'var(--acc)', color: 'var(--ink-950)' }); return b; });
    } else {
      const label = p.button || (kind === 'subscribe' ? 'INSCREVA-SE' : kind === 'like' ? 'CURTIR' : 'COMENTAR');
      const b = el('div', 'pill chk', row, '<span style="width:58px;height:58px;display:inline-block;margin-right:18px">' + window.iconSVG(kind === 'subscribe' ? 'play' : kind === 'like' ? 'heart' : 'chat', 3.4) + '</span>' + esc(label));
      css(b, { fontSize: '50px', background: 'var(--acc)', color: 'var(--ink-950)', boxShadow: '0 0 60px rgba(var(--acc-rgb),.45)' });
      btns = [b];
    }
    fit(h, c.port ? 112 : 120, 50, c.cw, c.ch - 260 - (sub ? 120 : 0));
    wordsIn(c.tl, spans, 0.05);
    hlColor(c.tl, spans, 0.05);
    if (sub) riseIn(c.tl, sub, 0.5);
    btns.forEach((b, i) => popIn(c.tl, b, 0.55 + i * 0.2));
    // cursor que toca o botão
    const tgt = btns[0];
    const br = tgt.getBoundingClientRect(), cr = c.cam.getBoundingClientRect();
    const tx = br.left - cr.left + br.width * 0.92, ty = br.top - cr.top + br.height * 0.95;
    const curw = el('div', 'abs', c.cam); css(curw, { left: '0', top: '0' });
    const cur = el('div', 'abs', curw); css(cur, { left: '0', top: '0', width: '86px', height: '86px', marginLeft: '-43px', marginTop: '-43px', borderRadius: '50%', background: 'rgba(255,255,255,.55)', boxShadow: '0 0 0 5px rgba(255,255,255,.95), 0 12px 30px rgba(0,0,0,.45)' });
    const rip = el('div', 'ring', c.cam); css(rip, { left: tx - 60 + 'px', top: ty - 60 + 'px', width: '120px', height: '120px', borderColor: '#fff' });
    const t0 = Math.min(1.3, c.d * 0.35);
    c.tl.fromTo(cur, { x: STAGE.clientWidth + 100, y: STAGE.clientHeight + 100, autoAlpha: 1 }, { x: tx, y: ty, duration: 0.7, ease: 'power3.out' }, t0);
    c.tl.fromTo(cur, { scale: 1 }, { scale: 0.8, duration: 0.12, yoyo: true, repeat: 1 }, t0 + 0.75);
    c.tl.fromTo(curw, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3, immediateRender: false }, t0 + 1.25);
    c.tl.fromTo(rip, { scale: 0.3, autoAlpha: 1 }, { scale: 2.2, autoAlpha: 0, duration: 0.6, ease: 'power2.out' }, t0 + 0.8);
    c.tl.fromTo(row, { scale: 1 }, { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1 }, t0 + 0.75);
  };

  T.__chapter = function (c, p) {
    const wipe = el('div', 'wipe', c.root); const wipe2 = el('div', 'wipe', c.root); css(wipe2, { background: 'var(--acc2)', width: '30%' });
    c.tl.fromTo(wipe, { xPercent: -170 }, { xPercent: 260, duration: 0.6, ease: 'power3.inOut' }, 0);
    c.tl.fromTo(wipe2, { xPercent: -400 }, { xPercent: 700, duration: 0.6, ease: 'power3.inOut' }, 0.05);
    const row = el('div', '', c.box); css(row, { display: 'flex', flexDirection: c.port ? 'column' : 'row', alignItems: 'center', gap: c.port ? '30px' : '80px',
      width: c.cw + 'px', justifyContent: c.port ? 'center' : 'flex-start' });
    const num = el('div', 'chapnum chk', row); num.textContent = String(p.num || 1).padStart(2, '0'); css(num, { fontSize: c.port ? '380px' : '420px' });
    const col = el('div', '', row); css(col, { display: 'flex', flexDirection: 'column', gap: '30px', alignItems: c.port ? 'center' : 'flex-start',
      flex: c.port ? '0 0 auto' : '1 1 0', minWidth: '0' });
    const eb = el('div', 'eyebrow chk', col, '<span class="dot"></span>Capítulo ' + (p.num || 1) + (p.total ? ' de ' + p.total : ''));
    const tw = c.port ? c.cw : Math.max(420, Math.round(col.getBoundingClientRect().width) || c.cw - 560);
    const h = el('div', 'h1 chk', col); css(h, { width: tw + 'px', maxWidth: '100%', textAlign: c.port ? 'center' : 'left' });
    const spans = wordSpans(h, p.title || '', p.highlight);
    fit(h, c.port ? 110 : 116, 48, tw, c.port ? 420 : 520);
    const ln = el('div', '', col); css(ln, { width: '220px', height: '10px', borderRadius: '10px', background: 'var(--acc)', transformOrigin: c.port ? '50% 50%' : '0 50%' });
    c.tl.fromTo(num, { autoAlpha: 0, x: c.port ? 0 : -90, y: c.port ? -60 : 0 }, { autoAlpha: 1, x: 0, y: 0, duration: 0.6, ease: 'power3.out' }, 0.25);
    popIn(c.tl, eb, 0.35);
    wordsIn(c.tl, spans, 0.45, 0.05);
    c.tl.fromTo(ln, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.inOut' }, 0.7);
  };

  // Cena final de todo vídeo: seguir/se inscrever (YouTube, Instagram, TikTok). O dedo toca cada botão nos tempos p.taps
  // (o mixer põe um clique nos mesmos tempos) e o botão vira "INSCRITO ✓" / "SEGUINDO ✓".
  T.__seguir = function (c, p) {
    const W = ST.w, H = ST.h, port = c.port;
    const fim = el('div', 'fim', c.root);
    const topo = el('div', 'fim-topo', fim);
    let lg = null;
    if (p.logo) { lg = el('img', 'fim-logo', topo); lg.src = p.logo; lg.alt = ''; }
    const tit = el('div', 'fim-titulo', topo); const spans = wordSpans(tit, p.titulo || 'Gostou? Então siga!', '');
    const sub = p.sub ? el('div', 'fim-sub', topo) : null; if (sub) sub.textContent = p.sub;
    const lista = el('div', 'fim-lista', fim);
    const cards = (p.redes || []).map((r) => {
      const k = el('div', 'fim-card fim-' + r.rede, lista);
      const ic = el('div', 'fim-icone', k);
      css(ic, { background: r.rede === 'instagram' ? 'radial-gradient(circle at 30% 107%, #fdf497 0%, #fd5949 45%, #d6249f 60%, #285AEB 90%)' : r.cor });
      const im = el('img', '', ic); im.src = r.svg; im.alt = '';
      const tx = el('div', 'fim-texto', k);
      el('div', 'fim-rede', tx, esc(r.nome));
      if (r.perfil) el('div', 'fim-perfil', tx, esc(r.perfil));
      const bt = el('div', 'fim-botao', k);
      const a = el('span', 'fim-acao', bt, esc(r.acao));
      const f = el('span', 'fim-feito', bt, esc(r.feito) + ' \u2713');
      css(bt, { background: r.rede === 'tiktok' ? '#FE2C55' : r.rede === 'instagram' ? '#0095F6' : '#FF0000' });
      return { k, bt, a, f, r };
    });
    // entrada
    c.tl.fromTo(fim, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power1.out' }, 0);
    if (lg) popIn(c.tl, lg, 0.1);
    wordsIn(c.tl, spans, 0.2, 0.06);
    if (sub) riseIn(c.tl, sub, 0.45, 20);
    cards.forEach((o, i) => c.tl.fromTo(o.k, { autoAlpha: 0, x: port ? (i % 2 ? 160 : -160) : 0, y: port ? 0 : 120, scale: 0.9 },
      { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: 0.5, ease: 'back.out(1.6)' }, 0.45 + i * 0.13));
    // dedo que toca cada botão
    const cur = el('div', 'fim-dedo', fim);
    const taps = p.taps || cards.map((_, i) => 1.25 + i * 0.55);
    const fr = fim.getBoundingClientRect();
    c.tl.set(cur, { autoAlpha: 0 }, 0);
    cards.forEach((o, i) => {
      const t = taps[i], b = o.bt.getBoundingClientRect();
      const x = b.left - fr.left + b.width * 0.7, y = b.top - fr.top + b.height * 0.62;
      if (i === 0) c.tl.fromTo(cur, { autoAlpha: 0, x: W * 0.9, y: H * 0.95 }, { autoAlpha: 1, x, y, duration: 0.42, ease: 'power3.out', immediateRender: false }, t - 0.45);
      else c.tl.to(cur, { x, y, duration: 0.36, ease: 'power2.inOut' }, t - 0.4);
      c.tl.to(cur, { scale: 0.78, duration: 0.08, yoyo: true, repeat: 1, ease: 'power1.inOut' }, t);
      c.tl.to(o.bt, { scale: 0.9, duration: 0.08, yoyo: true, repeat: 1 }, t);
      c.tl.to(o.bt, { backgroundColor: '#2b2f3a', duration: 0.15 }, t + 0.06);
      c.tl.fromTo(o.a, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.12, immediateRender: false }, t + 0.06);
      c.tl.fromTo(o.f, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.2 }, t + 0.1);
      const rip = el('div', 'fim-onda', o.bt);
      c.tl.fromTo(rip, { scale: 0.2, autoAlpha: 0.9 }, { scale: 2.4, autoAlpha: 0, duration: 0.55, ease: 'power2.out' }, t + 0.02);
      c.tl.fromTo(o.k, { boxShadow: '0 0 0 0px rgba(255,255,255,0), 0 20px 50px rgba(0,0,0,.5)' },
        { boxShadow: '0 0 0 4px ' + o.r.cor + ', 0 0 50px ' + o.r.cor, duration: 0.25, yoyo: true, repeat: 1 }, t + 0.05);
    });
    const ult = taps[cards.length - 1] || 1.5;
    c.tl.to(cur, { autoAlpha: 0, duration: 0.3 }, ult + 0.35);
    // pulso dos cartões até o fim
    c.tl.to(cards.map(o => o.k), { scale: 1.03, duration: 0.45, yoyo: true, repeat: 3, ease: 'sine.inOut', stagger: 0.1 }, ult + 0.4);
  };

  // ---------- construção ----------
  // ---------- fundo "terminal" (vibe code): sessão de terminal digitando, bem apagada, atrás de todas as cenas ----------
  // Tudo é função pura do tempo (o render quadro a quadro pode pular para qualquer t).
  function linhasTerminal(titulo) {
    const tt = String(titulo || 'pesquisa do dia').replace(/[<>&"]/g, '').slice(0, 60);
    const slug = tt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
    return [
      ['cmd', 'claude'], ['think', 'sessão iniciada · modo pesquisa'], ['cmd', 'explique: ' + tt],
      ['tool', 'WebSearch("' + tt + '")'], ['out', 'fontes encontradas e conferidas'],
      ['tool', 'Read(fontes/relatorio.md)'], ['out', 'fatos verificados, com data e fonte'],
      ['think', 'pensando…'], ['code', 'const roteiro = await escrever({ gancho, introducao, desenvolvimento, conclusao })'],
      ['tool', 'Write(roteiro/' + slug + '.md)'], ['out', 'gancho · introdução · desenvolvimento · conclusão'],
      ['tool', 'Bash(npm run render -- --cenas)'], ['out', 'renderizando cenas em código…'],
      ['code', 'for (const cena of roteiro.cenas) await animar(cena)'],
      ['git', 'git commit -m "roteiro: ' + slug + '"'], ['out', 'pronto para publicar'],
    ];
  }
  function buildTerminal(bg, port) {
    const T = el('div', '', bg); T.id = 'term';
    const bar = el('div', 'term-bar', T);
    bar.innerHTML = '<i></i><i></i><i></i><span>~/' + 'dossie — claude</span>';
    const body = el('div', 'term-body', T);
    const linhas = linhasTerminal(ST.theme.termTitle);
    // início de cada linha: comandos são digitados (≈34 caracteres/s); saídas aparecem de uma vez
    let t = 0.6; const ini = [];
    linhas.forEach(([k, s]) => { ini.push(t); t += (k === 'cmd' || k === 'git' || k === 'code' ? s.length / 34 : 0.35) + 0.9; });
    BG.term = { body, linhas, ini, ciclo: t + 2.5, rows: port ? 26 : 17, html: '' };
  }
  const GLIFO = { cmd: '❯ ', git: '$ ', tool: '⏺ ', out: '  ⎿ ', think: '✻ ', code: '  ' };
  function updateTerminal(t) {
    const T = BG.term; if (!T) return;
    const n = T.linhas.length, volta = Math.floor(t / T.ciclo), lt = t - volta * T.ciclo;
    const out = [];
    // as voltas anteriores continuam na tela, rolando para cima (como um terminal de verdade)
    for (let v = Math.max(0, volta - 2); v <= volta; v++) {
      T.linhas.forEach(([k, s], i) => {
        const t0 = T.ini[i]; if (v === volta && lt < t0) return;
        const dig = (k === 'cmd' || k === 'git' || k === 'code') && v === volta ? Math.min(s.length, Math.floor((lt - t0) * 34)) : s.length;
        out.push('<div class="tl t-' + k + '"><b>' + GLIFO[k] + '</b>' + esc(s.slice(0, dig)) + '</div>');
      });
    }
    const pisca = Math.floor(t * 1.6) % 2 === 0 ? '<span class="term-cur"></span>' : '';
    const vis = out.slice(-T.rows);
    if (vis.length) vis[vis.length - 1] = vis[vis.length - 1].replace(/<\/div>$/, pisca + '</div>');
    const html = vis.join('');
    if (html !== T.html) { T.body.innerHTML = html; T.html = html; }
  }
  function buildBg(stage, port, semTerminal) {
    const bg = el('div', '', stage); bg.id = 'bg';
    const W = ST.w, H = ST.h;
    const term = ST.theme.fundo === 'terminal';
    const mk = (color, a, size) => { const o = el('div', 'orb', bg); css(o, { width: size + 'px', height: size + 'px', background: 'radial-gradient(circle, ' + color + ' 0%, transparent 62%)', opacity: a }); return { o, size }; };
    BG.o1 = mk(ST.theme.accent, term ? 0.16 : 0.34, Math.max(W, H) * 0.75);
    BG.o2 = mk(ST.theme.accent2, term ? 0.05 : 0.10, Math.max(W, H) * 0.6);
    BG.o3 = mk(term ? ST.theme.accent : '#4dc3ff', term ? 0.06 : 0.10, Math.max(W, H) * 0.55);
    BG.term = null;
    if (term) { stage.classList.add('fundo-terminal'); if (!semTerminal) buildTerminal(bg, port); }
    BG.grid = el('div', '', bg); BG.grid.id = 'grid';
    BG.grain = el('div', '', bg); BG.grain.id = 'grain';
    css(BG.grain, { backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")" });
    BG.vig = el('div', '', bg); BG.vig.id = 'vig';
  }
  function updateBg(t) {
    const W = ST.w, H = ST.h;
    const P = (o, cx, cy, ax, ay, fx, fy, ph) => {
      const x = cx * W + Math.sin(t * fx + ph) * ax * W - o.size / 2;
      const y = cy * H + Math.cos(t * fy + ph) * ay * H - o.size / 2;
      o.o.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    };
    P(BG.o1, 0.2, 0.18, 0.1, 0.08, 0.13, 0.11, 0);
    P(BG.o2, 0.86, 0.78, 0.08, 0.1, 0.09, 0.12, 1.7);
    P(BG.o3, 0.75, 0.1, 0.1, 0.06, 0.07, 0.1, 3.1);
    BG.grid.style.transform = 'translate3d(' + (-(t * 9) % 46).toFixed(2) + 'px,' + (-(t * 5) % 46).toFixed(2) + 'px,0)';
    updateTerminal(t);
  }
  function buildHud(stage) {
    const hud = el('div', '', stage); hud.id = 'hud';
    HUD.chip = el('div', '', hud, '<span class="dot"></span><span class="t"></span>'); HUD.chip.id = 'chip';
    HUD.chipT = HUD.chip.querySelector('.t');
    HUD.credit = el('div', '', hud); HUD.credit.id = 'credit';
    HUD.brand = el('div', '', hud); HUD.brand.id = 'brand'; HUD.brand.textContent = ST.brand || '';
    if (ST.brandLogo) {  // marca d'água discreta (logo do canal)
      HUD.logo = el('img', '', hud); HUD.logo.id = 'brandlogo'; HUD.logo.src = ST.brandLogo; HUD.logo.alt = '';
      if (ST.brandLogoOpacity != null) HUD.logo.style.opacity = ST.brandLogoOpacity;
    }
    HUD.src = el('div', '', hud); HUD.src.id = 'src';
    HUD.cap = el('div', '', hud); HUD.cap.id = 'cap';
    HUD.capin = el('div', '', HUD.cap); HUD.capin.id = 'capin';
    HUD.prog = el('div', '', hud); HUD.prog.id = 'prog';
    HUD.fill = el('div', '', HUD.prog); HUD.fill.id = 'progfill';
    (ST.segments || []).forEach(s => { if (s.kind === 'chapter' && s.start > 0.5) { const k = el('div', 'tick', HUD.prog); k.style.left = (100 * s.start / ST.duration).toFixed(3) + '%'; } });
    HUD.lastCap = -2; HUD.lastWord = -2; HUD.lastChip = null; HUD.lastSrc = null;
  }
  let SEGS_N = 0;
  function quadro(v, k) { return v.dir + 'q' + String(k + 1).padStart(4, '0') + '.jpg'; }
  // vídeo de fundo: troca o quadro e espera decodificar (o render quadro a quadro aguarda a promessa)
  function quadroVideo(seg, lt) {
    const v = seg.vid, k = Math.max(0, Math.min(v.n - 1, Math.floor(lt * v.fps)));
    if (k === v.k) return null;
    v.k = k; v.img.src = quadro(v, k);
    return v.img.decode().catch(() => null);
  }
  function makeSeg(seg) {
    const root = el('div', 'seg', SCN);
    const P = seg.params || {};
    let photoImg = null, photo = null;
    if (P._photo || P._video) {  // foto ou vídeo de fundo da cena (licença livre; crédito em P._credit)
      photo = el('div', 'photo', root);
      photoImg = el('img', '', photo); photoImg.alt = '';
      if (P._video) { seg.vid = { img: photoImg, dir: P._video.dir, n: P._video.n, fps: P._video.fps || 30, k: -1 }; photoImg.src = quadro(seg.vid, 0); }
      else { photoImg.src = P._photo; if (P._focus) photoImg.style.objectPosition = P._focus; }
      el('div', 'tint', photo);
    }
    const qd = P._quadro && window.QUADRO ? window.QUADRO.montar(root, seg, ST) : null;  // quadro de dossiê (engine/quadro.js)
    const cam = el('div', 'cam', root);
    const box = el('div', 'box', cam);
    // cartão de capítulo usa a tela toda: no modo quadro/foto/3D a área de conteúdo encolhe para a esquerda e o título cortava
    if (seg.kind === 'chapter' && !ST.port) css(box, { left: '130px', right: '130px' });
    root.style.visibility = 'visible';
    const tl = gsap.timeline({ paused: true });
    const r = box.getBoundingClientRect();
    const c = { root, cam, box, tl, d: seg.dur, port: ST.port, cw: r.width, ch: r.height, counters: [], seg };
    const fn = seg.kind === 'chapter' ? T.__chapter : seg.kind === 'seguir' ? T.__seguir : (T[seg.template] || T.headline);
    try { fn(c, seg.kind === 'chapter' || seg.kind === 'seguir' ? seg : (seg.params || {})); }
    catch (err) { box.innerHTML = ''; c.counters = []; T.headline(c, { text: (seg.params && (seg.params.text || seg.params.title)) || seg.text || '' }); seg.error = String(err); }
    tl.fromTo(cam, { scale: 1 }, { scale: seg.kind === 'chapter' ? 1.06 : 1.04, duration: seg.dur, ease: 'none' }, 0);
    if (seg.params && seg.params.fotos) fotosFlash(c, seg.params.fotos);
    if (photoImg) {  // Ken Burns: zoom e deslize lentos (vídeo: mais sutil), direção alternada por cena
      const dir = (SEGS_N++ % 2) ? 1 : -1, v = P._video ? 0.4 : 1;
      tl.fromTo(photoImg, { scale: 1 + 0.06 * v, xPercent: -1.6 * dir * v }, { scale: 1 + 0.16 * v, xPercent: 1.6 * dir * v, duration: seg.dur, ease: 'none' }, 0);
      tl.fromTo(photo, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power1.out' }, 0);
    }
    if (qd) qd.animar(tl, seg.dur);
    if (seg.dur > 1.2) tl.fromTo(box, { autoAlpha: 1, y: 0, filter: 'blur(0px)' }, { autoAlpha: 0, y: -26, filter: 'blur(8px)', duration: 0.26, ease: 'power2.in', immediateRender: false }, seg.dur - 0.26);
    tl.seek(0, false);
    root.style.visibility = 'hidden';
    seg.el = root; seg.tl = tl; seg.counters = c.counters; seg.vis = false;
  }
  function updateCounters(seg, lt) {
    for (const k of seg.counters) {
      let pr = (lt - k.at) / k.dur;
      pr = pr < 0 ? 0 : pr > 1 ? 1 : pr;
      const e = 1 - Math.pow(1 - pr, 3);
      const v = k.from + (k.to - k.from) * e;
      k.el.textContent = fmt(pr >= 1 ? k.to : v, k.dec);
    }
  }
  function findIdx(arr, t) { // último índice com start <= t
    let lo = 0, hi = arr.length - 1, ans = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].start <= t) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans;
  }
  function updateHud(t, seg) {
    const D = ST.duration;
    HUD.fill.style.width = (100 * Math.min(1, t / D)).toFixed(3) + '%';
    const chip = seg ? (seg.kind === 'chapter' ? '' : (seg.chapterTitle || '')) : '';
    if (chip !== HUD.lastChip) { HUD.chipT.textContent = chip; HUD.chip.style.visibility = chip ? 'visible' : 'hidden'; HUD.lastChip = chip; }
    const src = seg && seg.source ? 'Fonte: ' + seg.source : '';
    if (src !== HUD.lastSrc) { HUD.src.textContent = src; HUD.lastSrc = src; }
    const c0 = seg && seg.params && seg.params._credit ? String(seg.params._credit) : '';
    const cr = !c0 || /^(Foto|Vídeo):/.test(c0) ? c0 : 'Foto: ' + c0;
    if (HUD.credit && cr !== HUD.lastCr) { HUD.credit.textContent = cr; HUD.lastCr = cr; }
    // legendas
    const caps = ST.captions || [];
    let gi = -1;
    if (ST.showCaptions !== false) {
      const k = findIdx(caps, t);
      if (k >= 0 && t < caps[k].end) gi = k;
    }
    let wi = -1;
    if (gi >= 0) { const ws = caps[gi].words; for (let i = 0; i < ws.length; i++) if (ws[i].s <= t) wi = i; }
    if (gi !== HUD.lastCap || wi !== HUD.lastWord) {
      if (gi < 0) { HUD.cap.style.visibility = 'hidden'; }
      else {
        HUD.cap.style.visibility = 'visible';
        HUD.capin.innerHTML = caps[gi].words.map((w, i) => '<span class="' + (i === wi ? 'on' : i > wi ? 'fut' : '') + '">' + esc(w.w) + '</span>').join('');
      }
      HUD.lastCap = gi; HUD.lastWord = wi;
    }
    if (gi >= 0) {
      const pr = Math.min(1, Math.max(0, (t - caps[gi].start) / 0.14));
      HUD.capin.style.transform = 'translateY(' + ((1 - pr) * 14).toFixed(1) + 'px) scale(' + (0.94 + 0.06 * pr).toFixed(3) + ')';
    }
  }

  window.renderAt = function (t) {
    updateBg(t);
    const segs = ST.segments;
    let active = null, espera = null;
    for (const s of segs) {
      const on = t >= s.start && (t < s.start + s.dur || (s === segs[segs.length - 1] && t <= s.start + s.dur + 1));
      if (on) { active = s; const lt = Math.min(t - s.start, s.dur); s.tl.seek(lt, false); updateCounters(s, lt); if (s.vid) espera = quadroVideo(s, lt); }
      if (on !== s.vis) { s.el.style.visibility = on ? 'visible' : 'hidden'; s.vis = on; }
    }
    updateHud(t, active);
    moveLogo(t);
    if (HUD.logo && active && active.kind === 'seguir') HUD.logo.style.opacity = '0';  // a cena final já mostra a logo grande
    const m3 = modulo3d();
    if (m3 && m3.on) {
      // foto/vídeo cobrem a tela: sem desenhar o 3D (é o que mais pesa no render em CPU)
      const coberto = !!(active && (active.kind === 'seguir' || (active.params && (active.params._photo || active.params._video || active.params._quadro))));
      const cv = document.getElementById('gl3d');
      if (cv && cv.style.visibility !== (coberto ? 'hidden' : 'visible')) cv.style.visibility = coberto ? 'hidden' : 'visible';
      if (!coberto) m3.render(t, active, active ? segs.indexOf(active) : 0);
    }
    return espera ? espera.then(() => true) : true;
  };

  /* Marca d'água que troca de canto ao longo do vídeo (com fade), longe da legenda e dos botões do app. */
  function moveLogo(t) {
    if (!HUD.logo) return;
    const P = ST.brandLogoPeriod || 9, F = 0.45;
    const spots = ST.port
      ? [{ right: 44, top: 54 }, { left: 44, top: 54 }, { left: 44, top: ST.scene3d === 'planta' ? 1560 : ST.scene3d ? 1170 : 1470 }]
      : [{ right: 56, top: 40 }, { left: 56, top: 110 }, { right: 56, top: 880 }];
    const k = Math.floor(t / P) % spots.length, lt = t - Math.floor(t / P) * P;
    if (HUD.logoK !== k) { const s = spots[k]; css(HUD.logo, { left: s.left != null ? s.left + 'px' : 'auto', right: s.right != null ? s.right + 'px' : 'auto', top: s.top + 'px' }); HUD.logoK = k; }
    const base = ST.brandLogoOpacity != null ? ST.brandLogoOpacity : 0.5;
    const f = t < F ? 1 : Math.min(1, lt / F, (P - lt) / F);
    HUD.logo.style.opacity = (base * Math.max(0, f)).toFixed(3);
  }

  window.boot = async function (data) {
    ST = data;
    ST.theme = Object.assign({ accent: '#ff4f12', accent2: '#d4ff3a' }, data.theme || {});
    ST.port = data.h > data.w;
    const root = document.documentElement;
    applyTheme(root);
    STAGE = document.getElementById('stage');
    css(STAGE, { width: data.w + 'px', height: data.h + 'px' });
    STAGE.className = (ST.port ? 'port' : 'land') + (ST.brandLogo ? ' has-logo' : '');
    await document.fonts.load('900 60px Figtree'); await document.fonts.load('700 60px Figtree'); await document.fonts.load('500 60px Figtree');
    await document.fonts.load('60px Anton'); await document.fonts.ready;
    buildBg(STAGE, ST.port);
    if (String(ST.scene3d || '').startsWith('video:') && !modulo3d()) {
      // a biblioteca compartilhada (céu, ruas, casas, prédios, postes, CTO, bairro) vem antes da cena do vídeo (10/12)
      const carrega = (nome) => new Promise(ok => { const s = document.createElement('script'); s.src = 'videos/' + nome + '.js'; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
      if (!window.MUNDO) await carrega('mundo');
      await carrega(ST.scene3d.slice(6));
    }
    if (ST.scene3d && modulo3d() && window.THREE) { STAGE.classList.add('mode3d'); await modulo3d().init(STAGE, ST); decalques(modulo3d()); }
    if ((ST.segments || []).some(s => s.params && s.params._quadro)) STAGE.classList.add('mode-quadro');
    const fotos = [...new Set((ST.segments || []).map(s => s.params && s.params._photo).filter(Boolean))];
    if (fotos.length) {
      STAGE.classList.add('mode-photo');
      await Promise.all(fotos.map(u => { const im = new Image(); im.src = u; return im.decode().catch(() => null); }));
    }
    SCN = el('div', '', STAGE); css(SCN, { position: 'absolute', inset: '0' });
    ST.segments.forEach(makeSeg);
    buildHud(STAGE);
    if (HUD.logo) { try { await HUD.logo.decode(); } catch (e) { HUD.logo.remove(); HUD.logo = null; } }
    window.renderAt(0);
    return { ok: true, n: ST.segments.length, errors: ST.segments.filter(s => s.error).map(s => [s.id, s.error]) };
  };

  /* CRIVO 5 automático: tudo dentro da área segura, nada vazando da caixa de conteúdo. */
  // CRIVO 3D (04/12): a câmera não pode entrar em objeto, ter objeto colado na lente cobrindo a tela
  // nem mostrar área estourada (luz colada numa superfície ou brilho gigante). Mede quadros amostrados.
  // Colisão: a cena declara m3.colisao = { solidos: [Object3D], moveis: [Object3D] } (userData.nome em cada um).
  // Um ponto (vértice amostrado) de um móvel visível dentro da caixa local de uma malha sólida visível = atravessando.
  // A caixa é a do próprio objeto (gira junto com ele) encolhida em `folga`, para encostar não contar como colisão.
  function colisoes(m3, folga) {
    const dec = m3 && m3.colisao, achou = [];
    if (!dec || !window.THREE) return achou;
    folga = folga == null ? 0.0004 : folga;
    const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const malhas = (raiz) => { const l = []; if (raiz) raiz.traverse(o => { if (o.isMesh && o.geometry && vis(o)) l.push(o); }); return l; };
    const nome = (o, raiz) => { for (let p = o; p; p = p.parent) { if (p.userData && p.userData.nome) return p.userData.nome; if (p === raiz) break; } return o.type; };
    const sol = []; (dec.solidos || []).forEach(r => malhas(r).forEach(o => {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone(); b.min.addScalar(folga); b.max.addScalar(-folga);
      if (b.isEmpty()) return;
      o.updateMatrixWorld(); sol.push({ o, b, inv: o.matrixWorld.clone().invert(), nome: nome(o, r) }); }));
    const p = new THREE.Vector3(), q = new THREE.Vector3(), vistos = new Set();
    (dec.moveis || []).forEach(r => malhas(r).forEach(o => {
      const pos = o.geometry.attributes.position; if (!pos) return;
      o.updateMatrixWorld();
      const passo = Math.max(1, Math.floor(pos.count / 120)), nm = nome(o, r);
      for (let i = 0; i < pos.count; i += passo) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        for (const s of sol) {
          if (s.o === o) continue;
          q.copy(p).applyMatrix4(s.inv);
          if (s.b.containsPoint(q)) { const k = nm + ' em ' + s.nome; if (!vistos.has(k)) { vistos.add(k); achou.push(k); } break; }
        }
      }
    }));
    return achou;
  }
  window.colisoes3d = function () { return colisoes(modulo3d()); };
  // varredura só de colisão (rápida, sem raios): [{seg, lt, problemas}] de cada instante com peça atravessando outra
  window.colisoesNoVideo = function (passo) {
    const out = [];
    ST.segments.forEach(s => {
      if (s.kind !== 'scene') return;
      for (let lt = 0.1; lt < s.dur; lt += (passo || 0.25)) {
        window.renderAt(s.start + lt);
        const c = colisoes(modulo3d());
        if (c.length) out.push({ seg: s.id, lt: +lt.toFixed(2), problemas: c });
      }
    });
    return out;
  };

  // 10/12: decalque (tela, placa, etiqueta, piso de cômodo) é um plano a milímetros de outra superfície; com polygonOffset
  // a placa de vídeo resolve a profundidade e ele não pisca. Vale para todo plano pequeno das cenas próprias.
  function decalques(m3) {
    const c = m3 && typeof m3.cena === 'function' ? m3.cena() : null;
    if (!c || !c.S || !window.THREE) return 0;
    let n = 0;
    c.S.traverse(o => {
      const gp = o.isMesh && o.geometry && o.geometry.parameters;
      if (!gp || !['PlaneGeometry', 'CircleGeometry'].includes(o.geometry.type)) return;
      if (Math.max(gp.width || 0, gp.height || 0, 2 * (gp.radius || 0)) > 4) return;   // chão e paredes grandes ficam como estão
      [].concat(o.material || []).forEach(mt => { if (mt && !mt.polygonOffset) { mt.polygonOffset = true; mt.polygonOffsetFactor = -1; mt.polygonOffsetUnits = -4; mt.needsUpdate = true; n++; } });
    });
    return n;
  }
  window.decalques3d = () => decalques(modulo3d());
  const comOffset = o => [].concat(o.material || []).some(mt => mt && mt.polygonOffset && (mt.polygonOffsetFactor < 0 || mt.polygonOffsetUnits < 0));

  window.crivo3d = function (passo, so) {
    const m3 = modulo3d(), out = [];
    if (!m3 || !m3.on || typeof m3.cena !== 'function' || !window.THREE) return out;
    const NX = 6, NY = 11, rc = new THREE.Raycaster(), v2 = new THREE.Vector2();
    rc.params.Points = { threshold: 0 }; rc.params.Line = { threshold: 0 };
    const cvs = document.createElement('canvas'); cvs.width = 36; cvs.height = 64; const g2 = cvs.getContext('2d', { willReadFrequently: true });
    const opaco = o => { const ms = [].concat(o.material || []); return ms.some(mt => mt && mt.visible !== false && !(mt.transparent && (mt.opacity == null ? 1 : mt.opacity) < 0.3)); };
    const visivel = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    decalques(m3);   // peças criadas depois do init também
    ST.segments.forEach(s => {
      if (s.kind !== 'scene' || (so && so.length && !so.includes(s.id))) return;
      for (let lt = 0.25; lt < s.dur - 0.1; lt += (passo || 0.5)) {
        const t = s.start + lt; window.renderAt(t);
        const cv = document.getElementById('gl3d');
        if (!cv || cv.style.visibility === 'hidden' || cv.style.opacity === '0') continue;
        const { S, C } = m3.cena(); if (!S || !C) continue;
        C.updateMatrixWorld(); rc.camera = C;
        const alvos = []; S.traverseVisible(o => { if ((o.isMesh || o.isSprite) && visivel(o) && opaco(o) && !(o.material && o.material.side === THREE.BackSide && o.geometry && o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 50)) alvos.push(o); });
        const dist = [], quem = []; let briga = 0, alem = 0;
        for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
          v2.set(-1 + (i + 0.5) * 2 / NX, -1 + (j + 0.5) * 2 / NY); rc.setFromCamera(v2, C);
          const hs = rc.intersectObjects(alvos, false), h = hs[0]; dist.push(h ? h.distance : Infinity); quem.push(h ? h.object : null);
          // duas superfícies no mesmo lugar (ex.: teto e laje em y=2,7) brigam na profundidade e piscam
          if (h && h.distance > C.far) alem++;
          // com polygonOffset numa das duas (decalque, asfalto, faixa) a profundidade é resolvida e não pisca
          if (h && hs[1] && hs[1].object !== h.object && hs[1].distance - h.distance < 4e-4 * h.distance && h.face && hs[1].face && !comOffset(h.object) && !comOffset(hs[1].object)) {
            // só conta se as duas faces estão viradas para o mesmo lado (coplanares); quina de peça encaixada não pisca
            const n0 = h.face.normal.clone().transformDirection(h.object.matrixWorld), n1 = hs[1].face.normal.clone().transformDirection(hs[1].object.matrixWorld);
            if (n0.dot(n1) > 0.98) briga++; } }
        const fin = dist.filter(isFinite).sort((a, b) => a - b), med = fin.length ? fin[Math.floor(fin.length / 2)] : Infinity;
        const n = dist.length, encostado = dist.filter(d => d < 0.02).length / n;
        // objeto colado: um mesmo objeto bem mais perto que o resto cobrindo boa parte da tela
        const cont = new Map(); dist.forEach((d, k) => { if (d < 0.3 * med && quem[k]) cont.set(quem[k], (cont.get(quem[k]) || 0) + 1); });
        const colado = cont.size ? Math.max(...cont.values()) / n : 0;
        g2.drawImage(cv, 0, 0, 36, 64); const px = g2.getImageData(0, 0, 36, 64).data; let br = 0, cor = 0;
        for (let k = 0; k < px.length; k += 4) { const r = px[k], g = px[k + 1], b = px[k + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (mn >= 250) br++; else if (mx >= 245 && mn < 110) cor++; }
        const branco = br / (px.length / 4), estouro = cor / (px.length / 4), sobreposto = briga / n, cortado = alem / n, problemas = [];
        if (cortado >= 0.03) problemas.push('fundo cortado pelo alcance da câmera (' + Math.round(cortado * 100) + '% da tela preta)');
        if (sobreposto >= 0.03) problemas.push('superfícies sobrepostas piscando (' + Math.round(sobreposto * 100) + '% da tela)');
        if (encostado >= 0.08) problemas.push('câmera dentro ou encostada num objeto');
        if (colado >= 0.3) problemas.push('objeto colado na câmera cobrindo ' + Math.round(colado * 100) + '% da tela');
        if (branco >= 0.1) problemas.push('área branca estourada (' + Math.round(branco * 100) + '%)');
        if (estouro >= 0.12) problemas.push('cor estourada por luz (' + Math.round(estouro * 100) + '%)');
        // 05/12: peça atravessando peça (fibra dentro da mesa, alicate dentro da máquina, lenço atravessando tudo)
        colisoes(m3).forEach(c => problemas.push('objeto atravessando outro (' + c + ')'));
        out.push({ seg: s.id, t: +t.toFixed(2), lt: +lt.toFixed(2), encostado: +encostado.toFixed(3), colado: +colado.toFixed(3), branco: +branco.toFixed(3), estouro: +estouro.toFixed(3), sobreposto: +sobreposto.toFixed(3), cortado: +cortado.toFixed(3), problemas });
      }
    });
    return out;
  };

  window.audit = function () {
    const issues = [];
    const W = ST.w, H = ST.h, m = 14;
    const capR = () => HUD.capin.getBoundingClientRect();
    ST.segments.forEach((s, i) => {
      const t = s.start + Math.max(0.05, Math.min(s.dur - 0.32, s.dur * 0.82));
      window.renderAt(t);
      const box = s.el.querySelector('.box').getBoundingClientRect();
      const tol = 40;
      s.el.querySelectorAll('.chk').forEach(e => {
        const r = e.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const txt = (e.textContent || '').trim().slice(0, 50);
        if (r.left < m || r.top < m || r.right > W - m || r.bottom > H - m) issues.push({ seg: s.id, tipo: 'fora_da_tela', txt });
        else if (r.left < box.left - tol || r.right > box.right + tol || r.top < box.top - tol || r.bottom > box.bottom + tol) issues.push({ seg: s.id, tipo: 'vaza_da_area', txt });
        if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === 'hidden') issues.push({ seg: s.id, tipo: 'texto_cortado', txt });
      });
      if (HUD.cap.style.visibility === 'visible') {
        const cr = capR();
        if (cr.bottom > (ST.port ? 1550 : H - 60)) issues.push({ seg: s.id, tipo: 'legenda_no_rodape', txt: HUD.capin.textContent.slice(0, 40) });
        s.el.querySelectorAll('.chk').forEach(e => {
          const r = e.getBoundingClientRect();
          const ov = Math.max(0, Math.min(r.right, cr.right) - Math.max(r.left, cr.left)) * Math.max(0, Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top));
          if (ov > 600 && getComputedStyle(e).visibility !== 'hidden' && parseFloat(getComputedStyle(e).opacity) > 0.2) issues.push({ seg: s.id, tipo: 'sobre_legenda', txt: (e.textContent || '').trim().slice(0, 40) });
        });
      }
    });
    return issues;
  };

  // ---------- thumbnail ----------
  window.bootThumb = async function (data) {
    ST = { w: data.w, h: data.h, theme: Object.assign({ accent: '#ff4f12', accent2: '#d4ff3a' }, data.theme || {}), segments: [], duration: 1 };
    const port = data.h > data.w;
    const root = document.documentElement;
    applyTheme(root);
    STAGE = document.getElementById('stage');
    css(STAGE, { width: data.w + 'px', height: data.h + 'px' });
    STAGE.className = port ? 'port' : 'land';
    await document.fonts.load('900 60px Figtree'); await document.fonts.load('60px Anton'); await document.fonts.ready;
    buildBg(STAGE, port, true); updateBg(4.2);
    const M = 40, W = data.w, H = data.h;
    const icS = port ? 560 : Math.round(H * 0.6);
    const icX = port ? (W - icS) / 2 : W - M - icS - 30, icY = port ? 210 : (H - icS) / 2;
    const rw = el('div', 'abs', STAGE); css(rw, { left: (icX + icS / 2 - 1300) + 'px', top: (icY + icS / 2 - 1300) + 'px', width: '2600px', height: '2600px' });
    const rays = el('div', 'rays', rw); css(rays, { left: '0', top: '0', margin: '0', transform: 'rotate(8deg)', opacity: 1.6 });
    const glow = el('div', 'abs', STAGE); css(glow, { left: (icX - icS * 0.4) + 'px', top: (icY - icS * 0.4) + 'px', width: icS * 1.8 + 'px', height: icS * 1.8 + 'px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(var(--acc-rgb),.55), transparent 60%)' });
    const icw = el('div', 'abs', STAGE); css(icw, { left: icX + 'px', top: icY + 'px', width: icS + 'px', height: icS + 'px', transform: 'rotate(-6deg)' });
    const tile = el('div', 'tile', icw, window.iconSVG(data.icon || 'ia', 2.6));
    css(tile.querySelector('svg'), { filter: 'drop-shadow(0 0 26px rgba(var(--acc-rgb),.8))' });
    const txW = port ? W - 2 * M : icX - M - 40;
    const col = el('div', 'abs', STAGE); css(col, { left: M + 'px', width: txW + 'px', display: 'flex', flexDirection: 'column', gap: port ? '22px' : '14px', alignItems: port ? 'center' : 'flex-start' });
    if (data.serie) {  // série: nome da série no alto da coluna e o número do episódio colado no ícone (capa padronizada)
      const sp = el('div', 'eyebrow chk', col, '<span class="dot"></span>' + esc(data.serie.nome));
      css(sp, { fontSize: port ? '46px' : '30px', padding: port ? '16px 34px' : '10px 22px', background: 'rgba(var(--acc-rgb),.16)',
                boxShadow: 'inset 0 0 0 3px var(--acc)', color: '#fff' });
      const ep = el('div', 'abs', STAGE); ep.textContent = '#' + String(data.serie.ep).padStart(2, '0');
      css(ep, { fontFamily: 'Anton', fontSize: (port ? 170 : 120) + 'px', lineHeight: 1, padding: port ? '10px 34px' : '6px 22px',
                borderRadius: '28px', background: 'var(--acc2)', color: 'var(--ink-950)', transform: 'rotate(5deg)',
                boxShadow: '0 20px 50px rgba(0,0,0,.55), 0 0 60px rgba(61,255,154,.35)' });
      const er = ep.getBoundingClientRect();
      css(ep, { left: Math.min(W - M - er.width, icX + icS * 0.78 - er.width / 2) + 'px', top: Math.min(H - M - er.height, icY + icS * 0.80 - er.height / 2) + 'px' });
    }
    const lines = (data.lines || []).slice(0, 2);
    const lineEls = lines.map((ln, i) => {
      const d = el('div', 'thumbtxt chk', col);
      if (ln.hl) { d.innerHTML = '<span class="thumbhl">' + esc(ln.text) + '</span>'; } else d.textContent = ln.text;
      fit(d, port ? 170 : 128, 40, txW, port ? 200 : 150);
      css(d, { width: 'auto' });
      return d;
    });
    let nb = null;
    if (data.number) {
      nb = el('div', 'num chk', col); nb.textContent = data.number;
      css(nb, { color: 'var(--acc2)', textShadow: '0 0 40px rgba(212,255,58,.45), 0 8px 0 rgba(0,0,0,.4)' });
      fit(nb, port ? 330 : 210, 60, txW, port ? 330 : 220);
    }
    let lbl = null;
    if (data.numberLabel) { lbl = el('div', 'chk', col); lbl.textContent = data.numberLabel; css(lbl, { fontWeight: 800, fontSize: port ? '58px' : '40px', color: 'var(--fog-200)', whiteSpace: 'nowrap' }); fit(lbl, port ? 58 : 40, 22, txW, 80); }
    const ch = col.getBoundingClientRect().height;
    css(col, { top: (port ? icY + icS + 60 : Math.max(M, (H - ch) / 2)) + 'px' });
    if (port) { const avail = H - M - (icY + icS + 60); if (ch > avail) css(col, { top: (H - M - ch) + 'px' }); }
    // auditoria CRIVO 7
    const issues = [];
    const ir = tile.getBoundingClientRect();
    STAGE.querySelectorAll('.chk').forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.left < M - 1 || r.top < M - 1 || r.right > W - M + 1 || r.bottom > H - M + 1) issues.push({ tipo: 'fora_da_margem', txt: e.textContent });
      const ov = Math.max(0, Math.min(r.right, ir.right) - Math.max(r.left, ir.left)) * Math.max(0, Math.min(r.bottom, ir.bottom) - Math.max(r.top, ir.top));
      if (ov > 400) issues.push({ tipo: 'texto_atras_do_icone', txt: e.textContent });
    });
    const main = lineEls[0] ? parseFloat(lineEls[0].style.fontSize) : 0;
    return { issues, mainFont: main, mainFontAt25: main * 0.25 };
  };

  /* Thumb do vídeo longo: foto real do assunto em tela cheia, texto enorme à esquerda, número com brilho e seta.
     Pensada para ler em miniatura (25%): 2 a 4 palavras, contraste alto, um ponto focal. */
  window.bootThumbFoto = async function (data) {
    ST = { w: data.w, h: data.h, theme: Object.assign({ accent: '#ff4f12', accent2: '#d4ff3a' }, data.theme || {}), segments: [], duration: 1 };
    const root = document.documentElement;
    applyTheme(root);
    STAGE = document.getElementById('stage');
    const W = data.w, H = data.h, M = Math.round(H * 0.06);
    css(STAGE, { width: W + 'px', height: H + 'px', background: '#05070d', overflow: 'hidden' });
    STAGE.className = 'land thumbfoto';
    await document.fonts.load('900 60px Figtree'); await document.fonts.load('60px Anton'); await document.fonts.ready;
    // foto: ocupa a direita (o assunto fica fora da área do texto), graduada com contraste e cor
    const fw = el('div', 'abs', STAGE); css(fw, { left: Math.round(W * 0.34) + 'px', top: '0', width: Math.round(W * 0.66) + 'px', height: H + 'px', overflow: 'hidden' });
    const im = el('img', '', fw); im.src = data.photo; im.alt = '';
    css(im, { width: '100%', height: '100%', objectFit: 'cover', objectPosition: data.focus || '50% 30%',
              filter: 'contrast(1.14) saturate(1.22) brightness(1.04)', transform: 'scale(1.04)' });
    try { await im.decode(); } catch (e) { return { issues: [{ tipo: 'foto_nao_carregou' }], mainFont: 0, mainFontAt25: 0 }; }
    // foto escura (run #23: sala de servidores quase preta): clareia até ficar legível em miniatura
    try {
      const cv = document.createElement('canvas'); cv.width = 32; cv.height = 18; const g = cv.getContext('2d');
      g.drawImage(im, 0, 0, 32, 18); const px = g.getImageData(0, 0, 32, 18).data; let s = 0;
      for (let i = 0; i < px.length; i += 4) s += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      const lum = s / (px.length / 4);
      if (lum < 105) im.style.filter = 'contrast(1.12) saturate(1.25) brightness(' + Math.min(1.7, 105 / Math.max(lum, 30)).toFixed(2) + ')';
    } catch (e) { /* imagem de outra origem: segue sem medir */ }
    // foto em pé (pessoa): ancora no alto para não cortar a cabeça
    if (!data.focus && im.naturalHeight > im.naturalWidth * 0.8) im.style.objectPosition = '50% 6%';
    const tint = el('div', 'abs', fw); css(tint, { inset: '0', background: 'radial-gradient(ellipse at 70% 40%, transparent 35%, rgba(var(--acc-rgb),.28) 100%)', mixBlendMode: 'soft-light' });
    // degradê: texto sobre fundo escuro sólido, foto entrando suave
    const fade = el('div', 'abs', STAGE); css(fade, { inset: '0', background: 'linear-gradient(90deg, #05070d 0%, #05070d 33%, rgba(5,7,13,.86) 42%, rgba(5,7,13,.25) 56%, rgba(5,7,13,0) 66%), linear-gradient(0deg, rgba(5,7,13,.55) 0%, rgba(5,7,13,0) 30%)' });
    const glow = el('div', 'abs', STAGE); css(glow, { left: Math.round(-W * 0.12) + 'px', top: Math.round(H * 0.15) + 'px', width: Math.round(W * 0.55) + 'px', height: Math.round(H * 0.9) + 'px', background: 'radial-gradient(circle, rgba(var(--acc-rgb),.30), transparent 62%)' });
    const barra = el('div', 'abs', STAGE); css(barra, { left: '0', top: '0', width: Math.round(H * 0.018) + 'px', height: H + 'px', background: 'var(--acc)' });
    // texto
    const txW = Math.round(W * 0.44);
    const col = el('div', 'abs', STAGE); css(col, { left: M + 'px', width: txW + 'px', display: 'flex', flexDirection: 'column', gap: Math.round(H * 0.018) + 'px', alignItems: 'flex-start' });
    const lineEls = (data.lines || []).slice(0, 2).map(ln => {
      const d = el('div', 'thumbtxt chk', col);
      if (ln.hl) { d.innerHTML = '<span class="thumbhl">' + esc(String(ln.text).toUpperCase()) + '</span>'; css(d, { transform: 'rotate(-2deg)', transformOrigin: 'left center', marginLeft: Math.round(H * 0.012) + 'px' }); }
      else d.textContent = String(ln.text).toUpperCase();
      css(d, { textShadow: '0 6px 0 rgba(0,0,0,.55), 0 0 30px rgba(0,0,0,.6)' });
      fit(d, Math.round(H * 0.2), 40, txW, Math.round(H * 0.23));
      css(d, { width: 'auto' });
      return d;
    });
    if (data.number) {
      const nb = el('div', 'num chk', col); nb.textContent = data.number;
      css(nb, { color: 'var(--acc2)', textShadow: '0 0 46px rgba(var(--acc2-rgb, 212,255,58),.55), 0 8px 0 rgba(0,0,0,.5)', marginTop: Math.round(H * 0.01) + 'px' });
      fit(nb, Math.round(H * 0.3), 60, txW, Math.round(H * 0.31));
    }
    if (data.numberLabel) {
      const lb = el('div', 'chk', col); lb.textContent = data.numberLabel;
      css(lb, { fontWeight: 800, fontSize: Math.round(H * 0.052) + 'px', color: '#e6e8ee', whiteSpace: 'nowrap', textShadow: '0 3px 0 rgba(0,0,0,.6)' });
      fit(lb, Math.round(H * 0.052), 20, txW, Math.round(H * 0.08));
    }
    const ch = col.getBoundingClientRect().height;
    css(col, { top: Math.max(M, (H - ch) / 2) + 'px' });
    // seta saindo do texto para o assunto da foto
    const sv = el('div', 'abs', STAGE); css(sv, { left: Math.round(W * 0.47) + 'px', top: Math.round(H * 0.30) + 'px', width: Math.round(W * 0.14) + 'px', height: Math.round(H * 0.2) + 'px' });
    sv.innerHTML = '<svg viewBox="0 0 200 120" width="100%" height="100%" style="overflow:visible;filter:drop-shadow(0 4px 0 rgba(0,0,0,.55)) drop-shadow(0 0 12px rgba(var(--acc-rgb),.7))">'
      + '<path d="M8 100 C 60 110, 120 80, 170 26" fill="none" stroke="var(--acc)" stroke-width="16" stroke-linecap="round"/>'
      + '<path d="M128 22 L 182 14 L 172 68" fill="none" stroke="var(--acc)" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    // auditoria CRIVO 7
    const issues = [];
    STAGE.querySelectorAll('.chk').forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.left < M - 1 || r.top < M - 1 || r.right > W - M + 1 || r.bottom > H - M + 1) issues.push({ tipo: 'fora_da_margem', txt: e.textContent });
    });
    const main = lineEls[0] ? parseFloat(lineEls[0].style.fontSize) : 0;
    return { issues, mainFont: main, mainFontAt25: main * 0.25 };
  };
})();
