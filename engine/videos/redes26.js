/* Cena própria do episódio #26 da série "Redes na Prática" (Rota estática ou dinâmica?) — refeita em 10/12 (pedido
   do usuário: cenário novo).
   Feita em código (Three.js): um BAIRRO À NOITE visto de cima, com ruas, prédios de janelas acesas e postes:
   - a matriz (rede do cliente) na frente, em corte: o técnico e a colega nas mesas, o notebook e o rack com o R1;
   - a filial (10.20.30.0/24) é o prédio do fundo; o provedor, o prédio com a torre à esquerda;
   - os links são cabos de fibra nos postes: link 1 (azul) pela rua da esquerda, link 2 (verde) pela da direita;
   - o painel digital na praça da matriz é a tabela de rotas do R1 (destino → saída), com S (estática) ou O (OSPF);
   - os pacotes são cápsulas de luz com o IP de destino: 10.20.30.5 vai pelo link 1 (a /24 vence a /16),
     10.20.99.7 pelo link 2, 203.0.113.10 pela rota padrão (provedor);
   - uma obra no link 1: a retroescavadeira puxa e o cabo arrebenta; com rota estática o painel continua apontando
     para o link 1 e os pacotes param no corte; com rota dinâmica os avisos roxos correm e o tráfego desvia.
   IPs de documentação/privados; nada de sorteio (só hash), tudo é função do tempo t. */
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
  // ---------------------------------------------------------------- o bairro (metros): a matriz em corte na frente (+z), a filial ao fundo, o provedor à esquerda;
  // os links são cabos de fibra nos postes das ruas; no link 1, uma obra com retroescavadeira rompe o cabo
  const HP = 0.62;
  const CID = V(0, 0, 3.4), FIL = V(0, 0, -4.4), PROVT = V(-3.7, 0, 3.3);
  const P1X = -1.3, P2X = 2.5, OBRA = V(-1.72, 0, -0.85);
  const K = 0.062, FIB = 6.85 * K;   // a maquete em escala: 1 unidade = 16 m (MUNDO em metros dentro do grupo escalado); a fibra na altura real do poste
  const PLACA_P = V(1.55, 0, 2.25), J = V(0, FIB, 1.6);
  const LINHAS = [['10.20.30.0/24', 'link 1'], ['10.20.0.0/16', 'link 2'], ['0.0.0.0/0', 'provedor']];

  const M3 = { on: false };
  M3.PECAS = ['vale', 'placa', 'notebook', 'final'];
  M3.LINHAS = LINHAS;
  let R, S, C, W, H, ST, PORT, GLOW, CENA, MUN, PULSOS, TAGS, XIS, CARROS, PLACA, MEIO1, QUEBRA, BRACO, NBT, CAM = {};
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene();
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._fundo = [];
    bairro(); links(); matriz(); filial(); provedor(); obra(); placa(); notebook();
    CARROS = []; for (let i = 0; i < 10; i++) CARROS.push(carro());
    PULSOS = []; for (let i = 0; i < 30; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    TAGS = []; for (let i = 0; i < 6; i++) TAGS.push(etiqueta(760));
    XIS = xis();
    CENA.updateMatrixWorld(true);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 400);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };

  const JANELAS = () => tex(128, 256, (q) => { q.fillStyle = '#2a3242'; q.fillRect(0, 0, 128, 256); for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) { const k = hash(r * 7 + c * 13); q.fillStyle = k > 0.45 ? `rgba(255,${200 + k * 40 | 0},${120 + k * 80 | 0},.95)` : '#1a2030'; q.fillRect(8 + c * 30, 8 + r * 31, 22, 20); } });
  function bairro() {
    // a cidade de verdade (biblioteca MUNDO), à noite: ruas com calçada e meio-fio, casas com telhado, prédios com janelas
    // acesas, árvores e carros; as ruas ficam embaixo dos links (link 1 em x −25 m, link 2 em x 36 m, e as ruas de z 22 e −40 m)
    const MU = window.MUNDO;
    S.add(MU.ceu('noite')); MU.luzes(S, 'noite', V(0, 0, 0), 9);
    CENA.add(new THREE.HemisphereLight(0xcfdcff, 0x2a2a30, 0.55));
    S.fog = new THREE.Fog(MU.HORAS.noite.fog, 18, 60);
    MUN = new THREE.Group(); MUN.scale.setScalar(K); CENA.add(MUN);
    MUN.add(MU.chao(3000));
    const b = MU.bairro({ x0: -86.3, x1: 97.6, z0: -100.8, z1: 83.1, quadra: 49.9, rua: 7, seed: 26, noite: true, predios: 0.35, centro: [30, -70, 60], postes: false,
      livres: [[-18, 38, 18, 72], [-14, -84, 14, -58], [-72, 40, -46, 66], [-50, 49, -14, 60], [15, 29, 35, 44], [-40, -26, -14, -1]] });
    MUN.add(b);
  }
  // cabo de fibra preso nos postes: postes a cada ~0,7 m e nos cantos, com a barriga entre eles
  function postes(pts) {
    const top = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(a.distanceTo(b) / 1.6)); for (let k = 0; k < n; k++) top.push(a.clone().lerp(b, k / n)); } top.push(pts[pts.length - 1].clone());
    return top.map(p => V(p.x, FIB, p.z));
  }
  // poste de concreto do MUNDO (escala real, dentro do grupo escalado), um pouco ao lado do cabo para o cabo não atravessar o poste
  function poste(p, dir) {
    const MU = window.MUNDO, g = MU.poste({ acesa: true, ladoLuz: 1 }), n = V(-dir.z, 0, dir.x).normalize();
    g.position.set(p.x / K - n.x * 0.32, 0, p.z / K - n.z * 0.32); g.rotation.y = Math.atan2(dir.z, -dir.x) + Math.PI; MUN.add(g);
    return g.position.clone();
  }
  function barriga(top, i0, i1) { const out = []; for (let i = i0; i < i1; i++) for (let k = 0; k < 8; k++) { const f = k / 8; out.push(top[i].clone().lerp(top[i + 1], f).add(V(0, -0.03 * Math.sin(Math.PI * f), 0))); } out.push(top[i1].clone()); return out; }
  const curva = (pts) => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  function cabo(pts, cor, r) { return m(new THREE.TubeGeometry(curva(pts), Math.max(8, pts.length * 3), r || 0.007, 6, false), std(cor, { roughness: 0.45, emissive: cor, emissiveIntensity: 0.9 })); }   // cabo óptico na cor do link (aceso, para o olho seguir)
  function links() {
    const ATM = V(0, 0, 2.62), ATF = V(0, 0, -3.72);
    const ate = (x) => [ATM, V(0, 0, 1.6), V(x, 0, 1.6), V(x, 0, -2.2), V(0, 0, -2.2), ATF];
    const t1 = postes(ate(P1X)), t2 = postes(ate(P2X)), tp = postes([V(-0.95, 0, CID.z), V(PROVT.x + 0.75, 0, CID.z)]);
    // postes em cada ponto (menos as pontas, que entram nos prédios) e a rede de energia e a cordoalha entre eles
    [t1, t2, tp].forEach(t => { const bases = []; t.slice(1, -1).forEach((p, i) => { const q = t[i + 2], a = t[i]; const dir = q.clone().sub(a).setY(0).normalize(); bases.push(poste(p, dir)); });
      if (bases.length > 1) MUN.add(window.MUNDO.rede(bases, { fibra: false })); });
    // link 1 em três pedaços: antes, o vão que a obra rompe, e depois
    let ib = t1.findIndex(p => Math.abs(p.x - P1X) < 0.01 && p.z < -0.3);
    const a1 = barriga(t1, 0, ib), v1 = barriga(t1, ib, ib + 1), d1 = barriga(t1, ib + 1, t1.length - 1);
    cabo(a1, 0x2f7ae0); MEIO1 = cabo(v1, 0x2f7ae0); cabo(d1, 0x2f7ae0);
    QUEBRA = new THREE.Group(); CENA.add(QUEBRA); QUEBRA.visible = false;
    [[t1[ib], 1], [t1[ib + 1], -1]].forEach(([p, s]) => { const c = new THREE.QuadraticBezierCurve3(p.clone(), p.clone().add(V(0.08, -0.25, -0.12 * s)), V(p.x + 0.12, 0.02, p.z - 0.22 * s)); QUEBRA.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.022, 6, false), std(0x2f7ae0, { emissive: 0x2f7ae0, emissiveIntensity: 0.6 }))); const fa = glow(0xffd21a, 0.14, 0.9); fa.position.copy(c.getPoint(1)).add(V(0, 0.03, 0)); QUEBRA.add(fa); });
    cabo(barriga(t2, 0, t2.length - 1), 0x2fbf6a); cabo(barriga(tp, 0, tp.length - 1), 0xe0a020);
    // as plaquinhas de cada link, presas num poste
    [['link 1', '#5aa0ff', t1[Math.floor(ib / 2) + 1]], ['link 2', '#3dff9a', t2[Math.floor(ib / 2) + 1]]].forEach(([txt, cor, p]) => { const t = tex(256, 80, (q) => { q.fillStyle = 'rgba(12,16,24,.92)'; q.beginPath(); q.roundRect(2, 2, 252, 76, 30); q.fill(); q.fillStyle = cor; q.font = 'bold 50px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, 128, 44); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(0.5, 0.16, 1); s.position.copy(p).add(V(0, 0.22, 0)); CENA.add(s); });
    const ar = (pts) => curva(pts.map(p => p.clone().add(V(0, 0.045, 0))));
    CAM.p1 = ar(barriga(t1, 0, t1.length - 1)); CAM.p2 = ar(barriga(t2, 0, t2.length - 1)); CAM.prov = ar(barriga(tp, 0, tp.length - 1));
    const N = 600, perto = (c, p) => { let b = 0, bd = 1e9; for (let k = 0; k <= N; k++) { const d = c.getPointAt(k / N).distanceTo(p); if (d < bd) { bd = d; b = k / N; } } return b; };
    CAM.uBorda = perto(CAM.p1, t1[ib]) - 0.006; CAM.corte = t1[ib].clone().lerp(t1[ib + 1], 0.5);
  }
  function placaTxt(txt, cor, w) { const t = tex(512, 100, (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 512, 100); q.fillStyle = cor; q.font = 'bold 50px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, 256, 54); }); return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 100 / 512), bas(0xffffff, { map: t, toneMapped: false })); }
  function matriz() {
    // a matriz em corte (sem telhado): o técnico na mesa com o notebook, o rack com o R1 e mesas de trabalho
    const g = new THREE.Group(); g.position.copy(CID); CENA.add(g); g.userData.nome = 'matriz';
    m(new THREE.BoxGeometry(1.9, 0.04, 1.5), std(0xcfc8bc, { roughness: 0.7 }), 0, 0.02, 0, g);
    const par = std(0xeae6de, { roughness: 0.9 });
    m(new THREE.BoxGeometry(1.9, 0.55, 0.06), par, 0, 0.275, -0.72, g); m(new THREE.BoxGeometry(0.06, 0.55, 1.5), par, -0.92, 0.275, 0, g); m(new THREE.BoxGeometry(0.06, 0.55, 1.5), par, 0.92, 0.275, 0, g);
    m(new THREE.BoxGeometry(1.9, 0.2, 0.03), std(0xbfe0ff, { transparent: true, opacity: 0.35, roughness: 0.1 }), 0, 0.12, 0.735, g);
    const rk = new THREE.Group(); rk.position.set(0, 0, -0.58); g.add(rk); m(RB(0.3, 0.5, 0.2, 0.01), std(0x1b1f25, { metalness: 0.5, roughness: 0.4 }), 0, 0.25, 0, rk);
    for (let i = 0; i < 3; i++) { m(new THREE.BoxGeometry(0.26, 0.05, 0.005), std(0x2a3038), 0, 0.33 + i * 0.07, 0.101, rk); for (let k = 0; k < 4; k++) m(new THREE.BoxGeometry(0.012, 0.008, 0.004), bas(0x3dff9a, { toneMapped: false }), -0.09 + k * 0.03, 0.345 + i * 0.07, 0.104, rk); }
    const r1 = placaTxt('R1', '#9fc4ff', 0.22); r1.position.set(0, 0.62, 0.0); r1.rotation.x = -0.6; rk.add(r1);
    m(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 8), std(0x2f7ae0), 0, 0.62, -0.1, g); m(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 8), std(0x2fbf6a), 0.04, 0.62, -0.1, g);
    [[0.45, 0.1], [0.45, 0.45]].forEach(([x, z]) => { m(RB(0.5, 0.025, 0.26, 0.005), std(0xc8a27a, { roughness: 0.6 }), x, 0.3, z, g); m(RB(0.18, 0.11, 0.01, 0.004), std(0x15171b), x, 0.38, z - 0.08, g); m(new THREE.PlaneGeometry(0.16, 0.09), bas(0x6ab0ff, { toneMapped: false }), x, 0.38, z - 0.074, g); [[-0.22, -0.11], [0.22, -0.11], [-0.22, 0.11], [0.22, 0.11]].forEach(([a, b]) => m(new THREE.BoxGeometry(0.015, 0.29, 0.015), std(0x2a2d33), x + a, 0.145, z + b, g)); });
    const tec = pessoa({ pose: 'sentado', teclado: true, pele: 0xb07a52, roupa: 0x2f6fd0, calca: 0x2a2d38, cabelo: 0x1a120c, nome: 'tecnico' }); tec.scale.setScalar(0.14); M3._tec = tec; tec.position.set(-0.42, 0.02, 0.48); tec.rotation.y = Math.PI; g.add(tec);
    const col = pessoa({ pose: 'sentado', teclado: true, pele: 0xf0c6a0, roupa: 0xd04a6a, calca: 0x30323a, cabelo: 0x6b3d1f, longo: true, nome: 'colega' }); col.scale.setScalar(0.14); col.position.set(0.45, 0.02, 0.62); col.rotation.y = Math.PI; g.add(col);
    const pl = placaTxt('matriz · rede do cliente', '#3dff9a', 1.1); pl.position.set(0, 0.68, 0.76); g.add(pl);
    M3._solidos.push(g);
  }
  function filial() {
    const g = new THREE.Group(); g.position.copy(FIL); CENA.add(g); g.userData.nome = 'filial';
    const jan = JANELAS(), mj = std(0xffffff, { map: jan, emissive: 0xffffff, emissiveMap: jan, emissiveIntensity: 0.6 });
    m(new THREE.BoxGeometry(1.4, 1.5, 1.2), mj, 0, 0.75, 0, g); m(new THREE.BoxGeometry(1.46, 0.05, 1.26), std(0x4a4e56), 0, 1.52, 0, g);
    m(new THREE.BoxGeometry(0.4, 0.3, 0.04), std(0x1a2030), 0, 0.15, 0.61, g);
    const pl = placaTxt('filial 10.20.30.0/24', '#19c3ff', 1.3); pl.position.set(0, 1.75, 0.3); g.add(pl);
    M3._solidos.push(g); M3._fundo.push(g);
  }
  function provedor() {
    const g = new THREE.Group(); g.position.copy(PROVT); CENA.add(g); g.userData.nome = 'provedor';
    m(new THREE.BoxGeometry(1.3, 0.55, 1.2), std(0xd8dce2, { roughness: 0.7 }), 0, 0.275, 0, g);
    for (let i = 0; i < 5; i++) m(new THREE.BoxGeometry(0.16, 0.06, 0.16), std(0x8a929e, { metalness: 0.5 }), -0.45 + i * 0.22, 0.58, -0.3, g);
    const tr = new THREE.Group(); tr.position.set(0.35, 0.55, 0.2); g.add(tr); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const p = m(new THREE.CylinderGeometry(0.008, 0.008, 1.0, 6), std(0xd04a3a), a * 0.05, 0.5, b * 0.05, tr); p.rotation.set(b * 0.05, 0, -a * 0.05); });
    m(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), std(0xeeeeee), 0, 0.85, 0.07, tr).rotation.x = Math.PI / 2;
    const pl = placaTxt('provedor', '#ffb020', 0.9); pl.position.set(0, 0.36, 0.61); g.add(pl);
    M3._solidos.push(g);
  }
  function obra() {
    // a obra no link 1: cones, cavalete e uma retroescavadeira cujo braço rompe o cabo
    const g = new THREE.Group(); g.position.copy(OBRA); CENA.add(g); g.userData.nome = 'obra';
    const am = std(0xf0b81a, { roughness: 0.45 }), pr = std(0x22252b);
    m(RB(0.34, 0.14, 0.22, 0.02), am, 0, 0.13, 0, g); m(RB(0.15, 0.17, 0.18, 0.02), std(0xbfe0ff, { transparent: true, opacity: 0.6 }), -0.07, 0.28, 0, g);
    [[-0.12, 0.12], [0.12, 0.12], [-0.12, -0.12], [0.12, -0.12]].forEach(([x, z], i) => { const r = m(new THREE.CylinderGeometry(i < 2 ? 0.07 : 0.05, i < 2 ? 0.07 : 0.05, 0.05, 14), pr, x, i < 2 ? 0.07 : 0.05, z, g); r.rotation.x = Math.PI / 2; });
    BRACO = new THREE.Group(); BRACO.position.set(0.12, 0.2, 0); g.add(BRACO);
    const b1 = new THREE.Group(); BRACO.add(b1); m(new THREE.BoxGeometry(0.34, 0.04, 0.04), am, 0.17, 0, 0, b1);
    const b2 = new THREE.Group(); b2.position.set(0.34, 0, 0); b1.add(b2); m(new THREE.BoxGeometry(0.04, 0.26, 0.035), am, 0, 0.13, 0, b2);
    const ca = new THREE.Group(); ca.position.set(0, 0.26, 0); b2.add(ca); m(new THREE.BoxGeometry(0.09, 0.05, 0.07), pr, 0.04, 0, 0, ca);
    BRACO.userData = { b1, b2 };
    [[-0.15, 0.32], [0.25, 0.35], [0.55, 0.3], [-0.2, -0.32]].forEach(([x, z]) => { m(new THREE.ConeGeometry(0.035, 0.1, 12), std(0xff6a1a), x, 0.05, z, g); m(new THREE.CylinderGeometry(0.036, 0.03, 0.015, 12), std(0xffffff), x, 0.06, z, g); });
    m(new THREE.CylinderGeometry(0.2, 0.22, 0.02, 20), std(0x5a4030, { roughness: 1 }), 0.35, 0.01, -0.15, g);
    const op = pessoa({ pose: 'em_pe', pele: 0x8d5a3c, roupa: 0xff7a1a, calca: 0x2c3a55, cabelo: 0x15100c, nome: 'operario' }); op.scale.setScalar(0.12); op.position.set(-0.25, 0, 0.3); op.rotation.y = 0.8; op.userData.tela.parent.visible = false; g.add(op);
    M3._solidos.push(g);
  }
  function placa() {
    // o painel digital na praça da matriz = a tabela de rotas do R1
    const g = new THREE.Group(); g.position.copy(PLACA_P); CENA.add(g); g.userData.nome = 'placa';
    [-0.5, 0.5].forEach(x => m(new THREE.BoxGeometry(0.05, 1.0, 0.05), std(0x5a606a, { metalness: 0.5 }), x, 0.5, 0, g));
    m(RB(1.2, 0.66, 0.06, 0.03), std(0x15202c), 0, 1.15, 0.0, g);
    const t = tela(1024, 560); PLACA = t;
    M3._placa = m(new THREE.PlaneGeometry(1.14, 0.62), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 1.15, 0.032, g);
    M3._solidos.push(g);
  }
  function desenhaPlaca(modo, real, dinamica, morta, novo) {
    PLACA.desenha([modo, real, dinamica, morta, novo].join('|'), (q) => {
      q.fillStyle = '#0c1218'; q.fillRect(0, 0, 1024, 560); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 92);
      q.font = 'bold 50px "DejaVu Sans", sans-serif'; q.fillStyle = '#9fc4ff'; q.fillText('R1 · tabela de rotas', 30, 64);
      LINHAS.forEach(([dst, via], i) => {
        const y = 170 + i * 128, on = real === i;
        if (on) { q.fillStyle = 'rgba(61,255,154,.14)'; q.fillRect(10, y - 66, 1004, 112); }
        let v = via, cor = '#e8ecf2';
        if (i === 0 && morta) { cor = '#ff5a4d'; q.fillStyle = 'rgba(255,77,77,.14)'; q.fillRect(10, y - 66, 1004, 112); }
        if (i === 0 && novo) { v = 'link 2'; cor = '#3dff9a'; }
        q.font = 'bold 44px "DejaVu Sans Mono", monospace';
        q.fillStyle = dinamica ? '#b06bff' : '#ffb020'; q.fillText(dinamica && i < 2 ? 'O' : 'S', 30, y + 14);
        q.fillStyle = '#e8ecf2'; q.fillText(dst, 100, y + 14); q.fillStyle = cor; q.fillText('→ ' + v, 640, y + 14);
      });
    });
  }
  function notebook() {
    // a mesa do técnico dentro da matriz, com o notebook (escala da maquete)
    const g = new THREE.Group(); g.position.copy(CID).add(V(-0.42, 0, 0.26)); CENA.add(g); g.userData.nome = 'mesa_nb';
    m(RB(0.5, 0.025, 0.26, 0.005), std(0xc8a27a, { roughness: 0.6 }), 0, 0.3, 0, g);
    [[-0.22, -0.11], [0.22, -0.11], [-0.22, 0.11], [0.22, 0.11]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.015, 0.29, 0.015), std(0x2a2d33), x, 0.145, z, g));
    const n = new THREE.Group(); n.position.set(0, 0.313, 0.02); n.rotation.y = Math.PI; n.scale.setScalar(0.35); g.add(n);
    m(RB(0.34, 0.016, 0.23, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, n);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.115); tp.rotation.x = -0.16; n.add(tp);
    m(RB(0.34, 0.22, 0.008, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.112, 0, tp);
    const t = tela(1024, 660);
    M3._nbTela = m(new THREE.PlaneGeometry(0.316, 0.2), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.114, 0.0058, tp);
    NBT = () => t.desenha('rota', (q) => {
      q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 1024, 660); q.font = 'bold 36px "DejaVu Sans Mono", monospace';
      const L = [['R1# show ip route', '#e8ecf2'], ['S  10.20.30.0/24 via link 1', '#ffb020'], ['O  10.20.0.0/16 via link 2', '#b06bff'], ['C  192.168.1.0/24 conectada', '#3dff9a'], ['S* 0.0.0.0/0 via provedor', '#ffb020'], ['', ''], ['S estática · C conectada', '#8a929e'], ['O aprendida por OSPF', '#8a929e']];
      L.forEach(([s, c], i) => { q.fillStyle = c; q.fillText(s, 30, 70 + i * 74); });
    });
  }
  function carro() {
    // o pacote: uma cápsula de luz que corre no cabo de fibra
    const g = new THREE.Group(); g.visible = false; CENA.add(g);
    const corpo = m(RB(0.1, 0.07, 0.19, 0.025), std(0xffffff, { roughness: 0.4, emissive: 0x222222 }), 0, 0, 0, g);
    const b = glow(0xffffff, 0.38, 0.85); g.add(b); g.userData.brilho = b;
    g.userData.corpo = corpo; return g;
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.5, 0.5, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n);
    // a regra da rota mais específica, conferida com os próprios prefixos
    const casa = (ip, pref) => { const [rede, len] = pref.split('/'), n = (s) => s.split('.').reduce((a, b) => a * 256 + (+b), 0), L = +len; if (!L) return true; return (Math.floor(n(ip) / Math.pow(2, 32 - L)) === Math.floor(n(rede) / Math.pow(2, 32 - L))); };
    const escolhe = (ip) => { let best = -1, bl = -1; LINHAS.forEach(([p], i) => { const l = +p.split('/')[1]; if (casa(ip, p) && l > bl) { bl = l; best = i; } }); return LINHAS[best][1]; };
    out.rotas = { '10.20.30.5': escolhe('10.20.30.5'), '10.20.99.7': escolhe('10.20.99.7'), '203.0.113.10': escolhe('203.0.113.10') };
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const LARGO = { pos: V(0.4, 14.5, 9.6), alvo: V(0.3, 0, -0.6) };
  const DIAG = { pos: V(0.4, 22.5, 12.0), alvo: V(0.3, 3.2, -1.6) };   // bairro na metade de baixo
  const PLACA_F = (d, sobe) => { const p = new THREE.Vector3(); M3._placa.getWorldPosition(p); return { pos: p.clone().add(V(-0.05, -0.05, d)), alvo: p.clone().add(V(0, sobe, 0)) }; };
  const NB = (dist, sobe) => { const p = new THREE.Vector3(); M3._nbTela.getWorldPosition(p); const n = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize(); return { pos: p.clone().addScaledVector(n, dist), alvo: p.clone().add(V(0, sobe, 0)) }; };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return mistura({ pos: V(0.6, 2.9, 1.9), alvo: V(-1.4, 0.0, -1.1) }, { pos: V(0.4, 2.8, 1.7), alvo: V(-1.4, 0.0, -1.1) }, s);   // close na obra: o cabo rompido e o pacote parado
      case 'estatica': return mistura(PLACA_F(2.6, -0.12), PLACA_F(2.45, -0.12), s);
      case 'tabela': case 'especifica': case 'estatica_limite': case 'dinamica_falha': case 'padrao': case 'quando': case 'misto': case 'resumo': return mistura(DIAG, { pos: V(0.4, 22.0, 11.7), alvo: V(0.3, 3.2, -1.6) }, s);
      case 'dinamica': return mistura(LARGO, { pos: V(0.5, 14.0, 9.2), alvo: V(0.3, 0, -0.6) }, s);
      case 'dica': return mistura(NB(0.27, -0.005), NB(0.25, -0.005), s);
      case 'proximo_ep': return mistura(LARGO, { pos: V(0.5, 14.0, 9.2), alvo: V(0.3, 0, -0.6) }, s);
      default: return LARGO;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0, NC = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.35 : dy, 0)); }
  function anda(c, u, cor, txt, corTxt) {
    if (NC >= CARROS.length || u < 0 || u > 1) return; const g = CARROS[NC++], p = c.getPointAt(u), t = c.getTangentAt(u);
    g.visible = true; g.position.copy(p); g.lookAt(p.clone().add(t)); g.userData.corpo.material.color.setHex(cor); g.userData.corpo.material.emissive.setHex(cor).multiplyScalar(0.35); g.userData.brilho.material.color.setHex(cor);
    if (txt) tag(p, txt, corTxt || '#e8ecf2');
  }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; NC = 0; PULSOS.forEach(p => { p.visible = false; }); CARROS.forEach(c => { c.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0;
    let caiu = 0, real = -1, din = ['dinamica', 'dinamica_falha', 'misto'].includes(id), morta = false, novo = false;
    const AZ = 0x19c3ff, AM = 0xffb020, VD = 0x3dff9a;
    if (id === 'gancho') {
      // o link 1 já rompeu e o pacote para no corte: a rota ainda aponta para ele
      caiu = 1; morta = true; real = 0;
      const f = mod(lt, 3.0) / 3.0; anda(CAM.p1, Math.min(f * 1.3, 1) * CAM.uBorda, 0xff5a4d, '10.20.30.5', '#ff5a4d');
      anda(CAM.p1, CAM.uBorda - 0.03, 0xd8d8d8); XIS.material.opacity = 0.95; XIS.position.copy(CAM.corte).add(V(0, 0.2, 0));
    } else if (id === 'tabela' || id === 'especifica') {
      real = 0; const f = mod(lt, 4.0) / 4.0; anda(CAM.p1, f, AZ, '10.20.30.5', '#19c3ff');
      if (id === 'especifica') { real = 0; anda(CAM.p2, mod(f + 0.5, 1), VD, '10.20.99.7', '#3dff9a'); }
    } else if (id === 'padrao') { real = 2; const f = mod(lt, 3.0) / 3.0; anda(CAM.prov, f, AM, '203.0.113.10', '#ffb020'); anda(CAM.p1, mod(f + 0.4, 1), AZ); }
    else if (id === 'estatica') real = -1;
    else if (id === 'estatica_limite') {
      // a obra rompe o link 1; a rota estática continua apontando para ele e os pacotes param no corte
      caiu = ease(clamp((lt - d * 0.2) / 0.8)); morta = caiu > 0.5; real = 0;
      for (let i = 0; i < 3; i++) { const f = mod(lt * 0.28 + i * 0.33, 1); anda(CAM.p1, Math.min(f, caiu > 0.5 ? CAM.uBorda - 0.025 * i : 1), caiu > 0.5 ? 0xff5a4d : AZ, i === 0 && caiu > 0.5 ? 'caminho morto' : null, '#ff5a4d'); }
      if (caiu > 0.5) { XIS.material.opacity = 0.95; XIS.position.copy(CAM.corte).add(V(0, 0.2, 0)); }
    } else if (id === 'dinamica') {
      // os roteadores conversam: os avisos (roxos) correm pelos dois caminhos
      [CAM.p1, CAM.p2].forEach((c, k) => { const f = mod(lt * 0.35 + k * 0.5, 1); pulso(c.getPointAt(f), 0xb06bff, 0.9, 0.35); pulso(c.getPointAt(1 - f), 0xb06bff, 0.9, 0.35); });
      tag(J, 'OSPF', '#b06bff', 0.5);
    } else if (id === 'dinamica_falha') {
      // a obra rompe o link 1; os roteadores recalculam e a linha da tabela troca para o link 2
      caiu = ease(clamp((lt - d * 0.2) / 0.8)); novo = lt > d * 0.2 + 1.2; real = 0;
      if (caiu > 0.5) { XIS.material.opacity = 0.95; XIS.position.copy(CAM.corte).add(V(0, 0.2, 0)); }
      for (let i = 0; i < 3; i++) { const f = mod(lt * 0.28 + i * 0.33, 1); if (novo) anda(CAM.p2, f, VD, i === 0 ? 'desvio' : null, '#3dff9a'); else anda(CAM.p1, Math.min(f, caiu > 0.5 ? CAM.uBorda - 0.025 * i : 1), AZ); }
      if (caiu > 0.5 && !novo) { const k = clamp((lt - d * 0.2 - 0.4) / 0.8); pulso(CAM.p2.getPointAt(1 - k), 0xb06bff, 0.9, 0.4); }
    } else if (id === 'quando' || id === 'misto' || id === 'resumo' || id === 'proximo_ep') {
      const f = mod(lt * 0.25, 1); anda(CAM.p1, f, AZ); anda(CAM.p2, mod(f + 0.5, 1), VD); anda(CAM.prov, mod(f + 0.25, 1), AM);
      if (id === 'misto') { tag(J, 'estática na ponta', '#ffb020', 0.4); tag(V(0.6, FIB, -2.2), 'dinâmica no núcleo', '#b06bff', 0.4); }
    } else if (id === 'dica') NBT();
    // o link 1: a retroescavadeira puxa e o vão do cabo arrebenta
    MEIO1.visible = caiu < 0.5; QUEBRA.visible = caiu >= 0.5;
    BRACO.userData.b1.rotation.z = 0.3 + 0.38 * Math.sin(Math.PI * Math.min(1, caiu * 1.2)) - 0.1 * (caiu >= 0.5 ? 1 : 0); BRACO.userData.b2.rotation.z = -0.5 + 0.3 * Math.sin(lt * 0.9) * (caiu > 0 ? 0 : 1);
    desenhaPlaca(id, real, din, morta, novo);
    if (id !== 'dica') NBT();
    const close = ['gancho', 'estatica', 'dica'].includes(id);   // árvores, morros e filial somem: ficavam atrás do título (prints 1 e 2)
    M3._fundo.forEach(o => { o.visible = !close; }); M3._tec.visible = id !== 'dica';
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes26 = M3;
})();
