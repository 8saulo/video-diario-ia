/* Cena própria do episódio #29 da série "Redes na Prática" (Teste de velocidade correto) — refeita em 10/12 (pedido
   do usuário: a casa com as pessoas, as barreiras e tudo o que o roteiro diz, com vizinhos dos lados mas a casa em
   foco, alternando 3D e a planta 2D com as ondas se espalhando e sendo bloqueadas, aparelhos em destaque).
   Feita em código (Three.js), em escala real:
   - a CASA do cliente em corte (sem telhado, paredes a 1,1 m): sala com sofá, TV e console, escritório com o PC no
     cabo azul até o roteador, cozinha, banheiro e o quarto lá no fundo, atrás de três paredes; a família: um no sofá,
     um jogando, uma na cozinha com o celular (backup), um no PC e a moradora no quarto medindo no celular;
   - os vizinhos dos lados (casas com telhado e muro), a rua com carro e árvores; o armário do provedor na esquina
     (servidor perto) e o prédio lá no fundo (servidor longe);
   - o velocímetro flutua sobre quem mede: o ponteiro sobe do zero até a leitura (80 no gancho, 470 no cabo, 94 na
     porta de 100, ...), com a marca do plano de 500; as telas do PC e do celular mostram o número;
   - a PLANTA 2D (wifi, uso, comparar, resumo): vista de cima, mapa de sinal, ondas do Wi-Fi que enfraquecem a cada
     parede atravessada, aparelhos em destaque (no "uso", TV, console e backup puxando banda; no teste prometido,
     cabo 470 e Wi-Fi 180 lado a lado).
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
  const MAXV = 600, PLANO = 500, HM = 1.1;
  const ROT = V(-0.6, 0, 0.1), PC = V(-2.0, 0, -1.55), CEL = V(2.3, 0, -1.5), TV = V(-2.85, 0, 1.0), CON = V(-2.4, 0, 1.55), BKP = V(1.6, 0, 1.4);
  const SERV_PERTO = V(-4.4, 0, 4.3), SERV_LONGE = V(-2.5, 0, -15);
  // paredes [x1, z1, x2, z2]: externas e internas (com os vãos das portas)
  const PAREDES = [[-3, -2.25, 3, -2.25], [-3, -2.25, -3, 2.25], [3, -2.25, 3, 2.25], [-3, 2.25, -0.45, 2.25], [0.45, 2.25, 3, 2.25],
    [-3, -0.3, -1.9, -0.3], [-1.1, -0.3, 0.2, -0.3], [0.2, -2.25, 0.2, -0.3], [0.2, 1.5, 0.2, 2.25],
    [0.2, 0.6, 1.8, 0.6], [2.4, 0.6, 3, 0.6], [1.0, 0.0, 1.6, 0.0], [2.3, 0.0, 3, 0.0], [1.0, -2.25, 1.0, 0.0], [0.2, -0.8, 0.35, -0.8], [0.85, -0.8, 1.0, -0.8]];
  const COMODOS = [['sala', -1.4, 1.0], ['escritório', -1.4, -1.3], ['cozinha', 1.6, 1.85], ['quarto', 2.0, -1.0], ['banho', 0.6, -1.6]];
  // leitura de cada cena (Mbps) e quem mede
  const LEITURA = { gancho: [80, 'cel'], wifi: [180, 'cel'], cabo: [470, 'pc'], porta: [94, 'pc'], aparelho: [220, 'cel'], servidor: [260, 'pc'], uso: [210, 'pc'], normal: [470, 'pc'], repetir: [468, 'pc'], comparar: [470, 'pc'], latencia: [470, 'pc'], resumo: [470, 'pc'], proximo_ep: [470, 'pc'] };
  // cenas na PLANTA 2D (vista de cima, ondas do Wi-Fi e aparelhos em destaque); as outras em 3D
  const PLANTA = ['wifi', 'uso', 'comparar', 'resumo'];

  const M3 = { on: false };
  M3.PECAS = ['bancada', 'final'];
  M3.LEITURA = LEITURA;
  let R, S, C, W, H, ST, PORT, GLOW, CENA, CASA, CASCA, PULSOS, TAGS, XIS, VELO, CABO, RINGS, PORTA, PORTA100, PLAN, PLANO_M, TELAS = {}, GENTE = {};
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
    mundo(); casa(); paredes(); roteador(); pc(); tv(); console_(); celular(); moradores(); servidores(); velocimetro(); planta();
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

  // ---------------------------------------------------------------- o mundo (biblioteca MUNDO): céu de dia, bairro denso em volta, a casa inteira por fora
  function mundo() {
    const MU = window.MUNDO;
    S.add(MU.ceu('dia')); MU.luzes(S, 'dia', V(0, 0, 0), 24);
    CENA.add(MU.chao(600));
    // ruas em z = 9,1 (a da frente da casa) e a cada 41,4 m; quadras de 30 m; o lote da casa e o do prédio do servidor longe ficam livres
    const b = MU.bairro({ x0: -62.1, x1: 62.1, z0: -73.7, z1: 50.5, quadra: 30, rua: 7, seed: 29, predios: 0.18, ladoPoste: 1, postesOff: 10, livres: [[-4.9, -6, 4.9, 3.45], [-6, -22, 3, -11]] });
    CENA.add(b); M3._bairro = b;
    CASCA = MU.casca({ x0: -3.1, x1: 3.1, z0: -2.35, z1: 2.35, h: 2.7, base: 0.1, cor: 0xf0e6cf, porta: [0, 0.9],
      janelas: { frente: [[-1.8, 1.2], [2.0, 1.0]], fundo: [[-1.8, 1.0], [2.0, 1.0]], esq: [[1.0, 1.0]], dir: [[-1.0, 1.0]] } });
    CENA.add(CASCA); CASCA.userData.nome = 'casca';
    const cam = m(new THREE.PlaneGeometry(0.9, 1.0), std(0xb0a898, { roughness: 0.95 }), 0, 0.02, 2.9); cam.rotation.x = -Math.PI / 2;   // caminho da porta ao portão
    [[-4.4, -1.2], [4.5, 1.4]].forEach(([x, z], i) => { const t = MU.arvore(0.7, 290 + i); t.position.set(x, 0, z); CENA.add(t); });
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
      // a parede em x cobre a quina; a em z para na face dela (inteiras as duas, as faces da quina piscavam)
      const Lc = Math.abs(x2 - x1) >= Math.abs(z2 - z1) ? L + 0.12 : Math.max(0.12, L - 0.122);
      m(new THREE.BoxGeometry(Lc, HM, 0.12), par, 0, HM / 2, 0, g); m(new THREE.BoxGeometry(Lc, 0.02, 0.125), topo, 0, HM + 0.01, 0, g); });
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
    PORTA = rotulo('porta 1 Gbps', '#3dff9a', 0.85); PORTA.position.copy(ROT).add(V(-0.3, 1.25, 0.55));
    PORTA100 = rotulo('porta 100 Mbps', '#ff5a4d', 0.95); PORTA100.position.copy(PORTA.position);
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
    // no quarto, a moradora sentada na cama mede no celular (atrás de três paredes)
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
    const tec = pessoa({ pose: 'sentado', teclado: true, pele: 0xf0c6a0, roupa: 0x2f6fd0, calca: 0x2a2d38, cabelo: 0x6b3d1f, nome: 'escritorio' }); tec.position.set(PC.x, 0.32, PC.z + 0.62); tec.rotation.y = Math.PI; CASA.add(tec);
    M3._pessoas = [sofa, gamer, coz, tec, GENTE.cel];
  }
  function servidores() {
    // servidor perto: o armário do provedor na esquina; servidor longe: o prédio lá no fundo
    [['perto', SERV_PERTO, '#3dff9a', 'servidor perto'], ['longe', SERV_LONGE, '#ff5a4d', 'servidor longe']].forEach(([k, p, cor, txt]) => {
      const g = new THREE.Group(); g.position.copy(p); CENA.add(g); g.userData.nome = 'serv_' + k;
      if (k === 'perto') { m(RB(0.9, 1.5, 0.6, 0.04), std(0x8a929e, { metalness: 0.4 }), 0, 0.75, 0, g); for (let i = 0; i < 4; i++) m(new THREE.BoxGeometry(0.7, 0.02, 0.005), bas(0x3dff9a), 0, 0.4 + i * 0.25, 0.301, g); }
      else { m(new THREE.BoxGeometry(4, 9, 4), std(0x5a6a7e), 0, 4.5, 0, g); for (let i = 0; i < 8; i++) m(new THREE.BoxGeometry(3.4, 0.15, 0.02), bas(0xff8a7a), 0, 1 + i * 1.0, 2.01, g); }
      const r = rotulo(txt, cor, k === 'perto' ? 1.4 : 3.6); r.position.copy(p).add(V(0, k === 'perto' ? 2.0 : 10.2, 0)); g.userData.rot = r;
      M3._fundo.push(r); M3['_serv_' + k] = [g, r];
    });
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
    PLANO_M = m(new THREE.PlaneGeometry(PW / PX, PH / PX), bas(0xffffff, { map: PLAN.k.t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), 0, 2.2, 0); PLANO_M.rotation.x = -Math.PI / 2; PLANO_M.renderOrder = 15;
    // mapa de sinal (fixo): cai com a distância e 45% a cada parede atravessada
    const hm = document.createElement('canvas'); hm.width = PW; hm.height = PH; const q = hm.getContext('2d');
    for (let i = 0; i < 66; i++) for (let k = 0; k < 50; k++) { const x = -3.2 + i * 0.1, z = -2.45 + k * 0.1; if (Math.abs(x) > 3 || Math.abs(z) > 2.25) continue; const d = Math.hypot(x - ROT.x, z - ROT.z), s = Math.max(0, 1 - d / 5.2) * Math.pow(0.55, cruza(ROT.x, ROT.z, x, z));
      q.fillStyle = s > 0.5 ? 'rgba(61,255,154,.42)' : s > 0.25 ? 'rgba(255,190,40,.42)' : 'rgba(255,77,77,.42)'; const [px, pz] = P2(x - 0.05, z - 0.05); q.fillRect(px, pz, PX * 0.1 + 1, PX * 0.1 + 1); }
    PLAN.heat = hm;
  }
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
      const uso = id === 'uso', cmp = id === 'comparar';
      if (uso) { [[TV.x + 0.3, TV.z], [CON.x, CON.z], [BKP.x, BKP.z]].forEach(([x, z], i) => { const k = mod(t * 0.8 + i * 0.3, 1), [a, b] = P2(ROT.x, ROT.z), [c, d] = P2(x, z); q.strokeStyle = 'rgba(255,77,77,.7)'; q.lineWidth = 6; q.setLineDash([16, 12]); q.beginPath(); q.moveTo(a, b); q.lineTo(c, d); q.stroke(); q.setLineDash([]); q.fillStyle = '#ff4d4d'; q.beginPath(); q.arc(a + (c - a) * k, b + (d - b) * k, 11, 0, Math.PI * 2); q.fill(); }); }
      ap(ROT.x, ROT.z, 'roteador', '#19c3ff', null, true);
      ap(PC.x, PC.z, cmp ? 'cabo 470' : 'PC no cabo', '#2f7ae0', cmp ? null : 'escritório', cmp);
      ap(CEL.x, CEL.z, cmp ? 'Wi-Fi 180' : 'celular', '#ff9a1a', cmp ? M3.paredesNoCaminho() + ' paredes no caminho' : 'quarto', cmp);
      ap(TV.x + 0.3, TV.z, uso ? 'TV: streaming' : 'TV', uso ? '#ff4d4d' : '#6a7480');
      ap(CON.x + 0.2, CON.z, uso ? 'jogo baixando' : 'console', uso ? '#ff4d4d' : '#6a7480');
      ap(BKP.x, BKP.z, uso ? 'backup' : 'celular', uso ? '#ff4d4d' : '#6a7480');
      // o cabo do PC na planta
      q.strokeStyle = '#2f7ae0'; q.lineWidth = 6; q.beginPath(); [[ROT.x, ROT.z], [ROT.x - 0.1, ROT.z - 0.3], [-0.95, -0.42], [-0.95, -0.8], [-1.6, -2.1], [PC.x, PC.z]].forEach(([x, z], i) => { const [a, b] = P2(x, z); if (i) q.lineTo(a, b); else q.moveTo(a, b); }); q.stroke();
      q.fillStyle = 'rgba(12,16,24,.85)'; q.beginPath(); q.roundRect(20, 20, 330, 60, 20); q.fill(); q.fillStyle = '#e8ecf2'; q.font = 'bold 32px "DejaVu Sans", sans-serif'; q.textAlign = 'left'; q.fillText('planta · sinal do Wi-Fi', 40, 62);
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
  const TXT = { pos: V(0, 11.5, 14.5), alvo: V(0, 1.0, 0.4) };          // casa entre o título e a legenda, vizinhos dos lados
  const DIAG = { pos: V(0, 12.5, 12.5), alvo: V(0, 4.2, -0.5) };       // casa na metade de baixo, sob o painel
  const TOPO = { pos: V(0, 16.7, -2.69), alvo: V(0, 2.2, -2.7) };      // a planta 2D, de cima, sob o painel
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': {   // a casa inteira na rua, com os vizinhos; a câmera chega, a casa abre (telhado sobe, paredes descem) e fecha no celular: 80
        const a = { pos: V(7.2, 8.2, 11.6), alvo: V(0.0, 0.6, 0) }, a2 = { pos: V(6.8, 7.8, 10.9), alvo: V(0.0, 0.6, 0) }, b = { pos: V(5.6, 6.4, 8.6), alvo: V(1.2, 0.6, -0.6) }, c = { pos: V(2.5, 2.3, 0.4), alvo: V(2.3, 0.9, -1.4) };
        if (u < 0.3) return mistura(a, a2, u / 0.3);
        if (u < 0.62) return mistura(a2, b, ease((u - 0.3) / 0.32));
        return mistura(b, c, ease(clamp((u - 0.62) / 0.26))); }
      case 'cabo': return mistura({ pos: V(-0.9, 4.8, 3.6), alvo: V(-1.3, 0.7, -0.9) }, { pos: V(-1.0, 4.6, 3.3), alvo: V(-1.3, 0.7, -0.9) }, s);
      case 'porta': return mistura({ pos: V(-0.6, 5.6, 5.4), alvo: V(-0.7, 2.7, -0.3) }, { pos: V(-0.6, 5.4, 5.1), alvo: V(-0.7, 2.7, -0.3) }, s);
      case 'aparelho': return mistura({ pos: V(2.2, 5.4, 4.2), alvo: V(2.2, 2.5, -1.3) }, { pos: V(2.2, 5.2, 3.9), alvo: V(2.2, 2.5, -1.3) }, s);
      case 'servidor': return mistura({ pos: V(1.0, 15.5, 17.5), alvo: V(0.2, 5.6, -1.5) }, { pos: V(1.0, 15.0, 17.0), alvo: V(0.2, 5.6, -1.5) }, s);
      case 'repetir': case 'proximo_ep': return mistura(TXT, { pos: V(0, 11.2, 14.0), alvo: V(0, 1.0, 0.4) }, s);
      default: return mistura(DIAG, { pos: V(0, 12.2, 12.1), alvo: V(0, 4.2, -0.5) }, s);
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.35 : dy, 0)); }
  function reta(a, b, n, t, cor, tam, vel) { for (let i = 0; i < n; i++) { const k = mod(t * vel + i / n, 1); pulso(a.clone().lerp(b, k).setY(a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * 1.2), cor, 0.9, tam); } }
  function tela2(nome, chave, f) { TELAS[nome].desenha(chave, f); }
  function mede(nome, v, cor, sub) { tela2(nome, v + sub + cor, (q) => { q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 512, 300); q.fillStyle = '#8a929e'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(sub || 'download', 256, 70); q.fillStyle = cor; q.font = 'bold 120px "DejaVu Sans Mono", monospace'; q.fillText(String(v), 256, 200); q.fillStyle = '#8a929e'; q.font = 'bold 36px "DejaVu Sans", sans-serif'; q.fillText('Mbps', 256, 266); }); }
  function medeCel(v, cor) { TELAS.cel.desenha(v + cor, (q) => { q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 300, 512); q.fillStyle = '#8a929e'; q.font = 'bold 30px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('teste', 150, 90); q.fillStyle = cor; q.font = 'bold 110px "DejaVu Sans Mono", monospace'; q.fillText(String(v), 150, 280); q.fillStyle = '#8a929e'; q.font = 'bold 34px "DejaVu Sans", sans-serif'; q.fillText('Mbps', 150, 340); }); }
  const ORDEM = ['gancho', 'wifi', 'cabo', 'porta', 'aparelho', 'servidor', 'uso', 'normal', 'repetir', 'comparar', 'latencia', 'resumo', 'proximo_ep'];
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; PULSOS.forEach(p => { p.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0; RINGS.forEach(r => { r.material.opacity = 0; });
    const [alvoV, quem] = LEITURA[id] || [470, 'pc'];
    // o ponteiro sobe do zero até a leitura (como no teste de verdade), com uma tremidinha determinística
    let v = alvoV * ease(clamp(lt / 1.6)) + (lt > 1.6 ? Math.sin(t * 7) * alvoV * 0.01 : 0);
    if (id === 'repetir') { const k = Math.floor(lt / (d / 3)), vs = [465, 472, 468]; v = vs[Math.min(k, 2)] * ease(clamp((lt - k * d / 3) / 1.0)); }
    const cor = v < 200 ? '#ff5a4d' : v < 400 ? '#ffb020' : '#3dff9a';
    // 3D ↔ planta 2D: entra na planta nas cenas dela e volta ao 3D na cena seguinte, com a câmera subindo/descendo
    const io = ORDEM.indexOf(id), antes = io > 0 && PLANTA.includes(ORDEM[io - 1]), naPlanta = PLANTA.includes(id);
    const kp = naPlanta ? (antes ? 1 : ease(clamp(lt / 0.9))) : (antes ? 1 - ease(clamp(lt / 0.9)) : 0);
    PLANO_M.material.opacity = kp; PLANO_M.visible = kp > 0.01;
    // a casa fechada (telhado, paredes, porta) só abre em corte quando a câmera chega perto; no fim ela fecha de novo
    const ab = id === 'gancho' ? clamp((lt / d - 0.3) / 0.3) : id === 'proximo_ep' ? 1 - clamp((lt / d - 0.25) / 0.4) : 1;
    window.MUNDO.abre(CASCA, ab);
    if (kp > 0.01) desenhaPlanta(id, t, v);
    // quem está medindo: fluxo pelo cabo ou ondas do Wi-Fi saindo do roteador (mais fracas depois de cada parede)
    const AZ = 0x19c3ff, AM = 0xffb020, VM = 0xff4d4d;
    const fluxo = clamp(v / PLANO);
    if (quem === 'pc') { for (let i = 0; i < 12; i++) pulso(CABO.getPointAt(mod(lt * (0.2 + 0.5 * fluxo) + i / 12, 1)), AZ, 0.9, 0.22); }
    else RINGS.forEach((r, i) => { const k = mod(lt * 0.45 + i / 4, 1), raio = 0.3 + k * 4.2, dp = Math.hypot(CEL.x - ROT.x, CEL.z - ROT.z); r.position.copy(ROT).setY(1.0); r.scale.set(raio, raio, raio); r.material.color.setHex(AM); r.material.opacity = (1 - k) * 0.8 * (raio < 0.9 ? 1 : raio < 1.7 ? 0.45 : 0.2) * (1 - kp); });
    mede('pc', quem === 'pc' ? Math.round(v) : 0, quem === 'pc' ? cor : '#3a404a', 'no cabo');
    medeCel(quem === 'cel' ? Math.round(v) : id === 'comparar' ? 180 : 0, quem === 'cel' ? cor : id === 'comparar' ? '#ffb020' : '#3a404a');
    // o velocímetro flutua sobre quem mede (na planta, os números estão nela)
    desenhaVelo(v); const vp = quem === 'cel' ? CEL : PC; M3._velo.position.copy(vp).add(id === 'gancho' ? V(0.42, 1.2, 0.35) : quem === 'cel' ? V(-1.0, 1.6, 0.5) : V(1.0, 1.6, 0.6)); const vs2 = id === 'gancho' ? 0.42 : 1.1; M3._velo.scale.set(vs2, vs2, 1); M3._velo.material.opacity = (1 - kp) * clamp((ab - 0.6) / 0.4);   // com a casa fechada o medidor não aparece
    // porta de 100: o rótulo da porta troca e fica vermelho
    PORTA.visible = ['cabo', 'normal', 'resumo'].includes(id); PORTA100.visible = id === 'porta';
    if (kp > 0.5) { PORTA.visible = false; PORTA100.visible = false; }
    M3._rotLbl.visible = kp < 0.5 && id !== 'gancho';
    // consumo dos outros aparelhos
    const ativo = id === 'uso';
    tela2('tv', ativo ? 'on' : 'off', (q) => { q.fillStyle = ativo ? '#1a2a4a' : '#1a2230'; q.fillRect(0, 0, 512, 300); q.fillStyle = '#e8ecf2'; q.font = 'bold 54px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(ativo ? 'streaming 4K' : 'novela', 256, 170); });
    tela2('con', ativo ? 'on' : 'off', (q) => { q.clearRect(0, 0, 512, 300); if (ativo) { q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 512, 300); q.fillStyle = '#19c3ff'; q.font = 'bold 60px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('baixando jogo', 256, 130); q.fillRect(40, 190, 300, 40); q.strokeStyle = '#19c3ff'; q.lineWidth = 4; q.strokeRect(40, 190, 432, 40); } });
    M3._conTela.visible = ativo;
    if (id === 'servidor') { reta(SERV_LONGE.clone().setY(8), ROT.clone().setY(1.0), 6, lt, VM, 0.4, 0.25); reta(SERV_PERTO.clone().setY(1.5), ROT.clone().setY(1.0), 8, lt, 0x3dff9a, 0.35, 0.6); }
    if (id === 'latencia') tag(PC, 'ping 12 → 85 ms', '#ffb020', 2.0);
    if (id === 'aparelho') tag(CEL, 'aparelho antigo', '#ffb020', 1.9);
    M3._serv_perto[1].visible = M3._serv_longe[1].visible = M3._serv_longe[0].visible = id === 'servidor';   // o prédio do servidor longe aparecia atrás do título (prints 2)
    const p3 = plano(id, lt, d), cam = kp > 0 ? mistura(p3, TOPO, kp) : p3;
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes29 = M3;
})();
