/* Cena própria do episódio #30 da série "Redes na Prática" (Checklist da visita técnica) — 10/12, o último da série.
   Feita em código (Three.js), em escala real, juntando tudo: a CASA do #29 em corte, com os vizinhos e a família, e
   a visita técnica passo a passo:
   - na rua, o poste com a CTO (tampa aberta, splitter, conector verde) e a escada encostada; o drop sai da CTO, faz a
     barriga até o mastro da casa, desce, entra pelo rodapé e chega à ONU ao lado do roteador;
   - o técnico (uniforme e boné) vai de passo em passo: na escada para a potência e os conectores, na frente para o
     drop, no aparador para a ONU (PWR e PON fixos, LOS apagado) e o roteador, no quarto para o Wi-Fi (a planta 2D com
     o sinal medido nos cômodos), no PC para o teste (cabo 470, depois Wi-Fi 180, com a cliente olhando), e o celular
     dele vira medidor (−19 dBm em 1490 nm), checklist e câmera do registro;
   - a prancheta do checklist: vazia e carimbada "visita voltou" no gancho, completa no fim.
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
    const cel = V(0, OY - 0.13, 0.27), tecla = !!o.teclado;   // teclado: mãos na mesa, sem celular (operador do NOC)
    [-1, 1].forEach(sx => {
      const om = V(sx * 0.175, OY - 0.02, 0), co = tecla ? V(sx * 0.2, OY - 0.3, 0.12) : V(sx * 0.165, OY - 0.27, 0.11), mao = tecla ? V(sx * 0.13, OY - 0.3, 0.38) : V(sx * 0.055, cel.y - 0.02, cel.z - 0.01);
      m(new THREE.SphereGeometry(0.05, 16, 12), roupa, om.x, om.y, om.z, g);
      membro(om, co, 0.043, roupa, g); membro(co, mao, 0.038, pele, g); m(new THREE.SphereGeometry(0.036, 12, 10), pele, mao.x, mao.y, mao.z, g);
    });
    const tel = new THREE.Group(); tel.position.copy(cel); tel.rotation.x = -0.95; g.add(tel); tel.visible = !tecla;
    m(RB(0.075, 0.15, 0.009, 0.008), std(0x16181d, { metalness: 0.5, roughness: 0.3 }), 0, 0, 0, tel);
    const scr = m(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, toneMapped: false }), 0, 0, 0.0055, tel);
    if (!tecla) { const luz = new THREE.PointLight(0x9fdcff, 0.5, 0.6, 2); luz.position.set(0, 0.05, 0.1); tel.add(luz); }   // a tela acende o rosto
    g.userData.tela = scr; g.userData.cabeca = cb;
    return g;
  }
  // ---------------------------------------------------------------- a casa (metros, escala real): sem telhado e com as paredes cortadas a 1,1 m; vizinhos dos lados
  // planta: sala (frente esquerda), escritório (fundo esquerda), cozinha (frente direita), quarto (fundo direita), banheiro
  const MAXV = 600, PLANO = 500, HM = 2.6;   // paredes internas na altura toda: a casa é inteira, filmada por dentro
  const ROT = V(-0.6, 0, 0.1), PC = V(-2.0, 0, -1.55), CEL = V(2.3, 0, -1.5), TV = V(-2.85, 0, 1.0), CON = V(-2.4, 0, 1.55), BKP = V(1.6, 0, 1.4);
  const POSTE = V(2.6, 0.16, 5.0), GANCHO = V(-0.8, 2.2, 2.44), ONU_P = V(-0.6, 0.85, -0.3), CTO_Y = 5.3;
  // paredes [x1, z1, x2, z2]: externas e internas (com os vãos das portas)
  const PAREDES = [[-3, -2.25, 3, -2.25], [-3, -2.25, -3, 2.25], [3, -2.25, 3, 2.25], [-3, 2.25, -0.45, 2.25], [0.45, 2.25, 3, 2.25],
    [-3, -0.3, -1.9, -0.3], [-1.1, -0.3, 0.2, -0.3], [0.2, -2.25, 0.2, -0.3], [0.2, 1.5, 0.2, 2.25],
    [0.2, 0.6, 1.8, 0.6], [2.4, 0.6, 3, 0.6], [1.0, 0.0, 1.6, 0.0], [2.3, 0.0, 3, 0.0], [1.0, -2.25, 1.0, 0.0], [0.2, -0.8, 0.35, -0.8], [0.85, -0.8, 1.0, -0.8]];
  const COMODOS = [['sala', -1.4, 1.0], ['escritório', -1.4, -1.3], ['cozinha', 1.6, 1.85], ['quarto', 2.0, -1.0], ['banho', 0.6, -1.6]];
  const ITENS = ['potência', 'conectores', 'drop', 'ONU', 'roteador', 'Wi-Fi', 'teste', 'registro'];
  // a ordem das cenas e o passo do checklist que cada uma fecha
  const ORDEM = ['gancho', 'potencia', 'conectores', 'drop', 'onu', 'roteador', 'wifi', 'teste', 'registro', 'orientar', 'resumo', 'fim'];
  // onde o técnico está em cada passo (x, y dos pés, z, rotação) — na escada para a CTO
  const TEC_EM = { gancho: [0.0, 0.16, 4.1, Math.PI], potencia: [2.6, 3.55, 5.95, Math.PI], conectores: [2.6, 3.55, 5.95, Math.PI], drop: [1.6, 0, 3.0, 2.6], onu: [-0.1, 0.1, 0.8, -2.3], roteador: [-0.1, 0.1, 0.8, -2.3], wifi: [1.5, 0.1, -1.0, 0.6], teste: [-2.55, 0.1, -0.95, Math.PI * 0.85], registro: [-0.45, 0.1, 0.35, 0.35], orientar: [0.28, 0.1, 1.35, -Math.PI / 2], resumo: [0.28, 0.1, 1.35, -Math.PI / 2], fim: [0.6, 0.16, 4.3, 0.3] };
  // cenas na PLANTA 2D (vista de cima, com o sinal medido nos cômodos)
  const PLANTA = ['wifi'];

  const M3 = { on: false };
  M3.PECAS = ['casa', 'cto', 'conector', 'drop', 'onu', 'roteador', 'pc', 'celular', 'final'];
  M3.ITENS = ITENS;
  let R, S, C, W, H, ST, PORT, GLOW, CENA, CASA, CASCA, PULSOS, TAGS, XIS, VELO, CABO, RINGS, PLAN, PLANO_M, DROP, LEDS, TEC, CLI, PRAN, TELAS = {}, GENTE = {};
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene();
    CENA = new THREE.Group(); S.add(CENA); CASA = new THREE.Group(); CENA.add(CASA);
    M3._solidos = []; M3._fundo = [];
    mundo(); casa(); paredes(); roteador(); pc(); tv(); console_(); celular(); moradores(); velocimetro(); planta(); poste(); drop(); onu(); tecnico(); prancheta();
    PULSOS = []; for (let i = 0; i < 60; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    RINGS = []; for (let i = 0; i < 4; i++) { const r = m(new THREE.TorusGeometry(1, 0.02, 6, 64), bas(0x19c3ff, { transparent: true, opacity: 0, depthWrite: false }), 0, 0, 0); r.rotation.x = -Math.PI / 2; RINGS.push(r); }
    TAGS = []; for (let i = 0; i < 6; i++) TAGS.push(etiqueta(760));
    XIS = xis();
    CENA.updateMatrixWorld(true);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 600);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- o mundo (biblioteca MUNDO): céu de dia, bairro denso, a casa INTEIRA (telhado, porta, janelas)
  function mundo() {
    const MU = window.MUNDO;
    S.add(MU.ceu('dia')); MU.luzes(S, 'dia', V(0, 0, 2), 24);
    CENA.add(MU.chao(600));
    // ruas em z = 9,1 (a da frente) e a cada 41,4 m; os postes da rua da frente ficam do nosso lado e um deles é o da CTO (x 2,6)
    const b = MU.bairro({ x0: -62.1, x1: 62.1, z0: -73.7, z1: 50.5, quadra: 30, rua: 7, seed: 30, predios: 0.18, ladoPoste: -1, postesOff: -2.3, livres: [[-4.9, -6, 4.9, 3.45]] });
    CENA.add(b); M3._bairro = b;
    CASCA = MU.casca({ x0: -3.1, x1: 3.1, z0: -2.35, z1: 2.35, h: 2.7, base: 0.1, cor: 0xd9e2c3, porta: [0, 0.9],
      janelas: { frente: [[-1.8, 1.2], [2.0, 1.0]], fundo: [[-1.8, 1.0], [2.0, 1.0]], esq: [[1.0, 1.0]], dir: [[-1.0, 1.0]] } });
    CENA.add(CASCA); CASCA.userData.nome = 'casca';
    const cam = m(new THREE.PlaneGeometry(0.9, 1.0), std(0xb0a898, { roughness: 0.95 }), 0, 0.02, 2.9); cam.rotation.x = -Math.PI / 2;
    [[-4.4, -1.2], [4.5, 1.4]].forEach(([x, z], i) => { const t = MU.arvore(0.7, 300 + i); t.position.set(x, 0, z); CENA.add(t); });
    // luz de dentro (a casa é fechada: a luz do dia entra pelas janelas, as lâmpadas acesas completam)
    [[-1.4, 2.5, 1.0], [-1.4, 2.5, -1.3], [2.0, 2.5, -1.0], [1.6, 2.5, 1.6]].forEach(([x, y, z]) => { const l = new THREE.PointLight(0xfff0d8, 3.2, 5.5, 1.6); l.position.set(x, y, z); CENA.add(l); });
  }
  function casa() {
    // a casa do cliente em corte: piso por cômodo, paredes baixas, muro e jardim na frente
    const piso = tex(256, 256, (q) => { q.fillStyle = '#d8c4a0'; q.fillRect(0, 0, 256, 256); q.strokeStyle = 'rgba(120,90,50,.35)'; q.lineWidth = 3; for (let i = 0; i < 8; i++) { q.beginPath(); q.moveTo(0, i * 32); q.lineTo(256, i * 32); q.stroke(); } }, [3, 3]);
    m(new THREE.BoxGeometry(6.2, 0.1, 4.7), std(0xffffff, { map: piso, roughness: 0.7 }), 0, 0.05, 0, CASA);
    m(new THREE.PlaneGeometry(2.0, 1.6), std(0xe8eef2, { roughness: 0.5 }), 2.0, 0.105, 1.43, CASA).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(0.8, 1.45), std(0xd0e0ea, { roughness: 0.4 }), 0.6, 0.105, -1.52, CASA).rotation.x = -Math.PI / 2;
    m(new THREE.BoxGeometry(0.06, 0.7, 6.8), std(0xe8e4dc), -3.4, 0.35, 0.9); m(new THREE.BoxGeometry(0.06, 0.7, 6.8), std(0xe8e4dc), 3.4, 0.35, 0.9);
    m(new THREE.BoxGeometry(2.7, 0.7, 0.06), std(0xe8e4dc), -2.05, 0.35, 3.3); m(new THREE.BoxGeometry(2.7, 0.7, 0.06), std(0xe8e4dc), 2.05, 0.35, 3.3);
    // móveis: sofá, rack da TV, aparador do roteador, mesa do escritório, cama, cozinha (geladeira, balcão), pia do banheiro
    const mv = (w, h, d, c, x, y, z, ry) => { const o = m(RB(w, h, d, 0.04), std(c, { roughness: 0.7 }), x, y, z, CASA); if (ry) o.rotation.y = ry; return o; };
    mv(0.9, 0.45, 2.0, 0x4a6a9a, -1.2, 0.33, 1.0); mv(0.25, 0.4, 2.0, 0x3f5c88, -0.85, 0.75, 1.0);
    mv(0.45, 0.5, 1.6, 0x6a4a2a, -2.7, 0.35, 1.0); mv(0.4, 0.75, 1.0, 0x8a6a4a, -0.6, 0.47, -0.05);
    mv(1.4, 0.05, 0.7, 0xc8a27a, -2.0, 0.76, -1.75); mv(1.4, 0.05, 0.7, 0xc8a27a, -2.0, 0.76, -1.75);
    mv(1.5, 0.45, 2.0, 0xf2f2f2, 2.3, 0.33, -1.2); mv(1.5, 0.2, 0.4, 0x8a5a3a, 2.3, 0.65, -2.1); mv(1.4, 0.06, 1.2, 0x5a8ac0, 2.3, 0.58, -0.9);
    mv(0.7, 1.8, 0.7, 0xd8dde6, 2.6, 0.95, 1.85); mv(1.6, 0.9, 0.6, 0xe8e4dc, 1.2, 0.55, 1.95);
    mv(0.5, 0.8, 0.4, 0xf2f2f2, 0.6, 0.5, -2.0);
    // tapete e plantas
    m(new THREE.PlaneGeometry(1.4, 1.2), std(0xb05a4a, { roughness: 1 }), -1.95, 0.105, 1.0, CASA).rotation.x = -Math.PI / 2;
    [[-2.75, 2.0], [-0.2, -2.0], [2.8, -0.2]].forEach(([x, z]) => { m(new THREE.CylinderGeometry(0.18, 0.14, 0.35, 12), std(0xd8d0c4), x, 0.27, z, CASA); m(new THREE.SphereGeometry(0.28, 12, 10), std(0x3a8a3a), x, 0.65, z, CASA); });
    M3._solidos.push(CASA); CASA.userData.nome = 'casa';
  }
  function paredes() {
    // as paredes são as barreiras do Wi-Fi: cortadas a 1,1 m para a câmera ver dentro, com o topo escuro
    const par = std(0xf4f0e8, { roughness: 0.9 }), topo = bas(0x5a6270);
    PAREDES.forEach(([x1, z1, x2, z2]) => { const L = Math.hypot(x2 - x1, z2 - z1), g = new THREE.Group(); g.position.set((x1 + x2) / 2, 0.1, (z1 + z2) / 2); g.rotation.y = -Math.atan2(z2 - z1, x2 - x1); CASA.add(g);
      m(new THREE.BoxGeometry(L + 0.12, HM, 0.12), par, 0, HM / 2, 0, g); m(new THREE.BoxGeometry(L + 0.12, 0.02, 0.125), topo, 0, HM + 0.01, 0, g); });
  }
  function rotulo(txt, cor, w) { const t = tex(512, 110, (q) => { q.fillStyle = '#0b0f16'; q.beginPath(); q.roundRect(0, 0, 512, 110, 22); q.fill(); q.strokeStyle = cor; q.lineWidth = 6; q.stroke(); q.fillStyle = cor; q.font = 'bold 54px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, 256, 58); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(w || 0.9, (w || 0.9) * 110 / 512, 1); s.renderOrder = 18; CENA.add(s); return s; }
  function roteador() {
    const g = new THREE.Group(); g.position.copy(ROT).setY(0.85); CASA.add(g); g.userData.nome = 'roteador';
    m(RB(0.3, 0.06, 0.2, 0.02), std(0xf2f2f2), 0, 0.03, 0, g);
    [-0.11, 0.11].forEach(x => m(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8), std(0x222), x, 0.14, -0.08, g));
    for (let i = 0; i < 5; i++) m(new THREE.BoxGeometry(0.02, 0.01, 0.008), bas(i < 3 ? 0x3dff9a : 0x19c3ff), -0.08 + i * 0.04, 0.045, 0.101, g);
    M3._rotLbl = rotulo('roteador', '#e8ecf2', 0.8); M3._rotLbl.position.copy(ROT).add(V(0, 1.55, 0));
  }
  function telinha(nome, pai, w, h, x, y, z, rx) { const t = tela(512, 300); const o = m(new THREE.PlaneGeometry(w, h), bas(0xffffff, { map: t.k.t, toneMapped: false }), x, y, z, pai); if (rx) o.rotation.x = rx; TELAS[nome] = t; return o; }
  function pc() {
    const g = new THREE.Group(); g.position.copy(PC); CASA.add(g); g.userData.nome = 'pc';
    m(RB(0.56, 0.34, 0.03, 0.01), std(0x222630), 0, 1.05, -0.3, g); M3._pcTela = telinha('pc', g, 0.52, 0.3, 0, 1.05, -0.284);
    m(new THREE.BoxGeometry(0.06, 0.2, 0.05), std(0x222630), 0, 0.88, -0.32, g); m(RB(0.2, 0.42, 0.42, 0.02), std(0x1a1d22), 0.55, 0.99, -0.2, g);
    m(RB(0.45, 0.02, 0.15, 0.005), std(0x2a2d33), 0, 0.79, -0.02, g);
    // o cabo azul do roteador ao PC, pelo rodapé
    CABO = new THREE.CatmullRomCurve3([ROT.clone().add(V(-0.1, 0.86, -0.05)), ROT.clone().add(V(-0.1, 0.15, -0.3)), V(-0.95, 0.15, -0.42), V(-0.95, 0.15, -0.8), V(-1.6, 0.15, -2.1), V(-1.55, 0.95, -1.95)]);
    m(new THREE.TubeGeometry(CABO, 120, 0.02, 6, false), std(0x19c3ff, { emissive: 0x0a3a5a }), 0, 0, 0, CASA);
  }
  function tv() {
    const g = new THREE.Group(); g.position.copy(TV); g.rotation.y = Math.PI / 2; CASA.add(g); g.userData.nome = 'tv';
    m(RB(1.3, 0.75, 0.05, 0.01), std(0x15171b), 0, 1.25, 0, g); M3._tvTela = telinha('tv', g, 1.24, 0.69, 0, 1.25, 0.027);
  }
  function console_() {
    const g = new THREE.Group(); g.position.copy(CON); g.rotation.y = Math.PI / 2; CASA.add(g); g.userData.nome = 'console';
    m(RB(0.32, 0.08, 0.24, 0.02), std(0xf2f2f2), 0, 0.64, 0, g); m(new THREE.BoxGeometry(0.06, 0.008, 0.005), bas(0x19c3ff), 0.08, 0.66, 0.121, g);
    M3._conTela = telinha('con', g, 0.6, 0.24, 0, 1.0, 0.03);
  }
  function celular() {
    // no quarto, a moradora sentada na cama mede no celular (atrás de duas paredes)
    const p = pessoa({ pose: 'sentado', pele: 0xf0c6a0, roupa: 0x9a5ad0, calca: 0x2c3a55, cabelo: 0x6b3d1f, longo: true, nome: 'quarto' });
    p.position.set(CEL.x, 0.38, CEL.z); CASA.add(p); GENTE.cel = p;
    TELAS.cel = tela(300, 512); p.userData.tela.material = bas(0xffffff, { map: TELAS.cel.k.t, toneMapped: false });
  }
  function moradores() {
    // a família: no sofá vendo TV, no tapete jogando, na cozinha com o celular (backup), no escritório no PC
    const sofa = pessoa({ pose: 'sentado', pele: 0x8d5a3c, roupa: 0xd04a3a, calca: 0x30323a, cabelo: 0x15100c, nome: 'sofa' }); sofa.position.set(-1.25, 0.3, 1.25); sofa.rotation.y = -Math.PI / 2; CASA.add(sofa);
    sofa.userData.tela.parent.visible = false;
    const gamer = pessoa({ pose: 'sentado', teclado: true, pele: 0xd9a77f, roupa: 0x2fa06a, calca: 0x22252c, cabelo: 0x3a2618, nome: 'gamer' }); gamer.position.set(-1.85, 0.12, 1.75); gamer.rotation.y = -Math.PI / 2; gamer.scale.setScalar(0.85); CASA.add(gamer);
    const coz = pessoa({ pose: 'em_pe', pele: 0xb07a52, roupa: 0xe0a33a, calca: 0x2c3a55, cabelo: 0x1a120c, longo: true, nome: 'cozinha' }); coz.position.copy(BKP).setY(0.1); coz.rotation.y = 0.5; CASA.add(coz); GENTE.bkp = coz;
    M3._pessoas = [sofa, gamer, coz, GENTE.cel];
  }
  function velocimetro() {
    // o velocímetro flutua sobre quem está medindo: ponteiro, faixa do plano e o número
    VELO = tela(512, 512);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: VELO.k.t, transparent: true, depthTest: false })); s.scale.set(1.5, 1.5, 1); s.renderOrder = 19; CENA.add(s); M3._velo = s;
  }
  function desenhaVelo(v) {
    VELO.desenha(String(Math.round(v)), (q) => {
      q.clearRect(0, 0, 512, 512); q.fillStyle = 'rgba(10,14,20,.88)'; q.beginPath(); q.arc(256, 256, 250, 0, Math.PI * 2); q.fill();
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (x) => a0 + (a1 - a0) * x / MAXV;
      q.lineWidth = 26; [[0, 200, '#ff4d4d'], [200, 400, '#ffb020'], [400, 600, '#3dff9a']].forEach(([a, b, c]) => { q.strokeStyle = c; q.globalAlpha = 0.4; q.beginPath(); q.arc(256, 256, 205, ang(a), ang(b)); q.stroke(); }); q.globalAlpha = 1;
      for (let x = 0; x <= MAXV; x += 100) { const a = ang(x); q.strokeStyle = '#e8ecf2'; q.lineWidth = 6; q.beginPath(); q.moveTo(256 + Math.cos(a) * 172, 256 + Math.sin(a) * 172); q.lineTo(256 + Math.cos(a) * 218, 256 + Math.sin(a) * 218); q.stroke(); q.fillStyle = '#c8d0da'; q.font = 'bold 30px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(x), 256 + Math.cos(a) * 140, 256 + Math.sin(a) * 140); }
      const ap = ang(PLANO); q.strokeStyle = '#3dff9a'; q.lineWidth = 12; q.beginPath(); q.moveTo(256 + Math.cos(ap) * 222, 256 + Math.sin(ap) * 222); q.lineTo(256 + Math.cos(ap) * 250, 256 + Math.sin(ap) * 250); q.stroke();
      const a = ang(v); q.strokeStyle = '#ff3a3a'; q.lineWidth = 12; q.lineCap = 'round'; q.beginPath(); q.moveTo(256, 256); q.lineTo(256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); q.stroke(); q.fillStyle = '#d8dde6'; q.beginPath(); q.arc(256, 256, 20, 0, Math.PI * 2); q.fill();
      const cor = v < 200 ? '#ff5a4d' : v < 400 ? '#ffb020' : '#3dff9a'; q.fillStyle = cor; q.font = 'bold 92px "DejaVu Sans Mono", monospace'; q.fillText(String(Math.round(v)), 256, 390); q.fillStyle = '#8a929e'; q.font = 'bold 32px "DejaVu Sans", sans-serif'; q.fillText('Mbps', 256, 452);
    });
  }
  // ---------------------------------------------------------------- a planta 2D: vista de cima, paredes, mapa de sinal e as ondas do Wi-Fi bloqueadas pelas paredes
  const PX = 170, PW = 1100, PH = 840, OX = PW / 2, OZ = PH / 2;
  const P2 = (x, z) => [OX + x * PX, OZ + z * PX];
  function cruza(ax, az, bx, bz) { let n = 0; PAREDES.slice(5).forEach(([x1, z1, x2, z2]) => { const d = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1); if (Math.abs(d) < 1e-9) return; const t = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / d, u = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / d; if (t > 0 && t < 1 && u >= 0 && u <= 1) n++; }); return n; }
  M3.paredesNoCaminho = () => cruza(ROT.x, ROT.z, CEL.x, CEL.z);
  function planta() {
    PLAN = tela(PW, PH);
    PLANO_M = m(new THREE.PlaneGeometry(PW / PX, PH / PX), bas(0xffffff, { map: PLAN.k.t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), 0, 2.95, 0); PLANO_M.rotation.x = -Math.PI / 2; PLANO_M.renderOrder = 15;
    // mapa de sinal (fixo): cai com a distância e 45% a cada parede atravessada
    const hm = document.createElement('canvas'); hm.width = PW; hm.height = PH; const q = hm.getContext('2d');
    for (let i = 0; i < 66; i++) for (let k = 0; k < 50; k++) { const x = -3.2 + i * 0.1, z = -2.45 + k * 0.1; if (Math.abs(x) > 3 || Math.abs(z) > 2.25) continue; const d = Math.hypot(x - ROT.x, z - ROT.z), s = Math.max(0, 1 - d / 5.2) * Math.pow(0.55, cruza(ROT.x, ROT.z, x, z));
      q.fillStyle = s > 0.5 ? 'rgba(61,255,154,.42)' : s > 0.25 ? 'rgba(255,190,40,.42)' : 'rgba(255,77,77,.42)'; const [px, pz] = P2(x - 0.05, z - 0.05); q.fillRect(px, pz, PX * 0.1 + 1, PX * 0.1 + 1); }
    PLAN.heat = hm;
  }
  const mostraMed = (t, i) => mod(t, 6) > 0.6 + i * 0.7;   // as medidas aparecem uma a uma, como o técnico andando
  function desenhaPlanta(id, t, v) {
    PLAN.desenha(id + Math.floor(t * 12), (q) => {
      q.fillStyle = '#f4f6fa'; q.fillRect(0, 0, PW, PH); q.drawImage(PLAN.heat, 0, 0);
      // grade de planta
      q.strokeStyle = 'rgba(40,80,140,.12)'; q.lineWidth = 1; for (let x = 0; x < PW; x += PX / 2) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x, PH); q.stroke(); } for (let z = 0; z < PH; z += PX / 2) { q.beginPath(); q.moveTo(0, z); q.lineTo(PW, z); q.stroke(); }
      // ondas do Wi-Fi: cada pedacinho do anel fica mais fraco a cada parede que atravessou
      const [rx, rz] = P2(ROT.x, ROT.z);
      for (let w = 0; w < 4; w++) { const k = mod(t * 0.45 + w / 4, 1), r = 0.3 + k * 4.6; for (let s = 0; s < 120; s++) { const a = s / 120 * Math.PI * 2, x = ROT.x + Math.cos(a) * r, z = ROT.z + Math.sin(a) * r; if (Math.abs(x) > 3.05 || Math.abs(z) > 2.3) continue; const n = cruza(ROT.x, ROT.z, x, z), al = (1 - k) * Math.pow(0.4, n);
        if (al < 0.03) continue; q.strokeStyle = `rgba(25,140,255,${al})`; q.lineWidth = 7; q.beginPath(); q.arc(rx, rz, r * PX, a, a + Math.PI * 2 / 120 + 0.01); q.stroke(); } }
      // paredes (as barreiras)
      q.strokeStyle = '#2a3140'; q.lineCap = 'square'; PAREDES.forEach(([x1, z1, x2, z2], i) => { q.lineWidth = i < 5 ? 22 : 14; const [a, b] = P2(x1, z1), [c, d] = P2(x2, z2); q.beginPath(); q.moveTo(a, b); q.lineTo(c, d); q.stroke(); });
      q.fillStyle = 'rgba(40,50,70,.55)'; q.font = 'bold 30px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; COMODOS.forEach(([n, x, z]) => { const [a, b] = P2(x, z); q.fillText(n, a, b); });
      // aparelhos em destaque
      const ap = (x, z, txt, cor, sub, grande) => { const [a, b] = P2(x, z); q.fillStyle = cor; q.beginPath(); q.arc(a, b, grande ? 26 : 20, 0, Math.PI * 2); q.fill(); q.strokeStyle = '#fff'; q.lineWidth = 5; q.stroke();
        q.font = `bold ${grande ? 40 : 30}px "DejaVu Sans", sans-serif`; const w = q.measureText(txt).width + 30; q.fillStyle = 'rgba(12,16,24,.9)'; q.beginPath(); q.roundRect(a - w / 2, b - 86, w, 52, 18); q.fill(); q.fillStyle = cor; q.fillText(txt, a, b - 48);
        if (sub) { q.font = 'bold 26px "DejaVu Sans", sans-serif'; q.fillStyle = '#2a3140'; q.fillText(sub, a, b + 52); } };
      ap(ROT.x, ROT.z, 'roteador · 2,4 e 5 GHz', '#19c3ff', null, true);
      [[-1.9, 0.6, 'sala −45 dBm', '#1fae5a'], [-1.9, -1.0, 'escritório −55 dBm', '#1fae5a'], [CEL.x - 0.2, CEL.z + 0.5, 'quarto −62 dBm', '#e0901a']].forEach(([x, z, txt, cor], i) => { if (mostraMed(t, i)) ap(x, z, txt, cor); });
      // o cabo do PC na planta
      q.strokeStyle = '#2f7ae0'; q.lineWidth = 6; q.beginPath(); [[ROT.x, ROT.z], [ROT.x - 0.1, ROT.z - 0.3], [-0.95, -0.42], [-0.95, -0.8], [-1.6, -2.1], [PC.x, PC.z]].forEach(([x, z], i) => { const [a, b] = P2(x, z); if (i) q.lineTo(a, b); else q.moveTo(a, b); }); q.stroke();
      q.fillStyle = 'rgba(12,16,24,.85)'; q.beginPath(); q.roundRect(20, 20, 330, 60, 20); q.fill(); q.fillStyle = '#e8ecf2'; q.font = 'bold 32px "DejaVu Sans", sans-serif'; q.textAlign = 'left'; q.fillText('planta · sinal medido', 40, 62);
    });
  }
  // ---------------------------------------------------------------- a visita: poste com a CTO e a escada, o drop até o mastro da casa e dele até a ONU
  function poste() {
    // o poste é o da rede do bairro (MUNDO); aqui entram a CTO do #06 (aberta), a escada e a maleta
    const MU = window.MUNDO;
    const cto = MU.cto({ aberta: true }); cto.position.set(POSTE.x, CTO_Y, POSTE.z + 0.25); CENA.add(cto); M3._cto = cto; cto.userData.nome = 'cto';
    // o cabo da rede desce da cordoalha até a CTO
    MU.tubo([V(POSTE.x + 0.05, MU.ALT.fibra + 0.16, POSTE.z + 0.3), V(POSTE.x + 0.12, 6.3, POSTE.z + 0.34), V(POSTE.x + 0.1, CTO_Y + 0.35, POSTE.z + 0.3)], 0.022, std(0x15171a), 12, CENA);
    // a escada de alumínio: pé na rua, topo encostado no poste acima da CTO
    const L = 6.0, th = Math.atan2(1.55, 5.75), esc = new THREE.Group(); esc.position.set(POSTE.x, 0.02, POSTE.z + 1.7); esc.rotation.x = -th; CENA.add(esc); M3._escada = esc;
    const al = std(0xc8ccd2, { metalness: 0.7, roughness: 0.35 });
    [-0.22, 0.22].forEach(x => m(new THREE.BoxGeometry(0.05, L, 0.07), al, x, L / 2, 0, esc));
    for (let i = 0; i < 19; i++) m(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), al, 0, 0.25 + i * 0.3, 0, esc).rotation.z = Math.PI / 2;
    [-0.22, 0.22].forEach(x => m(new THREE.BoxGeometry(0.08, 0.06, 0.12), std(0x15171a), x, 0.03, 0, esc));
    m(RB(0.5, 0.32, 0.22, 0.03), std(0xc0392b, { roughness: 0.5 }), POSTE.x + 0.75, 0.32, POSTE.z + 0.3);   // a maleta de ferramentas
  }
  function drop() {
    // o drop: sai da CTO, faz a barriga até o gancho de ancoragem na fachada, desce rente à parede, entra e corre no rodapé até a ONU
    m(new THREE.TorusGeometry(0.05, 0.01, 8, 16), std(0x8b8f96, { metalness: 0.8, roughness: 0.3 }), GANCHO.x, GANCHO.y, GANCHO.z + 0.02);
    const c0 = V(POSTE.x - 0.1, CTO_Y - 0.32, POSTE.z + 0.3);
    const ar = window.MUNDO.caten(c0, GANCHO.clone().add(V(0, 0, 0.04)), 0.35, 12);
    // logo abaixo do gancho o drop entra na parede por uma bucha (nada de cabo descendo a fachada até o chão) e desce por dentro, rente à parede
    m(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 14), std(0xe8e8e8, { roughness: 0.5 }), GANCHO.x - 0.05, 1.95, GANCHO.z - 0.03).rotation.x = Math.PI / 2;
    DROP = new THREE.CatmullRomCurve3(ar.concat([V(GANCHO.x - 0.05, 2.02, GANCHO.z + 0.05), V(GANCHO.x - 0.05, 1.95, GANCHO.z + 0.01), V(GANCHO.x - 0.05, 1.95, 2.18), V(GANCHO.x - 0.05, 1.7, 2.17), V(GANCHO.x - 0.05, 0.3, 2.17),
      V(GANCHO.x - 0.05, 0.16, 1.9), V(-0.45, 0.16, 0.6), V(-0.45, 0.16, -0.05), ONU_P.clone().add(V(0.13, 0.0, 0.02))]), false, 'centripetal');
    M3._drop = m(new THREE.TubeGeometry(DROP, 300, 0.014, 8, false), std(0x22252b, { roughness: 0.5 }));
    M3._dropLuz = m(new THREE.TubeGeometry(DROP, 300, 0.035, 8, false), bas(0x3dff9a, { transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  }
  function onu() {
    const g = new THREE.Group(); g.position.copy(ONU_P); g.rotation.y = Math.PI / 2; CASA.add(g); g.userData.nome = 'onu';   // LEDs para o lado da sala (+x)
    m(RB(0.24, 0.045, 0.17, 0.012), std(0xf2f2f2), 0, 0.023, 0, g);
    LEDS = {}; ['PWR', 'PON', 'LOS', 'LAN'].forEach((n, i) => { LEDS[n] = m(new THREE.BoxGeometry(0.018, 0.01, 0.006), bas(0x2fd36b, { toneMapped: false }), -0.07 + i * 0.047, 0.03, 0.086, g); });
    const t = tex(512, 64, (q) => { q.fillStyle = '#f2f2f2'; q.fillRect(0, 0, 512, 64); q.fillStyle = '#4a4f56'; q.font = 'bold 34px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; ['PWR', 'PON', 'LOS', 'LAN'].forEach((n, i) => q.fillText(n, 106 + i * 100, 46)); });
    m(new THREE.PlaneGeometry(0.22, 0.026), bas(0xffffff, { map: t }), 0, 0.012, 0.0862, g);
    M3._onuLbl = rotulo('ONU', '#e8ecf2', 0.55); M3._onuLbl.position.copy(ONU_P).add(V(0, 0.75, -0.1));
  }
  function tecnico() {
    // o técnico: uniforme azul, boné; o celular dele vira medidor, checklist e câmera conforme o passo
    const p = pessoa({ pose: 'em_pe', pele: 0x8d5a3c, roupa: 0x1f5fa8, calca: 0x2a2d38, cabelo: 0x15100c, nome: 'tecnico' }); CENA.add(p); TEC = p;
    const bone = m(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0x1f5fa8), 0, 1.6, 0.0, p); const aba = m(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 16), std(0x1f5fa8), 0, 1.6, 0.1, p); aba.scale.z = 0.8;
    TELAS.tec = tela(300, 512); p.userData.tela.material = bas(0xffffff, { map: TELAS.tec.k.t, toneMapped: false });
    const c = pessoa({ pose: 'em_pe', pele: 0xf0c6a0, roupa: 0xe07a9a, calca: 0x3a3f58, cabelo: 0x3a2618, longo: true, nome: 'cliente' }); c.userData.tela.parent.visible = false; CASA.add(c); CLI = c;
  }
  function prancheta() {
    PRAN = tela(512, 700);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PRAN.k.t, transparent: true, depthTest: false })); s.scale.set(1.6, 2.19, 1); s.renderOrder = 19; CENA.add(s); M3._pran = s;
  }
  function desenhaPrancheta(feitos, voltou) {
    PRAN.desenha(feitos + '|' + voltou, (q) => {
      q.clearRect(0, 0, 512, 700); q.fillStyle = '#c89a5a'; q.beginPath(); q.roundRect(6, 20, 500, 674, 26); q.fill(); q.fillStyle = '#f6f4ee'; q.beginPath(); q.roundRect(26, 60, 460, 616, 14); q.fill();
      q.fillStyle = '#8a929e'; q.beginPath(); q.roundRect(176, 4, 160, 64, 16); q.fill();
      q.fillStyle = '#1a2230'; q.font = 'bold 38px "DejaVu Sans", sans-serif'; q.textAlign = 'left'; q.fillText('checklist', 54, 118);
      ITENS.forEach((n, i) => { const y = 180 + i * 62, ok = i < feitos; q.strokeStyle = '#4a5260'; q.lineWidth = 4; q.strokeRect(54, y - 30, 36, 36);
        if (ok) { q.strokeStyle = '#1fae5a'; q.lineWidth = 9; q.beginPath(); q.moveTo(60, y - 12); q.lineTo(72, y); q.lineTo(96, y - 34); q.stroke(); }
        q.fillStyle = ok ? '#1a2230' : '#7a828e'; q.font = 'bold 32px "DejaVu Sans", sans-serif'; q.fillText((i + 1) + '. ' + n, 110, y); });
      if (voltou) { q.save(); q.translate(256, 420); q.rotate(-0.25); q.strokeStyle = '#e0302a'; q.lineWidth = 10; q.strokeRect(-190, -50, 380, 100); q.fillStyle = '#e0302a'; q.font = 'bold 48px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('VISITA VOLTOU', 0, 18); q.restore(); }
    });
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.3, 0.3, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n);
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const TXT = { pos: V(-6.6, 7.4, 12.8), alvo: V(0.4, 1.2, 2.2) };     // casa, rua e poste entre o título e a legenda
  const DIAG = { pos: V(0.4, 13.0, 14.0), alvo: V(0.3, 4.6, -0.2) };
  const TOPO = { pos: V(0, 19.35, -2.19), alvo: V(0, 2.95, -2.2) };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'potencia': return mistura({ pos: V(5.2, 7.2, 8.9), alvo: V(2.6, 6.6, 5.3) }, { pos: V(5.0, 7.1, 8.6), alvo: V(2.6, 6.6, 5.3) }, s);
      case 'conectores': return mistura({ pos: V(2.8, 5.95, 6.45), alvo: V(2.6, 5.55, 5.3) }, { pos: V(2.78, 5.92, 6.35), alvo: V(2.6, 5.55, 5.3) }, s);
      case 'drop': return mistura({ pos: V(-5.6, 5.6, 11.6), alvo: V(0.9, 3.7, 3.4) }, { pos: V(-5.3, 5.5, 11.2), alvo: V(0.9, 3.7, 3.4) }, s);
      case 'onu': case 'roteador': return mistura({ pos: V(0.55, 1.5, -0.05), alvo: V(-0.6, 1.22, -0.1) }, { pos: V(0.5, 1.48, -0.06), alvo: V(-0.6, 1.22, -0.1) }, s);
      case 'teste': return mistura({ pos: V(-0.3, 1.9, -0.55), alvo: V(-2.1, 1.05, -1.8) }, { pos: V(-0.35, 1.88, -0.6), alvo: V(-2.1, 1.05, -1.8) }, s);
      case 'registro': return mistura({ pos: V(0.0, 1.75, 1.45), alvo: V(-0.45, 1.25, 0.35) }, { pos: V(-0.02, 1.74, 1.4), alvo: V(-0.45, 1.25, 0.35) }, s);
      case 'orientar': return mistura({ pos: V(-0.1, 1.75, -0.12), alvo: V(0.05, 1.15, 1.35) }, { pos: V(-0.1, 1.74, -0.1), alvo: V(0.05, 1.15, 1.35) }, s);
      case 'gancho': case 'fim': return mistura(TXT, { pos: V(-6.2, 7.1, 12.2), alvo: V(0.4, 1.2, 2.2) }, s);
      default: return mistura(DIAG, { pos: V(0.4, 12.6, 13.6), alvo: V(0.3, 4.6, -0.2) }, s);
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.35 : dy, 0)); }
  function tela2(nome, chave, f) { TELAS[nome].desenha(chave, f); }
  function mede(nome, v, cor, sub) { tela2(nome, v + sub + cor, (q) => { q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 512, 300); q.fillStyle = '#8a929e'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(sub || 'download', 256, 70); q.fillStyle = cor; q.font = 'bold 120px "DejaVu Sans Mono", monospace'; q.fillText(String(v), 256, 200); q.fillStyle = '#8a929e'; q.font = 'bold 36px "DejaVu Sans", sans-serif'; q.fillText('Mbps', 256, 266); }); }
  function celTxt(nome, chave, linhas) { TELAS[nome].desenha(chave, (q) => { q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 300, 512); q.textAlign = 'center'; linhas.forEach(([s, cor, tam], i) => { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans", sans-serif`; q.fillText(s, 150, 110 + i * 90); }); }); }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; PULSOS.forEach(p => { p.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0; RINGS.forEach(r => { r.material.opacity = 0; });
    const io = ORDEM.indexOf(id), feitos = Math.max(0, Math.min(8, io - (lt < d * 0.6 ? 1 : 0)));
    // 3D ↔ planta 2D no passo do Wi-Fi
    const antes = io > 0 && PLANTA.includes(ORDEM[io - 1]), naPlanta = PLANTA.includes(id);
    const kp = naPlanta ? (antes ? 1 : ease(clamp(lt / 0.9))) : (antes ? 1 - ease(clamp(lt / 0.9)) : 0);
    PLANO_M.material.opacity = kp; PLANO_M.visible = kp > 0.01;
    if (kp > 0.01) desenhaPlanta(id, t, 0);
    // o técnico vai de passo em passo (na escada para a CTO)
    const te = TEC_EM[id] || TEC_EM.resumo; TEC.position.set(te[0], te[1], te[2]); TEC.rotation.y = te[3];
    const cl = id === 'teste' ? [-1.4, 0.1, -0.7, Math.PI * 1.15] : id === 'orientar' || id === 'resumo' ? [-0.3, 0.1, 1.45, Math.PI / 2] : id === 'registro' ? [1.8, 0.1, 1.6, -2.4] : [-1.6, 0.1, 0.25, 0.5]; CLI.position.set(cl[0], cl[1], cl[2]); CLI.rotation.y = cl[3];
    // o celular do técnico: medidor, checklist ou câmera
    if (id === 'potencia') celTxt('tec', 'pot', [['medidor', '#8a929e', 30], ['1490 nm', '#19c3ff', 34], ['−19', '#3dff9a', 90], ['dBm', '#8a929e', 30]]);
    else if (id === 'registro') celTxt('tec', 'foto' + Math.floor(lt * 1.2), [['fotos', '#8a929e', 30], ['potência ✓', '#3dff9a', 32], [lt > 1.5 ? 'LEDs ✓' : '', '#3dff9a', 32], [lt > 3 ? 'teste ✓' : '', '#3dff9a', 32], [lt > 4 ? 'enviado' : '', '#19c3ff', 32]]);
    else celTxt('tec', 'ck' + feitos, [['checklist', '#8a929e', 30], [feitos + ' de 8', feitos === 8 ? '#3dff9a' : '#ffb020', 64]]);
    // os LEDs da ONU: PWR e PON fixos, LOS apagado, LAN piscando com tráfego
    LEDS.PWR.material.color.setHex(0x2fd36b); LEDS.PON.material.color.setHex(0x2fd36b); LEDS.LOS.material.color.setHex(0x1a1d22); LEDS.LAN.material.color.setHex(Math.sin(t * 12) > 0 ? 0x2fd36b : 0x0a3a1a);
    if (id === 'gancho') { LEDS.LOS.material.color.setHex(Math.sin(t * 6) > 0 ? 0xff3a3a : 0x3a0a0a); LEDS.PON.material.color.setHex(Math.sin(t * 6) > 0 ? 0xffb020 : 0x3a2a0a); }
    // destaques de cada passo
    const VD = 0x3dff9a;
    M3._dropLuz.material.opacity = id === 'drop' ? 0.35 + 0.25 * Math.sin(t * 4) : id === 'potencia' ? 0.25 : 0;
    if (id === 'potencia') { for (let i = 0; i < 10; i++) pulso(DROP.getPointAt(mod(lt * 0.25 + i / 10, 1)), VD, 0.9, 0.12); tag(M3._cto.getWorldPosition(new THREE.Vector3()), '−17 dBm na CTO', '#3dff9a', 0.55); }
    if (id === 'conectores') { const p = M3._cto.getWorldPosition(new THREE.Vector3()); tag(p, 'verde com verde', '#3dff9a', -0.45); pulso(p.clone().add(V(-0.06, 0.07, 0.1)), VD, 0.6 + 0.3 * Math.sin(t * 5), 0.14); }
    if (id === 'drop') { tag(GANCHO, 'bem preso', '#3dff9a', 0.4); tag(V(0.6, 0.4, 2.0), 'sem dobra na entrada', '#3dff9a', 0.6); }
    if (id === 'onu') { tag(ONU_P, 'PON fixo · LOS apagado', '#3dff9a', 0.32); }
    if (id === 'roteador') { tag(ROT.clone().setY(0.85), 'PPPoE conectado', '#3dff9a', 0.4); }
    // teste: primeiro no cabo (PC), depois no Wi-Fi (o celular do quarto), com o velocímetro
    let v = 0, quem = 'pc';
    if (id === 'teste') { const meio = d * 0.5; quem = lt < meio ? 'pc' : 'cel'; const l2 = lt < meio ? lt : lt - meio; v = (quem === 'pc' ? 470 : 180) * ease(clamp(l2 / 1.4)); }
    mede('pc', id === 'teste' ? (quem === 'pc' ? Math.round(v) : 470) : 0, id === 'teste' ? '#3dff9a' : '#3a404a', 'no cabo');
    if (id === 'teste') { for (let i = 0; i < 12; i++) pulso(CABO.getPointAt(mod(lt * 0.6 + i / 12, 1)), 0x19c3ff, 0.9, 0.2); desenhaVelo(v); M3._velo.visible = true; M3._velo.position.copy(PC).add(V(-0.6, 1.9, -0.45)); M3._velo.scale.set(0.42, 0.42, 1); if (quem === 'cel') tag(PC, 'cabo 470 · Wi-Fi ' + Math.round(v), '#ffb020', 1.5); }
    else M3._velo.visible = false;
    tela2('tv', 'off', (q) => { q.fillStyle = '#1a2230'; q.fillRect(0, 0, 512, 300); q.fillStyle = '#e8ecf2'; q.font = 'bold 54px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('novela', 256, 170); });
    M3._conTela.visible = false;
    // a prancheta do checklist: vazia e carimbada no gancho, completa no fim
    const pr = ['gancho', 'orientar', 'fim'].includes(id); M3._pran.visible = pr && kp < 0.5;
    if (pr) { desenhaPrancheta(id === 'gancho' ? 0 : 8, id === 'gancho'); M3._pran.position.set(id === 'orientar' ? 0.12 : -4.2, id === 'orientar' ? 1.25 : 3.6, id === 'orientar' ? 1.2 : 3.2); const ps = id === 'orientar' ? 0.3 : 1.6; M3._pran.scale.set(ps, ps * 700 / 512, 1); }
    M3._escada.visible = ['potencia', 'conectores', 'drop', 'gancho', 'fim'].includes(id);
    M3._rotLbl.visible = kp < 0.5 && id === 'resumo';   // no passo do roteador a etiqueta 'PPPoE conectado' já diz qual é
    M3._onuLbl.visible = id === 'resumo';   // nos passos 4 e 5 a etiqueta do próprio passo já diz qual é (o rótulo grande tampava a ONU)
    const PC_ = CASCA.userData.partes; PC_.telhado.visible = PC_.laje.visible = kp < 0.05;   // só na planta 2D a casa perde o telhado
    const p3 = plano(id, lt, d), cam = kp > 0 ? mistura(p3, TOPO, kp) : p3;
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes30 = M3;
})();
