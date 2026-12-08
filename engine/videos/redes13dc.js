/* Redes na Prática #13 — "Como nasce um datacenter?" (08/12). Estilo construtivo: um bloco de terreno flutuando (diorama)
   onde o datacenter de provedor é montado peça por peça, cada uma surgindo exatamente quando a narração fala dela:
   terreno -> paredes, teto e porta -> gerador -> climatização -> DOIS caminhos de tubulação (poste da frente e poste
   dos fundos) -> rack com nobreak e baterias -> switches, roteadores e transmissão -> DIO -> as fibras chegando ->
   "mas espera" (escurece) -> roteador de borda -> duas operadoras -> NOC -> TESTE 1: uma fibra rompe e o tráfego
   desvia pelo outro caminho (internet continua) -> TESTE 2: cai a energia da rua, o nobreak segura e o gerador liga
   (nada desliga) -> revelação com tudo aceso e o corte para fora -> CTA.
   Prédio em corte: nos planos de dentro, a parede da frente e o teto somem (vista de maquete). Tudo em código
   (Three.js), sem modelo pronto; tudo é função do tempo t (hash no lugar de sorteio).
   Medidas em metros. Nada atravessa nada: M3.auditoria() mede as folgas e o prints_cena imprime no log. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, POS, PAINEL, LUZ;
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const ease = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  const back = (u) => { u = clamp(u); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };   // passa um pouco e assenta
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const ENV_K = 0.35;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.05, envMapIntensity: ENV_K }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || S).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2); const o = m(new THREE.TubeGeometry(c, seg || 64, r, 8, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w) === k) return Math.max(0, w.s - t0);
    const tx = ' ' + String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ') + ' ', i = tx.indexOf(' ' + k + ' ');
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- medidas (metros)
  const BLOCO = { x0: -10, x1: 10, z0: -8, z1: 8, fundo: 1.3 };       // bloco de terreno (diorama)
  const LAJE = { x0: -4.7, x1: 4.7, z0: -3.2, z1: 3.2, y: 0.15 };
  const PAREDE = { e: 0.2, h: 3.0 };                                    // paredes de 20 cm, 3 m de pé-direito
  const INT = { x0: LAJE.x0 + 0.3, x1: LAJE.x1 - 0.3, z0: LAJE.z0 + 0.3, z1: LAJE.z1 - 0.3 };   // vão interno
  const PISO = LAJE.y;
  const RACK = { w: 0.6, d: 1.0, h: 2.0, zf: -0.95, xs: [-1.8, -0.6, 0.6, 1.8] };   // frente dos racks em z = -0,95
  const U = 0.0445;
  const BANDEJA_Y = 2.62;                                              // eletrocalha sobre os racks (topo dos racks em 2,15)
  const GER = { x: -7.3, z: 1.6, w: 2.6, d: 1.3, h: 1.45 };            // gerador do lado de fora, à esquerda
  const POSTE_A = V(6.6, 0, 6.2), POSTE_B = V(-8.8, 0, -6.6);          // dois postes em lados opostos (rotas diferentes)
  const CX_A = V(3.9, PISO, -1.6), CX_B = V(-3.9, PISO, -2.3);         // caixas de passagem no piso (chegada dos dutos)
  const DUTO_Y = -0.55;
  const NOC = { x: -2.7, z: 1.55, w: 1.7, d: 0.75, h: 0.74 };
  const CORES = { ciano: 0x19c3ff, verde: 0x3dff9a, ambar: 0xffb020, verm: 0xff5a4d, branco: 0xe8ecf2 };

  // ordem das cenas (a peça aparece na cena dela e fica nas seguintes)
  const ORDEM = ['gancho', 'terreno', 'predio', 'gerador', 'clima', 'duto', 'rack', 'equip', 'dio', 'fibra', 'espera', 'cerebro', 'operadoras', 'noc', 'teste_link', 'teste_energia', 'revela', 'final'];
  const DENTRO = ['rack', 'equip', 'dio', 'fibra', 'espera', 'cerebro', 'noc', 'final'];   // planos de dentro: sem parede da frente e sem teto
  const RAIO_X = ['duto', 'fibra', 'operadoras', 'teste_link'];                  // grama transparente: dutos à vista

  const M3 = { on: false };
  M3.PECAS = ORDEM.slice();
  const PECAS = [];     // { o, cena, palavra, modo: 'cai' | 'sobe' | 'escala', base: Vector3, k }
  const ROTULOS = [];   // etiquetas flutuantes { s, cena }
  let GRAMA, PAREDE_FRENTE, TETO, LEDS, FIBRAS = {}, PULSOS = [], LUZES_SALA = [], HELICES = [], FUMACA = [], AR = [], CORTE, OPER = [], SALA_LUZ, TELAS;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    R.setPixelRatio(Math.max(0.75, Math.min(1, (st.scale3d || 0.75) + 0.25))); R.setSize(W, H, false);
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;   // curva e sRGB no pós
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene();
    S.fog = new THREE.Fog(0x070b14, 48, 125);   // a cidade some no horizonte
    C = new THREE.PerspectiveCamera(PORT ? 52 : 36, W / H, 0.05, 260); S.add(C);   // vertical: largura útil pequena, lente mais aberta (a câmera vai na cena: o painel HUD é filho dela)
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.08, W, H);   // o assunto fica um pouco abaixo do centro (título em cima)
    if (window.THREEX && THREEX.RoomEnvironment) { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new THREEX.RoomEnvironment(R), 0.04).texture; pm.dispose(); }
    fundo(); luzes(); bloco(); rua(); cidade(); postes(); predio(); gerador(); clima(); dutos(); racks(); bandeja(); fibras(); noc(); operadoras(); energiaRua();
    PAINEL = painel(); POS = posProcesso();
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- fundo (degradê da identidade) e luz
  function fundo() {
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 vd; void main(){ float h = vd.y; vec3 c = mix(vec3(0.012,0.02,0.045), vec3(0.03,0.07,0.13), smoothstep(-0.3, 0.5, h));
        c += vec3(0.02,0.09,0.14) * pow(max(0.0, 1.0 - abs(h - 0.05) * 3.0), 3.0); gl_FragColor = vec4(c, 1.0); }` });
    const s = m(new THREE.SphereGeometry(150, 32, 16), mat); s.renderOrder = -10; s.frustumCulled = false; M3._fundo = s;
    // pontos de "dados" ao longe (identidade: rede)
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = hash(i) * 6.283, r = 40 + hash(i + 3) * 60; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = 24 + hash(i + 7) * 30; /* no céu, acima dos prédios */ pos[i * 3 + 2] = Math.sin(a) * r; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    S.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.5, map: GLOW, color: 0x19c3ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  }
  function luzes() {
    S.add(new THREE.HemisphereLight(0x9ec4ff, 0x1a1410, 0.55));
    LUZ = new THREE.DirectionalLight(0xfff1de, 1.6); LUZ.position.set(-9, 16, 11); LUZ.castShadow = true;
    LUZ.shadow.mapSize.set(2048, 2048); const sc = LUZ.shadow.camera; sc.left = -13; sc.right = 13; sc.top = 13; sc.bottom = -13; sc.near = 1; sc.far = 50;
    LUZ.shadow.bias = -0.0004; LUZ.shadow.normalBias = 0.02; S.add(LUZ);
    const rec = new THREE.DirectionalLight(0x19c3ff, 0.6); rec.position.set(10, 6, -12); S.add(rec);   // recorte ciano
  }

  // ---------------------------------------------------------------- bloco de terreno: grama em cima, camadas de terra nos lados
  function bloco() {
    const w = BLOCO.x1 - BLOCO.x0, d = BLOCO.z1 - BLOCO.z0;
    const terra = tex(512, 256, (g, W2, H2) => {
      const gr = g.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#5a3f26'); gr.addColorStop(0.35, '#4a3320'); gr.addColorStop(0.7, '#3a2919'); gr.addColorStop(1, '#2a1e13'); g.fillStyle = gr; g.fillRect(0, 0, W2, H2);
      for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${hash(i) > 0.5 ? '200,170,120' : '20,12,6'},${0.08 + hash(i + 1) * 0.12})`; const r = 1 + hash(i + 2) * 4; g.beginPath(); g.arc(hash(i + 3) * W2, hash(i + 4) * H2, r, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; [0.33, 0.66].forEach(k => { g.beginPath(); for (let x = 0; x <= W2; x += 16) g.lineTo(x, H2 * k + Math.sin(x * 0.05) * 6); g.stroke(); });
    }, [4, 1]);
    const mt = std(0xffffff, { map: terra, roughness: 1 });
    const corpo = m(new THREE.BoxGeometry(w, BLOCO.fundo, d), [mt, mt, std(0x3a2a1a), std(0x1b140d), mt, mt], 0, -BLOCO.fundo / 2 - 0.002, 0);
    corpo.receiveShadow = true; M3._bloco = corpo;
    const gt = tex(1024, 1024, (g, W2, H2) => { g.fillStyle = '#3d6b2e'; g.fillRect(0, 0, W2, H2);
      for (let i = 0; i < 160; i++) { const x = hash(i) * W2, y = hash(i + 1) * H2, r = 30 + hash(i + 2) * 90, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, hash(i + 3) > 0.5 ? 'rgba(90,140,60,.35)' : 'rgba(30,60,25,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      g.lineCap = 'round'; for (let i = 0; i < 9000; i++) { const x = hash(i * 1.3) * W2, y = hash(i * 1.7) * H2, a = hash(i * 2.1) * 6.28, l = 2 + 3 * hash(i * 2.9);
        g.strokeStyle = hash(i * 3.3) > 0.5 ? 'rgba(120,170,80,.35)' : 'rgba(25,50,20,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
    GRAMA = m(new THREE.PlaneGeometry(w, d), std(0xffffff, { map: gt, roughness: 0.95, transparent: true, opacity: 1 }), 0, 0, 0);
    GRAMA.rotation.x = -Math.PI / 2; GRAMA.receiveShadow = true;
    // borda: grama dobrando na quina (faixa fina)
  }
  function rua() {   // rua na frente do terreno e calçada
    const asf = tex(256, 256, (g) => { g.fillStyle = '#2a2c30'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { g.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.2)'; g.fillRect(hash(i + 1) * 256, hash(i + 2) * 256, 2, 2); }
      g.fillStyle = '#e2b437'; g.fillRect(0, 122, 150, 12); }, [10, 1]);
    const r = m(new THREE.PlaneGeometry(20, 1.6), std(0xffffff, { map: asf, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0, 0.012, 7.2); r.rotation.x = -Math.PI / 2; r.receiveShadow = true;
    const calc = m(new THREE.BoxGeometry(20, 0.08, 0.6), std(0x8b8f95, { roughness: 0.8 }), 0, 0.04, 6.1); calc.receiveShadow = true;
  }
  // ---------------------------------------------------------------- cidade em volta (pedido de 08/12: "quero a cidade inteira, não um terreno flutuante")
  // Quarteirões em grade com as ruas alinhadas à rua da frente (z 7,2) e às laterais (x ±12). Perto do datacenter só
  // casas baixas (as câmeras passam por cima); prédios médios no segundo anel e torres ao fundo. A quadra da frente é
  // uma praça e a de trás um estacionamento (as câmeras da sala e da climatização ficam nelas).
  const CID = { xs: [-84, -66, -48, -30, -12, 12, 30, 48, 66, 84], zs: [-82.8, -64.8, -46.8, -28.8, -10.8, 7.2, 25.2, 43.2, 61.2, 79.2], meia: 1.2 };
  function cidade() {
    const chao = std(0x26292e, { roughness: 0.95 });
    const X0 = -90, X1 = 90, Z0 = -88, Z1 = 85, y = -0.02;
    // anel de chão em volta do bloco (sem cobrir o bloco: os dutos aparecem no raio X)
    [[X0, X1, Z0, BLOCO.z0], [X0, X1, BLOCO.z1, Z1], [X0, BLOCO.x0, BLOCO.z0, BLOCO.z1], [BLOCO.x1, X1, BLOCO.z0, BLOCO.z1]].forEach(([a, b, c, d]) => {
      const o = m(new THREE.PlaneGeometry(b - a, d - c), chao, (a + b) / 2, y, (c + d) / 2); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; });
    // faixas das ruas
    const faixa = std(0xd9b23a, { roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    CID.zs.forEach(z => { for (let x = X0 + 2; x < X1 - 2; x += 4) { if (Math.abs(z - 7.2) < 0.1 && x > BLOCO.x0 - 2 && x < BLOCO.x1 + 2) continue;
      const o = m(new THREE.PlaneGeometry(1.8, 0.1), faixa, x, y + 0.004, z); o.rotation.x = -Math.PI / 2; } });
    CID.xs.forEach(x => { for (let z = Z0 + 2; z < Z1 - 2; z += 4) { if (Math.abs(x) < 13 && z > BLOCO.z0 - 1 && z < BLOCO.z1 + 1) continue;
      const o = m(new THREE.PlaneGeometry(0.1, 1.8), faixa, x, y + 0.004, z); o.rotation.x = -Math.PI / 2; } });
    // fachada com janelas (algumas acesas) e laje sem janela no canto (0,0) da textura
    const jan = tex(256, 256, (g) => { g.fillStyle = '#b4b9c2'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = hash(i * 7 + j * 13 + 1); g.fillStyle = k > 0.8 ? '#ffd58a' : (k > 0.74 ? '#7fdcff' : '#1a2230'); g.fillRect(14 + i * 62, 14 + j * 62, 40, 34); } });
    const brilho = tex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = hash(i * 7 + j * 13 + 1); if (k > 0.74) { g.fillStyle = k > 0.8 ? '#ffb24a' : '#19c3ff'; g.fillRect(14 + i * 62, 14 + j * 62, 40, 34); } } });
    [jan, brilho].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
    const tons = [0x5a6372, 0x48515f, 0x66707e, 0x6b665f];   // fim de tarde: fachadas escuras, o título lê por cima
    const mats = tons.map(c => std(c, { map: jan, emissive: 0xffffff, emissiveMap: brilho, emissiveIntensity: 0.55, roughness: 0.75 }));
    const lotes = std(0x8b8f95, { roughness: 0.85 }), grama = std(0x3d6b2e, { roughness: 0.95 });
    const geos = tons.map(() => ({ p: [], n: [], u: [] }));
    const caixa = (x, z, w, d, h, k) => {   // prédio: caixa mesclada por material (poucas chamadas de desenho)
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, out = geos[k];
      for (let i = 0; i < P.count; i++) {
        const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
        out.p.push(P.getX(i) + x, P.getY(i) + h / 2 + 0.1, P.getZ(i) + z); out.n.push(nx, ny, nz);
        if (Math.abs(ny) > 0.5) out.u.push(0.01, 0.01); else out.u.push(U.getX(i) * Math.max(1, Math.round((Math.abs(nx) > 0.5 ? d : w) / 2.6)), U.getY(i) * Math.max(1, Math.round(h / 2.6)));
      }
      M3._predios.push(new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h + 0.1, z + d / 2)));
    };
    M3._predios = [];
    const arv = [];
    for (let i = 0; i < CID.xs.length - 1; i++) for (let j = 0; j < CID.zs.length - 1; j++) {
      const ax = CID.xs[i] + CID.meia, bx = CID.xs[i + 1] - CID.meia, az = CID.zs[j] + CID.meia, bz = CID.zs[j + 1] - CID.meia;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      if (cx === 0 && cz > -10 && cz < 7) continue;                       // a quadra do datacenter
      const anel = Math.max(Math.abs(i - 4), Math.abs(j - 4.5) - 0.5);      // 0 = vizinhas do datacenter
      const frente = cx === 0 && cz > 7, tras = cx === 0 && cz < -10 && cz > -29;
      const lote = m(new THREE.BoxGeometry(bx - ax, 0.12, bz - az), frente ? grama : lotes, cx, 0.04, cz); lote.receiveShadow = true;
      if (frente) { for (let t = 0; t < 14; t++) { const x = ax + 1 + hash(t + 40) * (bx - ax - 2), z = az + 1 + hash(t + 60) * (bz - az - 2); if (Math.abs(x) < 7 && z < 17) continue; arv.push([x, z]); } continue; }
      if (tras) { for (let t = 0; t < 10; t++) arv.push([ax + 1 + t * (bx - ax - 2) / 9, az + 0.8]); continue; }
      const passo = anel < 1 ? 4.2 : 5.6;
      for (let x = ax + passo / 2; x < bx - passo / 2 + 0.01; x += passo) for (let z = az + passo / 2; z < bz - passo / 2 + 0.01; z += passo) {
        const k = hash(x * 3.1 + z * 7.7), w = passo * (0.62 + 0.25 * hash(x + z * 1.3)), d = passo * (0.62 + 0.25 * hash(x * 1.7 - z));
        let h;
        if (anel < 1) h = 1.8 + 1.8 * k; else if (anel < 2) h = 3.5 + 5 * k; else h = 7 + 11 * k * k;
        caixa(x, z, w, d, h, Math.floor(hash(x * 0.37 + z * 0.91) * tons.length) % tons.length);
      }
    }
    geos.forEach((gg, k) => { if (!gg.p.length) return; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(gg.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(gg.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(gg.u, 2));
      const o = m(g, mats[k]); o.receiveShadow = true; o.frustumCulled = false; });
    // árvores (praça da frente e beira do estacionamento)
    const copa = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 1.9, 10), std(0x2f5a2a, { roughness: 0.9 }), arv.length);
    const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 6), std(0x4a3524), arv.length);
    const mx = new THREE.Matrix4();
    arv.forEach(([x, z], i) => { mx.makeTranslation(x, 1.6, z); copa.setMatrixAt(i, mx); mx.makeTranslation(x, 0.45, z); tronco.setMatrixAt(i, mx); });
    S.add(copa); S.add(tronco);
    // postes da rua levando os cabos das operadoras para longe (os cabos não terminam no ar)
    const conc = std(0x8a8986, { roughness: 0.85 }), cabo = std(0x15171b, { roughness: 0.5 });
    const linha = (pts) => { pts.forEach(p => { m(new THREE.CylinderGeometry(0.08, 0.13, 7.2, 10), conc, p.x, 3.6, p.z); m(new THREE.BoxGeometry(1.2, 0.09, 0.09), conc, p.x, 6.7, p.z); });
      for (let i = 1; i < pts.length; i++) { const a = V(pts[i - 1].x, 6.2, pts[i - 1].z), b = V(pts[i].x, 6.2, pts[i].z); tubo([a, a.clone().lerp(b, 0.5).add(V(0, -0.45, 0)), b], 0.022, cabo, null, 24); } };
    linha([V(11, 0, 6.2), V(23, 0, 6.2), V(35, 0, 6.2), V(47, 0, 6.2), V(59, 0, 6.2)]);              // operadora A pela rua da frente
    linha([V(-12.6, 0, -6.6), V(-12.6, 0, -18.6), V(-12.6, 0, -30.6), V(-12.6, 0, -42.6)]);          // operadora B pela rua lateral
  }
  function postes() {
    const conc = std(0x8a8986, { roughness: 0.85 });
    [POSTE_A, POSTE_B].forEach((p, i) => {
      const g = new THREE.Group(); g.position.copy(p); S.add(g);
      m(new THREE.CylinderGeometry(0.09, 0.15, 7.5, 16), conc, 0, 3.75, 0, g);
      m(new THREE.BoxGeometry(1.4, 0.1, 0.1), conc, 0, 7.0, 0, g);
      m(new THREE.BoxGeometry(0.16, 0.22, 0.12), std(0x1d2128), 0, 5.6, i ? -0.14 : 0.14, g);   // caixa de emenda no poste
      sombra(g);
      // cabo de fibra aéreo saindo do bloco (vem da rua) e descendo pelo poste até o pé
      const lado = i ? -1 : 1;
      const ext = i ? V(-12.6, 6.2, -6.6) : V(11, 6.2, 6.2);
      const cabo = tubo([ext, V(p.x + lado * 1.5, 5.9, p.z), V(p.x, 5.75, p.z + 0.14 * lado), V(p.x + 0.12 * lado, 4, p.z + 0.12 * lado), V(p.x + 0.13 * lado, 0.2, p.z + 0.13 * lado)], 0.025, std(0x15171b, { roughness: 0.5 }), null, 80);
      cabo.castShadow = true;
      FIBRAS[i ? 'aereaB' : 'aereaA'] = cabo.userData.curva;
    });
  }

  // ---------------------------------------------------------------- prédio (laje, paredes, porta, teto)
  function predio() {
    const concreto = tex(512, 512, (g) => { g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '40,40,40'},${0.03 + hash(i + 1) * 0.05})`; g.fillRect(hash(i + 2) * 512, hash(i + 3) * 512, 2, 2); } }, [3, 2]);
    const laje = m(new THREE.BoxGeometry(LAJE.x1 - LAJE.x0, LAJE.y, LAJE.z1 - LAJE.z0), std(0xffffff, { map: concreto, roughness: 0.85 }), 0, LAJE.y / 2, 0);
    laje.receiveShadow = true; laje.castShadow = true; peca(laje, 'terreno', 'terreno', 'sobe');
    // piso elevado (placas 60 x 60)
    const pisoT = tex(256, 256, (g) => { g.fillStyle = '#c9ccd1'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#8d939b'; g.lineWidth = 6; g.strokeRect(0, 0, 256, 256); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(0,0,0,.04)'; g.fillRect(hash(i) * 256, hash(i + 1) * 256, 2, 2); } }, [(INT.x1 - INT.x0) / 0.6, (INT.z1 - INT.z0) / 0.6]);
    const piso = m(new THREE.PlaneGeometry(INT.x1 - INT.x0 + 0.2, INT.z1 - INT.z0 + 0.2), std(0xffffff, { map: pisoT, roughness: 0.5, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0, PISO + 0.001, 0);
    piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; peca(piso, 'predio', 'paredes', 'escala');
    const reboco = std(0xcfcabf, { roughness: 0.9 }), faixa = std(CORES.ciano, { roughness: 0.4, emissive: CORES.ciano, emissiveIntensity: 0.25 });
    const hW = PAREDE.h, y0 = PISO, e = PAREDE.e;
    const parede = (w, d, x, z, nome) => { const g = new THREE.Group(); g.position.set(x, y0, z); S.add(g);
      m(new THREE.BoxGeometry(w, hW, d), reboco, 0, hW / 2, 0, g); m(new THREE.BoxGeometry(w + 0.004, 0.18, d + 0.004), faixa, 0, hW - 0.35, 0, g);   // faixa ciano da marca
      sombra(g, true); g.userData.nome = nome; return g; };
    const fundoP = parede(LAJE.x1 - LAJE.x0, e, 0, LAJE.z0 + e / 2, 'parede fundo');
    const esq = parede(e, LAJE.z1 - LAJE.z0 - 2 * e, LAJE.x0 + e / 2, 0, 'parede esquerda');
    // parede direita com o vão da porta (z 0,5..1,5; 2,1 m de altura)
    const dirG = new THREE.Group(); dirG.position.set(LAJE.x1 - e / 2, y0, 0); S.add(dirG);
    const zA = LAJE.z0 + e, zB = LAJE.z1 - e, p0 = 0.5, p1 = 1.5;
    m(new THREE.BoxGeometry(e, hW, p0 - zA), reboco, 0, hW / 2, (zA + p0) / 2, dirG); m(new THREE.BoxGeometry(e, hW, zB - p1), reboco, 0, hW / 2, (p1 + zB) / 2, dirG);
    m(new THREE.BoxGeometry(e, hW - 2.1, p1 - p0), reboco, 0, 2.1 + (hW - 2.1) / 2, (p0 + p1) / 2, dirG);
    m(new THREE.BoxGeometry(e + 0.004, 0.18, zB - zA + 0.004), faixa, 0, hW - 0.35, 0, dirG); sombra(dirG, true);
    PAREDE_FRENTE = parede(LAJE.x1 - LAJE.x0, e, 0, LAJE.z1 - e / 2, 'parede frente');
    [fundoP, esq, dirG, PAREDE_FRENTE].forEach(g => peca(g, 'predio', 'paredes', 'sobe'));
    // porta de aço com visor, puxador e placa
    const porta = new THREE.Group(); porta.position.set(LAJE.x1 + 0.005, y0, (p0 + p1) / 2); S.add(porta);
    m(new THREE.BoxGeometry(0.05, 2.08, 0.98), std(0x3b4350, { metalness: 0.6, roughness: 0.4 }), 0, 1.04, 0, porta);
    m(new THREE.BoxGeometry(0.02, 0.35, 0.22), std(0x9fc4e8, { metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.6 }), 0.03, 1.55, -0.2, porta);
    m(new THREE.BoxGeometry(0.06, 0.03, 0.16), std(0xc9ced6, { metalness: 0.9, roughness: 0.2 }), 0.05, 1.05, 0.33, porta);
    const placa = canvasTex(512, 160); placa.g.fillStyle = '#0b1424'; placa.g.fillRect(0, 0, 512, 160); placa.g.fillStyle = '#19c3ff'; placa.g.fillRect(0, 0, 12, 160);
    placa.g.font = '800 54px Figtree, sans-serif'; placa.g.fillStyle = '#fff'; placa.g.fillText('DATACENTER', 40, 72); placa.g.font = '700 36px Figtree, sans-serif'; placa.g.fillStyle = '#7fdcff'; placa.g.fillText('acesso restrito', 40, 128); placa.t.needsUpdate = true;
    m(new THREE.PlaneGeometry(0.6, 0.19), bas(0xffffff, { map: placa.t }), 0.03, 2.35, 0, porta).rotation.y = Math.PI / 2;
    sombra(porta); peca(porta, 'predio', 'porta', 'escala');
    // teto: laje com platibanda
    TETO = new THREE.Group(); TETO.position.set(0, y0 + hW, 0); S.add(TETO);
    m(new THREE.BoxGeometry(LAJE.x1 - LAJE.x0 + 0.1, 0.18, LAJE.z1 - LAJE.z0 + 0.1), std(0xa9a69e, { roughness: 0.9 }), 0, 0.09, 0, TETO);
    [[0, LAJE.z0 - 0.0, LAJE.x1 - LAJE.x0 + 0.1, 0.12], [0, LAJE.z1, LAJE.x1 - LAJE.x0 + 0.1, 0.12]].forEach(([x, z, w, d]) => m(new THREE.BoxGeometry(w, 0.3, d), reboco, x, 0.33, z, TETO));
    [LAJE.x0, LAJE.x1].forEach(x => m(new THREE.BoxGeometry(0.12, 0.3, LAJE.z1 - LAJE.z0), reboco, x, 0.33, 0, TETO));
    sombra(TETO, true); peca(TETO, 'predio', 'teto', 'cai');
    // luminárias do teto (acendem com a sala)
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xe8f1ff, 0, 7, 1.6); l.position.set(-2.6 + i * 2.6, 2.75, 0.2); S.add(l); LUZES_SALA.push(l);
      const pl = m(new THREE.BoxGeometry(1.2, 0.03, 0.3), bas(0xe8f1ff), -2.6 + i * 2.6, PISO + hW - 0.02, 0.2); peca(pl, 'predio', 'teto', 'escala'); pl.userData.lampada = true; LUZES_SALA.push(pl); }
    M3._sala = { INT, LAJE, PAREDE };
  }

  // ---------------------------------------------------------------- gerador (carenado, escapamento, tanque) e quadro de transferência
  function gerador() {
    const g = new THREE.Group(); g.position.set(GER.x, 0, GER.z); S.add(g);
    m(new THREE.BoxGeometry(GER.w + 0.3, 0.12, GER.d + 0.3), std(0x9a9890, { roughness: 0.9 }), 0, 0.06, 0, g);   // base de concreto
    m(RB(GER.w, 0.28, GER.d, 0.03), std(0x2c3138, { metalness: 0.5, roughness: 0.45 }), 0, 0.26, 0, g);           // tanque
    const caren = std(0xd8dcdf, { metalness: 0.35, roughness: 0.4 });
    m(RB(GER.w, GER.h - 0.4, GER.d, 0.06), caren, 0, 0.4 + (GER.h - 0.4) / 2, 0, g);
    m(new THREE.BoxGeometry(GER.w + 0.004, 0.1, GER.d + 0.004), std(CORES.ciano, { emissive: CORES.ciano, emissiveIntensity: 0.25 }), 0, GER.h - 0.18, 0, g);
    const grade = tex(256, 128, (q) => { q.fillStyle = '#1b1f25'; q.fillRect(0, 0, 256, 128); q.fillStyle = '#0a0c10'; for (let x = 10; x < 250; x += 12) q.fillRect(x, 8, 7, 112); });
    m(new THREE.PlaneGeometry(0.9, 0.6), std(0xffffff, { map: grade, metalness: 0.4 }), GER.w / 2 - 0.55, 0.95, GER.d / 2 + 0.002, g);
    const rot = canvasTex(512, 128); rot.g.font = '900 72px Figtree, sans-serif'; rot.g.fillStyle = '#1b2533'; rot.g.fillText('GERADOR', 16, 92); rot.t.needsUpdate = true;
    m(new THREE.PlaneGeometry(0.9, 0.22), bas(0xffffff, { map: rot.t, transparent: true }), -0.5, 1.0, GER.d / 2 + 0.002, g);
    const painelG = m(new THREE.BoxGeometry(0.3, 0.22, 0.02), std(0x101418), -0.5, 0.65, GER.d / 2 + 0.01, g);
    const led = m(new THREE.CircleGeometry(0.025, 16), bas(0x3a0d0d, { toneMapped: false }), -0.42, 0.68, GER.d / 2 + 0.021, g);
    // escapamento
    m(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 16), std(0x3a3d42, { metalness: 0.7, roughness: 0.4 }), GER.w / 2 - 0.35, GER.h + 0.28, -0.3, g);
    sombra(g, true); peca(g, 'gerador', 'gerador', 'cai');
    for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x9aa3ad, transparent: true, opacity: 0, depthWrite: false })); S.add(s); FUMACA.push({ s, f: hash(i * 3.1) }); }
    // cabo de energia enterrado até o prédio (aparece com o gerador)
    const cab = tubo([V(GER.x + GER.w / 2, 0.2, GER.z), V(GER.x + GER.w / 2 + 0.4, 0.04, GER.z), V(LAJE.x0 - 0.05, 0.04, GER.z - 0.4), V(LAJE.x0 - 0.01, 0.5, GER.z - 0.4)], 0.035, std(0x15171b), null, 40);
    peca(cab, 'gerador', 'gerador', 'escala');
    M3._ger = { g, led, escape: V(GER.x + GER.w / 2 - 0.35, GER.h + 0.6, GER.z - 0.3) };
  }
  // ---------------------------------------------------------------- climatização: condensadoras atrás, evaporadoras na parede esquerda
  function clima() {
    const branco = std(0xeef0f2, { roughness: 0.45 });
    [-2.4, 0.6].forEach((x, i) => {
      const g = new THREE.Group(); g.position.set(x, 0, LAJE.z0 - 0.75); S.add(g);
      m(new THREE.BoxGeometry(1.1, 0.08, 0.6), std(0x9a9890), 0, 0.04, 0, g);
      m(RB(1.0, 0.85, 0.42, 0.03), branco, 0, 0.08 + 0.425, 0, g);
      const gr = tex(256, 256, (q) => { q.fillStyle = '#1a1d22'; q.beginPath(); q.arc(128, 128, 120, 0, 7); q.fill(); q.strokeStyle = '#4b525c'; q.lineWidth = 6; for (let r = 30; r < 120; r += 22) { q.beginPath(); q.arc(128, 128, r, 0, 7); q.stroke(); } });
      m(new THREE.CircleGeometry(0.33, 32), std(0xffffff, { map: gr, transparent: true }), -0.12, 0.5, -0.212, g).rotation.y = Math.PI;
      const helice = new THREE.Group(); helice.position.set(-0.12, 0.5, -0.205); g.add(helice);
      for (let k = 0; k < 3; k++) { const p = m(new THREE.BoxGeometry(0.06, 0.28, 0.005), std(0x3a3f47), 0, 0.14, 0, helice); const piv = new THREE.Group(); piv.rotation.z = k * 2.094; helice.add(piv); piv.add(p); }
      HELICES.push(helice); sombra(g); peca(g, 'clima', 'climatizacao', 'cai');
    });
    // evaporadoras de precisão na parede esquerda (dentro), sopram ar frio
    [-0.55, 1.45].forEach((z) => {   // longe da subida da fibra B (z ≈ -2,1) e da eletrocalha
      const e = m(RB(0.28, 0.32, 1.0, 0.03), branco, INT.x0 + 0.15, 2.5, z); e.castShadow = true;
      m(new THREE.BoxGeometry(0.01, 0.05, 0.9), std(0x7fdcff, { emissive: 0x19c3ff, emissiveIntensity: 0.6 }), INT.x0 + 0.295, 2.4, z, null);
      peca(e, 'clima', 'climatizacao', 'cai');
      for (let k = 0; k < 14; k++) { const s = glow(0x9fe6ff, 0.12, 0); S.add(s); AR.push({ s, z, f: hash(k * 7.7 + z) }); }
    });
  }
  // ---------------------------------------------------------------- dois dutos enterrados (laranja, PEAD) de lados opostos
  function dutos() {
    const laranja = std(0xff7a1a, { roughness: 0.45, emissive: 0xff5a00, emissiveIntensity: 0.15 });
    const a = [V(POSTE_A.x + 0.13, 0.15, POSTE_A.z + 0.13), V(POSTE_A.x + 0.13, DUTO_Y, POSTE_A.z), V(5.6, DUTO_Y, 3.6), V(CX_A.x, DUTO_Y, CX_A.z + 1.2), V(CX_A.x, DUTO_Y, CX_A.z), V(CX_A.x, PISO - 0.02, CX_A.z)];
    const b = [V(POSTE_B.x - 0.13, 0.15, POSTE_B.z - 0.13), V(POSTE_B.x - 0.13, DUTO_Y, POSTE_B.z), V(-7.0, DUTO_Y, -4.6), V(CX_B.x - 1.2, DUTO_Y, CX_B.z), V(CX_B.x, DUTO_Y, CX_B.z), V(CX_B.x, PISO - 0.02, CX_B.z)];
    const ta = tubo(a, 0.06, laranja, null, 90), tb = tubo(b, 0.06, laranja, null, 90);
    FIBRAS.dutoA = ta.userData.curva; FIBRAS.dutoB = tb.userData.curva;
    peca(ta, 'duto', 'dois', 'escala'); peca(tb, 'duto', 'diferentes', 'escala');
    // caixas de passagem no piso (tampa com borda ciano)
    [CX_A, CX_B].forEach((p, i) => { const c = m(new THREE.BoxGeometry(0.5, 0.012, 0.5), std(0x2a2f37, { metalness: 0.5 }), p.x, PISO + 0.007, p.z); peca(c, 'duto', i ? 'diferentes' : 'dois', 'escala'); });
    rotulo('CAMINHO A', V(6.2, 1.6, 4.2), 'duto', CORES.ambar, 1.6); rotulo('CAMINHO B', V(-7.2, 1.6, -4.4), 'duto', CORES.ambar, 1.6);
    M3._dutos = { a, b };
  }

  // ---------------------------------------------------------------- racks e equipamentos (frente em z = RACK.zf)
  function faceTex(tipo) {   // frentes desenhadas em canvas (nítidas de perto)
    return tex(512, 128, (q, w, h) => {
      q.fillStyle = '#16191e'; q.fillRect(0, 0, w, h); q.fillStyle = '#2a2f37'; q.fillRect(0, 0, 18, h); q.fillRect(w - 18, 0, 18, h);
      if (tipo === 'switch') { for (let c = 0; c < 24; c++) for (let r = 0; r < 2; r++) { const x = 40 + c * 15 + Math.floor(c / 6) * 6, y = 34 + r * 40; q.fillStyle = '#05070a'; q.fillRect(x, y, 12, 26); q.fillStyle = '#8f969f'; q.fillRect(x, y, 12, 2); }
        q.fillStyle = '#9aa3ad'; for (let i = 0; i < 4; i++) q.fillRect(440 + i * 14, 40, 11, 18); }
      else if (tipo === 'roteador') { q.fillStyle = '#0b0d11'; for (let i = 0; i < 8; i++) q.fillRect(60 + i * 30, 40, 22, 30); q.fillStyle = '#19c3ff'; q.fillRect(330, 44, 120, 6); q.font = '700 22px Figtree, sans-serif'; q.fillStyle = '#c9d2df'; q.fillText('ROUTER', 340, 86); }
      else if (tipo === 'olt') { for (let i = 0; i < 16; i++) { q.fillStyle = '#9aa3ad'; q.fillRect(40 + i * 26, 46, 18, 16); q.fillStyle = '#2f6fe0'; q.fillRect(43 + i * 26, 50, 12, 8); } q.font = '700 22px Figtree'; q.fillStyle = '#c9d2df'; q.fillText('OLT', 40, 100); }
      else if (tipo === 'dwdm') { q.fillStyle = '#20252c'; for (let i = 0; i < 6; i++) q.fillRect(30 + i * 78, 16, 70, 96); q.fillStyle = '#ffb020'; for (let i = 0; i < 6; i++) q.fillRect(40 + i * 78, 24, 18, 6); q.font = '700 20px Figtree'; q.fillStyle = '#9fb0c4'; q.fillText('TRANSMISSÃO', 34, 104); }
      else if (tipo === 'dio') { q.fillStyle = '#1d2128'; q.fillRect(20, 10, w - 40, h - 20); for (let i = 0; i < 12; i++) { q.fillStyle = '#2fb35a'; q.fillRect(56 + i * 34, 44, 22, 34); q.fillStyle = '#0b0d11'; q.fillRect(62 + i * 34, 52, 10, 18); } q.font = '700 20px Figtree'; q.fillStyle = '#9fb0c4'; q.fillText('DIO', 26, 36); }
      else if (tipo === 'ups') { q.fillStyle = '#0d1014'; q.fillRect(40, 20, 120, 88); q.fillStyle = '#3dff9a'; q.fillRect(52, 36, 96, 40); q.fillStyle = '#05070a'; q.font = '800 26px Figtree'; q.fillText('100%', 64, 66); q.fillStyle = '#0a0c10'; for (let x = 200; x < 490; x += 10) q.fillRect(x, 24, 6, 80); q.font = '700 20px Figtree'; q.fillStyle = '#9fb0c4'; q.fillText('NOBREAK', 44, 100); }
      else if (tipo === 'bateria') { q.fillStyle = '#20252c'; q.fillRect(24, 14, w - 48, h - 28); q.fillStyle = '#0a0c10'; for (let x = 40; x < 470; x += 10) q.fillRect(x, 30, 6, 68); q.fillStyle = '#ffb020'; q.fillRect(w - 80, 40, 30, 10); }
      else if (tipo === 'cego') { q.fillStyle = '#1b1f25'; q.fillRect(18, 0, w - 36, h); }
    });
  }
  function equipamento(g, tipo, y, us, nome) {   // y: base (local do rack, m); us: altura em U
    const hh = us * U - 0.003;
    const mat = [std(0x101317, { metalness: 0.5 }), std(0x101317, { metalness: 0.5 }), std(0x101317), std(0x101317), std(0xffffff, { map: faceTex(tipo), metalness: 0.4, roughness: 0.45 }), std(0x101317)];
    const o = m(new THREE.BoxGeometry(0.44, hh, 0.6), mat, 0, y + hh / 2, -0.33, g); o.castShadow = true; o.userData.nome = nome;
    // orelhas de fixação
    [-1, 1].forEach(s => m(new THREE.BoxGeometry(0.022, hh, 0.003), std(0x8f969f, { metalness: 0.8, roughness: 0.3 }), s * 0.231, y + hh / 2, -0.028, g));
    return o;
  }
  function racks() {
    LEDS = { pos: [], cor: [], tipo: [], fase: [], rack: [] };
    const aco = std(0x1a1d22, { metalness: 0.6, roughness: 0.4 });
    M3._racks = [];
    RACK.xs.forEach((x, i) => {
      const g = new THREE.Group(); g.position.set(x, PISO, RACK.zf); S.add(g);
      [-0.29, 0.29].forEach(lx => m(new THREE.BoxGeometry(0.02, RACK.h, RACK.d), aco, lx, RACK.h / 2, -RACK.d / 2, g));
      m(new THREE.BoxGeometry(RACK.w, 0.04, RACK.d), aco, 0, RACK.h - 0.02, -RACK.d / 2, g); m(new THREE.BoxGeometry(RACK.w, 0.06, RACK.d), aco, 0, 0.03, -RACK.d / 2, g);
      m(new THREE.BoxGeometry(RACK.w - 0.04, RACK.h - 0.1, 0.01), std(0x0b0d10), 0, RACK.h / 2, -RACK.d + 0.005, g);
      const furo = tex(32, 512, (q) => { q.fillStyle = '#2a2f37'; q.fillRect(0, 0, 32, 512); q.fillStyle = '#07090c'; for (let y = 4; y < 512; y += 11.4) q.fillRect(10, y, 12, 6); });
      [-0.245, 0.245].forEach(lx => m(new THREE.BoxGeometry(0.025, RACK.h - 0.12, 0.02), [aco, aco, aco, aco, std(0xffffff, { map: furo, metalness: 0.6 }), aco], lx, RACK.h / 2, -0.03, g));
      m(new THREE.BoxGeometry(RACK.w + 0.004, 0.05, 0.02), std(CORES.ciano, { emissive: CORES.ciano, emissiveIntensity: 0.5 }), 0, RACK.h - 0.06, 0.002, g);   // faixa da marca
      sombra(g, true); peca(g, 'rack', 'rack', 'cai');
      M3._racks.push(g);
    });
    const [r1, r2, r3, r4] = M3._racks;
    // rack 1: nobreak (2 x 3U) e baterias (4 x 3U)
    const pecasR1 = [equipamento(r1, 'ups', 1.2, 3, 'nobreak 1'), equipamento(r1, 'ups', 1.06, 3, 'nobreak 2')];
    pecasR1.forEach(o => peca(o, 'rack', 'nobreaks', 'desliza'));
    [0.16, 0.3, 0.44, 0.58].forEach(y => peca(equipamento(r1, 'bateria', y, 3, 'bateria'), 'rack', 'baterias', 'desliza'));
    // rack 2: switches, roteadores, OLT e transmissão
    peca(equipamento(r2, 'switch', 1.55, 1, 'switch 1'), 'equip', 'switches', 'desliza'); peca(equipamento(r2, 'switch', 1.49, 1, 'switch 2'), 'equip', 'switches', 'desliza');
    peca(equipamento(r2, 'roteador', 1.3, 2, 'roteador'), 'equip', 'roteadores', 'desliza'); peca(equipamento(r2, 'olt', 1.12, 2, 'OLT'), 'equip', 'roteadores', 'desliza');
    peca(equipamento(r2, 'dwdm', 0.85, 4, 'transmissão'), 'equip', 'transmissao', 'desliza');
    // rack 3: DIO (6 x 1U)
    for (let k = 0; k < 6; k++) peca(equipamento(r3, 'dio', 1.25 + k * U, 1, 'DIO'), 'dio', 'dios', 'desliza');
    // rack 4: roteador de borda (chassi 10U com placas)
    const borda = new THREE.Group(); r4.add(borda); const by = 0.95, bh = 10 * U;
    m(new THREE.BoxGeometry(0.44, bh, 0.7), std(0x0e1115, { metalness: 0.5 }), 0, by + bh / 2, -0.38, borda);
    for (let k = 0; k < 8; k++) { const card = m(new THREE.BoxGeometry(0.046, bh - 0.04, 0.012), std(0x2a3039, { metalness: 0.6, roughness: 0.35 }), -0.19 + k * 0.054, by + bh / 2, -0.027, borda);
      for (let p = 0; p < 6; p++) m(new THREE.BoxGeometry(0.03, 0.016, 0.006), std(0x9aa3ad, { metalness: 0.8 }), card.position.x, by + 0.06 + p * 0.06, -0.018, borda); }
    m(new THREE.BoxGeometry(0.44, 0.05, 0.004), std(CORES.ciano, { emissive: CORES.ciano, emissiveIntensity: 1.2 }), 0, by + bh + 0.02, -0.03, borda);
    [-1, 1].forEach(s => m(new THREE.BoxGeometry(0.022, bh, 0.003), std(0x8f969f, { metalness: 0.8 }), s * 0.231, by + bh / 2, -0.028, borda));
    sombra(borda); peca(borda, 'cerebro', 'cerebro', 'desliza'); M3._borda = { g: borda, r4 };
    // LEDs (pontos que piscam): por rack, com a cena em que acendem
    const ledsEm = (rack, y0, y1, n, tipo, cena) => { rack.updateMatrixWorld(true); for (let i = 0; i < n; i++) { const p = V(-0.19 + hash(i * 3.1 + y0) * 0.38, y0 + hash(i * 1.7 + y1) * (y1 - y0), -0.026).applyMatrix4(rack.matrixWorld);
      LEDS.pos.push(p.x, p.y, p.z); LEDS.cor.push(0, 0, 0); LEDS.tipo.push(tipo); LEDS.fase.push(hash(i * 5.3 + y0 * 7)); LEDS.rack.push(cena); } };
    ledsEm(r1, 1.08, 1.32, 10, 'ups', 'rack'); ledsEm(r1, 0.18, 0.7, 10, 'bat', 'rack');
    ledsEm(r2, 0.86, 1.6, 60, 'rede', 'equip'); ledsEm(r3, 1.26, 1.52, 24, 'dio', 'fibra'); ledsEm(r4, 0.97, 1.4, 50, 'borda', 'cerebro');
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(LEDS.pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(LEDS.cor, 3));
    LEDS.obj = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.028, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); S.add(LEDS.obj);
  }
  function bandeja() {   // eletrocalha aramada sobre os racks, até as duas paredes
    const arame = std(0x8d96a3, { metalness: 0.8, roughness: 0.35 }), g = new THREE.Group(); S.add(g);
    const zb = RACK.zf - RACK.d / 2, x0 = INT.x0 + 0.25, x1 = INT.x1 - 0.25;
    [-0.15, 0.15].forEach(dz => m(new THREE.BoxGeometry(x1 - x0, 0.05, 0.008), arame, (x0 + x1) / 2, BANDEJA_Y, zb + dz, g));
    for (let x = x0; x <= x1; x += 0.12) m(new THREE.BoxGeometry(0.008, 0.006, 0.3), arame, x, BANDEJA_Y - 0.022, zb, g);
    [-1.8, 0, 1.8].forEach(x => m(new THREE.CylinderGeometry(0.008, 0.008, PISO + PAREDE.h - BANDEJA_Y, 8), arame, x, (BANDEJA_Y + PISO + PAREDE.h) / 2, zb, g));   // tirantes no teto
    sombra(g); peca(g, 'equip', 'switches', 'cai');
    M3._bandeja = { zb, x0, x1 };
  }
  // ---------------------------------------------------------------- fibras: da caixa de passagem, sobe na parede, corre na eletrocalha e desce no DIO
  function fibras() {
    const amarelo = std(0xf2c230, { roughness: 0.4, emissive: 0xf2c230, emissiveIntensity: 0.05 });
    const zb = M3._bandeja.zb, xd = RACK.xs[2], topo = PISO + RACK.h;
    const a = [V(CX_A.x, PISO + 0.01, CX_A.z), V(CX_A.x, PISO + 0.3, CX_A.z), V(INT.x1 - 0.12, PISO + 0.6, CX_A.z + 0.1), V(INT.x1 - 0.12, BANDEJA_Y + 0.02, CX_A.z + 0.1), V(INT.x1 - 0.3, BANDEJA_Y + 0.03, zb), V(xd + 0.1, BANDEJA_Y + 0.03, zb + 0.05), V(xd + 0.12, topo - 0.02, RACK.zf - 0.15), V(xd + 0.15, 1.53, RACK.zf + 0.04)];
    const b = [V(CX_B.x, PISO + 0.01, CX_B.z), V(CX_B.x, PISO + 0.3, CX_B.z), V(INT.x0 + 0.12, PISO + 0.6, CX_B.z + 0.15), V(INT.x0 + 0.12, BANDEJA_Y + 0.02, CX_B.z + 0.2), V(INT.x0 + 0.3, BANDEJA_Y + 0.03, zb), V(xd - 0.1, BANDEJA_Y + 0.03, zb - 0.05), V(xd - 0.12, topo - 0.02, RACK.zf - 0.15), V(xd - 0.15, 1.53, RACK.zf + 0.04)];
    const ta = tubo(a, 0.012, amarelo, null, 120), tb = tubo(b, 0.012, amarelo, null, 120);
    FIBRAS.salaA = ta.userData.curva; FIBRAS.salaB = tb.userData.curva;
    peca(ta, 'fibra', 'rua', 'escala'); peca(tb, 'fibra', 'caminhos', 'escala');
    // cordões do DIO ao roteador de borda e do borda ao switch (patch)
    const c1 = tubo([V(xd + 0.05, 1.42, RACK.zf + 0.03), V(xd + 0.3, 1.38, RACK.zf + 0.12), V(RACK.xs[3] - 0.1, 1.3, RACK.zf + 0.06), V(RACK.xs[3] - 0.08, 1.22, RACK.zf + 0.0)], 0.005, amarelo, null, 40);
    const c2 = tubo([V(RACK.xs[3] - 0.15, 1.05, RACK.zf + 0.0), V(RACK.xs[3] - 0.4, 1.1, RACK.zf + 0.14), V(RACK.xs[1] + 0.3, 1.55, RACK.zf + 0.14), V(RACK.xs[1] + 0.12, 1.58, RACK.zf + 0.0)], 0.005, std(0x2f6fe0, { roughness: 0.4 }), null, 50);
    FIBRAS.patch1 = c1.userData.curva; FIBRAS.patch2 = c2.userData.curva;
    peca(c1, 'cerebro', 'borda', 'escala'); peca(c2, 'cerebro', 'borda', 'escala');
    // pulsos de luz (ciano = dados; vermelho quando o caminho rompe)
    for (let i = 0; i < 90; i++) { const s = glow(0x7fe8ff, 0.16, 0); s.material.fog = false; S.add(s); PULSOS.push(s); }
    // marca do corte (X vermelho) no caminho A, no poste da frente
    const k = canvasTex(256, 256); k.g.strokeStyle = '#ff5a4d'; k.g.lineWidth = 34; k.g.lineCap = 'round'; k.g.beginPath(); k.g.moveTo(60, 60); k.g.lineTo(196, 196); k.g.moveTo(196, 60); k.g.lineTo(60, 196); k.g.stroke(); k.t.needsUpdate = true;
    CORTE = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, opacity: 0, depthTest: false, fog: false })); CORTE.scale.set(2.6, 2.6, 1); CORTE.renderOrder = 25;
    CORTE.position.copy(FIBRAS.aereaA.getPointAt(0.25)); S.add(CORTE);
  }
  // ---------------------------------------------------------------- NOC: mesa com 3 monitores (painel de monitoramento) e cadeira
  function noc() {
    const g = new THREE.Group(); g.position.set(NOC.x, PISO, NOC.z); S.add(g);
    m(new THREE.BoxGeometry(NOC.w, 0.04, NOC.d), std(0x2a2f37, { roughness: 0.5 }), 0, NOC.h, 0, g);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => m(new THREE.BoxGeometry(0.04, NOC.h, 0.04), std(0x8d96a3, { metalness: 0.7 }), sx * (NOC.w / 2 - 0.05), NOC.h / 2, sz * (NOC.d / 2 - 0.05), g));
    TELAS = canvasTex(1536, 512);
    [-0.55, 0, 0.55].forEach((x, i) => { const mon = new THREE.Group(); mon.position.set(x, NOC.h + 0.02, -0.18); mon.rotation.y = -x * 0.5; g.add(mon);
      m(new THREE.BoxGeometry(0.04, 0.16, 0.04), std(0x1b1f25), 0, 0.08, 0, mon);
      m(new THREE.BoxGeometry(0.54, 0.33, 0.025), std(0x0b0d10), 0, 0.33, 0, mon);
      const geo = new THREE.PlaneGeometry(0.51, 0.3); const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 3);
      m(geo, new THREE.MeshBasicMaterial({ map: TELAS.t, toneMapped: false }), 0, 0.33, 0.0135, mon); });
    // cadeira (do lado de cá da mesa: o operador olha para os racks)
    const cad = new THREE.Group(); cad.position.set(0.05, 0, 0.75); g.add(cad);
    m(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 10), std(0x8d96a3, { metalness: 0.7 }), 0, 0.21, 0, cad);
    m(RB(0.48, 0.08, 0.46, 0.03), std(0x1b2533), 0, 0.46, 0, cad); m(RB(0.46, 0.55, 0.07, 0.03), std(0x1b2533), 0, 0.78, 0.2, cad);
    sombra(g, true); peca(g, 'noc', 'monitore', 'cai');
    M3._noc = g;
  }
  function desenhaTelas(t, estado) {   // estado: { linkA, linkB, rua, ok }
    const g = TELAS.g, w = 1536, h = 512, P = 512;
    g.fillStyle = '#06101c'; g.fillRect(0, 0, w, h);
    // tela 1: os dois links
    const link = (y, nome, ok, mbps) => { g.fillStyle = ok ? 'rgba(61,255,154,.12)' : 'rgba(255,90,77,.18)'; g.fillRect(30, y, P - 60, 120);
      g.fillStyle = ok ? '#3dff9a' : '#ff5a4d'; g.beginPath(); g.arc(70, y + 60, 18, 0, 7); g.fill(); g.font = '800 44px Figtree, sans-serif'; g.fillStyle = '#e8ecf2'; g.textBaseline = 'middle'; g.fillText(nome, 104, y + 42);
      g.font = '700 32px Figtree, sans-serif'; g.fillStyle = ok ? '#7fe8b0' : '#ff9a90'; g.fillText(ok ? mbps.toFixed(1) + ' Gbps' : 'FORA', 104, y + 88); };
    g.font = '800 36px Figtree, sans-serif'; g.fillStyle = '#7fdcff'; g.textBaseline = 'middle'; g.fillText('LINKS DAS OPERADORAS', 30, 50);
    const tA = estado.linkA ? 4.2 + 0.4 * Math.sin(t * 3) : 0, tB = estado.linkB ? (estado.linkA ? 3.8 + 0.4 * Math.sin(t * 2.3) : 7.9 + 0.3 * Math.sin(t * 4)) : 0;
    link(100, 'OPERADORA A', estado.linkA, tA); link(250, 'OPERADORA B', estado.linkB, tB);
    g.fillStyle = estado.ok ? '#3dff9a' : '#ff5a4d'; g.font = '900 46px Figtree, sans-serif'; g.fillText(estado.ok ? '● INTERNET NO AR' : '● SEM INTERNET', 30, 440);
    // tela 2: gráfico de tráfego
    g.save(); g.translate(P, 0);
    g.font = '800 36px Figtree, sans-serif'; g.fillStyle = '#7fdcff'; g.fillText('TRÁFEGO · 24h', 30, 50);
    g.strokeStyle = 'rgba(127,220,255,.15)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(30, 110 + i * 60); g.lineTo(P - 30, 110 + i * 60); g.stroke(); }
    g.beginPath(); for (let x = 0; x <= P - 60; x += 6) { const v = 0.55 + 0.25 * Math.sin((x + t * 60) * 0.02) + 0.08 * Math.sin((x + t * 90) * 0.09); g.lineTo(30 + x, 410 - v * 280); }
    g.strokeStyle = '#19c3ff'; g.lineWidth = 6; g.shadowColor = '#19c3ff'; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0;
    g.font = '900 52px Figtree, sans-serif'; g.fillStyle = '#e8ecf2'; g.fillText('8,0 Gbps', 30, 465);
    g.restore();
    // tela 3: energia e clientes
    g.save(); g.translate(2 * P, 0);
    g.font = '800 36px Figtree, sans-serif'; g.fillStyle = '#7fdcff'; g.fillText('ENERGIA', 30, 50);
    const item = (y, nome, est, cor) => { g.fillStyle = cor; g.beginPath(); g.arc(50, y, 14, 0, 7); g.fill(); g.font = '700 38px Figtree, sans-serif'; g.fillStyle = '#e8ecf2'; g.fillText(nome, 80, y); g.fillStyle = cor; g.textAlign = 'right'; g.fillText(est, P - 30, y); g.textAlign = 'left'; };
    item(120, 'Rua', estado.rua ? 'OK' : 'CAIU', estado.rua ? '#3dff9a' : '#ff5a4d');
    item(190, 'Nobreak', estado.bateria ? 'BATERIA' : 'OK', estado.bateria ? '#ffb020' : '#3dff9a');
    item(260, 'Gerador', estado.gerador ? 'LIGADO' : 'PRONTO', estado.gerador ? '#3dff9a' : '#9fb0c4');
    g.font = '800 36px Figtree, sans-serif'; g.fillStyle = '#7fdcff'; g.fillText('CLIENTES ONLINE', 30, 360);
    g.font = '900 64px Figtree, sans-serif'; g.fillStyle = '#e8ecf2'; g.fillText((12480 + Math.floor(t * 3) % 40).toLocaleString('pt-BR'), 30, 440);
    g.restore();
    TELAS.t.needsUpdate = true;
  }
  // ---------------------------------------------------------------- operadoras (etiquetas na ponta dos cabos aéreos)
  function operadoras() {
    [['OPERADORA A', FIBRAS.aereaA.getPointAt(0).clone().add(V(-2.2, 1.4, -1.0))], ['OPERADORA B', FIBRAS.aereaB.getPointAt(0).clone().add(V(2.4, 1.4, 1.0))]].forEach(([n, p], i) => {
      const s = rotulo(n, p, 'operadoras', i ? CORES.verde : CORES.ciano, 1.9); s.userData.fica = true; OPER.push(s); });
  }
  // energia da rua: cabo do poste da frente ao prédio (quadro de medição na parede direita)
  function energiaRua() {
    const cab = tubo([V(POSTE_A.x - 0.2, 6.6, POSTE_A.z), V(5.6, 4.6, 3.4), V(LAJE.x1 + 0.05, 2.9, 2.4)], 0.018, std(0x101215), null, 40);
    peca(cab, 'gerador', 'gerador', 'escala');
    const q = m(new THREE.BoxGeometry(0.08, 0.5, 0.4), std(0x8a9096, { metalness: 0.5 }), LAJE.x1 + 0.04, 1.6, 2.4); q.castShadow = true; peca(q, 'gerador', 'gerador', 'escala');
    M3._rua = { cab };
  }

  // ---------------------------------------------------------------- montagem: peças que surgem e etiquetas
  function peca(o, cena, palavra, modo) { PECAS.push({ o, cena, palavra, modo, base: o.position.clone(), esc: o.scale.clone() }); o.visible = false; return o; }
  function rotulo(texto, pos, cena, cor, esc) {
    const k = canvasTex(768, 160), g = k.g; g.font = '900 72px Figtree, sans-serif'; const tw = Math.min(740, g.measureText(texto).width + 90);
    const c = '#' + new THREE.Color(cor).getHexString();
    g.fillStyle = 'rgba(6,12,22,.88)'; g.beginPath(); g.roundRect((768 - tw) / 2, 22, tw, 116, 58); g.fill(); g.strokeStyle = c; g.lineWidth = 7; g.stroke();
    g.fillStyle = c; g.beginPath(); g.arc((768 - tw) / 2 + 44, 80, 13, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, 384 + 18, 84); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 24;
    const e = esc || 1; s.scale.set(2.4 * e, 0.5 * e, 1); s.position.copy(pos); S.add(s); ROTULOS.push({ s, cena, base: s.scale.clone() }); return s;
  }
  // progresso de montagem de uma peça (0 = não existe, 1 = no lugar)
  function progresso(p, id, lt, seg) {
    const iC = ORDEM.indexOf(id), iP = ORDEM.indexOf(p.cena);
    if (id === 'gancho') return lt < M3._tCorte ? 1 : 0;
    if (iC > iP) return 1;
    if (iC < iP) return 0;
    const t0 = Math.max(0, quando(seg, p.palavra) - 0.1);
    return clamp((lt - t0) / 0.55);
  }
  function aplica(p, k) {
    const o = p.o; o.visible = k > 0.001;
    if (!o.visible) return;
    o.position.copy(p.base); o.scale.copy(p.esc);
    if (k >= 1) return;
    if (p.modo === 'cai') { o.position.y = p.base.y + 1.6 * (1 - ease(k)); const s = 0.85 + 0.15 * back(k); o.scale.set(p.esc.x * s, p.esc.y * s, p.esc.z * s); }
    else if (p.modo === 'sobe') { o.scale.y = p.esc.y * Math.max(0.001, back(k)); }
    else if (p.modo === 'desliza') { o.position.z = p.base.z + 0.9 * (1 - ease(k)); }   // entra no rack pela frente, como no trilho
    else { const s = Math.max(0.001, back(k)); o.scale.set(p.esc.x * s, p.esc.y * s, p.esc.z * s); }
  }

  // ---------------------------------------------------------------- HUD (faixa a 47% da altura, fora do pós)
  function painel() {
    const k = canvasTex(1500, 540);
    const D = 1, alt = 2 * Math.tan(THREE.MathUtils.degToRad(C.fov / 2)) * D, larg = alt * C.aspect;
    const pw = larg * 0.9, ph = pw * 540 / 1500;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: k.t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    pl.renderOrder = 30; C.add(pl);
    pl.position.set(0, alt * (0.5 - 0.47) + (PORT ? alt * 0.08 : 0), -D);   // compensa o deslocamento da vista (setViewOffset)
    pl.visible = false; return { k, pl, ult: '' };
  }
  function fundoPainel(g, w, h, cor) {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(5,11,20,.86)'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 40); g.fill();
    g.strokeStyle = cor || 'rgba(127,220,255,.5)'; g.lineWidth = 5; g.stroke();
  }
  function desenhaPainel(modo, o) {
    const chave = modo + JSON.stringify(o); if (chave === PAINEL.ult) return; PAINEL.ult = chave;
    const g = PAINEL.k.g, w = 1500, h = 540; g.textBaseline = 'middle';
    const linha = (y, cor, rot, est, corEst, on) => { g.globalAlpha = on ? 1 : 0.15; g.fillStyle = cor; g.beginPath(); g.arc(90, y, 22, 0, 7); g.fill();
      g.font = '800 66px Figtree, sans-serif'; g.fillStyle = '#e8ecf2'; g.textAlign = 'left'; g.fillText(rot, 140, y); g.font = '900 66px Figtree, sans-serif'; g.fillStyle = corEst; g.textAlign = 'right'; g.fillText(est, w - 70, y); g.globalAlpha = 1; };
    if (modo === 'link') {
      fundoPainel(g, w, h, o.passo >= 3 ? 'rgba(61,255,154,.8)' : 'rgba(255,90,77,.8)');
      linha(110, o.passo >= 1 ? '#ff5a4d' : '#3dff9a', 'Caminho A', o.passo >= 1 ? 'ROMPEU' : 'OK', o.passo >= 1 ? '#ff6a5d' : '#3dff9a', true);
      linha(260, '#3dff9a', 'Caminho B', o.passo >= 2 ? 'ASSUMIU' : 'OK', '#3dff9a', true);
      linha(410, '#3dff9a', 'Internet', 'NO AR', '#3dff9a', o.passo >= 3);
    } else if (modo === 'energia') {
      fundoPainel(g, w, h, o.passo >= 3 ? 'rgba(61,255,154,.8)' : 'rgba(255,176,32,.8)');
      linha(110, o.passo >= 1 ? '#ff5a4d' : '#3dff9a', 'Energia da rua', o.passo >= 1 ? 'CAIU' : 'OK', o.passo >= 1 ? '#ff6a5d' : '#3dff9a', true);
      linha(260, '#ffb020', 'Nobreak', 'SEGURA', '#ffb020', o.passo >= 1);
      linha(410, '#3dff9a', 'Gerador', 'LIGADO', '#3dff9a', o.passo >= 2);
    } else if (modo === 'cta') {
      fundoPainel(g, w, h, 'rgba(61,255,154,.75)');
      g.textAlign = 'center'; g.font = '900 210px Figtree, sans-serif'; g.fillStyle = '#3dff9a'; g.fillText('SIGA', w / 2, 200);
      g.font = '800 84px Figtree, sans-serif'; g.fillStyle = '#ffffff'; g.fillText('para aprender', w / 2, 352); g.fillStyle = '#19c3ff'; g.fillText('redes na prática!', w / 2, 452);
    }
    PAINEL.k.t.needsUpdate = true;
  }

  // ---------------------------------------------------------------- pós-processamento: bloom, ACES, vinheta, grão (HUD por cima)
  function posProcesso() {
    const pr = R.getPixelRatio(), w = Math.round(W * pr), h = Math.round(H * pr), op = { type: THREE.HalfFloatType };
    const rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: 4 }, op));
    const meio = [new THREE.WebGLRenderTarget(w >> 1, h >> 1, op), new THREE.WebGLRenderTarget(w >> 1, h >> 1, op)];
    const quarto = [new THREE.WebGLRenderTarget(w >> 2, h >> 2, op), new THREE.WebGLRenderTarget(w >> 2, h >> 2, op)];
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const claro = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, lim: { value: 1.0 } }, vertexShader: vs,
      fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float lim; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(lim, lim + 0.6, l), 1.0); }' });
    const borra = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 dir;
        void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + dir * 1.38).rgb + texture2D(t, vUv - dir * 1.38).rgb) * 0.316;
          c += (texture2D(t, vUv + dir * 3.23).rgb + texture2D(t, vUv - dir * 3.23).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }` });
    const final = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, b1: { value: meio[0].texture }, b2: { value: quarto[0].texture }, escurece: { value: 0 }, grao: { value: 0 }, expo: { value: 1.1 } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, b1, b2; uniform float escurece, grao, expo;
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main(){ vec3 c = texture2D(t, vUv).rgb + texture2D(b1, vUv).rgb * 0.35 + texture2D(b2, vUv).rgb * 0.55;
          c = aces(c * expo); vec2 q = vUv - 0.5; q.x *= 0.62; float v = smoothstep(0.85, 0.2, length(q)); c *= mix(0.62, 1.0, v); c *= 1.0 - escurece;
          c = srgb(c); float n = fract(sin(dot(vUv * 1000.0 + grao, vec2(12.9898, 78.233))) * 43758.5453); c += (n - 0.5) * 0.02; gl_FragColor = vec4(c, 1.0); }` });
    const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc2 = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc2.add(quad);
    function passa(mat, alvo) { quad.material = mat; R.setRenderTarget(alvo); R.render(sc2, cam2); }
    function desenha(escurece, t) {
      const hud = PAINEL.pl.visible; PAINEL.pl.visible = false;
      R.setRenderTarget(rt); R.render(S, C);
      claro.uniforms.t.value = rt.texture; passa(claro, meio[0]);
      [[meio, 1 / (w >> 1), 1 / (h >> 1)], [quarto, 1 / (w >> 2), 1 / (h >> 2)]].forEach(([par, dx, dy], nivel) => {
        if (nivel === 1) { borra.uniforms.t.value = meio[0].texture; borra.uniforms.dir.value.set(0, 0); passa(borra, quarto[0]); }
        for (let i = 0; i < 2; i++) { borra.uniforms.t.value = par[0].texture; borra.uniforms.dir.value.set(dx * (1 + i), 0); passa(borra, par[1]);
          borra.uniforms.t.value = par[1].texture; borra.uniforms.dir.value.set(0, dy * (1 + i)); passa(borra, par[0]); }
      });
      final.uniforms.escurece.value = escurece; final.uniforms.grao.value = (t * 24) % 97; passa(final, null);
      if (hud) { PAINEL.pl.visible = true; const vis = []; S.children.forEach(o => { if (o !== C) { vis.push([o, o.visible]); o.visible = false; } });
        R.autoClear = false; R.outputColorSpace = THREE.SRGBColorSpace; R.render(S, C); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = true; vis.forEach(([o, v]) => { o.visible = v; }); }
    }
    return { desenha };
  }

  // ---------------------------------------------------------------- câmera: um plano por cena
  const cam = (pos, alvo) => ({ pos, alvo });
  const mist = (a, b, k) => cam(a.pos.clone().lerp(b.pos, k), a.alvo.clone().lerp(b.alvo, k));
  // rack inteiro abaixo do título (~40% a ~95% da altura): câmera recuada e mirando acima do meio do rack
  const frenteRack = (i, dist, dy) => cam(V(RACK.xs[i] + 0.25, PISO + 1.55 + (dy || 0), RACK.zf + dist + 1.3), V(RACK.xs[i], PISO + 1.6 + (dy || 0) * 0.5, RACK.zf - 0.3));
  const SALA = cam(V(0.4, 4.4, 9.8), V(0, 0.9, -1.0));          // sala inteira em corte (racks + NOC)
  const SALA_LONGE = cam(V(0.8, 6.2, 13.5), V(0, 0.8, -0.6));
  const ALTO = cam(V(15, 24, 27), V(-1, -0.6, 0));             // bloco inteiro com os dois postes
  const MUITO_ALTO = cam(V(3, 29, 36), V(-1, 0, -0.5));        // bloco + cabos das operadoras
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': {
        if (lt >= M3._tCorte) { const a = 0.6 + 0.2 * clamp((lt - M3._tCorte) / 2); return cam(V(Math.sin(a) * 33, 21, Math.cos(a) * 33), V(0, -1.2, 0)); }
        const k = ease(clamp((lt - 0.5) / Math.max(0.6, M3._tCorte - 0.8)));
        return mist(SALA, frenteRack(3, 1.25, 0.05), k);
      }
      case 'terreno': { const a = 0.8 - 0.3 * s; return cam(V(Math.sin(a) * 32, 20, Math.cos(a) * 32), V(0, -1.2, 0)); }
      case 'predio': return cam(V(14 - 2 * s, 9, 17 - 2 * s), V(0, 1.2, 0));
      case 'gerador': return cam(V(GER.x - 5 + 1.5 * s, 3.6, GER.z + 9.5 - 1.5 * s), V(GER.x + 0.6, 0.9, GER.z));
      case 'clima': return cam(V(-4.5 + 2 * s, 5, LAJE.z0 - 11.5), V(-0.9, 0.9, LAJE.z0 - 0.4));
      case 'duto': return mist(ALTO, cam(V(9, 26, 26), V(-1, -0.8, -0.5)), s);
      case 'rack': return mist(SALA, frenteRack(0, 2.5), s);
      case 'equip': return mist(frenteRack(0, 2.5), frenteRack(1, 2.2), ease(clamp(lt / 0.8)));
      case 'dio': return mist(frenteRack(1, 2.2), frenteRack(2, 1.7, 0.1), ease(clamp(lt / 0.8)));
      case 'fibra': return mist(cam(V(14, 12, 17), V(1.5, 0.2, 0)), cam(V(12, 10, 15), V(1.2, 0.4, -0.4)), s);
      case 'espera': return mist(frenteRack(2, 2.2), SALA, s);
      case 'cerebro': return mist(SALA, frenteRack(3, 1.8), ease(clamp(lt / 1.0)));
      case 'operadoras': return mist(MUITO_ALTO, cam(V(-1, 27, 33), V(-1, 0, -0.6)), s);
      case 'noc': return cam(V(NOC.x + 0.3 - 0.3 * s, PISO + 2.0, NOC.z + 4.2 - 0.6 * s), V(NOC.x, PISO + 0.95, NOC.z - 0.2));
      case 'teste_link': return mist(MUITO_ALTO, cam(V(8, 21, 26), V(3.2, 3.6, 1.4)), s);
      case 'teste_energia': {   // primeiro o nobreak segurando (sala na penumbra), depois o gerador ligando lá fora
        const tg = quando(M3._seg, 'gerador') - 0.3, ger = cam(V(GER.x - 4.5, 3.4, GER.z + 9), V(GER.x + 0.6, 0.9, GER.z));
        return lt < tg ? frenteRack(0, 2.5) : mist(frenteRack(0, 2.5), ger, ease((lt - tg) / 0.6));
      }
      case 'revela': {
        const kf = M3._tFora;
        if (lt < kf) return mist(frenteRack(1, 2.2), SALA_LONGE, ease(lt / kf));
        return cam(V(17 - 2 * clamp((lt - kf) / 3), 9, 21), V(-0.8, 1.0, 0));
      }
      case 'final': return mist(SALA, frenteRack(3, 1.9), ease(clamp(lt / (d * 0.7))));
      default: return SALA;
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'revela';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const iC = ORDEM.indexOf(id); M3._seg = seg;
    if (id === 'gancho') M3._tCorte = Math.min(d - 0.6, quando(seg, 'zero') - 0.05);
    if (id === 'revela') M3._tFora = Math.max(1.2, Math.min(d - 1.5, quando(seg, 'precisa') - 0.1));
    const completo = (id === 'gancho' && lt < M3._tCorte) || iC >= ORDEM.indexOf('revela');
    // peças
    PECAS.forEach(p => aplica(p, progresso(p, id, lt, seg)));
    // prédio em corte nos planos de dentro (e no começo do gancho, que olha a sala)
    const dentro = DENTRO.includes(id) || (id === 'gancho' && lt < M3._tCorte) || (id === 'revela' && lt < M3._tFora) || id === 'teste_energia';
    if (dentro) { PAREDE_FRENTE.visible = false; TETO.visible = false; LUZES_SALA.forEach(l => { if (l.userData && l.userData.lampada) l.visible = false; }); }
    // grama transparente: os dutos aparecem por baixo
    const rx = RAIO_X.includes(id);
    GRAMA.material.opacity = rx ? 0.28 : 1; GRAMA.material.depthWrite = !rx; M3._bloco.material.forEach && M3._bloco.material.forEach(mm => { mm.transparent = rx; mm.opacity = rx ? 0.55 : 1; });
    // energia: o teste derruba a rua, o nobreak segura (LEDs âmbar) e o gerador liga
    let rua = true, bateria = false, geradorOn = false;
    if (id === 'teste_energia') { const tc = quando(seg, 'cair'), tg = quando(seg, 'gerador'); rua = lt < tc; bateria = lt >= tc && lt < tg + 0.8; geradorOn = lt >= tg; }
    else if (completo && id !== 'gancho') geradorOn = false;
    // links: o teste rompe o caminho A
    let linkA = true, linkB = true, desvio = false;
    if (id === 'teste_link') { const tr = quando(seg, 'rompe'); linkA = lt < tr; desvio = lt >= quando(seg, 'desvia') - 0.1; }
    // luz da sala: acesa a partir do rack; pisca quando a rua cai e volta (nobreak mantém os equipamentos)
    const salaOn = iC >= ORDEM.indexOf('rack') || (id === 'gancho' && lt < M3._tCorte);
    let luzSala = salaOn ? 1 : 0;
    if (id === 'teste_energia' && !rua && !geradorOn) luzSala = 0.18 + 0.1 * (Math.floor(t * 14) % 2);
    LUZES_SALA.forEach(l => { if (l.isPointLight) l.intensity = 3.2 * luzSala; });
    // LEDs dos racks
    const col = LEDS.obj.geometry.attributes.color;
    for (let i = 0; i < LEDS.fase.length; i++) {
      const f = LEDS.fase[i], cena = LEDS.rack[i], aceso = completo || iC > ORDEM.indexOf(cena) || (iC === ORDEM.indexOf(cena) && lt > d * 0.55);
      let c = [0.18, 0.95, 0.42];
      const tipo = LEDS.tipo[i];
      if (tipo === 'ups' || tipo === 'bat') c = bateria ? [1, 0.6, 0.05] : [0.18, 0.95, 0.42];
      if (tipo === 'borda' && f > 0.8) c = [0.1, 0.7, 1];
      if (tipo === 'dio') c = [0.1, 0.75, 1];
      const ritmo = id === 'revela' ? 14 : 6, on = Math.floor(t * (ritmo + f * 6) + f * 9) % 4 !== 0, k = aceso ? (on ? 1 : 0.3) : 0;
      const dim = id === 'espera' ? 0.25 : 1;
      col.setXYZ(i, c[0] * k * dim, c[1] * k * dim, c[2] * k * dim);
    }
    col.needsUpdate = true;
    // gerador: LED, fumaça e tremida quando liga
    const G = M3._ger; G.led.material.color.setHex(geradorOn ? 0x3dff9a : 0x3a0d0d); G.g.position.x = GER.x + (geradorOn ? Math.sin(t * 90) * 0.004 : 0);
    FUMACA.forEach(({ s, f }) => { if (!geradorOn) { s.material.opacity = 0; return; } const v = ((t * 0.7 + f) % 1); s.position.copy(G.escape).add(V(v * 0.5, v * 1.6, -v * 0.2)); s.scale.setScalar(0.25 + v * 0.9); s.material.opacity = 0.35 * (1 - v); });
    // climatização: hélices giram e o ar frio sai das evaporadoras
    const climaOn = iC >= ORDEM.indexOf('clima') && !(id === 'gancho' && lt >= M3._tCorte);
    HELICES.forEach((h, i) => { h.rotation.z = climaOn ? t * (9 + i) : 0; });
    AR.forEach(({ s, z, f }) => { const v = (t * 0.6 + f) % 1, ver = climaOn && (id === 'clima' || DENTRO.includes(id)) && id !== 'espera';
      s.material.opacity = ver ? 0.22 * Math.sin(Math.PI * v) : 0; s.position.set(INT.x0 + 0.3 + v * 1.6, 2.35 - v * 0.9, z + (f - 0.5) * 0.7); });
    // pulsos de dados nas fibras
    desenhaPulsos(t, id, lt, d, { linkA, desvio, completo });
    CORTE.material.opacity = id === 'teste_link' && !linkA ? Math.min(1, (lt - quando(seg, 'rompe')) * 4) : 0;
    // etiquetas: aparecem na cena da peça (com um "pop") e somem na seguinte
    ROTULOS.forEach(r => { const no = r.cena === id || (r.s.userData.fica && (id === 'operadoras' || id === 'teste_link'));
      const k = no ? clamp((lt - 0.25) / 0.3) : 0; r.s.material.opacity = k; const e = 0.8 + 0.2 * back(k); r.s.scale.set(r.base.x * e, r.base.y * e, 1); });
    // telas do NOC
    if (TELAS) desenhaTelas(t, { linkA, linkB, ok: true, rua, bateria, gerador: geradorOn });
    // HUD
    let escurece = 0; PAINEL.pl.visible = false;
    if (id === 'teste_link') { const passo = [quando(seg, 'rompe'), quando(seg, 'desvia'), quando(seg, 'continua') - 0.2].filter(x => lt >= x).length; desenhaPainel('link', { passo }); PAINEL.pl.visible = lt > 0.25; }
    else if (id === 'teste_energia') { const passo = [quando(seg, 'cair'), quando(seg, 'gerador'), quando(seg, 'desliga')].filter(x => lt >= x).length; desenhaPainel('energia', { passo }); PAINEL.pl.visible = lt > 0.25; }
    else if (id === 'final') { const tC = Math.min(d * 0.55, quando(seg, 'segue') - 0.15); if (lt >= tC) { desenhaPainel('cta', {}); PAINEL.pl.visible = true; escurece = 0.3 * clamp((lt - tC) / 0.3); } }
    if (id === 'espera') escurece = 0.55 * clamp(lt / 0.4);
    if (id === 'teste_energia' && !rua && !geradorOn) escurece = 0.25;
    // câmera
    const c = M3.camConferencia ? cam(M3.camConferencia.pos.clone(), M3.camConferencia.alvo.clone()) : plano(id, lt, d);
    C.position.copy(c.pos); C.lookAt(c.alvo); C.near = Math.max(0.02, Math.min(0.3, c.pos.distanceTo(c.alvo) * 0.02)); C.updateProjectionMatrix(); C.updateMatrixWorld(true);
    M3._fundo.position.copy(C.position);
    POS.desenha(escurece, t);
  };
  // pulsos: rua -> poste -> duto -> sala -> DIO -> borda -> switch (A e B); no teste o A rompe e o B leva tudo
  function desenhaPulsos(t, id, lt, d, o) {
    const iC = ORDEM.indexOf(id), vis = (o.completo || iC >= ORDEM.indexOf('fibra')) && !(id === 'gancho' && lt >= M3._tCorte);
    const rotaA = ['aereaA', 'dutoA', 'salaA'], rotaB = ['aereaB', 'dutoB', 'salaB'], patch = ['patch1', 'patch2'];
    const temBorda = o.completo || iC >= ORDEM.indexOf('cerebro');
    const forte = id === 'espera' || id === 'operadoras' || id === 'teste_link' || id === 'revela' || id === 'fibra';
    let j = 0;
    const solta = (rota, n, vel, cor, op, desl) => { for (let i = 0; i < n && j < PULSOS.length; i++, j++) { const s = PULSOS[j];
      const u = ((t * vel + i / n + desl) % 1) * rota.length, seg = Math.min(rota.length - 1, Math.floor(u)), cv = FIBRAS[rota[seg]];
      s.position.copy(cv.getPointAt(clamp(u - seg))); s.material.color.setHex(cor); s.material.opacity = op; s.scale.setScalar(forte ? 0.22 : 0.14); } };
    if (vis) {
      const okA = o.linkA, cB = o.desvio && !okA;
      solta(rotaA, 22, 0.22, okA ? 0x7fe8ff : 0xff5a4d, okA ? 0.9 : Math.max(0, 0.9 - (lt - 0) * 0), 0.0);
      if (!okA) for (let k = j - 22; k < j; k++) { const s = PULSOS[k]; s.material.opacity = 0; }   // caminho rompido: sem dados
      solta(rotaB, cB ? 36 : 22, cB ? 0.3 : 0.22, 0x9dffc8, 0.9, 0.37);
      if (temBorda) solta(patch, 14, 0.5, 0x7fe8ff, 0.9, 0.11);
    }
    for (; j < PULSOS.length; j++) PULSOS[j].material.opacity = 0;
  }

  // ---------------------------------------------------------------- conferência e auditoria de colisões
  M3.cena = function () { return { S: S, C: C, R: R }; };
  M3.medidas = { BLOCO, LAJE, PAREDE, INT, RACK, GER, NOC, POSTE_A, POSTE_B, CX_A, CX_B, BANDEJA_Y };
  M3.auditoria = function () {
    const out = {}, P = (x) => Math.round(x * 1000) / 1000;
    PECAS.forEach(p => aplica(p, 1)); S.updateMatrixWorld(true);
    const caixa = (o) => new THREE.Box3().setFromObject(o);
    // racks dentro da sala, sem encostar nas paredes; entre si com folga
    const rk = M3._racks.map(caixa);
    out.racks_x_parede = P(Math.min(...rk.map(b => Math.min(b.min.x - INT.x0, INT.x1 - b.max.x, b.min.z - INT.z0))));
    let entre = 9; for (let i = 1; i < rk.length; i++) entre = Math.min(entre, rk[i].min.x - rk[i - 1].max.x); out.racks_entre_si = P(entre);
    // gerador do lado de fora da parede esquerda
    out.gerador_x_parede = P(LAJE.x0 - caixa(M3._ger.g).max.x);
    // NOC sem encostar nos racks nem na parede esquerda
    const nb = caixa(M3._noc); out.noc_x_racks = P(nb.min.z - Math.max(...rk.map(b => b.max.z))); out.noc_x_parede = P(nb.min.x - INT.x0);
    // dutos enterrados entre o poste e a laje (y < 0 fora da laje)
    let duto = -9; [M3._dutos.a, M3._dutos.b].forEach(pts => { const cv = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2); cv.getSpacedPoints(400).forEach(p => {
      const sobLaje = p.x > LAJE.x0 && p.x < LAJE.x1 && p.z > LAJE.z0 && p.z < LAJE.z1, perto = Math.hypot(p.x - POSTE_A.x, p.z - POSTE_A.z) < 0.5 || Math.hypot(p.x - POSTE_B.x, p.z - POSTE_B.z) < 0.5;
      if (!sobLaje && !perto) duto = Math.max(duto, p.y + 0.06); }); });
    out.duto_abaixo_do_chao = P(-duto);
    // fibras da sala acima dos racks na eletrocalha (topo dos racks em PISO + 2,0)
    out.bandeja_x_topo_rack = P(BANDEJA_Y - 0.03 - (PISO + RACK.h));
    // equipamentos dentro do rack (entre as laterais)
    let eq = 9; M3._racks.forEach(g => g.children.forEach(o => { if (o.userData.nome) { const b = caixa(o), r = caixa(g); eq = Math.min(eq, b.min.x - (r.min.x + 0.02), (r.max.x - 0.02) - b.max.x); } })); out.equip_dentro_do_rack = P(eq);
    // cidade: nenhum prédio na quadra do datacenter e nenhuma câmera dentro de prédio ou com prédio na frente do alvo
    let folga = 99; M3._predios.forEach(bx => { folga = Math.min(folga, Math.max(BLOCO.x0 - bx.max.x, bx.min.x - BLOCO.x1, BLOCO.z0 - bx.max.z, bx.min.z - BLOCO.z1)); });
    out.predios_x_terreno = P(folga);
    let bate = 0; const ray = new THREE.Ray(), alvo = new THREE.Vector3();
    ORDEM.forEach(id => { for (let k = 0; k <= 8; k++) { const c = plano(id, k * 0.5, 4); if (!c || !isFinite(c.pos.x)) continue;
      const dist = c.pos.distanceTo(c.alvo); ray.set(c.pos, c.alvo.clone().sub(c.pos).normalize());
      M3._predios.forEach(bx => { const e = bx.clone().expandByScalar(0.3); if (e.containsPoint(c.pos) || (ray.intersectBox(e, alvo) && alvo.distanceTo(c.pos) < dist)) bate++; }); } });
    out.cameras_livres_da_cidade = bate === 0 ? 1 : -bate;
    return out;
  };
  window.VIDEO3D = window.VIDEO3D || {};
  window.VIDEO3D.redes13dc = M3;
})();
