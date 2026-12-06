/* Cena própria do episódio #11 da série "Redes na Prática" (VLAN na prática) — 05/12.
   Um centro de triagem de quadros, feito em código (Three.js): cada quadro Ethernet é uma caixa de papelão numa
   esteira. Do lado do provedor, seis esteiras access (uma VLAN cada, caixas SEM etiqueta) saem do concentrador
   (VLAN 100, internet), da central de voz (VLAN 200, telefone) e do servidor de vídeo (VLAN 300, TV) e entram no
   SWITCH, uma máquina do tamanho de um galpão com as portas na frente. Do outro lado sai UMA esteira trunk até a OLT:
   ali o braço etiquetador cola em cada caixa a etiqueta 802.1Q com o número da VLAN; a caixa sem etiqueta no trunk é
   a VLAN nativa. O broadcast acende só os trilhos da própria VLAN. À parte, a casa do cliente: ONU e roteador com a
   tela da WAN — VLAN errada (caixas recusadas, sem IP) e depois a certa.
   Tudo é geometria em código e função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, HALL, CASA;
  let CAIXAS_A, CAIXAS_T, BRACO, TRILHOS, TELA, MINI, LUZ_BC, RJ;
  const VLAN = { 100: 0x2f7bff, 200: 0xff8a1e, 300: 0xb06bff }, NATIVA = 0xd9dee6, VERDE = 0x2fd36b, VERMELHO = 0xff3a3a;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || HALL).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 48, r, 10, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  const hex = (c) => '#' + c.toString(16).padStart(6, '0');
  function etiqueta(txt, cor, alt, pai, larg) {
    const L = larg || 512, k = canvasTex(L, 128), g = k.g;
    g.font = 'bold 60px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8,12,18,.82)'; g.beginPath(); g.roundRect(6, 14, L - 12, 100, 50); g.fill();
    g.strokeStyle = cor; g.lineWidth = 5; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, opacity: 0, depthWrite: false, depthTest: false })); s.renderOrder = 20;
    s.scale.set(alt * L / 128, alt, 1); s.userData.asp = L / 128; (pai || HALL).add(s); return s;
  }
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w).startsWith(k)) return Math.max(0, w.s - t0);
    const tx = String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), i = tx.indexOf(k);
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- mapa do galpão (metros)
  const ESTEIRA_Y = 0.9, SW = { x0: -1.8, x1: 1.8, z0: -9.4, z1: 9.4, alt: 3.0 };
  const LANES = [[-7.5, 100], [-4.5, 100], [-1.5, 200], [1.5, 200], [4.5, 300], [7.5, 300]];   // [z, VLAN] das access
  const A_X0 = -22, A_X1 = SW.x0, T_X0 = SW.x1, T_X1 = 24, BRACO_X = 3.2, VEL = 1.6, PASSO_T = 1.6;
  const PREDIOS = [[-6, 100, 'CONCENTRADOR', 'internet'], [0, 200, 'CENTRAL DE VOZ', 'telefone'], [6, 300, 'SERVIDOR DE VÍDEO', 'TV']];
  const CASA_P = V(0, 0, 400);
  // VLAN de cada caixa do trunk (a 7ª de cada ciclo vai sem etiqueta: nativa)
  const vlanT = (k) => { const c = mod(k, 7); return c === 6 ? 0 : [100, 200, 100, 300, 200, 100][c]; };

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['fibra', 'switch', 'quadro', 'porta', 'olt', 'onu', 'roteador', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x070b12); S.fog = new THREE.FogExp2(0x070b12, 0.018);
    HALL = new THREE.Group(); CASA = new THREE.Group(); S.add(HALL, CASA); CASA.position.copy(CASA_P);
    galpao(); maquinaSwitch(); TRILHOS = esteiras(); predios(); oltFim(); BRACO = bracoEtiquetador();
    CAIXAS_A = caixasAccess(); CAIXAS_T = caixasTrunk(); RJ = caboDeRede(); rotulos();
    TELA = casaCliente();
    C = new THREE.PerspectiveCamera(PORT ? 52 : 40, W / H, 0.02, 400);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- galpão
  function galpao() {
    const piso = tex(512, 512, (g) => { g.fillStyle = '#2a2e35'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(255,255,255,${hash(i) * 0.04})`; g.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 2, 2); } g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; for (let x = 0; x <= 512; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(512, x); g.stroke(); } }, [16, 10]);
    m(new THREE.PlaneGeometry(80, 50), std(0xffffff, { map: piso, roughness: 0.55, metalness: 0.1 }), 0, 0, 0).rotation.x = -Math.PI / 2;
    // faixas amarelas de segurança ao lado das esteiras
    const fx = bas(0xc9a53a);
    [-10.6, 10.6].forEach(z => { const f = m(new THREE.PlaneGeometry(52, 0.12), fx, 1, 0.005, z); f.rotation.x = -Math.PI / 2; });
    // paredes e teto escuros com fileiras de luminárias
    const par = std(0x1a2029, { roughness: 0.95 });
    m(new THREE.PlaneGeometry(80, 12), par, 0, 6, -20); const p2 = m(new THREE.PlaneGeometry(50, 12), par, -38, 6, 0); p2.rotation.y = Math.PI / 2;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) m(new THREE.BoxGeometry(5, 0.08, 0.35), bas(0xdfeeff), -28 + i * 11, 9, -10 + j * 10);
    HALL.add(new THREE.HemisphereLight(0xb8cbe8, 0x20232a, 1.25));
    const k = new THREE.DirectionalLight(0xffffff, 1.4); k.position.set(-10, 20, 14); HALL.add(k);
    [[-14, 0], [0, 0], [14, 0]].forEach(([x, z]) => { const l = new THREE.PointLight(0xdfeeff, 40, 26, 1.4); l.position.set(x, 7.5, z); HALL.add(l); });
    M3._solidos = []; M3._moveis = [];
  }
  // a máquina SWITCH: chassi gigante, portas na frente (access) e a porta trunk atrás
  function maquinaSwitch() {
    const g = new THREE.Group(); HALL.add(g); g.userData.nome = 'switch';
    const corpo = std(0x1d2632, { metalness: 0.45, roughness: 0.35 });
    const cx = 0, cy = SW.alt / 2, lz = SW.z1 - SW.z0;
    m(RB(SW.x1 - SW.x0, SW.alt, lz, 0.08), corpo, cx, cy, 0, g);
    m(new THREE.BoxGeometry(SW.x1 - SW.x0 + 0.1, 0.1, lz + 0.1), std(0x10161e), cx, SW.alt + 0.05, 0, g);
    // frente (lado access, -x): uma "porta" para cada esteira, com LED verde em cima
    M3._ledsSw = [];
    LANES.forEach(([z, v]) => {
      m(new THREE.BoxGeometry(0.06, 0.9, 1.3), bas(0x05070a), SW.x0 - 0.01, ESTEIRA_Y + 0.25, z, g);
      [-0.68, 0.68].forEach(dz => m(new THREE.BoxGeometry(0.1, 1.0, 0.08), std(0x9aa3ad, { metalness: 0.7, roughness: 0.3 }), SW.x0 - 0.03, ESTEIRA_Y + 0.25, z + dz, g));
      const led = m(new THREE.BoxGeometry(0.04, 0.12, 0.3), bas(VERDE, { toneMapped: false }), SW.x0 - 0.03, ESTEIRA_Y + 0.95, z, g); M3._ledsSw.push(led);
      const n = m(new THREE.PlaneGeometry(0.9, 0.3), bas(0xffffff, { map: tex(256, 84, (q) => { q.fillStyle = hex(VLAN[v]); q.fillRect(0, 0, 256, 84); q.fillStyle = '#0b0d12'; q.font = 'bold 50px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('VLAN ' + v, 128, 60); }) }), SW.x0 - 0.04, ESTEIRA_Y + 1.3, z, g); n.rotation.y = -Math.PI / 2;
    });
    // trás (lado trunk, +x): uma porta larga
    m(new THREE.BoxGeometry(0.06, 1.0, 2.0), bas(0x05070a), SW.x1 + 0.01, ESTEIRA_Y + 0.3, 0, g);
    const nt = m(new THREE.PlaneGeometry(1.6, 0.36), bas(0xffffff, { map: tex(384, 86, (q) => { q.fillStyle = '#e8ecf2'; q.fillRect(0, 0, 384, 86); q.fillStyle = '#0b0d12'; q.font = 'bold 54px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('TRUNK', 192, 64); }) }), SW.x1 + 0.04, ESTEIRA_Y + 1.25, 0, g); nt.rotation.y = Math.PI / 2;
    // lateral com o nome e a fileira de LEDs (cara de switch de rack)
    const lado = tex(1024, 160, (q) => { q.fillStyle = '#1d2632'; q.fillRect(0, 0, 1024, 160); q.fillStyle = '#d7dde5'; q.font = 'bold 96px "DejaVu Sans", sans-serif'; q.fillText('SWITCH', 40, 118); for (let i = 0; i < 24; i++) { q.fillStyle = '#0a0d12'; q.fillRect(470 + (i % 12) * 44, 30 + Math.floor(i / 12) * 56, 34, 40); q.fillStyle = '#2fd36b'; q.fillRect(474 + (i % 12) * 44, 22 + Math.floor(i / 12) * 56, 10, 6); } });
    m(new THREE.PlaneGeometry(3.4, 0.55), bas(0xffffff, { map: lado }), 0, SW.alt - 0.5, SW.z1 + 0.01, g);
    M3._solidos.push(g);
  }
  function esteira(x0, x1, z, larg, corTrilho, pai) {
    const g = new THREE.Group(); (pai || HALL).add(g);
    const comp = x1 - x0, cx = (x0 + x1) / 2;
    const borr = tex(256, 64, (q) => { q.fillStyle = '#15181d'; q.fillRect(0, 0, 256, 64); q.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < 256; x += 16) q.fillRect(x, 0, 3, 64); }, [comp / 1.2, 1]);
    const lona = m(new THREE.BoxGeometry(comp, 0.06, larg), std(0xffffff, { map: borr, roughness: 0.9 }), cx, ESTEIRA_Y - 0.03, z, g);
    const trilhos = [];
    [-1, 1].forEach(l => { trilhos.push(m(new THREE.BoxGeometry(comp, 0.12, 0.07), std(corTrilho, { emissive: corTrilho, emissiveIntensity: 0.25, metalness: 0.4, roughness: 0.4 }), cx, ESTEIRA_Y + 0.02, z + l * (larg / 2 + 0.04), g)); });
    for (let x = x0 + 0.6; x < x1 - 0.3; x += 2.4) [-1, 1].forEach(l => m(new THREE.BoxGeometry(0.08, ESTEIRA_Y - 0.06, 0.08), std(0x3a4049, { metalness: 0.5 }), x, (ESTEIRA_Y - 0.06) / 2, z + l * (larg / 2 - 0.05), g));
    g.userData.nome = 'esteira'; lona.userData.nome = 'esteira';
    return { g, trilhos, lona };
  }
  function esteiras() {
    const l = LANES.map(([z, v]) => esteira(A_X0, A_X1, z, 1.0, VLAN[v]));
    const t = esteira(T_X0, T_X1, 0, 1.4, NATIVA);
    return { access: l, trunk: t };
  }
  function predios() {
    PREDIOS.forEach(([z, v, nome, serv]) => {
      const g = new THREE.Group(); HALL.add(g);
      m(new THREE.BoxGeometry(4, 5.5, 5.2), std(0x26303c, { roughness: 0.7 }), -24.2, 2.75, z, g);
      m(new THREE.BoxGeometry(0.06, 1.2, 4.6), bas(0x05070a), -22.18, ESTEIRA_Y + 0.3, z, g);
      const pl = tex(768, 240, (q) => { q.fillStyle = '#0d141d'; q.fillRect(0, 0, 768, 240); q.fillStyle = hex(VLAN[v]); q.fillRect(0, 0, 768, 18); q.fillStyle = '#e8ecf2'; q.font = 'bold 72px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(nome, 384, 112); q.fillStyle = hex(VLAN[v]); q.font = 'bold 60px "DejaVu Sans", sans-serif'; q.fillText(serv + ' · VLAN ' + v, 384, 196); });
      const p = m(new THREE.PlaneGeometry(3.9, 1.22), bas(0xffffff, { map: pl }), -22.17, 4.1, z, g); p.rotation.y = Math.PI / 2;
      for (let i = 0; i < 5; i++) m(new THREE.BoxGeometry(0.03, 0.05, 0.2), bas(i % 2 ? VERDE : VLAN[v], { toneMapped: false }), -22.17, 2.3, z - 1.6 + i * 0.8, g);
      g.userData.nome = 'prédio'; M3._solidos.push(g);
    });
  }
  function oltFim() {
    const g = new THREE.Group(); HALL.add(g); g.userData.nome = 'OLT';
    m(new THREE.BoxGeometry(2.2, 3.4, 3.2), std(0x30363f, { metalness: 0.4, roughness: 0.4 }), T_X1 + 1.1, 1.7, 0, g);
    m(new THREE.BoxGeometry(0.06, 1.0, 1.8), bas(0x05070a), T_X1 - 0.01, ESTEIRA_Y + 0.3, 0, g);
    const pl = tex(384, 96, (q) => { q.fillStyle = '#0d141d'; q.fillRect(0, 0, 384, 96); q.fillStyle = '#5fd7ff'; q.font = 'bold 70px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('OLT', 192, 74); });
    const p = m(new THREE.PlaneGeometry(1.6, 0.4), bas(0xffffff, { map: pl }), T_X1 - 0.02, 2.6, 0, g); p.rotation.y = -Math.PI / 2;
    tubo([V(T_X1 + 1.1, 3.4, 0), V(T_X1 + 1.1, 5.5, 0.6), V(T_X1 + 4, 8.5, -2)], 0.06, std(0xf2c230, { emissive: 0x37e6ff, emissiveIntensity: 0.4 }), g, 24);
    M3._solidos.push(g);
  }
  // braço que cola a etiqueta 802.1Q em cada caixa que sai do switch para o trunk
  function bracoEtiquetador() {
    const g = new THREE.Group(); HALL.add(g);
    const met = std(0xc9ced6, { metalness: 0.7, roughness: 0.3 }), am = std(0xf2b630, { roughness: 0.4 });
    [-1, 1].forEach(l => m(new THREE.BoxGeometry(0.14, 2.5, 0.14), am, BRACO_X, 1.25, l * 1.05, g));
    m(new THREE.BoxGeometry(0.2, 0.2, 2.3), am, BRACO_X, 2.5, 0, g);
    const haste = new THREE.Group(); haste.position.set(BRACO_X, 2.4, 0); g.add(haste);
    m(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 12), met, 0, -0.4, 0, haste);
    const cab = m(new THREE.BoxGeometry(0.42, 0.12, 0.42), std(0x2b313a), 0, -0.86, 0, haste);
    const rolo = m(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 20), std(0xf1f2ee), 0.32, 2.62, 0, g); rolo.rotation.x = Math.PI / 2;
    return { g, haste, cab };
  }
  // ---------------------------------------------------------------- caixas (quadros)
  const TAGTEX = {};
  function tagTex(v) {
    if (TAGTEX[v]) return TAGTEX[v];
    return (TAGTEX[v] = tex(256, 128, (q) => { q.fillStyle = hex(VLAN[v] || VERMELHO); q.beginPath(); q.roundRect(4, 4, 248, 120, 18); q.fill(); q.fillStyle = '#ffffff'; q.font = 'bold 30px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('802.1Q', 128, 44); q.font = 'bold 60px "DejaVu Sans", sans-serif'; q.fillText(String(v), 128, 106); }));
  }
  const PAPELAO = (() => { let t = null; return () => t || (t = tex(128, 128, (q) => { q.fillStyle = '#b98a52'; q.fillRect(0, 0, 128, 128); q.fillStyle = '#a07240'; q.fillRect(56, 0, 16, 128); q.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 30; i++) q.fillRect(hash(i) * 128, hash(i + 4) * 128, 20, 1); })); })();
  function caixa(pai) {
    const g = new THREE.Group(); (pai || HALL).add(g);
    const corpo = m(RB(0.52, 0.42, 0.52, 0.03), std(0xffffff, { map: PAPELAO(), roughness: 0.85 }), 0, 0.21, 0, g);
    const topo = m(new THREE.PlaneGeometry(0.42, 0.21), bas(0xffffff, { transparent: true }), 0, 0.425, 0, g); topo.rotation.x = -Math.PI / 2;
    const lado = m(new THREE.PlaneGeometry(0.42, 0.21), bas(0xffffff, { transparent: true }), 0, 0.24, 0.265, g);
    const brilho = glow(0xffffff, 1.2, 0); brilho.position.y = 0.3; g.add(brilho);
    g.userData.nome = 'caixa';
    return { g, corpo, topo, lado, brilho, set(v) { const tem = !!v; topo.visible = lado.visible = tem; if (tem) { topo.material.map = lado.material.map = tagTex(v); topo.material.needsUpdate = lado.material.needsUpdate = true; } } };
  }
  function caixasAccess() { const l = []; LANES.forEach(([z, v], j) => { for (let k = 0; k < 6; k++) { const c = caixa(); c.set(0); M3._moveis.push(c.g); l.push({ c, j, k, z, v }); } }); return l; }
  function caixasTrunk() { const l = []; for (let k = 0; k < 15; k++) { const c = caixa(); M3._moveis.push(c.g); l.push({ c, k }); } return l; }
  function caboDeRede() {   // o "próximo episódio": um cabo de rede azul gigante plugado na porta de gerência
    const g = new THREE.Group(); HALL.add(g);
    const azul = std(0x2f6fe0, { roughness: 0.45 });
    tubo([V(SW.x1 + 0.4, 1.6, 6.2), V(SW.x1 + 2.5, 1.5, 6.6), V(SW.x1 + 4.5, 0.25, 8.4), V(SW.x1 + 9, 0.12, 9.5)], 0.09, azul, g, 40);
    m(new THREE.BoxGeometry(0.42, 0.22, 0.26), std(0xcfe6ff, { transparent: true, opacity: 0.8, roughness: 0.15 }), SW.x1 + 0.22, 1.6, 6.2, g);
    for (let i = 0; i < 8; i++) m(new THREE.BoxGeometry(0.2, 0.012, 0.018), std(0xd4a640, { metalness: 0.9, roughness: 0.25 }), SW.x1 + 0.16, 1.71, 6.2 - 0.105 + i * 0.03, g);
    const trava = m(new THREE.BoxGeometry(0.3, 0.02, 0.1), std(0xcfe6ff, { transparent: true, opacity: 0.8, roughness: 0.15 }), SW.x1 + 0.3, 1.47, 6.2, g); trava.rotation.z = -0.25;
    m(new THREE.BoxGeometry(0.06, 0.3, 0.36), bas(0x05070a), SW.x1 + 0.01, 1.6, 6.2, g);
    return g;
  }
  function rotulos() {
    M3._et = {
      tag: etiqueta('etiqueta 802.1Q · 4 bytes', '#ffffff', 0.11, HALL, 1152),
      nativa: etiqueta('sem etiqueta = VLAN nativa', '#d9dee6', 0.16, HALL, 1152),
      access: etiqueta('access: sem etiqueta', '#2f7bff', 0.3, HALL, 960),
      trunk: etiqueta('trunk: todas, etiquetadas', '#ffffff', 0.3, HALL, 1152),
      bc: etiqueta('broadcast só na VLAN 100', '#2f7bff', 0.9, HALL, 1152),
    };
    M3._et.tag.position.set(BRACO_X + 0.35, 1.5, 0.45); M3._et.access.position.set(-8, 2.3, -7.5); M3._et.trunk.position.set(9, 2.3, 0);
  }

  // ---------------------------------------------------------------- casa do cliente (ONU, roteador e a tela da WAN)
  function casaCliente() {
    const P = CASA;
    P.add(new THREE.HemisphereLight(0xdfe6f5, 0x2a2420, 1.1));
    const ab = new THREE.PointLight(0xffd6a0, 6, 6, 1.6); ab.position.set(0.6, 1.9, 1.2); P.add(ab);
    const fr = new THREE.SpotLight(0xffffff, 10, 5, 0.6, 0.5, 1.3); fr.position.set(-0.4, 2.0, 1.5); fr.target.position.set(0, 0.9, 0); P.add(fr, fr.target);
    m(new THREE.PlaneGeometry(6, 4), std(0x6b4f36, { roughness: 0.7 }), 0, 0, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(6, 3), std(0x2c3442, { roughness: 0.95 }), 0, 1.5, -0.6, P);   // parede escura: o título branco precisa de contraste
    m(RB(1.6, 0.04, 0.6, 0.01), std(0x8a6038, { roughness: 0.55 }), 0, 0.8, -0.28, P);
    // ONU (branca, LEDs) e roteador (preto, antenas) na mesa
    m(RB(0.2, 0.04, 0.14, 0.008), std(0xf1f2ee, { roughness: 0.35 }), -0.42, 0.84, -0.32, P);
    ['POWER', 'PON', 'LOS', 'LAN'].forEach((n, i) => m(new THREE.BoxGeometry(0.008, 0.004, 0.002), bas(n === 'LOS' ? 0x222222 : VERDE, { toneMapped: false }), -0.48 + i * 0.03, 0.85, -0.249, P));
    m(RB(0.26, 0.045, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0.0, 0.843, -0.33, P);
    [-0.1, 0.1].forEach(x => { const a = m(new THREE.CylinderGeometry(0.007, 0.009, 0.16, 8), std(0x15171b), x, 0.95, -0.4, P); a.rotation.z = x * 1.5; });
    tubo([V(-0.32, 0.84, -0.32), V(-0.22, 0.825, -0.3), V(-0.13, 0.84, -0.33)], 0.004, std(0x2f6fe0), P, 12);
    // monitor do notebook do técnico com a configuração da WAN
    const t = canvasTex(1024, 640);
    m(RB(0.62, 0.4, 0.02, 0.01), std(0x101215), 0.5, 1.06, -0.38, P).rotation.x = -0.12;
    const tela = m(new THREE.PlaneGeometry(0.58, 0.36), bas(0xffffff, { map: t.t, toneMapped: false }), 0.5, 1.06, -0.368, P); tela.rotation.x = -0.12;
    m(RB(0.62, 0.02, 0.42, 0.01), std(0x2b2f36), 0.5, 0.83, -0.15, P);
    function desenha(certo, k) {
      const g = t.g; g.fillStyle = '#0b1220'; g.fillRect(0, 0, 1024, 640);
      g.fillStyle = '#1c2a40'; g.fillRect(0, 0, 1024, 80); g.fillStyle = '#9fc4ff'; g.font = 'bold 40px "DejaVu Sans", sans-serif'; g.fillText('Roteador  ·  WAN', 30, 54);
      g.font = 'bold 44px "DejaVu Sans Mono", monospace';
      g.fillStyle = '#9aa7b6'; g.fillText('Modo', 40, 170); g.fillStyle = '#e8ecf2'; g.fillText('PPPoE', 400, 170);
      g.fillStyle = '#9aa7b6'; g.fillText('VLAN ID', 40, 260);
      g.fillStyle = certo ? '#3dff9a' : '#ff5a5a'; g.fillRect(390, 210, 240, 70); g.fillStyle = '#0b0d12'; g.fillText(certo ? '100' : '101', 440, 262);
      g.fillStyle = '#9aa7b6'; g.fillText('PON', 40, 350); g.fillStyle = '#3dff9a'; g.fillText('aceso ●', 400, 350);
      g.fillStyle = '#9aa7b6'; g.fillText('IP', 40, 440);
      g.fillStyle = certo ? '#3dff9a' : '#ff5a5a'; g.fillText(certo ? '100.64.12.37' : 'sem IP', 400, 440);
      g.fillStyle = certo ? 'rgba(61,255,154,.15)' : 'rgba(255,90,90,.15)'; g.fillRect(30, 500, 964, 100);
      g.fillStyle = certo ? '#3dff9a' : '#ff5a5a'; g.font = 'bold 46px "DejaVu Sans", sans-serif';
      g.fillText(certo ? '✓ autenticado · navegando' : '✗ VLAN errada: não autentica', 60, 566);
      t.t.needsUpdate = true;
    }
    // mini esteira saindo do roteador: caixas com a etiqueta do roteador indo para a parede (fibra)
    m(new THREE.BoxGeometry(0.87, 0.008, 0.08), std(0x15181d, { roughness: 0.9 }), -0.315, 0.824, -0.1, P);
    [-1, 1].forEach(l => m(new THREE.BoxGeometry(0.87, 0.016, 0.006), std(0x5a6270, { metalness: 0.4 }), -0.315, 0.828, -0.1 + l * 0.045, P));
    const cx = []; for (let k = 0; k < 4; k++) { const c = caixa(P); c.g.scale.setScalar(0.18); cx.push(c); }
    const lixo = m(new THREE.CylinderGeometry(0.07, 0.06, 0.12, 20, 1, true), std(0x40464f, { side: THREE.DoubleSide }), -0.86, 0.81, -0.1, P);
    const rec = etiqueta('recusado: VLAN 101', '#ff5a5a', 0.035, P, 896); rec.position.set(-0.62, 0.98, -0.05);
    const porta = m(new THREE.BoxGeometry(0.06, 0.08, 0.1), bas(0x333a44, { toneMapped: false }), -0.7, 0.87, -0.1 - 0.12, P);   // tomada da fibra
    MINI = { cx, rec, lixo, porta };
    desenha(false, 0); return { desenha };
  }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const GERAL = { pos: V(-6, 14, 22), alvo: V(0, 0.5, 0) };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': { // rente ao trunk: caixas de três cores passando; recua até ver o switch
        return mistura({ pos: V(14, 1.5, 2.2), alvo: V(6, 1.0, 0) }, { pos: V(12, 4.5, 8), alvo: V(0, 1.2, 0) }, s); }
      case 'o_que': return mistura({ pos: V(-14, 9, 16), alvo: V(-6, 0.8, 0) }, { pos: V(-3, 11, 18), alvo: V(-2, 0.8, 0) }, s);
      case 'tag': {     // o braço colando a etiqueta
        const a = 0.2 * s; return { pos: V(BRACO_X + 1.6 + a, 1.9, 2.2), alvo: V(BRACO_X + 0.3, 1.15, 0) }; }
      case 'ids': return mistura({ pos: V(-16, 7, -12), alvo: V(-10, 0.8, 0) }, { pos: V(-17, 8, 12), alvo: V(-10, 0.8, 0) }, s);
      case 'access': return mistura({ pos: V(-12, 2.6, -11), alvo: V(-6, 1.0, -6) }, { pos: V(-7, 2.4, -11), alvo: V(-3, 1.0, -6) }, s);
      case 'trunk': return mistura({ pos: V(5, 3.0, 5), alvo: V(10, 1.0, 0) }, { pos: V(12, 3.2, 5.5), alvo: V(17, 1.0, 0) }, s);
      case 'nativa': { const x = M3._xNativa || 10; return { pos: V(x + 2.5, 2.2, 3.2), alvo: V(x, 1.1, 0) }; }
      case 'provedor': return mistura({ pos: V(-10, 9, 15), alvo: V(-20, 2, 0) }, { pos: V(-12, 10, -15), alvo: V(-20, 2, 0) }, s);
      case 'erro': { const k = ease(clamp(lt / (d * 0.5)));
        return mistura({ pos: V(0.1, 1.45, 1.5).add(CASA_P), alvo: V(-0.25, 0.86, -0.2).add(CASA_P) }, { pos: V(-0.3, 1.25, 0.95).add(CASA_P), alvo: V(-0.45, 0.86, -0.15).add(CASA_P) }, k); }
      case 'conferir': { const k = ease(clamp(lt / (d * 0.5)));
        return mistura({ pos: V(0.1, 1.3, 1.3).add(CASA_P), alvo: V(0.3, 0.95, -0.3).add(CASA_P) }, { pos: V(0.5, 1.0, 0.85).add(CASA_P), alvo: V(0.5, 0.98, -0.37).add(CASA_P) }, k); }
      case 'broadcast': return mistura({ pos: V(-18, 10, -14), alvo: V(-6, 0.8, -2) }, { pos: V(-20, 11, 4), alvo: V(-6, 0.8, -2) }, s);
      case 'resumo': { const a = -0.6 + 1.0 * s; return { pos: V(26 * Math.sin(a), 14, 26 * Math.cos(a)), alvo: V(0, 0.8, 0) }; }
      case 'proximo_ep': return mistura(GERAL, { pos: V(SW.x1 + 3.2, 2.2, 8.4), alvo: V(SW.x1 + 0.3, 1.55, 6.2) }, s);
      default: return GERAL;
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const naCasa = id === 'erro' || id === 'conferir';
    HALL.visible = !naCasa; CASA.visible = naCasa; S.fog.density = naCasa ? 0 : 0.018;
    Object.values(M3._et).forEach(e => { e.material.opacity = 0; });
    // broadcast: só os trilhos e as caixas da VLAN 100 acendem
    const bc = id === 'broadcast' ? clamp((lt - quando(seg, 'broadcast') + 0.2) / 0.5) : 0, pul = 0.5 + 0.5 * Math.sin(t * 8);
    TRILHOS.access.forEach((e, j) => { const v = LANES[j][1]; e.trilhos.forEach(tr => { tr.material.emissiveIntensity = 0.25 + (v === 100 ? 1.4 * bc * pul : -0.2 * bc); }); });
    TRILHOS.trunk.trilhos.forEach(tr => { tr.material.emissiveIntensity = 0.25; });
    // esteiras access: caixas sem etiqueta indo do prédio ao switch
    const LA = A_X1 - A_X0;
    CAIXAS_A.forEach(({ c, j, k, z, v }) => {
      const x = A_X0 + mod(t * VEL + k * 3.4 + j * 1.13, LA);
      c.g.position.set(x, ESTEIRA_Y, z); c.g.visible = x < A_X1 - 0.3 && x > A_X0 + 0.3;
      c.brilho.material.color.setHex(VLAN[v]); c.brilho.material.opacity = v === 100 ? 0.8 * bc * pul : 0;
    });
    // trunk: caixa sai do switch, ganha a etiqueta embaixo do braço e segue até a OLT
    const LT = T_X1 - T_X0, nT = Math.floor((t * VEL) / PASSO_T);
    let perto = 9, xNat = null;
    CAIXAS_T.forEach((o, i) => {
      const kk = nT - i, x = T_X0 + (t * VEL - kk * PASSO_T);
      const v = vlanT(kk), vis = x > T_X0 + 0.4 && x < T_X1 - 0.3;
      o.c.g.visible = vis; o.c.g.position.set(x, ESTEIRA_Y, 0);
      o.c.set(x > BRACO_X ? v : 0);
      o.c.brilho.material.color.setHex(v ? VLAN[v] : NATIVA);
      o.c.brilho.material.opacity = (id === 'broadcast' && v === 100 ? 0.8 * bc * pul : 0) + (id === 'nativa' && !v ? 0.5 + 0.3 * Math.sin(t * 6) : 0);
      perto = Math.min(perto, Math.abs(x - BRACO_X));
      if (!v && vis && x > 6 && x < 18 && xNat == null) xNat = x;
    });
    M3._xNativa = xNat != null ? xNat : (M3._xNativa || 10);
    BRACO.haste.position.y = 2.4 - 0.14 * Math.max(0, 1 - perto / 0.35);   // a cabeça encosta no topo da caixa (1,32 m), não entra
    M3._ledsSw.forEach((l, i) => { l.material.color.setHex(Math.floor(t * 5 + hash(i) * 7) % 4 ? VERDE : 0x0f3a1f); });
    // rótulos
    const ap = (e, t0) => { e.material.opacity = clamp((lt - t0) / 0.5); };
    // tag, nativa e broadcast são cenas de diagrama: o rótulo 3D ficava escondido atrás do painel (ou cortado na borda)
    // access/trunk: a câmera passeia e o rótulo no mundo saía cortado da tela; fica preso logo abaixo do título
    const fixo = id === 'access' ? M3._et.access : id === 'trunk' ? M3._et.trunk : null;
    if (fixo) ap(fixo, 0.4);
    // casa do cliente: VLAN errada (caixas 101 recusadas) e depois a certa
    if (naCasa) {
      const certo = id === 'conferir' && lt > quando(seg, 'confira') + 0.6;
      TELA.desenha(certo, 0);
      MINI.cx.forEach((c, k) => { const u = mod(t * 0.35 + k * 0.25, 1), x = 0.05 - u * 0.85;
        c.set(certo ? 100 : 101);
        let y = 0.83; if (!certo && x < -0.74) y -= ((-0.74 - x) / 0.1) * 0.1;   // recusada: cai no cesto
        c.g.position.set(x, Math.max(0.75, y), -0.1); c.g.visible = certo ? x > -0.7 : x > -0.84; });
      MINI.porta.material.color.setHex(certo ? VERDE : 0x333a44);
      MINI.rec.material.opacity = certo ? 0 : clamp((lt - 0.8) / 0.5);
    }
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    if (fixo) {   // 4,5% da altura da tela, a 8% acima do centro (abaixo do título, longe da legenda)
      if (fixo.parent !== S) S.add(fixo);
      C.updateMatrixWorld(); const dist = 6, hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.045 * hv;
      fixo.position.copy(C.localToWorld(V(0, 0.08 * hv, -dist))); fixo.scale.set(a * fixo.userData.asp, a, 1);
    }
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes11 = M3;
})();
