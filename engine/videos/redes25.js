/* Cena própria do episódio #25 da série "Redes na Prática" (Loop de rede e STP) — refeita em 10/12 (pedido do
   usuário: nada de roteador no meio do campo, mais qualidade).
   Feita em código (Three.js): uma LOJA EM CORTE vista de cima: sala do servidor no fundo à esquerda (rack aberto
   com o SW-A), a loja na frente (balcão do caixa com o SW-B e o PC do caixa, gôndolas), o escritório à direita
   (rack de parede com o SW-C, duas mesas com PC e a mesa com o switch barato do cliente); a equipe da loja trabalha;
   - os cabos saem das portas e correm pelas canaletas do rodapé; os quadros são envelopes de luz que correm neles;
   - o loop: o cabo amarelo B–C é o cabo a mais; o broadcast dá voltas e se multiplica; na tempestade, dezenas de
     quadros nos dois sentidos, cabos em vermelho, LEDs enlouquecidos e os PCs "sem rede";
   - o PC do caixa mostra a tabela MAC do SW-B pulando de porta;
   - o STP: coroa de raiz no SW-A e um cadeado laranja no cabo B–C; quando o A–B cai, o cadeado abre (reserva);
   - no cliente, o cabo amarelo sai e volta no mesmo switch; tirado o cabo, os LEDs acalmam; na proteção, a porta
     do SW-C para o cliente cai sozinha (escudo laranja).
   Nada de sorteio (só hash), tudo é função do tempo t. */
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
  // ---------------------------------------------------------------- a loja em corte (metros): sala do servidor no fundo à esquerda,
  // loja (caixa) na frente, escritório à direita; cabos pelas canaletas no rodapé, quadros como luzes que correm nos cabos
  const T = 0;
  const P = { A: V(-1.95, 1.02, -1.55), B: V(-1.2, 0.86, 1.05), C: V(1.75, 1.02, -1.55), D: V(1.55, 0.79, 0.75) };
  const NOME = { A: 'SW-A', B: 'SW-B', C: 'SW-C', D: 'cliente' };
  const MON = V(-0.55, 0.8, 1.05);
  const XE = -2.8, XD = 2.8, ZT = -2.0, ZF = 1.9, MURO = 1.15;

  const M3 = { on: false };
  M3.PECAS = ['maquete', 'monitor', 'cliente', 'final'];
  let CASCA, R, S, C, W, H, ST, PORT, GLOW, CENA, PULSOS, TAGS, XIS, TRENS, LEDS = {}, SEG = {}, CANCELA, COROA, CABO_LOOP, MONT, PORTA_D, ESCUDO, CAM = {}, PCT;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene();
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._fundo = []; M3._pcs = [];
    mundo(); sala(); moveis(); Object.keys(P).forEach(estacao); trilhos(); cancela(); coroa(); monitor(); caboLoop(); equipe();
    TRENS = []; for (let i = 0; i < 34; i++) TRENS.push(trem());
    PULSOS = []; for (let i = 0; i < 20; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    TAGS = []; for (let i = 0; i < 6; i++) TAGS.push(etiqueta(760));
    XIS = xis();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 600);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };

  // a loja fica num prédio comercial de verdade, numa quadra da cidade (biblioteca MUNDO): céu, ruas com calçada, casas,
  // prédios, postes com fiação e carros. A fachada fica inteira no começo do gancho e se abre para mostrar a loja por dentro.
  function mundo() {
    const MU = window.MUNDO;
    S.add(MU.ceu('dia')); MU.luzes(S, 'dia', V(0, 0, 0), 22);
    CENA.add(MU.chao(600));
    const b = MU.bairro({ x0: -62.1, x1: 62.1, z0: -75.3, z1: 48.9, quadra: 30, rua: 7, seed: 25, predios: 0.3, ladoPoste: 1, postesOff: 10, livres: [[-17, -16, 17, 3.6]] });
    CENA.add(b); M3._bairro = b;
    CASCA = MU.casca({ x0: XE - 0.12, x1: XD + 0.12, z0: ZT - 0.12, z1: ZF + 0.12, h: 3.0, base: 0.0, cor: 0xd8d2c6, porta: [-1.0, 1.4],
      janelas: { frente: [[1.6, 1.8]], fundo: [[1.5, 1.0]], esq: [[0.6, 1.0]], dir: [[-0.6, 1.0]] } });
    CENA.add(CASCA); CASCA.userData.nome = 'casca';
    // letreiro da loja na fachada
    const lt = tex(512, 96, (q) => { q.fillStyle = '#1d3d6b'; q.fillRect(0, 0, 512, 96); q.fillStyle = '#ffffff'; q.font = 'bold 56px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('LOJA', 256, 52); });
    const let_ = m(new THREE.PlaneGeometry(2.2, 0.42), std(0xffffff, { map: lt }), 0, 2.6, ZF + 0.2, CASCA.userData.partes.paredesG); let_.userData.letreiro = true; M3._letreiro = let_;
    // vizinhos de parede com parede: lojas dos lados e um prédio atrás (rua comercial, nada de lote vazio em volta)
    [[-6.4, 0, 6.4, 7.6, 2], [6.4, 0, 6.4, 7.6, 1], [-12.8, 0, 6.2, 8, 1], [12.8, 0, 6.2, 8, 2]].forEach(([x, z, w, d, and], i) => { const c = MU.casa({ w, d, andares: and, seed: 251 + i }); c.position.set(x, 0, z - 1.6); CENA.add(c); });
    [[0, -9.5, 14, 9, 18], [-13, -10, 10, 10, 26], [13, -10, 10, 10, 12]].forEach(([x, z, w, d, h], i) => { const p = MU.predio({ w, d, h, seed: 255 + i }); p.position.set(x, 0, z); CENA.add(p); });
    [[-3.6, 3.4], [3.6, 3.4]].forEach(([x, z], i) => { const t = MU.arvore(0.55, 250 + i); t.position.set(x, 0, z); CENA.add(t); });
  }
  function sala() {
    [[-1.8, -1.0, 0xcfe0ff], [-1.0, 1.0, 0xffe2b8], [1.6, -0.5, 0xffe8c8]].forEach(([x, z, c]) => { const p = new THREE.PointLight(c, 3.2, 4.2, 1.5); p.position.set(x, 1.9, z); CENA.add(p); });
    // piso: porcelanato na loja e no escritório, vinílico cinza na sala do servidor
    const porc = tex(256, 256, (q) => { q.fillStyle = '#d9d4cc'; q.fillRect(0, 0, 256, 256); q.strokeStyle = '#b8b2a8'; q.lineWidth = 3; q.strokeRect(1, 1, 126, 126); q.strokeRect(129, 1, 126, 126); q.strokeRect(1, 129, 126, 126); q.strokeRect(129, 129, 126, 126); }, [5, 4]);
    m(new THREE.PlaneGeometry(XD - XE, ZF - ZT), std(0xffffff, { map: porc, roughness: 0.6 }), 0, 0, (ZF + ZT) / 2).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(1.75, 1.45), std(0x7a8290, { roughness: 0.85 }), XE + 0.875, 0.003, ZT + 0.725).rotation.x = -Math.PI / 2;
    // base do prédio (laje em corte) e o chão de fora
    m(new THREE.BoxGeometry(XD - XE + 0.2, 0.2, ZF - ZT + 0.2), std(0x4a4f58), 0, -0.1, (ZF + ZT) / 2);
    // paredes em corte (baixas), com vão de porta
    const par = std(0xf2efe9, { roughness: 0.9 }), borda = bas(0x5a6270);
    const parede = (x1, z1, x2, z2) => { const L = Math.hypot(x2 - x1, z2 - z1), g = new THREE.Group(); g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); g.rotation.y = Math.atan2(x2 - x1, z2 - z1) - Math.PI / 2; CENA.add(g);
      m(new THREE.BoxGeometry(L, MURO, 0.08), par, 0, MURO / 2, 0, g); m(new THREE.BoxGeometry(L, 0.012, 0.085), borda, 0, MURO + 0.006, 0, g); };
    parede(XE, ZT, XD, ZT); parede(XE, ZT, XE, ZF); parede(XD, ZT, XD, ZF);
    parede(XE, -0.55, -1.75, -0.55); parede(-1.05, -0.55, -1.05 + 0.0001, -0.55); parede(-1.05, ZT, -1.05, -1.25);   // sala do servidor (porta em -1.25 a -0.55)
    parede(0.55, ZT, 0.55, -0.3); parede(0.55, 0.45, 0.55, 0.55);   // escritório | loja (vão aberto)
    // plaquinhas no chão com o nome de cada ambiente
    [['SERVIDOR', -2.0, -0.85], ['LOJA', -1.0, 1.55], ['ESCRITÓRIO', 1.7, 1.55]].forEach(([txt, x, z]) => { const t = tex(512, 96, (q) => { q.fillStyle = 'rgba(20,26,36,.85)'; q.beginPath(); q.roundRect(4, 4, 504, 88, 40); q.fill(); q.fillStyle = '#e8ecf2'; q.font = 'bold 54px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, 256, 52); });
      m(new THREE.PlaneGeometry(0.8, 0.15), bas(0xffffff, { map: t, transparent: true }), x, 0.006, z).rotation.x = -Math.PI / 2; });
  }
  function pcMesa(x, z, ry, pai) {
    // mesa com monitor (a tela muda: rede normal / sem rede), teclado e cadeira
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry || 0; (pai || CENA).add(g);
    m(RB(0.9, 0.04, 0.5, 0.01), std(0xc8a27a, { roughness: 0.6 }), 0, 0.74, 0, g);
    [[-0.42, -0.22], [0.42, -0.22], [-0.42, 0.22], [0.42, 0.22]].forEach(([a, b]) => m(new THREE.BoxGeometry(0.03, 0.72, 0.03), std(0x2a2d33, { metalness: 0.5 }), a, 0.36, b, g));
    m(new THREE.BoxGeometry(0.03, 0.2, 0.03), std(0x222), 0, 0.86, -0.12, g); const mon = m(RB(0.44, 0.27, 0.025, 0.008), std(0x15171b), 0, 1.03, -0.12, g);
    const scr = m(new THREE.PlaneGeometry(0.41, 0.24), bas(0xffffff, { map: PCT.k.t, toneMapped: false }), 0, 1.03, -0.106, g);
    m(RB(0.34, 0.015, 0.11, 0.004), std(0x2a2d33), 0, 0.768, 0.1, g);
    M3._pcs.push(scr); return g;
  }
  function moveis() {
    PCT = tela(512, 300);
    // sala do servidor: rack aberto com o SW-A e um nobreak; escritório: rack de parede com o SW-C
    const rack = (p, alt) => { const g = new THREE.Group(); g.position.set(p.x, 0, p.z - 0.05); CENA.add(g); const a = std(0x1b1f25, { metalness: 0.5, roughness: 0.4 });
      [-0.24, 0.24].forEach(x => [-0.14, 0.14].forEach(z => m(new THREE.BoxGeometry(0.035, alt, 0.035), a, x, alt / 2, z, g))); m(new THREE.BoxGeometry(0.52, 0.04, 0.32), a, 0, alt, 0, g); m(new THREE.BoxGeometry(0.52, 0.04, 0.32), a, 0, 0.04, 0, g);
      m(RB(0.44, 0.18, 0.26, 0.01), std(0x2a2d33), 0, 0.15, 0, g); m(new THREE.PlaneGeometry(0.1, 0.04), bas(0x3dff9a, { toneMapped: false }), 0.12, 0.17, 0.131, g); return g; };
    rack(P.A, 1.35); rack(P.C, 1.35);
    // loja: balcão do caixa com o SW-B numa prateleira e o PC do caixa; gôndolas com produtos
    const bal = new THREE.Group(); CENA.add(bal); m(RB(1.5, 0.82, 0.5, 0.02), std(0x3a5a8a, { roughness: 0.6 }), -0.9, 0.41, 1.05, bal); m(RB(1.56, 0.04, 0.56, 0.01), std(0xe8e4dc), -0.9, 0.84, 1.05, bal);
    m(RB(0.3, 0.2, 0.25, 0.01), std(0x22252b), -0.2, 0.96, 1.0, bal);   // impressora de cupom
    [[-0.3, -0.2], [0.15, 0.15]].forEach(([x, z], i) => { const g = new THREE.Group(); g.position.set(x, 0, z); CENA.add(g); m(new THREE.BoxGeometry(0.25, 1.1, 0.9), std(0xdedad2), 0, 0.55, 0, g);
      for (let n = 0; n < 4; n++) { m(new THREE.BoxGeometry(0.5, 0.025, 0.9), std(0xbfbab0), 0, 0.15 + n * 0.28, 0, g); for (let k = 0; k < 6; k++) [-1, 1].forEach(sd => m(RB(0.1, 0.16, 0.12, 0.01), std([0xe05a3a, 0x3a8ae0, 0xf0c23a, 0x3ab07a, 0xb05ad0][(n + k + i) % 5], { roughness: 0.5 }), sd * 0.18, 0.245 + n * 0.28, -0.36 + k * 0.145, g)); } });
    // escritório: duas mesas com PC
    pcMesa(1.2, -0.55, 0); pcMesa(2.2, -0.55, 0);
    m(RB(0.9, 0.04, 0.55, 0.01), std(0xc8a27a, { roughness: 0.6 }), 1.55, 0.74, 0.8); [[-0.42, -0.24], [0.42, -0.24], [-0.42, 0.24], [0.42, 0.24]].forEach(([a, b]) => m(new THREE.BoxGeometry(0.03, 0.72, 0.03), std(0x2a2d33), 1.55 + a, 0.36, 0.8 + b));   // mesa do switch do cliente
    // plantas
    [[XE + 0.25, 1.6], [XD - 0.25, -1.75], [0.35, 1.65]].forEach(([x, z]) => { m(new THREE.CylinderGeometry(0.12, 0.09, 0.25, 14), std(0xd8d0c4), x, 0.125, z); for (let f = 0; f < 7; f++) { const fo = m(new THREE.SphereGeometry(0.1, 10, 8), std(0x2f7a3a, { roughness: 0.8 }), x + Math.cos(f) * 0.07, 0.35 + (f % 3) * 0.09, z + Math.sin(f * 2) * 0.07); fo.scale.set(0.7, 1.5, 0.7); } });
  }
  function frontalSw(cli) {
    return tex(512, 96, (q) => { q.fillStyle = cli ? '#e8e8ea' : '#2b3038'; q.fillRect(0, 0, 512, 96); const n = cli ? 5 : 8;
      for (let i = 0; i < n; i++) { const x = 70 + i * (cli ? 70 : 46); q.fillStyle = '#07080a'; q.fillRect(x, 34, 36, 40); q.fillStyle = '#c9a33a'; for (let k = 0; k < 4; k++) q.fillRect(x + 4 + k * 8, 37, 4, 4); }
      q.fillStyle = cli ? '#555' : '#8f98a4'; q.font = 'bold 22px "DejaVu Sans", sans-serif'; q.fillText(cli ? 'switch 5 portas' : '8x GE', 20, 24); });
  }
  function estacao(k) {
    const g = new THREE.Group(); g.position.copy(P[k]); CENA.add(g); g.userData.nome = 'sw' + k;
    const cli = k === 'D', w = cli ? 0.3 : 0.44, h = cli ? 0.05 : 0.075, d = cli ? 0.18 : 0.26;
    m(RB(w, h, d, 0.008), std(cli ? 0xe8e8ea : 0x2a3038, { roughness: 0.45, metalness: cli ? 0 : 0.4 }), 0, h / 2, 0, g);
    m(new THREE.PlaneGeometry(w - 0.01, h - 0.008), std(0xffffff, { map: frontalSw(cli), roughness: 0.5 }), 0, h / 2, d / 2 + 0.001, g);
    const n = cli ? 5 : 8, leds = [];
    for (let i = 0; i < n; i++) { const x = -w / 2 + (70 + i * (cli ? 70 : 46) + 18) / 512 * w; leds.push(m(new THREE.BoxGeometry(0.01, 0.007, 0.004), bas(0x2fd36b, { toneMapped: false }), x, h - 0.012, d / 2 + 0.003, g)); }
    LEDS[k] = leds;
    const t = tex(256, 80, (q) => { q.fillStyle = 'rgba(12,16,24,.92)'; q.beginPath(); q.roundRect(2, 2, 252, 76, 30); q.fill(); q.fillStyle = cli ? '#ffd21a' : '#e8ecf2'; q.font = 'bold 50px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(NOME[k], 128, 44); });
    const pl = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); pl.scale.set(0.56, 0.175, 1); pl.position.set(0, h + 0.18, 0); g.add(pl); (M3._placas = M3._placas || []).push(pl);
    M3._solidos.push(g);
    if (cli) PORTA_D = leds;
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
  function trilhos() {
    // cada cabo: sai da porta, desce até a canaleta branca do rodapé, corre pela canaleta e sobe no outro switch;
    // uma luz por cima do cabo acende na cor da cena
    const yc = 0.07, porta = (k, lado) => P[k].clone().add(V(lado * 0.08, 0.035, k === 'D' ? 0.1 : 0.14));
    const caminhos = {
      AB: [porta('A', -1), V(P.A.x - 0.08, yc, P.A.z + 0.25), V(XE + 0.12, yc, P.A.z + 0.25), V(XE + 0.12, yc, 0.9), V(P.B.x - 0.3, yc, 0.9), V(P.B.x - 0.08, yc, P.B.z - 0.1), porta('B', -1)],
      AC: [porta('A', 1), V(P.A.x + 0.08, 1.12, P.A.z + 0.14), V(P.A.x + 0.08, 1.12, ZT + 0.12), V(P.C.x + 0.08, 1.12, ZT + 0.12), V(P.C.x + 0.08, 1.12, P.C.z + 0.14), porta('C', 1)],
      BC: [porta('B', 1), V(P.B.x + 0.08, yc, P.B.z - 0.3), V(0.5, yc, P.B.z - 0.3), V(0.5, yc, 0.1), V(0.5, yc, P.C.z + 0.35), V(P.C.x - 0.08, yc, P.C.z + 0.35), porta('C', -1)],
      CD: [porta('C', 0), V(P.C.x, yc, P.C.z + 0.25), V(XD - 0.12, yc, P.C.z + 0.25), V(XD - 0.12, yc, P.D.z - 0.35), V(P.D.x - 0.24, 0.76, P.D.z - 0.3), V(P.D.x - 0.24, P.D.y + 0.012, P.D.z - 0.2), V(P.D.x - 0.24, P.D.y + 0.012, P.D.z + 0.2), V(P.D.x - 0.098, P.D.y + 0.03, P.D.z + 0.2), V(P.D.x - 0.098, P.D.y + 0.03, P.D.z + 0.094)],   // o uplink contorna o switch pela esquerda e entra de frente na porta 1 (antes atravessava o switch por trás)
    };
    const cor = { AB: 0x2f6fe0, AC: 0x2f6fe0, BC: 0xffd21a, CD: 0x8e959e };
    Object.keys(caminhos).forEach(n => {
      const c = rota(caminhos[n], 0.06), [a, b] = [n[0], n[1]];
      m(new THREE.TubeGeometry(c, 260, 0.011, 8, false), std(cor[n], { roughness: 0.5 }));
      const luz = m(new THREE.TubeGeometry(c, 260, 0.02, 8, false), bas(0x19c3ff, { toneMapped: false, transparent: true, opacity: 0.0, depthWrite: false }));
      // canaletas brancas nos trechos do rodapé
      const pts = caminhos[n]; for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1]; if (Math.abs(p.y - yc) > 0.01 || Math.abs(q.y - yc) > 0.01) continue; const L = p.distanceTo(q); if (L < 0.2) continue;
        const k = m(new THREE.BoxGeometry(0.07, 0.05, L + 0.07), std(0xf4f4f2, { roughness: 0.5, transparent: true, opacity: 0.55 }), (p.x + q.x) / 2, yc, (p.z + q.z) / 2); k.rotation.y = Math.atan2(q.x - p.x, q.z - p.z); }
      const mid = c.getPointAt(0.5);
      SEG[n] = { luz, mid, a, b, c };
    });
    // o ciclo do loop: A -> B -> C -> A (o quadro dá voltas)
    CAM.ciclo = new THREE.CurvePath(); CAM.ciclo.add(SEG.AB.c); CAM.ciclo.add(SEG.BC.c); CAM.ciclo.add(rota(caminhosInv(caminhos.AC), 0.06));
    function caminhosInv(p) { return p.slice().reverse(); }
  }
  function cancela() {
    // a porta bloqueada pelo STP: um cadeado laranja em cima do cabo B–C (aberto e verde quando vira caminho)
    const g = new THREE.Group(); g.position.copy(SEG.BC.mid).add(V(0, 0.22, 0)); CENA.add(g); g.userData.nome = 'cancela';
    const corpo = m(RB(0.16, 0.13, 0.06, 0.02), std(0xff8a1a, { metalness: 0.5, roughness: 0.35, emissive: 0x3a1a00 }), 0, 0, 0, g);
    m(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 12), bas(0x1a1a1a), 0, -0.01, 0.031, g).rotation.x = Math.PI / 2;
    CANCELA = new THREE.Group(); CANCELA.position.set(0.045, 0.065, 0); g.add(CANCELA);   // a alça gira em volta da perna direita
    const al = m(new THREE.TorusGeometry(0.045, 0.012, 10, 24, Math.PI), std(0xc9ced6, { metalness: 0.8, roughness: 0.25 }), -0.045, 0, 0, CANCELA);
    g.userData.luz = corpo; M3._cancela = g; g.visible = false;
  }
  function coroa() {
    COROA = new THREE.Group(); COROA.position.copy(P.A).add(V(0, 0.42, 0)); CENA.add(COROA); COROA.visible = false;
    const ouro = std(0xffc21a, { metalness: 0.8, roughness: 0.25, emissive: 0x4a3000 });
    m(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 24, 1, true), ouro, 0, 0, 0, COROA);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m(new THREE.ConeGeometry(0.024, 0.07, 8), ouro, Math.cos(a) * 0.095, 0.06, Math.sin(a) * 0.095, COROA); }
    const t = tex(256, 80, (q) => { q.fillStyle = '#ffc21a'; q.font = 'bold 56px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('raiz', 128, 44); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(0.34, 0.1, 1); s.position.set(0, 0.2, 0); COROA.add(s);
  }
  function monitor() {
    // o PC do caixa: o técnico olha a tabela MAC do SW-B nele
    const g = new THREE.Group(); g.position.copy(MON).setY(0.86); g.rotation.y = 0.2; CENA.add(g); g.userData.nome = 'monitor';
    m(new THREE.BoxGeometry(0.16, 0.012, 0.1), std(0x222), 0, 0.006, 0, g); m(new THREE.BoxGeometry(0.03, 0.18, 0.02), std(0x222), 0, 0.09, -0.02, g);
    m(RB(0.46, 0.29, 0.025, 0.01), std(0x15171b), 0, 0.3, 0, g);
    const t = tela(800, 512); MONT = t;
    M3._mon = m(new THREE.PlaneGeometry(0.43, 0.27), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.3, 0.0135, g);
    M3._solidos.push(g);
  }
  function caboLoop() {
    // o cabo amarelo que sai e volta no mesmo switch barato do cliente
    const d = P.D, f = 0.09 + 0.004, y = d.y + 0.03, x1 = -0.3 / 2 + (70 + 1 * 70 + 18) / 512 * 0.3, x2 = -0.3 / 2 + (70 + 3 * 70 + 18) / 512 * 0.3;
    const c = rota([V(d.x + x1, y, d.z + f), V(d.x + x1, y, d.z + f + 0.08), V(d.x + x1, d.y - 0.0 + 0.012, d.z + f + 0.2), V(d.x + x2, d.y + 0.012, d.z + f + 0.2), V(d.x + x2, y, d.z + f + 0.08), V(d.x + x2, y, d.z + f)], 0.05);
    CABO_LOOP = m(new THREE.TubeGeometry(c, 120, 0.008, 8, false), std(0xffd21a, { roughness: 0.5 }));
    ESCUDO = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(256, 256, (q) => { q.fillStyle = '#ff8a1a'; q.beginPath(); q.moveTo(128, 20); q.lineTo(220, 60); q.lineTo(210, 150); q.quadraticCurveTo(190, 210, 128, 240); q.quadraticCurveTo(66, 210, 46, 150); q.lineTo(36, 60); q.closePath(); q.fill(); q.fillStyle = '#fff'; q.font = 'bold 110px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('!', 128, 135); }), transparent: true, depthTest: false }));
    ESCUDO.scale.set(0.2, 0.2, 1); ESCUDO.renderOrder = 21; ESCUDO.visible = false; CENA.add(ESCUDO);
  }
  function equipe() {
    // a equipe da loja: caixa atrás do balcão, duas pessoas no escritório (sentadas nas mesas) e uma cliente na gôndola
    const P0 = [
      { pose: 'em_pe', x: -1.2, z: 1.55, ry: Math.PI, pele: 0xd9a77f, roupa: 0xc0392b, calca: 0x2c3a55, cabelo: 0x3a2618, longo: true, nome: 'caixa' },
      { pose: 'sentado', x: 1.2, z: -0.1, ry: Math.PI, pele: 0x8d5a3c, roupa: 0x4a6fd0, calca: 0x30323a, cabelo: 0x15100c, nome: 'func1' },
      { pose: 'sentado', x: 2.2, z: -0.1, ry: Math.PI, pele: 0xf0c6a0, roupa: 0x2f8f7a, calca: 0x3a3f58, cabelo: 0x6b3d1f, longo: true, nome: 'func2' },
      { pose: 'em_pe', x: -0.05, z: 0.45, ry: -2.2, pele: 0xb07a52, roupa: 0xe0a33a, calca: 0x22252c, cabelo: 0x1a120c, nome: 'cliente_loja' },
    ];
    M3._pessoas = P0.map(o => { const g = pessoa(o); g.position.set(o.x, o.pose === 'sentado' ? 0.0 : 0, o.z); g.rotation.y = o.ry; g.scale.setScalar(0.62); CENA.add(g); return g; });
    // cadeiras de escritório
    [1.2, 2.2].forEach(x => { m(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), std(0x22252b), x, 0.28, -0.1); m(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), std(0x888), x, 0.13, -0.1); });
  }
  function trem() {
    // o quadro: um envelope de luz que corre no cabo
    const g = new THREE.Group(); g.visible = false; CENA.add(g);
    const corpo = m(RB(0.06, 0.04, 0.09, 0.012), std(0x19c3ff, { emissive: 0x0a4a6a, roughness: 0.4 }), 0, 0.02, 0, g);
    const s = glow(0x9ff6ff, 0.22, 0.7); g.add(s); g.userData.brilho = s;
    g.userData.corpo = corpo; return g;
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.3, 0.3, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) { if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n); }
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const LARGO = { pos: V(0, 6.2, 6.2), alvo: V(0, 1.5, -0.3) };
  const DIAG = { pos: V(0, 9.4, 8.4), alvo: V(0, 1.4, -0.7) };     // a loja inteira na metade de baixo, painel em cima
  const TEXTO = { pos: V(0, 10.2, 9.8), alvo: V(0, 0.5, 0.6) };    // a loja inteira entre o título e a legenda
  const CLI = { pos: V(P.D.x + 0.1, P.D.y + 0.72, P.D.z + 0.8), alvo: V(P.D.x, P.D.y + 0.05, P.D.z + 0.08) };
  const MONF = () => { const p = new THREE.Vector3(); M3._mon.getWorldPosition(p); const n = V(Math.sin(0.2), 0, Math.cos(0.2)); return { pos: p.clone().addScaledVector(n, 0.95), alvo: p.clone().add(V(0, 0.15, 0)) }; };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return u < 0.45 ? mistura({ pos: V(5.6, 4.6, 11.5), alvo: V(0, 1.2, 0.4) }, TEXTO, ease(u / 0.45)) : mistura(TEXTO, { pos: V(0.3, 8.8, 8.4), alvo: V(0, 0.5, 0.6) }, ease((u - 0.45) / 0.55));
      case 'o_que': case 'broadcast': case 'ttl': case 'raiz': case 'reserva': case 'resumo': return mistura(DIAG, { pos: V(0.2, 9.2, 8.2), alvo: V(0, 1.4, -0.7) }, s);
      case 'tempestade': return mistura(TEXTO, { pos: V(-0.3, 8.8, 8.4), alvo: V(0, 0.5, 0.6) }, s);
      case 'tabela': return MONF();
      case 'stp': return mistura(TEXTO, { pos: V(0.3, 8.8, 8.4), alvo: V(0, 0.5, 0.6) }, s);
      case 'campo': return mistura(CLI, { pos: V(P.D.x + 0.06, P.D.y + 0.68, P.D.z + 0.74), alvo: V(P.D.x, P.D.y + 0.05, P.D.z + 0.08) }, s);
      case 'protecao': return mistura({ pos: V(1.3, 3.4, 3.9), alvo: V(1.6, 1.75, -1.0) }, { pos: V(1.2, 3.3, 3.7), alvo: V(1.6, 1.75, -1.0) }, s);
      case 'proximo_ep': return mistura(TEXTO, { pos: V(0, 8.8, 8.4), alvo: V(0, 0.5, 0.6) }, s);
      default: return LARGO;
    }
  }

  // ---------------------------------------------------------------- render
  let NT = 0, NR = 0;
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.3 : dy, 0)); }
  function poeTrem(c, u, cor) {
    if (NR >= TRENS.length) return; const g = TRENS[NR++]; u = mod(u, 1); const p = c.getPointAt(u), tg = c.getTangentAt(u);
    g.visible = true; g.position.copy(p); g.lookAt(p.clone().add(tg)); g.userData.corpo.material.color.setHex(cor); g.userData.brilho.material.color.setHex(cor); g.userData.corpo.material.emissive.setHex(cor === 0xff4a3a ? 0x5a0a0a : 0x0a3a5a);
  }
  function luzSeg(n, cor, op) { SEG[n].luz.material.color.setHex(cor); SEG[n].luz.material.opacity = op; }
  function pisca(k, vel, t, fase) { LEDS[k].forEach((l, i) => { const on = hash(Math.floor(t * vel) * 13 + i * 7 + (fase || 0)) > 0.4; l.material.color.setHex(on ? 0x2fd36b : 0x0a2a14); }); }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NT = 0; NR = 0; TRENS.forEach(g => { g.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0; ESCUDO.visible = false;
    const ab = id === 'gancho' ? clamp((lt / d - 0.2) / 0.35) : 1; window.MUNDO.abre(CASCA, ab);   // a loja fechada no começo, aberta no resto
    Object.keys(SEG).forEach(n => luzSeg(n, 0x19c3ff, 0));
    const AZ = 0x19c3ff, VM = 0xff4a3a;
    let vel = 3, stp = false, raiz = false, quebra = false, laco = true, bloqueiaD = false;
    const tempestade = ['gancho', 'tempestade'].includes(id);
    if (tempestade) {
      // a tempestade: dezenas de quadros nos dois sentidos, trilhos em vermelho, LEDs enlouquecidos
      vel = 22; ['AB', 'AC', 'BC'].forEach(n => luzSeg(n, VM, 0.9));
      const N = id === 'gancho' ? 26 : Math.min(30, 6 + Math.floor(lt * 6));
      for (let i = 0; i < N; i++) poeTrem(CAM.ciclo, (i % 2 ? -1 : 1) * lt * 0.45 + hash(i) , VM);
    } else if (id === 'o_que') { luzSeg('BC', 0xffd21a, 0.6 + 0.4 * Math.sin(lt * 5)); poeTrem(CAM.ciclo, lt * 0.18, AZ); tag(SEG.BC.mid, 'o cabo a mais', '#ffd21a', 0.25); }
    else if (id === 'broadcast' || id === 'ttl') {
      // um broadcast entra e volta: as cópias se multiplicam a cada volta
      ['AB', 'AC', 'BC'].forEach(n => luzSeg(n, AZ, 0.5));
      const voltas = Math.floor(lt * 0.42), n = Math.min(12, 1 << Math.min(3, voltas));
      for (let i = 0; i < n; i++) poeTrem(CAM.ciclo, (i % 2 ? -1 : 1) * lt * 0.42 + i * 0.13, AZ);
      if (id === 'ttl') tag(P.A, 'voltas: ' + (voltas + 1) + ' · sem TTL', '#ffb020', 0.55);
      vel = 6 + voltas * 3;
    } else if (id === 'tabela') vel = 18;
    else if (id === 'stp') { vel = 3; ['AB', 'AC', 'BC', 'CD'].forEach((n, i) => { const k = mod(lt * 0.6 + i * 0.25, 1); poeTrem(SEG[n].c, k, 0xb06bff); poeTrem(SEG[n].c, 1 - k, 0xb06bff); }); tag(P.B, 'BPDU', '#b06bff', 0.45); }
    else if (id === 'raiz' || id === 'resumo' || id === 'proximo_ep') { stp = true; raiz = id !== 'proximo_ep'; luzSeg('AB', 0x3dff9a, 0.6); luzSeg('AC', 0x3dff9a, 0.6); ['AB', 'AC'].forEach((n, i) => { poeTrem(SEG[n].c, mod(lt * 0.35 + i * 0.5, 1), AZ); poeTrem(SEG[n].c, 1 - mod(lt * 0.35 + i * 0.2, 1), AZ); }); }
    else if (id === 'reserva') {
      // cai o A–B; a cancela sobe e o caminho passa por C
      quebra = lt > d * 0.3; stp = !quebra; raiz = true;
      luzSeg('AC', 0x3dff9a, 0.6); luzSeg('AB', quebra ? VM : 0x3dff9a, quebra ? 0.9 : 0.6); if (quebra) { luzSeg('BC', 0x3dff9a, 0.6); XIS.material.opacity = 0.95; XIS.position.copy(SEG.AB.mid).add(V(0, 0.25, 0)); }
      const f = mod(lt * 0.3, 1); poeTrem(SEG.AC.c, f, AZ); if (quebra) poeTrem(SEG.BC.c, 1 - f, AZ); else poeTrem(SEG.AB.c, f, AZ);
    } else if (id === 'campo') {
      // o técnico tira o cabo amarelo: os LEDs do cliente param de piscar
      laco = lt < d * 0.55; vel = laco ? 20 : 2;
      if (laco) tag(P.D, 'cabo nas duas pontas', '#ffd21a', 0.26); else tag(P.D, 'rede voltou', '#3dff9a', 0.26);
    } else if (id === 'protecao') {
      // a porta do provedor para o cliente cai sozinha (detecção de loop / BPDU guard)
      stp = true; bloqueiaD = true; luzSeg('CD', 0xff8a1a, 0.9); ESCUDO.visible = true; ESCUDO.position.copy(P.C).add(V(-0.02, 0.45, 0.42));
      const f = mod(lt * 0.5, 1); poeTrem(SEG.CD.c, 1 - Math.min(f, 0.45), VM); tag(P.C, 'porta desligada', '#ff8a1a', 0.68);
      luzSeg('AB', 0x3dff9a, 0.6); luzSeg('AC', 0x3dff9a, 0.6);
    }
    ['A', 'B', 'C'].forEach((k, i) => pisca(k, vel, t, i * 3));
    pisca('D', id === 'campo' ? vel : (tempestade ? 22 : 3), t, 11);
    if (bloqueiaD) LEDS.C[7].material.color.setHex(0xff8a1a);
    M3._cancela.visible = stp || id === 'reserva'; CANCELA.position.y = stp ? 0.065 : 0.1; CANCELA.rotation.y = (stp ? 0 : 1.25); M3._cancela.userData.luz.material.color.setHex(stp ? 0xff8a1a : 0x3dff9a);
    COROA.visible = raiz; COROA.rotation.y = t * 0.8;
    CABO_LOOP.visible = id === 'campo' ? laco : ['gancho', 'tempestade'].includes(id);
    // monitor: a tabela de endereços pulando de porta
    const porta = id === 'tabela' ? (Math.floor(lt * 2.2) % 2 ? 'porta 2' : 'porta 1') : 'porta 1';
    MONT.desenha(id + porta, (q) => { q.fillStyle = '#0d1118'; q.fillRect(0, 0, 800, 512); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 800, 70);
      q.font = 'bold 34px "DejaVu Sans Mono", monospace'; q.fillStyle = '#9fc4ff'; q.fillText('SW-B · tabela MAC', 24, 48);
      q.fillStyle = '#8a929e'; q.fillText('aparelho     porta', 30, 140);
      q.fillStyle = '#e8ecf2'; q.fillText('PC do caixa', 30, 220); q.fillStyle = id === 'tabela' ? (porta === 'porta 2' ? '#ff5a4d' : '#ffb020') : '#3dff9a'; q.fillText(porta, 470, 220);
      q.fillStyle = '#e8ecf2'; q.fillText('impressora', 30, 300); q.fillStyle = '#3dff9a'; q.fillText('porta 3', 470, 300);
      if (id === 'tabela') { q.fillStyle = '#ff5a4d'; q.font = 'bold 36px "DejaVu Sans", sans-serif'; q.fillText('o mesmo aparelho muda de porta', 30, 440); } });
    // PCs da loja: sem rede na tempestade
    const semRede = tempestade || (id === 'campo' && laco);
    PCT.desenha(semRede ? 'x' : 'ok', (q) => { q.fillStyle = semRede ? '#2a0e10' : '#0e2a3a'; q.fillRect(0, 0, 512, 300); q.font = 'bold 44px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillStyle = semRede ? '#ff5a4d' : '#3dff9a'; q.fillText(semRede ? 'sem rede' : 'sistema ok', 256, 165); });
    M3._pessoas.forEach(o => { o.visible = id !== 'tabela'; }); M3._placas.forEach(o => { o.visible = !['campo', 'tabela'].includes(id); });   // plaquinhas gigantes nos closes (prints q1)
    // closes: o resto da sala some
    const close = id === 'tabela' || id === 'campo';
    M3._fundo.forEach(o => { o.visible = !close; });
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes25 = M3;
})();
