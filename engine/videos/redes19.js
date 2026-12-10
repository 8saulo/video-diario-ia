/* Cena própria do episódio #19 da série "Redes na Prática" (Wi-Fi 2,4 GHz ou 5 GHz) — 10/12.
   Feita em código (Three.js): a PLANTA DO APARTAMENTO em corte, vista de cima como maquete (o #14 foi o escritório,
   o #15 a sala, o #16 o globo, o #17 a rota de luz, o #18 o quarto gamer):
   - paredes baixas em corte separando sala (na frente), cozinha, escritório e quarto (no fundo); o roteador fica na
     estante da sala; do lado de fora, o apartamento do vizinho com o roteador dele;
   - duas cúpulas de cobertura saem do roteador: 2,4 GHz (âmbar, grande) e 5 GHz (ciano, menor);
   - o celular num suporte mostra as duas redes com barras e velocidade; perto do roteador o 5 ganha, no quarto (três
     paredes depois) o 2,4 chega melhor; cada parede atravessada acende onde o sinal passa;
   - micro-ondas na cozinha e roteador do vizinho soltam ondas âmbar: a faixa de 2,4 lotada;
   - lâmpada e câmera inteligentes só falam 2,4; no escritório, o notebook faz o teste de velocidade nas duas faixas.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, CEL, CELT, NBT, DOMO24, DOMO5, ANEIS, ET, LINHAS, FUROS, LAMP;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, CIANO = 0x19c3ff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7, metalness: 0.02 }, o || {}));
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

  // ---------------------------------------------------------------- planta (metros); a sala fica na frente (+z), o quarto no fundo (-z)
  const MURO = 0.7, ESP = 0.08, XE = -2.2, XD = 2.2, ZF = 4.0, ZT = -4.0;
  // paredes [x1, z1, x2, z2]; os vãos de porta ficam de fora
  const PAREDES = [
    [XE, ZT, XE, ZF], [XD, ZT, XD, ZF], [XE, ZT, XD, ZT],
    [XE, 0.5, -1.2, 0.5], [-0.4, 0.5, 0.6, 0.5], [1.4, 0.5, XD, 0.5],          // sala | cozinha e escritório
    [0, -1.5, 0, 0.5],                                                         // cozinha | escritório
    [XE, -1.5, -1.6, -1.5], [-0.9, -1.5, XD, -1.5],                           // cozinha/escritório | quarto
  ];
  const RT = V(-1.85, 0.62, 1.1);                  // roteador na estante da sala
  const PERTO = V(-0.2, 0.42, 2.4), LONGE = V(1.5, 0.62, -3.2);   // celular no suporte: mesa de centro / criado-mudo
  const MICRO = V(-1.75, 0.9, -1.15), NB = V(1.35, 0.75, -0.75), VIZ = V(3.4, 0.5, -2.6);
  const LAMPADA = V(-1.75, 0.95, -3.55), CAMERA = V(2.12, 0.62, 3.2);

  const M3 = { on: false };
  M3.PECAS = ['casa', 'parede', 'roteador', 'pc', 'final'];
  M3.PAREDES = PAREDES;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x0b1018); S.fog = new THREE.Fog(0x0b1018, 14, 30);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._longe = [];
    planta(); moveis(); moradores(); roteador(); vizinho(); CEL = celular(); NBT = notebook();
    DOMO24 = domo(6.2, AMBAR); DOMO5 = domo(3.3, CIANO);
    ANEIS = []; for (let i = 0; i < 18; i++) { const a = m(new THREE.RingGeometry(0.96, 1, 64), bas(0xffffff, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); a.rotation.x = -Math.PI / 2; a.visible = false; ANEIS.push(a); }
    FUROS = []; for (let i = 0; i < 4; i++) { const s = glow(VERMELHO, 0.5, 0); s.visible = false; CENA.add(s); FUROS.push(s); }
    LINHAS = {}; [['lamp', LAMPADA], ['cam', CAMERA], ['cel', PERTO]].forEach(([k, p]) => { LINHAS[k] = linha(RT.clone().add(V(0, 0.12, 0)), p.clone().add(V(0, 0.05, 0))); });
    ET = { rt: etiqueta(900), perto: etiqueta(760), longe: etiqueta(760) };
    CENA.updateMatrixWorld(true);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 60);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  function planta() {
    CENA.add(new THREE.HemisphereLight(0xe6eeff, 0x30343c, 1.25));
    const k = new THREE.DirectionalLight(0xffffff, 1.3); k.position.set(3, 8, 5); CENA.add(k);
    // piso de madeira só dentro do apartamento; em volta, o terreno escuro
    const mad = tex(512, 512, (q) => { q.fillStyle = '#9a7a58'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 16; i++) { q.fillStyle = `rgba(60,40,20,${0.08 + hash(i) * 0.1})`; q.fillRect(0, i * 32, 512, 30); q.fillStyle = 'rgba(40,25,10,.35)'; q.fillRect(hash(i + 9) * 512, i * 32, 3, 32); } }, [3, 6]);
    m(new THREE.PlaneGeometry(XD - XE, ZF - ZT), std(0xffffff, { map: mad }), (XE + XD) / 2, 0, (ZF + ZT) / 2).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(30, 30), std(0x151a22, { roughness: 1 }), 0, -0.01, 0).rotation.x = -Math.PI / 2;
    // azulejo na cozinha
    const az = tex(256, 256, (q) => { q.fillStyle = '#d9dde2'; q.fillRect(0, 0, 256, 256); q.strokeStyle = '#a9b0b8'; q.lineWidth = 3; for (let i = 0; i <= 4; i++) { q.beginPath(); q.moveTo(i * 64, 0); q.lineTo(i * 64, 256); q.stroke(); q.beginPath(); q.moveTo(0, i * 64); q.lineTo(256, i * 64); q.stroke(); } }, [4, 4]);
    m(new THREE.PlaneGeometry(2.2, 2.0), std(0xffffff, { map: az }), -1.1, 0.002, -0.5).rotation.x = -Math.PI / 2;
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'paredes';
    const mat = std(0xeae6df, { roughness: 0.9 }), corte = bas(0x3a3f48);
    PAREDES.forEach(([x1, z1, x2, z2]) => {
      const L = Math.hypot(x2 - x1, z2 - z1), cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, vert = Math.abs(x2 - x1) < 1e-6;
      // a horizontal passa por cima da quina; a vertical para na face dela (nas duas inteiras os topos se sobrepunham e piscavam)
      const w = vert ? ESP : L + ESP, d = vert ? Math.max(ESP, L - ESP - 0.002) : ESP;
      m(new THREE.BoxGeometry(w, MURO, d), mat, cx, MURO / 2, cz, g);
      m(new THREE.BoxGeometry(w, 0.01, d), corte, cx, MURO + 0.005, cz, g);   // topo do corte escuro (maquete)
    });
    M3._solidos.push(g);
  }
  function caixa(nome, w, h, d, cor, x, z, y0) { const g = new THREE.Group(); CENA.add(g); g.userData.nome = nome; m(RB(w, h, d, 0.02), std(cor), x, (y0 || 0) + h / 2, z, g); M3._solidos.push(g); return g; }
  function moveis() {
    // sala: sofá, mesa de centro, estante com o roteador, TV
    const so = caixa('sofa', 1.7, 0.42, 0.8, 0x4a6a8a, 0.6, 3.45); m(RB(1.7, 0.4, 0.2, 0.04), std(0x4a6a8a), 0.6, 0.62, 3.75, so);
    caixa('mesa_centro', 0.9, 0.4, 0.5, 0x6a4a32, -0.2, 2.4);
    caixa('estante', 0.4, 0.58, 1.2, 0x5a4636, -1.95, 1.4);
    const tv = caixa('tv', 0.06, 0.55, 1.0, 0x111216, XD - 0.07, 2.2, 0.45); m(new THREE.PlaneGeometry(0.95, 0.5), bas(0x1d3a5a), XD - 0.105, 0.725, 2.2, tv).rotation.y = -Math.PI / 2;
    // cozinha: bancada com micro-ondas e geladeira
    caixa('bancada', 0.6, 0.86, 1.6, 0xd8d3c8, -1.86, -0.6);
    const mi = caixa('micro', 0.45, 0.28, 0.34, 0x2a2d33, MICRO.x, MICRO.z, 0.86); m(new THREE.PlaneGeometry(0.28, 0.2), bas(0x101214), MICRO.x + 0.226, 1.0, MICRO.z, mi).rotation.y = Math.PI / 2;
    caixa('geladeira', 0.7, 1.4, 0.65, 0xc9ccd1, -0.5, -1.1);
    // escritório: mesa e cadeira
    caixa('mesa_esc', 1.1, 0.74, 0.6, 0x3a3f48, 1.35, -0.85);
    caixa('cadeira', 0.45, 0.45, 0.45, 0x202328, 1.35, -0.25);
    // quarto: cama, criado-mudo com lâmpada inteligente, criado-mudo do celular
    const ca = caixa('cama', 1.5, 0.45, 2.0, 0xe4e1ea, 0.0, -2.94); m(RB(1.5, 0.05, 1.2, 0.02), std(0x6a5ab0), 0.0, 0.47, -2.49, ca);
    caixa('criado_e', 0.45, 0.5, 0.4, 0x6a4a32, -1.75, -3.55);
    caixa('criado_d', 0.45, 0.5, 0.4, 0x6a4a32, LONGE.x, LONGE.z - 0.05);
    LAMP = m(new THREE.SphereGeometry(0.1, 20, 14), bas(0xfff2c0, { toneMapped: false }), LAMPADA.x, LAMPADA.y - 0.25, LAMPADA.z);
    LAMP.userData.base = m(new THREE.CylinderGeometry(0.05, 0.08, 0.18, 16), std(0xdedede), LAMPADA.x, 0.59, LAMPADA.z);
    // câmera inteligente na parede da sala
    const cm = new THREE.Group(); CENA.add(cm); cm.position.copy(CAMERA); cm.userData.nome = 'camera';
    m(new THREE.SphereGeometry(0.06, 16, 12), std(0xf2f2f2), -0.02, 0, 0, cm); m(new THREE.CircleGeometry(0.025, 16), bas(0x111111), -0.075, 0, 0, cm).rotation.y = -Math.PI / 2;
    M3._solidos.push(cm);
  }
  // ---------------------------------------------------------------- pessoas (10/12, pedido do usuário: bonecos bonitos)
  // figura estilizada de ilustração: proporções reais, formas lisas (cápsulas e torno), cabelo com volume, roupa em
  // duas cores, sem rosto desenhado (nada de olho/boca que fique medonho); segura o celular com as duas mãos e a tela
  // acende o rosto. pose: 'em_pe' ou 'sentado'. Medidas em metros (1,68 m em pé).
  function membro(a, b, r, mat, pai) {
    const d = b.clone().sub(a), L = d.length(), o = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, L), 6, 14), mat);
    o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); pai.add(o); return o;
  }
  function pessoa(o) {
    o = Object.assign({ pose: 'em_pe', pele: 0xc99a74, roupa: 0x3d6fb6, calca: 0x2b3140, cabelo: 0x2a1c14, tenis: 0xf1f1f1, longo: false, olha: 1 }, o || {});
    const g = new THREE.Group(); g.userData.nome = o.nome || 'pessoa';
    const pele = std(o.pele, { roughness: 0.55 }), roupa = std(o.roupa, { roughness: 0.7 }), calca = std(o.calca, { roughness: 0.75 }), cab = std(o.cabelo, { roughness: 0.5 }), ten = std(o.tenis, { roughness: 0.5 });
    const sent = o.pose === 'sentado', QY = sent ? 0.47 : 0.9;   // altura do quadril
    // pernas
    [-1, 1].forEach(sx => {
      const x = sx * 0.085;
      if (sent) { membro(V(x, QY, 0), V(x, QY + 0.02, 0.42), 0.068, calca, g); membro(V(x, QY + 0.02, 0.42), V(x, 0.1, 0.46), 0.058, calca, g); m(RB(0.11, 0.07, 0.24, 0.03), ten, x, 0.035, 0.5, g); }
      else { membro(V(x, QY, 0), V(x * 1.05, 0.48, 0.01), 0.07, calca, g); membro(V(x * 1.05, 0.48, 0.01), V(x * 1.1, 0.1, 0), 0.058, calca, g); m(RB(0.11, 0.07, 0.25, 0.03), ten, x * 1.1, 0.035, 0.05, g); }
    });
    // quadril e tronco (torno: cintura fina, peito, ombros arredondados)
    const qd = m(new THREE.SphereGeometry(0.15, 24, 16), calca, 0, QY + 0.02, 0, g); qd.scale.set(1.15, 0.6, 0.8);
    const perfil = [[0.0, 0], [0.15, 0.0], [0.145, 0.12], [0.16, 0.3], [0.175, 0.42], [0.15, 0.5], [0.06, 0.54], [0.0, 0.545]].map(([r, y]) => new THREE.Vector2(r, y));
    const tr = m(new THREE.LatheGeometry(perfil, 32), roupa, 0, QY + 0.02, 0, g); tr.scale.z = 0.68;
    const OY = QY + 0.5;   // altura dos ombros
    membro(V(0, OY, 0), V(0, OY + 0.1, 0.01), 0.045, pele, g);   // pescoço
    // cabeça inclinada para o celular, cabelo com volume (calota + franja ou rabo)
    const cb = new THREE.Group(); cb.position.set(0, OY + 0.19, 0.02); cb.rotation.x = 0.38 * o.olha; g.add(cb);
    const cr = m(new THREE.SphereGeometry(0.1, 28, 20), pele, 0, 0, 0, cb); cr.scale.set(0.92, 1.12, 1.0);
    [-1, 1].forEach(sx => m(new THREE.SphereGeometry(0.022, 10, 8), pele, sx * 0.092, -0.005, 0.0, cb));   // orelhas
    const ca = m(new THREE.SphereGeometry(0.108, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), cab, 0, 0.012, -0.008, cb); ca.scale.set(0.98, 1.12, 1.05); ca.rotation.x = -0.35;
    if (o.longo) { membro(V(0, 0.02, -0.08), V(0, -0.2, -0.1), 0.055, cab, cb); m(new THREE.SphereGeometry(0.06, 16, 12), cab, 0, 0.0, -0.09, cb); }
    // braços dobrados, mãos juntas segurando o celular na frente do peito
    const cel = V(0, OY - 0.13, 0.27);
    [-1, 1].forEach(sx => {
      const om = V(sx * 0.175, OY - 0.02, 0), co = V(sx * 0.165, OY - 0.27, 0.11), mao = V(sx * 0.055, cel.y - 0.02, cel.z - 0.01);
      m(new THREE.SphereGeometry(0.05, 16, 12), roupa, om.x, om.y, om.z, g);
      membro(om, co, 0.043, roupa, g); membro(co, mao, 0.038, pele, g); m(new THREE.SphereGeometry(0.036, 12, 10), pele, mao.x, mao.y, mao.z, g);
    });
    const tel = new THREE.Group(); tel.position.copy(cel); tel.rotation.x = -0.95; g.add(tel);
    m(RB(0.075, 0.15, 0.009, 0.008), std(0x16181d, { metalness: 0.5, roughness: 0.3 }), 0, 0, 0, tel);
    const scr = m(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, toneMapped: false }), 0, 0, 0.0055, tel);
    const luz = new THREE.PointLight(0x9fdcff, 0.5, 0.6, 2); luz.position.set(0, 0.05, 0.1); tel.add(luz);   // a tela acende o rosto
    g.userData.tela = scr; g.userData.cabeca = cb;
    return g;
  }
  function moradores() {
    // três moradores com o celular na mão: no sofá (perto do roteador), na cozinha e na cama (longe, três paredes)
    const P = [
      { pose: 'sentado', x: 0.25, z: 3.3, ry: Math.PI, pele: 0xd9a77f, roupa: 0x2f8f7a, calca: 0x2c3a55, cabelo: 0x3a2618, nome: 'morador_sofa' },
      { pose: 'em_pe', x: -1.05, z: -0.1, ry: 0.35, pele: 0x8d5a3c, roupa: 0xe0a33a, calca: 0x30323a, cabelo: 0x15100c, longo: true, nome: 'moradora_cozinha' },
      { pose: 'sentado', x: 0.62, z: -2.35, ry: Math.PI / 2, pele: 0xf0c6a0, roupa: 0xc4566e, calca: 0x3a3f58, cabelo: 0x6b3d1f, longo: true, nome: 'moradora_quarto', y: 0.0 },
    ];
    M3._pessoas = P.map(o => { const g = pessoa(o); g.position.set(o.x, o.y || 0, o.z); g.rotation.y = o.ry; CENA.add(g); return g; });
  }
  function roteador() {
    const r = new THREE.Group(); CENA.add(r); r.position.copy(RT); r.userData.nome = 'roteador';
    m(RB(0.26, 0.05, 0.17, 0.01), std(0xf0f0f2, { roughness: 0.4 }), 0, 0.025, 0, r);
    [-0.1, -0.035, 0.035, 0.1].forEach((x, i) => { const a = m(new THREE.CylinderGeometry(0.007, 0.009, 0.2, 10), std(0xf0f0f2), x, 0.15, -0.07, r); a.rotation.z = (i - 1.5) * 0.12; });
    for (let i = 0; i < 4; i++) m(new THREE.BoxGeometry(0.006, 0.004, 0.003), bas(VERDE, { toneMapped: false }), -0.06 + i * 0.04, 0.035, 0.086, r);
    r.rotation.y = Math.PI / 2;   // frente virada para a sala (+x)
    M3._solidos.push(r);
  }
  function vizinho() {
    // apartamento do vizinho, só o piso e o roteador (contorno), do outro lado da parede da direita
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'vizinho';
    m(new THREE.PlaneGeometry(2.4, 3.0), std(0x3a3f48, { roughness: 1 }), 3.6, 0.003, -2.5, g).rotation.x = -Math.PI / 2;
    m(RB(0.5, 0.5, 0.4, 0.02), std(0x4a4f58), VIZ.x, 0.25, VIZ.z, g);
    m(RB(0.24, 0.045, 0.16, 0.01), std(0x15171b), VIZ.x, 0.523, VIZ.z, g);
    [-0.08, 0.08].forEach(x => m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(0x15171b), VIZ.x + x, 0.63, VIZ.z - 0.06, g));
    M3._solidos.push(g);
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans", sans-serif`; q.fillText(txt, x, y); }
  function barras(q, x, y, n, cor) { for (let i = 0; i < 4; i++) { q.fillStyle = i < n ? cor : '#2a3140'; q.fillRect(x + i * 26, y - 14 - i * 14, 18, 14 + i * 14); } }
  function celular() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'celular';
    m(new THREE.CylinderGeometry(0.05, 0.06, 0.015, 20), std(0x202328), 0, 0.0075, 0, g);   // suporte
    m(new THREE.BoxGeometry(0.015, 0.06, 0.015), std(0x202328), 0, 0.04, -0.01, g);
    const corpo = new THREE.Group(); corpo.position.set(0, 0.145, 0); corpo.rotation.x = -0.18; g.add(corpo);
    m(RB(0.08, 0.165, 0.009, 0.01), std(0x15171b, { roughness: 0.3, metalness: 0.4 }), 0, 0, 0, corpo);
    const t = tela(360, 740);
    M3._celTela = m(new THREE.PlaneGeometry(0.074, 0.152), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0, 0.0047, corpo);
    CELT = function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0d1118'; q.fillRect(0, 0, 360, 740); linhaMono(q, 'Wi-Fi', 24, 70, '#e8ecf2', 44);
        const lin = (y, nome, b, v, cor, ativo) => { q.fillStyle = ativo ? 'rgba(25,195,255,.14)' : 'rgba(255,255,255,.04)'; q.beginPath(); q.roundRect(14, y - 70, 332, 170, 20); q.fill();
          linhaMono(q, nome, 30, y - 20, ativo ? '#19c3ff' : '#c9d2df', 30); barras(q, 32, y + 70, b, cor); linhaMono(q, v, 160, y + 60, cor, 34); };
        if (modo === 'escolha') { lin(220, 'CasaWiFi 5G', 4, '?', '#19c3ff', false); lin(440, 'CasaWiFi 2.4', 4, '?', '#ffb020', false); linhaMono(q, 'Qual conectar?', 40, 650, '#ffb020', 36); }
        else if (modo === 'perto') { lin(220, 'CasaWiFi 5G', 4, '620 Mb/s', '#3dff9a', true); lin(440, 'CasaWiFi 2.4', 4, '110 Mb/s', '#ffb020', false); linhaMono(q, 'perto: 5 GHz', 40, 650, '#3dff9a', 36); }
        else if (modo === 'longe') { lin(220, 'CasaWiFi 5G', 1, '25 Mb/s', '#ff5a4d', false); lin(440, 'CasaWiFi 2.4', 3, '85 Mb/s', '#3dff9a', true); linhaMono(q, 'longe: 2,4 GHz', 40, 650, '#3dff9a', 36); }
        else if (modo === 'medida') { linhaMono(q, 'Medição', 24, 150, '#9aa7b6', 30);
          [['sala', '5G  -42 dBm', '#3dff9a'], ['escritório', '5G  -63 dBm', '#ffb020'], ['quarto', '2.4  -58 dBm', '#3dff9a']].forEach(([a, b, c], i) => { linhaMono(q, a, 30, 240 + i * 150, '#e8ecf2', 32); linhaMono(q, b, 30, 290 + i * 150, c, 32); }); }
      });
    };
    M3._moveis.push(g);   // só móvel: como sólido também, o CRIVO via o suporte e o corpo do próprio celular se atravessando
    return g;
  }
  function notebook() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(NB); g.rotation.y = Math.PI; g.userData.nome = 'notebook';   // tela virada para a porta (+z)
    g.rotation.y = 0;
    m(RB(0.34, 0.016, 0.23, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, g);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.115); tp.rotation.x = -0.18; g.add(tp);
    m(RB(0.34, 0.22, 0.008, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.11, 0, tp);
    const t = tela(1024, 640);
    M3._nbTela = m(new THREE.PlaneGeometry(0.316, 0.198), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.112, 0.0058, tp);
    M3._solidos.push(g);
    return function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0d1118'; q.fillRect(0, 0, 1024, 640); linhaMono(q, 'Teste de velocidade · mesmo lugar', 30, 70, '#9aa7b6', 34);
        const bar = (y, nome, v, max, cor, on) => { linhaMono(q, nome, 30, y, '#e8ecf2', 40); q.fillStyle = '#222a36'; q.fillRect(30, y + 30, 960, 60); if (on) { q.fillStyle = cor; q.fillRect(30, y + 30, 960 * v / max, 60); linhaMono(q, v + ' Mb/s', 700, y, cor, 46); } };
        bar(200, '5 GHz', 610, 700, '#19c3ff', modo !== 'vazio'); bar(420, '2,4 GHz', 95, 700, '#ffb020', modo === 'ambas');
      });
    };
  }
  function domo(r, cor) {
    const g = new THREE.Group(); g.position.set(RT.x, 0.02, RT.z); CENA.add(g);
    m(new THREE.SphereGeometry(r, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2), bas(cor, { transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 0, 0, 0, g);
    m(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), bas(cor, { wireframe: true, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }), 0, 0, 0, g);
    const borda = m(new THREE.RingGeometry(r - 0.04, r, 96), bas(cor, { transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false }), 0, 0.01, 0, g); borda.rotation.x = -Math.PI / 2;
    g.visible = false; return g;
  }
  function linha(a, b) {
    const meio = a.clone().lerp(b, 0.5).add(V(0, 0.9, 0)), c = new THREE.QuadraticBezierCurve3(a, meio, b);
    const o = m(new THREE.TubeGeometry(c, 60, 0.012, 6, false), bas(0xffffff, { transparent: true, opacity: 0.9, toneMapped: false })); o.visible = false; o.userData.c = c; return o;
  }
  // paredes cruzadas pela linha reta roteador -> ponto (no plano xz)
  function cruzamentos(p) {
    const out = [], ax = RT.x, az = RT.z, bx = p.x, bz = p.z;
    PAREDES.forEach(([x1, z1, x2, z2]) => {
      const d = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1); if (Math.abs(d) < 1e-9) return;
      const u = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / d, v = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / d;
      if (u > 0 && u < 1 && v >= 0 && v <= 1) out.push({ u, p: V(ax + u * (bx - ax), MURO * 0.6, az + u * (bz - az)) });
    });
    return out.sort((a, b) => a.u - b.u);
  }
  M3.cruzamentos = cruzamentos;
  M3.auditoria = function () {
    // móveis não podem atravessar paredes nem uns aos outros (caixas no mundo, encostar não conta)
    CENA.updateMatrixWorld(true);
    const parede = M3._solidos.find(o => o.userData.nome === 'paredes'), out = { movel_x_parede: [], movel_x_movel: [], paredes_ate_o_quarto: cruzamentos(LONGE).length };
    const cx = M3._solidos.filter(o => o !== parede && o.userData.nome !== 'vizinho').map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    parede.children.forEach(k => { const b = new THREE.Box3().setFromObject(k); cx.forEach(c => { if (c.b.intersectsBox(b) && !out.movel_x_parede.includes(c.n)) out.movel_x_parede.push(c.n); }); });
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) if (cx[a].b.intersectsBox(cx[b].b)) out.movel_x_movel.push(cx[a].n + ' x ' + cx[b].n);
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const PLANTA = { pos: V(0.4, 10.5, 7.8), alvo: V(0, 0, -0.7) };          // a planta inteira, de cima e de frente
  const BAIXA = { pos: V(2.8, 4.2, 5.2), alvo: V(-0.6, 0.4, 0.2) };
  const COZINHA = { pos: V(0.6, 6.2, 2.4), alvo: V(-1.1, 1.5, -1.3) };   // alvo alto: paredes brancas descem e saem de trás do título (prints 5)   // o micro-ondas por cima da geladeira (prints 1: o plano ia parar no quarto)
  const QUARTO = { pos: V(-0.4, 3.4, 0.6), alvo: V(0.6, 0.4, -3.0) };
  function frente(obj, dist, dy, sobe) { const p = new THREE.Vector3(); obj.getWorldPosition(p); const n = V(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion())).normalize(); return { pos: p.clone().addScaledVector(n, dist).add(V(0, (dy || 0) + (sobe || 0), 0)), alvo: p.clone().add(V(0, sobe || 0, 0)) }; }
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return frente(M3._celTela, 0.56 - 0.04 * s, 0, -0.012);   // tela abaixo do título (prints 1: o título cobria o topo da tela)
      case 'alcance': return mistura(BAIXA, PLANTA, s);
      case 'velocidade': return mistura(PLANTA, BAIXA, s);
      case 'paredes': return mistura(PLANTA, { pos: V(1.4, 8.5, 5.2), alvo: V(0, 0, -1.2) }, s);
      case 'lotado': return mistura(COZINHA, { pos: V(1.2, 6.6, 2.0), alvo: V(-0.4, 1.5, -1.6) }, s);
      case 'canais': return mistura({ pos: V(1.4, 3.6, 1.0), alvo: V(0.6, 0.5, -2.0) }, PLANTA, s);
      case 'regra': return mistura(PLANTA, { pos: V(0.2, 9.5, 6.6), alvo: V(0, 0, -0.9) }, s);
      case 'aparelhos': return mistura(PLANTA, BAIXA, s * 0.6);
      case 'mesmo_nome': return mistura(BAIXA, PLANTA, s);
      case 'dica': return frente(M3._celTela, 0.58 - 0.04 * s, 0, -0.012);
      case 'teste': return mistura(QUARTO, PLANTA, s);
      case 'resumo': return mistura(PLANTA, BAIXA, s * 0.5);
      case 'proximo_ep': return mistura(BAIXA, PLANTA, s);
      default: return PLANTA;
    }
  }

  // ---------------------------------------------------------------- render
  let NA = 0;
  function onda(c, t0, cor, rmax, P, n) { for (let k = 0; k < n; k++) { if (NA >= ANEIS.length) return; const f = mod(t0 / P + k / n, 1), a = ANEIS[NA++]; a.visible = true; a.position.set(c.x, 0.03, c.z); const r = 0.1 + f * rmax; a.scale.set(r, r, 1); a.material.color.setHex(cor); a.material.opacity = 0.75 * (1 - f); } }
  function poeCel(p, modo) { CEL.position.copy(p); CEL.position.y = p.y - 0.0; CEL.rotation.y = Math.atan2(PLANTA.pos.x - p.x, PLANTA.pos.z - p.z) * 0 + (p.z < 0 ? 0.3 : 0.2); CELT(modo); }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NA = 0; ANEIS.forEach(a => { a.visible = false; }); FUROS.forEach(f => { f.visible = false; });
    Object.values(LINHAS).forEach(l => { l.visible = false; }); Object.values(ET).forEach(e => { e.material.opacity = 0; });
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    const OK = '#3dff9a', AM = '#ffb020', AZ = '#19c3ff';
    let d24 = 0, d5 = 0, celP = PERTO, celM = 'perto', nb = 'vazio';
    const cresce = (t0) => ease(clamp((lt - t0) / 1.4));
    if (id === 'gancho') { celM = 'escolha'; }
    else if (id === 'alcance') { d24 = cresce(0.3); onda(RT, t, AMBAR, 5.5, 2.2, 3); }
    else if (id === 'velocidade') { d24 = 1; d5 = cresce(0.3); onda(RT, t, CIANO, 3, 1.4, 3); }
    else if (id === 'paredes') {
      // o celular sai da sala e vai para o quarto; cada parede atravessada acende
      d24 = 1; d5 = 1; const tl = quando(seg, 'paredes'), k = ease(clamp((lt - tl + 1.2) / 1.6));
      celP = PERTO.clone().lerp(LONGE, k); celM = k > 0.5 ? 'longe' : 'perto';
      if (k > 0.9) cruzamentos(LONGE).forEach((c, i) => { const f = FUROS[i]; if (!f) return; f.visible = true; f.position.copy(c.p); f.material.opacity = 0.9; f.scale.setScalar(0.55); });
    } else if (id === 'lotado' || id === 'canais') {
      d24 = id === 'canais' ? 1 : 0; d5 = id === 'canais' ? 1 : 0;
      onda(MICRO, t, AMBAR, 2.4, 1.2, 3); onda(VIZ, t + 0.4, AMBAR, 3.2, 1.6, 3); onda(RT, t + 0.8, AMBAR, 3.2, 1.6, 3);
      celP = LONGE; celM = 'longe';
    } else if (id === 'regra') {
      d24 = 1; d5 = 1; celP = LONGE; celM = 'longe';
      ap(ET.perto, quando(seg, 'perto'), 'perto: 5 GHz', AZ);   // a de longe batia no título (prints 1); o título já diz
    } else if (id === 'aparelhos') {
      d24 = 1; celP = LONGE; celM = 'longe';
      [LINHAS.lamp, LINHAS.cam].forEach(l => { l.visible = true; l.material.color.setHex(AMBAR); });
    } else if (id === 'mesmo_nome') {
      d24 = 1; d5 = 1; LINHAS.cel.visible = true; LINHAS.cel.material.color.setHex(CIANO); LINHAS.lamp.visible = true; LINHAS.lamp.material.color.setHex(AMBAR);
    } else if (id === 'dica') { celM = 'medida'; }
    else if (id === 'teste') { nb = lt > quando(seg, 'duas') ? 'ambas' : 'um'; celP = LONGE; celM = 'longe'; }
    else if (id === 'resumo' || id === 'proximo_ep') { d24 = 1; d5 = 1; onda(RT, t, CIANO, 3, 1.6, 2); }
    DOMO24.visible = d24 > 0.01; DOMO24.scale.setScalar(Math.max(0.01, d24));
    DOMO5.visible = d5 > 0.01; DOMO5.scale.setScalar(Math.max(0.01, d5));
    poeCel(celP, celM); NBT(nb);
    LAMP.material.color.setHex(0.5 + 0.5 * Math.sin(t * 2) > 0.2 ? 0xfff2c0 : 0xb8a870);
    ET.rt.position.copy(RT.clone().add(V(0, 0.75, 0))); ET.perto.position.copy(PERTO.clone().add(V(0, 0.6, 0))); ET.longe.position.copy(LONGE.clone().add(V(0, 0.6, 0)));
    // no close do celular, só ele e a mesa de centro: paredes e geladeira brancas brigavam com o título (prints 1)
    const close = id === 'gancho' || id === 'dica';
    M3._solidos.forEach(o => { if (!['celular', 'mesa_centro'].includes(o.userData.nome)) o.visible = !close; }); LAMP.visible = !close; LAMP.userData.base.visible = !close;
    CENA.updateMatrixWorld(true);
    M3._pessoas.forEach(p => { p.visible = !['gancho', 'dica'].includes(id); });   // no close da tela do celular a moradora da cozinha tapava o quadro (prints q2)
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    if (close) { DOMO24.visible = false; DOMO5.visible = false; }
    Object.values(ET).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.034 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes19 = M3;
})();
