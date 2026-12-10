/* Cena própria do episódio #20 da série "Redes na Prática" (Canal de Wi-Fi congestionado) — 10/12.
   Feita em código (Three.js): o PRÉDIO À NOITE em corte, doze apartamentos abertos na fachada (o #14 foi o escritório,
   o #15 a sala, o #16 o globo, o #17 a rota de luz, o #18 o quarto gamer, o #19 a planta do apartamento):
   - cada apartamento tem o seu roteador, com o número do canal aceso em cima e anéis na cor do canal
     (1 ciano, 6 verde, 11 roxo, 3 vermelho — o vizinho sobreposto);
   - o nosso apartamento (segundo andar, no meio) tem luz quente, mesa com o celular (sinal cheio, velocidade baixa;
     no analisador, o espectro com as redes do prédio);
   - mesmo canal: os anéis se revezam; canal sobreposto: os anéis se cruzam e viram chiado (pontos vermelhos);
   - largura: no 2,4 o anel do nosso roteador engorda com quarenta e invade os vizinhos;
   - DFS: um radar no morro gira e, quando o feixe passa, o 5 GHz do nosso roteador pula de canal.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, CELT, ANEIS, RUIDO, ET, BADGES, RADAR, FEIXE, NOSSO5;
  const COR = { 1: 0x19c3ff, 6: 0x2fd36b, 11: 0xa45bff, 3: 0xff3a3a }, CSS = { 1: '#19c3ff', 6: '#3dff9a', 11: '#b06bff', 3: '#ff5a4d' };
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0.02 }, o || {}));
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

  // ---------------------------------------------------------------- prédio (metros): 3 colunas x 4 andares, fachada aberta para +z
  const CW = 2.0, CH = 1.4, CD = 1.6, LAJE = 0.12, BASE = 0.5;
  const COLX = [-2.1, 0, 2.1];
  const yAndar = (k) => BASE + k * (CH + LAJE);
  // canal de cada apartamento [andar][coluna]; o nosso é [1][1]
  const CANAIS = [[6, 1, 11], [3, 1, 6], [11, 1, 6], [1, 11, 6]];
  const NOSSO = { k: 1, c: 1 };
  const rtPos = (k, c) => V(COLX[c] - 0.6, yAndar(k) + 0.75, -0.5);   // apoiado no tampo da estante (0,75 m); antes ficava 10 cm no ar
  const CEL = V(0.45, yAndar(1) + 0.52, 0.25);
  const RADARP = V(5.4, 0, -6.5);

  const M3 = { on: false };
  M3.PECAS = ['predio', 'roteador', 'celular', 'final'];
  M3.CANAIS = CANAIS;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene();
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._vizinhos = [];
    rua(); predio(); CELT = celular(); radar();
    ANEIS = []; for (let i = 0; i < 60; i++) { const a = m(new THREE.RingGeometry(0.9, 1, 64), bas(0xffffff, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); a.visible = false; ANEIS.push(a); }
    RUIDO = []; for (let i = 0; i < 40; i++) { const s = glow(0xff3a3a, 0.08, 0); s.visible = false; CENA.add(s); RUIDO.push(s); }
    BADGES = []; CANAIS.forEach((lin, k) => lin.forEach((ch, c) => { const b = badge(ch); b.position.copy(rtPos(k, c).add(V(0, 0.42, 0))); CENA.add(b); BADGES.push(b); }));
    NOSSO5 = etiqueta(700); ET = { rt: etiqueta(900), cel: etiqueta(900) };
    CENA.updateMatrixWorld(true);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 600);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  // o prédio fica numa cidade de verdade, à noite (biblioteca MUNDO): ruas com calçada e meio-fio, postes com fiação e luz
  // acesa, casas e prédios com janelas acesas, carros; vizinhos dos lados e atrás. O radar fica no morro à direita.
  function rua() {
    const MU = window.MUNDO;
    S.add(MU.ceu('noite')); MU.luzes(S, 'noite', V(0, 3, 0), 14);
    CENA.add(new THREE.HemisphereLight(0xb8c8ff, 0x1a1c24, 0.5));
    CENA.add(MU.chao(600));
    const b = MU.bairro({ x0: -62.1, x1: 62.1, z0: -78.3, z1: 45.9, quadra: 30, rua: 7, seed: 20, noite: true, predios: 0.45, ladoPoste: 1, postesOff: 6, livres: [[-11, -12, 11, 2.2]] });
    CENA.add(b); M3._bairro = b;
    // vizinhos colados: prédio à esquerda e dois atrás (o lado direito fica livre para o radar no morro)
    [[-8.2, -0.8, 9, 6.5, 9.5], [-4, -9.5, 10, 8, 14], [-15, -9, 8, 8, 18]].forEach(([x, z, w, d, h], i) => { const p = MU.predio({ w, d, h, seed: 201 + i, noite: true }); p.position.set(x, 0, z); CENA.add(p); });
    // fachada do nosso prédio: paredes laterais e de fundo de alvenaria (o corte fica só na frente, como numa maquete)
    const par = std(0xb8b2a6, { roughness: 0.9 }), hT = 0.5 + 4 * 1.52 + 0.2;
    m(new THREE.BoxGeometry(0.16, hT, 1.95), par, -3.3, hT / 2, -0.7); m(new THREE.BoxGeometry(0.16, hT, 1.95), par, 3.3, hT / 2, -0.7); m(new THREE.BoxGeometry(6.76, hT, 0.16), par, 0, hT / 2, -1.78);
  }
  function badge(ch) {
    const t = tex(128, 128, (q) => { q.fillStyle = 'rgba(8,12,18,.9)'; q.beginPath(); q.arc(64, 64, 58, 0, 7); q.fill(); q.strokeStyle = CSS[ch]; q.lineWidth = 8; q.stroke(); q.fillStyle = CSS[ch]; q.font = 'bold 64px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(ch), 64, 70); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(0.34, 0.34, 1); s.userData.ch = ch; return s;
  }
  let JANELA, QUADROS, ROUPAS;
  function predio() {
    JANELA = tex(256, 180, (q) => { const g = q.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, '#0a1230'); g.addColorStop(1, '#25305a'); q.fillStyle = g; q.fillRect(0, 0, 256, 180);
      for (let i = 0; i < 9; i++) { const h = 50 + hash(i * 3) * 110, x = i * 30 - 6; q.fillStyle = '#0d1222'; q.fillRect(x, 180 - h, 26, h); for (let j = 0; j < h / 12; j++) for (let l = 0; l < 3; l++) if (hash(i * 50 + j * 3 + l) > 0.55) { q.fillStyle = '#ffd98a'; q.fillRect(x + 3 + l * 8, 180 - h + 5 + j * 12, 4, 5); } }
      q.strokeStyle = '#d8dde4'; q.lineWidth = 8; q.strokeRect(4, 4, 248, 172); q.beginPath(); q.moveTo(128, 4); q.lineTo(128, 176); q.stroke(); });
    QUADROS = [['#e07a3a', '#3a6ae0'], ['#3ab07a', '#e0c23a'], ['#b03a7a', '#3ab0e0']].map(([a, b]) => tex(128, 96, (q) => { q.fillStyle = '#f4efe6'; q.fillRect(0, 0, 128, 96); q.fillStyle = a; q.beginPath(); q.arc(46, 52, 26, 0, 7); q.fill(); q.fillStyle = b; q.fillRect(64, 24, 44, 50); q.strokeStyle = '#2a2420'; q.lineWidth = 8; q.strokeRect(0, 0, 128, 96); }));
    ROUPAS = [{ pele: 0xd9a77f, roupa: 0x2f8f7a, calca: 0x2c3a55, cabelo: 0x3a2618 }, { pele: 0x8d5a3c, roupa: 0xe0a33a, calca: 0x30323a, cabelo: 0x15100c, longo: true }, { pele: 0xf0c6a0, roupa: 0xc4566e, calca: 0x3a3f58, cabelo: 0x6b3d1f, longo: true },
      { pele: 0xb07a52, roupa: 0x4a6fd0, calca: 0x22252c, cabelo: 0x1a120c }, { pele: 0xe8b896, roupa: 0x8a5ad0, calca: 0x3a3a44, cabelo: 0xc9a060, longo: true }, { pele: 0x6a4430, roupa: 0xf2f2f2, calca: 0x2c4a6a, cabelo: 0x0e0a08 }];
    const conc = std(0x8a8f98, { roughness: 0.9 }), larg = COLX.length * CW + 2 * 0.1 + (COLX.length - 1) * 0.1;
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'estrutura';
    for (let k = 0; k <= CANAIS.length; k++) m(new THREE.BoxGeometry(larg, LAJE, CD + 0.2), conc, 0, yAndar(k) - LAJE / 2, -CD / 2 + 0.1, g);   // lajes
    [-3.14, -1.05, 1.05, 3.14].forEach(x => m(new THREE.BoxGeometry(0.1, yAndar(CANAIS.length) - BASE, CD + 0.18), conc, x, BASE + (yAndar(CANAIS.length) - BASE) / 2, -CD / 2 + 0.1, g));   // pilares 1 cm para dentro da borda das lajes
    m(new THREE.BoxGeometry(larg - 0.02, BASE - LAJE, CD + 0.18), std(0x5a5f68), 0, (BASE - LAJE) / 2, -CD / 2 + 0.1, g);   // térreo: sob a primeira laje e 1 cm para dentro (antes dividia o topo e as laterais com ela e piscava)
    m(new THREE.BoxGeometry(larg + 0.2, 0.2, CD + 0.4), conc, 0, yAndar(CANAIS.length) + 0.1, -CD / 2 + 0.1, g);   // platibanda
    M3._solidos.push(g);
    const cores = [0x3a4a6a, 0x5a4a3a, 0x3a5a4a, 0x4a3a5a, 0x5a5a3a, 0x3a5a5a];
    CANAIS.forEach((lin, k) => lin.forEach((ch, c) => {
      const nosso = k === NOSSO.k && c === NOSSO.c, x = COLX[c], y = yAndar(k);
      const ap = new THREE.Group(); CENA.add(ap); ap.userData.nome = `ap${k}${c}`;
      m(new THREE.PlaneGeometry(CW, CH), std(nosso ? 0x6a5040 : cores[(k * 3 + c) % cores.length]), x, y + CH / 2, -CD + 0.01, ap);   // parede do fundo
      // janela no fundo com a cidade
      m(new THREE.PlaneGeometry(0.7, 0.5), bas(0xffffff, { map: JANELA }), x + 0.35, y + 0.85, -CD + 0.02, ap);   // a cidade acesa lá fora
      // luz da casa
      const luz = new THREE.PointLight(nosso ? 0xffc890 : (hash(k * 7 + c) > 0.5 ? 0xffe0b0 : 0xbfd8ff), nosso ? 5 : 1.3, 2.6, 1.6); luz.position.set(x, y + CH - 0.2, -0.6); ap.add(luz);
      // móveis: sofá e estante com o roteador
      m(RB(0.8, 0.32, 0.4, 0.04), std([0x4a6a8a, 0x8a4a4a, 0x4a8a6a, 0x6a6a8a][(k + c) % 4]), x + 0.3, y + 0.16, -CD + 0.3, ap);
      m(RB(0.5, 0.75, 0.3, 0.02), std(0x5a4636), x - 0.6, y + 0.375, -0.5 - 0.0, ap);
      const rt = new THREE.Group(); rt.position.copy(rtPos(k, c)); ap.add(rt);
      m(RB(0.22, 0.04, 0.14, 0.008), std(0x15171b, { roughness: 0.4 }), 0, 0.02, 0, rt);
      [-0.08, 0.08].forEach(xx => m(new THREE.CylinderGeometry(0.006, 0.008, 0.16, 8), std(0x15171b), xx, 0.12, -0.05, rt));
      m(new THREE.BoxGeometry(0.15, 0.004, 0.003), bas(COR[ch], { toneMapped: false }), 0, 0.03, 0.071, rt);
      // 10/12 (pedido: dá pra melhorar): cada apartamento ganha vida: tapete, quadro, planta, luminária, a cidade na
      // janela e um morador com o celular na mão (no sofá ou em pé perto da janela)
      const hk = hash(k * 11 + c * 5 + 1);
      m(new THREE.PlaneGeometry(1.0, 0.6), std([0x8a3a3a, 0x3a5a8a, 0x8a7a3a, 0x4a7a5a][(k * 2 + c) % 4], { roughness: 1 }), x + 0.2, y + 0.004, -CD + 0.75, ap).rotation.x = -Math.PI / 2;
      m(new THREE.PlaneGeometry(0.42, 0.3), bas(0xffffff, { map: QUADROS[(k + c * 2) % QUADROS.length] }), x - 0.25, y + 0.95, -CD + 0.015, ap);
      const vaso = new THREE.Group(); vaso.position.set(x + 0.85, y, -CD + 0.25); ap.add(vaso); m(new THREE.CylinderGeometry(0.07, 0.055, 0.14, 14), std(0xd8d0c4), 0, 0.07, 0, vaso);
      for (let f = 0; f < 6; f++) { const fo = m(new THREE.SphereGeometry(0.06, 10, 8), std(0x2f7a3a, { roughness: 0.8 }), Math.cos(f) * 0.04, 0.2 + (f % 3) * 0.05, Math.sin(f * 2) * 0.04, vaso); fo.scale.set(0.7, 1.4, 0.7); }
      m(new THREE.CylinderGeometry(0.12, 0.16, 0.1, 16, 1, true), std(0xf0e2c0, { side: THREE.DoubleSide, emissive: 0xffd49a, emissiveIntensity: 0.6 }), x + 0.2, y + CH - 0.12, -0.8, ap);
      if (!nosso) {
        const p = pessoa(Object.assign({ pose: hk > 0.4 ? 'sentado' : 'em_pe', nome: 'morador' + k + c }, ROUPAS[(k * 3 + c) % ROUPAS.length]));
        p.scale.setScalar(0.55); ap.add(p);
        if (hk > 0.4) p.position.set(x + 0.3, y + 0.06, -CD + 0.34); else { p.position.set(x + 0.55, y, -CD + 0.6); p.rotation.y = -0.5; }
      }
      if (nosso) ap.userData.nosso = true;
      else M3._vizinhos.push(ap);
      M3._solidos.push(ap);
    }));
  }
  function linhaT(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans", sans-serif`; q.fillText(txt, x, y); }
  function celular() {
    // o celular na mão da moradora do nosso apartamento (em pé, perto do sofá): nada de celular em suporte ou no ar
    const p = pessoa(Object.assign({ pose: 'em_pe', nome: 'nos' }, { pele: 0xd9a77f, roupa: 0xe07a3a, calca: 0x2c3a55, cabelo: 0x3a2618, longo: true }));
    p.scale.setScalar(0.55); p.position.set(CEL.x, yAndar(NOSSO.k), CEL.z - 0.05); p.rotation.y = -0.15; CENA.add(p); M3._nos = p;
    const t = tela(360, 740);
    p.userData.tela.material = bas(0xffffff, { map: t.k.t, toneMapped: false });
    M3._celTela = p.userData.tela;
    p.userData.tela.parent.rotation.set(0.95, Math.PI, 0); p.userData.tela.parent.position.add(V(0, 0.035, 0.05));   // as mãos seguram a parte de baixo, a tela fica livre   // a tela virada para o rosto dela (de pé para quem olha por cima do ombro)
    M3._solidos.push(p);
    return function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0d1118'; q.fillRect(0, 0, 360, 740);
        if (modo === 'lento') {
          linhaT(q, 'Wi-Fi', 24, 70, '#e8ecf2', 44);
          for (let i = 0; i < 4; i++) { q.fillStyle = '#3dff9a'; q.fillRect(40 + i * 40, 230 - i * 30, 28, 40 + i * 30); }
          linhaT(q, 'sinal: cheio', 30, 320, '#3dff9a', 34);
          q.fillStyle = 'rgba(255,90,77,.12)'; q.beginPath(); q.roundRect(14, 380, 332, 200, 20); q.fill();
          linhaT(q, 'velocidade', 34, 440, '#c9d2df', 30); linhaT(q, '3 Mb/s', 34, 530, '#ff5a4d', 72);
        } else {
          // analisador: o espectro do 2,4 com as redes do prédio (cada uma um morro no seu canal)
          linhaT(q, 'Analisador', 20, 64, '#e8ecf2', 38); linhaT(q, '2,4 GHz', 20, 110, '#9aa7b6', 28);
          const X = (ch) => 30 + (ch - 1) * 25, base = 600;
          q.strokeStyle = '#3a4250'; q.lineWidth = 2; q.beginPath(); q.moveTo(20, base); q.lineTo(340, base); q.stroke();
          const redes = [[1, 300, '#19c3ff'], [1, 220, '#19c3ff'], [1, 160, '#19c3ff'], [3, 260, '#ff5a4d'], [6, 240, '#3dff9a'], [6, 170, '#3dff9a'], [6, 130, '#3dff9a'], [11, 200, '#b06bff'], [11, 150, '#b06bff']];
          redes.forEach(([ch, h, cor]) => { q.strokeStyle = cor; q.lineWidth = 4; q.beginPath(); q.moveTo(X(ch) - 50, base); q.quadraticCurveTo(X(ch), base - h * 1.6, X(ch) + 50, base); q.stroke(); });
          [1, 6, 11].forEach(ch => linhaT(q, String(ch), X(ch) - 8, base + 40, '#c9d2df', 26));
          linhaT(q, 'mais livre: 11', 20, 700, '#b06bff', 32);
        }
      });
    };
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
  function radar() {
    // radar meteorológico de verdade (10/12): torre treliçada, plataforma e a cúpula geodésica branca; dentro dela a
    // antena gira, e o feixe sai como uma fatia translúcida varrendo a cidade
    const g = new THREE.Group(); CENA.add(g); g.position.copy(RADARP); g.userData.nome = 'radar';
    m(new THREE.ConeGeometry(2.2, 1.0, 24), std(0x1c222c), 0, 0.5, 0, g);
    const aco = std(0xc9ced6, { metalness: 0.6, roughness: 0.35 }), H0 = 1.0, H1 = 2.3, L0 = 0.42, L1 = 0.22;
    const canto = (k, y) => { const a = Math.PI / 4 + k * Math.PI / 2, r = L0 + (L1 - L0) * (y - H0) / (H1 - H0); return V(Math.cos(a) * r, y, Math.sin(a) * r); };
    for (let k = 0; k < 4; k++) {
      membro(canto(k, H0), canto(k, H1), 0.018, aco, g);
      for (let n = 0; n < 4; n++) { const y0 = H0 + n * (H1 - H0) / 4, y1 = y0 + (H1 - H0) / 4; membro(canto(k, y0), canto(k + 1, y1), 0.008, aco, g); membro(canto(k + 1, y0), canto(k, y1), 0.008, aco, g); membro(canto(k, y1), canto(k + 1, y1), 0.009, aco, g); }
    }
    m(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 24), aco, 0, H1 + 0.025, 0, g);   // plataforma
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; m(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), aco, Math.cos(a) * 0.48, H1 + 0.12, Math.sin(a) * 0.48, g); }
    const cup = m(new THREE.IcosahedronGeometry(0.55, 2), std(0xf4f6f8, { roughness: 0.45, flatShading: true }), 0, H1 + 0.55, 0, g);
    m(new THREE.IcosahedronGeometry(0.553, 2), new THREE.MeshBasicMaterial({ color: 0x9aa3ae, wireframe: true, transparent: true, opacity: 0.5 }), 0, H1 + 0.55, 0, g);   // costuras dos painéis
    m(new THREE.SphereGeometry(0.035, 10, 8), bas(0xff3a3a, { toneMapped: false }), 0, H1 + 1.12, 0, g);   // luz de balizamento
    const lz = new THREE.PointLight(0xffe0c0, 4, 4, 1.5); lz.position.set(-0.8, 3.2, 1.2); g.add(lz);
    RADAR = new THREE.Group(); RADAR.position.set(0, H1 + 0.55, 0); g.add(RADAR);
    FEIXE = m(new THREE.ConeGeometry(0.6, 7, 24, 1, true), bas(0xff5a4d, { transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 0, 0, 3.5, RADAR);
    FEIXE.rotation.x = -Math.PI / 2;   // o feixe deita e aponta para fora (antes um comentário no meio da linha engolia este giro: o cone ficava em pé)
    M3._solidos.push(g);
  }
  M3.auditoria = function () {
    // móveis e roteadores dentro do próprio apartamento (a caixa do apartamento não invade a coluna vizinha)
    CENA.updateMatrixWorld(true);
    const out = { fora_do_apartamento: [] };
    M3._solidos.filter(o => /^ap\d\d$/.test(o.userData.nome)).forEach(o => { const k = +o.userData.nome[2], c = +o.userData.nome[3], b = new THREE.Box3().setFromObject(o);
      if (b.min.x < COLX[c] - CW / 2 - 0.01 || b.max.x > COLX[c] + CW / 2 + 0.01 || b.min.y < yAndar(k) - 0.01 || b.max.y > yAndar(k) + CH + 0.01) out.fora_do_apartamento.push(o.userData.nome); });
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const PREDIO = { pos: V(0.6, 4.2, 13.0), alvo: V(0, 3.4, 0) };
  const ANDAR = { pos: V(0.3, 3.0, 6.2), alvo: V(0, 2.6, -0.6) };     // o nosso andar e os vizinhos de lado
  const NOSSO_AP = { pos: V(0.2, 2.9, 3.4), alvo: V(-0.2, 2.5, -0.6) };
  function frente(obj, dist, sobe) { const p = new THREE.Vector3(); obj.getWorldPosition(p); const n = V(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion())).normalize(); return { pos: p.clone().addScaledVector(n, dist).add(V(0, sobe, 0)), alvo: p.clone().add(V(0, sobe, 0)) }; }
  // por cima do ombro da moradora, olhando a tela do celular na mão dela (prints: de frente, o tronco tampava tudo)
  const OMBRO = (k) => ({ pos: M3._nos.localToWorld(V(0.26 - 0.03 * k, 1.72 - 0.04 * k, -0.06 + 0.03 * k)), alvo: M3._nos.localToWorld(V(0, 1.3, 0.31)) });
  const RT_FRENTE = () => { const p = rtPos(NOSSO.k, NOSSO.c); return { pos: p.clone().add(V(0.25, 0.25, 1.1)), alvo: p.clone().add(V(0, 0.22, 0)) }; };
  const DFS = { pos: V(1.5, 3.4, 9.0), alvo: V(3.4, 3.4, -3.0) };   // prédio à esquerda, radar no morro à direita (prints 1: o radar ficava fora do quadro)
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return OMBRO(s);
      case 'faixa': return mistura(PREDIO, { pos: V(0.4, 3.8, 11.5), alvo: V(0, 3.2, 0) }, s);
      case 'tres': return mistura({ pos: V(0.4, 3.8, 11.5), alvo: V(0, 3.2, 0) }, PREDIO, s);
      case 'vizinho': return mistura(ANDAR, { pos: V(-0.6, 2.9, 5.4), alvo: V(-0.9, 2.5, -0.6) }, s);
      case 'por_que': return mistura({ pos: V(-0.6, 2.9, 5.4), alvo: V(-0.9, 2.5, -0.6) }, ANDAR, s);
      case 'largura': return mistura(ANDAR, PREDIO, s * 0.6);
      case 'largura5': return mistura(NOSSO_AP, ANDAR, s);
      case 'dfs': return mistura(DFS, { pos: V(1.9, 3.5, 8.4), alvo: V(3.4, 3.4, -3.0) }, s);
      case 'analisador': return OMBRO(s);   // tela acima da legenda (prints 4)
      case 'escolha': return mistura(PREDIO, ANDAR, s * 0.5);
      case 'auto': return RT_FRENTE();
      case 'resumo': return mistura(ANDAR, PREDIO, s);
      case 'proximo_ep': return mistura(PREDIO, ANDAR, s);
      default: return PREDIO;
    }
  }

  // ---------------------------------------------------------------- render
  let NA = 0, NR = 0;
  function anel(c, f, cor, rmax, grossura) { if (NA >= ANEIS.length) return; const a = ANEIS[NA++]; a.visible = true; a.position.copy(c); const r = 0.1 + f * rmax; a.scale.set(r, r, 1); a.material.color.setHex(cor); a.material.opacity = 0.85 * (1 - f);
    a.geometry = geoAnel(grossura || 1); }
  const GEOS = {};
  function geoAnel(g) { return GEOS[g] || (GEOS[g] = new THREE.RingGeometry(1 - 0.1 * g, 1, 64)); }   // grossura do anel = largura do canal
  function emite(k, c, t, ativo, grossura, rmax) { const ch = CANAIS[k][c], p = rtPos(k, c).add(V(0, 0.15, 0.02)); for (let i = 0; i < 2; i++) { const f = mod(t / 1.6 + i / 2 + hash(k * 3 + c) * 0.5, 1); if (ativo) anel(p, f, COR[ch], rmax || 1.3, grossura); } }
  function chiado(centro, t, n, esp) { for (let i = 0; i < n; i++) { if (NR >= RUIDO.length) return; const s = RUIDO[NR++], fase = Math.floor(t * 8); s.visible = true; s.position.copy(centro).add(V((hash(i + fase * 31) - 0.5) * esp, (hash(i * 7 + fase) - 0.5) * esp * 0.6, (hash(i * 3 + fase * 5) - 0.5) * 0.3)); s.material.opacity = 0.9; s.scale.setScalar(0.06 + hash(i + fase) * 0.08); } }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NA = 0; NR = 0; ANEIS.forEach(a => { a.visible = false; }); RUIDO.forEach(s => { s.visible = false; });
    Object.values(ET).forEach(e => { e.material.opacity = 0; }); NOSSO5.material.opacity = 0;
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    let cel = 'lento', badges = true;
    FEIXE.material.opacity = 0; RADAR.rotation.y = t * 0.6;
    const todos = (f) => CANAIS.forEach((lin, k) => lin.forEach((ch, c) => f(k, c, ch)));
    if (id === 'gancho') { cel = 'lento'; badges = false; }
    else if (id === 'faixa') { todos((k, c) => emite(k, c, t, true)); }
    else if (id === 'tres') { todos((k, c, ch) => emite(k, c, t, ch !== 3)); }
    else if (id === 'vizinho' || id === 'por_que') {
      // mesmo canal (o nosso e o de cima, ambos no 1): revezam; o vizinho do lado no 3 cruza e vira chiado
      const tSob = id === 'por_que' ? quando(seg, 'sobreposto') : 0, sob = id === 'vizinho' || lt > tSob - 0.2;
      if (!sob) { const vez = Math.floor(t / 1.2) % 2; emite(1, 1, t, vez === 0); emite(2, 1, t, vez === 1); }
      else { emite(1, 1, t, true); emite(1, 0, t, true); chiado(V(-1.05, yAndar(1) + 0.95, -0.4), t, 26, 0.9); }
    } else if (id === 'largura') {
      const larga = lt > quando(seg, 'quarenta') - 0.2;
      emite(1, 1, t, true, larga ? 4 : 1, larga ? 2.2 : 1.3); todos((k, c) => { if (!(k === 1 && c === 1)) emite(k, c, t, true); });
      if (larga) { chiado(V(-1.05, yAndar(1) + 0.9, -0.4), t, 14, 0.8); chiado(V(1.05, yAndar(1) + 0.9, -0.4), t + 0.3, 14, 0.8); }
    } else if (id === 'largura5') { emite(1, 1, t, true, 3, 1.1); ap(NOSSO5, 0.3, '5 GHz: 80 MHz', '#19c3ff'); }
    else if (id === 'dfs') {
      // quando o feixe do radar varre o prédio, o 5 GHz pula de canal e a rede pisca
      const ang = mod(RADAR.rotation.y, Math.PI * 2), alvoAng = Math.atan2(0 - RADARP.x, 0 - RADARP.z), dA = Math.abs(Math.atan2(Math.sin(ang - alvoAng), Math.cos(ang - alvoAng)));
      FEIXE.material.opacity = 0.1; const pegou = dA < 0.35;
      emite(1, 1, t, true, 2, pegou ? 0.5 : 1.1); if (pegou) for (let i = 0; i < NA; i++) ANEIS[i].material.color.setHex(0xff3a3a);   // a rede pisca (a etiqueta cortava na borda, prints 2)
    } else if (id === 'analisador') { cel = 'analisador'; badges = false; }
    else if (id === 'escolha') { todos((k, c, ch) => emite(k, c, t, true)); }
    else if (id === 'auto') {
      const tf = quando(seg, 'fixe'), fixo = lt > tf - 0.2, seq = [1, 6, 11, 3], ch = fixo ? 11 : seq[Math.floor(lt / 0.8) % 4];
      ap(ET.rt, 0.2, fixo ? 'fixo: canal 11' : 'auto: canal ' + ch, fixo ? '#3dff9a' : '#ffb020'); badges = false;
    } else if (id === 'resumo' || id === 'proximo_ep') { todos((k, c, ch) => emite(k, c, t, ch !== 3)); }
    CELT(cel);
    if (['proximo_ep', 'vizinho', 'dfs'].includes(id)) badges = false;   // números batiam no título (prints 1 e 2)
    BADGES.forEach(b => { b.visible = badges; });
    // close do celular: vizinhos e radar escondidos (nada atrás da tela e do título)
    const close = id === 'gancho' || id === 'analisador' || id === 'auto';
    M3._vizinhos.forEach(o => { o.visible = !close; });
    NOSSO5.position.copy(rtPos(1, 1).add(V(0.55, -0.35, 0.5))); ET.rt.position.copy(rtPos(1, 1).add(V(0.05, 0.3, 0.1)));   // acima do roteador: embaixo saía do quadro (prints 4)
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    Object.values(ET).concat([NOSSO5]).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.034 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes20 = M3;
})();
