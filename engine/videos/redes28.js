/* Cena própria do episódio #28 da série "Redes na Prática" (BGP: como o provedor anuncia) — refeita em 10/12 (pedido
   do usuário: o mapa do Brasil, cada AS numa cidade, o PTT em São Paulo).
   Feita em código (Three.js): o MAPA DO BRASIL em relevo sobre o oceano com a grade de meridianos, borda acesa e as
   luzes das cidades; cada sistema autônomo é uma cidade com a torre do roteador e a placa (AS, papel e cidade):
   AS 64500 provedor em Belo Horizonte, 64501 operadora A no Rio de Janeiro, 64502 operadora B em Brasília, 64503
   rede X em Porto Alegre, 64504 rede Y em Fortaleza (ASNs de documentação), e o PTT em São Paulo;
   - os enlaces são arcos de luz entre as cidades; os envelopes de luz levam o anúncio do prefixo 203.0.113.0/24
     (documentação) e, no "caminho de AS", a lista que cresce a cada AS (64500 → 64501 64500); a torre acende nas
     cidades que já conhecem o prefixo;
   - a operadora A cai e a B assume; o /25 é descartado; o anúncio errado se espalha em vermelho;
   - na dica, o notebook do provedor (na beira do mapa) mostra o looking glass de fora.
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


  // ---------------------------------------------------------------- o mapa do Brasil (metros): projeção simples de lon/lat; cada sistema autônomo numa cidade
  const K = 0.135, LON0 = -53.5, LAT0 = -14;
  const TOPO = 0.32;   // altura do tampo do mapa em relevo
  const LL = (lat, lon, y) => V((lon - LON0) * K, y || 0, -(lat - LAT0) * K);
  // contorno aproximado do Brasil (lon, lat), do Oiapoque no sentido horário
  const CONTORNO = [[-51.6, 4.3], [-50.6, 2.2], [-50.0, 1.0], [-49.2, -0.2], [-48.4, -0.8], [-47.0, -0.7], [-45.6, -1.3], [-44.4, -2.4], [-42.8, -2.6], [-41.4, -2.9], [-39.9, -2.9], [-38.4, -3.7], [-37.2, -4.8], [-35.6, -5.1], [-35.0, -6.4], [-34.8, -7.6], [-35.2, -9.0], [-36.2, -10.4], [-37.3, -11.6], [-38.3, -12.9], [-39.0, -14.0], [-39.0, -15.6], [-39.2, -17.4], [-39.7, -18.6], [-40.2, -20.2], [-41.0, -21.5], [-41.9, -22.9], [-43.2, -23.05], [-44.7, -23.3], [-46.3, -24.0], [-47.9, -25.1], [-48.5, -26.3], [-48.6, -28.0], [-49.6, -29.2], [-50.4, -30.6], [-51.6, -31.8], [-52.6, -33.0], [-53.4, -33.7], [-53.6, -32.6], [-55.4, -31.0], [-56.9, -30.2], [-57.6, -30.2], [-56.1, -28.6], [-54.6, -27.2], [-53.8, -25.6], [-54.3, -24.0], [-55.6, -22.6], [-57.8, -22.1], [-58.0, -20.2], [-57.6, -18.0], [-58.4, -16.4], [-60.2, -15.1], [-60.4, -13.8], [-62.2, -13.0], [-63.8, -12.4], [-65.2, -11.0], [-65.4, -9.8], [-66.8, -9.9], [-68.6, -11.0], [-70.5, -11.0], [-70.6, -9.6], [-72.2, -10.0], [-73.0, -9.4], [-73.8, -7.4], [-72.9, -5.2], [-70.6, -4.2], [-69.9, -2.4], [-69.4, 0.4], [-69.8, 1.7], [-67.8, 2.0], [-66.9, 1.2], [-65.6, 0.8], [-64.2, 1.8], [-64.8, 4.1], [-62.8, 4.0], [-60.8, 5.2], [-60.0, 4.6], [-59.6, 2.6], [-58.2, 1.6], [-56.4, 1.9], [-54.6, 2.3], [-52.9, 2.2]];
  const ILHAS = {
    prov: { lat: -15.79, lon: -47.88, r: 0.34, as: '64500', nome: 'provedor', cidade: 'Brasília', cor: 0x3dff9a },
    a: { lat: -12.97, lon: -38.5, r: 0.3, as: '64501', nome: 'operadora A', cidade: 'Salvador', cor: 0x19c3ff },
    b: { lat: -3.12, lon: -60.02, r: 0.3, as: '64502', nome: 'operadora B', cidade: 'Manaus', cor: 0x19c3ff },
    ptt: { lat: -23.55, lon: -46.63, r: 0.26, as: 'PTT', nome: 'troca de tráfego', cidade: 'São Paulo', cor: 0xffb020 },
    x: { lat: -30.03, lon: -51.23, r: 0.3, as: '64503', nome: 'rede X', cidade: 'Porto Alegre', cor: 0xb06bff },
    y: { lat: -3.72, lon: -38.54, r: 0.3, as: '64504', nome: 'rede Y', cidade: 'Fortaleza', cor: 0xb06bff },
  };
  Object.values(ILHAS).forEach(I => { I.p = LL(I.lat, I.lon); });
  const PREFIXO = '203.0.113.0/24';
  // enlaces entre as cidades (anúncios andam do provedor para fora)
  const LINHAS = [['prov', 'a'], ['prov', 'b'], ['prov', 'ptt'], ['a', 'x'], ['b', 'y'], ['ptt', 'x'], ['x', 'y']];
  // onde cada placa fica (para não cobrir as vizinhas: SP e Rio estão a dois palmos)
  const PLACA = { prov: V(-0.2, 0.9, 0.1), a: V(-0.55, 0.75, 0.3), b: V(0, 0.9, -0.1), ptt: V(-0.4, 0.75, 0.35), x: V(-0.3, 0.8, 0.2), y: V(0.2, 0.85, -0.1) };   // cidades espalhadas pelo país (prints: tudo amontoado no Sudeste)

  const M3 = { on: false };
  M3.PECAS = ['mar', 'notebook', 'final'];
  M3.ILHAS = ILHAS;
  let R, S, C, W, H, ST, PORT, GLOW, CENA, PULSOS, TAGS, XIS, BARCOS, FAROL = {}, LANE = {}, NBT, MAR;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x0a1424); S.fog = new THREE.Fog(0x0a1424, 14, 30);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._fundo = [];
    mar(); brasil(); Object.keys(ILHAS).forEach(ilha); rotas(); notebook();
    BARCOS = []; for (let i = 0; i < 12; i++) BARCOS.push(barco());
    PULSOS = []; for (let i = 0; i < 40; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    TAGS = []; for (let i = 0; i < 8; i++) TAGS.push(etiqueta(760));
    XIS = []; for (let i = 0; i < 2; i++) XIS.push(xis());
    CENA.updateMatrixWorld(true);
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 60);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };

  function mar() {
    CENA.add(new THREE.HemisphereLight(0xbcd4ff, 0x10203a, 1.25));
    const lua = new THREE.DirectionalLight(0xdfe8ff, 1.3); lua.position.set(-4, 8, 5); CENA.add(lua);
    // o oceano com a grade de meridianos e paralelos
    const ondas = tex(512, 512, (q) => { q.fillStyle = '#0d2a4a'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 220; i++) { q.strokeStyle = `rgba(160,210,255,${0.04 + hash(i) * 0.06})`; q.lineWidth = 2; const x = hash(i + 1) * 512, y = hash(i + 2) * 512; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + 14, y - 5, x + 28, y); q.stroke(); } }, [7, 7]);
    MAR = ondas;
    m(new THREE.PlaneGeometry(36, 30), std(0xffffff, { map: ondas, roughness: 0.3, metalness: 0.3 }), 0, -0.02, -1).rotation.x = -Math.PI / 2;
    const gr = []; for (let lon = -75; lon <= -30; lon += 5) gr.push(LL(8, lon, 0.0), LL(-36, lon, 0.0)); for (let lat = 5; lat >= -35; lat -= 5) gr.push(LL(lat, -76, 0.0), LL(lat, -30, 0.0));
    CENA.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gr), new THREE.LineBasicMaterial({ color: 0x3a6a9a, transparent: true, opacity: 0.35 })));
  }
  const dentro = (lon, lat) => { let d = false; for (let i = 0, j = CONTORNO.length - 1; i < CONTORNO.length; j = i++) { const [xi, yi] = CONTORNO[i], [xj, yj] = CONTORNO[j]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) d = !d; } return d; };
  function brasil() {
    // o país em relevo, com a borda acesa e as luzes das cidades
    const sh = new THREE.Shape(CONTORNO.map(([lon, lat]) => { const p = LL(lat, lon); return new THREE.Vector2(p.x, -p.z); }));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: TOPO - 0.03, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });   // bloco grosso: o país em 3D, com o paredão de terra na borda
    const terra = tex(512, 512, (q) => { const g = q.createLinearGradient(0, 0, 512, 512); g.addColorStop(0, '#2f6a4a'); g.addColorStop(1, '#3f7a50'); q.fillStyle = g; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { q.fillStyle = `rgba(${20 + hash(i) * 40 | 0},${60 + hash(i + 1) * 50 | 0},30,.35)`; q.fillRect(hash(i + 2) * 512, hash(i + 3) * 512, 4, 4); } }, [0.4, 0.4]);
    const br = m(geo, [std(0xffffff, { map: terra, roughness: 0.85 }), std(0x6a5038, { roughness: 0.95 })], 0, 0, 0); br.rotation.x = -Math.PI / 2; br.userData.nome = 'brasil';
    const borda = CONTORNO.map(([lon, lat]) => LL(lat, lon, TOPO + 0.005)); borda.push(borda[0].clone());
    CENA.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(borda), new THREE.LineBasicMaterial({ color: 0x9ff6ff, transparent: true, opacity: 0.8 })));
    const pts = []; for (let i = 0; i < 2600 && pts.length < 520; i++) { const lon = -74 + hash(i * 1.7) * 40, lat = -34 + hash(i * 2.3 + 5) * 39; const pesoLeste = (lon + 74) / 40; if (dentro(lon, lat) && hash(i * 3.1 + 9) < 0.25 + pesoLeste * 0.75) pts.push(LL(lat, lon, TOPO + 0.008)); }
    const pg = new THREE.BufferGeometry().setFromPoints(pts);
    CENA.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.035, map: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    // relevo: as serras e planaltos em morrinhos (Mantiqueira, Serra do Mar, Espinhaço, Borborema, Serra Geral, Guianas)
    const morro = [std(0x4c7a44, { roughness: 0.9, flatShading: true }), std(0x5f8a4c, { roughness: 0.9, flatShading: true }), std(0x7a7a52, { roughness: 0.9, flatShading: true })];
    const serra = (a, b, n, alt, sd) => { for (let i = 0; i < n; i++) { const f = i / Math.max(1, n - 1), lat = a[0] + (b[0] - a[0]) * f + (hash(sd + i) - 0.5) * 0.9, lon = a[1] + (b[1] - a[1]) * f + (hash(sd + i + 50) - 0.5) * 0.9; if (!dentro(lon, lat)) continue;
      const r = 0.07 + hash(sd + i * 3) * 0.07, h = alt * (0.5 + hash(sd + i * 7) * 0.7), o = m(new THREE.ConeGeometry(r, h, 7), morro[i % 3], 0, 0, 0); o.position.copy(LL(lat, lon, TOPO + h / 2 - 0.005)); o.rotation.y = hash(sd + i) * 3; } };
    serra([-22.9, -46.5], [-21.6, -43.6], 12, 0.16, 1); serra([-25.3, -48.8], [-23.3, -45.0], 10, 0.1, 2); serra([-20.5, -43.8], [-11.0, -41.6], 14, 0.13, 3);
    serra([-9.0, -36.8], [-6.0, -36.0], 7, 0.08, 4); serra([-29.5, -52.5], [-27.0, -49.6], 9, 0.1, 5); serra([1.2, -64.5], [2.6, -60.0], 8, 0.14, 6); serra([-16.5, -49.2], [-14.0, -46.6], 7, 0.07, 7);
    // rios: Amazonas e São Francisco
    const rio = (pts, r) => { const c = new THREE.CatmullRomCurve3(pts.map(([lat, lon]) => LL(lat, lon, TOPO + 0.004))); m(new THREE.TubeGeometry(c, 120, r, 6, false), std(0x3a8ad0, { roughness: 0.25, metalness: 0.2, emissive: 0x0a2a4a })); };
    rio([[-4.3, -69.8], [-3.6, -66.0], [-3.2, -62.0], [-3.1, -59.0], [-2.4, -55.5], [-1.9, -52.5], [-1.0, -50.0], [-0.3, -49.2]], 0.022);
    rio([[-20.2, -46.1], [-17.5, -45.0], [-14.5, -43.9], [-11.5, -43.0], [-9.4, -40.5], [-9.6, -38.3], [-10.5, -36.4]], 0.014);
  }
  function ilha(k) {
    // a cidade de cada AS: prédios, a torre do roteador com o anel na cor do AS e a placa com AS, papel e cidade
    const I = ILHAS[k], g = new THREE.Group(); g.position.copy(I.p).setY(TOPO); CENA.add(g); g.userData.nome = k; I.g = g;
    const jan = tex(64, 128, (q) => { q.fillStyle = '#28303e'; q.fillRect(0, 0, 64, 128); for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) { q.fillStyle = hash(r * 5 + c * 3 + k.length) > 0.4 ? '#ffd890' : '#1a2030'; q.fillRect(6 + c * 19, 6 + r * 15, 12, 9); } });
    const mj = std(0xffffff, { map: jan, emissive: 0xffffff, emissiveMap: jan, emissiveIntensity: 0.6 });
    for (let i = 0; i < 9; i++) { const a = i * 2.39, rr = 0.07 + (i % 3) * 0.05, h = 0.08 + hash(i + k.length * 7) * (k === 'ptt' ? 0.22 : 0.15); m(new THREE.BoxGeometry(0.05, h, 0.05), mj, Math.cos(a) * rr, h / 2, Math.sin(a) * rr, g); }
    const f = new THREE.Group(); g.add(f); I.f = f;
    if (k === 'ptt') {
      // o ponto de troca: um anel largo onde as redes se encontram
      m(new THREE.TorusGeometry(0.2, 0.02, 10, 48), std(0xffb020, { emissive: 0xffb020, emissiveIntensity: 0.7 }), 0, 0.03, 0, f).rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), std(0xffb020, { emissive: 0x553300 }), Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2, f); }
    } else {
      m(new THREE.CylinderGeometry(0.012, 0.02, 0.42, 8), std(0xd8dde6, { metalness: 0.5 }), 0, 0.21, 0, f);
      m(new THREE.TorusGeometry(0.06, 0.012, 8, 24), std(I.cor, { emissive: I.cor, emissiveIntensity: 0.8 }), 0, 0.42, 0, f).rotation.x = Math.PI / 2;
      m(new THREE.TorusGeometry(I.r * 0.6, 0.008, 8, 40), bas(I.cor, { transparent: true, opacity: 0.6 }), 0, 0.005, 0, f).rotation.x = Math.PI / 2;
    }
    const luz = glow(k === 'ptt' ? 0xffd080 : I.cor, 0.5, 0); luz.position.set(0, k === 'ptt' ? 0.1 : 0.42, 0); f.add(luz); FAROL[k] = luz;
    const hx = '#' + I.cor.toString(16).padStart(6, '0');
    const t = tex(512, 200, (q) => { q.fillStyle = 'rgba(11,15,22,.92)'; q.beginPath(); q.roundRect(0, 0, 512, 200, 24); q.fill(); q.strokeStyle = hx; q.lineWidth = 8; q.stroke(); q.textAlign = 'center'; q.fillStyle = hx; q.font = 'bold 60px "DejaVu Sans Mono", monospace'; q.fillText(I.as === 'PTT' ? 'PTT' : 'AS ' + I.as, 256, 66); q.fillStyle = '#e8ecf2'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.fillText(I.nome, 256, 118); q.fillStyle = '#9aa7b6'; q.font = 'bold 36px "DejaVu Sans", sans-serif'; q.fillText(I.cidade, 256, 172); });
    const pl = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); pl.scale.set(1.0, 0.39, 1); I.pl = pl; pl.position.copy(PLACA[k]); pl.renderOrder = 18; g.add(pl);
    const ha = m(new THREE.CylinderGeometry(0.004, 0.004, 1, 4), bas(0x9aa7b6, { transparent: true, opacity: 0.5 }), 0, 0, 0, g); const top = PLACA[k].clone().add(V(0, -0.17, 0)); ha.position.copy(top.clone().multiplyScalar(0.5)); ha.scale.y = top.length(); ha.lookAt(V(0, 0, 0).add(g.position)); ha.quaternion.setFromUnitVectors(V(0, 1, 0), top.clone().normalize()); I.haste = ha;
    M3._solidos.push(g);
  }
  function rotas() {
    // os enlaces são arcos de luz sobre o mapa
    LINHAS.forEach(([a, b]) => {
      const A = ILHAS[a], B = ILHAS[b], p0 = A.p.clone().setY(TOPO + 0.18), p1 = B.p.clone().setY(TOPO + 0.18), L = p0.distanceTo(p1);
      const c = new THREE.QuadraticBezierCurve3(p0, p0.clone().lerp(p1, 0.5).setY(TOPO + 0.18 + 0.22 * L), p1);
      const ln = m(new THREE.TubeGeometry(c, 60, 0.012, 6, false), bas(0x9fc4ff, { transparent: true, opacity: 0.55, toneMapped: false }));
      LANE[a + '-' + b] = { c, ln };
    });
  }
  function notebook() {
    // o notebook do provedor, na beira do mapa (no Atlântico, na frente de Minas)
    // o notebook fica numa mesa de verdade, na sala do NOC do provedor (longe do mapa, só aparece na dica): piso de madeira,
    // parede com janela, mesa, cadeira, caneca e planta. Nada de notebook flutuando no mar.
    const g = new THREE.Group(); g.position.set(40, 0, 0); CENA.add(g); g.userData.nome = 'mesa_nb'; M3._nbG = g;
    const madeira = tex(256, 256, (q) => { q.fillStyle = '#8a6440'; q.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) { q.fillStyle = i % 2 ? '#7d5838' : '#946c46'; q.fillRect(0, i * 16, 256, 15); } for (let i = 0; i < 300; i++) { q.fillStyle = 'rgba(40,20,5,.12)'; q.fillRect(hash(i) * 256, hash(i + 1) * 256, 18, 1); } }, [4, 4]);
    m(new THREE.PlaneGeometry(8, 8), std(0xffffff, { map: madeira, roughness: 0.6 }), 0, -0.76, 0, g).rotation.x = -Math.PI / 2;
    m(new THREE.BoxGeometry(8, 3.4, 0.1), std(0xdfe3e6, { roughness: 0.9 }), 0, 0.9, -1.1, g);
    const jan = m(new THREE.PlaneGeometry(1.6, 1.0), bas(0xa8d0f0), 0.9, 0.85, -1.04, g); m(new THREE.BoxGeometry(1.7, 0.06, 0.06), std(0xffffff), 0.9, 0.33, -1.02, g); m(new THREE.BoxGeometry(0.04, 1.0, 0.04), std(0xffffff), 0.9, 0.85, -1.02, g);
    m(RB(1.6, 0.05, 0.8, 0.01), std(0xc8a27a, { roughness: 0.55 }), 0, -0.025, -0.25, g);
    [[-0.75, -0.6], [0.75, -0.6], [-0.75, 0.1], [0.75, 0.1]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.04, 0.72, 0.04), std(0x2a2d33, { metalness: 0.5 }), x, -0.41, z, g));
    m(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 16), std(0xffffff, { roughness: 0.4 }), 0.42, 0.05, -0.15, g);
    m(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 12), std(0x6a4a30), -0.6, 0.08, -0.45, g); m(new THREE.SphereGeometry(0.16, 12, 10), std(0x2f6a35, { roughness: 0.9 }), -0.6, 0.27, -0.45, g);
    const lz = new THREE.PointLight(0xfff2e0, 3, 4, 1.5); lz.position.set(0.3, 1.2, 0.8); g.add(lz);
    const n = new THREE.Group(); n.position.set(0, 0, -0.2); n.scale.setScalar(1.6); g.add(n);
    m(RB(0.34, 0.016, 0.23, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, n);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.115); tp.rotation.x = -0.16; n.add(tp);
    m(RB(0.34, 0.22, 0.008, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.112, 0, tp);
    const t = tela(1024, 660);
    M3._nbTela = m(new THREE.PlaneGeometry(0.316, 0.2), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.114, 0.0058, tp);
    NBT = () => t.desenha('lg', (q) => {
      q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 1024, 660); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 84);
      q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.fillStyle = '#9fc4ff'; q.fillText('looking glass (de fora)', 26, 58);
      q.font = 'bold 36px "DejaVu Sans Mono", monospace';
      const L = [['> show bgp ' + PREFIXO, '#e8ecf2'], ['', ''], ['visto por 2 caminhos:', '#8a929e'], ['  64501 64500   (melhor)', '#3dff9a'], ['  64502 64500', '#19c3ff'], ['', ''], ['origem: AS 64500  ✓', '#3dff9a']];
      L.forEach(([s, c], i) => { q.fillStyle = c; q.fillText(s, 26, 150 + i * 72); });
    });
  }
  function barco() {
    // o anúncio: um envelope de luz que voa no arco do enlace
    const g = new THREE.Group(); g.visible = false; CENA.add(g);
    const vela = m(RB(0.1, 0.06, 0.07, 0.012), std(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.4 }), 0, 0, 0, g);
    const b = glow(0xffffff, 0.3, 0.8); g.add(b); g.userData.brilho = b;
    g.userData.vela = vela; return g;
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.32, 0.32, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n);
    out.ilhas = Object.keys(ILHAS).map(k => k + ':' + ILHAS[k].as).join(' ');
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const LARGO = { pos: V(0.25, 6.6, 7.6), alvo: V(0.25, 0.2, -0.1) };   // mais de lado: o relevo aparece (prints: mapa chapado)   // mais de cima e alvo alto: as ilhas de longe ficavam atrás do título (prints 1)
  const DIAG = { pos: V(0.25, 9.0, 9.6), alvo: V(0.25, 2.6, 0.2) };   // ilha do provedor inteira sob a legenda (prints 3)
  const NB = (dist, sobe) => { const p = new THREE.Vector3(); M3._nbTela.getWorldPosition(p); const n = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize(); return { pos: p.clone().addScaledVector(n, dist), alvo: p.clone().add(V(0, sobe, 0)) }; };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': case 'redundancia': case 'erro': case 'proximo_ep': return mistura(LARGO, { pos: V(0.25, 6.4, 7.3), alvo: V(0.25, 0.2, -0.1) }, s);
      case 'dica': return mistura(NB(1.45, -0.04), NB(1.38, -0.04), s);
      default: return mistura(DIAG, { pos: V(0.25, 8.8, 9.3), alvo: V(0.25, 2.6, 0.2) }, s);
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0, NB2 = 0, NX = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.35 : dy, 0)); }
  function marca(p) { if (NX >= XIS.length) return; const s = XIS[NX++]; s.material.opacity = 0.95; s.position.copy(p); }
  // barco na rota a->b (ou de volta, se u desce), com a vela na cor e, opcional, a etiqueta do anúncio
  function navega(a, b, u, cor, txt, corTxt) {
    if (NB2 >= BARCOS.length || u < 0 || u > 1) return; const L = LANE[a + '-' + b] || LANE[b + '-' + a], ida = !!LANE[a + '-' + b];
    const k = ida ? u : 1 - u, p = L.c.getPointAt(k), t = L.c.getTangentAt(k).multiplyScalar(ida ? 1 : -1), g = BARCOS[NB2++];
    g.visible = true; g.position.copy(p); g.lookAt(p.clone().add(t)); g.userData.vela.material.color.setHex(cor); g.userData.vela.material.emissive.setHex(cor); g.userData.brilho.material.color.setHex(cor);
    if (txt) tag(p, txt, corTxt || '#e8ecf2', 0.25);
  }
  function rota(a, b) { return LANE[a + '-' + b] || LANE[b + '-' + a]; }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; NB2 = 0; NX = 0; PULSOS.forEach(p => { p.visible = false; }); BARCOS.forEach(b => { b.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.forEach(s => { s.material.opacity = 0; });
    MAR.offset.set(mod(t * 0.01, 1), mod(t * 0.006, 1));
    const VD = 0x3dff9a, AZ = 0x19c3ff, AM = 0xffb020, VM = 0xff4d4d, RX = 0xb06bff;
    Object.values(LANE).forEach(L => { L.ln.material.color.setHex(0x9fc4ff); L.ln.material.opacity = 0.55; });
    // faróis: acendem nas ilhas que já conhecem o prefixo
    let conhece = { prov: 1, a: 1, b: 1, x: 1, y: 1 };
    const cor = (k, c) => { rota(...k.split('-')).ln.material.color.setHex(c); rota(...k.split('-')).ln.material.opacity = 0.95; };
    if (id === 'gancho') {
      // ninguém anunciou: o farol do provedor apagado, as ilhas de longe sem caminho
      conhece = { prov: 0, a: 0, b: 0, x: 0, y: 0 };
      tag(ILHAS.x.p, 'sem rota', '#ff5a4d', 0.25); tag(ILHAS.y.p, 'sem rota', '#ff5a4d', 0.25); tag(ILHAS.prov.p, PREFIXO + ' ?', '#e8ecf2', 0.3);
    } else if (id === 'anuncio' || id === 'caminho' || id === 'as' || id === 'asn') {
      // o anúncio sai do provedor e se espalha em duas ondas
      const f = mod(lt / 4.2, 1), f1 = clamp(f / 0.45), f2 = clamp((f - 0.5) / 0.45);
      conhece = { prov: 1, a: +(f1 >= 1), b: +(f1 >= 1), x: +(f2 >= 1), y: +(f2 >= 1) };
      const com = id === 'caminho';
      if (f < 0.5) { navega('prov', 'a', f1, VD, com ? '64500' : PREFIXO, '#3dff9a'); navega('prov', 'b', f1, VD); navega('prov', 'ptt', f1, VD); }
      else { navega('a', 'x', f2, VD, com ? '64501 64500' : PREFIXO, '#3dff9a'); navega('b', 'y', f2, VD, com ? '64502 64500' : null, '#3dff9a'); }
    } else if (id === 'transito') {
      cor('prov-a', AZ); cor('prov-b', AZ); const f = mod(lt * 0.3, 1);
      navega('prov', 'a', f, AZ, 'trânsito', '#19c3ff'); navega('prov', 'b', mod(f + 0.5, 1), AZ); navega('a', 'x', mod(f + 0.3, 1), AZ); navega('b', 'y', mod(f + 0.7, 1), AZ);
    } else if (id === 'ptt') {
      cor('prov-ptt', AM); cor('ptt-x', AM); const f = mod(lt * 0.35, 1);
      navega('prov', 'ptt', f, AM, 'direto', '#ffb020'); navega('ptt', 'x', mod(f + 0.5, 1), AM);
    } else if (id === 'redundancia') {
      // a operadora A cai: as rotas dela somem e o tráfego vai todo pela B
      const caiu = lt > d * 0.3; const f = mod(lt * 0.3, 1);
      if (caiu) { rota('prov', 'a').ln.material.color.setHex(VM); rota('prov', 'a').ln.material.opacity = 0.9; marca(rota('prov', 'a').c.getPointAt(0.5)); cor('prov-b', VD); navega('prov', 'b', f, VD, 'assume', '#3dff9a'); navega('b', 'y', mod(f + 0.5, 1), VD); conhece.a = 0; }
      else { navega('prov', 'a', f, AZ); navega('prov', 'b', mod(f + 0.5, 1), AZ); }
    } else if (id === 'tamanho') {
      // o /24 passa; o /25 é descartado na chegada
      const f = mod(lt / 3.2, 1);
      navega('prov', 'a', clamp(f / 0.8), VD, '/24 ✓', '#3dff9a');
      navega('prov', 'b', Math.min(f / 0.8, 0.85), VM, '/25 ✕', '#ff5a4d'); if (f > 0.68) marca(rota('prov', 'b').c.getPointAt(0.9));
    } else if (id === 'erro') {
      // o anúncio errado vaza: vela vermelha se espalha pelas ilhas
      const f = mod(lt / 4.0, 1), f1 = clamp(f / 0.45), f2 = clamp((f - 0.5) / 0.45);
      if (f < 0.5) { navega('prov', 'a', f1, VM, 'anúncio errado', '#ff5a4d'); navega('prov', 'b', f1, VM); navega('prov', 'ptt', f1, VM); }
      else { navega('a', 'x', f2, VM); navega('b', 'y', f2, VM); navega('ptt', 'x', f2, VM); }
      Object.keys(LANE).forEach(k => cor(k, VM));
    } else if (id === 'dica') NBT();
    else { const f = mod(lt * 0.25, 1); navega('prov', 'a', f, VD); navega('prov', 'b', mod(f + 0.5, 1), VD); navega('a', 'x', mod(f + 0.25, 1), VD); navega('b', 'y', mod(f + 0.75, 1), VD); }
    if (id !== 'dica') NBT();
    Object.keys(FAROL).forEach(k => { const on = conhece[k]; FAROL[k].material.opacity = on ? 0.6 + 0.2 * Math.sin(t * 4 + k.length) : 0; });
    Object.values(ILHAS).forEach(I => { I.pl.visible = id !== 'dica'; I.haste.visible = id !== 'dica'; }); M3._nbG.visible = id === 'dica';   // o notebook no mar parecia uma caixa cinza nos planos largos (prints 2)   // placas das cidades atrás do título na dica
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes28 = M3;
})();
