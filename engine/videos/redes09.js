/* Cena própria do episódio #09 da série "Redes na Prática" (Emenda por fusão na prática) — 05/12.
   Dia, na rua: o cabo do backbone rompido entre dois postes e, embaixo, a tenda laranja do técnico com a bancada de
   emenda — as duas pontas do cabo abertas (tubos loose com gel), a máquina de fusão (tampa, eletrodos, tela com as
   câmeras X/Y e a perda estimada, forno), o clivador, o alicate decapador, o álcool isopropílico, os lenços, o
   recipiente de descarte e a caixa de emenda com a bandeja. À parte, um macro gigante das duas fibras de vidro entre
   os eletrodos, com o arco elétrico fundindo as pontas.
   Tudo é geometria em código e função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, RUA, BANCADA, MACRO, REPARO, ROMPIDO;
  let FADE, SP, CL, TUB, CAPA, LENCO, CACO, MAC, FIBRA_E, FIBRA_D, ALICATE, TEC, MICRO, MIC, CLV;
  const LARANJA = 0xff7a1a, AZUL = 0x2f7bff, VERDE = 0x2fd36b, AMARELO = 0xf2c230, CINZA = 0x3a3f48, CIANO = 0x7fe0ff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || RUA).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 64, r, 8, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  // peças para o CRIVO de colisão (engine.js → colisoes): sólidas não podem ser atravessadas pelas móveis
  const SOL = [], MOV = [];
  function solido(o, nome) { o.userData.nome = nome; SOL.push(o); return o; }
  function movel(o, nome) { o.userData.nome = nome; MOV.push(o); return o; }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }
  function etiqueta(txt, cor, alt, pai, larg) {
    const L = larg || 512, k = canvasTex(L, 128), g = k.g;
    g.font = 'bold 60px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8,12,18,.78)'; g.beginPath(); g.roundRect(6, 14, L - 12, 100, 50); g.fill();
    g.strokeStyle = cor; g.lineWidth = 5; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, depthWrite: false, depthTest: false })); s.renderOrder = 20;
    s.scale.set(alt * L / 128, alt, 1); (pai || RUA).add(s); return s;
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
  const MESA_Y = 0.78;                          // tampo da bancada
  const TOPO = MESA_Y + 0.1;                    // topo da máquina de fusão
  const FY = TOPO + 0.009;                      // altura das fibras dentro da máquina
  const TENDA = 1.2, TENDA_Y = 2.25;            // meia largura e altura da tenda
  const POSTE_A = V(-4, 0, -5), POSTE_B = V(26, 0, -5), CABO_Y = 7.2, QUEBRA_X = 8.5;
  const CL_P = V(0.2, MESA_Y, 0.17), ALC_P = V(-0.47, MESA_Y, 0.1), DESC_P = V(0.5, MESA_Y, -0.17), CEO_P = V(0.42, MESA_Y, 0.04);
  const CABO_E = V(-0.25, MESA_Y + 0.012, -0.22), CABO_D = V(0.25, MESA_Y + 0.012, -0.22);
  const MACRO_P = V(-220, 0, 0);                // macro: o vidro de 125 µm vira 10 cm
  const MICRO_P = V(0, 0, 220);                 // visão do microscópio da máquina (imagem realista das câmeras X e Y)

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['rompimento', 'maquina', 'cabo', 'tubete', 'fibra', 'clivador', 'forno', 'ceo', 'descarte', 'bancada', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.fog = new THREE.FogExp2(0xbcd3ea, 0.008);
    RUA = new THREE.Group(); BANCADA = new THREE.Group(); MACRO = new THREE.Group(); MICRO = new THREE.Group(); S.add(RUA, MACRO, MICRO); RUA.add(BANCADA);
    MACRO.position.copy(MACRO_P); MICRO.position.copy(MICRO_P);
    ceuDeDia(); luzesDoDia(); chaoERua(); postesECabo(); vanDoTecnico(); tendaLaranja(); bancadaDeEmenda();
    SP = maquinaDeFusao(); CL = clivador(); ALICATE = alicate(); alcoolELencos(); descarte(); caixaDeEmenda(); pontasDoCabo();
    MAC = macroFusao(); TEC = tecnico(); MIC = microscopio(); CLV = clivagemMicro();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.005, 1200);   // o céu (raio 400 na origem) fica a até 620 m do macro
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.12, W, H);
    S.add(C);
    M3.colisao = { solidos: SOL, moveis: MOV };
    FADE = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bas(0xffffff, { transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    FADE.renderOrder = 999; FADE.visible = false; C.add(FADE);
    { const dz = 0.02, h = 2 * dz * Math.tan(C.fov * Math.PI / 360);   // enche o quadro; com o deslocamento do retrato, sobe 12% da altura
      FADE.position.set(0, PORT ? 0.12 * h : 0, -dz); FADE.scale.set(h * C.aspect * 1.01, h * 1.01, 1); }
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- céu, luzes
  function ceuDeDia() {
    const t = tex(16, 512, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#3f7fc4'); r.addColorStop(0.6, '#86b4e0'); r.addColorStop(1, '#c9dcef'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
    S.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), bas(0xffffff, { map: t, side: THREE.BackSide, fog: false })));
    for (let i = 0; i < 9; i++) {   // nuvens: discos achatados lá no alto (hash fixo)
      const n = new THREE.Group(), a = hash(i) * Math.PI * 2, r = 180 + hash(i + 5) * 120;
      for (let k = 0; k < 5; k++) m(new THREE.SphereGeometry(10 + hash(i * 7 + k) * 8, 12, 8), bas(0xf4f7fb, { fog: false, transparent: true, opacity: 0.85 }), k * 11 - 22, hash(k + i) * 4, hash(k * 3 + i) * 6, n);
      n.scale.set(1, 0.35, 0.6); n.position.set(Math.cos(a) * r, 90 + hash(i + 11) * 50, Math.sin(a) * r); S.add(n);
    }
  }
  function luzesDoDia() {
    S.add(new THREE.HemisphereLight(0xcfe3ff, 0x5b5040, 1.6));
    const sol = new THREE.DirectionalLight(0xfff1dc, 2.6); sol.position.set(8, 14, 6); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 40 });
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02; S.add(sol, sol.target);
    const sob = new THREE.PointLight(0xfff4e6, 1.6, 3, 1.5); sob.position.set(0.2, 1.9, 0.5); BANCADA.add(sob);   // a tenda difunde a luz
  }

  // ---------------------------------------------------------------- rua
  function chaoERua() {
    const grama = tex(256, 256, (g) => { g.fillStyle = '#5f8a3e'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${30 + hash(i) * 50},${70 + hash(i + 3) * 60},20,.5)`; g.fillRect(hash(i + 7) * 256, hash(i + 9) * 256, 2, 3); } }, [24, 24]);
    m(new THREE.PlaneGeometry(200, 200), std(0xffffff, { map: grama, roughness: 1 }), 0, 0, 0).rotation.x = -Math.PI / 2;
    const calc = tex(256, 256, (g) => { g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 64, 0, 2, 256); g.fillRect(0, i * 64, 256, 2); } }, [60, 2]);
    sombra(m(new THREE.BoxGeometry(200, 0.04, 4.4), std(0xffffff, { map: calc, roughness: 0.9 }), 0, 0.02, -0.6), true);
    const asf = tex(256, 64, (g) => { g.fillStyle = '#3a3c40'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#e8e2c8'; g.fillRect(0, 30, 120, 4); }, [40, 1]);
    m(new THREE.PlaneGeometry(200, 8), std(0xffffff, { map: asf, roughness: 0.95 }), 0, 0.005, -7).rotation.x = -Math.PI / 2;
    m(new THREE.BoxGeometry(200, 0.16, 0.2), std(0xcfc9bd), 0, 0.08, -2.9);   // meio-fio
    // casas do outro lado da rua (o bairro onde o cabo chega)
    const cores = [0xe8d7b0, 0xd9a68a, 0xc7d4c0, 0xf0ece0, 0xb8c8dc, 0xe2c6a0];
    for (let i = 0; i < 12; i++) { const x = -40 + i * 8.5, h = 3 + hash(i) * 2.5, cor = cores[i % cores.length];
      sombra(m(new THREE.BoxGeometry(7, h, 6), std(cor, { roughness: 0.9 }), x, h / 2, -16), true);
      m(new THREE.ConeGeometry(5.2, 1.6, 4), std(0x8a3d2c, { roughness: 0.8 }), x, h + 0.8, -16).rotation.y = Math.PI / 4;
      m(new THREE.PlaneGeometry(1.1, 1.2), std(0x2b3a4c, { roughness: 0.3 }), x - 1.5, h * 0.55, -12.98);
      m(new THREE.PlaneGeometry(1, 2), std(0x5a3a28), x + 1.6, 1, -12.98); }
  }
  function poste(p) {
    const g = new THREE.Group(); g.position.copy(p); RUA.add(g);
    sombra(m(new THREE.CylinderGeometry(0.11, 0.16, 9, 12), std(0xa9a49a, { roughness: 0.95 }), 0, 4.5, 0, g));
    m(new THREE.BoxGeometry(1.4, 0.12, 0.12), std(0x8f8a80), 0, 8.4, 0, g);
    m(new THREE.BoxGeometry(0.14, 0.1, 0.1), std(0x6f6a62), 0, CABO_Y + 0.08, 0.14, g);   // braçadeira do cabo
    return g;
  }
  function postesECabo() {
    poste(POSTE_A); poste(POSTE_B);
    const preto = std(0x16181c, { roughness: 0.55 });
    // rompido: as duas pontas pendem com as fibras abertas (gancho)
    ROMPIDO = new THREE.Group(); RUA.add(ROMPIDO);
    const pe = [V(POSTE_A.x, CABO_Y, POSTE_A.z + 0.2), V(2, CABO_Y - 0.5, -4.8), V(QUEBRA_X - 0.6, CABO_Y - 0.9, -4.8), V(QUEBRA_X - 0.2, CABO_Y - 1.6, -4.85), V(QUEBRA_X - 0.15, CABO_Y - 2.1, -4.9)];
    const pd = [V(POSTE_B.x, CABO_Y, POSTE_B.z + 0.2), V(18, CABO_Y - 0.5, -4.8), V(QUEBRA_X + 1.0, CABO_Y - 0.8, -4.8), V(QUEBRA_X + 0.45, CABO_Y - 1.4, -4.85), V(QUEBRA_X + 0.35, CABO_Y - 1.9, -4.9)];
    tubo(pe, 0.018, preto, ROMPIDO, 96); tubo(pd, 0.018, preto, ROMPIDO, 96);
    const fios = [AZUL, LARANJA, VERDE, 0xa0522d, 0x9aa0a8, 0xf2f2f2];
    [[pe[4], -1], [pd[4], 1]].forEach(([p, s]) => fios.forEach((cor, k) => {
      const a = (k / fios.length) * Math.PI * 2;
      tubo([p.clone(), p.clone().add(V(0.03 * Math.cos(a), -0.06, 0.03 * Math.sin(a))), p.clone().add(V(0.07 * Math.cos(a) + 0.03 * s, -0.16 - 0.04 * hash(k), 0.07 * Math.sin(a)))], 0.0035, std(cor, { roughness: 0.4 }), ROMPIDO, 12); }));
    ROMPIDO.add(Object.assign(etiqueta('cabo rompido', '#ff4d4d', 0.22, ROMPIDO, 640), {}));
    ROMPIDO.children[ROMPIDO.children.length - 1].position.set(QUEBRA_X + 0.1, CABO_Y - 1.0, -4.6);
    // emendado: o cabo inteiro com a caixa de emenda no meio do vão (próximo episódio)
    REPARO = new THREE.Group(); RUA.add(REPARO);
    // CEO aérea deitada no vão (horizontal, no sentido do cabo): o cabo entra por uma ponta e sai pela outra
    const ceoY = CABO_Y - 0.5, ceoL = 0.62, ceoR = 0.12, cx0 = QUEBRA_X - ceoL / 2 - 0.04, cx1 = QUEBRA_X + ceoL / 2 + 0.04;
    tubo([V(POSTE_A.x, CABO_Y, POSTE_A.z + 0.2), V((POSTE_A.x + cx0) / 2, CABO_Y - 0.32, -4.82), V(cx0 - 0.6, ceoY + 0.03, -4.8), V(cx0, ceoY, -4.8), V(QUEBRA_X, ceoY, -4.8)], 0.018, preto, REPARO, 96);
    tubo([V(QUEBRA_X, ceoY, -4.8), V(cx1, ceoY, -4.8), V(cx1 + 0.6, ceoY + 0.03, -4.8), V((POSTE_B.x + cx1) / 2, CABO_Y - 0.32, -4.82), V(POSTE_B.x, CABO_Y, POSTE_B.z + 0.2)], 0.018, preto, REPARO, 96);
    const corpoCeo = std(0x1d1f24, { roughness: 0.5 });
    const ceoA = sombra(m(new THREE.CylinderGeometry(ceoR, ceoR, ceoL, 24), corpoCeo, QUEBRA_X, ceoY, -4.8, REPARO)); ceoA.rotation.z = Math.PI / 2;
    [-1, 1].forEach(sd => {
      const tampa = sombra(m(new THREE.CylinderGeometry(ceoR * 0.55, ceoR * 1.02, 0.07, 24), corpoCeo, QUEBRA_X + sd * (ceoL / 2 + 0.035), ceoY, -4.8, REPARO)); tampa.rotation.z = -sd * Math.PI / 2;
      const aba = m(new THREE.TorusGeometry(ceoR * 1.01, 0.012, 8, 28), std(0x2c2f36, { roughness: 0.4 }), QUEBRA_X + sd * (ceoL / 2 - 0.02), ceoY, -4.8, REPARO); aba.rotation.y = Math.PI / 2;   // abraçadeiras das pontas
    });
    REPARO.visible = false;
  }
  function vanDoTecnico() {
    const g = new THREE.Group(); g.position.set(-4.2, 0, 1.2); g.rotation.y = 0.12; RUA.add(g);
    const bran = std(0xf2f3f0, { roughness: 0.45 });
    sombra(m(RB(4.6, 1.9, 1.9, 0.12), bran, 0, 1.3, 0, g)); sombra(m(RB(1.2, 1.2, 1.9, 0.12), bran, 2.75, 0.95, 0, g));
    m(new THREE.BoxGeometry(0.8, 0.55, 1.75), std(0x223042, { roughness: 0.2 }), 3.0, 1.35, 0, g);
    m(new THREE.BoxGeometry(4.6, 0.12, 0.012), std(LARANJA), 0, 1.15, 0.955, g);
    [[-1.4, 0.96], [1.9, 0.96], [-1.4, -0.96], [1.9, -0.96]].forEach(([x, z]) => m(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20), std(0x1a1a1a), x, 0.34, z, g).rotation.x = Math.PI / 2);
    for (let i = 0; i < 9; i++) m(new THREE.BoxGeometry(0.05, 0.05, 0.5), std(0xc0c4ca, { metalness: 0.6 }), -1.9 + i * 0.45, 2.33, 0, g);   // escada no teto
    m(new THREE.BoxGeometry(3.8, 0.05, 0.05), std(0xc0c4ca, { metalness: 0.6 }), -0.1, 2.33, 0.25, g); m(new THREE.BoxGeometry(3.8, 0.05, 0.05), std(0xc0c4ca, { metalness: 0.6 }), -0.1, 2.33, -0.25, g);
  }
  function tendaLaranja() {
    const g = new THREE.Group(); RUA.add(g);
    const metal = std(0xd0d4da, { metalness: 0.5, roughness: 0.35 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => m(new THREE.CylinderGeometry(0.02, 0.02, TENDA_Y, 10), metal, a * TENDA, TENDA_Y / 2, b * TENDA, g));
    const lona = std(LARANJA, { roughness: 0.85, side: THREE.DoubleSide });
    const teto = m(new THREE.ConeGeometry(TENDA * Math.SQRT2, 0.55, 4, 1, true), lona, 0, TENDA_Y + 0.275, 0, g); teto.rotation.y = Math.PI / 4;
    [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]].forEach(([a, b, r]) => { const s = m(new THREE.BoxGeometry(2 * TENDA, 0.18, 0.008), lona, a * TENDA, TENDA_Y - 0.09, b * TENDA, g); s.rotation.y = r; });
  }

  // ---------------------------------------------------------------- bancada
  function bancadaDeEmenda() {
    const tampo = tex(256, 128, (g) => { g.fillStyle = '#d8dde3'; g.fillRect(0, 0, 256, 128); g.strokeStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, 128); g.stroke(); } });
    solido(sombra(m(new THREE.BoxGeometry(1.2, 0.04, 0.6), std(0xffffff, { map: tampo, roughness: 0.7 }), 0, MESA_Y - 0.02, 0, BANCADA), true), 'mesa');
    // manta antiestática verde sob a máquina
    solido(m(new THREE.BoxGeometry(0.5, 0.003, 0.36), std(0x2f6b4a, { roughness: 0.95 }), 0, MESA_Y + 0.0015, 0.02, BANCADA), 'manta').receiveShadow = true;
    const met = std(0x9aa0a8, { metalness: 0.5, roughness: 0.4 });
    [[-0.56, -0.26], [0.56, -0.26], [-0.56, 0.26], [0.56, 0.26]].forEach(([x, z]) => sombra(m(new THREE.CylinderGeometry(0.015, 0.015, MESA_Y - 0.04, 8), met, x, (MESA_Y - 0.04) / 2, z, BANCADA)));
  }
  function telaTex() {
    const k = canvasTex(512, 384);
    k.copia = function (src) { k.g.fillStyle = '#05070a'; k.g.fillRect(0, 0, 512, 384); k.g.drawImage(src, 0, 1040, 1080, 760, 0, 0, 512, 384); k.t.needsUpdate = true; };   // a tela mostra o microscópio
    k.desenha = function (modo, u, t) {
      const g = k.g; g.fillStyle = '#0b1622'; g.fillRect(0, 0, 512, 384);
      g.fillStyle = '#16314a'; g.fillRect(0, 0, 512, 36); g.font = 'bold 22px "DejaVu Sans", sans-serif'; g.fillStyle = '#cfe6ff'; g.textAlign = 'left';
      g.fillText(modo === 'forno' ? 'FORNO' : 'SM  AUTO', 14, 26); g.textAlign = 'right'; g.fillText('X  |  Y', 498, 26);
      if (modo === 'perda') {
        g.textAlign = 'center'; g.fillStyle = '#9fb3c8'; g.font = 'bold 30px "DejaVu Sans", sans-serif'; g.fillText('perda estimada', 256, 150);
        g.fillStyle = '#3dff9a'; g.font = 'bold 96px "DejaVu Sans Mono", monospace'; g.fillText('0,03 dB', 256, 270);
        k.t.needsUpdate = true; return;
      }
      if (modo === 'forno') {
        g.textAlign = 'center'; g.fillStyle = '#ffb020'; g.font = 'bold 44px "DejaVu Sans", sans-serif'; g.fillText('aquecendo', 256, 170);
        g.fillStyle = '#26384c'; g.fillRect(76, 220, 360, 34); g.fillStyle = '#ff8a1e'; g.fillRect(76, 220, 360 * clamp(u), 34);
        k.t.needsUpdate = true; return;
      }
      // duas vistas (câmeras X e Y): as fibras se aproximam e fundem
      [0, 1].forEach(v => {
        const y0 = 60 + v * 160, cy = y0 + 70, gap = modo === 'alinha' ? 60 * (1 - u) + 4 : 0;
        g.strokeStyle = '#2a4864'; g.strokeRect(10, y0, 492, 140);
        g.fillStyle = 'rgba(200,225,245,.55)'; g.fillRect(14, cy - 22, 242 - gap / 2, 44); g.fillRect(256 + gap / 2, cy - 22, 242 - gap / 2, 44);
        g.fillStyle = '#7fe0ff'; g.fillRect(14, cy - 3 + (v ? 1 : 0) * (1 - u) * 4, 242 - gap / 2, 6); g.fillRect(256 + gap / 2, cy - 3, 242 - gap / 2, 6);
        if (modo === 'bolha') { g.strokeStyle = '#ff4d4d'; g.lineWidth = 4; g.beginPath(); g.arc(258, cy, 14, 0, 7); g.stroke(); g.lineWidth = 1; }
        if (modo === 'recusa') { g.fillStyle = '#0b1622'; g.beginPath(); g.moveTo(250, cy - 23); g.lineTo(262, cy - 23); g.lineTo(254, cy + 23); g.lineTo(244, cy + 23); g.fill(); }
      });
      if (modo === 'arco') { const a = 0.5 + 0.5 * Math.abs(Math.sin(t * 31)); const r = g.createRadialGradient(256, 210, 0, 256, 210, 160); r.addColorStop(0, `rgba(230,245,255,${a})`); r.addColorStop(1, 'rgba(230,245,255,0)'); g.fillStyle = r; g.fillRect(0, 36, 512, 348); }
      if (modo === 'bolha' || modo === 'recusa') { g.textAlign = 'center'; g.fillStyle = '#ff4d4d'; g.font = 'bold 26px "DejaVu Sans", sans-serif'; g.fillText(modo === 'bolha' ? 'BOLHA: REFAÇA' : 'ÂNGULO DE CORTE: 3,2°', 256, 374); }
      k.t.needsUpdate = true;
    };
    return k;
  }
  function maquinaDeFusao() {
    const g = new THREE.Group(); g.position.set(0, MESA_Y + 0.0035, 0); BANCADA.add(g);
    const corpo = std(0x30343c, { roughness: 0.45 });
    solido(sombra(m(RB(0.17, 0.1, 0.19, 0.012), corpo, 0, 0.05, 0, g), true), 'máquina de fusão');
    m(new THREE.BoxGeometry(0.172, 0.012, 0.192), std(LARANJA, { roughness: 0.5 }), 0, 0.012, 0, g);   // faixa da marca (sem nome)
    // berço das fibras: blocos dos sulcos em V, garras e eletrodos
    m(new THREE.BoxGeometry(0.03, 0.006, 0.012), std(0x8d949e, { metalness: 0.6, roughness: 0.3 }), 0, 0.1 + 0.003, 0, g);
    [-1, 1].forEach(s => { m(new THREE.BoxGeometry(0.03, 0.01, 0.026), std(0x55606c), s * 0.034, 0.1 + 0.005, 0, g);
      const el = m(new THREE.ConeGeometry(0.0016, 0.012, 12), std(0xd8dde4, { metalness: 0.8, roughness: 0.2 }), 0, FY - MESA_Y - 0.0035, s * 0.011, g); el.rotation.x = s * Math.PI / 2; });
    const arco = glow(0xd6ecff, 0.02, 0); arco.position.set(0, FY - MESA_Y - 0.0035, 0); g.add(arco);
    // tampa (proteção contra vento), com dobradiça atrás
    const piv = new THREE.Group(); piv.position.set(0, 0.1, -0.035); g.add(piv);
    sombra(m(RB(0.1, 0.02, 0.07, 0.006), std(0x22262c, { roughness: 0.35, transparent: true, opacity: 0.92 }), 0, 0.011, 0.035, piv));
    // forno atrás, com tampa própria
    m(new THREE.BoxGeometry(0.09, 0.006, 0.018), std(0x1a1d22), 0, 0.1 + 0.003, -0.068, g);
    const pf = new THREE.Group(); pf.position.set(0, 0.106, -0.077); g.add(pf);
    m(new THREE.BoxGeometry(0.09, 0.005, 0.02), std(0x4a4f58, { roughness: 0.2, transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.0025, 0.01, pf).renderOrder = 4;   // acrílico fumê: dá para ver o tubete encolher
    const brasa = glow(0xff8a1e, 0.03, 0); brasa.position.set(0, 0.112, -0.068); g.add(brasa);
    // tela inclinada na frente
    const tela = telaTex(), pt = new THREE.Group(); pt.position.set(0, 0.075, 0.104); pt.rotation.x = -0.55; g.add(pt);
    m(new THREE.BoxGeometry(0.12, 0.09, 0.008), std(0x1b1e24), 0, 0, -0.005, pt);
    m(new THREE.PlaneGeometry(0.11, 0.0825), bas(0xffffff, { map: tela.t, toneMapped: false }), 0, 0, 0.0015, pt);
    [-0.04, -0.02, 0, 0.02, 0.04].forEach((x, i) => m(new THREE.CylinderGeometry(0.004, 0.004, 0.003, 14), std(i === 2 ? VERDE : 0x9aa0a8), x, 0.02, 0.0965, g).rotation.x = Math.PI / 2);
    const et = etiqueta('máquina de fusão', '#5fd7ff', 0.022, g, 768); et.position.set(0, 0.2, 0.02); et.material.opacity = 0;
    return { g, piv, pf, tela, arco, brasa, et };
  }
  function clivador() {
    const g = new THREE.Group(); g.position.copy(CL_P).add(V(0, 0.0005, 0)); g.rotation.y = -0.35; BANCADA.add(g);
    const aco = std(0xb9c0c8, { metalness: 0.5, roughness: 0.3 }), borracha = std(0x1e2127, { roughness: 0.9 });
    solido(sombra(m(RB(0.065, 0.03, 0.06, 0.005), aco, 0, 0.015, 0, g), true), 'clivador');
    // trilho da lâmina (atravessa a fibra) e o carro com o disco: corre de trás para a frente na palavra "corta"
    m(new THREE.BoxGeometry(0.007, 0.0012, 0.056), std(0x2b2f36), 0.008, 0.0302, 0, g);
    const car = new THREE.Group(); car.position.set(0.008, 0, -0.021); g.add(car);
    const disco = m(new THREE.CylinderGeometry(0.0062, 0.0062, 0.0009, 32), std(0xe4e9ee, { metalness: 0.9, roughness: 0.15 }), 0, 0.0255, 0, car); disco.rotation.z = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0016, 16), std(0x55606c), 0, 0.0255, 0, car).rotation.z = Math.PI / 2;
    // botão vermelho do carro, na lateral esquerda: corre num rasgo junto com o disco
    m(new THREE.BoxGeometry(0.0008, 0.004, 0.056), std(0x16181c), -0.0329, 0.018, 0, g);
    sombra(m(RB(0.006, 0.009, 0.008, 0.002), std(0xd23b3b, { roughness: 0.4 }), -0.0435, 0.018 - 0.0, 0, car));
    m(new THREE.BoxGeometry(0.006, 0.003, 0.003), std(0x55606c), -0.0375, 0.018, 0, car);
    // garras de borracha nos dois lados da lâmina e a régua de medida
    m(new THREE.BoxGeometry(0.02, 0.0015, 0.014), borracha, -0.012, 0.03075, 0, g);
    m(new THREE.BoxGeometry(0.014, 0.0015, 0.014), borracha, 0.021, 0.03075, 0, g);
    for (let i = 0; i <= 8; i++) m(new THREE.BoxGeometry(0.0004, 0.0002, i % 4 ? 0.003 : 0.005), bas(0x16181c), -0.03 + i * 0.0018, 0.0301, 0.016, g);
    // tampa de acrílico vermelho translúcido (dá para ver a lâmina passar), com as almofadas por baixo
    const piv = new THREE.Group(); piv.position.set(0, 0.034, -0.028); g.add(piv);
    const tampa = m(RB(0.063, 0.008, 0.054, 0.003), std(0xd23b3b, { roughness: 0.25, transparent: true, opacity: 0.42, depthWrite: false }), 0, 0.004, 0.028, piv); tampa.renderOrder = 4;
    m(new THREE.BoxGeometry(0.02, 0.0012, 0.014), borracha, -0.012, -0.0006, 0.028, piv);
    m(new THREE.BoxGeometry(0.014, 0.0012, 0.014), borracha, 0.021, -0.0006, 0.028, piv);
    // coletor de cacos ao lado: caixinha preta aberta em cima
    const col = new THREE.Group(); col.position.set(0.046, 0, 0); g.add(col);
    const preto = std(0x16181c, { roughness: 0.5 });
    solido(m(new THREE.BoxGeometry(0.022, 0.002, 0.03), preto, 0, 0.001, 0, col), 'fundo do coletor');
    [[-0.0105, 0, 0.001, 0.03], [0.0105, 0, 0.001, 0.03], [0, -0.0145, 0.022, 0.001], [0, 0.0145, 0.022, 0.001]].forEach(([x, z, w, dd]) => solido(sombra(m(new THREE.BoxGeometry(w, 0.024, dd), preto, x, 0.012, z, col)), 'parede do coletor'));
    // borda amarela só na volta da boca (moldura): o meio fica aberto para o caco entrar
    const borda = std(AMARELO);
    [[-0.0105, 0, 0.0016, 0.0302], [0.0105, 0, 0.0016, 0.0302], [0, -0.0145, 0.0222, 0.0016], [0, 0.0145, 0.0222, 0.0016]].forEach(([x, z, w, dd]) => solido(m(new THREE.BoxGeometry(w, 0.004, dd), borda, x, 0.022, z, col), 'borda do coletor'));
    const et = etiqueta('clivador', '#ff8a8a', 0.02, g, 512); et.position.set(0, 0.09, 0); et.material.opacity = 0;
    // a fibra deitada na garra: revestimento azul, vidro nu e a sobra que vira caco depois do corte
    const fib = movel(new THREE.Group(), 'fibra no clivador'); g.add(fib);
    const cil = (x0, x1, r, mat, pai) => { const o = m(new THREE.CylinderGeometry(r, r, x1 - x0, 12), mat, (x0 + x1) / 2, 0.0325, 0, pai || fib); o.rotation.z = Math.PI / 2; return o; };
    cil(-0.09, -0.016, 0.0006, std(AZUL, { roughness: 0.4 }));
    const vidroCl = std(0xe8f8ff, { roughness: 0.05, metalness: 0.1, emissive: 0x7fd8ff, emissiveIntensity: 0.9 });
    cil(-0.016, 0.008, 0.0005, vidroCl);
    const sobra = movel(new THREE.Group(), 'caco da fibra'); sobra.position.set(0.017, 0.0325, 0); fib.add(sobra);   // pivô no meio do caco (gira ao cair)
    cil(0.008, 0.026, 0.0005, vidroCl, sobra).position.set(0, 0, 0);
    const tic = glow(0xffffff, 0.012, 0); tic.position.set(0.008, 0.0325, 0); g.add(tic);   // o estalo do vidro partindo
    const risco = glow(0xbfe8ff, 0.006, 0); risco.position.set(0.008, 0.032, 0); g.add(risco);
    g.updateWorldMatrix(true, false); M3._lamina = g.localToWorld(V(0.008, 0.0325, 0));
    return { g, piv, et, fib, sobra, car, tic, risco };
  }
  function alicate() {
    const g = new THREE.Group(); g.position.set(-0.25, MESA_Y + 0.0085, 0.17); g.rotation.y = 0.3; BANCADA.add(g);
    const cabo = std(AMARELO, { roughness: 0.5 }), aco = std(0xb0b6be, { metalness: 0.7, roughness: 0.3 });
    [-1, 1].forEach(s => { const h = m(RB(0.1, 0.01, 0.018, 0.004), cabo, -0.05, 0, s * 0.014, g); h.rotation.y = -s * 0.12; });
    m(new THREE.BoxGeometry(0.045, 0.008, 0.016), aco, 0.03, 0, 0, g);
    const et = etiqueta('alicate decapador', '#f2c230', 0.02, g, 768); et.position.set(0, 0.07, 0); et.material.opacity = 0;
    g.userData.casa = g.position.clone(); g.userData.et = et;
    return movel(g, 'alicate');
  }
  function alcoolELencos() {
    const g = new THREE.Group(); g.position.copy(ALC_P); BANCADA.add(g);
    solido(sombra(m(new THREE.CylinderGeometry(0.032, 0.035, 0.09, 24), std(0xf4f4f2, { roughness: 0.4 }), 0, 0.0455, 0, g)), 'frasco de álcool');
    m(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 24), std(0xd8262e), 0, 0.096, 0, g);
    m(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 12), std(0xe8e8e8), 0, 0.112, 0, g);
    const rot = tex(256, 96, (c) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 96); c.fillStyle = '#1f6fd6'; c.font = 'bold 34px "DejaVu Sans", sans-serif'; c.textAlign = 'center'; c.fillText('ÁLCOOL', 128, 44); c.font = 'bold 22px "DejaVu Sans", sans-serif'; c.fillText('isopropílico 99%', 128, 78); });
    const l = m(new THREE.CylinderGeometry(0.0355, 0.0355, 0.036, 24, 1, true, -0.9, 1.8), bas(0xffffff, { map: rot }), 0, 0.05, 0, g);
    l.rotation.y = Math.PI / 2;
    solido(sombra(m(RB(0.11, 0.05, 0.07, 0.006), std(0x8fc6e8, { roughness: 0.6 }), 0.07, 0.025, -0.22, g)), 'caixa de lenços');   // caixa de lenços que não soltam fiapo
    m(new THREE.BoxGeometry(0.04, 0.012, 0.03), std(0xffffff, { roughness: 1 }), 0.07, 0.055, -0.22, g);
    LENCO = movel(m(new THREE.BoxGeometry(0.03, 0.004, 0.022), std(0xffffff, { roughness: 1 }), 0, 0, 0, BANCADA), 'lenço'); LENCO.visible = false;
  }
  function descarte() {
    const g = new THREE.Group(); g.position.copy(DESC_P); BANCADA.add(g);
    solido(sombra(m(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 24), std(0x1c1e22, { roughness: 0.5 }), 0, 0.0305, 0, g)), 'pote de descarte');
    m(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 24), std(AMARELO), 0, 0.064, 0, g);
    const rot = tex(256, 64, (c) => { c.fillStyle = '#f2c230'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#16181c'; c.font = 'bold 34px "DejaVu Sans", sans-serif'; c.textAlign = 'center'; c.fillText('DESCARTE', 128, 44); });
    m(new THREE.CylinderGeometry(0.0305, 0.0305, 0.016, 24, 1, true, -0.8, 1.6), bas(0xffffff, { map: rot }), 0, 0.035, 0, g).rotation.y = -0.7;
    const et = etiqueta('cacos de fibra', '#f2c230', 0.02, g, 640); et.position.set(0, 0.12, 0); et.material.opacity = 0; g.userData.et = et;
    CACO = m(new THREE.CylinderGeometry(0.0006, 0.0006, 0.012, 6), std(0xe6f6ff, { metalness: 0.2, roughness: 0.1 }), 0, 0, 0, BANCADA);
    const brilho = glow(0xffffff, 0.012, 0.8); CACO.add(brilho); CACO.visible = false;
    M3._descarte = g;
  }
  function caixaDeEmenda() {
    const g = new THREE.Group(); g.position.copy(CEO_P).add(V(0, 0.0005, 0)); g.rotation.y = -0.25; BANCADA.add(g);
    solido(sombra(m(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 28), std(0x1d1f24, { roughness: 0.5 }), 0, 0.015, 0, g), true), 'base da CEO');
    const bj = new THREE.Group(); bj.position.set(0, 0.034, 0); bj.rotation.x = -0.18; g.add(bj);
    sombra(m(RB(0.2, 0.008, 0.12, 0.004), std(0xdcdfe3, { roughness: 0.6 }), 0, 0, 0, bj), true);
    [[AZUL, 0.042], [LARANJA, 0.036]].forEach(([cor, r]) => { const tr = m(new THREE.TorusGeometry(r, 0.0011, 6, 48), std(cor, { roughness: 0.4 }), 0, 0.006, 0, bj); tr.rotation.x = Math.PI / 2; tr.scale.set(1.9, 1, 1); });
    // os dois cabos entram pela base (vindos de trás, deitados no tampo) e soltam o tubo loose até a bandeja
    const preto = std(0x16181c, { roughness: 0.55 });
    [[-0.03, AZUL], [0.03, LARANJA]].forEach(([x, cor]) => {
      tubo([V(x * 1.4, 0.0065, -0.26), V(x * 1.2, 0.0065, -0.14), V(x, 0.012, -0.085), V(x, 0.012, -0.05)], 0.006, preto, g, 32);
      tubo([V(x, -0.004, -0.078), V(x, 0.004, -0.062), V(x * 1.6, 0.006, -0.045), V(x * 2.4, 0.006, -0.036)], 0.0014, std(cor, { roughness: 0.35 }), bj, 24);
    });
    // as fibras saem das voltas, atravessam cada tubete no berço (entra por uma ponta e sai pela outra) e voltam às voltas
    const fibAz = std(AZUL, { roughness: 0.4 }), fibLa = std(LARANJA, { roughness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const z = -0.012 + i * 0.008, sd = i < 2 ? -1 : 1;
      tubo([V(-0.079, 0.006, sd * 0.012), V(-0.05, 0.0072, z), V(-0.022, 0.0078, z), V(0.022, 0.0078, z), V(0.05, 0.0072, z), V(0.067, 0.006, sd * 0.012)], 0.0005, i % 2 ? fibLa : fibAz, bj, 40);
      const s = m(new THREE.CylinderGeometry(0.0016, 0.0016, 0.04, 10, 1, true), std(0xeaf2ff, { roughness: 0.2, transparent: true, opacity: 0.5, side: THREE.DoubleSide }), 0, 0.0078, z, bj); s.rotation.z = Math.PI / 2; s.renderOrder = 3;
      m(new THREE.CylinderGeometry(0.0004, 0.0004, 0.038, 6), std(0xb0b6be, { metalness: 0.8, roughness: 0.25 }), 0, 0.0074, z + 0.0009, bj).rotation.z = Math.PI / 2;   // vareta de aço do tubete
    }
    m(new THREE.BoxGeometry(0.05, 0.004, 0.04), std(0x9aa0a8), 0, 0.005, 0, bj);   // berço dos tubetes
    const et = etiqueta('bandeja', '#5fd7ff', 0.02, g, 512); et.position.set(0, 0.12, 0); et.material.opacity = 0;
    M3._etCeo = et;
  }
  function pontasDoCabo() {
    const preto = std(0x16181c, { roughness: 0.55 });
    const cores = [AZUL, LARANJA, VERDE, 0xa0522d];
    [[CABO_E, -1], [CABO_D, 1]].forEach(([p, s]) => {
      // o cabo sobe do chão pela perna da bancada e deita no tampo até a ponta aberta
      movel(tubo([V(s * 0.75, 0.01, -0.5), V(s * 0.6, 0.4, -0.38), V(s * 0.56, MESA_Y - 0.03, -0.33), V(s * 0.555, MESA_Y + 0.008, -0.312), V(s * 0.55, MESA_Y + 0.013, -0.29), V(s * 0.5, MESA_Y + 0.012, -0.26), p.clone().add(V(s * 0.12, 0, 0)), p.clone()], 0.006, preto, BANCADA, 64), 'cabo');
      cores.forEach((cor, k) => tubo([p.clone(), p.clone().add(V(-s * 0.03, 0, 0.004 * (k - 1.5))), p.clone().add(V(-s * 0.08, 0.002, -0.03 + 0.02 * k))], 0.0012, std(cor, { roughness: 0.35 }), BANCADA, 16));
      for (let k = 0; k < 5; k++) m(new THREE.SphereGeometry(0.0022, 8, 6), std(0xf2c230, { roughness: 0.15, transparent: true, opacity: 0.7 }), p.x - s * (0.03 + 0.012 * k), p.y + 0.002, p.z + 0.01 * (k - 2), BANCADA);   // gel
    });
    // as duas fibras (revestimento azul e laranja) entram na máquina; vidro nu só no berço
    const fe = tubo([CABO_E.clone().add(V(0.08, 0.002, 0.03)), V(-0.2, MESA_Y + 0.03, -0.12), V(-0.18, FY - 0.035, -0.035), V(-0.135, FY, 0), V(-0.075, FY, 0), V(-0.03, FY, 0)], 0.0006, std(AZUL, { roughness: 0.4 }), BANCADA, 96);
    const fd = tubo([CABO_D.clone().add(V(-0.08, 0.002, 0.03)), V(0.2, MESA_Y + 0.03, -0.12), V(0.18, FY - 0.035, -0.035), V(0.135, FY, 0), V(0.075, FY, 0), V(0.03, FY, 0)], 0.0006, std(LARANJA, { roughness: 0.4 }), BANCADA, 96);
    FIBRA_E = movel(fe, 'fibra azul'); FIBRA_D = movel(fd, 'fibra laranja');
    const vidro = std(0xdff3ff, { roughness: 0.05, metalness: 0.1, emissive: 0x5fb8d8, emissiveIntensity: 0.25 });
    M3._vidroE = m(new THREE.CylinderGeometry(0.00035, 0.00035, 0.028, 8), vidro, -0.016, FY, 0, BANCADA); M3._vidroE.rotation.z = Math.PI / 2;
    M3._vidroD = m(new THREE.CylinderGeometry(0.00035, 0.00035, 0.028, 8), vidro, 0.016, FY, 0, BANCADA); M3._vidroD.rotation.z = Math.PI / 2;
    // tubete termocontrátil com a vareta de aço
    TUB = movel(new THREE.Group(), 'tubete'); BANCADA.add(TUB);
    const t1 = m(new THREE.CylinderGeometry(0.0018, 0.0018, 0.04, 16, 1, true), std(0xeaf6ff, { roughness: 0.15, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 0, 0, 0, TUB);
    m(new THREE.CylinderGeometry(0.0005, 0.0005, 0.038, 8), std(0xb0b6be, { metalness: 0.8, roughness: 0.25 }), 0.0011, 0, 0, TUB);
    t1.renderOrder = 3; TUB.userData.tubo = t1;
    const etT = etiqueta('tubete', '#ffb020', 0.016, TUB, 512); etT.position.set(0, 0.025, 0); etT.material.opacity = 0; TUB.userData.et = etT;
    // pedaço de revestimento que o alicate puxa
    CAPA = movel(m(new THREE.CylinderGeometry(0.00062, 0.00062, 0.02, 8), std(AZUL, { roughness: 0.4 }), 0, 0, 0, BANCADA), 'revestimento'); CAPA.rotation.z = Math.PI / 2; CAPA.visible = false;
  }

    function osso(a, b, r1, r2, mat, pai) {   // cilindro de a até b (braço, antebraço, perna)
    const d = b.clone().sub(a), o = m(new THREE.CylinderGeometry(r2, r1, d.length(), 18), mat, 0, 0, 0, pai);
    o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return sombra(o);
  }
  // ---------------------------------------------------------------- o técnico: o mesmo esqueleto articulado do #06 (aprovado pelo usuário)
  function lathe(perfil, mat, seg) { return new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg || 20), mat); }
  function membro(len, r0, r1, bojo, mat) { const p = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push([Math.max(0.004, r0 + (r1 - r0) * u + bojo * Math.sin(Math.PI * u)), -len * u]); } return lathe(p, mat, 16); }
  function tecnico() {
    const pele = std(0x8d5a3b, { roughness: 0.65 }), calca = std(0x24324a, { roughness: 0.85, side: THREE.DoubleSide }),
      camisa = std(0x5b6470, { roughness: 0.85, side: THREE.DoubleSide }), colete = std(0xff7a1a, { roughness: 0.7, side: THREE.DoubleSide }),
      refl = std(0xdfe3e6, { roughness: 0.25, metalness: 0.6, emissive: 0x555555, side: THREE.DoubleSide }), luva = std(0x2b2d31, { roughness: 0.8 }),
      bota = std(0x3a2a20, { roughness: 0.7 }), sola = std(0x111111, { roughness: 0.9 }), capa = std(0xf4f4f2, { roughness: 0.25 }), preto = std(0x16181c, { roughness: 0.6 });
    const T = {};
    const root = new THREE.Group(); BANCADA.add(root); T.root = root;
    const quad = new THREE.Group(); quad.position.y = 0.95; root.add(quad); T.quad = quad;
    // pelve, cinto e ferramentas
    const pel = lathe([[0.135, -0.1], [0.155, -0.02], [0.15, 0.06], [0.13, 0.1]], calca); pel.scale.z = 0.68; quad.add(pel);
    const cinto = m(new THREE.TorusGeometry(0.15, 0.018, 8, 24), preto, 0, 0.07, 0, quad); cinto.rotation.x = Math.PI / 2; cinto.scale.y = 0.7;
    m(RB(0.06, 0.08, 0.05, 0.01), std(0x6b4a2f), 0.13, 0.03, 0.06, quad); m(RB(0.05, 0.1, 0.04, 0.01), std(0x6b4a2f), -0.14, 0.02, 0.04, quad);
    T.coldre = new THREE.Group(); T.coldre.position.set(-0.17, 0.0, -0.02); quad.add(T.coldre);   // onde o power meter vai na cintura
    // tronco
    const tronco = new THREE.Group(); tronco.position.y = 0.08; quad.add(tronco); T.tronco = tronco;
    const tr = lathe([[0.13, 0.0], [0.125, 0.1], [0.145, 0.22], [0.16, 0.34], [0.155, 0.42], [0.12, 0.48], [0.06, 0.52]], camisa); tr.scale.z = 0.66; tronco.add(tr);
    const ve = lathe([[0.137, 0.02], [0.133, 0.1], [0.153, 0.22], [0.168, 0.34], [0.163, 0.41], [0.125, 0.46]], colete); ve.scale.z = 0.7; tronco.add(ve);
    [[0.143, 0.12], [0.16, 0.27]].forEach(([r, y]) => { const b = lathe([[r, y], [r + 0.002, y + 0.03]], refl); b.scale.z = 0.71; tronco.add(b); });
    [-0.07, 0.07].forEach(x => { const a = m(new THREE.BoxGeometry(0.03, 0.46, 0.01), preto, x, 0.22, 0.118, tronco); a.rotation.z = x * 1.6; });  // alças do cinturão
    // pescoço e cabeça
    const pesc = new THREE.Group(); pesc.position.y = 0.5; tronco.add(pesc); T.pesc = pesc;
    m(new THREE.CylinderGeometry(0.045, 0.052, 0.09, 12), pele, 0, 0.04, 0, pesc);
    const cab = new THREE.Group(); cab.position.y = 0.17; pesc.add(cab); T.cab = cab;
    m(new THREE.SphereGeometry(0.1, 28, 20), pele, 0, 0, 0, cab).scale.set(0.95, 1.15, 1.05);
    m(new THREE.SphereGeometry(0.075, 20, 14), pele, 0, -0.065, 0.025, cab).scale.set(1, 0.8, 1);
    m(new THREE.ConeGeometry(0.018, 0.045, 10), pele, 0, -0.005, 0.11, cab).rotation.x = Math.PI / 2;
    [-1, 1].forEach(s => {
      m(new THREE.SphereGeometry(0.016, 12, 10), std(0xf4f1ea, { roughness: 0.3 }), s * 0.037, 0.022, 0.088, cab);
      m(new THREE.SphereGeometry(0.009, 10, 8), std(0x2a1a10, { roughness: 0.2 }), s * 0.037, 0.022, 0.1, cab);
      m(new THREE.BoxGeometry(0.035, 0.008, 0.012), std(0x1c120c), s * 0.037, 0.048, 0.094, cab).rotation.z = -s * 0.15;
      m(new THREE.SphereGeometry(0.022, 10, 8), pele, s * 0.097, 0.0, 0.0, cab).scale.set(0.45, 1, 0.75);
    });
    m(new THREE.BoxGeometry(0.04, 0.006, 0.01), std(0x5a2e22), 0, -0.058, 0.098, cab);
    m(new THREE.SphereGeometry(0.078, 18, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), std(0x241a14, { roughness: 1 }), 0, -0.05, 0.02, cab).scale.set(1, 0.9, 1.05);
    // capacete de segurança com aba, adesivo e jugular
    m(new THREE.SphereGeometry(0.125, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), capa, 0, 0.035, -0.005, cab).scale.set(1, 0.92, 1.12);
    m(new THREE.CylinderGeometry(0.14, 0.145, 0.012, 28), capa, 0, 0.035, 0.012, cab).scale.set(1, 1, 1.16);
    m(new THREE.BoxGeometry(0.06, 0.03, 0.005), bas(0x19c3ff), 0, 0.09, 0.128, cab).rotation.x = -0.5;
    [-1, 1].forEach(s => m(new THREE.BoxGeometry(0.006, 0.12, 0.012), preto, s * 0.093, -0.035, 0.02, cab));
    // braços (s = -1 direito, lado -x do corpo; +1 esquerdo)
    T.ombro = {}; T.cotov = {}; T.mao = {};
    [-1, 1].forEach(s => {
      const om = new THREE.Group(); om.position.set(s * 0.185, 0.43, 0); tronco.add(om); T.ombro[s] = om;
      m(new THREE.SphereGeometry(0.06, 14, 12), camisa, 0, 0, 0, om);
      om.add(membro(0.29, 0.057, 0.045, 0.006, camisa));
      const co = new THREE.Group(); co.position.y = -0.29; om.add(co); T.cotov[s] = co;
      m(new THREE.SphereGeometry(0.046, 12, 10), camisa, 0, 0, 0, co);
      co.add(membro(0.25, 0.046, 0.034, 0.005, camisa));
      const mao = new THREE.Group(); mao.position.y = -0.26; co.add(mao); T.mao[s] = mao;
      m(RB(0.075, 0.09, 0.035, 0.012), luva, 0, -0.045, 0, mao);
      m(RB(0.07, 0.06, 0.03, 0.012), luva, 0, -0.11, 0.008, mao).rotation.x = 0.35;
      m(new THREE.CapsuleGeometry(0.012, 0.035, 4, 8), luva, s * -0.042, -0.05, 0.02, mao).rotation.z = s * 0.6;
    });
    // pernas
    T.coxa = {}; T.joelho = {}; T.torn = {};
    [-1, 1].forEach(s => {
      const cx = new THREE.Group(); cx.position.set(s * 0.085, -0.04, 0); quad.add(cx); T.coxa[s] = cx;
      cx.add(membro(0.45, 0.078, 0.055, 0.01, calca));
      const jo = new THREE.Group(); jo.position.y = -0.45; cx.add(jo); T.joelho[s] = jo;
      m(new THREE.SphereGeometry(0.056, 12, 10), calca, 0, 0, 0, jo);
      m(RB(0.09, 0.11, 0.04, 0.015), preto, 0, -0.02, 0.05, jo);                               // joelheira
      jo.add(membro(0.43, 0.056, 0.045, 0.012, calca));
      const to = new THREE.Group(); to.position.y = -0.43; jo.add(to); T.torn[s] = to;
      m(RB(0.11, 0.1, 0.27, 0.035), bota, 0, -0.035, 0.05, to);
      m(RB(0.115, 0.025, 0.28, 0.01), sola, 0, -0.08, 0.05, to);
    });
    sombra(T.root);
    return T;
  }
  // pose: {pos, yaw, alt (altura do quadril), incl, torso, cab:[x,y], br:{-1:[ombroX, ombroZ, cotov, ombroY, pulso], 1:[...]}, pe:{-1:[coxa, joelho, tornozelo], 1:[...]}}
  function pose(T, p) {
    T.root.position.copy(p.pos); T.root.rotation.y = p.yaw || 0;
    T.quad.position.y = p.alt == null ? 0.95 : p.alt; T.quad.rotation.x = p.incl || 0;
    T.tronco.rotation.set(p.torso || 0, p.giro || 0, 0);
    T.cab.rotation.set((p.cab || [0, 0])[0], (p.cab || [0, 0])[1], 0);
    [-1, 1].forEach(s => {
      const b = (p.br || {})[s] || [0, 0, 0], q = (p.pe || {})[s] || [0, 0, 0];
      T.ombro[s].rotation.set(b[0], b[3] || 0, s * 0.08 + b[1]); T.cotov[s].rotation.set(b[2], 0, 0); T.mao[s].rotation.set(b[4] || 0, 0, 0);
      T.coxa[s].rotation.set(q[0], 0, 0); T.joelho[s].rotation.set(q[1], 0, 0); T.torn[s].rotation.set(q[2] || 0, 0, 0);
    });
  }

  // ---------------------------------------------------------------- clivagem por dentro: a lâmina risca, a fibra parte e a face fica reta
  function clivagemMicro() {
    const k = canvasTex(1080, 1920);
    const D = 1.25, alt = 2 * D * Math.tan(25 * Math.PI / 180);
    const pl = m(new THREE.PlaneGeometry(alt * 1080 / 1920, alt), bas(0xffffff, { map: k.t, toneMapped: false }), 6, 0, 0, MICRO);
    const VISTAS = [[1050, 260], [1475, 260]];
    k.desenha = function (f, t) {
      // f: tensiona e a lâmina sobe 0–1, risca 1–2, parte 2–3, face vista de frente > 3
      const g = k.g, W = 1080;
      const fundoT = g.createLinearGradient(0, 0, 0, 1920); fundoT.addColorStop(0, '#11161d'); fundoT.addColorStop(1, '#05070a'); g.fillStyle = fundoT; g.fillRect(0, 0, W, 1920);
      // vista de lado (luz por trás, como na tela do microscópio)
      let [y0, h] = VISTAS[0], cy = y0 + h / 2, R = 30, xc = 560;
      g.save(); g.beginPath(); g.rect(24, y0, W - 48, h); g.clip();
      let bg = g.createRadialGradient(xc, cy, 30, xc, cy, 560); bg.addColorStop(0, '#d9dee3'); bg.addColorStop(0.6, '#b4bcc5'); bg.addColorStop(1, '#5f6670'); g.fillStyle = bg; g.fillRect(0, y0, W, h);
      const kb = ease(clamp(f)), kr = clamp(f - 1), kp = ease(clamp(f - 2));
      const vid = (x0, x1, dx, dy, rot) => { g.save(); g.translate(dx, dy); if (rot) { g.translate(x0, cy); g.rotate(rot); g.translate(-x0, -cy); }
        const gr = g.createLinearGradient(0, cy - R, 0, cy + R);
        gr.addColorStop(0, 'rgba(20,24,30,.95)'); gr.addColorStop(0.14, 'rgba(70,76,84,.85)'); gr.addColorStop(0.32, 'rgba(220,224,229,.9)'); gr.addColorStop(0.47, 'rgba(250,251,252,.95)');
        gr.addColorStop(0.5, 'rgba(150,158,168,.9)'); gr.addColorStop(0.53, 'rgba(250,251,252,.95)'); gr.addColorStop(0.68, 'rgba(220,224,229,.9)'); gr.addColorStop(0.86, 'rgba(70,76,84,.85)'); gr.addColorStop(1, 'rgba(20,24,30,.95)');
        g.fillStyle = gr; g.fillRect(x0, cy - R, x1 - x0, 2 * R);
        g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x0, cy - R * 0.66, x1 - x0, 3); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x0, cy - R * 0.58, x1 - x0, 5);
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0, cy + R * 0.6, x1 - x0, 2); g.restore(); };
      g.filter = 'blur(0.7px)';
      // revestimento à esquerda e garras de borracha dos dois lados
      g.fillStyle = '#3a4a66'; g.fillRect(-10, cy - 52, 250, 104);
      vid(230, xc, 0, 0, 0);
      const sep = 26 * kp, cai = 60 * kp * kp;
      vid(xc, W + 10, sep, cai, 0.05 * kp);
      g.fillStyle = '#20252c'; [[300, 120], [760 + sep, 120]].forEach(([x, w]) => { g.fillRect(x, cy - R - 46, w, 46); g.fillRect(x, cy + R, w, 46); });
      g.filter = 'none';
      // lâmina (disco) subindo por baixo até encostar no vidro
      const ry = cy + R + 140 + 70 * (1 - kb) - 4 * kr;
      g.fillStyle = '#9aa3ad'; g.beginPath(); g.arc(xc, ry, 140, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#e6ecf2'; g.lineWidth = 3; g.beginPath(); g.arc(xc, ry, 138, Math.PI * 1.3, Math.PI * 1.7); g.stroke();
      // risco: brilho no ponto de contato; depois a trinca atravessa o vidro de baixo para cima
      if (kr > 0 && kp < 0.05) { const r = g.createRadialGradient(xc, cy + R, 0, xc, cy + R, 40); r.addColorStop(0, `rgba(255,255,255,${0.8 * Math.abs(Math.sin(t * 40))})`); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(xc - 50, cy, 100, 80); }
      if (f > 1.6 && kp < 0.05) { const kt = clamp((f - 1.6) / 0.4); g.strokeStyle = 'rgba(40,46,54,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(xc, cy + R); g.lineTo(xc + 1, cy + R - 2 * R * kt); g.stroke(); }
      const q = Math.floor(t * 30);
      for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${0.05 * hash(i + q * 13)})`; g.fillRect(24 + hash(i * 3 + q) * (W - 48), y0 + hash(i * 7 + q) * h, 2, 2); }
      g.restore(); g.strokeStyle = '#2a3038'; g.lineWidth = 6; g.strokeRect(24, y0, W - 48, h);
      g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.fillStyle = '#0b0e12'; g.textAlign = 'left'; g.fillText('LADO', 46, y0 + 48);
      // face vista de frente: aparece depois que parte (casca de 125 µm, núcleo de 9 µm, superfície espelhada)
      [y0, h] = VISTAS[1]; cy = y0 + h / 2;
      g.save(); g.beginPath(); g.rect(24, y0, W - 48, h); g.clip();
      g.fillStyle = '#0d1116'; g.fillRect(0, y0, W, h);
      const kf = clamp((f - 2.8) / 0.5);
      if (kf > 0) {
        g.globalAlpha = kf;
        const rf = 112, fc = g.createRadialGradient(xc - 30, cy - 30, 10, xc, cy, rf); fc.addColorStop(0, '#f2f5f8'); fc.addColorStop(0.7, '#c4ccd5'); fc.addColorStop(1, '#7c8590');
        g.fillStyle = fc; g.beginPath(); g.arc(xc, cy, rf, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(90,100,112,.35)'; g.lineWidth = 2; for (let r = 30; r < rf; r += 18) { g.beginPath(); g.arc(xc + 6, cy + 4, r, 0, Math.PI * 2); g.stroke(); }   // franjas da face plana
        const nc = g.createRadialGradient(xc, cy, 0, xc, cy, 14); nc.addColorStop(0, '#7fe0ff'); nc.addColorStop(1, 'rgba(127,224,255,0)'); g.fillStyle = nc; g.beginPath(); g.arc(xc, cy, 14, 0, Math.PI * 2); g.fill();
        g.font = 'bold 36px "DejaVu Sans Mono", monospace'; g.textAlign = 'left'; g.fillStyle = '#3dff9a'; g.fillText('ângulo 0,3°', xc + 150, cy - 10);
        g.fillStyle = '#c9d2df'; g.font = 'bold 28px "DejaVu Sans Mono", monospace'; g.fillText('face lisa, sem lasca', xc + 150, cy + 36);
        g.globalAlpha = 1;
      }
      g.restore(); g.strokeStyle = '#2a3038'; g.lineWidth = 6; g.strokeRect(24, y0, W - 48, h);
      g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.fillStyle = '#9aa3ad'; g.textAlign = 'left'; g.fillText('FACE', 46, y0 + 48);
      g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.textAlign = 'center';
      const st = f < 1 ? 'FIBRA TENSIONADA' : f < 2 ? 'LÂMINA RISCANDO O VIDRO' : f < 3 ? 'A FIBRA PARTE' : 'CORTE RETO  ·  0,3°';
      g.fillStyle = f >= 3 ? '#3dff9a' : '#cfe6ff'; g.fillText(st, 540, 1790);
      k.t.needsUpdate = true;
    };
    return { pl, k };
  }

  // ---------------------------------------------------------------- microscópio: a imagem das câmeras X e Y da máquina
  function microscopio() {
    const k = canvasTex(1080, 1920);   // do tamanho da tela: a câmera fica sem deslocamento e o plano enche o quadro
    const D = 1.25, alt = 2 * D * Math.tan(25 * Math.PI / 180);
    const pl = m(new THREE.PlaneGeometry(alt * 1080 / 1920, alt), bas(0xffffff, { map: k.t, toneMapped: false }), 0, 0, 0, MICRO);
    // vistas X e Y: no vão entre o cartão do diagrama (até ~1040 px) e a legenda (~1320–1460 px), e abaixo dela
    const VISTAS = [[1050, 260], [1475, 260]];
    k.vistas = VISTAS;
    // fibra vista por transmissão: bordas escuras (refração), miolo claro e o núcleo como uma linha fina
    function fibra(g, x0, x1, cy, R, ponta, fundo) {
      const gr = g.createLinearGradient(0, cy - R, 0, cy + R);
      gr.addColorStop(0, 'rgba(20,24,30,.95)'); gr.addColorStop(0.12, 'rgba(60,66,74,.85)'); gr.addColorStop(0.3, 'rgba(215,220,226,.9)');
      gr.addColorStop(0.47, 'rgba(250,251,252,.95)'); gr.addColorStop(0.5, 'rgba(150,158,168,.9)'); gr.addColorStop(0.53, 'rgba(250,251,252,.95)');
      gr.addColorStop(0.7, 'rgba(215,220,226,.9)'); gr.addColorStop(0.88, 'rgba(60,66,74,.85)'); gr.addColorStop(1, 'rgba(20,24,30,.95)');
      g.fillStyle = gr; g.beginPath();
      if (ponta === 'dir') { g.moveTo(x0, cy - R); g.lineTo(x1 - fundo, cy - R); g.quadraticCurveTo(x1, cy - R, x1, cy); g.quadraticCurveTo(x1, cy + R, x1 - fundo, cy + R); g.lineTo(x0, cy + R); }
      else if (ponta === 'esq') { g.moveTo(x1, cy - R); g.lineTo(x0 + fundo, cy - R); g.quadraticCurveTo(x0, cy - R, x0, cy); g.quadraticCurveTo(x0, cy + R, x0 + fundo, cy + R); g.lineTo(x1, cy + R); }
      else g.rect(x0, cy - R, x1 - x0, 2 * R);
      g.closePath(); g.fill();
      // brilho do vidro: reflexo fino na borda de cima e um mais suave embaixo
      const a = ponta === 'esq' ? x0 + fundo : x0, b = ponta === 'dir' ? x1 - fundo : x1;
      if (b > a) {
        g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(a, cy - R * 0.66, b - a, 3);
        g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(a, cy - R * 0.58, b - a, 5);
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(a, cy + R * 0.6, b - a, 2);
      }
    }
    k.fibra = fibra;
    // eletrodos entrando por cima e por baixo da vista; o clarão do arco acende as pontas
    function eletrodos(g, cx, cy, R, luz) {
      [-1, 1].forEach(s => {
        const ponta = cy + s * (R + 44), base = cy + s * 170;
        const gr = g.createLinearGradient(cx - 60, 0, cx + 60, 0);
        gr.addColorStop(0, '#1d2127'); gr.addColorStop(0.45, `rgb(${70 + 150 * luz},${76 + 150 * luz},${86 + 150 * luz})`); gr.addColorStop(0.55, '#3a414b'); gr.addColorStop(1, '#14171c');
        g.fillStyle = gr; g.beginPath(); g.moveTo(cx - 58, base); g.lineTo(cx - 7, ponta - s * 6); g.quadraticCurveTo(cx, ponta + s * 2, cx + 7, ponta - s * 6); g.lineTo(cx + 58, base); g.closePath(); g.fill();
        if (luz > 0) { const r = g.createRadialGradient(cx, ponta, 0, cx, ponta, 46); r.addColorStop(0, `rgba(255,255,255,${0.9 * luz})`); r.addColorStop(1, 'rgba(200,230,255,0)'); g.fillStyle = r; g.fillRect(cx - 50, ponta - 46, 100, 92); }
      });
    }
    k.desenha = function (f, t) {
      // f: posiciona 0–1, alinha 1–2, aproxima 2–3, arco 3–3,6, fundida > 3,6
      const g = k.g, W = 1080;
      const fundoT = g.createLinearGradient(0, 0, 0, 1920); fundoT.addColorStop(0, '#11161d'); fundoT.addColorStop(1, '#05070a'); g.fillStyle = fundoT; g.fillRect(0, 0, W, 1920);
      const R = 34, cx = 540, ofs = [16, -12];   // desalinhamento inicial das pontas em cada vista (px)
      [0, 1].forEach(v => {
        const [y0, h] = VISTAS[v], cy = y0 + h / 2;
        g.save(); g.beginPath(); g.rect(24, y0, W - 48, h); g.clip();
        const bg = g.createRadialGradient(cx, cy, 30, cx, cy, 560); bg.addColorStop(0, '#d9dee3'); bg.addColorStop(0.6, '#b4bcc5'); bg.addColorStop(1, '#5f6670'); g.fillStyle = bg; g.fillRect(0, y0, W, h);
        const kp = ease(clamp(f)), ka = ease(clamp(f - 1)), kz = ease(clamp(f - 2)), kf = clamp((f - 3.15) / 0.35);
        const entra = 200 * (1 - kp), gap = 120 * (1 - kz) + 8 * (1 - kf), dy = ofs[v] * (1 - ka);
        const funde = kf > 0.6;
        g.filter = 'blur(0.8px)';
        if (funde) { fibra(g, -10, W + 10, cy, R, '', 0); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(cx - 6, cy - R, 12, 2 * R); }
        else {
          // as pontas chegam retas, com a face da clivagem (as mesmas da cena anterior), e arredondam quando o arco esquenta
          const arred = 2 + 30 * clamp((f - 3.0) / 0.2);
          fibra(g, -10, cx - gap / 2 - entra, cy, R, 'dir', arred);
          fibra(g, cx + gap / 2 + entra, W + 10, cy + dy, R, 'esq', arred);
        }
        g.filter = 'none';
        // arco: clarão branco entre as pontas (com a limpeza curta no começo), que acende os eletrodos
        const lim = f > 0.85 && f < 0.95 ? 0.5 : 0, arc = f > 3 && f < 3.6 ? 0.6 + 0.4 * Math.abs(Math.sin(t * 41)) : lim;
        eletrodos(g, cx, cy, R, arc);
        if (arc > 0) {
          g.fillStyle = `rgba(255,255,255,${0.18 * arc})`; g.fillRect(0, y0, W, h);   // a vista inteira clareia
          const r = g.createRadialGradient(cx, cy, 0, cx, cy, 260); r.addColorStop(0, `rgba(255,255,255,${arc})`); r.addColorStop(0.3, `rgba(235,245,255,${arc * 0.7})`); r.addColorStop(1, 'rgba(235,245,255,0)'); g.fillStyle = r; g.fillRect(0, y0, W, h);
          const st = g.createLinearGradient(0, 0, W, 0); st.addColorStop(0, 'rgba(255,255,255,0)'); st.addColorStop(0.5, `rgba(255,255,255,${0.55 * arc})`); st.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = st; g.fillRect(0, cy - 3, W, 6);   // risco de luz na lente
        }
        // a ponta que acabou de ser clivada, marcada na vista X enquanto entra
        if (v === 0 && f < 1.6) {
          const ka = clamp(f / 0.3) * (1 - clamp((f - 1.2) / 0.4)), xp = cx - gap / 2 - entra;
          g.globalAlpha = ka; g.strokeStyle = '#3dff9a'; g.lineWidth = 3; g.beginPath(); g.moveTo(xp - 4, cy - R - 6); g.lineTo(xp + 20, y0 + 62); g.lineTo(xp + 40, y0 + 62); g.stroke();
          g.font = 'bold 30px "DejaVu Sans Mono", monospace'; g.textAlign = 'left'; g.fillStyle = '#0b3d22'; g.fillText('a ponta clivada', xp + 48, y0 + 72); g.globalAlpha = 1;
        }
        // grão do sensor (hash fixo por quadro inteiro de tempo, sem sorteio)
        const q = Math.floor(t * 30);
        for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(0,0,0,${0.05 * hash(i + q * 13)})`; g.fillRect(24 + hash(i * 3 + q) * (W - 48), y0 + hash(i * 7 + q) * h, 2, 2); }
        g.restore();
        g.strokeStyle = '#2a3038'; g.lineWidth = 6; g.strokeRect(24, y0, W - 48, h);
        g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.fillStyle = '#0b0e12'; g.textAlign = 'left'; g.fillText(v ? 'Y' : 'X', 46, y0 + 48);
      });
      // faixa de status da máquina (como na tela real)
      g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.fillStyle = '#cfe6ff';
      const st = f < 1 ? 'POSICIONANDO' : f < 2 ? 'ALINHANDO NÚCLEOS' : f < 3 ? 'APROXIMANDO  ·  ÂNGULO E 0,3°  D 0,2°' : f < 3.6 ? 'ARCO' : 'FUSÃO OK  ·  PERDA 0,02 dB';
      g.fillStyle = f >= 3.6 ? '#3dff9a' : f >= 3 ? '#ffffff' : '#cfe6ff'; g.fillText(st, 540, 1790);
      k.t.needsUpdate = true;
    };
    return { pl, k };
  }

  // ---------------------------------------------------------------- macro das fibras entre os eletrodos
  function macroFusao() {
    const g = new THREE.Group(); MACRO.add(g);
    MACRO.add(new THREE.HemisphereLight(0xcfe3ff, 0x202833, 1.4));
    const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(2, 4, 3); MACRO.add(l);
    const fundo = tex(16, 256, (c, w, h) => { const r = c.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#1b3350'); r.addColorStop(1, '#3d6488'); c.fillStyle = r; c.fillRect(0, 0, w, h); });
    MACRO.add(new THREE.Mesh(new THREE.SphereGeometry(4.5, 24, 12), bas(0xffffff, { map: fundo, side: THREE.BackSide, fog: false })));
    // reflexos: um ambiente pequeno com "softboxes" só para o vidro e os eletrodos (o resto da cena não muda)
    const amb = new THREE.Scene();
    amb.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), bas(0xffffff, { map: fundo, side: THREE.BackSide })));
    [[0, 6, 0, 8, 0.4, 8], [7, 2, 3, 0.4, 4, 6], [-7, 1, -2, 0.4, 3, 5]].forEach(([x, y, z, w, hh, dd]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, dd), bas(0xffffff)); b.position.set(x, y, z); amb.add(b); });
    const pm = new THREE.PMREMGenerator(R), env = pm.fromScene(amb, 0.02).texture; pm.dispose();
    const vidro = new THREE.MeshPhysicalMaterial({ color: 0xeaf8ff, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMap: env, envMapIntensity: 1.6,
      emissive: 0x4a8fb0, emissiveIntensity: 0.45, transparent: true, opacity: 0.85 });
    const nucleoM = bas(CIANO, { transparent: true, opacity: 0.9 });
    const lado = (s, cor) => {
      const f = new THREE.Group(); g.add(f);
      const v = m(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 32), vidro, s * 0.7, 0, 0, f); v.rotation.z = Math.PI / 2;
      const n = m(new THREE.CylinderGeometry(0.006, 0.006, 1.4, 12), nucleoM, s * 0.7, 0, 0, f); n.rotation.z = Math.PI / 2;
      const r = m(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 32), std(cor, { roughness: 0.45 }), s * 2.0, 0, 0, f); r.rotation.z = Math.PI / 2;
      m(new THREE.BoxGeometry(0.9, 0.08, 0.3), std(0x5a6470, { metalness: 0.5, roughness: 0.35 }), s * 0.75, -0.09, 0, f);   // sulco em V
      return f;
    };
    const E = lado(-1, AZUL), D = lado(1, LARANJA);
    const metal = std(0xd8dde4, { metalness: 0.9, roughness: 0.18, envMap: env, envMapIntensity: 1.2 });
    [-1, 1].forEach(s => { const el = m(new THREE.ConeGeometry(0.045, 0.7, 32), metal, 0, s * 0.62, 0, g); el.rotation.x = s > 0 ? Math.PI : 0; });
    const luz = new THREE.PointLight(0xd6ecff, 0, 3, 2); luz.position.set(0, 0, 0.05); g.add(luz);   // o clarão do arco ilumina eletrodos e vidro
    const pontas = [-1, 1].map(s => { const p = glow(0xe8f4ff, 0.16, 0); p.position.set(0, s * 0.27, 0); g.add(p); return p; });
    const arco = new THREE.Group(); g.add(arco);
    for (let i = 0; i < 3; i++) { const pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push(V((hash(i * 20 + k) - 0.5) * 0.06 * Math.sin(u * Math.PI), -0.27 + 0.54 * u, (hash(i * 20 + k + 9) - 0.5) * 0.05 * Math.sin(u * Math.PI))); }
      tubo(pts, 0.004, bas(0xe8f6ff, { transparent: true, opacity: 0.9 }), arco, 24); }
    const brilho = glow(0xcfe9ff, 0.9, 0); brilho.position.set(0, 0.02, 0); g.add(brilho);
    const solda = glow(0x9fe9ff, 0.25, 0); solda.position.set(0, 0, 0); g.add(solda);
    const et = etiqueta('arco elétrico', '#cfe9ff', 0.09, g, 640); et.position.set(0.5, 0.36, 0); et.material.opacity = 0;
    const etV = etiqueta('vidro 125 µm', '#7fe0ff', 0.07, g, 640); etV.position.set(-0.75, 0.26, 0); etV.material.opacity = 0;
    return { g, E, D, arco, brilho, solda, et, etV, luz, pontas };
  }

  // pose do técnico em pé na bancada (de frente para -z), com as mãos na máquina de fusão ou no clivador
  const POSE_FUSAO = { pos: V(0.02, 0, 0.6), yaw: Math.PI, alt: 0.95, incl: 0.12, torso: 0.38, cab: [0.3, 0],
    br: { '-1': [-0.62, -0.18, -0.55, 0.2, -0.45], '1': [-0.62, 0.18, -0.55, -0.2, -0.45] }, pe: { '-1': [-0.1, 0.12, 0], '1': [-0.06, 0.1, 0] } };
  const POSE_CLIVA = { pos: V(0.24, 0, 0.66), yaw: Math.PI + 0.25, alt: 0.95, incl: 0.12, torso: 0.38, cab: [0.35, 0],
    br: { '-1': [-0.6, -0.12, -0.6, 0.15, -0.5], '1': [-0.6, 0.2, -0.6, -0.2, -0.5] }, pe: { '-1': [-0.1, 0.12, 0], '1': [-0.06, 0.1, 0] } };
  function poseTec(p) { pose(TEC, p); }   // chaves '-1' e '1' valem para br[-1] e br[1]

  // ---------------------------------------------------------------- câmera
  const CLIVA_PERTO = (x, y, z) => ({ pos: M3._lamina.clone().add(V(x, y, z)), alvo: M3._lamina.clone() });
  // início das cenas do microscópio: a câmera 3D continua entrando e a imagem realista aparece por cima (fusão de quadros)
  const CLIVA_FIM = { get pos() { return M3._lamina.clone().add(V(-0.015, 0.1, 0.13)); }, get alvo() { return M3._lamina.clone(); } };
  const TRANS = { clivar_micro: 0.95, fundir_micro: 0.6 };
  function planoTransicao(id, lt) {
    const u = ease(clamp(lt / TRANS[id]));
    if (id === 'clivar_micro') {   // até a face da ponta clivada, já com a tampa aberta
      const g = CL.g, A = CLIVA_FIM, B = { pos: g.localToWorld(V(0.03, 0.05, 0.014)), alvo: g.localToWorld(V(0.008, 0.0325, 0)) };
      return mistura(A, B, u);
    }
    const A = { pos: V(-0.004, TOPO + 0.05, 0.2), alvo: V(0, TOPO - 0.03, 0.085) };   // onde a cena "fundir" termina, na tela
    return { pos: A.pos.clone().lerp(A.alvo, 0.55 * u), alvo: A.alvo };
  }
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const GANCHO_FIM = { pos: V(2.3, 1.75, 2.7), alvo: V(0.1, 0.9, -0.1) };
  function plano(id, lt, d, seg) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': {   // as pontas do cabo rompido no alto; recua e desce até a tenda com a bancada de emenda
        const k = ease(clamp((lt - 1.6) / (d - 1.8))), ka = ease(clamp((lt - 1.6) / (d * 0.35)));
        const ini = { pos: V(QUEBRA_X + 1.4, CABO_Y - 1.6, -2.6), alvo: V(QUEBRA_X + 0.1, CABO_Y - 2.0, -4.9) };
        return { pos: ini.pos.clone().lerp(GANCHO_FIM.pos, k), alvo: ini.alvo.clone().lerp(GANCHO_FIM.alvo, ka) }; }
      case 'o_que': { const a = 0.35 - 0.3 * s; return { pos: V(Math.sin(a) * 1.9, 0.12, Math.cos(a) * 1.9).add(MACRO_P), alvo: V(0, -0.05, 0).add(MACRO_P) }; }
      case 'abrir': { const a = s; return { pos: V(-0.22 - 0.04 * a, 1.1, 0.02 - 0.02 * a), alvo: V(-0.3, MESA_Y + 0.01, -0.22) }; }
      case 'tubete': { const a = s; return { pos: V(-0.06 - 0.04 * a, 0.96, 0.17), alvo: V(-0.15, MESA_Y + 0.03, -0.04) }; }
      case 'decapar':
      case 'limpar': { const a = s; return { pos: V(-0.25 + 0.03 * a, FY + 0.2, 0.2), alvo: V(-0.13, FY + 0.045, 0) }; }
      case 'clivar': {   // de cima do técnico, por trás do ombro, descendo até a lâmina do clivador; perto na hora do corte
        const L = M3._lamina, tf = quando(seg, 'feche'), tc = quando(seg, 'corta'), C0 = CL_P.clone().add(V(0, 0.03, 0));
        const k1 = ease(clamp(lt / Math.max(0.6, d * 0.4))), k2 = ease(clamp((lt - d * 0.3) / Math.max(0.6, tf - d * 0.3)));
        const k3 = ease(clamp((lt - tf) / Math.max(0.5, tc - 0.2 - tf)));
        let a = mistura({ pos: V(0.75, 2.05, 1.5), alvo: C0 }, { pos: V(0.85, 1.55, 0.02), alvo: C0 }, k1);
        a.pos.x += 0.2 * Math.sin(Math.PI * k1);   // passa ao lado do braço, sempre abaixo da lona da tenda (2,25 m)
        a = mistura(a, CLIVA_PERTO(-0.01, 0.17, 0.2), k2);
        return mistura(a, CLIVA_FIM, k3); }
      case 'clivar_micro': return { pos: V(6, 0, 1.25).add(MICRO_P), alvo: V(6, 0, 0).add(MICRO_P) };
      case 'fundir': {   // de cima do técnico, por trás do ombro, descendo até a tela da máquina (que já mostra o microscópio)
        const k1 = ease(clamp((lt - 0.3) / (d * 0.55))), k2 = ease(clamp((lt - 0.3 - d * 0.45) / (d * 0.5)));
        const a = mistura({ pos: V(0.3, 2.12, 1.1), alvo: V(0, MESA_Y + 0.05, -0.02) }, { pos: V(0.45, 1.4, 0.3), alvo: V(0, TOPO, 0.04) }, k1);   // desce pelo lado direito do técnico, longe do capacete
        return mistura(a, { pos: V(-0.004, TOPO + 0.05, 0.2), alvo: V(0, TOPO - 0.03, 0.085) }, k2); }
      case 'fundir_micro': return { pos: V(0, 0, 1.25).add(MICRO_P), alvo: V(0, 0, 0).add(MICRO_P) };
      case 'perda':
      case 'erros': return { pos: V(0, 0.99 - 0.02, 0.36 - 0.08), alvo: V(0, MESA_Y + 0.09, 0.07) };
      case 'forno': {   // de frente e por cima da tampa fechada, aproximando do tubete que encolhe no forno
        const a = s, T = V(0, TOPO + 0.013, -0.068);
        return { pos: V(0.03 - 0.015 * a, TOPO + 0.12 - 0.05 * a, 0.0 - 0.03 * a), alvo: T }; }
      case 'bandeja': { const a = s; return { pos: V(0.36 + 0.06 * a, 1.02, 0.33), alvo: V(0.42, MESA_Y + 0.04, 0.04) }; }
      case 'descarte': { const a = s; return { pos: V(0.44 + 0.02 * a, 1.16, 0.05), alvo: V(0.5, MESA_Y + 0.04, -0.17) }; }
      case 'resumo': { const a = s; return { pos: V(0.95 - 0.25 * a, 1.55, 1.4), alvo: V(0, MESA_Y + 0.05, 0) }; }
      case 'proximo_ep': { // sai da tenda e sobe: o cabo emendado no vão, a caixa de emenda e a rua
        const k1 = ease(clamp(lt / (d * 0.5))), k2 = ease(clamp((lt - d * 0.4) / (d * 0.6)));
        const a = mistura(GANCHO_FIM, { pos: V(4.5, 4.2, 3.5), alvo: V(QUEBRA_X, CABO_Y - 1, -5) }, k1);
        return mistura(a, { pos: V(1.5, 11, 9), alvo: V(QUEBRA_X + 6, CABO_Y - 1.5, -6) }, k2); }
      default: return { pos: V(0.9, 1.5, 1.3), alvo: V(0, MESA_Y + 0.05, 0) };
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const trans = TRANS[id] != null && lt < TRANS[id];
    const noMacro = id === 'o_que', noMicro = (id === 'fundir_micro' || id === 'clivar_micro') && !trans;
    RUA.visible = !noMacro && !noMicro; MACRO.visible = noMacro; MICRO.visible = noMicro;
    TEC.root.visible = id === 'fundir' || id === 'clivar' || id === 'gancho' || id === 'proximo_ep' || trans;
    poseTec(id === 'clivar' || id === 'clivar_micro' ? POSE_CLIVA : POSE_FUSAO);
    const fade = trans ? ease(clamp((lt - (TRANS[id] - 0.45)) / 0.45)) : 0;
    FADE.visible = fade > 0; FADE.material.opacity = fade; FADE.material.map = id === 'clivar_micro' ? CLV.k.t : MIC.k.t;
    // microscópio: as fases seguem a fala (posiciona, alinha, aproxima, arco, funde)
    if (id === 'fundir_micro') {
      const tPos = quando(seg, 'posiciona'), tAl = quando(seg, 'alinha'), tAp = quando(seg, 'aproxima'), tAr = quando(seg, 'arco'), tFu = quando(seg, 'funde');
      const marcos = [[0, -0.2], [tPos, 0], [tAl, 1], [tAp, 2], [tAr, 3], [tFu + 0.4, 3.7], [d, 3.9]];
      let f = 0; for (let i = 0; i + 1 < marcos.length; i++) { const [a, fa] = marcos[i], [b, fb] = marcos[i + 1]; if (lt >= a) f = fa + (fb - fa) * clamp((lt - a) / Math.max(0.2, b - a)); }
      if (id === 'fundir_micro') MIC.k.desenha(Math.max(0, f), t);
    }
    MIC.pl.visible = id === 'fundir_micro'; CLV.pl.visible = id === 'clivar_micro';
    if (id === 'clivar_micro') {   // lâmina sobe, risca, a fibra parte e a face aparece, no tempo da fala
      const marcos = [[0, 0], [quando(seg, 'lamina'), 0.6], [quando(seg, 'risca'), 1], [quando(seg, 'parte') - 0.3, 2], [quando(seg, 'parte') + 0.6, 3], [quando(seg, 'perfeito'), 3.6], [d, 4]];
      let f = 0; for (let i = 0; i + 1 < marcos.length; i++) { const [a, fa] = marcos[i], [b, fb] = marcos[i + 1]; if (lt >= a) f = fa + (fb - fa) * clamp((lt - a) / Math.max(0.2, b - a)); }
      CLV.k.desenha(f, t);
    }
    S.fog.density = noMacro ? 0 : 0.008;
    ROMPIDO.visible = id !== 'proximo_ep'; REPARO.visible = id === 'proximo_ep';
    // macro: as pontas se aproximam, o arco dispara na palavra "arco" e o vidro vira um só
    if (noMacro) {
      const ta = quando(seg, 'arco'), kj = ease(clamp((lt - ta + 1.2) / 1.0)), ka = clamp((lt - ta) / 0.2) * (1 - clamp((lt - ta - 1.6) / 0.3));
      const gap = 0.35 * (1 - kj);
      MAC.E.position.x = -gap / 2 - (lt > ta + 0.4 ? 0 : 0); MAC.D.position.x = gap / 2;
      const fla = ka * (0.6 + 0.4 * Math.abs(Math.sin(t * 37)));
      MAC.arco.visible = ka > 0.05; MAC.arco.children.forEach((o, i) => { o.material.opacity = fla * (0.5 + 0.5 * Math.abs(Math.sin(t * 23 + i))); });
      MAC.brilho.material.opacity = 0.75 * fla; MAC.luz.intensity = 9 * fla; MAC.pontas.forEach(p => { p.material.opacity = 0.9 * fla; }); MAC.solda.material.opacity = lt > ta + 0.3 ? 0.55 * (1 - clamp((lt - ta - 1.8) / 1.5)) : 0;
      MAC.et.material.opacity = ka; MAC.etV.material.opacity = clamp(lt / 0.5) * (1 - clamp((lt - ta + 0.5) / 0.4));
    }
    // tampa da máquina: aberta enquanto se prepara a fibra; fecha para fundir
    const fechada = ['perda', 'erros', 'forno'].includes(id);
    const kt = id === 'fundir' ? clamp((lt - quando(seg, 'feche') + 0.2) / 0.6) : (fechada ? 1 : 0);
    SP.piv.rotation.x = -1.6 * (1 - ease(kt));
    SP.arco.material.opacity = 0;   // o arco aparece no microscópio (fundir_micro) e no macro (o_que)
    // tela: alinha → arco → perda; erros alterna bolha e corte recusado; forno mostra o aquecimento
    let modo = 'alinha', ut = clamp(lt / 3);
    if (id === 'fundir') { modo = 'micro'; }
    if (id === 'perda' || id === 'resumo' || id === 'bandeja' || id === 'descarte') modo = 'perda';
    if (id === 'erros') modo = lt < quando(seg, 'recusando') - 0.2 ? 'bolha' : 'recusa';
    if (id === 'forno') { modo = 'forno'; ut = clamp((lt - quando(seg, 'forno')) / Math.max(1, d - quando(seg, 'forno') - 0.5)); }
    if (modo === 'micro') { MIC.k.desenha(0, t); SP.tela.copia(MIC.k.c); } else SP.tela.desenha(modo, ut, t);
    SP.et.material.opacity = id === 'fundir' ? clamp((lt - 0.6) / 0.4) * (1 - clamp((lt - 2.6) / 0.4)) : 0;
    // forno: tampa abre, tubete entra centralizado sobre a emenda e esquenta (encolhe)
    const noForno = id === 'forno' || id === 'bandeja' || id === 'resumo' || id === 'descarte' || id === 'proximo_ep';
    const tfo = id === 'forno' ? quando(seg, 'forno') : 0, kfo = id === 'forno' ? clamp((lt - tfo + 0.2) / 0.5) : 0;
    SP.pf.rotation.x = id === 'forno' ? -1.3 * ease(clamp(lt / 0.6)) * (1 - ease(clamp((lt - tfo - 0.6) / 0.5))) : 0;
    SP.brasa.material.opacity = id === 'forno' ? 0.5 * kfo * (0.8 + 0.2 * Math.sin(t * 6)) : 0;
    // tubete: espera na fibra azul; desliza na cena "tubete"; depois vai para o berço do forno
    const curva = FIBRA_E.userData.curva;
    let ut2 = 0.35;
    if (id === 'gancho' || id === 'o_que' || id === 'abrir') ut2 = 0.12;
    if (id === 'tubete') ut2 = 0.12 + 0.25 * ease(clamp((lt - quando(seg, 'passe') + 0.2) / 1.4));
    if (noForno) {
      TUB.position.set(0, TOPO + 0.0095 + 0.0035, -0.068); TUB.rotation.set(0, 0, Math.PI / 2);
      const enc = id === 'forno' ? 1 - 0.45 * ease(clamp((lt - tfo - 0.4) / Math.max(1, d - tfo - 1.2))) : 0.55;   // encolhe devagar enquanto aquece
      TUB.scale.set(1, enc, enc);
      TUB.userData.tubo.material.color.setHex(id === 'forno' ? 0xffd2a8 : 0xeaf6ff);
    } else {
      const p = curva.getPointAt(ut2), tg = curva.getTangentAt(ut2);
      TUB.position.copy(p); TUB.quaternion.setFromUnitVectors(V(1, 0, 0), tg); TUB.scale.set(1, 1, 1);
      TUB.rotateZ(Math.PI / 2);
      TUB.userData.tubo.material.color.setHex(0xeaf6ff);
    }
    TUB.userData.et.material.opacity = id === 'tubete' ? clamp((lt - quando(seg, 'tubete') + 0.2) / 0.4) : 0;   // no forno a câmera fica perto demais para a etiqueta
    // decapar: o alicate vai até a ponta e puxa o revestimento; limpar: o lenço passa pelo vidro
    if (id === 'decapar') {
      const tp = quando(seg, 'tira'), ka = ease(clamp((lt - tp + 1.2) / 0.8)), kp = ease(clamp((lt - tp) / 1.0));
      ALICATE.position.copy(ALICATE.userData.casa).lerp(V(-0.172 + 0.012 * kp, FY, 0), ka); ALICATE.rotation.set(0, 0.3 * (1 - ka), 0);   // ponta das garras em x -0.12..-0.107: longe da máquina (borda em -0.085)
      CAPA.visible = kp > 0.02 && kp < 0.98; CAPA.position.set(-0.13 + 0.012 * kp, FY + 0.0002, 0.0012);
      ALICATE.userData.et.material.opacity = ka * (1 - clamp((lt - tp - 1.8) / 0.4));
    } else { ALICATE.position.copy(ALICATE.userData.casa); ALICATE.rotation.set(0, 0.3, 0); CAPA.visible = false; ALICATE.userData.et.material.opacity = 0; }
    if (id === 'limpar' || id === 'decapar') { const k = clamp((lt - quando(seg, 'limpe')) / 1.4) % 1; LENCO.visible = lt > quando(seg, 'limpe') - 0.1 && lt < quando(seg, 'limpe') + 1.5; LENCO.position.set(-0.15 + 0.035 * ease(k), FY, 0); }   // dobrado em volta da fibra, fora da máquina
    else LENCO.visible = false;
    // clivador: a fibra deita na garra ("deite"), a tampa fecha ("feche"), o carro corre e a lâmina risca ("corta");
    // a ponta parte com o "tic" (params.sons, corta + 0,3 s), a tampa abre e o caco cai no coletor
    CL.et.material.opacity = id === 'clivar' ? clamp(lt / 0.4) * (1 - clamp((lt - 2.4) / 0.4)) : 0;
    CL.fib.visible = id === 'clivar' || (id === 'clivar_micro' && trans);
    CL.risco.material.opacity = 0; CL.tic.material.opacity = 0;
    if (id === 'clivar') {
      const td = quando(seg, 'deite'), tf = quando(seg, 'feche'), tc = quando(seg, 'corta'), tq = tc + 0.3;
      const kd = ease(clamp((lt - td + 0.1) / 0.7)); CL.fib.position.set(-0.012 * (1 - kd), 0.014 * (1 - kd), 0);
      const kc = clamp((lt - (tc - 0.4)) / 0.9); CL.car.position.z = -0.021 + 0.042 * ease(kc);
      const queda = Math.max(0.3, Math.min(0.6, d - tq - 0.2));
      CL.piv.rotation.x = -1.15 * (1 - ease(clamp((lt - tf + 0.1) / 0.5))) - 1.15 * ease(clamp((lt - tq - 0.05) / 0.3)) * (lt > tf ? 1 : 0);
      if (lt > tc - 0.1 && lt < tq) CL.risco.material.opacity = 0.9 * Math.abs(Math.sin(t * 40));
      if (lt >= tq) CL.tic.material.opacity = 1 - clamp((lt - tq) / 0.25);
      const ks = clamp((lt - tq - 0.12) / queda), sep = lt >= tq ? 0.0015 : 0;
      CL.sobra.position.set(0.017 + sep + 0.0275 * ks, 0.0325 + 0.004 * Math.sin(Math.PI * Math.min(1, ks * 1.4)) - 0.026 * ks * ks, 0);
      CL.sobra.rotation.set(0, 0, -0.5 * ks);
    } else if (id === 'clivar_micro') {   // continua da cena anterior: tampa aberta, caco no coletor, só a ponta clivada
      CL.fib.position.set(0, 0, 0); CL.car.position.z = 0.021; CL.piv.rotation.x = -1.15; CL.sobra.position.set(0.046, 0.0065, 0); CL.sobra.rotation.set(0, 0, -0.5);
    } else { CL.piv.rotation.x = -1.15; CL.car.position.z = -0.021; }
    M3._etCeo.material.opacity = id === 'bandeja' ? clamp(lt / 0.4) : 0;
    // descarte: o caco cai no recipiente
    if (id === 'descarte') { const td = quando(seg, 'recipiente'), kd = clamp((lt - td + 0.3) / 0.9);
      CACO.visible = kd < 1; CACO.position.set(DESC_P.x - 0.06 * (1 - kd), MESA_Y + 0.14 - 0.08 * kd * kd, DESC_P.z + 0.02 * (1 - kd)); CACO.rotation.set(t * 3, 0, 1.2);
      M3._descarte.userData.et.material.opacity = clamp((lt - td) / 0.4); }
    else { CACO.visible = false; M3._descarte.userData.et.material.opacity = 0; }
    const cam = trans ? planoTransicao(id, lt) : plano(id, lt, d, seg);
    if (PORT) { if (noMicro) C.clearViewOffset(); else C.setViewOffset(W, H, 0, -H * 0.12, W, H); }
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes09 = M3;
})();
