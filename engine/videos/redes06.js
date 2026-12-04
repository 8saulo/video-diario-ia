/* Cena própria do episódio #06 da série "Redes na Prática" (medindo com power meter) — refeita em 02/12.
   Um bairro inteiro feito em código (Three.js), no fim de tarde: ruas com asfalto, calçadas e meio-fio, casas com
   telhado de cerâmica, muros e portões, árvores, postes de concreto com cordoalha, cabos e a CTO com a reserva de
   cabo enrolada. Um técnico articulado (esqueleto com quadril, tronco, pescoço, braços, cotovelos, mãos, joelhos e pés,
   capacete, colete refletivo e cinto de ferramentas) carrega UM único power meter por todo o vídeo: chega de van,
   entra na casa do cliente, troca o comprimento de onda, inspeciona e limpa o conector, tira o cordão da ONU e mede,
   sai para a rua, encosta na escada do poste, sobe e mede na porta da CTO; no fim liga o power meter PON no meio do
   caminho e as rajadas do upload sobem pelo drop. A câmera nunca para: cada cena é um plano com movimento próprio
   (drone, travelling, grua, close que empurra).
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio aleatório: o bairro é sorteado por hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, ACC, ACC2;
  let TEC, MED, SCOPE, PONM, CORDAO = null;
  const VERDE = 0x2fae5b, PRETO = 0x17191d, AMARELO = 0xf2c230;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const suave = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || S).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tuboVivo(mat, pai, r, seg) {
    const o = m(new THREE.BufferGeometry(), mat, 0, 0, 0, pai);
    o.userData.refaz = (pts) => { const c = new THREE.CatmullRomCurve3(pts); o.geometry.dispose(); o.geometry = new THREE.TubeGeometry(c, seg || 48, r, 8, false); o.userData.curva = c; return c; };
    return o;
  }
  function tubo(pts, r, mat, pai, seg) { const o = tuboVivo(mat, pai, r, seg); o.userData.refaz(pts); return o; }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }
  // catenária entre dois pontos (cabo pendurado)
  function caten(a, b, flecha, n) { const p = []; n = n || 10; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= flecha * 4 * u * (1 - u); p.push(q); } return p; }

  // ---------------------------------------------------------------- mapa do bairro (metros)
  const POSTE = V(6, 0, -5.2);           // poste da CTO, na calçada em frente à casa do cliente
  const CTO_P = V(6, 5.4, -4.98);         // frente da CTO
  const ESC_B = V(6, 0, -3.75), ESC_T = V(6, 5.9, -5.02);  // escada: pé na calçada, topo encostado no poste
  const RACK = V(4.04, 0.56, -10.0);      // tampo do rack da sala (encostado na parede direita)
  const ROSETA = V(4.31, 1.0, -9.35);
  const TEC_SALA = V(3.0, 0, -10.0);      // onde o técnico fica na sala, olhando para +x
  const VAN = V(-8.5, 0, -2.0);

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['chegada', 'sala', 'lambda', 'limpeza', 'encaixe', 'leitura', 'rua', 'pon', 'bairro', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    ACC = new THREE.Color(st.theme.accent || '#19c3ff'); ACC2 = new THREE.Color(st.theme.accent2 || '#3dff9a');
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.fog = new THREE.Fog(0x8a7f86, 45, 150);
    ceu(); luzes();
    ruas(); bairro(); casaCliente(); postes(); van();
    TEC = tecnico(); MED = powerMeter(); SCOPE = inspetor(); PONM = powerMeterPon(); escada(); pulsos();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 400);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.12, W, H);
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- céu de fim de tarde e luzes
  function ceu() {
    const t = tex(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#0a1630'); gr.addColorStop(0.32, '#1f3766'); gr.addColorStop(0.47, '#6d6a8e'); gr.addColorStop(0.5, '#e79a63'); gr.addColorStop(0.53, '#7a6a6c'); gr.addColorStop(1, '#3b3a40');
      g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    m(new THREE.SphereGeometry(300, 32, 16), bas(0xffffff, { map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
    const sol = glow(0xffb070, 70, 0.9); sol.material.fog = false; sol.position.set(-210, 26, -150); S.add(sol);
    // silhueta da cidade ao longe (prédios com janelas acesas)
    const jan = tex(64, 128, (g, w, h) => { g.fillStyle = '#1b2233'; g.fillRect(0, 0, w, h); for (let y = 6; y < h; y += 10) for (let x = 4; x < w; x += 10) { const k = hash(x * 7 + y * 13); g.fillStyle = k > 0.62 ? '#ffd38a' : k > 0.45 ? '#3a4258' : '#242b3d'; g.fillRect(x, y, 5, 6); } });
    const mat = std(0xffffff, { map: jan, emissive: 0xffffff, emissiveMap: jan, emissiveIntensity: 0.55, roughness: 1 });
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI * 0.95 + i * 0.045 + hash(i) * 0.02, rr = 150 + hash(i + 9) * 40, hh = 10 + hash(i + 3) * 34, ww = 6 + hash(i + 5) * 10;
      const p = m(new THREE.BoxGeometry(ww, hh, ww), mat, Math.cos(a) * rr, hh / 2 - 1, Math.sin(a) * rr);
      p.rotation.y = -a;
    }
  }
  function luzes() {
    S.add(new THREE.HemisphereLight(0x9fb4e8, 0x4a3a30, 0.75));
    const sol = new THREE.DirectionalLight(0xffc48a, 2.6); sol.position.set(-42, 22, 18); sol.target.position.set(2, 0, -6);
    sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    const sc = sol.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 20; sc.bottom = -20; sc.near = 5; sc.far = 110;
    S.add(sol, sol.target);
    const pre = new THREE.DirectionalLight(0x8fa6ff, 0.35); pre.position.set(30, 18, 30); S.add(pre);   // preenchimento frio
    const lus = new THREE.PointLight(0xffd7a0, 6, 7, 1.6); lus.position.set(1.8, 2.7, -10.2); S.add(lus);  // lustre da sala
    const tv = new THREE.PointLight(0x9ccaff, 1.2, 3, 2); tv.position.set(3.4, 1.4, -10.0); S.add(tv);
  }

  // ---------------------------------------------------------------- ruas, calçadas, meio-fio
  function ruas() {
    const asf = tex(512, 512, (g, w, h) => { g.fillStyle = '#3a3c40'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const k = hash(i * 3.1); g.fillStyle = k > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; g.fillRect(hash(i) * w, hash(i + 7) * h, 2, 2); }
      g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(hash(i + 40) * w, hash(i + 50) * h, 30 + 40 * hash(i), 10, hash(i + 60) * 3, 0, 7); g.fill(); } }, [20, 2]);
    const rua = m(new THREE.PlaneGeometry(200, 7), std(0xffffff, { map: asf, roughness: 0.92 }), 0, 0, 0); rua.rotation.x = -Math.PI / 2; rua.receiveShadow = true;
    const rua2 = m(new THREE.PlaneGeometry(7, 120), std(0xffffff, { map: asf, roughness: 0.92 }), -30, 0.001, 0); rua2.rotation.x = -Math.PI / 2; rua2.receiveShadow = true;
    for (let x = -96; x < 100; x += 6) { if (Math.abs(x + 30) < 5) continue; const f = m(new THREE.PlaneGeometry(2.6, 0.14), bas(0xe8c23a), x, 0.004, 0); f.rotation.x = -Math.PI / 2; }
    const calc = tex(256, 256, (g, w, h) => { g.fillStyle = '#9b958c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 3; for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
      for (let i = 0; i < 2500; i++) { g.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.07)'; g.fillRect(hash(i + 3) * w, hash(i + 5) * h, 2, 2); } }, [100, 1.2]);
    const grama = tex(256, 256, (g, w, h) => { g.fillStyle = '#4d6a35'; g.fillRect(0, 0, w, h); for (let i = 0; i < 7000; i++) { const k = hash(i * 1.3); g.fillStyle = k > 0.6 ? '#6b8a45' : k > 0.3 ? '#3f5a2b' : '#58773c'; g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2, 3); } }, [40, 40]);
    [-1, 1].forEach(sd => {
      const c = m(new THREE.BoxGeometry(200, 0.16, 2.4), std(0xffffff, { map: calc, roughness: 0.95 }), 0, 0.08, sd * 4.7); c.receiveShadow = true;
      m(new THREE.BoxGeometry(200, 0.18, 0.14), std(0xc9c4ba, { roughness: 0.8 }), 0, 0.09, sd * 3.5);    // meio-fio
    });
    const chao = m(new THREE.PlaneGeometry(260, 260), std(0xffffff, { map: grama, roughness: 1 }), 0, -0.01, 0); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true;
  }

  // ---------------------------------------------------------------- casas do bairro (sorteio por hash)
  const PAREDES = [0xe9d8b4, 0xc9dccf, 0xe7c6b0, 0xd7d2e6, 0xf0e6cf, 0xb9cfe0, 0xe5b98f, 0xd9e2c3];
  let TELHA_T = null;
  function telha() {
    if (TELHA_T) return TELHA_T;
    TELHA_T = tex(256, 256, (g, w, h) => { g.fillStyle = '#9c4a2f'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y + 13, w, 3); for (let x = (y / 16) % 2 ? 0 : 10; x < w; x += 20) { g.fillStyle = hash(x + y) > 0.5 ? 'rgba(255,180,140,.12)' : 'rgba(40,10,0,.12)'; g.fillRect(x, y, 18, 13); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 18, y, 2, 13); } } }, [3, 3]);
    return TELHA_T;
  }
  function telhado(pai, w, d, h, y0, mat) {
    // telhado de duas águas: prisma triangular (cumeeira ao longo de x) com beiral
    const sh = new THREE.Shape(); sh.moveTo(-d / 2 - 0.45, 0); sh.lineTo(0, h); sh.lineTo(d / 2 + 0.45, 0); sh.lineTo(-d / 2 - 0.45, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: w + 0.7, bevelEnabled: false }); g.translate(0, 0, -(w + 0.7) / 2); g.rotateY(Math.PI / 2);
    return m(g, mat, 0, y0, 0, pai);
  }
  function janela(pai, x, y, z, w, h, rotY, acesa) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY || 0; pai.add(g);
    m(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.08), std(0xf2f0ea, { roughness: 0.5 }), 0, 0, 0.02, g);
    m(new THREE.PlaneGeometry(w, h), std(acesa ? 0xffd9a0 : 0x2a3a4e, { emissive: acesa ? 0xffb860 : 0x000000, emissiveIntensity: acesa ? 0.9 : 0, roughness: 0.1, metalness: 0.3 }), 0, 0, 0.07, g);
    m(new THREE.BoxGeometry(0.05, h, 0.05), std(0xf2f0ea), 0, 0, 0.08, g);
    m(new THREE.BoxGeometry(w + 0.3, 0.06, 0.18), std(0xd8d4cc), 0, -h / 2 - 0.1, 0.06, g);   // peitoril
    return g;
  }
  function arvore(x, z, s) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); S.add(g);
    m(new THREE.CylinderGeometry(0.12, 0.18, 2.2, 8), std(0x5a4030, { roughness: 1 }), 0, 1.1, 0, g);
    const f1 = std(0x3f6b30, { roughness: 0.95, flatShading: true }), f2 = std(0x4f7d3a, { roughness: 0.95, flatShading: true });
    [[0, 2.7, 0, 1.2], [0.6, 2.4, 0.2, 0.85], [-0.5, 2.5, -0.3, 0.9], [0.1, 3.3, -0.2, 0.8]].forEach(([a, b, c, r], i) => {
      const f = m(new THREE.IcosahedronGeometry(r, 1), i % 2 ? f2 : f1, a, b, c, g); f.rotation.set(i, i * 2, 0); });
    return sombra(g);
  }
  function casaGen(x, lado, k) {
    // lado = -1 (norte, frente para +z) ou 1 (sul, frente para -z)
    const w = 7 + hash(k) * 3, d = 7.5 + hash(k + 1) * 2, h = 2.9 + (hash(k + 2) > 0.8 ? 2.8 : 0);
    const g = new THREE.Group(); g.position.set(x, 0, lado * (8 + d / 2)); g.rotation.y = lado < 0 ? 0 : Math.PI; S.add(g);
    const cor = PAREDES[Math.floor(hash(k + 3) * PAREDES.length)];
    m(new THREE.BoxGeometry(w, h, d), std(cor, { roughness: 0.9 }), 0, h / 2, 0, g);
    m(new THREE.BoxGeometry(w + 0.06, 0.35, d + 0.06), std(0x6b6660, { roughness: 1 }), 0, 0.17, 0, g);   // rodapé
    telhado(g, w, d, 1.5, h, std(0xffffff, { map: telha(), roughness: 0.8 }));
    janela(g, -w * 0.22, 1.55, d / 2, 1.3, 1.1, 0, hash(k + 4) > 0.45);
    if (h > 4) { janela(g, -w * 0.22, 4.3, d / 2, 1.3, 1.0, 0, hash(k + 5) > 0.5); janela(g, w * 0.22, 4.3, d / 2, 1.3, 1.0, 0, false); }
    m(new THREE.BoxGeometry(1.0, 2.1, 0.1), std(0x6b4a33, { roughness: 0.7 }), w * 0.22, 1.05, d / 2 + 0.02, g);     // porta
    // muro com portão
    const muroZ = d / 2 + 2.05;
    m(new THREE.BoxGeometry(12 - 2.2, 1.6, 0.16), std(0xd9d4c9, { roughness: 0.95 }), 1.1, 0.8, muroZ, g);
    const portao = new THREE.Group(); portao.position.set(-6 + 1.1, 0, muroZ); g.add(portao);
    const ferro = std(0x2a2c30, { metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 9; i++) m(new THREE.BoxGeometry(0.035, 1.6, 0.035), ferro, -0.95 + i * 0.24, 0.85, 0, portao);
    [0.1, 1.55].forEach(yy => m(new THREE.BoxGeometry(2.1, 0.06, 0.05), ferro, 0, yy, 0, portao));
    return sombra(g, true);
  }
  function bairro() {
    let k = 1;
    for (let x = -84; x <= 84; x += 12) {
      [-1, 1].forEach(lado => {
        if (lado < 0 && Math.abs(x) < 7) return;          // lote do cliente
        if (Math.abs(x + 30) < 8) return;                 // rua transversal
        casaGen(x, lado, k++ * 11);
        if (hash(k * 3) > 0.45) arvore(x + 4.5, lado * 4.9, 0.9 + hash(k) * 0.5);
      });
    }
    for (let z = -60; z <= 60; z += 13) { if (Math.abs(z) < 8) continue; [-1, 1].forEach(sd => { if (hash(z * sd + 5) > 0.5) arvore(-30 + sd * 5.5, z, 1 + hash(z) * 0.4); }); }
  }

  // ---------------------------------------------------------------- casa do cliente (com sala mobiliada por dentro)
  let DROP_EXT, PATCH_ONU, ONU_LED;
  function casaCliente() {
    const g = new THREE.Group(); S.add(g);
    const parede = std(0xe3d3b0, { roughness: 0.9 }), dentro = std(0x5d6b66, { roughness: 0.95 });
    const W2 = 4.5, Z0 = -8, Z1 = -16, H0 = 3.0, E = 0.15;
    function parede2(x, z, w, d) { const o = m(new THREE.BoxGeometry(w, H0, d), parede, x, H0 / 2, z, g); o.castShadow = true; o.receiveShadow = true; return o; }
    parede2(-W2 + E / 2, (Z0 + Z1) / 2, E, Z0 - Z1);                 // esquerda
    parede2(W2 - E / 2, (Z0 + Z1) / 2, E, Z0 - Z1);                  // direita (o drop entra por ela)
    parede2(0, Z1 + E / 2, 2 * W2, E);                                // fundos
    // frente: pedaços em volta da porta (x -1.5) e da janela da sala (x 2.2)
    m(new THREE.BoxGeometry(2.4, H0, E), parede, -3.3, H0 / 2, Z0 - E / 2, g).castShadow = true;
    m(new THREE.BoxGeometry(1.7, H0, E), parede, 0.0, H0 / 2, Z0 - E / 2, g).castShadow = true;
    m(new THREE.BoxGeometry(0.75, H0, E), parede, 4.1, H0 / 2, Z0 - E / 2, g).castShadow = true;
    m(new THREE.BoxGeometry(1.3, 0.85, E), parede, -1.5, H0 - 0.42, Z0 - E / 2, g);
    m(new THREE.BoxGeometry(1.9, 1.0, E), parede, 2.2, 0.5, Z0 - E / 2, g); m(new THREE.BoxGeometry(1.9, 0.6, E), parede, 2.2, H0 - 0.3, Z0 - E / 2, g);
    janela(g, 2.2, 1.7, Z0, 1.75, 1.25, 0, true);
    const porta = m(new THREE.BoxGeometry(1.0, 2.12, 0.06), std(0x5d3e2a, { roughness: 0.6 }), -1.0, 1.06, Z0 - 0.05, g); porta.rotation.y = -1.2;  // porta aberta
    // revestimento interno escuro (deixa os títulos legíveis nos planos de dentro)
    m(new THREE.PlaneGeometry(Z0 - Z1 - 0.3, H0), dentro, W2 - E - 0.001, H0 / 2, (Z0 + Z1) / 2, g).rotation.y = -Math.PI / 2;
    m(new THREE.PlaneGeometry(2 * W2 - 0.3, H0), dentro, 0, H0 / 2, Z1 + E + 0.001, g);
    m(new THREE.PlaneGeometry(Z0 - Z1 - 0.3, H0), dentro, -W2 + E + 0.001, H0 / 2, (Z0 + Z1) / 2, g).rotation.y = Math.PI / 2;
    const fr = m(new THREE.PlaneGeometry(2 * W2 - 0.3, H0), dentro, 0, H0 / 2, Z0 - E - 0.001, g); fr.rotation.y = Math.PI; fr.visible = false;
    // piso de madeira, teto, rodapé
    const piso = tex(512, 512, (c, w, h) => { for (let i = 0; i < 16; i++) { c.fillStyle = `hsl(28, ${38 + hash(i) * 10}%, ${30 + hash(i + 4) * 9}%)`; c.fillRect(0, i * 32, w, 32); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, i * 32 + 30, w, 2); c.fillRect(((i * 197) % w), i * 32, 2, 32); } }, [3, 3]);
    const pis = m(new THREE.PlaneGeometry(2 * W2 - 0.3, Z0 - Z1 - 0.3), std(0xffffff, { map: piso, roughness: 0.55 }), 0, 0.005, (Z0 + Z1) / 2, g); pis.rotation.x = -Math.PI / 2; pis.receiveShadow = true;
    m(new THREE.BoxGeometry(2 * W2, 0.12, Z0 - Z1), std(0xe9e4da, { roughness: 1 }), 0, H0 + 0.06, (Z0 + Z1) / 2, g).castShadow = true;
    telhado(g, 2 * W2, Z0 - Z1, 1.6, H0 + 0.12, std(0xffffff, { map: telha(), roughness: 0.8 })).position.z = (Z0 + Z1) / 2;
    m(new THREE.BoxGeometry(0.03, 0.1, Z0 - Z1 - 0.3), std(0xece8df), W2 - E - 0.015, 0.05, (Z0 + Z1) / 2, g);
    // muro do cliente (abertura do portão em x -1.5)
    m(new THREE.BoxGeometry(4.2, 1.6, 0.16), std(0xd9d4c9, { roughness: 0.95 }), -4.6, 0.8, -5.9, g).castShadow = true;
    m(new THREE.BoxGeometry(6.3, 1.6, 0.16), std(0xd9d4c9, { roughness: 0.95 }), 2.95, 0.8, -5.9, g).castShadow = true;
    // sala: sofá, tapete, rack com TV, ONU e roteador, quadro, planta, lustre
    const sofa = new THREE.Group(); sofa.position.set(-0.8, 0, -10.2); sofa.rotation.y = Math.PI / 2; g.add(sofa);
    const tecido = std(0x6f5a8c, { roughness: 1 });
    m(RB(2.2, 0.45, 0.9, 0.12), tecido, 0, 0.3, 0, sofa); m(RB(2.2, 0.55, 0.22, 0.1), tecido, 0, 0.75, -0.36, sofa);
    [-1.05, 1.05].forEach(sx => m(RB(0.2, 0.55, 0.9, 0.08), tecido, sx, 0.5, 0, sofa));
    const tap = m(new THREE.PlaneGeometry(2.4, 1.7), std(0xb98d5c, { roughness: 1 }), 1.3, 0.012, -10.1, g); tap.rotation.x = -Math.PI / 2;
    const rack = new THREE.Group(); rack.position.set(RACK.x, 0, RACK.z); g.add(rack);
    m(RB(0.55, 0.52, 1.8, 0.03), std(0x3b2b22, { roughness: 0.6 }), 0, 0.28, 0, rack);
    m(RB(0.06, 0.75, 1.3, 0.02), std(0x0e0f12, { roughness: 0.25, metalness: 0.4 }), 0.22, 1.3, -0.2, rack);        // TV na parede
    m(new THREE.PlaneGeometry(1.22, 0.68), bas(0x1d2c44), 0.188, 1.3, -0.2, rack).rotation.y = -Math.PI / 2;
    // ONU (frente para -x, de onde o técnico olha) e roteador
    const onu = new THREE.Group(); onu.position.set(-0.05, 0.6, 0.55); rack.add(onu);
    m(RB(0.2, 0.035, 0.15, 0.01), std(0xf3f3f0, { roughness: 0.35 }), 0, 0, 0, onu);
    ONU_LED = [];
    for (let i = 0; i < 4; i++) ONU_LED.push(m(new THREE.SphereGeometry(0.005, 8, 6), bas(0x46ff8a), -0.101, 0.004, -0.045 + i * 0.03, onu));
    const rot = new THREE.Group(); rot.position.set(-0.02, 0.6, 0.2); rack.add(rot);
    m(RB(0.18, 0.04, 0.24, 0.015), std(0x23262b, { roughness: 0.4 }), 0, 0, 0, rot);
    [-0.08, 0.08].forEach(az => { const a = m(new THREE.CylinderGeometry(0.008, 0.01, 0.17, 8), std(0x23262b), 0.06, 0.1, az, rot); a.rotation.z = -0.15; });
    m(new THREE.BoxGeometry(0.7, 0.5, 0.04), std(0x7a5a3a), 0.9, 1.65, Z1 + E + 0.03, g);                         // quadro nos fundos
    m(new THREE.PlaneGeometry(0.62, 0.42), bas(0x2f5d7a), 0.9, 1.65, Z1 + E + 0.055, g);
    m(new THREE.CylinderGeometry(0.16, 0.12, 0.35, 16), std(0xd8d2c4), 3.95, 0.18, -11.6, g);
    [0, 1, 2, 3, 4].forEach(i => { const f = m(new THREE.ConeGeometry(0.07, 0.7, 6), std(0x3d7a3a, { roughness: 0.9 }), 3.95 + Math.cos(i * 1.3) * 0.05, 0.7, -11.6 + Math.sin(i * 1.3) * 0.05, g); f.rotation.set(Math.sin(i) * 0.4, 0, Math.cos(i) * 0.4); });
    m(new THREE.CylinderGeometry(0.22, 0.32, 0.18, 24, 1, true), std(0xf4e4c4, { emissive: 0xffc070, emissiveIntensity: 0.8, side: THREE.DoubleSide }), 1.8, 2.82, -10.2, g);
    // roseta óptica na parede, com o drop descendo pelo canto; o cordão amarelo vai até a ONU
    const ros = m(RB(0.11, 0.11, 0.035, 0.01), std(0xf3f3f0, { roughness: 0.4 }), ROSETA.x - 0.02, ROSETA.y, ROSETA.z, g); ros.rotation.y = -Math.PI / 2;
    tubo([V(4.33, 2.96, -8.25), V(4.33, 2.96, -8.9), V(4.33, 2.9, -9.35), V(4.33, 1.06, -9.35)], 0.0045, std(PRETO), g, 24);
    PATCH_ONU = tuboVivo(std(AMARELO, { roughness: 0.5 }), g, 0.0035, 32);
    // externo: gancho de ancoragem na parede direita e o drop vindo da CTO
    m(new THREE.TorusGeometry(0.04, 0.008, 8, 16), std(0x8b8f96, { metalness: 0.8, roughness: 0.3 }), W2 + 0.04, 2.92, -8.3, g);
    DROP_EXT = tubo(caten(CTO_P.clone().add(V(0.05, -0.32, 0.0)), V(W2 + 0.04, 2.92, -8.3), 0.35, 14), 0.006, std(PRETO), g, 40);
    arvore(-3.2, -6.9, 0.85);
  }

  // ---------------------------------------------------------------- postes, cordoalha, cabos e a CTO com reserva
  let CTO_TAMPA, CTO_PORTA_P;
  function poste(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); S.add(g);
    m(new THREE.CylinderGeometry(0.12, 0.19, 10, 12), std(0xa7a39b, { roughness: 0.95 }), 0, 5, 0, g);
    m(new THREE.BoxGeometry(0.12, 0.12, 2.2), std(0x6d6a66), 0, 9.3, 0, g);                       // cruzeta de energia
    [-0.9, 0, 0.9].forEach(cz => m(new THREE.CylinderGeometry(0.05, 0.07, 0.18, 10), std(0xdfe6ea, { roughness: 0.3 }), 0, 9.45, cz, g));
    m(new THREE.BoxGeometry(0.24, 0.18, 0.06), std(0x5c5f63, { metalness: 0.6 }), 0, 7.0, 0.18, g);   // suporte da cordoalha
    const br = m(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8), std(0x5c5f63, { metalness: 0.5 }), 0, 8.2, 0.75, g); br.rotation.x = Math.PI / 2 - 0.2;
    m(RB(0.25, 0.12, 0.5, 0.05), std(0x4a4d52, { metalness: 0.4 }), 0, 8.35, 1.5, g);
    const lz = glow(0xffd08a, 1.6, 0.75); lz.position.set(0, 8.22, 1.5); g.add(lz);
    return sombra(g);
  }
  function postes() {
    const xs = [POSTE.x]; for (let x = -78; x <= 82; x += 21) if (Math.abs(x - POSTE.x) > 6) xs.push(x);
    xs.sort((a, b) => a - b);
    xs.forEach(x => poste(x, POSTE.z));
    const cord = std(0x55585c, { metalness: 0.6 }), fio = std(0x6a6c70, { metalness: 0.7 }), cabo = std(PRETO);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1];
      tubo(caten(V(a, 7.0, POSTE.z + 0.22), V(b, 7.0, POSTE.z + 0.22), 0.35, 8), 0.012, cord, S, 16);       // cordoalha
      tubo(caten(V(a, 6.85, POSTE.z + 0.26), V(b, 6.85, POSTE.z + 0.26), 0.4, 8), 0.022, cabo, S, 16);       // cabo óptico
      [-0.9, 0, 0.9].forEach(cz => tubo(caten(V(a, 9.52, POSTE.z + cz), V(b, 9.52, POSTE.z + cz), 0.5, 8), 0.008, fio, S, 16));
    }
    // CTO no poste do cliente: caixa preta aletada, reserva de cabo enrolada com fita laranja, adaptadores verdes
    const cto = new THREE.Group(); cto.position.set(POSTE.x, CTO_P.y, POSTE.z + 0.23); S.add(cto);
    const preto = std(0x1f2226, { roughness: 0.55 });
    m(RB(0.44, 0.58, 0.16, 0.03), preto, 0, 0, 0, cto);
    for (let i = 0; i < 9; i++) m(new THREE.BoxGeometry(0.02, 0.03, 0.17), preto, 0.23, -0.24 + i * 0.06, 0, cto);   // aletas
    CTO_TAMPA = new THREE.Group(); CTO_TAMPA.position.set(-0.22, 0, 0.085); cto.add(CTO_TAMPA);
    m(RB(0.44, 0.58, 0.035, 0.02), std(0x24272c, { roughness: 0.5 }), 0.22, 0, 0, CTO_TAMPA);
    const tri = m(new THREE.CircleGeometry(0.03, 3), bas(0xf2c230), 0.22, 0.12, 0.019, CTO_TAMPA); tri.rotation.z = Math.PI / 2;
    const portas = new THREE.Group(); portas.position.set(0, 0.02, 0.07); cto.add(portas);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) m(RB(0.04, 0.05, 0.03, 0.006), std(VERDE, { roughness: 0.35 }), -0.15 + i * 0.043, 0.1 - r * 0.12, 0, portas);
    CTO_PORTA_P = V(POSTE.x - 0.15, CTO_P.y + 0.12 - 0.12, POSTE.z + 0.23 + 0.09);      // porta usada na medição
    m(new THREE.TorusGeometry(0.5, 0.05, 10, 40), std(PRETO, { roughness: 0.6 }), 0, -0.05, -0.02, cto);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const f = m(new THREE.BoxGeometry(0.06, 0.13, 0.13), std(0xff7a1a, { roughness: 0.6 }), Math.cos(a) * 0.5, -0.05 + Math.sin(a) * 0.5, -0.02, cto); f.rotation.z = a; }
    tubo([V(POSTE.x + 0.05, 6.85, POSTE.z + 0.26), V(POSTE.x + 0.12, 6.4, POSTE.z + 0.3), V(POSTE.x + 0.1, CTO_P.y + 0.3, POSTE.z + 0.3)], 0.02, cabo, S, 12);
    sombra(cto);
    // drops do bairro: da CTO para as casas vizinhas
    [[-6, -8.2, 2.7], [18, -8.2, 2.7], [10, 8.5, 2.8]].forEach(([x, z, y]) => tubo(caten(V(POSTE.x + 0.1, CTO_P.y - 0.3, POSTE.z + 0.2), V(x, y, z), 0.6, 14), 0.006, cabo, S, 30));
  }

  // ---------------------------------------------------------------- van do técnico (sem marca)
  function van() {
    const g = new THREE.Group(); g.position.copy(VAN); S.add(g);
    const lat = std(0xf3f3f0, { roughness: 0.35, metalness: 0.2 });
    m(RB(4.6, 1.9, 1.9, 0.25), lat, 0, 1.25, 0, g);
    m(RB(1.2, 1.1, 1.86, 0.2), lat, 2.6, 0.85, 0, g);
    m(new THREE.PlaneGeometry(0.95, 0.75), std(0x1b2430, { roughness: 0.1, metalness: 0.5 }), 3.21, 1.55, 0, g).rotation.y = Math.PI / 2;
    m(new THREE.BoxGeometry(4.0, 0.2, 1.92), std(0xff7a1a), -0.2, 1.05, 0, g);                       // faixa laranja
    [[-1.4, 0.98], [-1.4, -0.98], [2.2, 0.98], [2.2, -0.98]].forEach(([x, z]) => { const r = m(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20), std(0x151515, { roughness: 0.8 }), x, 0.36, z, g); r.rotation.x = Math.PI / 2; });
    [0.6, -0.6].forEach(z => m(new THREE.BoxGeometry(3.2, 0.06, 0.06), std(0x8a8d92, { metalness: 0.8 }), -0.6, 2.3, z, g));
    return sombra(g);
  }

  // ---------------------------------------------------------------- escada de alumínio encostada no poste
  function escada() {
    const g = new THREE.Group(); S.add(g);
    const al = std(0xc8ccd2, { metalness: 0.7, roughness: 0.35 });
    const dir = ESC_T.clone().sub(ESC_B), L = dir.length(), meio = ESC_B.clone().add(ESC_T).multiplyScalar(0.5);
    [-0.21, 0.21].forEach(dx => { const t = m(new THREE.BoxGeometry(0.05, L, 0.08), al, meio.x + dx, meio.y, meio.z, g); t.rotation.x = -Math.atan2(-dir.z, dir.y); });
    for (let i = 1; i < L / 0.3; i++) { const p = ESC_B.clone().lerp(ESC_T, i * 0.3 / L); const d = m(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), al, p.x, p.y, p.z, g); d.rotation.z = Math.PI / 2; }
    m(new THREE.BoxGeometry(0.5, 0.06, 0.12), std(0x222222), ESC_B.x, 0.03, ESC_B.z, g);
    return sombra(g);
  }
  const escZ = (h) => ESC_B.z + (ESC_T.z - ESC_B.z) * (h / ESC_T.y);

  // ---------------------------------------------------------------- o técnico (esqueleto articulado)
  function lathe(perfil, mat, seg) { return new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg || 20), mat); }
  function membro(len, r0, r1, bojo, mat) { const p = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push([Math.max(0.004, r0 + (r1 - r0) * u + bojo * Math.sin(Math.PI * u)), -len * u]); } return lathe(p, mat, 16); }
  function tecnico() {
    const pele = std(0x8d5a3b, { roughness: 0.65 }), calca = std(0x24324a, { roughness: 0.85, side: THREE.DoubleSide }),
      camisa = std(0x5b6470, { roughness: 0.85, side: THREE.DoubleSide }), colete = std(0xff7a1a, { roughness: 0.7, side: THREE.DoubleSide }),
      refl = std(0xdfe3e6, { roughness: 0.25, metalness: 0.6, emissive: 0x555555, side: THREE.DoubleSide }), luva = std(0x2b2d31, { roughness: 0.8 }),
      bota = std(0x3a2a20, { roughness: 0.7 }), sola = std(0x111111, { roughness: 0.9 }), capa = std(0xf4f4f2, { roughness: 0.25 }), preto = std(0x16181c, { roughness: 0.6 });
    const T = {};
    const root = new THREE.Group(); S.add(root); T.root = root;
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
    m(new THREE.BoxGeometry(0.06, 0.03, 0.005), bas(ACC.getHex()), 0, 0.09, 0.128, cab).rotation.x = -0.5;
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
  // ciclo de caminhada (fase em radianos); segura = mão direita com o medidor na frente do corpo
  function andar(f, segura) {
    const pe = {}, br = {};
    [-1, 1].forEach(s => { const ph = f + (s > 0 ? 0 : Math.PI); pe[s] = [-0.42 * Math.sin(ph), 0.08 + 0.75 * Math.max(0, Math.cos(ph)), 0.15 * Math.sin(ph)]; br[s] = [0.32 * Math.sin(ph), -s * 0.05, -0.25 - 0.15 * Math.max(0, -Math.sin(ph))]; });
    if (segura) br[-1] = [-0.55, 0.12, -1.25, 0, 0.2];
    return { pe, br, alt: 0.95 - 0.025 * Math.abs(Math.cos(f)), incl: 0.05 };
  }
  // ciclo de subir escada (h = altura dos pés)
  function subir(h) {
    const f = h / 0.3 * Math.PI, pe = {}, br = {};
    [-1, 1].forEach(s => { const ph = f + (s > 0 ? 0 : Math.PI); pe[s] = [-0.75 - 0.35 * Math.sin(ph), 1.0 + 0.45 * Math.sin(ph), -0.2]; br[s] = [-2.35 - 0.22 * Math.sin(ph + Math.PI), -s * 0.12, -0.45, 0, 0]; });
    return { pe, br, alt: 0.86, incl: 0.22 };
  }

  // ---------------------------------------------------------------- o power meter (um só, viaja o vídeo todo)
  function powerMeter() {
    const g = new THREE.Group(); S.add(g);
    m(RB(0.095, 0.19, 0.045, 0.014), std(0xe6b422, { roughness: 0.75 }), 0, 0, -0.003, g);                         // capa de borracha
    m(RB(0.082, 0.178, 0.048, 0.01), std(0x2d3138, { roughness: 0.45 }), 0, 0, 0.002, g);
    const lcd = canvasTex(512, 340);
    m(RB(0.07, 0.05, 0.004, 0.003), std(0x111316, { roughness: 0.3 }), 0, 0.04, 0.026, g);
    m(new THREE.PlaneGeometry(0.062, 0.042), bas(0xffffff, { map: lcd.t }), 0, 0.04, 0.0285, g);
    const teclas = [];
    [[-0.022, -0.02, 0x2f8f4e], [0.022, -0.02, 0x2f6fd0], [-0.022, -0.05, 0x2f6fd0], [0.022, -0.05, 0xd9452b]].forEach(([tx, ty, c]) => teclas.push(m(RB(0.026, 0.018, 0.008, 0.004), std(c, { roughness: 0.4 }), tx, ty, 0.027, g)));
    m(new THREE.CylinderGeometry(0.011, 0.012, 0.016, 16), std(0xc9ced5, { metalness: 1, roughness: 0.25 }), 0, 0.102, 0, g);
    m(RB(0.02, 0.016, 0.02, 0.003), std(VERDE, { roughness: 0.35 }), 0, 0.114, 0, g);
    let ult = '';
    function desenha(leitura, lam, alerta, piscaLam) {
      const k = leitura + '|' + lam + '|' + alerta + '|' + piscaLam; if (k === ult) return; ult = k;
      const c = lcd.g, w = 512, h = 340;
      c.fillStyle = alerta === 'satura' ? '#e3a48c' : alerta === 'atencao' ? '#e2cf8e' : alerta === 'ruim' ? '#e39a8e' : '#bcd0a5'; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1);
      c.fillStyle = piscaLam ? '#0a3f8c' : '#1d2418'; c.font = 'bold 50px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('λ ' + lam + ' nm', 22, 62);
      c.fillStyle = '#1d2418'; c.font = 'bold 34px "DejaVu Sans Mono", monospace'; c.textAlign = 'right';
      const v = parseFloat(leitura), num = !isNaN(v);
      c.fillText(!num ? '' : alerta === 'satura' ? 'ALTO' : alerta ? 'BAIXO' : 'OK', 494, 58);
      c.font = 'bold 150px "DejaVu Sans Mono", monospace'; c.textAlign = 'right'; c.fillText(num ? leitura.replace('.', ',') : leitura, 404, 232);
      c.font = 'bold 46px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('dBm', 410, 230);
      const f = num ? clamp((v + 35) / 35) : 0;
      c.fillStyle = 'rgba(29,36,24,.25)'; c.fillRect(22, 272, 468, 32); c.fillStyle = '#1d2418'; c.fillRect(22, 272, 468 * f, 32);
      lcd.t.needsUpdate = true;
    }
    desenha('LO', '1310', '', false);
    sombra(g);
    return { g, desenha, teclas };
  }
  // ponta de inspeção com tela de mão (a face do conector suja e depois limpa)
  function inspetor() {
    const g = new THREE.Group(); S.add(g);
    m(RB(0.16, 0.1, 0.025, 0.012), std(0x1a1c20, { roughness: 0.5 }), 0, 0, 0, g);
    const cv = canvasTex(256, 160);
    m(new THREE.PlaneGeometry(0.12, 0.075), bas(0xffffff, { map: cv.t }), -0.012, 0, 0.0135, g);
    const sonda = new THREE.Group(); S.add(sonda);
    m(new THREE.CylinderGeometry(0.02, 0.026, 0.13, 16), std(0x1a1c20, { roughness: 0.5 }), 0, 0, 0, sonda);
    m(new THREE.CylinderGeometry(0.006, 0.009, 0.04, 12), std(0xc9ced5, { metalness: 1, roughness: 0.25 }), 0, 0.083, 0, sonda);
    tubo([V(0, -0.06, 0), V(0, -0.2, 0.05), V(-0.2, -0.3, 0.1)], 0.005, std(0x111111), sonda, 12);
    let ult = -1;
    function face(limpo) {
      const k = Math.round(limpo * 10); if (k === ult) return; ult = k;
      const c = cv.g; c.fillStyle = '#0b0d10'; c.fillRect(0, 0, 256, 160);
      const r = c.createRadialGradient(128, 80, 4, 128, 80, 70); r.addColorStop(0, '#dfe8f2'); r.addColorStop(0.15, '#a9b9cc'); r.addColorStop(1, '#3a4656'); c.fillStyle = r; c.beginPath(); c.arc(128, 80, 66, 0, 7); c.fill();
      c.fillStyle = '#6fb6ff'; c.beginPath(); c.arc(128, 80, 6, 0, 7); c.fill();
      const sujo = 1 - limpo; for (let i = 0; i < 26; i++) { if (hash(i * 9) > sujo) continue; c.fillStyle = 'rgba(20,16,10,.85)'; c.beginPath(); c.arc(128 + (hash(i) - 0.5) * 110, 80 + (hash(i + 3) - 0.5) * 110, 2 + hash(i + 5) * 7, 0, 7); c.fill(); }
      c.fillStyle = limpo > 0.5 ? '#3dff9a' : '#ff5a4d'; c.font = 'bold 22px "DejaVu Sans Mono", monospace'; c.fillText(limpo > 0.5 ? 'APROVADO' : 'REPROVADO', 8, 24);
      cv.t.needsUpdate = true;
    }
    face(0);
    return { g, sonda, face };
  }
  // power meter PON (passagem): fica pendurado na CTO entre a porta e o drop
  function powerMeterPon() {
    const g = new THREE.Group(); S.add(g);
    m(RB(0.1, 0.2, 0.045, 0.016), std(0x2f6fd0, { roughness: 0.6 }), 0, 0, 0, g);
    m(RB(0.08, 0.18, 0.048, 0.01), std(0x22252b, { roughness: 0.45 }), 0, 0, 0.002, g);
    const cv = canvasTex(256, 200), cg = cv.g;
    cg.fillStyle = '#0b1220'; cg.fillRect(0, 0, 256, 200); cg.font = 'bold 30px "DejaVu Sans Mono", monospace';
    [['1310', '+2,1', '#ffb020'], ['1490', '-21,6', '#3dff9a'], ['1550', '---', '#8aa0b8']].forEach(([a, b, c], i) => { cg.fillStyle = '#c9d2df'; cg.textAlign = 'left'; cg.fillText(a, 12, 50 + i * 60); cg.fillStyle = c; cg.textAlign = 'right'; cg.fillText(b, 246, 50 + i * 60); });
    cv.t.needsUpdate = true;
    m(new THREE.PlaneGeometry(0.066, 0.052), bas(0xffffff, { map: cv.t }), 0, 0.045, 0.027, g);
    [-0.025, 0.025].forEach(x => m(RB(0.018, 0.016, 0.018, 0.003), std(VERDE), x, 0.106, 0, g));
    return { g };
  }

  // ---------------------------------------------------------------- luz correndo no drop
  const PULSOS = [];
  function pulsos() {
    for (let i = 0; i < 4; i++) { const s = glow(ACC2, 0.35, 0); S.add(s); PULSOS.push({ s, tipo: 'down', k: i / 4 }); }
    for (let i = 0; i < 6; i++) { const s = glow(0xffa030, 0.42, 0); S.add(s); PULSOS.push({ s, tipo: 'up', k: i }); }
  }

  // ---------------------------------------------------------------- estado da história por cena
  // cada cena: pose do técnico, onde está o power meter e o que a tela mostra
  function presoNaMao(o, s, off, rot) { if (o.parent !== TEC.mao[s]) TEC.mao[s].add(o); o.position.copy(off); o.rotation.set(rot[0], rot[1], rot[2]); }
  function presoNoMundo(o, p, rot) { if (o.parent !== S) S.add(o); o.position.copy(p); o.rotation.set(rot[0], rot[1], rot[2]); }
  // medidor apoiado na palma: o topo aponta para a frente/para cima e a tela fica virada para o rosto do técnico
  const NA_MAO_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, -0.8, 0.6), V(0, 0.6, 0.8)));
  function sala(lt, extra) {   // técnico de pé na frente do rack, segurando o medidor
    const resp = Math.sin(lt * 1.6) * 0.004;
    return Object.assign({ pos: TEC_SALA, yaw: Math.PI / 2, alt: 0.95 + resp, incl: 0.04, torso: 0.06, cab: [0.42, 0.05],
      br: { '-1': [-0.62, 0.18, -1.3, 0, 0.1], '1': [-0.35, -0.12, -1.25, 0, 0] }, pe: { '-1': [0, 0.05, 0], '1': [-0.1, 0.1, 0.05] } }, extra || {});
  }
  function agachado() {
    return { pos: V(3.5, 0, -9.62), yaw: Math.PI / 2, alt: 0.55, incl: 0.35, torso: 0.15, cab: [0.25, -0.35],
      br: { '-1': [-1.1, 0.25, -1.3, 0, 0], '1': [-0.9, -0.25, -1.4, 0, 0] }, pe: { '-1': [-1.3, 2.05, -0.75], '1': [-0.7, 2.3, -0.3] } };
  }
  function rotaRua(u) {   // portão -> calçada -> pé da escada
    const c = new THREE.CatmullRomCurve3([V(-1.5, 0, -6.6), V(-1.5, 0, -4.7), V(2.5, 0, -4.2), V(5.4, 0, -3.3), V(6, 0, -3.05)]);
    const p = c.getPointAt(clamp(u)), tg = c.getTangentAt(clamp(Math.min(u, 0.999)));
    return { p, yaw: Math.atan2(tg.x, tg.z), L: c.getLength() };
  }
  function noTopo(lt, braco) {
    const hc = 3.55, e = Object.assign(subir(hc), { pos: V(6, hc, escZ(hc) + 0.32), yaw: Math.PI, cab: [-0.22, 0.18 * Math.sin(lt * 0.7)] });
    e.br = { '-1': braco || [-1.65, 0.2, -0.8, 0, 0], '1': [-2.4, -0.1, -0.35, 0, 0] }; e.pe = { '-1': [-0.5, 0.75, -0.2], '1': [-0.35, 0.55, -0.2] };
    return e;
  }
  function estado(id, lt, d, params) {
    const e = { med: 'mao', leitura: params.leitura || 'LO', lambda: params.lambda || '1490', alerta: params.alerta || '', pisca: false, scope: null, tampa: 0, pon: false, cordao: null, patchOnu: 'onu', tecla: 0 };
    const u = lt / d;
    if (id === 'gancho') {      // chega da van e anda até o portão
      const c = new THREE.CatmullRomCurve3([V(-6.5, 0, -3.9), V(-4, 0, -4.6), V(-1.5, 0, -4.8), V(-1.5, 0, -6.6)]);
      const k = clamp(lt / (d * 0.92)), p = c.getPointAt(k), tg = c.getTangentAt(Math.min(k, 0.999));
      e.tec = Object.assign(andar(k * c.getLength() / 0.72 * Math.PI, true), { pos: p, yaw: Math.atan2(tg.x, tg.z), cab: [0.05, 0] });
      e.leitura = 'LO'; e.lambda = '1310';
    } else if (id === 'o_que') { e.tec = sala(lt); e.leitura = 'LO'; e.lambda = '1310'; }
    else if (id === 'lambda' || id === 'lambda_certo') {
      const ap = id === 'lambda' ? clamp((lt - d * 0.3) / 0.25) : 0;          // o polegar aperta a tecla λ
      e.tec = sala(lt, { br: { '-1': [-0.62, 0.18, -1.3, 0, 0.1], '1': [-0.55 - 0.1 * Math.sin(Math.PI * ap), -0.32, -1.5, 0, 0] } });
      e.lambda = (id === 'lambda' && lt < d * 0.3 + 0.12) ? (params.lambda_antes || '1310') : (params.lambda || '1490');
      e.pisca = id === 'lambda' && lt > d * 0.3 && lt < d * 0.3 + 1.6 && Math.floor(lt * 4) % 2 === 0;
      e.leitura = 'LO'; e.tecla = Math.sin(Math.PI * ap);
    } else if (id === 'limpeza') {     // agachado: medidor no rack, sonda no conector da roseta, tela na mão
      e.tec = agachado(); e.med = 'rack'; e.scope = clamp((lt - d * 0.45) / 0.8); e.leitura = 'LO';
    } else if (id === 'encaixe') {     // tira o cordão da ONU e leva até o bocal do medidor
      e.tec = sala(lt, { torso: 0.18, cab: [0.55, 0.1] }); e.patchOnu = 'viaja'; e.k = ease(clamp((lt - 0.3) / (d * 0.55)));
      e.leitura = e.k >= 1 ? (params.leitura || '-18.4') : 'LO';
    } else if (['faixas', 'atencao', 'satura', 'unidade'].includes(id)) { e.tec = sala(lt, { cab: [0.5, 0.05] }); e.patchOnu = 'medidor'; }
    else if (id === 'cacar') {         // sai, anda até o poste, sobe a escada e mede na porta da CTO
      const kA = 0.46, kS = 0.78;
      if (u < kA) {
        const r = rotaRua(u / kA); e.tec = Object.assign(andar(r.L * (u / kA) / 0.75 * Math.PI, true), { pos: r.p, yaw: r.yaw, cab: [0.05, 0] });
        e.leitura = params.leitura_antes || '-27.8'; e.alerta = 'ruim';
      } else if (u < kS) {
        const hc = ease((u - kA) / (kS - kA)) * 3.55;
        e.tec = Object.assign(subir(hc), { pos: V(6, hc, escZ(hc) + 0.32), yaw: Math.PI, cab: [-0.1, 0] });
        e.med = 'cinta'; e.leitura = params.leitura_antes || '-27.8'; e.alerta = 'ruim';
      } else {
        e.tec = noTopo(lt, [-1.5, 0.15, -0.9, 0, 0]);
        e.tampa = clamp((u - kS) / 0.08); const pl = clamp((u - kS - 0.06) / 0.1); e.cordao = pl;
        e.leitura = pl >= 1 ? (params.leitura || '-21.5') : (params.leitura_antes || '-27.8'); e.alerta = pl >= 1 ? '' : 'ruim';
      }
    } else {                           // upload, resumo, próximo: lá em cima, medidor na cintura, PON na CTO
      e.tec = noTopo(lt); e.med = 'cinta'; e.tampa = 1; e.pon = true; e.leitura = params.leitura || '-21.5';
    }
    return e;
  }

  // ---------------------------------------------------------------- câmera: um plano em movimento por cena
  function alvoTec(dy) { return TEC.root.position.clone().add(V(0, dy, 0)); }
  function medW() { return MED.g.getWorldPosition(V(0, 0, 0)); }
  // close no medidor: a câmera anda no referencial do próprio aparelho, então a tela sempre fica de frente
  function medCam(off, alvo) { return { pos: MED.g.localToWorld(off.clone()), alvo: MED.g.localToWorld((alvo || V(0, 0.025, 0)).clone()) }; }
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = suave(u);
    switch (id) {
      case 'gancho': {   // drone descendo sobre o bairro até o técnico no portão
        const a = alvoTec(1.2), k = ease(clamp(lt / (d * 0.85)));
        const ini = V(-34, 26, 30), fim = a.clone().add(V(-2.6, 0.6, 3.4));
        return { pos: ini.lerp(fim, k).add(V(0, Math.sin(Math.PI * k) * 4, 0)), alvo: V(0, 2, -7).lerp(a, k) };
      }
      case 'o_que': {    // por cima do ombro do técnico até a frente da tela do medidor
        const ombro = { pos: TEC.root.position.clone().add(V(-0.7, 1.95, 0.45)), alvo: medW() };
        return mistura(ombro, medCam(V(0.26, 0.1, 0.4)), ease(clamp(u * 1.15)));
      }
      case 'lambda': {   // close na tela, empurrando até o λ
        return medCam(V(0.3 - 0.16 * s, 0.1 - 0.04 * s, 0.38 - 0.14 * s), V(0, 0.03 + 0.012 * s, 0));
      }
      case 'lambda_certo': case 'unidade': case 'faixas': {   // atrás do diagrama: órbita lenta em volta do técnico
        const a = alvoTec(1.25), ang = (id === 'faixas' ? 0.6 : id === 'unidade' ? -0.4 : 1.6) + 0.6 * s;
        return { pos: a.clone().add(V(-2.0 * Math.cos(ang), 0.25 + 0.2 * s, 1.4 * Math.sin(ang))), alvo: a };
      }
      case 'limpeza': {  // travelling lateral, do conector para a tela da sonda
        return { pos: V(3.55, 1.25, -8.75).lerp(V(3.75, 0.95, -8.95), s), alvo: V(4.15, 1.0, -9.45).lerp(SCOPE.g.getWorldPosition(V(0, 0, 0)), s) };
      }
      case 'encaixe': {  // acompanha o conector da ONU até o medidor
        const mw = medW(), onu = RACK.clone().add(V(-0.1, 0.05, 0.55)), k = ease(clamp((lt - 0.3) / (d * 0.55)));
        const alvo = onu.lerp(mw, k);
        return { pos: alvo.clone().add(V(-0.6 + 0.15 * s, 0.35, 0.55 - 0.2 * s)), alvo };
      }
      case 'atencao': return medCam(V(-0.28 + 0.14 * s, 0.06, 0.36 - 0.12 * s), V(0, 0.035, 0));
      case 'satura': { const a = 0.9 - 0.5 * s; return medCam(V(0.42 * Math.sin(a), 0.12 - 0.04 * s, 0.42 * Math.cos(a)), V(0, 0.03, 0)); }
      case 'cacar': {    // segue o técnico na calçada e sobe com ele (grua) até a CTO
        const a = alvoTec(1.1), k = ease(clamp((u - 0.46) / 0.4));
        const atras = a.clone().add(V(-3.2 + 1.2 * clamp(u / 0.46), 1.0, 3.6));
        const pos = atras.lerp(V(8.4, 4.2 + 2.6 * k, -1.2), k);
        const alvo = a.clone().lerp(CTO_P.clone().add(V(-0.1, -0.2, 0)), ease(clamp((u - 0.7) / 0.25)));
        return { pos, alvo };
      }
      case 'upload': {   // grua: da parede da casa, subindo junto com as rajadas, até o PON pendurado na CTO
        const k = ease(clamp(lt / (d * 0.85)));
        return { pos: V(8.6, 1.7, -2.2).lerp(V(7.3, 5.25, -3.4), k), alvo: V(4.6, 2.7, -8.1).lerp(V(6.1, 4.95, -4.9), k) };
      }
      case 'resumo': { const ang = 0.6 + 0.7 * s, c = V(2, 2, -6); return { pos: c.clone().add(V(Math.sin(ang) * 28, 17 - 3 * s, Math.cos(ang) * 28)), alvo: c }; }
      case 'proximo_ep': { const k = ease(u); return { pos: V(8.6, 5.6, -2.4).lerp(V(18, 20, 16), k), alvo: CTO_P.clone().lerp(V(0, 3, -10), k) }; }
      default: { const mw = medW(); return { pos: mw.clone().add(V(-0.5, 0.4, 0.4)), alvo: mw }; }
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo', params = (seg && seg.params) || {};
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const e = estado(id, lt, d, params);
    pose(TEC, e.tec);
    TEC.root.updateMatrixWorld(true);
    // o power meter: na mão, no rack ou na cintura
    if (e.med === 'mao') { presoNaMao(MED.g, -1, V(0, -0.09, 0.045), [0, 0, 0]); MED.g.quaternion.copy(NA_MAO_Q); }
    else if (e.med === 'cinta') { if (MED.g.parent !== TEC.coldre) TEC.coldre.add(MED.g); MED.g.position.set(0, -0.02, 0); MED.g.rotation.set(0, -Math.PI / 2, 0); }
    else presoNoMundo(MED.g, RACK.clone().add(V(-0.12, 0.03, -0.35)), [-Math.PI / 2, 0, Math.PI / 2]);
    MED.teclas[0].position.z = 0.027 - 0.004 * e.tecla;
    MED.desenha(e.leitura, e.lambda, e.alerta, e.pisca);
    MED.g.updateMatrixWorld(true);
    // sonda de inspeção
    if (e.scope != null) {
      SCOPE.g.visible = SCOPE.sonda.visible = true;
      presoNaMao(SCOPE.g, 1, V(0, -0.1, 0.04), [-1.2, 0, 0]);
      SCOPE.sonda.position.copy(ROSETA.clone().add(V(-0.08, -0.07, 0))); SCOPE.sonda.rotation.set(0, 0, Math.PI / 2 + 0.3);
      SCOPE.face(e.scope);
    } else SCOPE.g.visible = SCOPE.sonda.visible = false;
    // cordão amarelo da roseta: na ONU, viajando até o medidor ou já no medidor
    const onuP = RACK.clone().add(V(-0.06, 0.06, 0.55)), rosP = ROSETA.clone().add(V(-0.03, -0.06, 0));
    const topoMed = MED.g.localToWorld(V(0, 0.12, 0));
    let ponta = onuP;
    if (e.patchOnu === 'viaja') ponta = onuP.clone().lerp(topoMed, e.k).add(V(0, Math.sin(Math.PI * e.k) * 0.25, 0));
    else if (e.patchOnu === 'medidor') ponta = topoMed;
    PATCH_ONU.userData.refaz([rosP, rosP.clone().add(V(-0.01, -0.12, 0)), rosP.clone().lerp(ponta, 0.5).add(V(-0.05, -0.18, 0.05)), ponta.clone().add(V(0, 0.08, 0)), ponta]);
    // CTO: tampa abre; cordão do medidor até a porta da CTO
    CTO_TAMPA.rotation.y = -1.9 * ease(e.tampa);
    if (!CORDAO) CORDAO = tuboVivo(std(AMARELO, { roughness: 0.5 }), S, 0.004, 40);
    if (e.cordao != null && e.cordao > 0) {
      const a = topoMed, pt = a.clone().lerp(CTO_PORTA_P, ease(e.cordao));
      CORDAO.userData.refaz([a, a.clone().add(V(0, 0.08, 0)), a.clone().lerp(pt, 0.5).add(V(0, -0.15, 0.05)), pt.clone().add(V(0, -0.04, 0.05)), pt]); CORDAO.visible = true;
    } else CORDAO.visible = false;
    // power meter PON pendurado na CTO
    PONM.g.visible = e.pon; if (e.pon) { PONM.g.position.set(POSTE.x + 0.12, CTO_P.y - 0.52, POSTE.z + 0.36); PONM.g.rotation.set(0, 0.25, 0.05); }
    // LEDs da ONU (LOS apagado, LAN piscando)
    ONU_LED.forEach((l, i) => { l.visible = i === 2 ? false : (i !== 3 || Math.floor(t * 6) % 2 === 0); });
    // luz no drop: download contínuo (verde) e rajadas do upload (laranja)
    const curva = DROP_EXT.userData.curva, mostra = ['upload', 'resumo', 'proximo_ep', 'cacar'].includes(id);
    PULSOS.forEach(p => {
      if (!mostra) { p.s.material.opacity = 0; return; }
      if (p.tipo === 'down') { p.s.position.copy(curva.getPointAt((t * 0.35 + p.k) % 1)); p.s.material.opacity = 0.9; }
      else { const fase = t % 1.2, q = clamp((fase - p.k * 0.09) / 0.8); p.s.position.copy(curva.getPointAt(1 - q)); p.s.material.opacity = (id === 'upload' || id === 'resumo') && q > 0 && q < 1 ? 1 : 0; }
    });
    // câmera
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes06 = M3;
})();
