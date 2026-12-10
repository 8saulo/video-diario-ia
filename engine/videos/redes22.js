/* Cena própria do episódio #22 da série "Redes na Prática" (NAT e CGNAT) — 10/12.
   Feita em código (Three.js): o BAIRRO EM MAQUETE ao entardecer (o #14 foi o escritório, o #15 a sala, o #16 o globo,
   o #17 a rota de luz, o #18 o quarto gamer, o #19 a planta, o #20 o prédio, o #21 o datacenter):
   - a nossa casa na frente, em corte (sem a parede da frente): câmera de segurança na parede, TV, notebook na mesa e o
     roteador perto da parede do fundo, com a placa do IP da WAN no muro;
   - duas casas vizinhas fechadas; ruas acesas levam as três até a central do provedor (o CGNAT), com a placa do IP
     público; de lá, a rua sobe até o portal da internet; do outro lado, o celular de quem está fora tentando ver a
     câmera;
   - cada pacote leva a etiqueta com o IP de origem, que troca a cada NAT: 192.168.1.20 -> IP da WAN -> 203.0.113.7;
   - abrir porta: uma porta de verdade se abre no muro da casa; com CGNAT, o pedido de fora para na central (X).
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, NBT, FONET, PULSOS, TAGS, XIS, PORTA, PLACA, CONTADOR, CAM = {};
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

  // ---------------------------------------------------------------- bairro (metros): nossa casa na frente (+z), provedor atrás, portal no fundo
  const CASA = { c: V(0, 0, 2.2), w: 2.4, d: 1.6, h: 1.1 };
  const RT = V(-0.8, 0.62, CASA.c.z - CASA.d / 2 + 0.2), CAMERA = V(CASA.w / 2 + 0.006, 0.98, CASA.c.z + CASA.d / 2 - 0.12), NB = V(0.35, 0.5, 2.45);
  const VIZ = [V(-3.4, 0, 0.4), V(3.4, 0, 0.4)];
  const PROV = V(0, 0, -4.2), PORTAL = V(0, 1.9, -9.5), FONE = V(3.4, 0, -7.6);
  const IP = { cam: '192.168.1.20', wanPublico: '198.51.100.23', wanCg: '100.64.12.34', pub: '203.0.113.7', viz: ['100.64.12.35', '100.64.12.36'] };

  const M3 = { on: false };
  M3.PECAS = ['casa', 'roteador', 'globo', 'provedor', 'pc', 'final'];
  M3.IP = IP;
  let NB_TELA, NB_N, FONE_TELA, RTF, RTV, IMG, SOBRE, CSEG, ST_T;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x141a2a); S.fog = new THREE.Fog(0x141a2a, 14, 30);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._longe = [];
    terreno(); casa(); VIZ.forEach((p, i) => vizinha(p, i)); provedor(); portal(); FONET = fone(); ruas(); quintal();
    PULSOS = []; for (let i = 0; i < 60; i++) { const s = glow(LUZ, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    TAGS = []; for (let i = 0; i < 4; i++) TAGS.push(etiqueta(760));
    XIS = xis();
    CENA.updateMatrixWorld(true);
    NB_TELA = new THREE.Vector3(); M3._nbTela.getWorldPosition(NB_TELA);
    NB_N = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    FONE_TELA = new THREE.Vector3(); M3._foneTela.getWorldPosition(FONE_TELA);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 60);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    // o olho da câmera de segurança; a imagem "parada" sai uma vez só, com a cena no estado inicial (sem sorteio)
    CSEG = new THREE.PerspectiveCamera(72, 4 / 3, 0.02, 40); M3._camCorpo.add(CSEG); CSEG.position.set(0, 0, 0.09); CSEG.rotation.set(0, Math.PI, 0);
    CENA.updateMatrixWorld(true); M3._fone.visible = false; R.setRenderTarget(RTF); R.render(S, CSEG); R.setRenderTarget(null); M3._fone.visible = true;
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  function terreno() {
    CENA.add(new THREE.HemisphereLight(0xffe2c8, 0x2a3040, 1.25));
    const sol = new THREE.DirectionalLight(0xffc89a, 1.6); sol.position.set(-6, 6, 6); CENA.add(sol);
    const grama = tex(256, 256, (q) => { q.fillStyle = '#3c5a3a'; q.fillRect(0, 0, 256, 256); for (let i = 0; i < 600; i++) { q.fillStyle = `rgba(${20 + hash(i) * 40},${60 + hash(i + 1) * 50},20,.5)`; q.fillRect(hash(i + 2) * 256, hash(i + 3) * 256, 3, 3); } }, [10, 10]);
    m(new THREE.PlaneGeometry(40, 40), std(0xffffff, { map: grama, roughness: 1 }), 0, 0, -4).rotation.x = -Math.PI / 2;
    // céu de fim de tarde (cúpula com gradiente)
    const ceu = tex(8, 256, (q) => { const g = q.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#1a2440'); g.addColorStop(0.6, '#5a4a6a'); g.addColorStop(1, '#e08a5a'); q.fillStyle = g; q.fillRect(0, 0, 8, 256); });
    const cu = m(new THREE.SphereGeometry(28, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), bas(0xffffff, { map: ceu, side: THREE.BackSide, fog: false }), 0, -0.5, -4);
    cu.material.map.wrapS = THREE.RepeatWrapping;
  }
  function telhado(w, d, cor, pai, y) { const g = new THREE.Shape(); g.moveTo(-w / 2 - 0.1, 0); g.lineTo(0, 0.55); g.lineTo(w / 2 + 0.1, 0); g.lineTo(-w / 2 - 0.1, 0);
    const geo = new THREE.ExtrudeGeometry(g, { depth: d + 0.2, bevelEnabled: false }); geo.translate(0, 0, -(d + 0.2) / 2); return m(geo, std(cor), 0, y, 0, pai); }
  function linhaT(q, txt, x, y, cor, tam, mono) { q.fillStyle = cor; q.font = `bold ${tam || 40}px ${mono ? '"DejaVu Sans Mono", monospace' : '"DejaVu Sans", sans-serif'}`; q.fillText(txt, x, y); }
  function casa() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(CASA.c); g.userData.nome = 'casa';
    const par = std(0xf0e6d8), w = CASA.w, d = CASA.d, h = CASA.h;
    m(new THREE.BoxGeometry(w, 0.06, d), std(0xb89a78), 0, 0.03, 0, g);                       // piso
    m(new THREE.BoxGeometry(w, h, 0.08), par, 0, h / 2, -d / 2 + 0.04, g);                     // fundo
    [-1, 1].forEach(k => m(new THREE.BoxGeometry(0.08, h, d), par, k * (w / 2 - 0.04), h / 2, 0, g));   // laterais (frente aberta: corte)
    m(new THREE.BoxGeometry(w + 0.04, 0.012, d + 0.04), bas(0x5a4a3a), 0, h + 0.006, 0, g);    // borda do corte
    // móveis: mesa com o notebook, TV na lateral, estante do roteador
    m(RB(0.7, 0.04, 0.45, 0.01), std(0x7a5a3a), NB.x - CASA.c.x, 0.48, NB.z - CASA.c.z - 0.05, g);
    [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.13], [0.3, 0.13]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.03, 0.46, 0.03), std(0x4a3a2a), NB.x - CASA.c.x + x, 0.23, NB.z - CASA.c.z - 0.05 + z, g));
    m(new THREE.BoxGeometry(0.04, 0.4, 0.7), std(0x111216), -w / 2 + 0.11, 0.75, 0.05, g); m(new THREE.PlaneGeometry(0.66, 0.36), bas(0x2a4a7a), -w / 2 + 0.132, 0.75, 0.05, g).rotation.y = Math.PI / 2;
    m(RB(0.5, 0.58, 0.28, 0.02), std(0x6a5040), RT.x - CASA.c.x, 0.29, RT.z - CASA.c.z, g);
    M3._solidos.push(g);
    // roteador
    const r = new THREE.Group(); CENA.add(r); r.position.copy(RT); r.userData.nome = 'roteador';
    m(RB(0.24, 0.045, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0, 0.0225, 0, r);
    [-0.09, 0.09].forEach(x => m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(0x15171b), x, 0.13, -0.06, r));
    for (let i = 0; i < 4; i++) m(new THREE.BoxGeometry(0.006, 0.004, 0.003), bas(VERDE, { toneMapped: false }), -0.06 + i * 0.03, 0.03, 0.0815, r);
    M3._solidos.push(r);
    // câmera de segurança do lado de FORA (10/12, pedido do usuário: a câmera existe no vídeo e é a imagem dela que
    // aparece no celular): câmera bullet no canto da parede, de olho no portão; suporte, corpo com aba de sol, lente
    // de vidro, anel de LEDs infravermelhos e o LED de status
    const cm = new THREE.Group(); CENA.add(cm); cm.position.copy(CAMERA); cm.userData.nome = 'camera'; M3._cam = cm;
    const branco = std(0xf2f3f5, { roughness: 0.35, metalness: 0.15 }), grafite = std(0x22252b, { roughness: 0.3, metalness: 0.4 });
    // suporte de verdade, preso na parede (prints: a câmera parecia voando): placa parafusada rente à parede, braço
    // até a articulação de bola e o corpo encaixado nela
    m(RB(0.012, 0.1, 0.07, 0.004), branco, 0.0, 0, 0, cm);
    [[0.034, 0.022], [-0.034, -0.022]].forEach(([y, z]) => m(new THREE.CylinderGeometry(0.004, 0.004, 0.004, 8), grafite, 0.007, y, z, cm).rotation.z = Math.PI / 2);   // parafusos
    const JUNTA = V(0.07, 0.02, 0), ini = V(0.006, 0, 0), dir = JUNTA.clone().sub(ini);
    const br = m(new THREE.CylinderGeometry(0.008, 0.011, dir.length(), 12), branco, 0, 0, 0, cm); br.position.copy(ini).add(JUNTA).multiplyScalar(0.5); br.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
    m(new THREE.SphereGeometry(0.014, 16, 12), grafite, JUNTA.x, JUNTA.y, JUNTA.z, cm);
    const corpo = new THREE.Group(); corpo.position.set(0.075, 0.03, 0); cm.add(corpo); cm.updateMatrixWorld(true); corpo.lookAt(V(CAMERA.x - 0.45, 0.12, CASA.c.z + CASA.d / 2 + 0.95));   // presa na parede lateral (dentro do comprimento dela), lente para o portão; a placa fica atrás do corpo   // +z do corpo = lente, de olho no portão e na calçada (prints q1: olhava para o lado)
    m(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 28), branco, 0, 0, 0, corpo).rotation.x = Math.PI / 2;
    m(RB(0.074, 0.006, 0.14, 0.003), branco, 0, 0.034, 0.0, corpo);   // aba de sol só por cima, recuada: a lente fica livre (prints: a aba tampava a lente)
    m(new THREE.CircleGeometry(0.028, 28), grafite, 0, 0, 0.0755, corpo);
    m(new THREE.SphereGeometry(0.012, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0x0a0d14, { roughness: 0.05, metalness: 0.9 }), 0, 0, 0.0755, corpo).rotation.x = Math.PI / 2;   // lente
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; m(new THREE.CircleGeometry(0.0035, 10), bas(0x3a0d10, { toneMapped: false }), Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.0758, corpo); }
    M3._camLed = m(new THREE.SphereGeometry(0.004, 8, 6), bas(VERDE, { toneMapped: false }), 0.016, -0.018, 0.076, corpo);
    M3._camCorpo = corpo;
    M3._solidos.push(cm);
    // notebook na mesa
    const n = new THREE.Group(); CENA.add(n); n.position.copy(NB); n.rotation.y = 0.15; n.userData.nome = 'notebook';
    m(RB(0.34, 0.016, 0.23, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, n);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.115); tp.rotation.x = -0.18; n.add(tp);
    m(RB(0.34, 0.22, 0.008, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.11, 0, tp);
    const t = tela(1024, 640);
    M3._nbTela = m(new THREE.PlaneGeometry(0.316, 0.198), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.112, 0.0058, tp);
    M3._solidos.push(n);
    NBT = function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0d1118'; q.fillRect(0, 0, 1024, 640); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 70);
        if (modo === 'porta') {
          linhaT(q, 'Roteador · Abrir porta', 24, 48, '#9fc4ff', 32, true);
          [['Serviço', 'câmera'], ['Porta externa', '554'], ['IP interno', IP.cam], ['Porta interna', '554']].forEach(([a, b], i) => { linhaT(q, a, 40, 170 + i * 95, '#8a929e', 32, true); q.fillStyle = 'rgba(255,255,255,.06)'; q.fillRect(420, 128 + i * 95, 560, 58); linhaT(q, b, 440, 170 + i * 95, '#e8ecf2', 34, true); });
          linhaT(q, '✓ regra salva', 40, 580, '#3dff9a', 38, true);
        } else {
          linhaT(q, 'Roteador · Status', 24, 48, '#9fc4ff', 32, true);
          linhaT(q, 'Internet', 40, 170, '#8a929e', 34, true); linhaT(q, 'Conectado', 440, 170, '#3dff9a', 36, true);
          linhaT(q, 'IP da WAN', 40, 300, '#8a929e', 34, true);
          const cg = modo === 'wan_cg'; q.fillStyle = cg ? 'rgba(255,176,32,.15)' : 'rgba(255,255,255,.06)'; q.fillRect(420, 250, 580, 74); linhaT(q, cg ? IP.wanCg : IP.wanPublico, 440, 302, cg ? '#ffb020' : '#e8ecf2', 46, true);
          linhaT(q, 'IP da LAN', 40, 430, '#8a929e', 34, true); linhaT(q, '192.168.1.1', 440, 430, '#e8ecf2', 36, true);
          if (cg) linhaT(q, '100.64 a 100.127: é CGNAT', 40, 570, '#ffb020', 40, true);
        }
      });
    };
    // muro na frente da casa com a placa do IP da WAN e a porta (abrir porta)
    const mu = new THREE.Group(); CENA.add(mu); mu.userData.nome = 'muro';
    [-1, 1].forEach(k => m(new THREE.BoxGeometry(0.85, 0.42, 0.08), std(0xc8b8a0), k * 0.78, 0.21, CASA.c.z + CASA.d / 2 + 0.55, mu));
    PORTA = new THREE.Group(); PORTA.position.set(-0.36, 0, CASA.c.z + CASA.d / 2 + 0.55); mu.add(PORTA);
    m(new THREE.BoxGeometry(0.72, 0.42, 0.04), std(0x4a6a8a, { metalness: 0.3 }), 0.36, 0.21, 0, PORTA);
    m(new THREE.PlaneGeometry(0.3, 0.12), bas(0xffffff, { map: tex(256, 100, (q) => { q.fillStyle = '#0d1219'; q.fillRect(0, 0, 256, 100); q.fillStyle = '#ffb020'; q.font = 'bold 60px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('554', 128, 54); }), toneMapped: false }), 0.36, 0.26, 0.022, PORTA);
    const pl = tela(512, 128); PLACA = pl;
    m(new THREE.PlaneGeometry(0.72, 0.18), bas(0xffffff, { map: pl.k.t, toneMapped: false }), 0.78, 0.27, CASA.c.z + CASA.d / 2 + 0.596, mu);
    M3._solidos.push(mu);
  }
  function vizinha(p, i) {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(p); g.userData.nome = 'vizinha' + i;
    m(new THREE.BoxGeometry(1.8, 1.0, 1.4), std([0xd8c4a8, 0xc8d0d8][i]), 0, 0.5, 0, g);
    telhado(1.8, 1.4, [0xa04a3a, 0x5a6a7a][i], g, 1.0).rotation.y = 0;
    m(new THREE.PlaneGeometry(0.4, 0.3), bas(0xffd890), -0.45, 0.6, 0.705, g); m(new THREE.PlaneGeometry(0.3, 0.55), std(0x5a3a2a), 0.45, 0.28, 0.705, g);
    const pl = tex(512, 128, (q) => { q.fillStyle = '#0d1219'; q.fillRect(0, 0, 512, 128); q.fillStyle = '#ffb020'; q.font = 'bold 54px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(IP.viz[i], 256, 68); });
    g.userData.placa = m(new THREE.PlaneGeometry(0.72, 0.18), bas(0xffffff, { map: pl, toneMapped: false }), 0, 1.12, 0.72, g);
    M3._solidos.push(g); M3._longe.push(g);
  }
  function provedor() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(PROV); g.userData.nome = 'provedor';
    m(new THREE.BoxGeometry(2.4, 2.2, 1.6), std(0x7a828e), 0, 1.1, 0, g);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) m(new THREE.PlaneGeometry(0.36, 0.3), bas(hash(i * 4 + j) > 0.4 ? 0xbfe0ff : 0x2a3444), -0.8 + j * 0.53, 0.55 + i * 0.6, 0.801, g);
    const t = tex(1024, 256, (q) => { q.fillStyle = '#0d1219'; q.fillRect(0, 0, 1024, 256); q.fillStyle = '#19c3ff'; q.font = 'bold 110px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('PROVEDOR · CGNAT', 512, 120); q.fillStyle = '#3dff9a'; q.font = 'bold 80px "DejaVu Sans Mono", monospace'; q.fillText('IP público ' + IP.pub, 512, 225); });
    M3._placaProv = m(new THREE.PlaneGeometry(2.3, 0.58), bas(0xffffff, { map: t, toneMapped: false }), 0, 1.8, 0.805, g);   // placa na fachada (prints 1: em cima do telhado batia no título)
    M3._solidos.push(g); M3._longe.push(g);
  }
  function portal() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(PORTAL); g.userData.nome = 'portal'; M3._portal = g;
    m(new THREE.TorusGeometry(1.5, 0.09, 16, 80), bas(CIANO, { toneMapped: false }), 0, 0, 0, g);
    m(new THREE.CircleGeometry(1.42, 60), bas(0x0a2a4a, { transparent: true, opacity: 0.6, toneMapped: false }), 0, 0, -0.01, g);
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; m(new THREE.SphereGeometry(0.05, 8, 6), bas(0x9ff6ff, { toneMapped: false }), Math.cos(a) * 1.75, Math.sin(a) * 1.75, 0, g); }
    const t = tela(1024, 256); CONTADOR = t;
    m(new THREE.PlaneGeometry(2.6, 0.65), bas(0xffffff, { map: t.k.t, toneMapped: false, transparent: true }), 0, 0, 0.1, g);   // contador dentro do anel
    M3._longe.push(g);
  }
  function fone() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(FONE); g.rotation.y = -0.5; g.userData.nome = 'fone'; M3._fone = g;
    const corpo = new THREE.Group(); corpo.position.set(0, 1.2, 0); corpo.rotation.x = -0.12; g.add(corpo);
    // o celular na mão do usuário (ponto de vista dele): antebraços vindo de baixo, mãos segurando as laterais, polegar
    // na borda. Nada de pedestal nem de celular flutuando.
    const pele = std(0xc99a74, { roughness: 0.55 }), manga = std(0x2f4f7a, { roughness: 0.75 });
    const capsula = (a, b, r, mat) => { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, d.length()), 6, 14), mat); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); corpo.add(o); return o; };
    [-1, 1].forEach(sx => {
      const mao = V(sx * 0.135, -0.11, -0.01), pulso = V(sx * 0.2, -0.3, 0.12), cot = V(sx * 0.3, -0.78, 0.62);
      capsula(pulso, cot, 0.058, manga); capsula(mao, pulso, 0.045, pele);
      const pm = m(RB(0.06, 0.13, 0.05, 0.02), pele, mao.x, mao.y + 0.02, mao.z - 0.01, corpo); pm.rotation.z = sx * 0.15;
      capsula(V(sx * 0.125, -0.06, 0.02), V(sx * 0.1, 0.02, 0.03), 0.016, pele);   // polegar na borda da tela
      for (let k = 0; k < 3; k++) capsula(V(sx * 0.13, 0.03 - k * 0.05, -0.03), V(sx * 0.105, 0.035 - k * 0.05, -0.035), 0.013, pele);   // dedos por trás
    });
    m(RB(0.24, 0.48, 0.025, 0.03), std(0x15171b, { roughness: 0.3, metalness: 0.4 }), 0, 0, 0, corpo);
    const t = tela(360, 720);
    M3._foneTela = m(new THREE.PlaneGeometry(0.22, 0.44), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0, 0.0135, corpo);
    // a imagem da câmera ocupa a janela de 332 x 250 px da tela (de 14,100 a 346,350)
    RTF = new THREE.WebGLRenderTarget(512, 384); RTV = new THREE.WebGLRenderTarget(512, 384); RTF.texture.colorSpace = RTV.texture.colorSpace = THREE.SRGBColorSpace;
    const iw = 0.22 * 332 / 360, ih = 0.44 * 250 / 720, iy = 0.22 - 0.44 * 225 / 720;
    IMG = m(new THREE.PlaneGeometry(iw, ih), bas(0xffffff, { map: RTF.texture, toneMapped: false }), 0, iy, 0.0138, corpo);
    SOBRE = tela(512, 384); m(new THREE.PlaneGeometry(iw, ih), bas(0xffffff, { map: SOBRE.k.t, transparent: true, toneMapped: false, depthWrite: false }), 0, iy, 0.0141, corpo);
    M3._solidos.push(g); M3._longe.push(g);
    return function (modo) {
      // a imagem é a da câmera de verdade (renderizada do ponto de vista dela): travada e escurecida quando não
      // conecta, ao vivo com o relógio andando quando funciona
      const ok = modo.startsWith('ok');
      IMG.material.map = ok ? RTV.texture : RTF.texture; IMG.material.color.setHex(ok ? 0xffffff : 0x6a6f78);
      t.desenha(modo, (q) => {
        q.fillStyle = '#0d1118'; q.fillRect(0, 0, 360, 720); linhaT(q, 'Câmera do portão', 24, 70, '#e8ecf2', 32);
        q.fillStyle = '#05070a'; q.fillRect(14, 100, 332, 250);
        if (ok) { linhaT(q, '● AO VIVO', 30, 410, '#3dff9a', 34); linhaT(q, modo.slice(3), 30, 460, '#e8ecf2', 30, true); }
        else { linhaT(q, 'Sem conexão', 30, 410, '#ff5a4d', 36); linhaT(q, 'imagem parada', 30, 455, '#8a929e', 28); linhaT(q, '18:42:07', 30, 500, '#8a929e', 30, true); }
        linhaT(q, IP.pub + ':554', 30, 620, '#9aa7b6', 30, true);
      });
      SOBRE.desenha(modo + Math.floor((ST_T || 0) * 4) % 8, (q) => {
        q.clearRect(0, 0, 512, 384); if (ok) { q.fillStyle = 'rgba(0,0,0,.45)'; q.fillRect(10, 10, 170, 40); q.fillStyle = '#ff3a3a'; q.beginPath(); q.arc(32, 30, 9, 0, 7); q.fill(); linhaT(q, 'REC', 50, 42, '#ffffff', 28); return; }
        q.fillStyle = 'rgba(5,8,12,.35)'; q.fillRect(0, 0, 512, 384);
        const a0 = (Math.floor((ST_T || 0) * 4) % 8) / 8 * Math.PI * 2; q.lineWidth = 12; q.lineCap = 'round';
        for (let k = 0; k < 8; k++) { q.strokeStyle = `rgba(255,255,255,${0.15 + 0.85 * ((k + 1) / 8)})`; const a = a0 + k / 8 * Math.PI * 2; q.beginPath(); q.moveTo(256 + Math.cos(a) * 34, 192 + Math.sin(a) * 34); q.lineTo(256 + Math.cos(a) * 56, 192 + Math.sin(a) * 56); q.stroke(); }
        linhaT(q, 'carregando...', 170, 300, '#e8ecf2', 32);
      });
    };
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
  function ruas() {
    // ruas acesas no chão (fitas) e os caminhos dos pacotes no ar, um pouco acima delas
    const fita = (pts) => { const c = rota(pts.map(p => V(p.x, 0.012, p.z)), 0.6); const o = m(new THREE.TubeGeometry(c, 200, 0.06, 6, false), bas(0x3a6a8a, { toneMapped: false })); o.scale.y = 0.2; return o; };
    const yA = 0.28, zFundo = CASA.c.z - CASA.d / 2 - 0.15;
    const casaProv = [V(RT.x, RT.y + 0.12, RT.z), V(RT.x, yA, RT.z - 0.05), V(RT.x, yA, zFundo), V(RT.x, yA, -1.6), V(-0.3, yA, PROV.z + 0.95)];
    const viz = (p, k) => [V(p.x, yA, p.z - 0.75), V(p.x, yA, -1.4), V(k * 0.6, yA, PROV.z + 0.95)];
    const provPortal = [V(0, yA, PROV.z + 0.95), V(0, yA, PROV.z - 0.2), V(0, 2.4, PROV.z - 0.2), V(0, 2.4, PROV.z - 1.4), V(0, PORTAL.y, PORTAL.z + 0.6), V(0, PORTAL.y, PORTAL.z - 0.3)];
    const portalFone = [V(0, PORTAL.y, PORTAL.z - 0.3), V(0.6, PORTAL.y, PORTAL.z - 0.8), V(FONE.x, PORTAL.y - 0.4, PORTAL.z), V(FONE.x - 0.05, 1.25, FONE.z - 0.25)];
    [casaProv, viz(VIZ[0], -1), viz(VIZ[1], 1)].forEach(pts => M3._longe.push(fita(pts)));
    // caminhos completos (de dentro para fora)
    const camPts = [V(CAMERA.x, CAMERA.y, CAMERA.z + 0.2), V(CAMERA.x, 0.62, CAMERA.z + 0.25), V(RT.x + 0.15, RT.y + 0.1, RT.z + 0.15)].concat(casaProv);
    CAM.casa = rota(camPts.concat(provPortal.slice(1)), 0.25);
    CAM.viz = VIZ.map((p, k) => rota(viz(p, k ? 1 : -1).concat(provPortal.slice(1)), 0.25));
    CAM.fora = rota(portalFone.slice().reverse().concat(provPortal.slice().reverse().slice(1)), 0.25);   // do celular de fora até o provedor
    CAM.foraCasa = rota(portalFone.slice().reverse().concat(provPortal.slice().reverse().slice(1)).concat(casaProv.slice().reverse().slice(1)).concat([V(RT.x + 0.15, RT.y + 0.1, RT.z + 0.15), V(CAMERA.x, 0.62, CAMERA.z + 0.25), V(CAMERA.x, CAMERA.y, CAMERA.z + 0.2)]), 0.25);
    // pontos de troca de etiqueta: saída do roteador e saída do provedor
    const N = 600, perto = (c, p) => { let b = 0, bd = 1e9; for (let k = 0; k <= N; k++) { const d = c.getPointAt(k / N).distanceTo(p); if (d < bd) { bd = d; b = k / N; } } return b; };
    CAM.uRt = perto(CAM.casa, V(RT.x, yA, RT.z - 0.05)); CAM.uProv = perto(CAM.casa, V(0, 2.4, PROV.z - 0.2)); CAM.uVizProv = CAM.viz.map(c => perto(c, V(0, 2.4, PROV.z - 0.2)));
    CAM.uForaProv = perto(CAM.foraCasa, V(0, yA, PROV.z + 0.95));
  }
  function quintal() {
    // o que a câmera vê: o portão, a calçada, um poste aceso, a caixa de correio e um gato que passa (só ao vivo)
    const q = new THREE.Group(); CENA.add(q); q.userData.nome = 'quintal';
    m(new THREE.BoxGeometry(5, 0.02, 0.7), std(0x8d8f94, { roughness: 0.9 }), 0, 0.01, CASA.c.z + CASA.d / 2 + 1.0, q);   // calçada
    m(new THREE.BoxGeometry(5, 0.012, 1.0), std(0x34373d, { roughness: 0.95 }), 0, 0.006, CASA.c.z + CASA.d / 2 + 1.85, q);   // rua
    const po = V(1.6, 0, CASA.c.z + CASA.d / 2 + 1.25); m(new THREE.CylinderGeometry(0.025, 0.035, 1.5, 12), std(0x3a3f48, { metalness: 0.5 }), po.x, 0.75, po.z, q);
    m(new THREE.BoxGeometry(0.22, 0.05, 0.1), std(0x3a3f48), po.x - 0.1, 1.5, po.z, q); m(new THREE.SphereGeometry(0.05, 12, 8), bas(0xffe2a8, { toneMapped: false }), po.x - 0.18, 1.47, po.z, q);
    const lp = new THREE.PointLight(0xffd29a, 1.6, 3, 1.6); lp.position.set(po.x - 0.18, 1.4, po.z); q.add(lp);
    m(RB(0.12, 0.16, 0.08, 0.01), std(0xc0392b), -0.95, 0.5, CASA.c.z + CASA.d / 2 + 0.6, q); m(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), std(0x2a2d33), -0.95, 0.21, CASA.c.z + CASA.d / 2 + 0.62, q);
    // gato (corpo, cabeça, orelhas, rabo): anda pela calçada quando a imagem está ao vivo
    const gato = new THREE.Group(); CENA.add(gato); M3._gato = gato; const pelo = std(0xe08a3a, { roughness: 0.8 });
    const cg = m(new THREE.CapsuleGeometry(0.035, 0.1, 6, 12), pelo, 0, 0.07, 0, gato); cg.rotation.z = Math.PI / 2;
    m(new THREE.SphereGeometry(0.035, 14, 10), pelo, 0.085, 0.1, 0, gato); [-1, 1].forEach(k => m(new THREE.ConeGeometry(0.012, 0.025, 8), pelo, 0.09, 0.14, k * 0.018, gato));
    [[-0.04, -0.02], [-0.04, 0.02], [0.04, -0.02], [0.04, 0.02]].forEach(([x, z]) => m(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), pelo, x, 0.025, z, gato));
    const rabo = m(new THREE.CapsuleGeometry(0.009, 0.09, 4, 8), pelo, -0.09, 0.11, 0, gato); rabo.rotation.z = -0.7;
    gato.visible = false;
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.6, 0.6, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    const dentro = { roteador: 'casa', camera: 'casa', notebook: 'casa' };
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) { if (dentro[cx[a].n] === cx[b].n || dentro[cx[b].n] === cx[a].n) continue; if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n); }
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const BAIRRO = { pos: V(2.0, 6.8, 9.0), alvo: V(0, 0.6, -2.8) };
  const CASA_PLANO = { pos: V(0.4, 3.2, 7.6), alvo: V(0, 0.45, 2.3) };   // muro e placas inteiros no quadro (prints 1: cortados embaixo)
  const PROV_PLANO = { pos: V(2.9, 3.4, 1.2), alvo: V(0, 1.3, -4.4) };
  const PORTAL_PLANO = { pos: V(1.8, 2.8, -4.4), alvo: V(0, 1.9, -9.5) };
  const NB_FRENTE = (dist) => ({ pos: NB_TELA.clone().addScaledVector(NB_N, dist), alvo: NB_TELA.clone().add(V(0, -0.03, 0)) });
  const FONE_FRENTE = (dist) => { const n = V(Math.sin(-0.5), 0, Math.cos(-0.5)); return { pos: FONE_TELA.clone().addScaledVector(n, dist).add(V(0, -0.06, 0)), alvo: FONE_TELA.clone().add(V(0, -0.06, 0)) }; };
  const CAM_FRENTE = (dist) => { const p = new THREE.Vector3(); M3._camCorpo.getWorldPosition(p); const n = V(0, 0, 1).applyQuaternion(M3._camCorpo.getWorldQuaternion(new THREE.Quaternion())); n.y = 0; n.normalize(); const lado = V(-n.z, 0, n.x); return { pos: p.clone().addScaledVector(n, dist).addScaledVector(lado, -dist * 0.5).add(V(0, 0.06, 0)), alvo: p.clone().add(V(0, -0.075, 0)) }; };   // de frente para a lente, a câmera no meio do quadro
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': { const tc = d * 0.4; if (lt < tc) { const k = ease(lt / tc); return mistura(CAM_FRENTE(0.75), CAM_FRENTE(0.6), k); } return FONE_FRENTE(1.6 - 0.06 * clamp((lt - tc) / (d - tc))); }   // primeiro a câmera do portão, depois o celular travado
      case 'privado': return mistura(CASA_PLANO, { pos: V(0.2, 2.9, 7.0), alvo: V(0, 0.45, 2.3) }, s);
      case 'nat': return mistura(CASA_PLANO, BAIRRO, s * 0.7);
      case 'porta': return mistura({ pos: V(0.6, 2.6, 6.9), alvo: V(0, 0.4, 2.8) }, CASA_PLANO, s);
      case 'falta': return mistura({ pos: V(3.2, 2.6, 2.6), alvo: V(0, 1.4, -9.5) }, { pos: V(3.0, 2.5, 2.0), alvo: V(0, 1.4, -9.5) }, s);   // portal pequeno entre título e legenda (prints 1: o anel enchia a tela)
      case 'cgnat': return mistura(BAIRRO, PROV_PLANO, s * 0.6);
      case 'faixa': return mistura(BAIRRO, { pos: V(1.0, 5.6, 7.6), alvo: V(0, 0.6, -1.2) }, s);
      case 'como_ver': return NB_FRENTE(0.8 - 0.05 * s);
      case 'comparar': return mistura(CASA_PLANO, BAIRRO, s);
      case 'porque_falha': return mistura(PORTAL_PLANO, PROV_PLANO, s);
      case 'saidas': return mistura(BAIRRO, CASA_PLANO, s * 0.5);
      case 'resumo': return mistura(CASA_PLANO, BAIRRO, s);
      case 'proximo_ep': return FONE_FRENTE(1.4 - 0.06 * s);   // fim do vídeo: o celular com a câmera funcionando
      default: return BAIRRO;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function voa(c, u, cor, tam, tag, corTag) { if (u < 0 || u > 1) return; const p = c.getPointAt(u); pulso(p, cor, 0.95, tam); for (let k = 1; k <= 4; k++) { const v = u - 0.01 * k; if (v >= 0) pulso(c.getPointAt(v), cor, 0.55 - 0.1 * k, tam * (1 - 0.15 * k)); }
    if (tag && NT < TAGS.length) { const e = TAGS[NT++]; e.userData.poe(tag, corTag || '#e8ecf2'); e.material.opacity = 1; e.position.copy(p).add(V(0, 0.32, 0)); } }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; PULSOS.forEach(p => { p.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0;
    const ORDEM = ['gancho', 'privado', 'nat', 'porta', 'falta', 'cgnat', 'faixa', 'como_ver', 'comparar', 'porque_falha', 'saidas', 'resumo', 'proximo_ep'];
    const cg = ORDEM.indexOf(id) >= ORDEM.indexOf('cgnat') || id === 'gancho';   // a partir do CGNAT a WAN é 100.64 (o gancho já é o caso real)
    const wan = cg ? IP.wanCg : IP.wanPublico;
    const tagCasa = (u) => u < CAM.uRt ? [IP.cam, '#3dff9a'] : (!cg || u < CAM.uProv) ? [wan, cg ? '#ffb020' : '#19c3ff'] : [IP.pub, '#19c3ff'];
    let nb = cg ? 'wan_cg' : 'wan', fone = 'erro', porta = 0, contador = '';
    if (id === 'gancho') fone = 'erro';
    else if (id === 'privado') { const f = mod(lt, 2.4) / 2.4; voa(CAM.casa, f * CAM.uRt, VERDE, 0.09, IP.cam, '#3dff9a'); }
    else if (id === 'nat') { const f = mod(lt, 3.6) / 3.6, u = f * CAM.uProv; const [tg, c] = tagCasa(u); voa(CAM.casa, u, CIANO, 0.1, tg, c); }
    else if (id === 'porta') {
      // sem CGNAT: a porta se abre e o pedido de fora chega na câmera
      porta = ease(clamp((lt - quando(seg, 'abrir') + 0.2) / 0.8)); nb = 'porta';
      if (porta > 0.9) { const f = mod(lt, 3.0) / 3.0; voa(CAM.foraCasa, f, AMBAR, 0.1, f > 0.8 ? IP.cam + ':554' : null, '#ffb020'); fone = 'ok'; }   // etiqueta só perto da casa (prints 2: passava no título)
    } else if (id === 'falta') contador = 'IPv4 livres: 0';
    else if (id === 'cgnat' || id === 'faixa') {
      // três casas, três WANs 100.64 diferentes, e todas saem do provedor com o mesmo IP público
      const f = mod(lt, 3.2) / 3.2, uc = CAM.uRt + f * (1 - CAM.uRt); const [tg, c] = tagCasa(uc); voa(CAM.casa, uc, CIANO, 0.1, tg, c);
      CAM.viz.forEach((cv, k) => { const g = mod(f + 0.33 * (k + 1), 1); voa(cv, g, CIANO, 0.1, id === 'cgnat' ? (g < CAM.uVizProv[k] ? IP.viz[k] : IP.pub) : null, g < CAM.uVizProv[k] ? '#ffb020' : '#19c3ff'); });
    } else if (id === 'como_ver') nb = 'wan_cg';
    else if (id === 'comparar') { const f = mod(lt, 3.6) / 3.6, u = CAM.uRt + f * (1 - CAM.uRt); const [tg, c] = tagCasa(u); voa(CAM.casa, u, CIANO, 0.1, tg, c); }
    else if (id === 'porque_falha') {
      // com CGNAT, o pedido de fora para no provedor: ele não sabe para qual casa mandar
      porta = 1; const f = mod(lt, 2.6) / 2.6, u = Math.min(f * 1.2, 1) * CAM.uForaProv; voa(CAM.foraCasa, u, AMBAR, 0.1);
      if (f > 0.83) { XIS.material.opacity = 0.95; XIS.position.copy(CAM.foraCasa.getPointAt(CAM.uForaProv)).add(V(0, 0.5, 0)); }
    } else if (id === 'saidas') { const f = mod(lt, 3.6) / 3.6; voa(CAM.casa, f, VERDE, 0.1); fone = 'ok'; }   // sem etiqueta: ela caía em cima do painel (prints 3)
    else if (id === 'resumo') { const f = mod(lt, 3.6) / 3.6; voa(CAM.casa, f, CIANO, 0.1); CAM.viz.forEach((cv, k) => voa(cv, mod(f + 0.33 * (k + 1), 1), CIANO, 0.1)); }
    ST_T = t;
    if (id === 'proximo_ep') fone = 'ok 18:4' + (3 + Math.floor(lt / 60)) + ':' + String(Math.floor(lt) % 60).padStart(2, '0');   // ao vivo: o relógio anda
    const vivo = id === 'proximo_ep';
    M3._gato.visible = vivo; if (vivo) { const u = mod(lt / 7, 1); M3._gato.position.set(-1.4 + 3.0 * u, 0.02, CASA.c.z + CASA.d / 2 + 1.0); }
    M3._camLed.material.color.setHex(Math.floor(t * 2) % 2 ? VERDE : 0x0e3a1c);
    NBT(nb); FONET(fone);
    if (vivo) {   // a imagem ao vivo sai do olho da câmera, com a cena inteira visível (antes dos cortes do plano principal)
      M3._solidos.forEach(o => { o.visible = true; }); M3._longe.forEach(o => { o.visible = true; }); M3._fone.visible = false; PULSOS.forEach(p => { p.visible = false; });
      R.setRenderTarget(RTV); R.render(S, CSEG); R.setRenderTarget(null);
    }
    PORTA.rotation.y = -porta * 1.3;
    PLACA.desenha('wan' + wan, (q) => { q.fillStyle = '#0d1219'; q.fillRect(0, 0, 512, 128); q.fillStyle = cg ? '#ffb020' : '#19c3ff'; q.font = 'bold 54px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(wan, 256, 68); });
    VIZ.forEach((p, i) => { const o = M3._solidos.find(s => s.userData.nome === 'vizinha' + i); o.userData.placa.visible = cg; });
    CONTADOR.desenha('c' + contador, (q) => { q.clearRect(0, 0, 1024, 256); if (!contador) return; q.fillStyle = 'rgba(8,12,18,.9)'; q.beginPath(); q.roundRect(40, 30, 944, 190, 40); q.fill(); q.strokeStyle = '#ff5a4d'; q.lineWidth = 10; q.stroke(); q.fillStyle = '#ff5a4d'; q.font = 'bold 110px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(contador, 512, 130); });
    // closes no celular de fora e no notebook: o resto some (nada atrás do título)
    const closeNb = id === 'como_ver', closeFone = (id === 'gancho' && lt >= d * 0.4) || id === 'proximo_ep';
    M3._longe.forEach(o => { o.visible = !closeNb; });
    M3._solidos.forEach(o => { if (closeFone && o.userData.nome !== 'fone') o.visible = false; else if (!M3._longe.includes(o)) o.visible = true; });
    // painéis e títulos: o portal e o celular de fora ficavam atrás deles (prints 1); no próximo ep, só a casa
    const DIAG = ['privado', 'nat', 'porta', 'cgnat', 'faixa', 'comparar', 'porque_falha', 'saidas', 'resumo'];
    if (DIAG.includes(id)) { M3._portal.visible = false; M3._fone.visible = false; }
    M3._placaProv.visible = id === 'porque_falha';   // nas outras cenas a placa caía atrás do painel (prints 2)
    if (id === 'gancho' && lt < d * 0.4) { M3._fone.visible = false; M3._portal.visible = false; }   // no close da câmera do portão
    if (id === 'falta') { M3._solidos.forEach(o => { o.visible = false; }); M3._longe.forEach(o => { o.visible = o === M3._portal; }); }
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes22 = M3;
})();
