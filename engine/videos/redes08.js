/* Cena própria do episódio #08 da série "Redes na Prática" (ONU: LED PON e LOS) — 03/12.
   Noite, na casa do cliente: a sala com a ONU na prateleira (POWER, PON, LOS e LAN acendendo de verdade, com o
   estado de cada cena), o roteador ao lado, o ponto óptico na parede e o drop saindo pela parede até a CTO no poste
   de concreto do outro lado da janela. Longe dali, a central do provedor: a OLT no rack, com o pulso de luz chegando
   na porta PON e o monitor do NOC mostrando a ONU "aguardando autorização". À parte, um close gigante do conector
   verde (APC) com sujeira na ponta da ferrule e a caneta de limpeza.
   Tudo é geometria em código e função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, ACC, ACC2, CASA, CENTRAL, MACRO;
  let LEDS, ROT, PM, FLUXO, FLUXO_PM, NOC, PORTA_LED, MAC, CORDAO_ONU, CORDAO_PM, FAISCA;
  const VERDE = 0x2fd36b, VERMELHO = 0xff3030, AMBAR = 0xffb020, AMARELO = 0xf2c230, BRANCO = 0xf1f2ee, CIANO = 0x37e6ff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || CASA).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 64, r, 8, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }
  function flecha(a, b, f, n) { const p = []; n = n || 12; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= f * 4 * u * (1 - u); p.push(q); } return p; }
  function etiqueta(txt, cor, alt, pai, larg) {
    const L = larg || 512, k = canvasTex(L, 128), g = k.g;
    g.font = 'bold 60px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8,12,18,.78)'; g.beginPath(); g.roundRect(6, 14, L - 12, 100, 50); g.fill();
    g.strokeStyle = cor; g.lineWidth = 5; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, depthWrite: false, depthTest: false })); s.renderOrder = 20;
    s.scale.set(alt * L / 128, alt, 1); (pai || CASA).add(s); return s;
  }
  // instante (s, dentro da cena) em que a narração diz a palavra; sem legenda com tempo, estima pela posição no texto
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w).startsWith(k)) return Math.max(0, w.s - t0);
    const tx = String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), i = tx.indexOf(k);
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- mapa (metros)
  const PAREDE_Z = -2;                         // parede do fundo da sala = fachada da casa
  const PRAT_Y = 0.95;                         // tampo da prateleira
  const ONU_P = V(-1.1, PRAT_Y, -1.8), ROT_P = V(-0.5, PRAT_Y, -1.8), PM_P = V(-1.52, PRAT_Y, -1.74);
  const PTO_P = V(-0.82, 1.42, PAREDE_Z + 0.03);
  const JANELA = { x0: 1.1, x1: 2.7, y0: 0.9, y1: 2.25 };
  const POSTE_X = [3, 33, 63, -27], POSTE_Z = -10, CTO_P = V(3.28, 6.15, -10);
  const CENTRAL_P = V(220, 0, 0), MACRO_P = V(-220, 0, 0), ESC_MACRO = 40, MACRO_DIST = 1.6;   // a ferrule de 2,5 mm vira 10 cm

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['onu', 'drop', 'olt', 'roteador', 'conector', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    ACC = new THREE.Color(st.theme.accent || '#19c3ff'); ACC2 = new THREE.Color(st.theme.accent2 || '#3dff9a');
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.fog = new THREE.FogExp2(0x0b1424, 0.012);
    CASA = new THREE.Group(); CENTRAL = new THREE.Group(); MACRO = new THREE.Group(); S.add(CASA, CENTRAL, MACRO);
    CENTRAL.position.copy(CENTRAL_P); MACRO.position.copy(MACRO_P);
    ceuDoBairro(); luzesDaCasa(); comodoCliente(); prateleiraOnu(); LEDS = onuHeroi(); ROT = roteadorCasa(); ptoParede();
    ruaBairro(); posteConcreto(); ctoPoste(); dropAereo(); PM = powerMeterBancada(); FLUXO = luzNaFibra(CORDAO_ONU, 22); FLUXO_PM = luzNaFibra(CORDAO_PM, 14);
    centralOlt(); NOC = monitorNoc(); MAC = conectorMacro();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.005, 1200);   // o céu (raio 400 na origem) fica a até 620 m do macro
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.12, W, H);
    S.add(C);
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- céu, luzes
  function ceuDoBairro() {
    const t = tex(16, 512, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#050a16'); r.addColorStop(0.55, '#0e1e38'); r.addColorStop(1, '#2a3550'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
    const ceu = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), bas(0xffffff, { map: t, side: THREE.BackSide, fog: false })); S.add(ceu);
    const est = new THREE.BufferGeometry(), p = [];
    for (let i = 0; i < 500; i++) { const a = hash(i) * Math.PI * 2, b = 0.15 + hash(i + 900) * 1.2; p.push(380 * Math.cos(b) * Math.cos(a), 380 * Math.sin(b), 380 * Math.cos(b) * Math.sin(a)); }
    est.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    S.add(new THREE.Points(est, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 1.3, sizeAttenuation: false, fog: false })));
    const lua = glow(0xdfe8ff, 40, 0.9); lua.position.set(-120, 150, -300); lua.material.fog = false; S.add(lua);
  }
  function luzesDaCasa() {
    S.add(new THREE.HemisphereLight(0x9fb6e6, 0x2a2418, 1.5));
    const lua = new THREE.DirectionalLight(0xc8d6ff, 2.4); lua.position.set(-30, 40, -60); S.add(lua);
    const abajur = new THREE.PointLight(0xffc98a, 9, 9, 1.6); abajur.position.set(0.6, 2.35, 0.4); abajur.castShadow = true; abajur.shadow.mapSize.set(1024, 1024); abajur.shadow.bias = -0.002; abajur.shadow.normalBias = 0.02; CASA.add(abajur);
    const prat = new THREE.SpotLight(0xfff0dd, 6, 4, 0.6, 0.6, 1.4); prat.position.set(-0.9, 2.2, -0.9); prat.target.position.copy(ONU_P); CASA.add(prat, prat.target);
    const rua = new THREE.PointLight(0xffb36b, 60, 40, 1.4); rua.position.set(-12, 7.5, -10.5);
    const rua2 = new THREE.PointLight(0xffd2a0, 40, 30, 1.4); rua2.position.set(8, 7.2, -9); CASA.add(rua2); CASA.add(rua);
    M3._luzRua = rua;
  }

  // ---------------------------------------------------------------- sala do cliente
  function comodoCliente() {
    const piso = tex(512, 512, (g) => { for (let i = 0; i < 8; i++) { const c = 92 + hash(i) * 30; g.fillStyle = `rgb(${c + 40},${c + 10},${c - 30})`; g.fillRect(0, i * 64, 512, 64); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, i * 64 + 62, 512, 2); g.fillRect(((i * 197) % 512), i * 64, 2, 64); } }, [3, 3]);
    m(new THREE.PlaneGeometry(6, 5.2), std(0xffffff, { map: piso, roughness: 0.75 }), 0, 0, 0.6).rotation.x = -Math.PI / 2;
    const reboco = tex(256, 256, (g) => { g.fillStyle = '#d9d3c7'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + hash(i) * 0.03})`; g.fillRect(hash(i + 7) * 256, hash(i + 3) * 256, 2, 2); } }, [3, 2]);
    const pm = std(0xffffff, { map: reboco, roughness: 0.95 });
    const { x0, x1, y0, y1 } = JANELA, AL = 2.7, E = 0.16;
    // parede do fundo com o vão da janela (quatro blocos em volta do vão)
    [[-3, x0, 0, AL], [x1, 3, 0, AL], [x0, x1, 0, y0], [x0, x1, y1, AL]].forEach(([a, b, c, d]) => {
      sombra(m(new THREE.BoxGeometry(b - a, d - c, E), pm, (a + b) / 2, (c + d) / 2, PAREDE_Z - E / 2), true); });
    m(new THREE.BoxGeometry(E, AL, 5.2), pm, -3, AL / 2, 0.6); m(new THREE.BoxGeometry(E, AL, 5.2), pm, 3, AL / 2, 0.6);
    m(new THREE.PlaneGeometry(6, 5.2), std(0xe9e5dc, { roughness: 1 }), 0, AL - 0.02, 0.6).rotation.x = Math.PI / 2;   // 2 cm abaixo da laje: sem briga de profundidade
    // rodapé, janela (caixilho e vidro), cortina
    m(new THREE.BoxGeometry(6, 0.09, 0.02), std(0xf4f1ea), 0, 0.045, PAREDE_Z + 0.01);
    const cx = std(0xeeeeee, { roughness: 0.4 });
    [[x0, (y0 + y1) / 2, 0.05, y1 - y0], [x1, (y0 + y1) / 2, 0.05, y1 - y0], [(x0 + x1) / 2, (y0 + y1) / 2, 0.035, y1 - y0]].forEach(([x, y, w, h]) => m(new THREE.BoxGeometry(w, h, 0.06), cx, x, y, PAREDE_Z - 0.05));
    [y0, y1].forEach(y => m(new THREE.BoxGeometry(x1 - x0 + 0.05, 0.05, 0.06), cx, (x0 + x1) / 2, y, PAREDE_Z - 0.05));
    m(new THREE.BoxGeometry(x1 - x0 + 0.2, 0.04, 0.2), cx, (x0 + x1) / 2, y0 - 0.02, PAREDE_Z + 0.06);
    const vidro = m(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshPhysicalMaterial({ color: 0xa8c4e6, transparent: true, opacity: 0.12, roughness: 0.05 }), (x0 + x1) / 2, (y0 + y1) / 2, PAREDE_Z - 0.06);
    vidro.renderOrder = 2; M3._vidro = vidro;
    const cort = std(0x6a4a8c, { roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) m(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 10, 1, true), cort, x1 + 0.12 + i * 0.07, 1.4, PAREDE_Z + 0.1);
    // sofá, mesinha, quadro e o abajur (a casa tem gente)
    const tecido = std(0x41566e, { roughness: 0.95 });
    sombra(m(RB(1.9, 0.42, 0.85, 0.08), tecido, 0.6, 0.32, 1.9)); sombra(m(RB(1.9, 0.5, 0.2, 0.08), tecido, 0.6, 0.68, 2.25));
    [-0.3, 1.5].forEach(x => sombra(m(RB(0.18, 0.55, 0.85, 0.06), tecido, x, 0.4, 1.9)));
    sombra(m(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 28), std(0x7a5634, { roughness: 0.5 }), 0.6, 0.45, 0.9)); m(new THREE.CylinderGeometry(0.04, 0.05, 0.43, 10), std(0x333333), 0.6, 0.22, 0.9);
    const quadro = tex(256, 192, (g) => { const r = g.createLinearGradient(0, 0, 256, 192); r.addColorStop(0, '#f2a65a'); r.addColorStop(1, '#2d5c88'); g.fillStyle = r; g.fillRect(0, 0, 256, 192); g.fillStyle = '#1d2b3a'; g.beginPath(); g.moveTo(0, 150); g.lineTo(90, 80); g.lineTo(160, 130); g.lineTo(256, 60); g.lineTo(256, 192); g.lineTo(0, 192); g.fill(); });
    m(new THREE.BoxGeometry(0.9, 0.66, 0.03), std(0x2a2a2a), -2.93, 1.65, 0.8).rotation.y = Math.PI / 2;
    m(new THREE.PlaneGeometry(0.82, 0.58), std(0xffffff, { map: quadro }), -2.91, 1.65, 0.8).rotation.y = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 8), std(0x222222, { metalness: 0.6 }), 2.3, 0.75, 1.6);
    const cup = m(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 20, 1, true), std(0xfff1d6, { emissive: 0xffc98a, emissiveIntensity: 0.6, side: THREE.DoubleSide }), 2.3, 1.6, 1.6);
    const lp = new THREE.PointLight(0xffc98a, 3, 5, 1.8); lp.position.copy(cup.position); CASA.add(lp);
  }
  function prateleiraOnu() {
    const mad = std(0x8a6038, { roughness: 0.55 });
    sombra(m(RB(1.6, 0.035, 0.34, 0.01), mad, -0.95, PRAT_Y - 0.018, PAREDE_Z + 0.17), true);
    [-1.6, -0.3].forEach(x => m(new THREE.BoxGeometry(0.02, 0.16, 0.18), std(0x222222, { metalness: 0.5 }), x, PRAT_Y - 0.11, PAREDE_Z + 0.1));
    sombra(m(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 16), std(0x5b8a4a), -0.12, PRAT_Y + 0.08, PAREDE_Z + 0.16));    // vaso
    for (let i = 0; i < 7; i++) { const f = m(new THREE.SphereGeometry(0.04, 8, 6), std(0x3f8f3a), -0.12 + Math.sin(i) * 0.05, PRAT_Y + 0.2 + hash(i) * 0.06, PAREDE_Z + 0.16 + Math.cos(i) * 0.05); f.scale.y = 1.6; }
  }

  // ---------------------------------------------------------------- ONU (POWER, PON, LOS, LAN)
  function onuHeroi() {
    const g = new THREE.Group(); g.position.copy(ONU_P); CASA.add(g);
    const corpo = sombra(m(RB(0.2, 0.036, 0.135, 0.008), std(BRANCO, { roughness: 0.35 }), 0, 0.018, 0, g), true);
    for (let i = 0; i < 9; i++) m(new THREE.BoxGeometry(0.12, 0.0015, 0.004), std(0xc9cbc6), 0, 0.0365, -0.045 + i * 0.008, g);   // grade de ventilação
    const face = tex(1024, 192, (c, w, h) => { c.fillStyle = '#f4f5f1'; c.fillRect(0, 0, w, h); c.font = 'bold 50px "DejaVu Sans", sans-serif'; c.fillStyle = '#4a4e55'; c.textAlign = 'center';
      ['POWER', 'PON', 'LOS', 'LAN'].forEach((n, i) => c.fillText(n, 210 + i * 170, 160)); c.font = 'bold 44px "DejaVu Sans", sans-serif'; c.fillStyle = '#9aa0a8'; c.textAlign = 'left'; c.fillText('GPON', 30, 70); });
    m(new THREE.PlaneGeometry(0.2, 0.0375), std(0xffffff, { map: face, roughness: 0.4 }), 0, 0.0185, 0.0681, g);
    const nomes = ['power', 'pon', 'los', 'lan'], cores = { power: VERDE, pon: VERDE, los: VERMELHO, lan: VERDE }, L = {};
    nomes.forEach((n, i) => { const x = -0.1 + 0.2 * (210 + i * 170) / 1024;
      const led = m(new THREE.CylinderGeometry(0.0026, 0.0026, 0.002, 18), bas(0x222222), x, 0.0245, 0.0685, g); led.rotation.x = Math.PI / 2;
      const h = glow(cores[n], 0.012, 0); h.position.set(x, 0.0245, 0.071); g.add(h);
      const anel = new THREE.Mesh(new THREE.RingGeometry(0.0062, 0.0075, 32), bas(0xffffff, { transparent: true, opacity: 0, depthTest: false })); anel.position.set(x, 0.0245, 0.0705); anel.renderOrder = 15; g.add(anel);
      const rot = etiqueta({ power: 'energia', pon: 'registro na OLT', los: 'luz chegando', lan: 'cabo do roteador' }[n], '#' + new THREE.Color(cores[n]).getHexString(), 0.0085, g, 640);
      rot.position.set(x, 0.05, 0.075); rot.material.opacity = 0;
      L[n] = { led, h, anel, rot, cor: new THREE.Color(cores[n]) }; });
    // traseira: conector verde (APC) com o cordão amarelo e a porta LAN com o cabo azul
    m(new THREE.BoxGeometry(0.012, 0.012, 0.03), std(0x1f9e4f, { roughness: 0.4 }), 0.05, 0.018, -0.08, g);
    m(new THREE.BoxGeometry(0.016, 0.014, 0.012), std(0xf0c419, { roughness: 0.4 }), -0.04, 0.018, -0.074, g);
    // fonte de energia e o fio até a tomada
    tubo([V(-0.1, 0.012, -0.03), V(-0.14, 0.004, -0.06), V(-0.2, -0.02, -0.12), V(-0.25, -0.2, -0.17), V(-0.3, -0.62, -0.18)].map(p => p.add(ONU_P)), 0.0025, std(0x111111), CASA);
    L.g = g; return L;
  }
  function estadoLeds(e, t) {
    // e: { power, pon, los, lan } com 0 apagado, 1 aceso, 2 piscando; destaque: nome com anel e rótulo
    ['power', 'pon', 'los', 'lan'].forEach(n => { const o = LEDS[n], v = e[n] || 0;
      const on = v === 1 ? 1 : v === 2 ? (Math.sin(t * Math.PI * 2 * (n === 'los' ? 1.6 : 2.2)) > 0 ? 1 : 0.06) : 0;
      if (on > 0.5) o.led.material.color.copy(o.cor); else o.led.material.color.setHex(0x2a2c30);
      o.h.material.opacity = 0.55 * on; o.h.scale.setScalar(0.009); });
  }
  function destaqueLed(nome, k, t) {
    ['power', 'pon', 'los', 'lan'].forEach(n => { const o = LEDS[n], v = n === nome ? k : 0;
      o.anel.material.opacity = 0.9 * v; o.anel.scale.setScalar(1 + 0.12 * Math.sin(t * 6)); o.rot.material.opacity = v; });
  }
  function roteadorCasa() {
    const g = new THREE.Group(); g.position.copy(ROT_P); CASA.add(g);
    sombra(m(RB(0.22, 0.04, 0.15, 0.01), std(0x1a1c20, { roughness: 0.3, metalness: 0.1 }), 0, 0.02, 0, g), true);
    [-0.085, 0.085].forEach(x => { const a = sombra(m(RB(0.014, 0.16, 0.006, 0.003), std(0x1a1c20), x, 0.11, -0.07, g)); a.rotation.x = -0.12; });
    const led = m(new THREE.BoxGeometry(0.004, 0.003, 0.002), bas(0x222222), 0.06, 0.03, 0.076, g); const h = glow(VERDE, 0.025, 0); h.position.set(0.06, 0.03, 0.08); g.add(h);
    const wifi = glow(CIANO, 0.02, 0.9); wifi.position.set(0.03, 0.03, 0.078); g.add(wifi);
    // cabo LAN (azul) da ONU até o roteador
    const cabo = tubo([V(-0.04, 0.018, -0.08).add(ONU_P), V(-0.04, 0.012, -0.12).add(ONU_P), V(0.15, 0.006, -0.14).add(ONU_P), V(0.38, 0.006, -0.13).add(ONU_P), V(-0.05, 0.02, -0.075).add(ROT_P)], 0.0028, std(0x2f6fe0, { roughness: 0.5, emissive: 0x2f6fe0, emissiveIntensity: 0 }), CASA, 48);
    return { g, led, h, cabo };
  }
  function ptoParede() {
    // ponto de terminação óptica na parede: o drop entra pela parede e sai o cordão amarelo até a ONU
    sombra(m(RB(0.09, 0.12, 0.03, 0.006), std(0xf5f5f2, { roughness: 0.4 }), PTO_P.x, PTO_P.y, PTO_P.z + 0.015));
    m(new THREE.BoxGeometry(0.014, 0.014, 0.02), std(0x1f9e4f), PTO_P.x, PTO_P.y - 0.045, PTO_P.z + 0.035);
    tubo([V(PTO_P.x, 2.32, PAREDE_Z + 0.02), V(PTO_P.x, 1.9, PAREDE_Z + 0.02), V(PTO_P.x, PTO_P.y + 0.06, PAREDE_Z + 0.02)], 0.004, std(0x161616), CASA);   // drop descendo pela parede, até o ponto
    const a = V(PTO_P.x, PTO_P.y - 0.05, PTO_P.z + 0.045), b = V(0.05, 0.018, -0.095).add(ONU_P);
    CORDAO_ONU = tubo([a, V(a.x, a.y - 0.12, a.z + 0.06), V(-0.92, PRAT_Y + 0.03, -1.88), V(b.x + 0.04, b.y + 0.004, b.z - 0.03), b], 0.0018, std(AMARELO, { roughness: 0.45 }), CASA, 48);
    const p = V(-0.08, 0.02, 0.03).add(PM_P);
    CORDAO_PM = tubo([a, V(a.x, a.y - 0.12, a.z + 0.06), V(-1.2, PRAT_Y + 0.05, -1.86), V(-1.4, PRAT_Y + 0.02, -1.8), p], 0.0018, std(AMARELO, { roughness: 0.45 }), CASA, 48);
    CORDAO_PM.visible = false;
  }
  // partículas de luz correndo no cordão (a luz chegando na ONU)
  function luzNaFibra(cordao, n) {
    const curva = cordao.userData.curva, pts = [];
    for (let i = 0; i < n; i++) { const s = glow(0x9ff6ff, 0.012, 0); CASA.add(s); pts.push(s); }
    return { em(t, op, vel) { pts.forEach((s, i) => { const u = ((i / n) + t * (vel || 0.35)) % 1; s.position.copy(curva.getPointAt(u)); s.material.opacity = op * (0.55 + 0.45 * Math.sin(i * 2.1 + t * 9)); }); } };
  }
  function powerMeterBancada() {
    const g = new THREE.Group(); g.position.copy(PM_P); g.rotation.y = 0.35; CASA.add(g);
    sombra(m(RB(0.09, 0.03, 0.16, 0.012), std(0xf0b429, { roughness: 0.5 }), 0, 0.015, 0, g), true);
    m(RB(0.074, 0.006, 0.07, 0.004), std(0x222222), 0, 0.031, -0.03, g);
    const tela = canvasTex(256, 200);
    const scr = m(new THREE.PlaneGeometry(0.064, 0.05), bas(0xffffff, { map: tela.t }), 0, 0.0345, -0.03, g); scr.rotation.x = -Math.PI / 2;
    [-0.022, 0, 0.022].forEach((x, i) => m(new THREE.CylinderGeometry(0.007, 0.007, 0.004, 16), std([0x2b8a3e, 0x444444, 0xc0392b][i]), x, 0.032, 0.04, g));
    m(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 12), std(0x888888, { metalness: 0.7 }), 0, 0.015, -0.09, g).rotation.x = Math.PI / 2;
    function desenha(v) {
      const c = tela.g; c.fillStyle = '#b8d4b0'; c.fillRect(0, 0, 256, 200); c.fillStyle = '#18301a';
      c.font = 'bold 30px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('1490 nm', 16, 42); c.textAlign = 'right'; c.fillText('dBm', 240, 42);
      c.font = 'bold 82px "DejaVu Sans Mono", monospace'; c.fillText(v, 240, 150); tela.t.needsUpdate = true; }
    desenha('--.-'); g.visible = false; return { g, desenha };
  }

  // ---------------------------------------------------------------- lá fora: rua, poste, CTO, drop
  function ruaBairro() {
    m(new THREE.PlaneGeometry(220, 60), std(0x1e2a1e, { roughness: 1 }), 0, -0.01, -20).rotation.x = -Math.PI / 2;
    const asf = tex(256, 256, (g) => { g.fillStyle = '#26282c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1200; i++) { g.fillStyle = `rgba(255,255,255,${hash(i) * 0.05})`; g.fillRect(hash(i + 5) * 256, hash(i + 9) * 256, 2, 2); } g.fillStyle = '#d8c25a'; g.fillRect(0, 124, 110, 8); }, [40, 1]);
    m(new THREE.PlaneGeometry(220, 7), std(0xffffff, { map: asf, roughness: 0.9 }), 0, 0, -13.5).rotation.x = -Math.PI / 2;
    m(new THREE.BoxGeometry(220, 0.15, 2.4), std(0x8d8a82), 0, 0.075, -8.8); m(new THREE.BoxGeometry(220, 0.15, 2.4), std(0x8d8a82), 0, 0.075, -18.2);
    // a casa do cliente vista de fora e as vizinhas (janelas acesas, sem gente)
    m(new THREE.BoxGeometry(6.4, 0.3, 4), std(0x8a3d2c), 0, 2.85, -0.2);
    const casas = [[-9, -2, 6, 3.2, 0xc9b79a], [9.5, -2, 6.5, 3.4, 0x9fb5a8], [-16, -22, 7, 5.5, 0xb59a8a], [-2, -22, 6, 3.4, 0xd8cfae], [12, -22, 8, 6.2, 0x8f9fb8], [26, -22, 7, 3.4, 0xc7a98c], [22, -2, 6, 3.2, 0xb8b0a0]];
    casas.forEach(([x, z, w, h, cor], i) => { const fz = z < -10 ? z + 2.5 : z - 0.01, sinal = z < -10 ? 1 : -1;
      sombra(m(new THREE.BoxGeometry(w, h, 5), std(cor, { roughness: 0.9 }), x, h / 2, z + (z < -10 ? 0 : -2.5 + 2.5)), true);
      for (let j = 0; j < 2; j++) { const acesa = hash(i * 3 + j) > 0.3; const jan = m(new THREE.PlaneGeometry(1.1, 0.9), bas(acesa ? 0xffcf8a : 0x1b2433), x - w / 4 + j * w / 2, 1.5, fz + sinal * 0.01); if (sinal < 0) jan.rotation.y = Math.PI; } });
    // poste de iluminação
    m(new THREE.CylinderGeometry(0.07, 0.1, 7.6, 10), std(0x5c6066, { metalness: 0.4 }), -12, 3.8, -9.6);
    m(new THREE.BoxGeometry(0.5, 0.12, 0.25), std(0x5c6066), -12, 7.6, -10.2); const l = glow(0xffc27a, 4, 0.9); l.position.set(-12, 7.5, -10.4); CASA.add(l);
  }
  function posteConcreto() {
    const conc = std(0x9d9a92, { roughness: 0.85 }), aco = std(0x55595f, { metalness: 0.6, roughness: 0.4 });
    POSTE_X.forEach(x => {
      sombra(m(new THREE.CylinderGeometry(0.11, 0.17, 9, 12), conc, x, 4.5, POSTE_Z));
      m(new THREE.BoxGeometry(0.06, 0.06, 0.5), aco, x, 6.0, POSTE_Z + 0.12);
      // cabo de distribuição de poste a poste (preto, com a flecha)
    });
    for (let i = 0; i < POSTE_X.length - 1; i++) { const xs = [...POSTE_X].sort((a, b) => a - b); if (i >= xs.length - 1) break;
      tubo(flecha(V(xs[i], 6.0, POSTE_Z + 0.32), V(xs[i + 1], 6.0, POSTE_Z + 0.32), 0.35), 0.012, std(0x121212), CASA); }
    // poste distante com a caixa de emenda: faísca da fusão (gancho do próximo episódio)
    const ceo = sombra(m(new THREE.CylinderGeometry(0.16, 0.16, 0.55, 18), std(0x1a1a1a, { roughness: 0.5 }), 63.0, 5.6, POSTE_Z + 0.4)); ceo.rotation.z = Math.PI / 2;
    FAISCA = glow(0xbfe9ff, 4, 0); FAISCA.position.set(63.0, 5.6, POSTE_Z + 0.7); CASA.add(FAISCA);
  }
  function ctoPoste() {
    const g = new THREE.Group(); g.position.copy(CTO_P); CASA.add(g);
    sombra(m(RB(0.42, 0.5, 0.18, 0.02), std(0x1b1d22, { roughness: 0.45 }), 0, 0, 0, g));
    m(new THREE.BoxGeometry(0.43, 0.05, 0.19), std(0x2a2d33), 0, 0.24, 0, g);
    for (let i = 0; i < 8; i++) m(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), std(i === 2 ? 0x1f9e4f : 0x2f3238), -0.17 + i * 0.048, -0.26, 0.03, g);
    const et = etiqueta('CTO', '#e8ecf2', 0.18, g, 256); et.position.set(0, 0.42, 0.1); M3._etCto = et;
  }
  function dropAereo() {
    // da porta da CTO até o gancho na fachada, depois pela parede até entrar na sala
    const a = V(CTO_P.x - 0.07, CTO_P.y - 0.28, CTO_P.z + 0.05), gancho = V(PTO_P.x, 2.45, PAREDE_Z - 0.18);
    const pts = flecha(a, gancho, 0.55, 16); pts.push(V(PTO_P.x, 2.36, PAREDE_Z - 0.09), V(PTO_P.x, 2.32, PAREDE_Z + 0.02));
    M3._drop = tubo(pts, 0.006, std(0x111111, { roughness: 0.6 }), CASA, 96);
    m(new THREE.TorusGeometry(0.03, 0.006, 6, 12), std(0x777777, { metalness: 0.6 }), gancho.x, gancho.y + 0.02, gancho.z);
    // laço de reserva no poste
    const r = m(new THREE.TorusGeometry(0.18, 0.008, 6, 24), std(0x111111), CTO_P.x - 0.02, CTO_P.y - 0.75, CTO_P.z + 0.14); r.rotation.y = 0.2;
  }

  // ---------------------------------------------------------------- central do provedor: OLT e NOC
  function centralOlt() {
    const P = CENTRAL;
    const piso = tex(256, 256, (g) => { g.fillStyle = '#c9ccd1'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#8c9097'; g.lineWidth = 3; g.strokeRect(1, 1, 254, 254); for (let i = 0; i < 40; i++) { g.fillStyle = '#7f848c'; g.beginPath(); g.arc(30 + (i % 8) * 28, 30 + Math.floor(i / 8) * 48, 4, 0, 7); g.fill(); } }, [12, 8]);
    m(new THREE.PlaneGeometry(14, 10), std(0xffffff, { map: piso, roughness: 0.6 }), 0, 0, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(14, 4), std(0x2c3440, { roughness: 0.9 }), 0, 2, -3, P);
    m(new THREE.PlaneGeometry(14, 10), std(0x20262f), 0, 3.4, 0, P).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const l = m(new THREE.BoxGeometry(2.6, 0.04, 0.3), bas(0xeaf4ff), -4.5 + i * 3, 3.37, 0, P); }
    const luz = new THREE.PointLight(0xdfeeff, 24, 14, 1.2); luz.position.set(0, 3, 1); P.add(luz);
    const fr = new THREE.SpotLight(0xffffff, 18, 6, 0.5, 0.5, 1.2); fr.position.set(-0.6, 2.4, 0.4); fr.target.position.set(0, 1.25, -1.88); P.add(fr, fr.target);
    P.add(new THREE.HemisphereLight(0xdfeeff, 0x2a2f38, 1.2));
    const rack = std(0x2a2f37, { roughness: 0.45, metalness: 0.3 });
    [-1.7, 0, 1.7].forEach((x, r) => {
      sombra(m(new THREE.BoxGeometry(0.62, 2.2, 1.0), rack, x, 1.1, -2.4, P));
      if (r !== 1) for (let k = 0; k < 6; k++) m(new THREE.BoxGeometry(0.5, 0.12, 0.02), std(0x2b2f36), x, 0.5 + k * 0.25, -1.89, P);
    });
    // OLT no rack do meio: chassi com placas PON, cada uma com 16 portas e LEDs
    const olt = sombra(m(RB(0.5, 0.62, 0.05, 0.01), std(0x4a515c, { metalness: 0.4, roughness: 0.35 }), 0, 1.25, -1.88, P));
    const et = tex(512, 64, (g) => { g.fillStyle = '#2a2e35'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#d7dde5'; g.font = 'bold 40px "DejaVu Sans", sans-serif'; g.fillText('OLT  GPON', 16, 46); });
    m(new THREE.PlaneGeometry(0.46, 0.058), bas(0xffffff, { map: et }), 0, 1.53, -1.854, P);
    PORTA_LED = [];
    for (let c = 0; c < 8; c++) { const y = 1.45 - c * 0.07; m(new THREE.BoxGeometry(0.46, 0.055, 0.01), std(0x353a42), 0, y, -1.85, P);
      for (let p = 0; p < 16; p++) { const x = -0.2 + p * 0.026;
        m(new THREE.BoxGeometry(0.012, 0.012, 0.012), std(0x0d0e10), x, y - 0.008, -1.843, P);
        const led = m(new THREE.BoxGeometry(0.005, 0.005, 0.003), bas(0x2fd36b), x, y + 0.018, -1.842, P); PORTA_LED.push({ led, c, p }); } }
    M3._ledAlvoGlow = glow(AMBAR, 0.03, 0); M3._ledAlvoGlow.position.set(-0.2 + 5 * 0.026, 1.45 - 3 * 0.07 + 0.018, -1.835); P.add(M3._ledAlvoGlow);
    // cordões amarelos saindo das portas e subindo para a calha
    for (let p = 0; p < 16; p += 2) tubo([V(-0.2 + p * 0.026, 1.442, -1.83), V(-0.2 + p * 0.026, 1.43, -1.7), V(-0.25 + p * 0.03, 1.9, -1.72), V(-0.3 + p * 0.04, 2.3, -2.0)], 0.0025, std(AMARELO), P, 24);
    M3._portaAlvo = V(-0.2 + 5 * 0.026, 1.45 - 3 * 0.07 + 0.018, -1.84).add(CENTRAL_P);
    M3._pulsoOlt = glow(0x9ff6ff, 0.06, 0); P.add(M3._pulsoOlt);
    M3._cordaoOlt = new THREE.CatmullRomCurve3([V(-0.2 + 5 * 0.026, 1.24, -1.83), V(-0.07, 1.23, -1.68), V(-0.1, 1.8, -1.7), V(-0.12, 2.3, -2.0)].reverse());
    tubo(M3._cordaoOlt.points, 0.0028, std(AMARELO, { emissive: AMARELO, emissiveIntensity: 0.25 }), P, 32);
  }
  function monitorNoc() {
    const P = CENTRAL;
    sombra(m(new THREE.BoxGeometry(1.6, 0.05, 0.7), std(0x3a3f47), 2.6, 0.75, 0.2, P), true);
    m(new THREE.BoxGeometry(0.06, 0.75, 0.06), std(0x222222), 2.6, 0.375, 0.2, P);
    const tela = canvasTex(1024, 600);
    sombra(m(RB(0.92, 0.56, 0.04, 0.01), std(0x111111), 2.6, 1.15, 0.05, P));
    const scr = m(new THREE.PlaneGeometry(0.86, 0.5), bas(0xffffff, { map: tela.t }), 2.6, 1.15, 0.072, P);
    m(new THREE.BoxGeometry(0.05, 0.3, 0.05), std(0x111111), 2.6, 0.9, 0.0, P);
    function desenha(fase, t) {
      const g = tela.g; g.fillStyle = '#071019'; g.fillRect(0, 0, 1024, 600);
      g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.fillStyle = '#5fd7ff'; g.fillText('porta PON 0/3/5  ·  ONUs', 30, 56);
      g.fillStyle = '#29425a'; g.fillRect(30, 76, 964, 3);
      const linhas = [['ONU 01', '4E4F5531A1F0', 'online', '#3dff9a'], ['ONU 02', '4E4F5531A2B7', 'online', '#3dff9a'], ['ONU 03', '4E4F5531A3C2', 'online', '#3dff9a'], ['ONU 04', '4E4F5531A7C2', fase >= 1 ? 'online' : 'aguardando autorização', fase >= 1 ? '#3dff9a' : '#ffb020']];
      linhas.forEach(([a, b, c, cor], i) => { const y = 140 + i * 90, nova = i === 3;
        if (nova && fase < 1) { g.fillStyle = `rgba(255,176,32,${0.12 + 0.1 * Math.sin(t * 6)})`; g.fillRect(24, y - 50, 976, 74); }
        g.font = 'bold 32px "DejaVu Sans Mono", monospace'; g.fillStyle = '#c9d4df'; g.fillText(a, 40, y); g.fillText('SN ' + b, 210, y); g.fillStyle = cor; g.fillText(c, 640, y); });
      g.fillStyle = '#7d8ea0'; g.font = '28px "DejaVu Sans Mono", monospace'; g.fillText(fase >= 1 ? 'ONU 04 registrada' : 'luz chegando: -19,4 dBm  ·  número de série não liberado', 40, 560);
      tela.t.needsUpdate = true; }
    desenha(0, 0); return { desenha };
  }

  // ---------------------------------------------------------------- close do conector (macro, escala 40x)
  function conectorMacro() {
    const P = MACRO, s = ESC_MACRO;
    P.add(new THREE.HemisphereLight(0xeaf2ff, 0x1a1d24, 0.45));
    const k = new THREE.DirectionalLight(0xffffff, 1.1); k.position.set(2, 4, 1); P.add(k);
    const k2 = new THREE.PointLight(0x7fd7ff, 6, 6, 1.5); k2.position.set(-1.2, 0.6, 1.4); P.add(k2);
    m(new THREE.PlaneGeometry(12, 12), std(0x1b1f27, { roughness: 0.9 }), 0, -0.3, 0, P).rotation.x = -Math.PI / 2;
    const g = new THREE.Group(); P.add(g);
    // corpo SC/APC (verde) com a ferrule branca de 2,5 mm e a face polida em ângulo
    sombra(m(RB(0.009 * s, 0.0074 * s, 0.025 * s, 0.0008 * s), std(0x1f9e4f, { roughness: 0.35 }), 0, 0, -0.012 * s, g));
    sombra(m(RB(0.0068 * s, 0.0054 * s, 0.006 * s, 0.0005 * s), std(0x177a3c), 0, 0, 0.0025 * s, g));
    const fer = sombra(m(new THREE.CylinderGeometry(0.00125 * s, 0.00125 * s, 0.006 * s, 40), std(0xf2efe8, { roughness: 0.25 }), 0, 0, 0.007 * s, g)); fer.rotation.x = Math.PI / 2;
    const face = m(new THREE.CircleGeometry(0.00125 * s, 40), std(0xd9d4c8, { roughness: 0.3 }), 0, 0, 0.0101 * s, g); face.rotation.x = -0.14;
    const nucleo = glow(0x8ff3ff, 0.0015 * s, 0.9); nucleo.position.set(0, 0, 0.0104 * s); g.add(nucleo);
    tubo([V(0, 0, -0.024 * s), V(0, -0.002 * s, -0.04 * s), V(0.01 * s, -0.006 * s, -0.08 * s)], 0.0015 * s, std(AMARELO), g);
    // sujeira na face: pontinhos e uma mancha de gordura (hash fixo)
    const sujo = [];
    for (let i = 0; i < 14; i++) { const a = hash(i) * 6.283, r = Math.sqrt(hash(i + 40)) * 0.00105 * s;
      const p = m(new THREE.SphereGeometry((0.00004 + hash(i + 80) * 0.00009) * s, 8, 6), std(0x3a2f22, { roughness: 1 }), Math.cos(a) * r, Math.sin(a) * r, 0.0103 * s, g); sujo.push(p); }
    const mancha = m(new THREE.CircleGeometry(0.0004 * s, 24), bas(0x6b5a3a, { transparent: true, opacity: 0.55 }), 0.0003 * s, -0.0002 * s, 0.01035 * s, g); mancha.rotation.x = -0.14; sujo.push(mancha);
    const et = etiqueta('sujeira = perda', '#ffb020', 0.05, P, 640); et.position.set(0, 0.3, 0.3); et.material.opacity = 0;
    // caneta de limpeza (clique): corpo azul, ponta com fita
    const caneta = new THREE.Group(); P.add(caneta);
    sombra(m(new THREE.CylinderGeometry(0.006 * s, 0.006 * s, 0.11 * s, 24), std(0x2f6fe0, { roughness: 0.4 }), 0, 0, 0.065 * s, caneta)).rotation.x = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.0022 * s, 0.003 * s, 0.012 * s, 20), std(0xdedede), 0, 0, 0.0045 * s, caneta).rotation.x = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.0062 * s, 0.0062 * s, 0.012 * s, 24), std(0xeeeeee), 0, 0, 0.12 * s, caneta).rotation.x = Math.PI / 2;
    const etC = etiqueta('caneta de limpeza', '#5fd7ff', 0.05, P, 768); etC.material.opacity = 0;
    return { g, sujo, nucleo, caneta, et, etC };
  }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const frente = (dx, dy, dz) => V(ONU_P.x + dx, ONU_P.y + 0.025 + dy, ONU_P.z + 0.0681 + dz);
  const baixo = (p) => p.clone().add(V(0, -0.028, 0));
  const ledX = (n) => ONU_P.x - 0.1 + 0.2 * (210 + ['power', 'pon', 'los', 'lan'].indexOf(n) * 170) / 1024;
  const GANCHO_FIM = { pos: V(-0.45, 1.35, 0.3), alvo: V(-0.78, 0.86, -1.9) };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': {   // colado no LOS piscando; recua até a prateleira inteira: PTO, cordão, ONU e roteador (04/12: antes parava numa parede vazia)
        const k = ease(clamp((lt - 1.4) / (d - 1.6)));
        return mistura({ pos: V(ledX('los') + 0.02, ONU_P.y + 0.05, ONU_P.z + 0.22), alvo: V(ledX('los'), ONU_P.y + 0.002, ONU_P.z + 0.068) },
          GANCHO_FIM, k); }
      case 'leds': return M3._camLeds;
      case 'los': { const a = -0.5 + 0.5 * s; return { pos: frente(0.36 * Math.sin(a), 0.14, 0.36 * Math.cos(a)), alvo: baixo(frente(0, 0, -0.05)) }; }
      case 'los_causas': { const a = s; return { pos: V(6.5 - 2 * a, 4.2 + 0.6 * a, -3.6 - a), alvo: V(1.4, 4.0, -7.2) }; }
      case 'medir': { const k = ease(clamp(lt / (d * 0.6))); return mistura({ pos: V(-1.05, 1.32, -1.05), alvo: V(-1.3, 1.05, -1.85) }, { pos: V(-1.42, 1.17, -1.5), alvo: V(-1.53, PRAT_Y + 0.03, -1.77) }, k); }
      case 'faixa': { const a = 0.4 * s; return { pos: V(-1.25 - 0.1 * a, 1.2, -1.35 + 0.05 * a), alvo: V(-1.45, PRAT_Y, -1.8) }; }
      case 'pon_pisca': {  // primeiro a ONU com o PON piscando, depois a central: o pulso chega na porta e o monitor
        if (lt < M3._corteOlt) return { pos: frente(0.04 - 0.05 * s, 0.05, 0.22 - 0.04 * s), alvo: V(ledX('pon'), ONU_P.y + 0.002, ONU_P.z + 0.068) };
        const k = ease(clamp((lt - M3._corteOlt) / (d - M3._corteOlt)));
        const k2 = ease(clamp((k - 0.5) / 0.45));
        const a = mistura({ pos: V(-0.55, 1.5, -0.95).add(CENTRAL_P), alvo: V(-0.05, 1.22, -1.88).add(CENTRAL_P) }, { pos: V(-0.25, 1.3, -1.45).add(CENTRAL_P), alvo: V(-0.07, 1.25, -1.86).add(CENTRAL_P) }, ease(clamp(k / 0.5)));
        return mistura(a, { pos: V(2.35, 1.25, 0.85).add(CENTRAL_P), alvo: V(2.6, 1.14, 0.07).add(CENTRAL_P) }, k2); }
      case 'pon_causa': { const a = s; return { pos: V(1.2 + 0.8 * a, 1.5, 1.8).add(CENTRAL_P), alvo: V(1.6, 1.1, -0.6).add(CENTRAL_P) }; }
      case 'pon_aceso': { const a = 0.6 - 1.0 * s; return { pos: frente(0.3 * Math.sin(a), 0.1 + 0.03 * s, 0.3 * Math.cos(a)), alvo: baixo(frente(0, -0.005, -0.04)) }; }
      case 'lan': { const k = ease(clamp(lt / (d * 0.5))); return mistura({ pos: V(-0.2, 1.2, -1.25), alvo: V(-0.75, PRAT_Y + 0.02, -1.92) }, { pos: V(-0.36, 1.08, -1.5), alvo: V(-0.52, PRAT_Y + 0.02, -1.82) }, k); }
      case 'resumo': { const a = s; return { pos: V(0.4 - 0.4 * a, 1.45, 0.4 - 0.3 * a), alvo: V(-0.9, 1.05, -1.9) }; }
      // macro: começa de 3/4 (vê a sujeira) e gira para o lado; o eixo da caneta fica a mais de 1,2 m da lente
      case 'dica': {     // macro de lado (3/4): a caneta entra pelo eixo do conector e passa longe da lente
        const a = -0.85 - 0.4 * s, r = MACRO_DIST; return { pos: V(Math.sin(a) * r, 0.2 + 0.04 * s, 0.42 + Math.cos(a) * r).add(MACRO_P), alvo: V(0, 0.02, 0.42).add(MACRO_P) }; }
      case 'proximo_ep': { // sai pela janela e sobe: a rua, os postes e, longe, a faísca da fusão
        const k1 = ease(clamp(lt / (d * 0.45))), k2 = ease(clamp((lt - d * 0.4) / (d * 0.6)));
        const a = mistura({ pos: V(1.9, 1.55, -0.4), alvo: V(1.9, 1.6, -6) }, { pos: V(1.9, 1.6, -2.6), alvo: V(4, 4, -10) }, k1);
        return mistura(a, { pos: V(-2, 10, -4), alvo: V(45, 5, -10) }, k2); }
      default: return { pos: V(0.8, 1.5, 1), alvo: V(-0.9, 1.05, -1.9) };
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo', params = (seg && seg.params) || {};
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const peca = params.peca || 'onu';
    if (id === 'pon_pisca') M3._corteOlt = Math.max(1.2, quando(seg, 'mas') - 0.2);
    const naCentral = peca === 'olt' && !(id === 'pon_pisca' && lt < M3._corteOlt), noMacro = peca === 'conector';
    CASA.visible = !naCentral && !noMacro; CENTRAL.visible = naCentral; MACRO.visible = noMacro;
    S.fog.density = naCentral || noMacro ? 0.0 : 0.006;
    // estado dos LEDs em cada cena (0 apagado, 1 aceso, 2 piscando)
    const E = { power: 1, pon: 1, los: 0, lan: 1 };
    if (['gancho', 'los', 'los_causas', 'medir', 'faixa'].includes(id)) Object.assign(E, { pon: 0, los: 2 });
    if (id === 'pon_pisca') Object.assign(E, { pon: 2, los: 0 });
    if (id === 'lan') E.lan = lt > quando(seg, 'aceso') - 0.1 ? 1 : 0;
    if (id === 'leds') Object.assign(E, { los: 1 });
    estadoLeds(E, t);
    // leitura LED por LED no tempo da fala
    let alvo = '';
    if (id === 'leds') {
      const ev = [['power', quando(seg, 'power')], ['pon', quando(seg, 'pon')], ['los', quando(seg, 'los')], ['lan', quando(seg, 'lan')]];
      let x = ledX('power') - 0.03;
      ev.forEach(([n, tn], i) => { const fim = i + 1 < ev.length ? ev[i + 1][1] : d + 1; const k = clamp((lt - tn + 0.15) / 0.3) * (1 - clamp((lt - fim + 0.15) / 0.3));
        if (k > 0.5) alvo = n; destaqueLed(n, k, t); x = x + (ledX(n) - x) * ease(clamp((lt - tn + 0.4) / 0.7)); });
      M3._camLeds = { pos: V(x + 0.01, ONU_P.y + 0.07, ONU_P.z + 0.3), alvo: V(x, ONU_P.y + 0.0, ONU_P.z + 0.068) };
    } else destaqueLed('', 0, t);
    // luz no cordão: só quando chega (PON piscando, PON aceso, LAN, resumo e LEDs)
    const temLuz = ['leds', 'pon_pisca', 'pon_aceso', 'lan', 'resumo', 'proximo_ep'].includes(id);
    FLUXO.em(t, temLuz ? 1 : 0, 0.35);
    // power meter: só na cena de medir (o cordão sai da ONU e vai para o aparelho)
    const medindo = id === 'medir' || id === 'faixa';
    PM.g.visible = medindo; CORDAO_PM.visible = medindo; CORDAO_ONU.visible = !medindo;
    FLUXO_PM.em(t, medindo ? 0.8 : 0, 0.3);
    if (medindo) { const tm = id === 'medir' ? quando(seg, 'conector') : 0, k = clamp((lt - tm) / 1.2);
      const v = id === 'medir' && lt < tm ? '--.-' : (-31.8 + (31.8 - 30.6) * ease(k) + 0.1 * Math.sin(t * 3) * (1 - k)).toFixed(1).replace('.', ',');
      PM.desenha(v); }
    // roteador: LED e cabo azul acendem com o LAN
    ROT.h.material.opacity = E.lan ? 0.9 : 0; ROT.cabo.material.emissiveIntensity = id === 'lan' && E.lan ? 0.5 + 0.3 * Math.sin(t * 5) : 0;
    // central: pulso chegando na porta PON, LEDs das portas e o monitor
    if (naCentral) {
      PORTA_LED.forEach(({ led, c, p }, i) => { const alvoP = c === 3 && p === 5; if (alvoP) M3._ledAlvoGlow.material.opacity = id === 'pon_pisca' && Math.sin(t * 13.8) > 0 ? 0.9 : 0; led.material.color.setHex(alvoP && id === 'pon_pisca' ? (Math.sin(t * 13.8) > 0 ? AMBAR : 0x222222) : (Math.floor(t * 5 + hash(i) * 7) % 5 ? VERDE : 0x1a5a32)); });
      const up = (t * 0.5) % 1; M3._pulsoOlt.position.copy(M3._cordaoOlt.getPointAt(up)); M3._pulsoOlt.material.opacity = 0.95;
      NOC.desenha(0, t);
    }
    // macro do conector: sujeira some depois da palavra "limpe"
    if (noMacro) {
      const tl = quando(seg, 'limpe'), kc = clamp((lt - tl + 0.6) / 0.6), sai = clamp((lt - tl - 1.1) / 0.6);
      MAC.caneta.position.set(0, 0, 0.42 + 0.9 * (1 - ease(kc)) + 0.9 * ease(sai)); MAC.caneta.position.z += -0.02 * Math.max(0, Math.sin(clamp((lt - tl) / 0.6) * Math.PI));
      MAC.caneta.position.add(V(0, 0, 0));
      const limpo = lt > tl + 0.45;
      MAC.sujo.forEach(o => { o.visible = !limpo; });
      MAC.et.material.opacity = limpo ? 0 : clamp(lt / 0.5) * (1 - kc);
      MAC.etC.position.set(0, 0.32, 0.55 + 0.9 * (1 - ease(kc))); MAC.etC.material.opacity = kc * (1 - sai);
      MAC.nucleo.material.opacity = limpo ? 0.95 : 0.35 + 0.1 * Math.sin(t * 7);
      MAC.nucleo.scale.setScalar((limpo ? 0.07 : 0.04) * (1 + 0.08 * Math.sin(t * 9)));
    }
    // rótulo da CTO só nas cenas de fora; faísca da fusão lá longe no fim
    M3._etCto.material.opacity = id === 'los_causas' ? 1 : 0;
    FAISCA.material.opacity = id === 'proximo_ep' ? clamp((lt - d * 0.55) / 0.5) * (0.5 + 0.5 * Math.abs(Math.sin(t * 17))) : 0;
    FAISCA.scale.setScalar(4 + 2 * Math.abs(Math.sin(t * 23)));
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes08 = M3;
})();
