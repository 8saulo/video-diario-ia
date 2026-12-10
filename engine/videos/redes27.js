/* Cena própria do episódio #27 da série "Redes na Prática" (OSPF e o custo do enlace) — refeita em 10/12 (pedido do
   usuário: cenário novo, no lugar do pátio de canos).
   Feita em código (Three.js): a SALA DE EQUIPAMENTOS do provedor, com piso elevado e fileiras de racks ao fundo:
   - três racks de porta aberta com os roteadores R1, R2 e R3 (chassi com cartões de 10G ópticos e de 1G de cobre);
   - os enlaces de 10G são fibras (aqua) que sobem para a eletrocalha aramada e vão por cima, de R1 a R3 e de R3 a
     R2; o enlace de 1G é o cabo de cobre (laranja) direto de R1 a R2 pela canaleta do piso, na frente;
   - em cada enlace, o mostrador do custo; os pulsos de luz correm só pelo caminho de menor soma (nos dois, se
     empatar): com a referência padrão, 1 + 1 = 2 contra 1, e o tráfego vai pelo cobre; com a referência de 100G,
     10 + 10 = 20 contra 100, e vai pela fibra;
   - a mesa do NOC mostra a configuração do R1 (reference-bandwidth, ip ospf cost) e o show ip ospf interface; no
     "mude em todos", o R2 com referência antiga fica com o X.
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


  // ---------------------------------------------------------------- a sala (metros): R1 à esquerda, R2 à direita, R3 no fundo; fibra de 10G via R3 pela eletrocalha, cobre de 1G direto pelo piso
  const R1 = V(-1.4, 0, 0.3), R2 = V(1.4, 0, 0.3), R3 = V(0, 0, -1.2);   // mais juntos: R1 e R2 cortavam nas bordas (prints 1)
  const YC = 0.75, PAINEL = V(-1.2, 0, 1.6);
  // custos por fase: padrão (ref 100M) e corrigido (ref 100G); manual e ECMP mexem só no enlace de cobre
  const CUSTO = { padrao: { grosso: 1, fino: 1 }, novo: { grosso: 10, fino: 100 }, manual: { grosso: 10, fino: 200 }, ecmp: { grosso: 10, fino: 20 } };

  const M3 = { on: false };
  M3.PECAS = ['patio', 'painel', 'final'];
  M3.CUSTO = CUSTO;
  let CASCA, R, S, C, W, H, ST, PORT, GLOW, CENA, PULSOS, TAGS, XIS, CANOS = {}, CONT = {}, TELA, AVISOS = [];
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
    M3._solidos = []; M3._fundo = [];
    mundo(); sala(); [['R1', R1], ['R2', R2], ['R3', R3]].forEach(([n, p]) => tanque(n, p)); canos(); painel();
    PULSOS = []; for (let i = 0; i < 90; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    TAGS = []; for (let i = 0; i < 6; i++) TAGS.push(etiqueta(760));
    XIS = xis();
    CENA.updateMatrixWorld(true);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 600);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };

  // a sala de equipamentos fica dentro de um POP de verdade, num prédio da cidade (biblioteca MUNDO): céu, ruas, casas,
  // prédios, postes com fiação. O prédio aparece fechado no começo do gancho e se abre até ficar em corte (paredes baixas).
  function mundo() {
    const MU = window.MUNDO;
    S.add(MU.ceu('dia')); MU.luzes(S, 'dia', V(0, 0, 0), 20);
    CENA.add(MU.chao(600));
    const b = MU.bairro({ x0: -62.1, x1: 62.1, z0: -76.2, z1: 48.0, quadra: 30, rua: 7, seed: 27, predios: 0.35, ladoPoste: 1, postesOff: 10, livres: [[-17, -16, 17, 3.2]] });
    CENA.add(b); M3._bairro = b;
    CASCA = MU.casca({ x0: -3.75, x1: 3.75, z0: -4.1, z1: 2.55, h: 3.0, base: 0.0, cor: 0xc9cdd2, porta: [-2.4, 1.1],
      janelas: { frente: [[1.6, 1.4]], fundo: [], esq: [[-0.8, 1.0]], dir: [[-0.8, 1.0]] } });
    CENA.add(CASCA); CASCA.userData.nome = 'pop';
    const pl = tex(512, 96, (q) => { q.fillStyle = '#0f2f4f'; q.fillRect(0, 0, 512, 96); q.fillStyle = '#ffffff'; q.font = 'bold 56px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('POP', 256, 52); });
    m(new THREE.PlaneGeometry(1.6, 0.3), std(0xffffff, { map: pl }), -0.4, 2.6, 2.62, CASCA.userData.partes.paredesG);
    // vizinhos de parede com parede e prédios atrás: o POP numa quadra cheia, nada de lote vazio em volta
    [[-8.6, 0, 9.4, 8.2, 2], [8.6, 0, 9.4, 8.2, 1], [-16.2, 0, 5.8, 8, 1], [16.2, 0, 5.8, 8, 2]].forEach(([x, z, w, d, and], i) => { const c = MU.casa({ w, d, andares: and, seed: 271 + i }); c.position.set(x, 0, z - 1.4); CENA.add(c); });
    [[0, -12.5, 14, 9, 7.5], [-13, -13, 10, 10, 10], [13, -13, 10, 10, 6]].forEach(([x, z, w, d, h], i) => { const p = MU.predio({ w, d, h, seed: 275 + i }); p.position.set(x, 0, z); CENA.add(p); });
  }
  function sala() {
    CENA.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2a30, 0.45));
    [[-2, -1], [2, -1], [0, 1.4]].forEach(([x, z]) => { const p = new THREE.PointLight(0xeef4ff, 2.2, 6, 1.6); p.position.set(x, 2.7, z); CENA.add(p); });
    // piso elevado antiestático (placas grandes de 60 cm, cinza-azulado com veios), as placas perfuradas na frente dos
    // racks e a faixa amarela e preta de segurança em volta da fileira
    const piso = tex(512, 512, (q) => { q.fillStyle = '#7d8590'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { const k = hash(i * 3.1); q.fillStyle = k > 0.5 ? `rgba(255,255,255,${0.03 + hash(i) * 0.04})` : `rgba(0,0,0,${0.03 + hash(i) * 0.05})`; q.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 3 + k * 6, 2); }
      q.strokeStyle = 'rgba(40,44,52,.55)'; q.lineWidth = 3; q.strokeRect(1, 1, 254, 254); q.strokeRect(257, 1, 254, 254); q.strokeRect(1, 257, 254, 254); q.strokeRect(257, 257, 254, 254); }, [6.2, 5.5]);
    m(new THREE.PlaneGeometry(7.5, 6.65), std(0xffffff, { map: piso, roughness: 0.55, metalness: 0.05 }), 0, 0.004, -0.775).rotation.x = -Math.PI / 2;
    const faixa = tex(256, 32, (q) => { for (let i = 0; i < 16; i++) { q.fillStyle = i % 2 ? '#141414' : '#f0c020'; q.beginPath(); q.moveTo(i * 16, 32); q.lineTo(i * 16 + 16, 0); q.lineTo(i * 16 + 32, 0); q.lineTo(i * 16 + 16, 32); q.fill(); } }, [12, 1]);
    [[0, -2.75, 6.6, 0], [0, 2.05, 6.6, 0]].forEach(([x, z, L]) => m(new THREE.PlaneGeometry(L, 0.08), std(0xffffff, { map: faixa }), x, 0.008, z).rotation.x = -Math.PI / 2);
    // ar-condicionado de precisão e extintor (sala de equipamentos de verdade)
    const crac = new THREE.Group(); crac.position.set(-3.25, 0, -1.2); CENA.add(crac);
    m(RB(0.6, 1.9, 0.9, 0.02), std(0xe6e8ea, { roughness: 0.5 }), 0, 0.95, 0, crac);
    for (let i = 0; i < 10; i++) m(new THREE.BoxGeometry(0.01, 0.02, 0.8), std(0x9aa0a8), 0.31, 0.3 + i * 0.12, 0, crac);
    m(new THREE.PlaneGeometry(0.16, 0.1), bas(0x3dff9a, { toneMapped: false }), 0.305, 1.55, 0.2, crac).rotation.y = Math.PI / 2;
    const ext = new THREE.Group(); ext.position.set(3.45, 0, 1.6); CENA.add(ext);
    m(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 16), std(0xd02020, { roughness: 0.35 }), 0, 0.55, 0, ext); m(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8), std(0x222), 0, 0.84, 0, ext);
    const grel = tex(128, 128, (q) => { q.fillStyle = '#8a9099'; q.fillRect(0, 0, 128, 128); q.fillStyle = '#3a3f47'; for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) q.fillRect(6 + i * 15, 6 + k * 15, 10, 10); });
    [R1, R2, R3].forEach(p => m(new THREE.PlaneGeometry(0.6, 0.6), std(0xffffff, { map: grel }), p.x, 0.003, p.z + 0.65).rotation.x = -Math.PI / 2);
    // fileiras de racks ao fundo e parede (somem nos closes)
    const fr = std(0x1b1f25, { metalness: 0.5, roughness: 0.45 }), fe = frente('cego', 512, 1024);
    for (let i = -5; i <= 5; i++) { const o = m(new THREE.BoxGeometry(0.58, 1.6, 0.6), [fr, fr, fr, fr, std(0xffffff, { map: fe }), fr], i * 0.62, 0.8, -3.4); M3._fundo.push(o); }
  }
  function frente(tipo, w, h) {
    // frontal do roteador: cartões de linha com portas, LEDs e, no 10G, as portas ópticas (SFP+)
    return tex(w, h, (q) => {
      q.fillStyle = '#20252c'; q.fillRect(0, 0, w, h);
      if (tipo === 'cego') { for (let i = 0; i < 18; i++) { q.fillStyle = i % 3 ? '#2a3038' : '#323944'; q.fillRect(14, 20 + i * 54, w - 28, 46); q.fillStyle = hash(i) > 0.5 ? '#3dff9a' : '#19c3ff'; q.fillRect(30, 38 + i * 54, 8, 8); } return; }
      q.fillStyle = '#2f3640'; q.fillRect(10, 10, w - 20, 120); q.fillStyle = '#e8ecf2'; q.font = 'bold 54px "DejaVu Sans", sans-serif'; q.fillText(tipo, 30, 90);
      for (let c = 0; c < 6; c++) {
        const y = 160 + c * 140; q.fillStyle = '#2a3038'; q.fillRect(14, y, w - 28, 124); q.fillStyle = '#8f98a4'; q.font = 'bold 22px "DejaVu Sans", sans-serif'; q.fillText(c < 2 ? '10G' : '1G', 24, y + 26);
        for (let k = 0; k < 8; k++) { const x = 30 + k * 58; q.fillStyle = '#07080a'; q.fillRect(x, y + 40, 44, 48); if (c < 2) { q.fillStyle = '#c9ced6'; q.fillRect(x + 4, y + 44, 36, 40); q.fillStyle = '#07080a'; q.fillRect(x + 10, y + 52, 10, 24); q.fillRect(x + 24, y + 52, 10, 24); } else { q.fillStyle = '#c9a33a'; for (let p = 0; p < 4; p++) q.fillRect(x + 6 + p * 9, y + 44, 5, 5); }
          q.fillStyle = hash(c * 8 + k) > 0.35 ? '#3dff9a' : '#ffb020'; q.fillRect(x + 16, y + 96, 12, 8); }
      }
      q.fillStyle = '#15181d'; q.fillRect(14, h - 150, w - 28, 136); for (let i = 0; i < 10; i++) { q.fillStyle = '#0a0c10'; q.beginPath(); q.arc(50 + i * 46, h - 82, 16, 0, Math.PI * 2); q.fill(); }
    });
  }
  function tanque(n, p) {
    // o rack do roteador: estrutura, porta de vidro aberta, chassi com os cartões e a plaquinha com o nome
    const g = new THREE.Group(); g.position.copy(p); CENA.add(g); g.userData.nome = n;
    const aco = std(0x1b1f25, { metalness: 0.55, roughness: 0.4 });
    [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.04, 1.6, 0.04), aco, x, 0.8, z, g));
    m(new THREE.BoxGeometry(0.58, 0.04, 0.58), aco, 0, 1.6, 0, g); m(new THREE.BoxGeometry(0.58, 0.06, 0.58), aco, 0, 0.03, 0, g);
    m(new THREE.BoxGeometry(0.02, 1.56, 0.56), std(0x262b33, { metalness: 0.4 }), -0.2915, 0.8, 0, g); m(new THREE.BoxGeometry(0.02, 1.56, 0.56), std(0x262b33, { metalness: 0.4 }), 0.2915, 0.8, 0, g);   // laterais por fora das colunas (na mesma face piscavam)
    const ch = frente(n, 512, 1100);
    m(new THREE.BoxGeometry(0.48, 1.03, 0.45), std(0x20252c, { metalness: 0.4 }), 0, 0.85, -0.02, g);
    m(new THREE.PlaneGeometry(0.48, 1.03), std(0xffffff, { map: ch, roughness: 0.5, emissive: 0xffffff, emissiveMap: ch, emissiveIntensity: 0.25 }), 0, 0.85, 0.206, g);
    const porta = new THREE.Group(); porta.position.set(0.29, 0, 0.29); porta.rotation.y = -1.9; g.add(porta);
    m(new THREE.BoxGeometry(0.56, 1.5, 0.015), std(0x9fc4ff, { transparent: true, opacity: 0.18, roughness: 0.1 }), -0.28, 0.8, 0, porta);
    const t = tex(256, 128, (q) => { q.fillStyle = '#0b0f16'; q.beginPath(); q.roundRect(0, 0, 256, 128, 20); q.fill(); q.fillStyle = n === 'R3' ? '#19c3ff' : '#3dff9a'; q.font = 'bold 88px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(n, 128, 68); });
    m(new THREE.PlaneGeometry(0.36, 0.18), bas(0xffffff, { map: t, toneMapped: false }), 0, 1.5, 0.30, g);
    M3._solidos.push(g);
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
  function contador(n, p) {
    // o mostrador do custo, pendurado na eletrocalha (ou num pedestal, no cabo do piso)
    const g = new THREE.Group(); g.position.copy(p); g.scale.setScalar(0.95); CENA.add(g);
    m(new THREE.BoxGeometry(0.03, 0.3, 0.03), std(0x5a606a), 0, 0.15, 0, g);
    m(RB(0.62, 0.3, 0.06, 0.02), std(0x15171b), 0, 0.42, 0, g);
    const t = tela(512, 240); m(new THREE.PlaneGeometry(0.58, 0.27), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.42, 0.032, g);
    CONT[n] = { g, t };
  }
  function canos() {
    // 10G: fibra óptica (aqua) de R1 sobe para a eletrocalha, vai até o R3 e desce; R3 → R2 igual. 1G: cabo de cobre
    // (laranja) direto de R1 a R2, pela canaleta do piso na frente
    const YT = 1.95, top = (p) => V(p.x, 1.62, p.z - 0.12);
    CANOS.g1 = rota([top(R1).add(V(0.12, 0, 0)), V(R1.x + 0.12, YT, R1.z - 0.12), V(R1.x + 0.12, YT, R3.z), V(R3.x - 0.12, YT, R3.z), top(R3).add(V(-0.12, 0, 0.12))], 0.15);
    CANOS.g2 = rota([top(R3).add(V(0.12, 0, 0.12)), V(R3.x + 0.12, YT, R3.z), V(R2.x - 0.12, YT, R3.z), V(R2.x - 0.12, YT, R2.z - 0.12), top(R2).add(V(-0.12, 0, 0))], 0.15);
    const fp = (p, s) => V(p.x + s * 0.18, 0.5, p.z + 0.23);
    CANOS.f = rota([fp(R1, 1), V(R1.x + 0.18, 0.5, R1.z + 0.45), V(R1.x + 0.18, 0.05, R1.z + 0.6), V(R1.x + 0.18, 0.05, 1.05), V(R2.x - 0.18, 0.05, 1.05), V(R2.x - 0.18, 0.05, R2.z + 0.6), V(R2.x - 0.18, 0.5, R2.z + 0.45), fp(R2, -1)], 0.1);
    const fibra = std(0x2ad4d0, { roughness: 0.35, emissive: 0x0a3a3a }), cobre = std(0xff8a2a, { roughness: 0.5, emissive: 0x3a1a00 });
    [CANOS.g1, CANOS.g2].forEach(c => { m(new THREE.TubeGeometry(c, 260, 0.03, 12, false), fibra); });
    m(new THREE.TubeGeometry(CANOS.f, 260, 0.014, 8, false), cobre);
    // eletrocalha aramada (rails + travessas) por cima de tudo
    const ec = std(0x9aa4b0, { metalness: 0.7, roughness: 0.3 });
    const trilho = (a, b) => { const L = a.distanceTo(b), o = m(new THREE.BoxGeometry(0.02, 0.02, L), ec, (a.x + b.x) / 2, a.y, (a.z + b.z) / 2); o.lookAt(b); const n = Math.floor(L / 0.18); for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); const tr = m(new THREE.BoxGeometry(0.3, 0.012, 0.012), ec, p.x, p.y - 0.04, p.z); tr.lookAt(p.clone().add(b.clone().sub(a))); tr.rotateY(Math.PI / 2); } };
    const Y0 = 1.92, L1 = V(R1.x + 0.12, Y0, R1.z + 0.1), L2 = V(R1.x + 0.12, Y0, R3.z), L3 = V(R2.x - 0.12, Y0, R3.z), L4 = V(R2.x - 0.12, Y0, R2.z + 0.1);
    [[L1, L2], [L2, L3], [L3, L4]].forEach(([a, b]) => { const d = b.clone().sub(a).normalize(), s = V(-d.z, 0, d.x).multiplyScalar(0.14); trilho(a.clone().add(s), b.clone().add(s)); trilho(a.clone().sub(s), b.clone().sub(s)); });
    [L2, L3, V(0, Y0, R3.z)].forEach(p => m(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 6), ec, p.x, Y0 + 0.45, p.z));
    // canaleta do piso para o cobre
    const k = m(new THREE.BoxGeometry(R2.x - R1.x - 0.3, 0.04, 0.1), std(0x5a606a, { transparent: true, opacity: 0.5 }), 0, 0.03, 1.05);
    // etiquetas de banda
    const rot = (s, cor, w) => tex(w || 512, 110, (q) => { q.fillStyle = '#0b0f16'; q.beginPath(); q.roundRect(0, 0, w || 512, 110, 22); q.fill(); q.strokeStyle = cor; q.lineWidth = 8; q.stroke(); q.fillStyle = cor; q.font = 'bold 64px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s, (w || 512) / 2, 58); });
    [['10G fibra', CANOS.g1.getPointAt(0.3).add(V(0, 0.22, 0.0)), '#2ad4d0'], ['10G fibra', CANOS.g2.getPointAt(0.7).add(V(0, 0.22, 0.0)), '#2ad4d0'], ['1G cobre', V(-0.55, 0.22, 1.12), '#ff9a3d']].forEach(([s, p, c]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: rot(s, c, 512), transparent: true, depthWrite: false })); sp.scale.set(0.5, 0.107, 1); sp.position.copy(p); CENA.add(sp); });
    contador('g1', CANOS.g1.getPointAt(0.5).add(V(0, 0.08, 0))); contador('g2', CANOS.g2.getPointAt(0.5).add(V(0, 0.08, 0))); contador('f', V(0.25, 0.05, 1.12));
  }
  function painel() {
    // a mesa do NOC: o operador e o monitor com a configuração do R1
    const g = new THREE.Group(); g.position.copy(PAINEL); g.rotation.y = 0.25; CENA.add(g); g.userData.nome = 'painel'; M3._painelG = g;
    m(RB(1.0, 0.04, 0.5, 0.01), std(0x3a4048), 0, 0.74, -0.05, g); [[-0.46, -0.22], [0.46, -0.22], [-0.46, 0.15], [0.46, 0.15]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.03, 0.72, 0.03), std(0x2a2d33), x, 0.36, z, g));
    m(new THREE.BoxGeometry(0.04, 0.2, 0.04), std(0x222), 0, 0.86, -0.18, g);
    m(RB(0.86, 0.56, 0.06, 0.02), std(0x15171b), 0, 1.25, -0.2, g);
    TELA = tela(1024, 660); M3._tela = m(new THREE.PlaneGeometry(0.8, 0.515), bas(0xffffff, { map: TELA.k.t, toneMapped: false }), 0, 1.25, -0.168, g);
    M3._solidos.push(g);
  }
  function desenhaTela(modo) {
    TELA.desenha(modo, (q) => {
      q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 1024, 660); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 76);
      q.font = 'bold 40px "DejaVu Sans Mono", monospace'; q.fillStyle = '#9fc4ff'; q.fillText('R1 · OSPF', 24, 54);
      const L = modo === 'referencia' ? [['router ospf 1', '#e8ecf2'], [' auto-cost reference-bandwidth 100', '#ffb020'], ['', ''], ['100 M / 1 G  = 0,1 → 1', '#ff5a4d'], ['100 M / 10 G = 0,01 → 1', '#ff5a4d']]
        : modo === 'correcao' ? [['router ospf 1', '#e8ecf2'], [' auto-cost reference-bandwidth 100000', '#3dff9a'], ['', ''], ['100 G / 1 G  = 100', '#ffb020'], ['100 G / 10 G = 10', '#19c3ff']]
        : modo === 'manual' ? [['interface do cabo de 1G', '#e8ecf2'], [' ip ospf cost 200', '#3dff9a'], ['', ''], ['principal: 10 + 10 = 20', '#19c3ff'], ['reserva:   200', '#ffb020']]
        : [['show ip ospf interface', '#e8ecf2'], ['', ''], ['para R3 (10G)  custo 10', '#19c3ff'], ['R3 para R2     custo 10', '#19c3ff'], ['para R2 (1G)   custo 100', '#ffb020']];
      L.forEach(([s, c], i) => { q.fillStyle = c; q.fillText(s, 24, 160 + i * 96); });
    });
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.35, 0.35, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n);
    out.escolha = {}; Object.keys(CUSTO).forEach(k => { const g = 2 * CUSTO[k].grosso, f = CUSTO[k].fino; out.escolha[k] = g < f ? 'grosso' : f < g ? 'fino' : 'os dois'; });
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const LARGO = { pos: V(0, 5.6, 8.4), alvo: V(0, 1.55, -0.3) };   // sala inteira entre o título e a legenda
  const DIAG = { pos: V(0, 5.9, 8.4), alvo: V(0, 2.6, -0.3) };   // R1 e R2 inteiros sob a legenda (prints 4)
  const TELA_F = (d, sobe) => { const p = new THREE.Vector3(); M3._tela.getWorldPosition(p); const n = V(Math.sin(0.25), 0, Math.cos(0.25)); return { pos: p.clone().addScaledVector(n, d), alvo: p.clone().add(V(0, sobe, 0)) }; };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return u < 0.45 ? mistura({ pos: V(7.5, 5.2, 14.5), alvo: V(0, 1.4, -0.6) }, LARGO, ease(u / 0.45)) : mistura(LARGO, { pos: V(0, 5.45, 8.15), alvo: V(0, 1.55, -0.3) }, ease((u - 0.45) / 0.55));   // o POP fechado na rua, depois aberto
      case 'o_que': case 'todos': case 'empate': case 'proximo_ep': return mistura(LARGO, { pos: V(0, 5.45, 8.15), alvo: V(0, 1.55, -0.3) }, s);
      case 'dica': return mistura(TELA_F(2.35, -0.12), TELA_F(2.25, -0.12), s);   // tela inteira entre título e legenda (prints 1: cortada)
      default: return mistura(DIAG, { pos: V(0, 5.75, 8.15), alvo: V(0, 2.6, -0.3) }, s);
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.35 : dy, 0)); }
  function flui(c, t, n, cor, tam, vel) { for (let i = 0; i < n; i++) pulso(c.getPointAt(mod(t * vel + i / n, 1)), cor, 0.9, tam); }
  function mostra(n, v, cor, sub) { CONT[n].t.desenha(v + cor + (sub || ''), (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 512, 240); q.strokeStyle = cor; q.lineWidth = 10; q.strokeRect(5, 5, 502, 230); q.fillStyle = '#8a929e'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(sub || 'custo', 256, 64); q.fillStyle = cor; q.font = 'bold 120px "DejaVu Sans Mono", monospace'; q.fillText(String(v), 256, 196); }); }
  const ORDEM = ['gancho', 'o_que', 'custo', 'formula', 'referencia', 'empate', 'efeito', 'correcao', 'todos', 'manual', 'ecmp', 'dica', 'resumo', 'proximo_ep'];
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; PULSOS.forEach(p => { p.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0;
    const ab = id === 'gancho' ? clamp((lt / d - 0.2) / 0.35) * 0.85 : 0.85; window.MUNDO.abre(CASCA, ab);   // em corte: sobra a parede baixa
    const io = ORDEM.indexOf(id), iC = ORDEM.indexOf('correcao');
    // fase dos custos: padrão até a correção; na correção muda no meio; manual e ECMP têm os seus
    let fase = io < iC ? 'padrao' : 'novo';
    if (id === 'correcao') fase = lt > quando(seg, 'cem') ? 'novo' : 'padrao';
    if (id === 'manual') fase = lt > d * 0.35 ? 'manual' : 'novo';
    if (id === 'ecmp') fase = 'ecmp';
    if (id === 'o_que' || id === 'custo') fase = 'novo';   // o exemplo da narração (10 + 10 = 20 contra 100) bate com os mostradores
    const c = CUSTO[fase], somaG = 2 * c.grosso, somaF = c.fino, vai = somaG < somaF ? 'grosso' : somaF < somaG ? 'fino' : 'os dois';
    const AZ = 0x19c3ff, AM = 0xffa31a;
    mostra('g1', c.grosso, '#19c3ff'); mostra('g2', c.grosso, '#19c3ff'); mostra('f', c.fino, '#ffb020', fase === 'manual' ? 'custo (manual)' : 'custo');
    if (id === 'todos') { mostra('g2', 1, '#ff5a4d', 'R2: ref antiga'); XIS.material.opacity = 0.9; XIS.position.copy(R2).setY(1.9); }
    // o fluxo: só no caminho de menor soma (ou nos dois, se empatar)
    if (id !== 'todos') {
      if (vai !== 'fino') { flui(CANOS.g1, lt, 12, AZ, 0.2, 0.35); flui(CANOS.g2, lt, 12, AZ, 0.2, 0.35); }
      if (vai !== 'grosso') flui(CANOS.f, lt, 16, AM, vai === 'fino' ? 0.16 : 0.12, vai === 'fino' ? 0.55 : 0.35);
    } else { flui(CANOS.g1, lt, 12, AZ, 0.2, 0.35); flui(CANOS.f, lt, 8, 0xff5a4d, 0.14, 0.5); }
    if (id === 'gancho' && lt > d * 0.5) { tag(CANOS.g1.getPointAt(0.45), 'cabo de 10 giga: parado', '#9aa7b6', 0.35); tag(CANOS.f.getPointAt(0.5), 'cabo de 1 giga: lotado', '#ff9a3d', 0.4); }
    if (id === 'o_que') { tag(CANOS.g1.getPointAt(0.5), 'enlace = custo', '#19c3ff', 0.45); tag(CANOS.f.getPointAt(0.5), 'enlace = custo', '#ffb020', 0.45); }
    if (id === 'custo' || id === 'efeito' || id === 'resumo') tag(R3.clone().setY(2.2), 'via R3: ' + somaG + ' · direto: ' + somaF, '#e8ecf2', 0.2);
    if (id === 'manual' && fase === 'manual') tag(V(-0.6, 0.05, 1.05), 'ip ospf cost 200', '#3dff9a', 0.35);
    desenhaTela(id === 'referencia' || (id === 'correcao' && fase === 'padrao') ? 'referencia' : id === 'correcao' ? 'correcao' : id === 'manual' ? 'manual' : 'dica');
    const close = id === 'dica';
    M3._painelG.visible = close;   // o painel só aparece na dica: nos planos largos cortava na borda (prints 1)
    M3._fundo.forEach(o => { o.visible = false; });   // galpões e postes ficavam atrás do título (prints 2)
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes27 = M3;
})();
