/* Cena própria do episódio #07 da série "Redes na Prática" (OTDR: lendo o gráfico) — 03/12.
   Noite numa estrada de saída da cidade, tudo feito em código (Three.js): o POP (abrigo de concreto) com rack, DIO,
   OLT piscando, bancada com o OTDR e a bobina de lançamento; daí o cabo sobe para os postes e segue três quilômetros
   (escala comprimida: 100 m do mundo = 1 km) com caixa de emenda (CEO) num poste, sobras de cabo enroladas e, no
   quilômetro e meio, uma árvore caída que rompeu o cabo. O pulso do OTDR corre pelo cabo de verdade e, por cima da
   estrada, um holograma desenha o traço ao mesmo tempo, alinhado com a rota: o gráfico é o mapa da fibra. No
   rompimento, o cursor do holograma desce um feixe até o poste certo.
   À parte, o "núcleo": um corte gigante da fibra (casca e núcleo), com o pulso viajando, o vidro devolvendo um pouco
   de luz (retroespalhamento) e o reflexo forte na face do conector.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio aleatório, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, ACC, ACC2, MUNDO, TUNEL;
  const VERDE = 0x2fae5b, PRETO = 0x15171b, AMARELO = 0xf2c230, CIANO = 0x37e6ff, LARANJA = 0xffa030, VERMELHO = 0xff3b3b;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const suave = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  const aditivo = (c, op) => bas(c, { transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false });
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || MUNDO).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 48, r, 8, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }
  function caten(a, b, flecha, n) { const p = []; n = n || 10; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= flecha * 4 * u * (1 - u); p.push(q); } return p; }
  // texto em sprite (rótulos do holograma e do corte da fibra)
  function rotulo(txt, cor, alt, pai, larg) {
    const k = canvasTex(larg || 512, 128); const g = k.g;
    g.font = 'bold 64px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = cor; g.shadowBlur = 18; g.fillStyle = cor; g.fillText(txt, (larg || 512) / 2, 64); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, depthWrite: false })); s.scale.set(alt * (larg || 512) / 128, alt, 1); (pai || MUNDO).add(s); return s;
  }

  // instante (s, dentro da cena) em que a narração diz a palavra; sem legenda com tempo, estima pela posição no texto
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w).startsWith(k)) return Math.max(0, w.s - t0);
    const tx = String(seg.text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), i = tx.indexOf(k);
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- mapa da rota (100 unidades = 1 km)
  const KM = 100;
  const POP = V(-9, 0, -11);                 // abrigo do POP, atrás da linha de postes
  const POSTE_Z = -5, PRESO_Y = 6.9;          // linha de postes e altura onde o cabo é preso
  const XS = []; for (let x = 15; x <= 300; x += 30) XS.push(x);
  const X_CEO = 105, X_ROMPE = 150, X_SOBRAS = [45, 75, 195];
  const BANCADA = V(-8.2, 0.92, -12.2);       // tampo da bancada dentro do POP
  const OTDR_P = V(-8.6, 0.92 + 0.11, -12.3), BOBINA_P = V(-7.65, 0.92 + 0.035, -12.25);
  const RACK_P = V(-11.2, 0, -12.9);
  const HOLO_Y = 20, HOLO_A = 16;             // base e altura do holograma do traço

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['rota', 'pop', 'nucleo', 'mapa', 'rompeu', 'bobina', 'ativa', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    ACC = new THREE.Color(st.theme.accent || '#19c3ff'); ACC2 = new THREE.Color(st.theme.accent2 || '#3dff9a');
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.45;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); MUNDO = new THREE.Group(); S.add(MUNDO);
    ceuNoturno(); luzesNoite(); estrada(); pinheiros(); abrigoPop(); rackPop(); OTDR = aparelhoOtdr(); OTDR.g.updateMatrixWorld(true); BOB = bobinaLancamento();
    linhaPostes(); caixaEmenda(); arvoreCaida(); cordoes(); HOLO = hologramaTraco(); PULSO = pulsoNaRota(); cursorRompimento();
    TUNEL = nucleoFibra();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 900);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.12, W, H);
    S.add(C); TABELA = tabelaEventos();
    M3.on = true; return cv;
  };
  let OTDR, BOB, HOLO, PULSO, CURSOR, CABO_ROTA, OLT_LED = [], TRAFEGO = [];

  // ---------------------------------------------------------------- céu noturno, lua, estrelas e a cidade ao longe
  function ceuNoturno() {
    const t = tex(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#02040c'); gr.addColorStop(0.35, '#07112a'); gr.addColorStop(0.49, '#1a2a4c'); gr.addColorStop(0.52, '#24304a'); gr.addColorStop(1, '#05070c');
      g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    m(new THREE.SphereGeometry(600, 32, 16), bas(0xffffff, { map: t, side: THREE.BackSide, fog: false, depthWrite: false }), 150, 0, 0);
    const n = 1400, pos = new Float32Array(n * 3), cor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = hash(i) * Math.PI * 2, e = 0.08 + Math.pow(hash(i + 0.5), 0.7) * 1.3, r = 560;
      pos.set([150 + r * Math.cos(e) * Math.cos(a), r * Math.sin(e), r * Math.cos(e) * Math.sin(a)], i * 3);
      const b = 0.45 + hash(i + 3) * 0.55; cor.set([b * 0.85, b * 0.9, b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    MUNDO.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, fog: false, sizeAttenuation: false, transparent: true, depthWrite: false })));
    const lua = m(new THREE.SphereGeometry(9, 32, 16), bas(0xf1ecdc, { fog: false }), -120, 190, -420);
    const halo = glow(0x9fb8ff, 120, 0.55); halo.material.fog = false; halo.position.copy(lua.position); MUNDO.add(halo);
    // cidade ao longe: luzes de rua e janelas no horizonte (pontos quentes), atrás do POP
    const nc = 900, pc = new Float32Array(nc * 3), cc = new Float32Array(nc * 3);
    for (let i = 0; i < nc; i++) {
      const a = Math.PI * (0.55 + hash(i * 3) * 0.9), r = 260 + hash(i * 7) * 120;
      pc.set([Math.cos(a) * r - 60, 0.5 + hash(i * 11) * (hash(i) > 0.85 ? 22 : 4), Math.sin(a) * r], i * 3);
      const q = hash(i * 13); cc.set(q > 0.3 ? [1, 0.72, 0.38] : [0.75, 0.85, 1], i * 3);
    }
    const gc = new THREE.BufferGeometry(); gc.setAttribute('position', new THREE.BufferAttribute(pc, 3)); gc.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    MUNDO.add(new THREE.Points(gc, new THREE.PointsMaterial({ size: 2.2, vertexColors: true, sizeAttenuation: false, transparent: true, depthWrite: false })));
  }
  function luzesNoite() {
    S.fog = new THREE.FogExp2(0x0a1226, 0.0028);
    MUNDO.add(new THREE.HemisphereLight(0x6f86c8, 0x1a1f2a, 1.35));
    const lua = new THREE.DirectionalLight(0xb4c6ff, 2.3); lua.position.set(-60, 90, 50); lua.target.position.set(-4, 0, -10);
    lua.castShadow = true; lua.shadow.mapSize.set(2048, 2048); lua.shadow.bias = -0.0004; lua.shadow.normalBias = 0.03;
    const sc = lua.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 24; sc.bottom = -24; sc.near = 10; sc.far = 220;
    MUNDO.add(lua, lua.target);
    const den = new THREE.PointLight(0xdff0ff, 9, 11, 1.4); den.position.set(-8.5, 2.9, -11.5); MUNDO.add(den);   // luminária do POP
    const tela = new THREE.PointLight(0x5ad8ff, 1.6, 2.5, 2); tela.position.set(-8.6, 1.3, -11.9); MUNDO.add(tela); // brilho da tela do OTDR
    const rompe = new THREE.PointLight(0xff6a4a, 5, 16, 1.6); rompe.position.set(X_ROMPE, 3.5, -3.5); MUNDO.add(rompe); M3._luzRompe = rompe;
    const alarme = glow(0xff4a3a, 3, 0.9); alarme.position.set(X_ROMPE + 0.3, 4.2, POSTE_Z + 0.8); MUNDO.add(alarme); M3._alarme = alarme;
  }

  // ---------------------------------------------------------------- estrada de chão batido com acostamento e asfalto
  function estrada() {
    const asf = tex(512, 512, (g, w, h) => { g.fillStyle = '#26282c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = hash(i * 3.3) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.12)'; g.fillRect(hash(i) * w, hash(i + 7) * h, 2, 2); }
      g.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 5; i++) g.fillRect(0, 60 + i * 97, w, 2); }, [60, 1]);
    const rua = m(new THREE.PlaneGeometry(700, 7.5), std(0xffffff, { map: asf, roughness: 0.85 }), 150, 0.01, 0); rua.rotation.x = -Math.PI / 2; rua.receiveShadow = true;
    for (let x = -180; x < 480; x += 7) { const f = m(new THREE.PlaneGeometry(3.2, 0.16), bas(0xd8b23a), x, 0.02, 0); f.rotation.x = -Math.PI / 2; }
    [-3.6, 3.6].forEach(z => { const b = m(new THREE.PlaneGeometry(700, 0.14), bas(0xd9d9d2), 150, 0.02, z); b.rotation.x = -Math.PI / 2; });
    const chao = tex(256, 256, (g, w, h) => { g.fillStyle = '#18241a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const k = hash(i * 1.7); g.fillStyle = k > 0.66 ? '#24361f' : k > 0.33 ? '#121c12' : '#1d2c19'; g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2, 3); } }, [90, 90]);
    const c = m(new THREE.PlaneGeometry(1200, 1200), std(0xffffff, { map: chao, roughness: 1 }), 150, 0, 0); c.rotation.x = -Math.PI / 2; c.receiveShadow = true;
    // cerca de arame do outro lado da estrada
    const mad = std(0x4a3a2c, { roughness: 1 });
    for (let x = -60; x < 360; x += 6) m(new THREE.BoxGeometry(0.12, 1.3, 0.12), mad, x, 0.65, 6.2);
    [0.5, 0.9, 1.25].forEach(y => m(new THREE.BoxGeometry(420, 0.015, 0.015), std(0x8a8d92, { metalness: 0.7 }), 150, y, 6.2));
  }
  // pinheiros (cone em camadas) ao longo da estrada, por hash
  function pinheiro(x, z, s) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); MUNDO.add(g);
    m(new THREE.CylinderGeometry(0.16, 0.24, 2.4, 7), std(0x3b2b20, { roughness: 1 }), 0, 1.2, 0, g);
    const f = std(0x1d3a26, { roughness: 0.95, flatShading: true });
    [[2.4, 2.0, 2.6], [3.6, 1.6, 2.2], [4.7, 1.15, 1.8], [5.6, 0.7, 1.3]].forEach(([y, r, h], i) => { const c = m(new THREE.ConeGeometry(r, h, 8), f, 0, y, 0, g); c.rotation.y = i * 0.7; });
    return g;
  }
  function pinheiros() {
    for (let i = 0; i < 70; i++) {
      const x = -40 + i * 6 + hash(i) * 4, lado = hash(i + 9) > 0.5 ? 1 : -1, z = lado > 0 ? 10 + hash(i + 3) * 26 : -15 - hash(i + 4) * 30;
      if (x > -20 && x < 2 && z < 0) continue;            // terreno do POP
      if (Math.abs(x - X_ROMPE) < 6 && z < 0) continue;  // lugar da árvore caída
      pinheiro(x, z, 1.1 + hash(i + 5) * 0.9);
    }
  }

  // ---------------------------------------------------------------- POP: abrigo de concreto aberto na frente
  function abrigoPop() {
    const g = new THREE.Group(); g.position.copy(POP); MUNDO.add(g);
    const conc = tex(256, 256, (c, w, h) => { c.fillStyle = '#8d8a83'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6000; i++) { c.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; c.fillRect(hash(i + 3) * w, hash(i + 5) * h, 2, 2); }
      c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2; for (let y = 0; y < h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } }, [2, 1]);
    const par = std(0xffffff, { map: conc, roughness: 0.95 }), E = 0.2, Lx = 7, Lz = 5.2, Hh = 3.2;
    const p1 = m(new THREE.BoxGeometry(E, Hh, Lz), par, -Lx / 2, Hh / 2, 0, g), p2 = m(new THREE.BoxGeometry(E, Hh, Lz), par, Lx / 2, Hh / 2, 0, g), p3 = m(new THREE.BoxGeometry(Lx, Hh, E), par, 0, Hh / 2, -Lz / 2, g);
    [p1, p2, p3].forEach(o => { o.castShadow = true; o.receiveShadow = true; });
    m(new THREE.BoxGeometry(Lx + 0.6, 0.22, Lz + 0.8), std(0x6d6a64, { roughness: 1 }), 0, Hh + 0.11, 0.2, g).castShadow = true;   // laje
    const piso = tex(256, 256, (c, w, h) => { c.fillStyle = '#5c6066'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 3; for (let i = 0; i <= w; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } }, [4, 3]);
    const pis = m(new THREE.PlaneGeometry(Lx - 0.2, Lz - 0.2), std(0xffffff, { map: piso, roughness: 0.6 }), 0, 0.02, 0, g); pis.rotation.x = -Math.PI / 2; pis.receiveShadow = true;
    // porta de enrolar levantada, luminária tubular, placa de risco sem marca
    m(new THREE.BoxGeometry(Lx - 0.4, 0.4, 0.3), std(0x7c8086, { metalness: 0.6, roughness: 0.4 }), 0, Hh - 0.25, Lz / 2, g);
    m(new THREE.BoxGeometry(1.4, 0.06, 0.12), std(0xffffff, { emissive: 0xe8f4ff, emissiveIntensity: 2.2 }), 0.6, Hh - 0.08, -0.5, g);
    const placa = m(new THREE.PlaneGeometry(0.5, 0.5), bas(0xf2c230), Lx / 2 + 0.11, 1.9, 1.4, g); placa.rotation.y = Math.PI / 2;
    const tri = m(new THREE.CircleGeometry(0.16, 3), bas(0x111111), Lx / 2 + 0.115, 1.88, 1.4, g); tri.rotation.set(0, Math.PI / 2, Math.PI / 2);
    // bancada com tampo de madeira
    const bnc = new THREE.Group(); bnc.position.set(BANCADA.x - POP.x, 0, BANCADA.z - POP.z); g.add(bnc);
    m(RB(2.2, 0.06, 0.9, 0.02), std(0x7a5a3c, { roughness: 0.6 }), 0, 0.89, 0, bnc);
    [[-1.0, -0.38], [1.0, -0.38], [-1.0, 0.38], [1.0, 0.38]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.06, 0.86, 0.06), std(0x2a2c30, { metalness: 0.5 }), x, 0.43, z, bnc));
    m(RB(0.35, 0.05, 0.25, 0.01), std(0x2a2c30), 0.75, 0.94, 0.1, bnc);   // estojo de limpeza
    // cabo da rua entrando pela parede direita e subindo para o mastro
    return sombra(g, true);
  }
  function rackPop() {
    const g = new THREE.Group(); g.position.copy(RACK_P); MUNDO.add(g);
    const preto = std(0x16181c, { roughness: 0.5, metalness: 0.3 });
    [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.05, 2.0, 0.05), preto, x, 1.0, z, g));
    [0.05, 1.98].forEach(y => m(new THREE.BoxGeometry(0.65, 0.04, 0.65), preto, 0, y, 0, g));
    // DIO 1U com adaptadores verdes (frente para +z)
    const dio = new THREE.Group(); dio.position.set(0, 1.45, 0.3); g.add(dio);
    m(RB(0.56, 0.06, 0.3, 0.008), std(0x2b2e33, { metalness: 0.5, roughness: 0.4 }), 0, 0, -0.15, dio);
    for (let i = 0; i < 12; i++) m(RB(0.03, 0.035, 0.03, 0.004), std(VERDE, { roughness: 0.35 }), -0.23 + i * 0.042, 0, 0.012, dio);
    // OLT 2U com LEDs
    const olt = new THREE.Group(); olt.position.set(0, 1.2, 0.3); g.add(olt);
    m(RB(0.56, 0.11, 0.4, 0.01), std(0x3a3e45, { metalness: 0.5, roughness: 0.35 }), 0, 0, -0.2, olt);
    for (let i = 0; i < 16; i++) { const l = m(new THREE.SphereGeometry(0.006, 8, 6), bas(0x46ff8a), -0.24 + i * 0.03, 0.03, 0.005, olt); OLT_LED.push(l); }
    for (let i = 0; i < 8; i++) m(RB(0.025, 0.02, 0.02, 0.003), std(0x2f6fd0, { roughness: 0.4 }), -0.24 + i * 0.06, -0.02, 0.01, olt);
    // cordões amarelos da OLT para o DIO (folga em arco)
    for (let i = 0; i < 6; i++) tubo([V(-0.24 + i * 0.06, 1.18, 0.32), V(-0.24 + i * 0.06, 1.22, 0.42), V(-0.23 + i * 0.042, 1.42, 0.4), V(-0.23 + i * 0.042, 1.45, 0.33)].map(p => p.add(RACK_P)), 0.004, std(AMARELO, { roughness: 0.5 }), MUNDO, 16);
    return sombra(g);
  }
  // cabo da rua: sai do DIO, sobe pela parede, atravessa até o mastro e vai poste a poste até o rompimento
  function rotaDoCabo() {
    const p = [RACK_P.clone().add(V(0.2, 1.45, 0.05)), RACK_P.clone().add(V(0.2, 2.6, 0.05)), V(-5.6, 2.9, -12.6), V(-5.3, 2.9, -12.6), V(-2, 5.5, -9), V(XS[0], PRESO_Y, POSTE_Z + 0.25)];
    for (let i = 0; i < XS.length - 1; i++) {
      const a = XS[i], b = XS[i + 1];
      if (a >= X_ROMPE) break;
      caten(V(a, PRESO_Y, POSTE_Z + 0.25), V(b, PRESO_Y, POSTE_Z + 0.25), 0.4, 16).slice(1).forEach(q => { if (q.x <= X_ROMPE - 0.3) p.push(q); });
    }
    return p;
  }

  // ---------------------------------------------------------------- OTDR (aparelho de bancada com alça e cantoneiras)
  function aparelhoOtdr() {
    const g = new THREE.Group(); g.position.copy(OTDR_P); g.rotation.set(-0.35, 0.18, 0); MUNDO.add(g);
    m(RB(0.34, 0.22, 0.075, 0.02), std(0x2f3a48, { roughness: 0.55 }), 0, 0, 0, g);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => m(RB(0.06, 0.06, 0.085, 0.02), std(0xff7a1a, { roughness: 0.8 }), sx * 0.155, sy * 0.095, 0, g));
    m(RB(0.24, 0.15, 0.006, 0.006), std(0x0b0d10, { roughness: 0.2 }), -0.03, 0.01, 0.038, g);
    const tela = canvasTex(640, 400);
    m(new THREE.PlaneGeometry(0.228, 0.142), bas(0xffffff, { map: tela.t }), -0.03, 0.01, 0.0415, g);
    [[0.13, 0.05, 0x2f8f4e], [0.13, 0.01, 0x8a929c], [0.13, -0.03, 0x8a929c], [0.13, -0.07, 0xd9452b]].forEach(([x, y, c]) => m(RB(0.035, 0.026, 0.01, 0.005), std(c, { roughness: 0.4 }), x, y, 0.04, g));
    const alca = m(new THREE.TorusGeometry(0.09, 0.012, 8, 24, Math.PI), std(0x1c1f24, { roughness: 0.6 }), 0, 0.115, -0.01, g);
    // portas no topo: OTDR (verde, APC) e VFL
    m(RB(0.024, 0.02, 0.024, 0.004), std(VERDE, { roughness: 0.35 }), -0.08, 0.118, 0.01, g);
    m(RB(0.024, 0.02, 0.024, 0.004), std(0x2f6fd0, { roughness: 0.35 }), -0.04, 0.118, 0.01, g);
    sombra(g);
    let ult = '';
    // tela: traço até a fração `prog`, cursor opcional em km, comprimento de onda
    function desenha(prog, cursor, lam, alerta) {
      const k = Math.round(prog * 120) + '|' + cursor + '|' + lam + '|' + alerta; if (k === ult) return; ult = k;
      const c = tela.g, w = 640, h = 400;
      c.fillStyle = '#071019'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#0e2233'; c.fillRect(0, 0, w, 48);
      c.font = 'bold 28px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillStyle = alerta ? '#ffd166' : '#9fe8ff'; c.fillText('λ ' + lam + ' nm', 16, 34);
      c.textAlign = 'right'; c.fillStyle = '#c9d2df'; c.fillText(alerta ? 'REDE ATIVA' : 'OTDR · 3 km', w - 16, 34);
      c.strokeStyle = 'rgba(120,180,220,.14)'; c.lineWidth = 1; for (let x = 40; x < w; x += 60) { c.beginPath(); c.moveTo(x, 60); c.lineTo(x, h - 40); c.stroke(); } for (let y = 80; y < h - 40; y += 50) { c.beginPath(); c.moveTo(40, y); c.lineTo(w - 10, y); c.stroke(); }
      const k2x = (km) => 40 + (w - 60) * km / 3, y0 = 110;
      c.strokeStyle = '#37e6ff'; c.lineWidth = 4; c.shadowColor = '#37e6ff'; c.shadowBlur = 10; c.beginPath();
      const fim = 3 * prog;
      for (let i = 0; i <= 300; i++) { const km = i / 100; if (km > fim) break; const yy = y0 + (h - 160) * (1 - nivel(km)); if (i === 0) c.moveTo(k2x(km), yy); else c.lineTo(k2x(km), yy); }
      c.stroke(); c.shadowBlur = 0;
      if (cursor != null && cursor !== '') {
        const x = k2x(parseFloat(cursor)); c.strokeStyle = '#ff5a4d'; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(x, 56); c.lineTo(x, h - 40); c.stroke(); c.setLineDash([]);
        c.fillStyle = '#ff5a4d'; c.font = 'bold 30px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('A: ' + parseFloat(cursor).toFixed(3).replace('.', ',') + ' km', x + 10, h - 52);
      }
      c.fillStyle = '#56606f'; c.font = '20px "DejaVu Sans Mono", monospace'; c.textAlign = 'center'; [0, 1, 2, 3].forEach(km => c.fillText(km + ' km', k2x(km), h - 12));
      tela.t.needsUpdate = true;
    }
    desenha(0, '', '1310', false);
    return { g, desenha };
  }
  // nível relativo (0..1) do traço do NOSSO caso: conector no DIO, emenda na CEO (1,05 km), rompimento em 1,5 km
  function nivel(km) {
    if (km < 0.012) return 0.62 + 0.36 * Math.sin(Math.PI * km / 0.012);       // pico do conector de saída
    let v = 0.62 - 0.07 * km;                                                   // inclinação (exagerada para aparecer)
    if (km > X_CEO / KM) v -= 0.13;                                             // degrau da emenda
    const kr = X_ROMPE / KM;
    if (km > kr - 0.01 && km <= kr) v += 0.16 * Math.sin(Math.PI * (km - kr + 0.01) / 0.01);   // reflexo na ponta quebrada
    if (km > kr) v = 0.05 + 0.025 * Math.sin(km * 377) * Math.cos(km * 91);                    // ruído depois do fim
    return v;
  }
  // bobina de lançamento: caixa redonda com tampa transparente, carretel de fibra e dois rabichos
  function bobinaLancamento() {
    const g = new THREE.Group(); g.position.copy(BOBINA_P); MUNDO.add(g);
    m(new THREE.CylinderGeometry(0.15, 0.15, 0.008, 40), std(0x22262c, { roughness: 0.5 }), 0, -0.026, 0, g);   // fundo
    m(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 40, 1, true), std(0x22262c, { roughness: 0.5, side: THREE.DoubleSide }), 0, 0, 0, g);   // parede
    for (let i = 0; i < 7; i++) m(new THREE.TorusGeometry(0.06 + i * 0.011, 0.005, 6, 40), std(AMARELO, { roughness: 0.45 }), 0, 0.02 + (i % 2) * 0.004, 0, g).rotation.x = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.046, 0.046, 0.05, 24), std(0x9aa3ad, { metalness: 0.6, roughness: 0.3 }), 0, 0.01, 0, g);
    const tampa = m(new THREE.CylinderGeometry(0.152, 0.152, 0.006, 40), std(0xbfe8ff, { transparent: true, opacity: 0.1, roughness: 0.05 }), 0, 0.034, 0, g);
    tampa.castShadow = false;
    m(RB(0.03, 0.02, 0.02, 0.004), std(VERDE), 0.15, 0.0, 0.02, g); m(RB(0.03, 0.02, 0.02, 0.004), std(VERDE), 0.15, 0.0, -0.02, g);
    const et = rotulo('BOBINA 500 m', '#f2c230', 0.035, g, 640); et.position.set(0, 0.06, -0.19);
    return { g, et };
  }
  // cordões: OTDR -> bobina -> adaptador do DIO
  function cordoes() {
    const portaO = OTDR.g.localToWorld(V(-0.08, 0.13, 0.01)), bobA = BOBINA_P.clone().add(V(0.16, 0, 0.02)), bobB = BOBINA_P.clone().add(V(0.16, 0, -0.02));
    const dio = RACK_P.clone().add(V(-0.23 + 2 * 0.042, 1.45, 0.33));
    tubo([portaO, portaO.clone().add(V(0, 0.035, -0.05)), V(-8.45, 0.99, -12.62), V(-7.75, 0.97, -12.55), bobA.clone().add(V(0.1, 0.0, -0.08)), bobA], 0.004, std(AMARELO, { roughness: 0.5 }), MUNDO, 40);
    M3._cordaoDio = tubo([bobB, bobB.clone().add(V(0.12, 0.02, -0.08)), V(-8.6, 0.97, -12.75), V(-10.3, 0.97, -12.72), V(-10.85, 1.2, -12.5), dio.clone().add(V(0.02, -0.08, 0.12)), dio], 0.004, std(AMARELO, { roughness: 0.5 }), MUNDO, 60);
  }

  // ---------------------------------------------------------------- postes de madeira, cabo, sobras enroladas e luminárias
  function posteMadeira(x) {
    const g = new THREE.Group(); g.position.set(x, 0, POSTE_Z); MUNDO.add(g);
    m(new THREE.CylinderGeometry(0.13, 0.18, 9, 10), std(0x4b3a2b, { roughness: 1 }), 0, 4.5, 0, g);
    m(new THREE.BoxGeometry(0.1, 0.1, 1.8), std(0x3d2f22), 0, 8.6, 0, g);
    [-0.75, 0.75].forEach(z => m(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 10), std(0x8fb7c9, { roughness: 0.2, metalness: 0.1 }), 0, 8.73, z, g));
    m(new THREE.BoxGeometry(0.2, 0.14, 0.05), std(0x5c5f63, { metalness: 0.6 }), 0, PRESO_Y, 0.16, g);
    return g;
  }
  function linhaPostes() {
    XS.forEach(posteMadeira);
    const fio = std(0x55585c, { metalness: 0.6 });
    for (let i = 0; i < XS.length - 1; i++) [-0.75, 0.75].forEach(z => tubo(caten(V(XS[i], 8.8, POSTE_Z + z), V(XS[i + 1], 8.8, POSTE_Z + z), 0.6, 8), 0.01, fio, MUNDO, 12));
    const pts = rotaDoCabo(); CABO_ROTA = tubo(pts, 0.06, std(0x24272d, { roughness: 0.5 }), MUNDO, 400);
    // depois do rompimento: as duas pontas caídas e o cabo seguindo até o fim da rota
    const kr = X_ROMPE, xa = XS.filter(x => x < kr).pop(), xb = XS.find(x => x > kr);
    PONTAS.push(tubo([V(kr - 0.3, PRESO_Y - 0.6, POSTE_Z + 0.25), V(kr + 0.2, 3.5, POSTE_Z + 0.6), V(kr + 0.8, 0.9, POSTE_Z + 1.2), V(kr + 1.6, 0.06, POSTE_Z + 1.5)], 0.06, std(0x24272d), MUNDO, 30));
    PONTAS.push(tubo([V(xb, PRESO_Y, POSTE_Z + 0.25), V(xb - 5, PRESO_Y - 1.8, POSTE_Z + 0.4), V(kr + 3, 1.8, POSTE_Z + 1.0), V(kr + 0.5, 0.06, POSTE_Z + 2.2)], 0.06, std(0x24272d), MUNDO, 30));
    CABO_INTEIRO = tubo(caten(V(xa, PRESO_Y, POSTE_Z + 0.25), V(xb, PRESO_Y, POSTE_Z + 0.25), 0.4, 16).filter(q => q.x >= kr - 0.6), 0.06, std(0x24272d), MUNDO, 30);
    for (let i = XS.indexOf(xb); i < XS.length - 1; i++) tubo(caten(V(XS[i], PRESO_Y, POSTE_Z + 0.25), V(XS[i + 1], PRESO_Y, POSTE_Z + 0.25), 0.4, 8), 0.06, std(0x24272d), MUNDO, 16);
    // sobras de cabo enroladas (cruzetas de reserva) em dois postes
    X_SOBRAS.forEach(x => {
      const g = new THREE.Group(); g.position.set(x, 5.4, POSTE_Z + 0.32); MUNDO.add(g);
      const h = glow(0xffd166, 9, 0); h.position.set(0, 0, 0.3); g.add(h); const r = rotulo('SOBRA', '#ffd166', 3.4, g, 512); r.position.set(0, 3.2, 0.3); r.material.opacity = 0; r.material.fog = false;
      SOBRAS.push({ x, h, r });
      m(new THREE.BoxGeometry(1.1, 0.08, 0.08), std(0x8a8d92, { metalness: 0.6 }), 0, 0, 0, g).rotation.z = Math.PI / 4;
      m(new THREE.BoxGeometry(1.1, 0.08, 0.08), std(0x8a8d92, { metalness: 0.6 }), 0, 0, 0, g).rotation.z = -Math.PI / 4;
      for (let i = 0; i < 4; i++) m(new THREE.TorusGeometry(0.42 + i * 0.025, 0.028, 8, 36), std(PRETO), 0, 0, 0.05 + i * 0.02, g);
      sombra(g);
    });
    // luminárias de vapor de sódio em alguns postes
    XS.forEach((x, i) => { if (i % 2) return; const l = glow(0xffb45a, 3.2, 0.85); l.position.set(x, 7.9, POSTE_Z + 1.2); MUNDO.add(l);
      m(RB(0.3, 0.1, 0.55, 0.04), std(0x3a3d42, { metalness: 0.4 }), x, 8.0, POSTE_Z + 1.0); });
  }
  // CEO (caixa de emenda cilíndrica) presa no poste da emenda
  function caixaEmenda() {
    const g = new THREE.Group(); g.position.set(X_CEO + 0.4, PRESO_Y - 0.25, POSTE_Z + 0.35); g.rotation.z = Math.PI / 2; MUNDO.add(g);
    m(new THREE.CylinderGeometry(0.2, 0.2, 0.75, 24), std(0x1d2024, { roughness: 0.5 }), 0, 0, 0, g);
    m(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0x1d2024, { roughness: 0.5 }), 0, 0.375, 0, g);
    m(new THREE.CylinderGeometry(0.23, 0.23, 0.12, 24), std(0x2d3138, { metalness: 0.4 }), 0, -0.36, 0, g);
    return sombra(g);
  }
  // árvore caída que rompeu o cabo no quilômetro e meio
  let ARVORE, CABO_INTEIRO, PONTAS = [], FAISCAS = [], SOBRAS = [];
  const ARV_BASE = V(X_ROMPE - 1.5, 0.35, -16), ARV_YAW = -0.35;
  function arvoreCaida() {
    const g = new THREE.Group(); g.position.copy(ARV_BASE); g.rotation.order = 'YXZ'; g.rotation.y = ARV_YAW; MUNDO.add(g); ARVORE = g;
    const tronco = m(new THREE.CylinderGeometry(0.22, 0.38, 13, 9), std(0x3a2a1e, { roughness: 1 }), 0, 0, 6.2, g); tronco.rotation.x = Math.PI / 2 - 0.05;
    const f = std(0x1f3a24, { roughness: 0.95, flatShading: true });
    for (let i = 0; i < 7; i++) { const c = m(new THREE.ConeGeometry(1.4 - i * 0.12, 2.2, 7), f, (hash(i) - 0.5) * 1.6, 0.6 + hash(i + 2) * 0.5, 9 + i * 0.85, g); c.rotation.set(Math.PI / 2 + (hash(i + 4) - 0.5), 0, hash(i + 6)); }
    m(new THREE.CylinderGeometry(0.4, 0.45, 0.9, 9), std(0x4a3626, { roughness: 1 }), ARV_BASE.x, 0.45, ARV_BASE.z - 0.3);   // toco
    for (let i = 0; i < 26; i++) { const sp = glow(i % 3 ? 0xffd27a : 0xffffff, 0.35 + hash(i) * 0.4, 0); MUNDO.add(sp); FAISCAS.push(sp); }
    return sombra(g);
  }
  // queda: 0 = em pé, 1 = deitada; o cabo arrebenta quando o tronco cruza a altura do cabo (q ≈ 0,64)
  const Q_ESTALO = 0.64;
  function quedaArvore(q, tEstalo) {
    ARVORE.rotation.x = -Math.PI / 2 * (1 - q);
    const rompido = q >= Q_ESTALO;
    CABO_INTEIRO.visible = !rompido; PONTAS.forEach(o => { o.visible = rompido; });
    const ponto = V(X_ROMPE, PRESO_Y - 0.4, POSTE_Z + 0.25);
    FAISCAS.forEach((sp, i) => {
      if (tEstalo == null || tEstalo < 0 || tEstalo > 0.9) { sp.material.opacity = 0; return; }
      const a = hash(i * 3) * Math.PI * 2, el = 0.3 + hash(i * 5) * 1.0, v = 5 + hash(i * 7) * 7;
      sp.position.set(ponto.x + Math.cos(a) * Math.cos(el) * v * tEstalo, ponto.y + Math.sin(el) * v * tEstalo - 4.9 * tEstalo * tEstalo, ponto.z + Math.sin(a) * Math.cos(el) * v * tEstalo);
      sp.material.opacity = Math.max(0, 1 - tEstalo / 0.9);
    });
  }

  // ---------------------------------------------------------------- holograma do traço, alinhado com a rota
  function hologramaTraco() {
    const g = new THREE.Group(); MUNDO.add(g);
    // painel com grade
    const grade = tex(1024, 128, (c, w, h) => { c.fillStyle = 'rgba(10,40,60,0.35)'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(80,200,255,.45)'; c.lineWidth = 2;
      for (let i = 0; i <= 30; i++) { const x = i / 30 * w; c.globalAlpha = i % 5 ? 0.35 : 1; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.globalAlpha = 0.5; for (let j = 0; j <= 4; j++) { const y = j / 4 * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.globalAlpha = 1; });
    const painel = m(new THREE.PlaneGeometry(300, HOLO_A), new THREE.MeshBasicMaterial({ map: grade, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 150, HOLO_Y + HOLO_A / 2, POSTE_Z, g);
    // traço: tubo brilhante, desenhado com drawRange
    const pts = [], arco = [0]; let L = 0;
    for (let i = 0; i <= 600; i++) { const km = i / 200; const p = V(km * KM, HOLO_Y + 1 + (HOLO_A - 2) * nivel(km), POSTE_Z + 0.05); if (pts.length) { L += p.distanceTo(pts[pts.length - 1]); arco.push(L); } pts.push(p); }
    const caminho = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) caminho.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    const geo = new THREE.TubeGeometry(caminho, 1800, 0.38, 6, false);
    const linha = m(geo, aditivo(CIANO, 1), 0, 0, 0, g); linha.material.fog = false;
    const brilho = m(new THREE.TubeGeometry(caminho, 1800, 1.1, 6, false), aditivo(CIANO, 0.2), 0, 0, 0, g); brilho.material.fog = false;
    const total = geo.index.count, cabeca = glow(0xbff6ff, 4, 1); cabeca.material.fog = false; g.add(cabeca);
    // eixos e rótulos
    const kms = [];
    [0, 0.5, 1, 1.5, 2, 2.5, 3].forEach(km => { const r = rotulo(String(km).replace('.', ',') + (km === 3 ? ' km' : ''), '#7fdcff', 4.6, g, km === 3 ? 640 : 384); r.position.set(km * KM, HOLO_Y - 2.4, POSTE_Z); r.material.fog = false; kms.push(r); });
    const db = rotulo('dB', '#7fdcff', 3.6, g, 256); db.position.set(-4, HOLO_Y + HOLO_A - 1, POSTE_Z); db.material.fog = false;
    // marcas dos eventos (aparecem com o traço)
    const evs = [[0.0, 'CONECTOR', '#ffb020'], [X_CEO / KM, 'EMENDA', '#e8ecf2'], [X_ROMPE / KM, 'ROMPEU', '#ff5a4d']].map(([km, nome, cor]) => {
      const r = rotulo(nome, cor, 5.4, g, 640); r.position.set(km * KM + (km === 0 ? 12 : 0), HOLO_Y + HOLO_A + 3, POSTE_Z); r.material.fog = false; return { km, r };
    });
    function mostra(prog, op, semRotulos) {   // prog: fração da rota (0..1 = 0..3 km) já desenhada
      const km = 3 * clamp(prog), i = Math.min(arco.length - 1, Math.round(km * 200)), f = arco[i] / L;
      geo.setDrawRange(0, Math.floor(total * f / 3) * 3); brilho.geometry.setDrawRange(0, Math.floor(brilho.geometry.index.count * f / 3) * 3);
      cabeca.position.copy(pts[i]); cabeca.material.opacity = prog > 0 && prog < 1 ? op : 0;
      painel.material.opacity = 0.55 * op; linha.material.opacity = op; brilho.material.opacity = 0.18 * op;
      evs.forEach(e => { e.r.material.opacity = km >= e.km && !semRotulos && !M3._semEventos ? op : 0; });   // na leitura, os anéis já marcam o evento
      kms.forEach(r => { r.material.opacity = semRotulos ? 0 : op; }); db.material.opacity = semRotulos ? 0 : op;
      g.visible = op > 0.01;
    }
    // destaques da leitura evento por evento: anel no traço + feixe tracejado até o objeto real (DIO, CEO, árvore)
    const alvos = { conector: [0, RACK_P.clone().add(V(0, 1.45, 0.33))], emenda: [X_CEO / KM, V(X_CEO + 0.4, PRESO_Y - 0.25, POSTE_Z + 0.35)], rompeu: [X_ROMPE / KM, V(X_ROMPE, 3, POSTE_Z + 0.6)] };
    const dest = {};
    Object.entries(alvos).forEach(([nome, [km, obj]]) => {
      const cor = nome === 'rompeu' ? 0xff5a4d : nome === 'conector' ? 0xffb020 : 0xe8ecf2;
      const p = V(km * KM, HOLO_Y + 1 + (HOLO_A - 2) * nivel(Math.max(0.006, km)), POSTE_Z + 0.1);
      const anel = m(new THREE.RingGeometry(3.4, 4.4, 48), aditivo(cor, 0), p.x, p.y, p.z + 0.1, g); anel.material.fog = false;
      const dir = obj.clone().sub(p), L2 = dir.length();
      const elo = m(new THREE.CylinderGeometry(0.22, 0.22, L2, 8, 1, true), aditivo(cor, 0), 0, 0, 0, g); elo.material.fog = false;
      elo.position.copy(p.clone().add(obj).multiplyScalar(0.5)); elo.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
      const brilhoObj = glow(cor, nome === 'conector' ? 2.2 : 7, 0); brilhoObj.position.copy(obj); brilhoObj.material.fog = false; g.add(brilhoObj);
      dest[nome] = { anel, elo, brilhoObj, p };
    });
    const inclin = rotulo('PERDA NORMAL · 0,35 dB/km', '#3dff9a', 3.4, g, 1536); inclin.position.set(52, HOLO_Y + 1 + (HOLO_A - 2) * nivel(0.52) + 4, POSTE_Z); inclin.material.opacity = 0; inclin.material.fog = false;
    function destaca(nome, k, t) {   // k: 0..1 intensidade
      if (nome === 'perda') { inclin.material.opacity = k; return; }
      const d = dest[nome]; const pul = 0.75 + 0.25 * Math.sin(t * 6);
      d.anel.material.opacity = k * pul; d.anel.scale.setScalar(1 + 0.15 * Math.sin(t * 6)); d.elo.material.opacity = 0.8 * k; d.brilhoObj.material.opacity = k * pul;
    }
    mostra(0, 0);
    return { g, mostra, destaca, dest };
  }
  // feixe do cursor descendo do holograma até o rompimento, com anel no chão e a distância
  function cursorRompimento() {
    const g = new THREE.Group(); MUNDO.add(g);
    const feixe = m(new THREE.CylinderGeometry(0.12, 0.12, HOLO_Y + HOLO_A, 10, 1, true), aditivo(0xff5a4d, 0.9), X_ROMPE, (HOLO_Y + HOLO_A) / 2, POSTE_Z, g); feixe.material.fog = false;
    const halo = m(new THREE.CylinderGeometry(0.6, 0.6, HOLO_Y + HOLO_A, 16, 1, true), aditivo(0xff5a4d, 0.15), X_ROMPE, (HOLO_Y + HOLO_A) / 2, POSTE_Z, g); halo.material.fog = false;
    const anel = m(new THREE.RingGeometry(1.4, 1.8, 48), aditivo(0xff5a4d, 0.9), X_ROMPE, 0.05, POSTE_Z + 1.2, g); anel.rotation.x = -Math.PI / 2;
    const txt = rotulo('1,5 km', '#ff8a7a', 3.2, g, 512); txt.position.set(X_ROMPE, HOLO_Y + HOLO_A + 5.5, POSTE_Z); txt.material.fog = false;
    CURSOR = { g, feixe, halo, anel, txt };
    g.visible = false;
  }
  // pulso do OTDR correndo pelo cabo de verdade, com ecos voltando
  function pulsoNaRota() {
    const curva = CABO_ROTA.userData.curva;
    const tab = []; for (let i = 0; i <= 2000; i++) tab.push(curva.getPointAt(i / 2000).x);
    const uDeX = (x) => { let a = 0, b = tab.length - 1; if (x <= tab[0]) return 0; while (b - a > 1) { const c = (a + b) >> 1; if (tab[c] < x) a = c; else b = c; } return b / 2000; };
    const s = glow(0xc8fbff, 2.6, 0); MUNDO.add(s);
    const ecos = []; for (let i = 0; i < 10; i++) { const e = glow(LARANJA, 0.9, 0); MUNDO.add(e); ecos.push(e); }
    function em(x, op) {   // pulso na posição x do mundo (0 = saída do POP para os postes); x < 0: ainda no POP
      const u = x <= 0 ? clamp(0.06 + x / 80) : uDeX(x);
      s.position.copy(curva.getPointAt(Math.max(0, Math.min(1, u)))); s.material.opacity = op;
      ecos.forEach((e, i) => { const xe = x - 9 - i * 7.5; if (xe < 2 || op <= 0) { e.material.opacity = 0; return; } e.position.copy(curva.getPointAt(uDeX(xe))); e.material.opacity = 0.75 * op * (1 - i / 10); });
    }
    em(0, 0);
    return { em, s };
  }

  // ---------------------------------------------------------------- tabela de eventos (HUD preso à câmera)
  let TABELA;
  function tabelaEventos() {
    const k = canvasTex(1024, 360), g = k.g;
    const plano = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.252), new THREE.MeshBasicMaterial({ map: k.t, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    plano.renderOrder = 10; C.add(plano); plano.position.set(0, -0.38, -1.5); plano.visible = false;
    const linhas = [['1', '0,000', 'conector', '0,45 dB', '#ffb020', 'conector'], ['2', '1,050', 'emenda', '0,08 dB', '#e8ecf2', 'emenda'], ['3', '1,500', 'fim · rompeu', '—', '#ff5a4d', 'rompeu']];
    let ult = '';
    function desenha(ativo) {
      if (ativo === ult) return; ult = ativo;
      g.clearRect(0, 0, 1024, 360); g.fillStyle = 'rgba(6,14,24,.88)'; g.beginPath(); g.roundRect(4, 4, 1016, 352, 28); g.fill(); g.strokeStyle = 'rgba(80,200,255,.6)'; g.lineWidth = 3; g.stroke();
      g.font = 'bold 34px "DejaVu Sans Mono", monospace'; g.fillStyle = '#7fdcff'; g.textAlign = 'left'; g.fillText('EVENTOS', 36, 58);
      g.fillStyle = '#56606f'; g.font = '28px "DejaVu Sans Mono", monospace'; [['#', 36], ['km', 120], ['evento', 380], ['perda', 990]].forEach(([h, x]) => { g.textAlign = h === 'perda' ? 'right' : 'left'; g.fillText(h, x, 104); });
      linhas.forEach((r, i) => { const y = 160 + i * 66, on = r[5] === ativo;
        if (on) { g.fillStyle = 'rgba(80,200,255,.18)'; g.fillRect(20, y - 44, 984, 60); }
        g.font = (on ? 'bold ' : '') + '38px "DejaVu Sans Mono", monospace';
        [[r[0], 36, '#e8ecf2'], [r[1], 120, '#e8ecf2'], [r[2], 380, r[4]], [r[3], 990, '#e8ecf2']].forEach(([tx, x, cor], j) => { g.textAlign = j === 3 ? 'right' : 'left'; g.fillStyle = on || j === 2 ? cor : 'rgba(232,236,242,.55)'; g.fillText(tx, x, y); }); });
      k.t.needsUpdate = true;
    }
    desenha('');
    return { plano, desenha };
  }

  // ---------------------------------------------------------------- tráfego da rede ativa (download verde, upload laranja)
  function trafego(t, liga) {
    const curva = CABO_ROTA.userData.curva;
    if (!TRAFEGO.length) { for (let i = 0; i < 14; i++) { const e = glow(i % 2 ? LARANJA : 0x46ff8a, 1.1, 0); MUNDO.add(e); TRAFEGO.push(e); } }
    TRAFEGO.forEach((e, i) => { if (!liga) { e.material.opacity = 0; return; } const k = ((t * 0.05 + i / 14) % 1) * 0.12; e.position.copy(curva.getPointAt(i % 2 ? 0.12 - k : k)); e.material.opacity = 0.9; });
  }

  // ---------------------------------------------------------------- o núcleo: corte gigante da fibra monomodo
  let TUN = {};
  function nucleoFibra() {
    const g = new THREE.Group(); S.add(g); g.visible = false;
    const casca = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 140, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a6b8a, transparent: true, opacity: 0.16, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    casca.rotation.z = Math.PI / 2; g.add(casca);
    [[6, 0x46c8ff, 0.5], [1.15, 0x7ff0ff, 0.6]].forEach(([r, cor, op]) => [-1, 1].forEach(sd => { for (let i = 0; i < 2; i++) { const a = m(new THREE.TorusGeometry(r, 0.03, 6, 64), aditivo(cor, op * 0.6), -60 + i * 120, 0, 0, g); a.rotation.y = Math.PI / 2; } }));
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const l = m(new THREE.BoxGeometry(140, 0.025, 0.025), aditivo(0x46c8ff, 0.22), 0, Math.cos(a) * 6, Math.sin(a) * 6, g); }
    const nuc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 140, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x2bd4ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    nuc.rotation.z = Math.PI / 2; g.add(nuc);
    // centros de espalhamento (impurezas microscópicas do vidro) que acendem quando o pulso passa
    const n = 2600, pos = new Float32Array(n * 3), cor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = Math.sqrt(hash(i * 1.3)) * 1.1, a = hash(i * 2.7) * Math.PI * 2; pos.set([-68 + hash(i * 5.1) * 112, Math.cos(a) * r, Math.sin(a) * r], i * 3); }
    const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gp.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    const pontos = new THREE.Points(gp, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(pontos);
    // conector no fim: duas ferrolhas de cerâmica com um vão de ar (reflexo de Fresnel)
    const cer = std(0xf2efe8, { roughness: 0.35 });
    const f1 = m(new THREE.CylinderGeometry(2.6, 2.6, 10, 40), cer, 50, 0, 0, g); f1.rotation.z = Math.PI / 2;
    const f2 = m(new THREE.CylinderGeometry(2.6, 2.6, 10, 40), cer, 61.2, 0, 0, g); f2.rotation.z = Math.PI / 2;
    [f1, f2].forEach(f => { f.material = cer.clone(); f.material.transparent = true; f.material.opacity = 0.35; });
    const pulso = glow(0xd8fdff, 5, 1); pulso.scale.set(9, 3.2, 1); g.add(pulso);
    const nucleoPulso = glow(0xffffff, 2.2, 1); g.add(nucleoPulso);
    const volta = []; for (let i = 0; i < 46; i++) { const e = glow(LARANJA, 0.7, 0); g.add(e); volta.push(e); }
    const reflexo = glow(0xffb070, 8, 0); reflexo.scale.set(12, 4.5, 1); g.add(reflexo);
    const flash = glow(0xffffff, 14, 0); flash.position.set(55.6, 0, 0); g.add(flash);
    const l1 = rotulo('núcleo · 9 µm', '#7ff0ff', 1.4, g, 768); l1.position.set(-30, 2.3, 1.8);
    const l2 = rotulo('casca · 125 µm', '#46c8ff', 1.4, g, 768); l2.position.set(-30, 7.3, 0);
    const l3 = rotulo('CONECTOR', '#ffb020', 1.7, g, 640); l3.position.set(56, 4.4, 0);
    g.add(new THREE.AmbientLight(0x6aa8c8, 0.6)); const pl = new THREE.PointLight(0x9fe8ff, 30, 40, 1.5); g.add(pl);
    TUN = { g, pulso, nucleoPulso, volta, reflexo, flash, pontos, pos, cor, pl, l1, l2, l3 };
    return g;
  }
  // estado do corte da fibra no tempo da cena: o pulso corre de -68 a 55,6 (face do conector) em `per` segundos e recomeça
  function animaNucleo(lt, per) {
    const T = TUN, v = 124 / per, fase = lt % (per + 1.2), xp = -68 + v * Math.min(fase, per), chegou = fase >= per;
    T.pulso.position.set(xp, 0, 0); T.nucleoPulso.position.set(xp, 0, 0); T.pl.position.set(xp, 2, 3);
    T.pulso.material.opacity = T.nucleoPulso.material.opacity = chegou ? 0 : 1;
    // cada eco nasce onde o pulso estava e volta na mesma velocidade
    T.volta.forEach((e, i) => { const nasce = (i + 0.5) / T.volta.length * per, xn = -68 + v * nasce, idade = Math.min(fase, per + 1.2) - nasce;
      if (idade < 0) { e.material.opacity = 0; return; } const x = xn - v * idade; e.position.set(x, Math.sin(i * 2.1) * 0.5, Math.cos(i * 2.1) * 0.5); e.material.opacity = x > -68 ? 0.55 * Math.max(0.25, 1 - idade / per) : 0; });
    // reflexo forte na face do conector
    const ir = fase - per; T.flash.material.opacity = ir >= 0 ? Math.max(0, 1 - ir / 0.5) : 0;
    T.reflexo.position.set(55.6 - v * Math.max(0, ir), 0, 0); T.reflexo.material.opacity = ir >= 0 && ir < 1.2 ? 1 : 0;
    // impurezas acendem perto do pulso
    const pos = T.pos, cor = T.cor; for (let i = 0; i < cor.length / 3; i++) { const d = Math.abs(pos[i * 3] - xp); const b = chegou ? 0.15 : 0.15 + 1.4 * Math.exp(-d * d / 18); cor[i * 3] = 0.35 * b; cor[i * 3 + 1] = 0.85 * b; cor[i * 3 + 2] = b; }
    T.pontos.geometry.attributes.color.needsUpdate = true;
    return xp;
  }

  // ---------------------------------------------------------------- câmera: um plano em movimento por cena
  const otdrW = () => OTDR.g.getWorldPosition(V(0, 0, 0));
  function telaCam(off) { return { pos: OTDR.g.localToWorld(off.clone()), alvo: OTDR.g.localToWorld(V(-0.03, 0.01, 0)) }; }
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = suave(u);
    switch (id) {
      case 'gancho': {   // a árvore tomba e arrebenta o cabo; o drone recua e mostra os três quilômetros de postes
        const perto = { pos: V(X_ROMPE + 13 - 1.5 * clamp(lt / 1.8), 4.2, 15), alvo: V(X_ROMPE - 1, 5.2, POSTE_Z - 3) };
        const longe = { pos: V(X_ROMPE + 55, 42, 48), alvo: V(45, 2, -6) };
        const k = ease(clamp((lt - 2.0) / Math.max(1, d - 2.4)));
        const c = mistura(perto, longe, k); c.pos.y += Math.sin(Math.PI * k) * 8; return c;
      }
      case 'o_que': {    // da porta do POP até a tela do OTDR na bancada
        const fora = { pos: V(-6.5, 2.4, -4.2), alvo: otdrW() };
        return mistura(fora, telaCam(V(0.06, 0.12, 0.62)), ease(clamp(u * 1.1)));
      }
      case 'eco': {      // ao lado do pulso dentro do corte da fibra; no fim vira para o conector
        const xp = TUN.pulso.position.x;
        return { pos: V(Math.min(xp, 46) - 6, 3.2 + 1.2 * s, 13 - 3 * s), alvo: V(Math.min(xp, 52) + 4, 0, 0) };
      }
      case 'conta': { const a = 0.4 + 0.5 * s; return { pos: V(10 + 30 * Math.sin(a), 6, 30 * Math.cos(a)), alvo: V(10, 0, 0) }; }
      case 'mapa': {     // acompanha a cabeça do traço no holograma, de perto, enquanto o pulso corre no cabo
        const hx = Math.max(10, Math.min(X_ROMPE, M3._xPulso || 0));
        return { pos: V(hx - 32 + 6 * s, 31 + 3 * s, 40), alvo: V(hx + 6, HOLO_Y + 13, POSTE_Z) };
      }
      case 'eventos': return M3._camEventos;
      case 'curva': case 'ganho': {   // atrás do diagrama: deriva lenta ao longo do holograma
        const x0 = id === 'curva' ? 90 : 130;
        return { pos: V(x0 + 30 * s, 26, 48), alvo: V(x0 + 40 + 30 * s, 22, -5) };
      }
      case 'rompeu': {   // desce pelo feixe até o poste certo; nas "sobras" olha a rota para trás, depois volta ao rompimento
        const k = ease(clamp(lt / Math.max(1.2, M3._tCursor || d * 0.3)));
        const base = { pos: V(X_ROMPE - 26, 44, 42).lerp(V(X_ROMPE + 11, 5.5, 13), k), alvo: V(X_ROMPE, HOLO_Y + 8, POSTE_Z).lerp(V(X_ROMPE - 1, 2.2, POSTE_Z - 1.5), k) };
        const ts = M3._tSobras || d * 0.5, tp = M3._tPoste || d * 0.8;
        const olha = clamp((lt - ts + 0.3) / 0.7) * (1 - clamp((lt - tp + 0.4) / 0.7));
        const sobras = { pos: V(122, 6.5, 2.5), alvo: V(60, 5.8, POSTE_Z) };
        return mistura(base, sobras, ease(olha));
      }
      case 'bobina': {   // close na bobina de lançamento, girando em volta
        const a = -0.9 + 1.4 * s, c = BOBINA_P.clone().add(V(0, 0.02, 0));
        return { pos: c.clone().add(V(Math.sin(a) * (0.75 - 0.15 * s), 0.62 - 0.12 * s, Math.cos(a) * (0.75 - 0.15 * s))), alvo: c.clone().add(V(0, -0.04, 0)) };
      }
      case 'ativa': {    // OLT com tráfego e depois a tela do OTDR em 1625 nm
        const olt = { pos: RACK_P.clone().add(V(0.5, 1.45, 0.95)), alvo: RACK_P.clone().add(V(0, 1.25, 0.3)) };
        return mistura(olt, telaCam(V(0.1, 0.1, 0.55)), ease(clamp((u - 0.35) / 0.45)));
      }
      case 'resumo': { const a = 0.5 + 0.6 * s, c = V(110, 12, -5); return { pos: c.clone().add(V(Math.sin(a) * 110, 60 - 8 * s, Math.cos(a) * 110)), alvo: c }; }
      case 'proximo_ep': { const k = ease(u); return { pos: V(-8, 2.6, -3.5).lerp(V(-36, 30, 52), k), alvo: POP.clone().add(V(0, 1.4, 0)).lerp(V(70, 18, -6), k) }; }
      default: return { pos: V(-34, 34, 46), alvo: V(70, 18, -5) };
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo', params = (seg && seg.params) || {};
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const peca = params.peca || 'rota', noNucleo = peca === 'nucleo';
    // árvore: tomba no gancho (o cabo arrebenta no meio da queda); nas outras cenas já está no chão
    if (id === 'gancho') { const q = clamp(Math.pow(clamp((lt - 0.25) / 1.15), 2)); const tq = 0.25 + 1.15 * Math.sqrt(Q_ESTALO); quedaArvore(q, lt - tq); }
    else quedaArvore(1, null);
    MUNDO.visible = !noNucleo; TUNEL.visible = noNucleo;
    S.background = noNucleo ? new THREE.Color(0x02060b) : null;
    S.fog.density = noNucleo ? 0.004 : 0.0028;
    if (noNucleo) animaNucleo(lt, id === 'eco' ? Math.max(3, d * 0.62) : 3.2);
    // pulso na rota e traço no holograma
    let prog = 1, opH = 0, xPulso = -1, opP = 0;
    if (id === 'mapa') { const k = clamp((lt - 0.4) / (d * 0.72)); xPulso = k * X_ROMPE; prog = (xPulso / KM) / 3; opH = clamp(lt / 0.6); opP = k < 1 ? 1 : 0; if (k >= 1) prog = 1; }
    else if (id === 'gancho') { xPulso = ((lt * 38) % (X_ROMPE + 30)) - 10; opP = xPulso < X_ROMPE ? 1 : 0; }
    else if (['eventos', 'curva', 'ganho', 'rompeu', 'resumo', 'proximo_ep'].includes(id)) { opH = 1; }
    else if (id === 'o_que') { xPulso = -8 + lt * 9; opP = lt > 1.2 ? 1 : 0; }
    M3._xPulso = xPulso;
    M3._semEventos = id === 'eventos';
    if (id === 'rompeu') { M3._tCursor = quando(seg, 'cursor'); M3._tSobras = quando(seg, 'sobras'); M3._tPoste = quando(seg, 'poste'); }
    HOLO.mostra(prog, opH, ['curva', 'ganho', 'resumo'].includes(id) || (id === 'rompeu' && lt > (M3._tSobras || d) - 0.5));
    // leitura evento por evento, no tempo da fala: perda normal -> emenda -> conector -> rompimento
    const ev = id === 'eventos' ? [['perda', quando(seg, 'linha')], ['emenda', quando(seg, 'degrau')], ['conector', Math.max(0, quando(seg, 'conector') - 1.1)], ['rompeu', Math.max(0, quando(seg, 'despenca') - 0.6)]] : [];
    let atual = '';
    ['perda', 'emenda', 'conector', 'rompeu'].forEach(n => HOLO.destaca(n, 0, t));
    if (ev.length) {
      ev.forEach(([n, tn], i) => { const fim = i + 1 < ev.length ? ev[i + 1][1] : d + 1; const k = clamp((lt - tn + 0.2) / 0.4) * (1 - clamp((lt - fim + 0.1) / 0.3)); if (k > 0.5) atual = n; HOLO.destaca(n, k, t); });
      // câmera: de um evento para o outro (na fala o conector vem depois da emenda: a câmera volta ao POP)
      const quadro = { perda: [52, 22], emenda: [X_CEO, 14], conector: [6, 12], rompeu: [X_ROMPE, 14] };
      const cam = (n) => { const [x, h] = quadro[n]; return { pos: V(x - 24, 27, 50), alvo: V(x + 6, 25, POSTE_Z) }; };
      let c = cam('perda');
      ev.forEach(([n, tn], i) => { if (i === 0) return; c = mistura(c, cam(n), ease(clamp((lt - tn + 0.5) / 0.9))); });
      c.pos.x += 3 * Math.sin(lt * 0.4); M3._camEventos = c;
    }
    TABELA.plano.visible = id === 'eventos'; if (id === 'eventos') TABELA.desenha(atual === 'perda' ? '' : atual);
    // sobras de cabo acendem quando a fala diz "sobras"
    const kS = id === 'rompeu' ? clamp((lt - (M3._tSobras || 0) + 0.2) / 0.4) * (1 - clamp((lt - (M3._tPoste || d) + 0.2) / 0.5)) : 0;
    SOBRAS.forEach(o => { const on = o.x < X_ROMPE ? kS : 0; o.h.material.opacity = on * (0.75 + 0.25 * Math.sin(t * 6)); o.r.material.opacity = on; });
    PULSO.em(Math.min(xPulso, X_ROMPE), opP);
    // cursor do rompimento
    const curOn = id === 'rompeu' || id === 'resumo';
    CURSOR.g.visible = curOn;
    if (curOn) { const k = id === 'rompeu' ? ease(clamp(lt / 0.9)) : 1; CURSOR.feixe.scale.y = CURSOR.halo.scale.y = Math.max(0.001, k); CURSOR.feixe.position.y = CURSOR.halo.position.y = (HOLO_Y + HOLO_A) * (1 - k / 2);
      CURSOR.anel.scale.setScalar(1 + 0.25 * Math.sin(t * 5)); CURSOR.anel.material.opacity = 0.6 + 0.3 * Math.sin(t * 5); }
    M3._luzRompe.intensity = 3 + 2.5 * (0.5 + 0.5 * Math.sin(t * 4)); M3._alarme.material.opacity = (id === 'gancho' || id === 'rompeu') ? 0.55 + 0.4 * Math.sin(t * 6) : 0;
    // tela do OTDR
    let telaProg = 1, cursor = '1.5', lam = '1310', alerta = false;
    if (id === 'o_que') { telaProg = clamp((lt - 1.2) / (d - 1.4)) * 0.5; cursor = ''; }
    else if (id === 'gancho') { telaProg = 0; cursor = ''; }
    else if (id === 'ativa') { const k = lt > d * 0.55; lam = k ? '1625' : '1310'; alerta = true; telaProg = k ? 1 : 0; cursor = k ? '' : ''; }
    OTDR.desenha(telaProg, cursor, lam, alerta);
    // OLT: LEDs piscando e tráfego no cabo na cena da rede ativa
    OLT_LED.forEach((l, i) => { l.visible = Math.floor(t * 7 + i * 1.7) % 3 !== 0; });
    trafego(t, id === 'ativa' || id === 'proximo_ep');
    // câmera
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes07 = M3;
})();
