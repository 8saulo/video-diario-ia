/* Cena própria do episódio #10 da série "Redes na Prática" (OLT e a rede PON) — 05/12.
   Noite, vista de cima de um bairro em maquete viva: o POP do provedor numa ponta da avenida, o tronco de fibra nos
   postes até a CEO aérea (splitter 1:8), oito ramais até oito CTOs (splitter 1:16) e 128 casas, cada uma com o seu
   drop e a janela acesa. A luz desenha a PON: tronco, ramos e drops. No download, as ondas de luz saem
   da OLT e chegam em todas as casas ao mesmo tempo; no upload, cada casa manda o seu pulso na sua vez e os pulsos sobem
   enfileirados sem bater; a ONU com defeito grita vermelho sem parar e a PON inteira apaga.
   À parte, o close da OLT: chassi com placas PON de 16 portas, módulos SFP C+ e os cordões; uma porta é o começo da PON.
   E o close da CTO aberta no poste: o splitter 1:16 (só vidro, nada ligado na tomada).
   Tudo é geometria em código e função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, BAIRRO, OLTG, CTOG;
  let CASAS, JANELAS, TRONCO, RAMAIS, DROPS, PULSOS, ETQ, OLTP, CTOP, CEO_M, HALO;
  const CIANO = 0x37e6ff, LARANJA = 0xffa020, VERMELHO = 0xff3030, VERDE = 0x2fd36b, AMARELO = 0xf2c230, JANELA = 0xffd38a;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || BAIRRO).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 64, r, 6, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  function sombra(o) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; k.receiveShadow = true; } }); return o; }
  function vao(a, b, flecha, n) { const p = []; n = n || 8; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= flecha * 4 * u * (1 - u); p.push(q); } return p; }
  function etiqueta(txt, cor, alt, pai, larg) {
    const L = larg || 512, k = canvasTex(L, 128), g = k.g;
    g.font = 'bold 60px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8,12,18,.8)'; g.beginPath(); g.roundRect(6, 14, L - 12, 100, 50); g.fill();
    g.strokeStyle = cor; g.lineWidth = 5; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, opacity: 0, depthWrite: false, depthTest: false })); s.renderOrder = 20;
    s.scale.set(alt * L / 128, alt, 1); (pai || BAIRRO).add(s); return s;
  }
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w).startsWith(k)) return Math.max(0, w.s - t0);
    const tx = String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), i = tx.indexOf(k);
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- mapa do bairro (metros)
  const POP = V(-78, 0, 9);                        // abrigo do provedor, na ponta da avenida
  const POSTE_Z = -5, CABO_Y = 7.2;                // postes da avenida (lado norte)
  const CEO_P = V(2, CABO_Y - 0.55, POSTE_Z);      // CEO aérea no tronco
  const RUAS_X = [22, 47, 72, 97], CTO_Z = [-24, 24];
  const CTOS = [];                                  // 8 CTOs: { x, z, poste }
  RUAS_X.forEach(sx => CTO_Z.forEach(cz => CTOS.push({ sx, x: sx + 4.2, z: cz })));
  const CASA_L = [];                               // 128 casas: { x, z, lado, k (CTO), j }
  CTOS.forEach((c, k) => { for (let j = 0; j < 16; j++) { const lado = j < 8 ? -1 : 1, i = j % 8;
    CASA_L.push({ x: c.sx + lado * 9.2, z: c.z - 14 + i * 4, lado, k, j }); } });
  const OLT_V = V(0, 0, 600);                      // close da OLT (estúdio à parte)
  const CTO_V = V(600, 0, 0);                      // close da CTO aberta (à parte)
  const VEL = 95;                                  // m/s: a luz "estilizada" percorrendo a maquete

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['olt', 'rota', 'ceo', 'cto', 'onu', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.2;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.fog = new THREE.FogExp2(0x060b16, 0.004);
    BAIRRO = new THREE.Group(); OLTG = new THREE.Group(); CTOG = new THREE.Group(); S.add(BAIRRO, OLTG, CTOG);
    OLTG.position.copy(OLT_V); CTOG.position.copy(CTO_V);
    ceu(); chaoERuas(); casas(); postes(); abrigoPop(); fibras(); CEO_M = ceoAerea(); ctosNosPostes(); pulsos(); rotulos();
    OLTP = oltClose(); CTOP = ctoAberta();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 1500);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: [], moveis: [] };      // nada se move fisicamente: só luz (sprites) percorrendo os cabos
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- céu e luz
  function ceu() {
    const t = tex(16, 512, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#03060f'); r.addColorStop(0.6, '#0a1630'); r.addColorStop(1, '#1b2846'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
    S.add(new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), bas(0xffffff, { map: t, side: THREE.BackSide, fog: false })));
    const est = new THREE.BufferGeometry(), p = [];
    for (let i = 0; i < 600; i++) { const a = hash(i) * Math.PI * 2, b = 0.12 + hash(i + 900) * 1.3; p.push(680 * Math.cos(b) * Math.cos(a), 680 * Math.sin(b), 680 * Math.cos(b) * Math.sin(a)); }
    est.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    S.add(new THREE.Points(est, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 1.2, sizeAttenuation: false, fog: false })));
    BAIRRO.add(new THREE.HemisphereLight(0x7f96c8, 0x1c1a16, 1.9));
    const lua = new THREE.DirectionalLight(0xb8c8ff, 2.0); lua.position.set(-80, 120, -60); BAIRRO.add(lua);
  }
  function chaoERuas() {
    const grama = tex(256, 256, (g) => { g.fillStyle = '#16211a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${40 + hash(i) * 30},${60 + hash(i + 5) * 40},${40},.25)`; g.fillRect(hash(i + 9) * 256, hash(i + 3) * 256, 2, 2); } }, [40, 40]);
    m(new THREE.PlaneGeometry(700, 700), std(0xffffff, { map: grama, roughness: 1 }), 10, 0, 0).rotation.x = -Math.PI / 2;
    const asf = tex(512, 64, (g) => { g.fillStyle = '#23262c'; g.fillRect(0, 0, 512, 64); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${hash(i) * 0.05})`; g.fillRect(hash(i + 2) * 512, hash(i + 7) * 64, 2, 2); } g.fillStyle = '#c9b25a'; for (let x = 0; x < 512; x += 64) g.fillRect(x, 30, 34, 4); }, [12, 1]);
    const calc = std(0x55585e, { roughness: 0.9 });
    // avenida (eixo x) e ruas (eixo z)
    const av = m(new THREE.PlaneGeometry(220, 9), std(0xffffff, { map: asf, roughness: 0.85 }), 15, 0.05, 0); av.rotation.x = -Math.PI / 2;
    [-1, 1].forEach(l => m(new THREE.BoxGeometry(220, 0.18, 2), calc, 15, 0.09, l * 5.5));
    RUAS_X.forEach(sx => {
      const t2 = asf.clone(); t2.needsUpdate = true; t2.repeat.set(4, 1);
      const r = m(new THREE.PlaneGeometry(88, 8), std(0xffffff, { map: t2, roughness: 0.85 }), sx, 0.1, 0); r.rotation.x = -Math.PI / 2; r.rotation.z = Math.PI / 2;
      [-1, 1].forEach(l => { [-1, 1].forEach(q => m(new THREE.BoxGeometry(1.6, 0.18, 37.5), calc, sx + l * 4.8, 0.09, q * 25.25)); });
    });
    // postes de luz da rua: só o brilho (luz real em 60 postes pesaria o render)
    M3._lampadas = [];
    for (let x = -60; x <= 105; x += 20) { const s = glow(0xffc27a, 5, 0.55); s.position.set(x, 6.4, 5.4); BAIRRO.add(s); M3._lampadas.push(s); }
  }

  // ---------------------------------------------------------------- 128 casas (instanciadas)
  function casas() {
    const n = CASA_L.length, cores = [0xd9cbb4, 0xc7d3d9, 0xe0c4a8, 0xb9c7b0, 0xd8b8b8, 0xcfc9e0];
    const corpo = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xffffff, { roughness: 0.85 }), n);
    const tel = new THREE.ConeGeometry(0.7072, 1, 4); tel.rotateY(Math.PI / 4);
    const telhado = new THREE.InstancedMesh(tel, std(0xffffff, { roughness: 0.8 }), n);
    const jan = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), bas(0xffffff, { toneMapped: false }), n * 2);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), cor = new THREE.Color();
    CASA_L.forEach((c, i) => {
      const lx = 5.2, alt = 2.9 + hash(i) * 0.5, lz = 3.3;
      M.compose(V(c.x, alt / 2, c.z), Q.identity(), V(lx, alt, lz)); corpo.setMatrixAt(i, M); corpo.setColorAt(i, cor.setHex(cores[Math.floor(hash(i + 3) * cores.length)]));
      M.compose(V(c.x, alt + 0.7, c.z), Q.identity(), V(lx + 0.4, 1.4, lz + 0.4)); telhado.setMatrixAt(i, M); telhado.setColorAt(i, cor.setHex(hash(i + 7) > 0.5 ? 0x8a3b26 : 0x6b3a2a));
      // duas janelas na fachada virada para a rua
      E.set(0, -c.lado * Math.PI / 2, 0); Q.setFromEuler(E);
      [-0.8, 0.8].forEach((dz, w) => { M.compose(V(c.x - c.lado * (lx / 2 + 0.02), 1.6, c.z + dz), Q, V(0.9, 0.8, 1)); jan.setMatrixAt(i * 2 + w, M); jan.setColorAt(i * 2 + w, cor.setHex(JANELA)); });
    });
    corpo.instanceColor.needsUpdate = true; telhado.instanceColor.needsUpdate = true;
    BAIRRO.add(corpo, telhado, jan); CASAS = corpo; JANELAS = jan;
    // muros baixos na frente e árvores nas esquinas
    const verde = std(0x234a2a, { roughness: 1 }), tronco = std(0x4a3626);
    RUAS_X.forEach((sx, a) => [-1, 1].forEach(q => { const z = q * 45; [-1, 1].forEach(l => {
      m(new THREE.CylinderGeometry(0.2, 0.25, 2.2, 6), tronco, sx + l * 7, 1.1, z);
      const c = m(new THREE.SphereGeometry(2.1, 10, 8), verde, sx + l * 7, 3.4, z); c.scale.y = 0.85; }); }));
  }
  function postes() {
    const conc = std(0x8d8f93, { roughness: 0.9 }), cruz = std(0x5a5d62, { roughness: 0.7 });
    const poste = (x, z) => { m(new THREE.CylinderGeometry(0.13, 0.2, 8.2, 8), conc, x, 4.1, z); m(new THREE.BoxGeometry(0.12, 0.12, 1.2), cruz, x, CABO_Y + 0.3, z); };
    for (let x = -66; x <= 104; x += 17) poste(x, POSTE_Z);
    CTOS.forEach(c => { for (let z = Math.sign(c.z) * 8; Math.abs(z) <= 44; z += Math.sign(c.z) * 12) poste(c.x, z); });
    M3._cordoalha = vao(V(-66, CABO_Y + 0.25, POSTE_Z), V(104, CABO_Y + 0.25, POSTE_Z), 0, 4);
  }
  function abrigoPop() {
    const P = POP;
    const parede = std(0x9fa3a8, { roughness: 0.85 }), porta = std(0x3a4048, { metalness: 0.4, roughness: 0.4 });
    m(new THREE.BoxGeometry(12, 4.2, 8), parede, P.x, 2.1, P.z);
    m(new THREE.BoxGeometry(12.6, 0.3, 8.6), std(0x6e7176), P.x, 4.35, P.z);
    m(new THREE.BoxGeometry(1.4, 2.4, 0.08), porta, P.x + 2, 1.2, P.z - 4.04);
    m(new THREE.BoxGeometry(0.06, 2.6, 2.4), std(0x2b3036), P.x + 6.03, 2.2, P.z);
    const et = tex(512, 128, (g) => { g.fillStyle = '#0d2236'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#5fd7ff'; g.font = 'bold 64px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.fillText('POP  ·  OLT', 256, 86); });
    m(new THREE.PlaneGeometry(4, 1), bas(0xffffff, { map: et }), P.x - 2, 3.3, P.z - 4.05).rotation.y = Math.PI;
    const luz = glow(0x9fdcff, 3, 0.8); luz.position.set(P.x + 2, 2.9, P.z - 4.3); BAIRRO.add(luz);
    // cerca e antena do provedor
    m(new THREE.CylinderGeometry(0.08, 0.12, 14, 6), std(0xb4b8bd, { metalness: 0.5 }), P.x - 4, 7, P.z + 2.5);
    M3._beacon = glow(VERMELHO, 1.4, 0.8); M3._beacon.position.set(P.x - 4, 14.2, P.z + 2.5); BAIRRO.add(M3._beacon);
  }

  // ---------------------------------------------------------------- fibras: tronco, ramais e drops
  function fibras() {
    // tronco: sai do abrigo, sobe no primeiro poste e segue pela avenida até a CEO
    const pts = [V(POP.x + 6.1, 2.6, POP.z), V(POP.x + 9, 4.5, POP.z - 4), V(-66, CABO_Y, POSTE_Z)];
    for (let x = -66; x < CEO_P.x - 0.5; x += 17) { const b = Math.min(x + 17, CEO_P.x - 0.4); vao(V(x, CABO_Y, POSTE_Z), V(b, CABO_Y, POSTE_Z), 0.35, 4).slice(1).forEach(q => pts.push(q)); }
    pts.push(V(CEO_P.x - 0.38, CEO_P.y, POSTE_Z));
    const matT = std(0x15181c, { emissive: CIANO, emissiveIntensity: 0, roughness: 0.5 });
    TRONCO = tubo(pts, 0.09, matT, BAIRRO, 220);
    TRONCO.userData.L = TRONCO.userData.curva.getLength();
    TRONCO.userData.halo = halo(TRONCO, 0.55);
    // ramais: da CEO pelos postes da avenida e da rua até cada CTO (oito cabos lado a lado)
    RAMAIS = CTOS.map((c, k) => {
      const dy = 0.16 + k * 0.07, y = CABO_Y - dy, p = [V(CEO_P.x + 0.38, CEO_P.y, POSTE_Z), V(CEO_P.x + 1.5, y, POSTE_Z)];
      for (let x = CEO_P.x + 17; x < c.x; x += 17) p.push(V(x, y, POSTE_Z));
      p.push(V(c.x, y, POSTE_Z)); p.push(V(c.x, y - 0.05, POSTE_Z + Math.sign(c.z) * 2));
      for (let z = Math.sign(c.z) * 8; Math.abs(z) < Math.abs(c.z); z += Math.sign(c.z) * 12) p.push(V(c.x, y, z));
      p.push(V(c.x, 6.4, c.z - Math.sign(c.z) * 0.3));
      const o = tubo(p, 0.055, std(0x15181c, { emissive: CIANO, emissiveIntensity: 0, roughness: 0.5 }), BAIRRO, 160);
      o.userData.L = o.userData.curva.getLength(); o.userData.halo = halo(o, 0.32); return o;
    });
    // drops: da CTO até a fachada de cada casa (linha fina com flecha)
    DROPS = CASA_L.map((h, i) => {
      const c = CTOS[h.k], a = V(c.x, 6.0, c.z), b = V(h.x - h.lado * 2.62, 2.7, h.z);
      const curva = new THREE.CatmullRomCurve3(vao(a, b, 0.6, 6));
      const g = new THREE.BufferGeometry().setFromPoints(curva.getPoints(16));
      const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x2a2f36, transparent: true, opacity: 0.9 })); BAIRRO.add(ln);
      return { ln, curva, L: curva.getLength() };
    });
  }
  // brilho em volta do cabo: de longe o tubo de 9 cm some, o halo aditivo (transparente) desenha a árvore acesa
  function halo(o, r) { const h = new THREE.Mesh(new THREE.TubeGeometry(o.userData.curva, 160, r, 6, false), bas(CIANO, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); BAIRRO.add(h); return h; }
  function ceoAerea() {
    const g = new THREE.Group(); g.position.copy(CEO_P); BAIRRO.add(g);
    const corpo = m(new THREE.CylinderGeometry(0.22, 0.22, 0.75, 20), std(0x24272c, { roughness: 0.45 }), 0, 0, 0, g); corpo.rotation.z = Math.PI / 2;
    [-0.38, 0.38].forEach(x => { const t = m(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 20), std(0x34383e), x, 0, 0, g); t.rotation.z = Math.PI / 2; });
    [-0.2, 0.2].forEach(x => m(new THREE.TorusGeometry(0.235, 0.02, 6, 20), std(0x9aa0a6, { metalness: 0.6 }), x, 0, 0, g).rotation.y = Math.PI / 2);
    m(new THREE.BoxGeometry(0.04, 0.5, 0.04), std(0x9aa0a6, { metalness: 0.6 }), 0, 0.42, 0, g);
    const l = glow(CIANO, 1.6, 0); g.add(l);
    return { g, l };
  }
  function ctosNosPostes() {
    M3._ctoLuz = CTOS.map(c => {
      const g = new THREE.Group(); g.position.set(c.x, 6.2, c.z); BAIRRO.add(g);
      m(RB(0.42, 0.55, 0.2, 0.03), std(0x2e3238, { roughness: 0.5 }), 0, 0, 0, g);
      m(new THREE.BoxGeometry(0.44, 0.04, 0.22), std(0x1d2024), 0, -0.29, 0, g);
      const l = glow(CIANO, 1.2, 0); l.position.set(0, 0, 0); g.add(l); return l;
    });
  }

  // ---------------------------------------------------------------- luz percorrendo a árvore
  function pulsos() {
    PULSOS = [];
    for (let i = 0; i < 260; i++) { const s = glow(CIANO, 1.2, 0); s.visible = false; BAIRRO.add(s); PULSOS.push(s); }
    HALO = CASA_L.map(() => null);
  }
  let NP = 0;
  function pulso(p, cor, tam, op) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.scale.set(tam, tam, 1); s.material.opacity = op == null ? 1 : op; }
  // posição de uma frente de luz a s metros da OLT no caminho até a casa h (sem sobrepor sprites no trecho comum)
  function ondaEm(s, cor, tam, alvo) {
    const Lt = TRONCO.userData.L;
    if (s < 0) return;
    if (s < Lt) { pulso(TRONCO.userData.curva.getPointAt(s / Lt), cor, tam * 1.5); return; }
    RAMAIS.forEach((r, k) => {
      const s2 = s - Lt, L2 = r.userData.L;
      if (s2 < L2) { pulso(r.userData.curva.getPointAt(s2 / L2), cor, tam * 1.2); return; }
      for (let j = 0; j < 16; j++) { const h = k * 16 + j, d = DROPS[h], s3 = s2 - L2;
        if (alvo && !alvo(h)) continue;
        if (s3 < d.L) pulso(d.curva.getPointAt(s3 / d.L), cor, tam); }
    });
  }
  // pulso do upload: da casa h até a OLT (s = metros já percorridos a partir da casa)
  function subidaEm(h, s, cor, tam) {
    const d = DROPS[h], r = RAMAIS[CASA_L[h].k], Lt = TRONCO.userData.L, L2 = r.userData.L;
    if (s < 0) return;
    if (s < d.L) return pulso(d.curva.getPointAt(1 - s / d.L), cor, tam);
    if (s < d.L + L2) return pulso(r.userData.curva.getPointAt(1 - (s - d.L) / L2), cor, tam * 1.15);
    if (s < d.L + L2 + Lt) return pulso(TRONCO.userData.curva.getPointAt(1 - (s - d.L - L2) / Lt), cor, tam * 1.3);
  }
  function rotulos() {
    ETQ = {
      olt: etiqueta('OLT · porta PON', '#5fd7ff', 3.0, BAIRRO, 640),
      ceo: etiqueta('CEO · 1:8', '#5fd7ff', 2.0, BAIRRO, 512),
      cto: etiqueta('CTO · 1:16', '#ffb020', 1.6, BAIRRO, 512),
      sua: etiqueta('só abre o que é dela', '#3dff9a', 3.4, BAIRRO, 896),
      // contagem do diagnóstico, presa na frente da câmera (quem assiste sem som lê o tamanho do problema)
      n1: etiqueta('1 cliente · drop e ONU', '#3dff9a', 1, S, 1280),
      n16: etiqueta('16 clientes · splitter da CTO', '#ffb020', 1, S, 1280),
      n128: etiqueta('128 clientes · OLT ou tronco', '#ff4d4d', 1, S, 1280),
    };
    ETQ.olt.position.set(POP.x + 10, 7.2, POP.z - 3); ETQ.ceo.position.set(CEO_P.x, CEO_P.y + 2.0, POSTE_Z);
    const c5 = CTOS[5]; ETQ.cto.position.set(c5.x, 8.0, c5.z);
  }
  const SUA = 3 * 16 + 4, ROGUE = 2 * 16 + 11;     // casa "do cliente" no download e a ONU com defeito

  // ---------------------------------------------------------------- close da OLT (chassi, placas PON, SFP C+)
  function oltClose() {
    const P = OLTG;
    P.add(new THREE.HemisphereLight(0xcfe2ff, 0x10141a, 0.9));
    const k = new THREE.DirectionalLight(0xffffff, 1.6); k.position.set(0.6, 1.2, 1.4); P.add(k);
    const k2 = new THREE.PointLight(0x5fd7ff, 3, 3, 1.5); k2.position.set(-0.5, 0.3, 0.6); P.add(k2);
    m(new THREE.PlaneGeometry(8, 8), std(0x0c1016, { roughness: 1 }), 0, 0, -0.6, P);
    // trilhos do rack 19" e o chassi
    const trilho = std(0x2c3137, { metalness: 0.5, roughness: 0.4 });
    [-0.26, 0.26].forEach(x => { m(new THREE.BoxGeometry(0.04, 2.0, 0.04), trilho, x, 0, -0.02, P);
      for (let i = 0; i < 40; i++) m(new THREE.BoxGeometry(0.012, 0.008, 0.002), std(0x0a0c0f), x, -0.98 + i * 0.05, 0.001, P); });
    m(RB(0.48, 0.36, 0.3, 0.008), std(0x3e444c, { metalness: 0.45, roughness: 0.35 }), 0, 0, -0.16, P);
    const et = tex(512, 64, (g) => { g.fillStyle = '#23272d'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#d7dde5'; g.font = 'bold 34px "DejaVu Sans", sans-serif'; g.fillText('OLT GPON', 14, 44); g.fillStyle = '#3dff9a'; g.fillText('● RUN', 380, 44); });
    m(new THREE.PlaneGeometry(0.44, 0.04), bas(0xffffff, { map: et }), 0, 0.155, 0.0015, P);
    // duas placas PON de 16 portas, cada porta com um SFP C+ e LED
    const portas = [], cordoes = [];
    [0.07, -0.04].forEach((y, pl) => {
      m(new THREE.BoxGeometry(0.44, 0.09, 0.006), std(0x2b3036, { metalness: 0.3 }), 0, y, 0.001, P);
      const lb = tex(256, 32, (g) => { g.fillStyle = '#2b3036'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#9aa7b6'; g.font = 'bold 20px "DejaVu Sans Mono", monospace'; g.fillText('PON ' + (pl + 1) + '  16P C+', 6, 23); });
      m(new THREE.PlaneGeometry(0.12, 0.015), bas(0xffffff, { map: lb }), -0.15, y + 0.035, 0.0045, P);
      for (let i = 0; i < 16; i++) {
        const yy = y - 0.008;
        const xx = -0.205 + i * 0.0262;
        m(new THREE.BoxGeometry(0.0145, 0.0125, 0.012), std(0x0d0f12), xx, yy, 0.006, P);
        const sfp = m(new THREE.BoxGeometry(0.0135, 0.0115, 0.03), std(0xb7bcc3, { metalness: 0.7, roughness: 0.3 }), xx, yy, 0.016, P);
        const alca = m(new THREE.BoxGeometry(0.004, 0.012, 0.004), std(0x2f6fe0), xx + 0.0045, yy, 0.032, P);
        const led = m(new THREE.BoxGeometry(0.004, 0.003, 0.002), bas(VERDE, { toneMapped: false }), xx, yy + 0.016, 0.006, P);
        portas.push({ led, xx, yy, pl, i, sfp, alca });
        // cordão amarelo saindo do SFP e descendo para a calha (só em parte das portas)
        if ((i + pl) % 3 !== 2) cordoes.push(tubo([V(xx, yy, 0.03), V(xx, yy - 0.002, 0.07), V(xx * 0.8, -0.16 - pl * 0.02, 0.12), V(xx * 0.5, -0.5, 0.1)], 0.0018, std(AMARELO), P, 20));
      }
    });
    // a porta-raiz: PON 1, porta 6 — cordão aceso
    const raiz = portas[5];
    const cr = tubo([V(raiz.xx, raiz.yy, 0.03), V(raiz.xx, raiz.yy - 0.002, 0.075), V(raiz.xx + 0.03, -0.12, 0.14), V(0.06, -0.5, 0.16)], 0.0021, std(AMARELO, { emissive: 0x9ff6ff, emissiveIntensity: 0 }), P, 30);
    const lp = glow(0x9ff6ff, 0.03, 0); P.add(lp);
    const etR = etiqueta('onde a PON começa', '#3dff9a', 0.01, P, 640); etR.position.set(raiz.xx + 0.03, raiz.yy - 0.018, 0.05);
    const etS = etiqueta('SFP classe C+', '#5fd7ff', 0.009, P, 640); etS.position.set(raiz.xx + 0.03, raiz.yy - 0.031, 0.05);
    return { portas, raiz, cr, lp, etR, etS };
  }

  // ---------------------------------------------------------------- close da CTO aberta no poste (splitter 1:16)
  function ctoAberta() {
    const P = CTOG;
    P.add(new THREE.HemisphereLight(0x8fa8d8, 0x101216, 0.8));
    const k = new THREE.SpotLight(0xfff2dc, 14, 6, 0.6, 0.5, 1.3); k.position.set(0.8, 1.6, 1.6); k.target.position.set(0, 0, 0); P.add(k, k.target);
    const fundo = tex(16, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#081226'); r.addColorStop(1, '#16223c'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
    m(new THREE.PlaneGeometry(14, 10), bas(0xffffff, { map: fundo }), 0, 0, -3, P);
    // poste (concreto) e a CTO presa com cinta
    m(new THREE.CylinderGeometry(0.17, 0.18, 6, 16), std(0x8d8f93, { roughness: 0.9 }), 0, 0, -0.32, P);
    [0.18, -0.18].forEach(y => m(new THREE.TorusGeometry(0.18, 0.012, 6, 24), std(0x9aa0a6, { metalness: 0.7 }), 0, y, -0.32, P).rotation.x = Math.PI / 2);
    const caixa = std(0x2e3238, { roughness: 0.5 });
    m(new THREE.BoxGeometry(0.42, 0.55, 0.02), caixa, 0, 0, -0.1, P);                      // fundo
    [[-0.2, 0], [0.2, 0]].forEach(([x]) => m(new THREE.BoxGeometry(0.02, 0.55, 0.13), caixa, x, 0, -0.025, P));
    [0.265, -0.265].forEach(y => m(new THREE.BoxGeometry(0.38, 0.02, 0.13), caixa, 0, y, -0.025, P));   // entre as laterais: quinas sem face sobreposta
    const tampa = new THREE.Group(); tampa.position.set(-0.21, 0, 0.04); P.add(tampa);
    m(new THREE.BoxGeometry(0.42, 0.55, 0.02), caixa, 0.21, 0, 0, tampa);
    // splitter 1:16 (caixinha branca) com a entrada e 16 saídas para os adaptadores verdes
    m(RB(0.12, 0.05, 0.018, 0.004), std(0xeeeeee, { roughness: 0.4 }), 0, 0.14, -0.07, P);
    tubo([V(0, 0.4, -0.05), V(0, 0.28, -0.06), V(0, 0.165, -0.07)], 0.003, std(0x1d2026, { emissive: CIANO, emissiveIntensity: 0.8 }), P, 16);
    const saidas = [];
    for (let i = 0; i < 16; i++) { const x = -0.165 + (i % 8) * 0.047, y = i < 8 ? -0.05 : -0.14;
      m(new THREE.BoxGeometry(0.03, 0.04, 0.03), std(0x1f9e4f, { roughness: 0.35 }), x, y, -0.07, P);
      saidas.push(tubo([V(-0.05 + i * 0.0067, 0.115, -0.07), V(-0.05 + i * 0.0067, 0.07, -0.072), V(x, y + 0.04, -0.07), V(x, y + 0.02, -0.07)], 0.0014, std(AMARELO, { emissive: CIANO, emissiveIntensity: 0 }), P, 16)); }
    const etV = etiqueta('splitter: só vidro', '#3dff9a', 0.03, P, 768); etV.position.set(0, -0.235, 0.03);
    const et0 = etiqueta('sem energia: 0 W', '#ffb020', 0.028, P, 640); et0.position.set(0.0, -0.29, 0.03);
    return { tampa, saidas, etV, et0 };
  }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const ALTO = { pos: V(-40, 70, 95), alvo: V(30, 0, 0) };
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': {   // o bairro inteiro aceso; a câmera desce pela árvore até o abrigo do POP
        return mistura({ pos: V(60, 95, 110), alvo: V(35, 0, 0) }, { pos: V(POP.x + 24, 16, POP.z + 26), alvo: V(POP.x + 2, 3, POP.z - 2) }, s); }
      case 'olt': {      // close do chassi: corre pelas portas e para na porta-raiz
        const r = OLTP.raiz;
        return mistura({ pos: V(0.22, 0.1, 0.5).add(OLT_V), alvo: V(0.0, 0.0, 0).add(OLT_V) }, { pos: V(r.xx + 0.09, r.yy - 0.03, 0.22).add(OLT_V), alvo: V(r.xx + 0.03, r.yy - 0.02, 0.02).add(OLT_V) }, s); }
      case 'arvore': {   // acompanha a luz: POP → CEO → rua das CTOs
        const k1 = ease(clamp(lt / (d * 0.5))), k2 = ease(clamp((lt - d * 0.45) / (d * 0.55)));
        const a = mistura({ pos: V(POP.x + 10, 22, 28), alvo: V(-40, CABO_Y, POSTE_Z) }, { pos: V(-12, 20, 26), alvo: V(CEO_P.x, CABO_Y - 1, POSTE_Z) }, k1);
        return mistura(a, { pos: V(5, 48, 60), alvo: V(55, 0, 0) }, k2); }
      case 'conta': {    // a CEO aérea de perto, os oito ramais saindo
        const a = -0.5 + 0.7 * s;
        return { pos: V(CEO_P.x + 6 * Math.sin(a), CEO_P.y + 1.8, POSTE_Z + 6 * Math.cos(a)), alvo: V(CEO_P.x + 1.2, CEO_P.y - 0.2, POSTE_Z) }; }
      case 'passiva': {  // close da CTO aberta no poste
        const k = ease(clamp(lt / (d * 0.6)));
        return mistura({ pos: V(0.7, 0.3, 1.4).add(CTO_V), alvo: V(0, 0.0, -0.05).add(CTO_V) }, { pos: V(0.25, 0.08, 0.85).add(CTO_V), alvo: V(0, 0.0, -0.07).add(CTO_V) }, k); }
      case 'download': { const a = s; return { pos: V(10 + 20 * a, 52, 70 - 6 * a), alvo: V(40, 0, 0) }; }
      case 'upload': { const a = s; return { pos: V(118 - 14 * a, 40, 52), alvo: V(48, 0, -2) }; }
      case 'banda': { const a = s; return { pos: V(-50 + 14 * a, 20, 30), alvo: V(-30 + 8 * a, CABO_Y, POSTE_Z) }; }
      case 'onu_rogue': { const h = CASA_L[ROGUE], k = ease(clamp(lt / (d * 0.55))), k2 = ease(clamp((lt - d * 0.55) / (d * 0.45)));
        const a = mistura({ pos: V(h.x + 16, 14, h.z + 18), alvo: V(h.x, 2, h.z) }, { pos: V(h.x + 10, 30, h.z + 46), alvo: V(h.x - 10, 2, h.z) }, k);
        return mistura(a, { pos: V(30, 64, 96), alvo: V(28, 0, 0) }, k2); }
      case 'diagnostico': { const a = s; return { pos: V(58 + 30 * Math.sin(-0.4 + 0.5 * a), 58, 30 + 50 * Math.cos(-0.4 + 0.5 * a)), alvo: V(30, 0, -4) }; }
      case 'alcance': { return mistura({ pos: V(20, 60, 80), alvo: V(15, 0, 0) }, { pos: V(10, 150, 120), alvo: V(10, 0, -10) }, s); }
      case 'resumo': { const a = -0.3 + 0.6 * s; return { pos: V(15 + 110 * Math.sin(a), 75, 110 * Math.cos(a)), alvo: V(15, 0, 0) }; }
      case 'proximo_ep': { // de volta ao POP: a câmera baixa até a porta do abrigo
        return mistura(ALTO, { pos: V(POP.x - 14, 14, POP.z - 26), alvo: V(POP.x + 30, 2, POP.z - 6) }, s); }
      default: return ALTO;
    }
  }

  // ---------------------------------------------------------------- render
  const cJ = new THREE.Color();
  function janelas(f) { for (let i = 0; i < CASA_L.length; i++) { const c = f(i); JANELAS.setColorAt(i * 2, c); JANELAS.setColorAt(i * 2 + 1, c); } JANELAS.instanceColor.needsUpdate = true; }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const naOlt = id === 'olt', naCto = id === 'passiva';
    BAIRRO.visible = !naOlt && !naCto; OLTG.visible = naOlt; CTOG.visible = naCto;
    S.fog.density = naOlt || naCto ? 0 : 0.0035;
    NP = 0; PULSOS.forEach(p => { p.visible = false; });
    Object.values(ETQ).forEach(e => { e.material.opacity = 0; });
    // quanto da árvore está aceso (0..1 em cada nível): no "arvore" acende no tempo da fala
    let acT = 1, acR = 1, acD = 1;
    if (id === 'arvore') { acT = clamp((lt - quando(seg, 'fibra') + 0.2) / 1.2); acR = clamp((lt - quando(seg, 'ramos') + 0.3) / 1.0); acD = clamp((lt - quando(seg, 'casas') + 0.3) / 1.0); }
    let corArv = CIANO;
    // ONU com defeito: grita sem parar; quando a fala diz "derrubar", a PON inteira (a porta) apaga
    let tQueda = 1e9;
    if (id === 'onu_rogue') { tQueda = quando(seg, 'derrubar'); if (lt > tQueda) { corArv = VERMELHO; } }
    TRONCO.material.emissive.setHex(corArv); TRONCO.material.emissiveIntensity = 1.4 * acT * (id === 'onu_rogue' && lt > tQueda ? 0.5 + 0.5 * Math.abs(Math.sin(t * 9)) : 1);
    RAMAIS.forEach(r => { r.material.emissive.setHex(corArv); r.material.emissiveIntensity = 1.2 * acR * (id === 'onu_rogue' && lt > tQueda ? 0.5 : 1);
      r.userData.halo.material.color.setHex(corArv); r.userData.halo.material.opacity = 0.16 * acR; });
    TRONCO.userData.halo.material.color.setHex(corArv); TRONCO.userData.halo.material.opacity = 0.22 * acT;
    DROPS.forEach(dr => { dr.ln.material.color.setHex(acD > 0.5 ? (corArv === VERMELHO ? 0x6a1a1a : 0x1f6f86) : 0x2a2f36); });
    CEO_M.l.material.opacity = 0.8 * acR; CEO_M.l.material.color.setHex(corArv);
    M3._ctoLuz.forEach(l => { l.material.opacity = 0.7 * acD; l.material.color.setHex(corArv); });
    M3._beacon.material.opacity = 0.4 + 0.5 * (Math.sin(t * 3) > 0 ? 1 : 0);
    // janelas: acesas; diagnóstico e ONU com defeito mudam por casa
    const fase = id === 'diagnostico' ? (lt > quando(seg, 'toda') ? 3 : lt > quando(seg, 'inteira') ? 2 : lt > quando(seg, 'olhe') ? 1 : 0) : 0;
    janelas(i => {
      const h = CASA_L[i];
      if (id === 'onu_rogue') { if (i === ROGUE) return cJ.setHex(VERMELHO); return cJ.setHex(lt > tQueda ? 0x241a14 : JANELA); }
      if (id === 'diagnostico') {
        const cai = fase === 1 ? i === SUA : fase === 2 ? h.k === CASA_L[SUA].k : fase === 3;
        return cJ.setHex(cai ? (Math.sin(t * 8) > 0 ? 0xff4040 : 0x3a1010) : JANELA); }
      if (id === 'download' && i === SUA) return cJ.setHex(0x3dff9a);
      if (id === 'upload') { const vez = Math.floor(t / 0.11) % 128; return cJ.setHex(i === vez ? LARANJA : JANELA); }
      return cJ.setHex(id === 'arvore' && acD < 0.5 ? 0x8a7350 : JANELA);
    });
    // fluxos de luz
    const L0 = TRONCO.userData.L;
    if (['gancho', 'arvore', 'download', 'banda', 'resumo', 'conta', 'alcance'].includes(id)) {
      const per = id === 'download' ? 0.75 : 1.1, cor = CIANO;
      for (let w = 0; w < 4; w++) { const s = ((t / per) % 1 + w) * per * VEL; if (id === 'arvore' && s > (L0 * acT + 200 * acR + 20 * acD)) continue; ondaEm(s, cor, id === 'download' ? 1.3 : 1.0); }
    }
    if (['upload', 'banda', 'resumo'].includes(id)) {
      const slot = 0.11, n = Math.floor(t / slot);
      for (let q = 0; q < 26; q++) { const k = n - q; if (k < 0) break; const h = ((k % 128) + 128) % 128; const s = (t - k * slot) * VEL; subidaEm(h, s, LARANJA, id === 'upload' ? 1.1 : 0.8); }
    }
    if (id === 'onu_rogue') {
      // as vezes normais e a ONU defeituosa falando o tempo todo por cima
      const slot = 0.11, n = Math.floor(t / slot);
      for (let q = 0; q < 26; q++) { const k = n - q; if (k < 0) break; const h = ((k % 128) + 128) % 128; if (lt < tQueda) subidaEm(h, (t - k * slot) * VEL, LARANJA, 0.9); }
      for (let q = 0; q < 40; q++) subidaEm(ROGUE, ((t * 18) % 1 + q) / 18 * VEL, VERMELHO, 1.1);
    }
    // rótulos por cena
    const ap = (e, t0) => { e.material.opacity = clamp((lt - t0) / 0.5); };
    if (id === 'gancho') ap(ETQ.olt, d * 0.55);
    // cenas de diagrama (arvore, conta): o painel 2D já nomeia OLT/CEO/CTO; rótulo 3D aparecia cortado atrás dele
    if (id === 'download') { const h = CASA_L[SUA]; ETQ.sua.position.set(h.x, 8.5, h.z); ap(ETQ.sua, quando(seg, 'abre')); }
    const contador = id === 'diagnostico' && fase ? [ETQ.n1, ETQ.n16, ETQ.n128][fase - 1] : null;
    if (contador) contador.material.opacity = 1;
    // close da OLT: LEDs piscando e o pulso no cordão da porta-raiz
    if (naOlt) {
      OLTP.portas.forEach((p, i) => { p.led.material.color.setHex(Math.floor(t * 4 + hash(i) * 9) % 6 ? VERDE : 0x0f3a1f); });
      const kr = clamp((lt - d * 0.45) / 0.6); OLTP.cr.material.emissiveIntensity = 0.9 * kr;
      OLTP.lp.material.opacity = kr; OLTP.lp.position.copy(OLTP.cr.userData.curva.getPointAt((t * 0.6) % 1)).add(V(0, 0, 0));
      OLTP.etR.material.opacity = clamp((lt - d * 0.55) / 0.5); OLTP.etS.material.opacity = clamp((lt - d * 0.7) / 0.5);
      OLTP.raiz.led.material.color.setHex(Math.sin(t * 12) > 0 ? VERDE : 0x0f3a1f);
    }
    // close da CTO: tampa abrindo, luz chegando no splitter e se dividindo nas 16 saídas
    if (naCto) {
      CTOP.tampa.rotation.y = -1.9 * ease(clamp(lt / 1.2));
      const kv = clamp((lt - 1.0) / 0.8);
      CTOP.saidas.forEach((s, i) => { s.material.emissiveIntensity = kv * (0.6 + 0.3 * Math.sin(t * 6 + i)); });
      CTOP.etV.material.opacity = clamp((lt - quando(seg, 'vidro') + 0.2) / 0.5); CTOP.et0.material.opacity = clamp((lt - quando(seg, 'tomada') + 0.2) / 0.5);
    }
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    if (contador) {   // 4,5% da altura da tela, a 8% acima do centro (abaixo do título, longe da legenda)
      C.updateMatrixWorld(); const dist = 10, hv = 2 * dist * Math.tan(C.fov * Math.PI / 360);
      contador.position.copy(C.localToWorld(V(0, 0.08 * hv, -dist))); contador.scale.set(0.045 * hv * 10, 0.045 * hv, 1);
    }
    R.render(S, C);
  };
  function s01(lt, d) { return ease(clamp(lt / d)); }
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes10 = M3;
})();
