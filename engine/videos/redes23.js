/* Cena própria do episódio #23 da série "Redes na Prática" (IPv6 sem medo) — 10/12.
   Feita em código (Three.js): a RODOVIA DOS ENDEREÇOS à noite (o #22 foi o bairro em maquete, o #21 o datacenter,
   o #20 o prédio, o #19 a planta, o #18 o quarto gamer, o #17 a rota de luz, o #16 o globo, o #15 a sala, o #14 o
   escritório):
   - duas faixas acesas: âmbar = IPv4 (com o pedágio do NAT), ciano = IPv6 (passa direto); a estrada some no
     horizonte, onde brilha a internet; postes, estrelas;
   - o pórtico com a placa verde do endereço em oito blocos (2001:0db8:00a1:0042:0000:0000:0000:0020); no truque
     prometido os zeros à esquerda somem e os blocos de zero viram :: (2001:db8:a1:42::20); no prefixo, a linha de
     cima (a rede) fica azul e a de baixo (o aparelho) verde;
   - a casa do cliente em corte, ao lado do começo da estrada: roteador, celular, TV e notebook (cada um com o
     sufixo ::a, ::b, ::c), o painel de status do roteador e a cancela do firewall na saída da garagem;
   - a torre do provedor manda a caixa do prefixo /56 até o roteador (delegação).
   Prefixo de documentação 2001:db8::/32; nada de sorteio (só hash), tudo é função do tempo t. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.75, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || CENA).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tela(w, h) { const k = canvasTex(w, h); let ult = ''; return { k, desenha(chave, f) { if (chave === ult) return; ult = chave; f(k.g, w, h); k.t.needsUpdate = true; } }; }
  function etiqueta(larg) {
    const L = larg || 760, t = tela(L, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.k.t, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false })); s.renderOrder = 20;
    s.userData.asp = L / 128; S.add(s);
    s.userData.poe = (txt, cor) => t.desenha(txt + cor, (g) => {
      g.clearRect(0, 0, L, 128); g.font = 'bold 58px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = Math.min(L - 12, g.measureText(txt).width + 70);
      g.fillStyle = 'rgba(8,12,18,.88)'; g.beginPath(); g.roundRect((L - w) / 2, 14, w, 100, 50); g.fill();
      g.strokeStyle = cor; g.lineWidth = 6; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); });
    return s;
  }
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w).startsWith(k)) return Math.max(0, w.s - t0);
    const tx = String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), i = tx.indexOf(k);
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }


  // ---------------------------------------------------------------- rodovia (metros): casa do cliente à direita, na ponta perto; a estrada some no horizonte (a internet)
  const F4 = -1.05, F6 = 1.05, Y = 0.22;                    // faixas: IPv4 à esquerda, IPv6 à direita
  const PORTICO_Z = -3.2, PLACA_Y = 3.3;
  const CASA = V(4.0, 0, 1.4), RT = V(4.0, 0.62, 1.4), CANCELA = V(2.62, 0, 1.4), CABINE = V(-2.75, 0, -0.9);
  const PROV = V(-4.6, 0, -10.5);
  const END = ['2001', '0db8', '00a1', '0042', '0000', '0000', '0000', '0020'];
  const APAR = [['celular', '::a', V(3.35, 0, 0.75)], ['TV', '::b', V(4.0, 0, 0.6)], ['notebook', '::c', V(4.65, 0, 2.05)]];
  const PREFIXO = '2001:db8:a1:42';

  const M3 = { on: false };
  M3.PECAS = ['portico', 'globo', 'pc', 'roteador', 'casa', 'provedor', 'rota', 'final'];
  M3.END = END;
  let R, S, C, W, H, ST, PORT, GLOW, CENA, PULSOS, TAGS, XIS, TILES, PONTOS, DUPLO, BRACO, CAIXA, STATUS, CAM = {};
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x070b16); S.fog = new THREE.Fog(0x070b16, 16, 44);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._longe = [];
    chao(); estrada(); postes(); portico(); cabine(); provedor(); casa();
    PULSOS = []; for (let i = 0; i < 70; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    CARROS = []; for (let i = 0; i < 8; i++) { const c = m(RB(0.34, 0.16, 0.6, 0.05), bas(0xffffff, { toneMapped: false })); c.visible = false; CARROS.push(c); }
    TAGS = []; for (let i = 0; i < 5; i++) TAGS.push(etiqueta(900));
    XIS = xis(); caminhos();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 90);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };
  let CARROS;

  function chao() {
    CENA.add(new THREE.HemisphereLight(0x8fa8ff, 0x10141c, 1.1));
    const lua = new THREE.DirectionalLight(0xbcd0ff, 0.9); lua.position.set(-5, 9, 6); CENA.add(lua);
    m(new THREE.PlaneGeometry(80, 90), std(0x0f1712, { roughness: 1 }), 0, 0, -18).rotation.x = -Math.PI / 2;
    // estrelas (posição por hash, nada de sorteio) e o brilho da internet no horizonte
    const pts = []; for (let i = 0; i < 380; i++) { const a = hash(i) * Math.PI - Math.PI / 2, e = 0.12 + hash(i + 500) * 0.9; pts.push(Math.sin(a) * 60 * Math.cos(e), 60 * Math.sin(e), -20 - Math.cos(a) * 60 * Math.cos(e)); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    CENA.add(new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.18, fog: false })));
    const h = glow(0x19c3ff, 26, 0.55); h.material.fog = false; h.position.set(0, 1.5, -46); CENA.add(h); M3._longe.push(h);
  }
  function estrada() {
    const asf = tex(256, 1024, (q) => { q.fillStyle = '#1b1e24'; q.fillRect(0, 0, 256, 1024); for (let i = 0; i < 900; i++) { q.fillStyle = `rgba(255,255,255,${0.02 + hash(i) * 0.04})`; q.fillRect(hash(i + 1) * 256, hash(i + 2) * 1024, 2, 2); }
      q.fillStyle = '#e8e8e8'; q.fillRect(6, 0, 7, 1024); q.fillRect(243, 0, 7, 1024); for (let y = 0; y < 1024; y += 128) q.fillRect(124, y, 8, 70); }, [1, 10]);
    const r = m(new THREE.PlaneGeometry(4.6, 46), std(0xffffff, { map: asf, roughness: 0.9 }), 0, 0.005, -20); r.rotation.x = -Math.PI / 2;
    // faixas acesas: âmbar = IPv4, ciano = IPv6
    [[F4, 0xffa31a], [F6, 0x19c3ff]].forEach(([x, c]) => { const f = m(new THREE.PlaneGeometry(0.06, 46), bas(c, { toneMapped: false, transparent: true, opacity: 0.55 }), x, 0.012, -20); f.rotation.x = -Math.PI / 2; });
    // pintura no asfalto
    [['IPv4', F4, '#ffb020'], ['IPv6', F6, '#19c3ff']].forEach(([s, x, c]) => { const t = tex(256, 128, (q) => { q.fillStyle = c; q.font = 'bold 96px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s, 128, 66); });
      const p = m(new THREE.PlaneGeometry(1.4, 0.7), bas(0xffffff, { map: t, transparent: true, toneMapped: false }), x, 0.014, 0.2); p.rotation.x = -Math.PI / 2; });
    // entrada da garagem do cliente
    const d = m(new THREE.PlaneGeometry(1.6, 1.4), std(0x2a2d33, { roughness: 0.9 }), 3.0, 0.006, CASA.z); d.rotation.x = -Math.PI / 2;
  }
  function postes() {
    for (let z = 0.5; z > -40; z -= 6.5) [-1, 1].forEach(k => {
      const g = new THREE.Group(); g.position.set(k * 2.95, 0, z); CENA.add(g);
      m(new THREE.CylinderGeometry(0.04, 0.06, 3.4, 8), std(0x5a606a, { metalness: 0.5 }), 0, 1.7, 0, g);
      m(new THREE.BoxGeometry(0.6, 0.05, 0.06), std(0x5a606a), -k * 0.3, 3.4, 0, g);
      m(new THREE.BoxGeometry(0.22, 0.05, 0.12), bas(0xfff0c8, { toneMapped: false }), -k * 0.55, 3.37, 0, g);
      const l = glow(0xffd890, 1.1, 0.5); l.position.set(-k * 0.55, 3.3, 0); g.add(l);
      if (z < -4) M3._longe.push(g);
    });
  }
  function portico() {
    const g = new THREE.Group(); CENA.add(g); g.position.set(0, 0, PORTICO_Z); g.userData.nome = 'portico';
    const aco = std(0x8a929e, { metalness: 0.6, roughness: 0.4 });
    [-1, 1].forEach(k => m(new THREE.BoxGeometry(0.2, 4.5, 0.2), aco, k * 2.55, 2.25, 0, g));
    m(new THREE.BoxGeometry(5.3, 0.18, 0.22), aco, 0, 4.4, 0, g);
    // placa grande: o endereço em duas linhas de quatro blocos
    m(RB(3.5, 1.55, 0.08, 0.04), std(0x0d3a2a, { roughness: 0.6 }), 0, PLACA_Y, 0.06, g);
    m(RB(3.42, 1.47, 0.02, 0.03), bas(0x0f4a34), 0, PLACA_Y, 0.11, g);
    [-1.2, 1.2].forEach(x => m(new THREE.BoxGeometry(0.05, 0.4, 0.05), aco, x, 4.15, 0.06, g));
    TILES = END.map((b, i) => { const t = tela(256, 190); const o = m(new THREE.PlaneGeometry(0.66, 0.49), bas(0xffffff, { map: t.k.t, toneMapped: false, transparent: true }), 0, 0, 0.13, g); o.userData.t = t; return o; });
    PONTOS = []; for (let i = 0; i < 7; i++) PONTOS.push(m(new THREE.PlaneGeometry(0.08, 0.3), bas(0xffffff, { map: tex(32, 128, (q) => { q.fillStyle = '#fff'; q.beginPath(); q.arc(16, 40, 10, 0, 7); q.arc(16, 88, 10, 0, 7); q.fill(); }), transparent: true, toneMapped: false }), 0, 0, 0.13, g));
    DUPLO = m(new THREE.PlaneGeometry(0.24, 0.3), bas(0xffffff, { map: tex(64, 128, (q) => { q.fillStyle = '#ffb020'; [14, 46].forEach(x => { q.beginPath(); q.arc(x, 40, 10, 0, 7); q.arc(x, 88, 10, 0, 7); q.fill(); }); }), transparent: true, opacity: 0, toneMapped: false }), 0, 0, 0.14, g);
    // placas pequenas sobre as faixas
    [['IPv4 · 203.0.113.7', F4, '#ffb020'], ['IPv6', F6, '#19c3ff']].forEach(([s, x, c]) => { const t = tex(512, 110, (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 512, 110); q.strokeStyle = c; q.lineWidth = 8; q.strokeRect(4, 4, 504, 102); q.fillStyle = c; q.font = 'bold 50px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s, 256, 58); });
      m(new THREE.PlaneGeometry(1.7, 0.36), bas(0xffffff, { map: t, toneMapped: false }), x, 2.2, 0.1, g); });
    M3._solidos.push(g);
  }
  function cabine() {
    // pedágio do NAT, só na faixa IPv4
    const g = new THREE.Group(); CENA.add(g); g.position.copy(CABINE); g.userData.nome = 'cabine_nat'; M3._cabine = g;
    m(RB(0.7, 1.2, 0.8, 0.04), std(0xd8dde6), 0, 0.6, 0, g); m(new THREE.PlaneGeometry(0.5, 0.4), bas(0xffd890), 0.351, 0.8, 0, g).rotation.y = Math.PI / 2;
    m(new THREE.BoxGeometry(2.6, 0.08, 1.2), std(0xffa31a), 1.05, 2.0, 0, g);
    [[-0.3, -0.5], [-0.3, 0.5], [2.3, -0.5], [2.3, 0.5]].forEach(([x, z]) => m(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 8), std(0x5a606a), x, 1.0, z, g));
    const t = tex(256, 96, (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 256, 96); q.fillStyle = '#ffb020'; q.font = 'bold 70px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('NAT', 128, 52); });
    m(new THREE.PlaneGeometry(0.9, 0.34), bas(0xffffff, { map: t, toneMapped: false }), 1.05, 2.25, 0.61, g);
    M3._solidos.push(g);
  }
  function provedor() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(PROV); g.userData.nome = 'provedor';
    m(new THREE.BoxGeometry(1.8, 3.4, 1.8), std(0x3a4250), 0, 1.7, 0, g);
    for (let i = 0; i < 5; i++) m(new THREE.PlaneGeometry(1.4, 0.08), bas(hash(i) > 0.3 ? 0x19c3ff : 0x2a3444, { toneMapped: false }), 0, 0.6 + i * 0.55, 0.901, g);
    m(new THREE.CylinderGeometry(0.03, 0.05, 1.6, 8), std(0x8a929e), 0, 4.2, 0, g); const p = glow(0xff4a4a, 0.5, 0.9); p.position.set(0, 5.0, 0); g.add(p);
    const t = tex(512, 110, (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 512, 110); q.fillStyle = '#19c3ff'; q.font = 'bold 64px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('PROVEDOR', 256, 58); });
    m(new THREE.PlaneGeometry(1.6, 0.34), bas(0xffffff, { map: t, toneMapped: false }), 0, 3.15, 0.91, g);
    M3._solidos.push(g); M3._longe.push(g);
  }
  function casa() {
    // a casa do cliente em corte, ao lado do começo da estrada: roteador no meio, aparelhos em volta, cancela (firewall) na saída
    const g = new THREE.Group(); CENA.add(g); g.position.copy(CASA); g.userData.nome = 'casa';
    m(new THREE.BoxGeometry(2.2, 0.08, 2.2), std(0xb89a78), 0, 0.04, 0, g);
    const par = std(0xe8e2d8);
    m(new THREE.BoxGeometry(0.08, 0.55, 2.2), par, 1.06, 0.275, 0, g); m(new THREE.BoxGeometry(2.2, 0.55, 0.08), par, 0, 0.275, -1.06, g);   // só duas paredes: as do lado da câmera tapavam tudo (prints 1)
    m(RB(0.36, 0.5, 0.3, 0.02), std(0x6a5040), 0, 0.33, 0, g);
    M3._solidos.push(g);
    const r = new THREE.Group(); CENA.add(r); r.position.copy(RT); r.userData.nome = 'roteador';
    m(RB(0.3, 0.05, 0.2, 0.012), std(0x15171b, { roughness: 0.4 }), 0, 0.025, 0, r);
    [-0.11, 0.11].forEach(x => m(new THREE.CylinderGeometry(0.007, 0.009, 0.2, 10), std(0x15171b), x, 0.15, -0.07, r));
    for (let i = 0; i < 4; i++) m(new THREE.BoxGeometry(0.008, 0.005, 0.003), bas(0x2fd36b, { toneMapped: false }), -0.07 + i * 0.035, 0.035, 0.1015, r);
    M3._solidos.push(r);
    APAR.forEach(([n, , p]) => { const a = new THREE.Group(); CENA.add(a); a.position.copy(p); a.userData.nome = n;
      if (n === 'TV') { m(new THREE.BoxGeometry(0.5, 0.32, 0.03), std(0x111216), 0, 0.5, 0, a); m(new THREE.PlaneGeometry(0.46, 0.28), bas(0x2a5a9a), 0, 0.5, 0.016, a); m(new THREE.BoxGeometry(0.06, 0.3, 0.06), std(0x333), 0, 0.2, 0, a); }
      else if (n === 'celular') { m(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 16), std(0x8a8f99), 0, 0.15, 0, a); m(RB(0.09, 0.17, 0.012, 0.01), std(0x15171b), 0, 0.4, 0, a).rotation.x = -0.3; }
      else { m(new THREE.BoxGeometry(0.4, 0.3, 0.3), std(0x7a5a3a), 0, 0.15, 0, a); m(RB(0.28, 0.012, 0.19, 0.005), std(0x9ea3ab, { metalness: 0.5 }), 0, 0.31, 0.02, a); const tp = m(RB(0.28, 0.18, 0.008, 0.005), std(0x9ea3ab, { metalness: 0.5 }), 0, 0.4, -0.07, a); tp.rotation.x = -0.25; }
      M3._solidos.push(a); });
    // painel de status do roteador (close da dica)
    const st = new THREE.Group(); CENA.add(st); st.position.set(4.75, 0, 0.75); st.rotation.y = -0.35;   // no canto do fundo: longe da TV (auditoria dos prints 1) e fora da frente da câmera (prints 2) st.userData.nome = 'painel';
    m(new THREE.BoxGeometry(0.05, 0.62, 0.05), std(0x333840), 0, 0.31, 0, st);
    m(RB(0.62, 0.4, 0.03, 0.01), std(0x15171b), 0, 0.8, 0, st);
    const t = tela(1024, 660); STATUS = t; M3._status = m(new THREE.PlaneGeometry(0.58, 0.37), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.8, 0.0155, st);
    M3._solidos.push(st);
    // cancela: o firewall na saída da garagem
    const c = new THREE.Group(); CENA.add(c); c.position.copy(CANCELA); c.userData.nome = 'cancela';
    m(RB(0.24, 0.7, 0.24, 0.02), std(0xd03a3a), 0, 0.35, -0.82, c);
    BRACO = new THREE.Group(); BRACO.position.set(0, 0.6, -0.82); c.add(BRACO);
    const br = tex(256, 32, (q) => { for (let i = 0; i < 8; i++) { q.fillStyle = i % 2 ? '#ffffff' : '#e03030'; q.fillRect(i * 32, 0, 32, 32); } });
    m(new THREE.BoxGeometry(0.05, 0.05, 1.55), std(0xffffff, { map: br }), 0, 0, 0.8, BRACO);
    const ft = tex(512, 96, (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 512, 96); q.fillStyle = '#ff5a4d'; q.font = 'bold 60px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('FIREWALL', 256, 52); });
    m(new THREE.PlaneGeometry(0.5, 0.1), bas(0xffffff, { map: ft, toneMapped: false }), -0.125, 0.55, -0.82, c).rotation.y = -Math.PI / 2;
    M3._solidos.push(c);
    // a caixa do prefixo que o provedor entrega
    CAIXA = new THREE.Group(); CENA.add(CAIXA); CAIXA.visible = false;
    m(RB(0.5, 0.36, 0.5, 0.04), std(0x19c3ff, { emissive: 0x0a4a6a, roughness: 0.4 }), 0, 0, 0, CAIXA);
  }
  function rota(pts, raio) {
    const cp = new THREE.CurvePath(); let ini = pts[0].clone();
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1], d1 = b.clone().sub(a), d2 = c.clone().sub(b);
      const r = Math.min(raio, d1.length() / 2, d2.length() / 2), p1 = b.clone().addScaledVector(d1.normalize(), -r), p2 = b.clone().addScaledVector(d2.normalize(), r);
      if (p1.distanceTo(ini) > 1e-6) cp.add(new THREE.LineCurve3(ini, p1));
      cp.add(new THREE.QuadraticBezierCurve3(p1, b.clone(), p2)); ini = p2;
    }
    cp.add(new THREE.LineCurve3(ini, pts[pts.length - 1].clone()));
    return cp;
  }
  function caminhos() {
    const sai = (x) => [V(RT.x - 0.1, Y + 0.3, RT.z), V(CASA.x - 1.0, Y, CASA.z), V(2.0, Y, CASA.z), V(x, Y, 0.0), V(x, Y, -42)];
    CAM.sai6 = rota(sai(F6), 0.5); CAM.sai4 = rota(sai(F4), 0.5);
    CAM.entra6 = rota([V(F6 + 0.25, Y, -42), V(F6 + 0.25, Y, 0.5), V(2.15, Y, CASA.z), V(CASA.x - 1.0, Y, CASA.z), V(RT.x - 0.1, Y + 0.3, RT.z)], 0.5);
    CAM.deleg = new THREE.CatmullRomCurve3([PROV.clone().add(V(0, 3.6, 0.6)), V(-1.5, 5.5, -5.5), V(2.6, 3.4, -1.0), RT.clone().add(V(0, 0.45, 0))]);
    const N = 800, perto = (c, p) => { let b = 0, bd = 1e9; for (let k = 0; k <= N; k++) { const d = c.getPointAt(k / N).distanceTo(p); if (d < bd) { bd = d; b = k / N; } } return b; };
    CAM.uNat = perto(CAM.sai4, V(F4, Y, CABINE.z));
    CAM.uCancela = perto(CAM.entra6, V(CANCELA.x + 0.15, Y, CASA.z));
    CAM.uSaiCancela = perto(CAM.sai6, V(CANCELA.x, Y, CASA.z));
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.45, 0.45, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    const dentro = { roteador: 'casa', celular: 'casa', TV: 'casa', notebook: 'casa', painel: 'casa' };
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) { if (dentro[cx[a].n] === cx[b].n || dentro[cx[b].n] === cx[a].n) continue; if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n); }
    return out;
  };

  // ---------------------------------------------------------------- a placa: oito blocos; o truque encurta (zeros à esquerda somem, zeros seguidos viram ::)
  function bloco(i, k, modo) {
    const txt = END[i], todoZero = /^0+$/.test(txt), lz = todoZero ? 3 : (txt.match(/^0*/)[0].length);
    const pref = i < 4, cor = modo === 'prefixo' ? (pref ? '#19c3ff' : '#3dff9a') : '#e8ecf2';
    TILES[i].userData.t.desenha(modo + '|' + k.toFixed(2), (q) => {
      q.clearRect(0, 0, 256, 190); q.fillStyle = modo === 'prefixo' ? (pref ? 'rgba(25,195,255,.18)' : 'rgba(61,255,154,.16)') : 'rgba(255,255,255,.06)';
      q.beginPath(); q.roundRect(6, 10, 244, 170, 18); q.fill(); q.strokeStyle = modo === 'prefixo' ? cor : 'rgba(255,255,255,.25)'; q.lineWidth = 6; q.stroke();
      q.font = 'bold 92px "DejaVu Sans Mono", monospace'; q.textBaseline = 'middle';
      const w = q.measureText('0').width, vis = 4 - lz * k, x0 = 128 - (vis * w) / 2 - lz * w * k;
      for (let c = 0; c < 4; c++) { q.globalAlpha = c < lz ? 1 - k : 1; q.fillStyle = cor; q.fillText(txt[c], x0 + c * w, 98); }
      q.globalAlpha = 1;
    });
  }
  function placa(k, modo) {
    // k = 0: endereço inteiro; k = 1: 2001:db8:a1:42::20
    const lin = [PLACA_Y + 0.33, PLACA_Y - 0.33], passo = 0.78;
    for (let i = 0; i < 8; i++) { bloco(i, k, modo); const o = TILES[i], r = i < 4 ? 0 : 1, c = i % 4; o.position.set(-1.17 + c * passo, lin[r], 0.13); o.scale.set(1, 1, 1); o.material.opacity = 1; }
    // segunda linha: os três blocos de zero encolhem e o :: entra no lugar; o último bloco anda para perto
    [4, 5, 6].forEach(i => { TILES[i].scale.x = Math.max(0.001, 1 - k); TILES[i].material.opacity = 1 - k; });
    TILES[7].position.x = -1.17 + 3 * passo - k * (3 * passo - 0.45);
    for (let j = 0; j < 7; j++) { const r = j < 3 ? 0 : 1, x = j < 3 ? -1.17 + (j + 0.5) * passo : -1.17 + (j - 3 - 0.5) * passo; PONTOS[j].position.set(x, lin[r], 0.13); PONTOS[j].material.opacity = j < 3 ? 1 : 1 - k; }
    PONTOS[3].position.x = -1.17 - 0.5 * passo;   // o : do começo da segunda linha
    DUPLO.position.set(-1.17 + 0.1, lin[1], 0.14); DUPLO.material.opacity = k;
  }
  function telaStatus() {
    STATUS.desenha('s', (q) => {
      q.fillStyle = '#0d1118'; q.fillRect(0, 0, 1024, 660); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 80);
      linhaT(q, 'Roteador · IPv6', 28, 54, '#9fc4ff', 36, true);
      linhaT(q, 'WAN IPv6', 36, 180, '#8a929e', 36, true); linhaT(q, '2001:db8:a1::2', 360, 180, '#e8ecf2', 40, true); linhaT(q, '✓', 940, 180, '#3dff9a', 48, true);
      linhaT(q, 'Prefixo', 36, 300, '#8a929e', 36, true); linhaT(q, '2001:db8:a1::/56', 360, 300, '#e8ecf2', 40, true); linhaT(q, '✓', 940, 300, '#3dff9a', 48, true);
      linhaT(q, 'LAN', 36, 420, '#8a929e', 36, true); linhaT(q, PREFIXO + '::/64', 360, 420, '#19c3ff', 40, true); linhaT(q, '✓', 940, 420, '#3dff9a', 48, true);
      linhaT(q, 'teste de IPv6: 10/10', 36, 580, '#3dff9a', 42, true);
    });
  }
  function linhaT(q, txt, x, y, cor, tam, mono) { q.fillStyle = cor; q.font = `bold ${tam || 40}px ${mono ? '"DejaVu Sans Mono", monospace' : '"DejaVu Sans", sans-serif'}`; q.fillText(txt, x, y); }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const LARGO = { pos: V(5.6, 4.6, 8.4), alvo: V(0.6, 0.9, -5.0) };
  const PLACA = (d, sobe) => ({ pos: V(0.0, PLACA_Y - 0.1, PORTICO_Z + d), alvo: V(0, PLACA_Y + (sobe || 0), PORTICO_Z) });
  const CASA_P = { pos: V(2.3, 2.9, 5.1), alvo: V(4.0, 0.3, 1.3) };   // mais de frente: o notebook cortava na borda (prints 2)
  const PAINEL = () => { const p = new THREE.Vector3(); M3._status.getWorldPosition(p); const n = V(Math.sin(-0.35), 0, Math.cos(-0.35)); return { pos: p.clone().addScaledVector(n, 1.3).add(V(0, -0.12, 0)), alvo: p.clone().add(V(0, -0.12, 0)) }; };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return mistura(PLACA(7.2, -0.25), PLACA(6.6, -0.25), s);
      case 'tamanho': return mistura({ pos: V(0, 2.4, 6.6), alvo: V(0, 3.8, -6) }, { pos: V(0, 2.3, 5.9), alvo: V(0, 3.8, -6) }, s);   // centrada: a placa IPv4 cortava na borda (prints 2)
      case 'quanto': return mistura({ pos: V(0.2, 1.4, -4.6), alvo: V(0, 2.4, -30) }, { pos: V(0.1, 1.3, -6.2), alvo: V(0, 2.4, -30) }, s);   // depois do pórtico: a placa ficava atrás do título (prints 1)
      case 'escrita': return mistura(PLACA(12.4, 0.3), PLACA(12.0, 0.3), s);   // placa inteira entre o painel e a legenda (prints 1: cortada nos lados)
      case 'prefixo': return mistura(PLACA(12.2, 0.3), PLACA(11.8, 0.3), s);
      case 'barra64': return mistura(CASA_P, { pos: V(2.4, 2.7, 4.8), alvo: V(4.0, 0.35, 1.3) }, s);
      case 'delegacao': return mistura(LARGO, { pos: V(5.2, 5.4, 7.6), alvo: V(0.4, 1.6, -4.0) }, s);
      case 'sem_nat': return mistura({ pos: V(3.6, 3.2, 6.2), alvo: V(-0.2, 1.4, -5.0) }, LARGO, s * 0.5);
      case 'firewall': return mistura({ pos: V(1.0, 1.25, 3.4), alvo: V(2.6, 0.55, 0.8) }, { pos: V(1.1, 1.2, 3.1), alvo: V(2.6, 0.55, 0.8) }, s);
      case 'junto': return mistura(LARGO, { pos: V(4.0, 3.8, 6.6), alvo: V(0, 1.2, -6.0) }, s);
      case 'dica': return PAINEL();
      case 'resumo': return mistura(LARGO, { pos: V(6.4, 5.4, 9.4), alvo: V(0.6, 1.2, -5.0) }, s);
      case 'proximo_ep': return mistura({ pos: V(0.3, 1.2, -4.8), alvo: V(0, 2.6, -28) }, { pos: V(0.2, 1.15, -6.0), alvo: V(0, 2.6, -28) }, s);   // depois do pórtico (prints 1)
      default: return LARGO;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0, NC = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.42 : dy, 0)); }
  function carro(c, u, cor, txt, corTxt) {
    if (u < 0 || u > 1 || NC >= CARROS.length) return; const o = CARROS[NC++], p = c.getPointAt(u), t = c.getTangentAt(u);
    o.visible = true; o.material.color.setHex(cor); o.position.copy(p).add(V(0, 0.06, 0)); o.lookAt(p.clone().add(t).add(V(0, 0.06, 0)));
    pulso(p.clone().add(V(0, 0.1, 0)), cor, 0.6, 0.7);
    if (txt) tag(p, txt, corTxt || '#e8ecf2');
  }
  const ORDEM = ['gancho', 'tamanho', 'quanto', 'escrita', 'prefixo', 'barra64', 'delegacao', 'sem_nat', 'firewall', 'junto', 'dica', 'resumo', 'proximo_ep'];
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; NC = 0; PULSOS.forEach(p => { p.visible = false; }); CARROS.forEach(c => { c.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0; CAIXA.visible = false;
    // a placa: inteira até o truque; encurta durante a cena 'escrita' e fica curta depois
    const ie = ORDEM.indexOf(id), iE = ORDEM.indexOf('escrita');
    const k = ie < iE ? 0 : ie > iE ? 1 : ease(clamp((lt - quando(seg, 'zeros')) / 1.6));
    placa(k, id === 'prefixo' || id === 'barra64' ? 'prefixo' : 'nada');
    telaStatus();
    let braco = 0;   // 0 = cancela baixada
    const C6 = 0x19c3ff, C4 = 0xffa31a;
    const dev = (i) => PREFIXO + APAR[i][1];
    if (id === 'barra64') APAR.forEach(([n, suf, p], i) => { if (lt > 0.6 + i * 0.5) tag(p.clone().add(V(0, 0.5, 0)), suf, '#3dff9a', 0.1); });
    else if (id === 'delegacao') {
      const f = clamp(lt / (d * 0.55)); CAIXA.visible = f < 1; CAIXA.position.copy(CAM.deleg.getPointAt(f)); CAIXA.rotation.y = f * 3;
      if (f < 1) tag(CAIXA.position, '2001:db8:a1::/56', '#19c3ff', 0.4);
      else APAR.forEach(([n, suf, p], i) => { if (lt > d * 0.6 + i * 0.35) tag(p.clone().add(V(0, 0.5, 0)), suf, '#3dff9a', 0.1); });
    } else if (id === 'sem_nat' || id === 'junto') {
      // IPv6 sai direto com o próprio endereço; IPv4 passa pelo pedágio do NAT e troca de etiqueta
      const f = mod(lt, 4.0) / 4.0, g = mod(lt + 2.0, 4.0) / 4.0;
      braco = 1;
      carro(CAM.sai6, f * 0.5, C6, id === 'sem_nat' ? dev(0) : null, '#19c3ff');
      if (id === 'junto') carro(CAM.sai6, mod(f + 0.5, 1) * 0.5, C6);
      carro(CAM.sai4, g * 0.5, C4, g * 0.5 < CAM.uNat ? '192.168.1.20' : '203.0.113.7', '#ffb020');
      if (id === 'junto') carro(CAM.sai4, mod(g + 0.5, 1) * 0.5, C4);
    } else if (id === 'firewall') {
      // de fora, sem pedido: a cancela não sobe
      const f = mod(lt, 3.2) / 3.2, u = Math.min(f * 1.25, 1) * CAM.uCancela;
      carro(CAM.entra6, Math.max(u, CAM.uCancela * 0.75), C6, 'de fora, sem pedido', '#ff5a4d');
      if (f > 0.8) { XIS.material.opacity = 0.95; XIS.position.copy(CAM.entra6.getPointAt(CAM.uCancela)).add(V(0, 0.75, 0)); }
    } else if (id === 'resumo' || id === 'quanto' || id === 'tamanho') {
      const f = mod(lt, 4.0) / 4.0; braco = 1;
      carro(CAM.sai6, f * 0.6, C6); carro(CAM.sai6, mod(f + 0.5, 1) * 0.6, C6); carro(CAM.sai4, mod(f + 0.25, 1) * 0.6, C4);
    }
    BRACO.rotation.x = 0; BRACO.rotation.z = 0; BRACO.rotation.x = -braco * 1.3;
    // closes: a placa (gancho, truque, prefixo) e o painel (dica) — o resto some para nada brigar com o título
    const closePlaca = ['gancho', 'escrita', 'prefixo'].includes(id), closePainel = id === 'dica';
    M3._longe.forEach(o => { o.visible = !closePlaca && !closePainel; });
    M3._cabine.visible = !closePlaca;   // o pedágio do NAT batia na legenda nos closes da placa (prints 2)
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes23 = M3;
})();
