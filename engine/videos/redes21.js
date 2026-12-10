/* Cena própria do episódio #21 da série "Redes na Prática" (PPPoE: o login do cliente) — 10/12.
   Feita em código (Three.js): o DATACENTER DO PROVEDOR, um corredor frio entre duas fileiras de racks (o #14 foi o
   escritório, o #15 a sala, o #16 o globo, o #17 a rota de luz, o #18 o quarto gamer, o #19 a planta, o #20 o prédio):
   - no primeiro plano, a bancada de testes com ONU, roteador do cliente e notebook (a tela mostra o status do PPPoE,
     o log e o campo de MTU);
   - da ONU, a fibra amarela sobe pela calha até a fileira: OLT (rack da esquerda), concentrador (direita) e o servidor
     de autenticação (esquerda, mais ao fundo); cada rack tem a placa com o nome no topo;
   - o pacote corre pela calha: descoberta (roteador -> concentrador e volta), autenticação (concentrador -> servidor,
     que acende verde ou vermelho), IP (volta até o roteador, que acende o LED de internet); VLAN errada: o pedido
     morre na OLT;
   - MTU: em cima da bancada, o caixote de 1500 bytes recebe a tampa vermelha de oito bytes do PPPoE e encolhe.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, NBT, PULSOS, CAM, LED, XIS, CAIXA, TAMPA, CAIXAET, RAD, ET;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.1 }, o || {}));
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

  // ---------------------------------------------------------------- posições (metros): bancada na frente (+z), corredor para -z
  const MESA_Y = 0.85, ONU = V(-0.35, MESA_Y, 1.15), RT = V(0.05, MESA_Y, 1.15), NB = V(0.5, MESA_Y, 1.28);
  const RACK = { w: 0.6, d: 1.0, h: 2.0 }, FRENTE_X = 0.9, CALHA_Y = 2.38;
  const ZR = [-1.0, -1.65, -2.3, -2.95, -3.6, -4.25];
  const OLT = { lado: -1, z: ZR[1] }, BNG = { lado: 1, z: ZR[2] }, RADIUS = { lado: -1, z: ZR[3] };
  const SUBIDA = V(-0.62, 0, 0.9);   // eletrocalha vertical atrás da bancada

  const M3 = { on: false };
  M3.PECAS = ['roteador', 'rota', 'concentrador', 'terminal', 'quadro', 'pc', 'final'];
  let NB_TELA, NB_N;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x0a0e14); S.fog = new THREE.Fog(0x0a0e14, 9, 20);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._cabos = []; M3._fundo = []; M3._alto = [];
    sala(); racks(); bancada(); calha(); CAIXA = caixote();
    PULSOS = []; for (let i = 0; i < 40; i++) { const s = glow(LUZ, 0.08, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    XIS = xis(); ET = { nb: etiqueta(700) };
    CENA.updateMatrixWorld(true);
    NB_TELA = new THREE.Vector3(); M3._nbTela.getWorldPosition(NB_TELA);
    NB_N = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 40);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  function sala() {
    CENA.add(new THREE.HemisphereLight(0xdce8ff, 0x30343c, 1.6));
    ZR.forEach((z, i) => { if (i % 2) return; const p = new THREE.PointLight(0xcfe2ff, 2.2, 3.2, 1.5); p.position.set(0, 1.2, z); CENA.add(p); });   // luz nas frentes dos racks (prints 1: tudo preto)
    const k = new THREE.DirectionalLight(0xffffff, 0.8); k.position.set(1, 5, 4); CENA.add(k);
    // luminárias lineares no teto do corredor
    for (let i = 0; i < 5; i++) { const z = 1.0 - i * 1.35; m(new THREE.BoxGeometry(0.12, 0.03, 0.9), bas(0xeaf4ff, { toneMapped: false }), 0, 2.95, z); const p = new THREE.PointLight(0xdfeeff, 2.6, 4, 1.6); p.position.set(0, 2.8, z); CENA.add(p); }
    // piso elevado: placas de 60 cm, as do corredor perfuradas
    const placa = tex(256, 256, (q) => { q.fillStyle = '#c9ced6'; q.fillRect(0, 0, 256, 256); q.strokeStyle = '#8f96a0'; q.lineWidth = 6; q.strokeRect(3, 3, 250, 250); }, [10, 16]);
    m(new THREE.PlaneGeometry(6, 9.6), std(0xffffff, { map: placa, roughness: 0.8 }), 0, 0, -1.6).rotation.x = -Math.PI / 2;
    const furo = tex(256, 256, (q) => { q.fillStyle = '#b9bfc8'; q.fillRect(0, 0, 256, 256); q.fillStyle = '#5a616c'; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { q.beginPath(); q.arc(16 + i * 20, 16 + j * 20, 6, 0, 7); q.fill(); } q.strokeStyle = '#8f96a0'; q.lineWidth = 6; q.strokeRect(3, 3, 250, 250); }, [3, 9]);
    m(new THREE.PlaneGeometry(1.8, 5.4), std(0xffffff, { map: furo, roughness: 0.8 }), 0, 0.002, -2.4).rotation.x = -Math.PI / 2;
    // parede do fundo e teto
    m(new THREE.PlaneGeometry(6, 3.1), std(0x2a3038), 0, 1.55, -5.0);
    m(new THREE.PlaneGeometry(6, 9.6), std(0x1a1f26), 0, 3.05, -1.6).rotation.x = Math.PI / 2;
  }
  function placaTopo(txt, cor) { return tex(512, 128, (q) => { q.fillStyle = '#0d1219'; q.fillRect(0, 0, 512, 128); q.fillStyle = cor; q.fillRect(0, 0, 12, 128); q.font = 'bold 64px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#e8ecf2'; q.fillText(txt, 262, 68); }); }
  // ---------------------------------------------------------------- equipamentos de rack (10/12, pedido do usuário)
  // no lugar do painel com LED: switch com portas RJ45 e SFP, patch panel, organizadores de cabo com dedos, OLT com
  // placas PON, roteador concentrador com placas, servidores com baias de disco e DIO de fibra; dos equipamentos saem
  // os patch cords (rede: azul, cinza, amarelo; fibra: amarelo e água fina) que entram nos organizadores e descem
  // pelas laterais do rack. Cada rack junta os cabos da mesma cor numa só malha (rápido de renderizar).
  const U = 0.0445, LARG = 0.482, FR = RACK.d / 2 + 0.012;   // 19 polegadas; frente dos equipamentos
  function juntaGeo(lista) {
    let nv = 0, ni = 0; lista.forEach(g => { nv += g.attributes.position.count; ni += g.index.count; });
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni); let ov = 0, oi = 0;
    lista.forEach(g => { pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3); const ix = g.index.array; for (let k = 0; k < ix.length; k++) idx[oi + k] = ix[k] + ov; ov += g.attributes.position.count; oi += ix.length; g.dispose(); });
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
  }
  // desenha o frontal e devolve onde ficam as portas (u, v de 0 a 1, a partir do canto de cima à esquerda)
  function frontal(tipo, nU, sem) {
    const W = 768, Hh = Math.round(W * nU * U / LARG), portas = [], leds = [];
    const t = tex(W, Hh, (q) => {
      const gr = q.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, tipo === 'servidor' ? '#3a404a' : '#2b3038'); gr.addColorStop(1, '#1d2128'); q.fillStyle = gr; q.fillRect(0, 0, W, Hh);
      q.fillStyle = '#9aa1ab'; [[0, 0], [W - 22, 0]].forEach(([x]) => q.fillRect(x, 0, 22, Hh));   // orelhas de fixação
      q.fillStyle = '#5a616b'; for (let y = 8; y < Hh; y += 14) { q.beginPath(); q.arc(11, y, 3, 0, 7); q.arc(W - 11, y, 3, 0, 7); q.fill(); }
      const rj = (x, y, w, h) => { q.fillStyle = '#07080a'; q.fillRect(x, y, w, h); q.fillStyle = '#c9a33a'; for (let k = 0; k < 4; k++) q.fillRect(x + 3 + k * (w - 6) / 4, y + 2, (w - 6) / 6, 3); portas.push([(x + w / 2) / W, (y + h / 2) / Hh, 'rj']); };
      const sfp = (x, y, w, h, cor) => { q.fillStyle = '#b8bec6'; q.fillRect(x, y, w, h); q.fillStyle = '#0b0c0f'; q.fillRect(x + 3, y + 3, w - 6, h - 6); if (cor) { q.fillStyle = cor; q.fillRect(x + 4, y + 4, w - 8, 4); } portas.push([(x + w / 2) / W, (y + h / 2) / Hh, 'sfp']); };
      const led = (x, y) => { leds.push([x / W, y / Hh]); };
      const nome = (txt, x, y, cor) => { q.fillStyle = cor || '#c9d1db'; q.font = 'bold 20px "DejaVu Sans", sans-serif'; q.fillText(txt, x, y); };
      if (tipo === 'switch') {
        nome('48x GE  4x SFP+', 34, Hh - 10, '#8f98a4');
        for (let b = 0; b < 4; b++) for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) rj(150 + b * 120 + c * 19, 6 + r * (Hh / 2 - 4), 16, Hh / 2 - 10);
        for (let k = 0; k < 4; k++) sfp(650 + k * 22, 10, 19, Hh - 22);
        for (let k = 0; k < 4; k++) led(60 + k * 16, 16);
      } else if (tipo === 'patch') {
        q.fillStyle = '#121418'; q.fillRect(22, 0, W - 44, Hh);
        for (let c = 0; c < 24; c++) { rj(70 + c * 26 + Math.floor(c / 6) * 12, 8, 20, Hh - 22); q.fillStyle = '#e8ecf2'; q.font = 'bold 9px sans-serif'; q.fillText(String(c + 1), 74 + c * 26 + Math.floor(c / 6) * 12, Hh - 3); }
      } else if (tipo === 'servidor') {
        for (let k = 0; k < 8; k++) { const x = 40 + k * 66; q.fillStyle = '#23272e'; q.fillRect(x, 8, 60, Hh - 16); q.fillStyle = '#c6ccd4'; q.fillRect(x + 4, 12, 52, 8); led(x + 50, Hh - 16); }
        q.fillStyle = '#121418'; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { q.beginPath(); q.arc(600 + i * 15, 18 + j * (Hh - 30) / 3, 4, 0, 7); q.fill(); }
        nome('SRV', 620, Hh - 8, '#8f98a4'); led(700, 20); led(720, 20);
      } else if (tipo === 'olt') {
        nome('OLT  GPON', 40, 28, '#ffd400');
        for (let c = 0; c < 12; c++) { const x = 44 + c * 56; q.fillStyle = '#353b45'; q.fillRect(x, 40, 50, Hh - 70); q.fillStyle = '#8c939e'; q.fillRect(x + 4, Hh - 44, 42, 12); if (c < 2) { q.fillStyle = '#1a3a6a'; q.fillRect(x + 6, 60, 38, 60); led(x + 12, 50); continue; } for (let k = 0; k < 16; k++) sfp(x + 9 + (k % 2) * 17, 56 + Math.floor(k / 2) * ((Hh - 120) / 8), 15, (Hh - 120) / 8 - 4, '#3dff9a'); led(x + 40, 48); }
      } else if (tipo === 'roteador') {
        nome('CONCENTRADOR  BNG', 40, 28, '#19c3ff');
        for (let r = 0; r < 4; r++) { const y = 42 + r * ((Hh - 60) / 4); q.fillStyle = '#353b45'; q.fillRect(36, y, W - 72, (Hh - 60) / 4 - 8); for (let k = 0; k < 10; k++) sfp(60 + k * 40, y + 10, 32, (Hh - 60) / 4 - 28, k < 6 ? '#19c3ff' : null); led(500, y + 18); led(520, y + 18); }
      } else if (tipo === 'dio') {
        nome('DIO', 34, 28, '#ffd400');
        for (let r = 0; r < 2; r++) for (let c = 0; c < 12; c++) { const x = 120 + c * 48, y = 14 + r * (Hh / 2 - 6); q.fillStyle = c % 2 ? '#2f6fe0' : '#2fbf5a'; q.fillRect(x, y, 30, Hh / 2 - 22); portas.push([(x + 15) / W, (y + (Hh / 2 - 22) / 2) / Hh, 'sc']); }
      } else {   // tampa cega com ventilação
        q.fillStyle = '#121418'; for (let i = 0; i < 40; i++) q.fillRect(60 + i * 16, Hh * 0.3, 8, Hh * 0.4);
      }
    });
    return { t, portas, leds, hh: nU * U };
  }
  function rack(lado, z, tipo) {
    const g = new THREE.Group(); CENA.add(g); g.position.set(lado * (FRENTE_X + RACK.d / 2), 0, z); g.rotation.y = lado < 0 ? Math.PI / 2 : -Math.PI / 2; g.userData.nome = tipo || ('rack' + (lado < 0 ? 'E' : 'D') + z.toFixed(2));
    // no grupo: +z local = frente do rack (virada para o corredor)
    const preto = std(0x1b1f25, { metalness: 0.4, roughness: 0.55 }), trilho = std(0x9aa1ab, { metalness: 0.7, roughness: 0.35 });
    m(new THREE.BoxGeometry(RACK.w, RACK.h, RACK.d), preto, 0, RACK.h / 2, 0, g);
    m(new THREE.BoxGeometry(RACK.w + 0.02, 0.06, RACK.d + 0.02), std(0x2a2f37, { metalness: 0.5 }), 0, RACK.h - 0.03 + 0.001, 0, g);   // teto do rack (1 cm além das laterais: na mesma largura as faces piscavam)
    [-1, 1].forEach(sx => m(new THREE.BoxGeometry(0.03, RACK.h - 0.1, 0.02), trilho, sx * (LARG / 2 + 0.012), RACK.h / 2, FR - 0.004, g));   // trilhos com furação
    const leds = [], cabos = {}, add = (cor, geo) => { (cabos[cor] = cabos[cor] || []).push(geo); };
    const cord = (pts, r, cor) => add(cor, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5), 18, r, 5, false));
    const s0 = hash(z * 7.3 + lado * 3.1);
    // organizador horizontal 1U: barra com dedos
    const organizador = (y) => { m(new THREE.BoxGeometry(LARG, U - 0.004, 0.02), std(0x15181d, { roughness: 0.6 }), 0, y + U / 2, FR, g); for (let k = 0; k < 13; k++) m(new THREE.BoxGeometry(0.008, U - 0.008, 0.05), std(0x15181d), -LARG / 2 + 0.02 + k * (LARG - 0.04) / 12, y + U / 2, FR + 0.035, g); return y + U / 2; };
    // equipamento com frontal desenhado; cabos saem das portas e mergulham no organizador (yOrg) rumo à lateral
    const equip = (y, tipoE, nU, yOrg, quota) => {
      const f = frontal(tipoE, nU), hh = f.hh;
      m(new THREE.BoxGeometry(LARG - 0.03, hh - 0.003, 0.6), std(0x23272e, { metalness: 0.5, roughness: 0.4 }), 0, y + hh / 2, FR - 0.31, g);
      m(new THREE.PlaneGeometry(LARG, hh - 0.003), std(0xffffff, { map: f.t, roughness: 0.45, metalness: 0.35 }), 0, y + hh / 2, FR + 0.001, g);
      f.leds.forEach(([u, v]) => leds.push(m(new THREE.BoxGeometry(0.004, 0.003, 0.002), bas(0x0a1a10, { toneMapped: false }), -LARG / 2 + u * LARG, y + hh - v * hh, FR + 0.003, g)));
      if (yOrg != null) f.portas.forEach(([u, v, k], i) => {
        if (hash(i * 3.7 + s0 * 11) > (quota || 0.75)) return;
        const px = -LARG / 2 + u * LARG, py = y + hh - v * hh, sx = px < 0 ? -1 : 1, fibra = k !== 'rj';
        const cor = fibra ? (k === 'sc' || tipoE === 'olt' ? 0xf0c419 : 0x6fd6e0) : [0x2f6fe0, 0x8e959e, 0xf0c419, 0x2f6fe0][Math.floor(hash(i + s0) * 4)];
        const r = fibra ? 0.0012 : 0.0022, dz = 0.03 + hash(i * 1.3) * 0.012;
        cord([V(px, py, FR + 0.004), V(px, py, FR + dz), V(px * 0.96, (py + yOrg) / 2, FR + dz + 0.008), V(px * 0.9, yOrg, FR + 0.045), V(sx * (LARG / 2 - 0.01), yOrg, FR + 0.045), V(sx * (LARG / 2 + 0.012), yOrg - 0.06, FR + 0.055)], r, cor);   // termina na frente do feixe lateral, sem entrar nele
      });
      return hh;
    };
    let y = 0.12;
    const pilha = tipo === 'OLT' ? [['dio', 2], ['org'], ['olt', 9], ['org'], ['switch', 1], ['org'], ['cego', 1], ['servidor', 2]]
      : tipo === 'concentrador' ? [['switch', 1], ['org'], ['roteador', 7], ['org'], ['patch', 1], ['org'], ['switch', 1], ['cego', 2]]
      : tipo === 'autenticacao' ? [['servidor', 2], ['servidor', 2], ['servidor', 2], ['org'], ['switch', 1], ['org'], ['patch', 1], ['cego', 1]]
      : (s0 > 0.5 ? [['servidor', 2], ['servidor', 2], ['cego', 1], ['org'], ['switch', 1], ['org'], ['patch', 1], ['org'], ['switch', 1]] : [['servidor', 2], ['cego', 1], ['servidor', 2], ['org'], ['patch', 1], ['org'], ['switch', 1], ['servidor', 2]]);
    // monta de baixo para cima; cada equipamento usa o organizador logo acima ou abaixo dele
    // completa até o alto do rack (prints q1: metade de cima vazia)
    const resto = s0 > 0.5 ? [['org'], ['switch', 1], ['org'], ['patch', 1], ['cego', 1], ['servidor', 2], ['servidor', 2], ['org'], ['switch', 1], ['org'], ['patch', 1], ['servidor', 2], ['servidor', 2], ['cego', 1], ['servidor', 2]]
      : [['servidor', 2], ['servidor', 2], ['org'], ['patch', 1], ['org'], ['switch', 1], ['cego', 1], ['servidor', 2], ['servidor', 2], ['org'], ['switch', 1], ['org'], ['patch', 1], ['servidor', 2], ['cego', 2]];
    const pos = []; pilha.concat(resto).forEach(([k, n]) => { const h = (k === 'org' ? U : n * U) + 0.004; if (y + h > RACK.h - 0.2) return; pos.push({ k, n, y }); y += h; });
    pos.forEach((p, i) => {
      if (p.k === 'org') { p.yo = organizador(p.y); return; }
      const viz = [pos[i + 1], pos[i - 1]].find(o => o && o.k === 'org');
      p.viz = viz;
    });
    pos.forEach(p => { if (p.k !== 'org') equip(p.y, p.k, p.n, p.viz ? p.viz.y + U / 2 : (p.k === 'servidor' ? p.y - 0.01 : null), p.k === 'servidor' ? 0.5 : p.k === 'olt' ? 0.8 : 0.72); });
    // feixes que descem pelas laterais até o piso
    [-1, 1].forEach(sx => { for (let k = 0; k < 5; k++) cord([V(sx * (LARG / 2 + 0.012 + k * 0.006), y, FR + 0.02 + k * 0.006), V(sx * (LARG / 2 + 0.012 + k * 0.006), 0.02, FR + 0.02 + k * 0.006)], 0.0025,   // 6 mm entre os cabos: a 3 mm eles se atravessavam
 [0x2f6fe0, 0x8e959e, 0xf0c419, 0x2f6fe0, 0x6fd6e0][k]); });
    Object.keys(cabos).forEach(c => m(juntaGeo(cabos[c]), std(+c, { roughness: 0.55 }), 0, 0, 0, g));
    if (tipo) { const p = m(new THREE.PlaneGeometry(RACK.w - 0.04, 0.15), bas(0xffffff, { map: placaTopo(tipo === 'autenticacao' ? 'AUTENTICAÇÃO' : tipo.toUpperCase(), tipo === 'OLT' ? '#ffd400' : tipo === 'concentrador' ? '#19c3ff' : '#3dff9a'), toneMapped: false }), 0, RACK.h - 0.1, RACK.d / 2 + 0.006, g); }
    M3._solidos.push(g); M3._fundo.push(g);
    return { g, leds, topo: V(lado * (FRENTE_X + 0.15), RACK.h + 0.02, z) };
  }
  function racks() {
    M3.R = {};
    ZR.forEach((z, i) => { [-1, 1].forEach(l => { const tipo = (l === OLT.lado && z === OLT.z) ? 'OLT' : (l === BNG.lado && z === BNG.z) ? 'concentrador' : (l === RADIUS.lado && z === RADIUS.z) ? 'autenticacao' : null; const r = rack(l, z, tipo); if (tipo) M3.R[tipo] = r; else (M3.R.outros = M3.R.outros || []).push(r); }); });
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans Mono", monospace`; q.fillText(txt, x, y); }
  function bancada() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'bancada';
    m(RB(1.5, 0.04, 0.65, 0.01), std(0xb8bec8, { metalness: 0.5, roughness: 0.4 }), 0, MESA_Y - 0.02, 1.2, g);
    [[-0.7, 0.92], [0.7, 0.92], [-0.7, 1.48], [0.7, 1.48]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.04, MESA_Y - 0.04, 0.04), std(0x5a616c, { metalness: 0.5 }), x, (MESA_Y - 0.04) / 2, z, g));
    M3._solidos.push(g);
    // ONU
    const o = new THREE.Group(); CENA.add(o); o.position.copy(ONU); o.userData.nome = 'onu';
    m(RB(0.18, 0.035, 0.13, 0.008), std(0xf2f2f4, { roughness: 0.4 }), 0, 0.0175, 0, o);
    LED = { pon: m(new THREE.BoxGeometry(0.008, 0.004, 0.003), bas(VERDE, { toneMapped: false }), -0.04, 0.025, 0.066, o), los: m(new THREE.BoxGeometry(0.008, 0.004, 0.003), bas(0x301010, { toneMapped: false }), -0.015, 0.025, 0.066, o) };
    M3._solidos.push(o);
    // roteador do cliente
    const r = new THREE.Group(); CENA.add(r); r.position.copy(RT); r.userData.nome = 'roteador';
    m(RB(0.24, 0.045, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0, 0.0225, 0, r);
    [-0.09, 0.09].forEach(x => m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(0x15171b), x, 0.13, -0.06, r));
    LED.wan = m(new THREE.BoxGeometry(0.01, 0.004, 0.003), bas(VERMELHO, { toneMapped: false }), 0.03, 0.03, 0.0815, r);
    LED.pwr = m(new THREE.BoxGeometry(0.008, 0.004, 0.003), bas(VERDE, { toneMapped: false }), -0.06, 0.03, 0.0815, r);
    M3._solidos.push(r);
    // notebook com o painel do roteador
    const n = new THREE.Group(); CENA.add(n); n.position.copy(NB); n.rotation.y = -0.25; n.userData.nome = 'notebook';
    m(RB(0.34, 0.016, 0.23, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.008, 0, n);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.115); tp.rotation.x = -0.18; n.add(tp);
    m(RB(0.34, 0.22, 0.008, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.11, 0, tp);
    const t = tela(1024, 640);
    M3._nbTela = m(new THREE.PlaneGeometry(0.316, 0.198), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.112, 0.0058, tp);
    M3._solidos.push(n);
    const cab = (q, tit) => { q.fillStyle = '#0d1118'; q.fillRect(0, 0, 1024, 640); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 70); linhaMono(q, 'Roteador · ' + tit, 24, 48, '#9fc4ff', 32); };
    const campo = (q, y, a, b, cor) => { linhaMono(q, a, 40, y, '#8a929e', 32); q.fillStyle = 'rgba(255,255,255,.06)'; q.fillRect(380, y - 42, 600, 58); linhaMono(q, b, 400, y, cor || '#e8ecf2', 34); };
    NBT = function (modo) {
      t.desenha(modo, (q) => {
        if (modo === 'desconectado' || modo === 'login' || modo === 'conectado') {
          cab(q, 'WAN · PPPoE');
          campo(q, 160, 'Usuário', 'cliente0457', modo === 'login' ? '#19c3ff' : null); campo(q, 250, 'Senha', '••••••••', modo === 'login' ? '#19c3ff' : null); campo(q, 340, 'VLAN', '100'); campo(q, 430, 'MTU', '1492');
          if (modo === 'conectado') { linhaMono(q, 'Status: Conectado', 40, 540, '#3dff9a', 40); linhaMono(q, 'IP 100.64.12.34', 560, 540, '#3dff9a', 36); }
          else linhaMono(q, modo === 'login' ? 'Status: Autenticando...' : 'Status: Desconectado', 40, 540, modo === 'login' ? '#ffb020' : '#ff5a4d', 40);
        } else if (modo === 'log_senha' || modo === 'log_vlan') {
          cab(q, 'Log do sistema');
          const L = modo === 'log_senha' ? [['PPPoE: PADI enviado', '#c9d2df'], ['PPPoE: PADO recebido', '#3dff9a'], ['PPPoE: sessão aberta', '#3dff9a'], ['PPP: autenticando', '#c9d2df'], ['PPP: falha de autenticação', '#ff5a4d']]
            : [['PPPoE: PADI enviado', '#c9d2df'], ['PPPoE: PADI enviado', '#c9d2df'], ['PPPoE: PADI enviado', '#c9d2df'], ['PPPoE: sem resposta (timeout)', '#ff5a4d']];
          L.forEach(([s, c], i) => linhaMono(q, s, 40, 150 + i * 80, c, 36));
        } else if (modo === 'mtu1500' || modo === 'mtu1492') {
          cab(q, 'WAN · avançado'); campo(q, 200, 'Conexão', 'PPPoE'); campo(q, 320, 'MTU', modo === 'mtu1500' ? '1500' : '1492', modo === 'mtu1500' ? '#ff5a4d' : '#3dff9a');
          linhaMono(q, modo === 'mtu1500' ? 'alguns sites não abrem' : 'certo para PPPoE', 40, 470, modo === 'mtu1500' ? '#ff5a4d' : '#3dff9a', 40);
        } else if (modo === 'site') {
          q.fillStyle = '#eef1f5'; q.fillRect(0, 0, 1024, 640); q.fillStyle = '#d5dae2'; q.fillRect(0, 0, 1024, 70); linhaMono(q, 'exemplo.com.br', 30, 48, '#3a4250', 30);
          q.fillStyle = '#2a6fd6'; q.fillRect(40, 110, 600, 50); q.fillStyle = '#c3c9d2'; q.fillRect(40, 190, 940, 22); q.fillRect(40, 230, 800, 22);
          q.fillStyle = 'rgba(0,0,0,.06)'; q.fillRect(40, 290, 940, 300); linhaMono(q, 'carregando...', 380, 460, '#8a929e', 36);
        } else if (modo === 'check') {
          cab(q, 'Checklist da visita');
          [['1', 'usuário e senha', '#3dff9a'], ['2', 'VLAN da internet', '#3dff9a'], ['3', 'MTU 1492', '#3dff9a']].forEach(([n, s, c], i) => { linhaMono(q, n + '.', 50, 200 + i * 120, '#ffb020', 48); linhaMono(q, s, 130, 200 + i * 120, '#e8ecf2', 48); linhaMono(q, '✓', 880, 200 + i * 120, c, 56); });
        }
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
  function cabo(pts, r, cor, raio) { const c = rota(pts, raio || 0.04); const o = m(new THREE.TubeGeometry(c, 300, r, 8, false), std(cor, { roughness: 0.5 })); M3._cabos.push({ c, r }); if (r > 0.0032) M3._alto.push(o); return c; }
  function calha() {
    // eletrocalha aramada amarela no alto do corredor, com a subida atrás da bancada
    const am = std(0xf0c419, { metalness: 0.3, roughness: 0.5 }), g = new THREE.Group(); CENA.add(g); g.userData.nome = 'calha';
    m(new THREE.BoxGeometry(0.3, 0.02, 5.6), am, 0, CALHA_Y - 0.06, -2.0, g);
    [-0.15, 0.15].forEach(x => m(new THREE.BoxGeometry(0.01, 0.1, 5.6), am, x, CALHA_Y - 0.01, -2.0, g));
    m(new THREE.BoxGeometry(0.12, CALHA_Y - MESA_Y, 0.08), std(0x5a616c, { metalness: 0.4 }), SUBIDA.x, MESA_Y + (CALHA_Y - MESA_Y) / 2, SUBIDA.z - 0.08, g);   // subida
    M3._fundo.push(g); M3._alto.push(g);
    // fibras: ONU -> subida -> calha; e as descidas da calha para a OLT, o concentrador e a autenticação
    const y0 = MESA_Y + 0.004;
    M3.FIBRA = cabo([V(ONU.x - 0.04, MESA_Y + 0.018, ONU.z - 0.066), V(ONU.x - 0.04, y0, ONU.z - 0.11), V(SUBIDA.x, y0, ONU.z - 0.11), V(SUBIDA.x, y0, SUBIDA.z - 0.02), V(SUBIDA.x, CALHA_Y - 0.03, SUBIDA.z - 0.02), V(-0.05, CALHA_Y - 0.03, SUBIDA.z - 0.02), V(-0.05, CALHA_Y - 0.03, -4.5)], 0.0035, 0xf0c419, 0.05);
    M3.PATCH = cabo([V(ONU.x + 0.09, MESA_Y + 0.018, ONU.z), V(ONU.x + 0.12, y0, ONU.z), V(RT.x - 0.14, y0, RT.z), V(RT.x - 0.12, MESA_Y + 0.022, RT.z)], 0.003, 0x2f6fe0, 0.02);
    ['OLT', 'concentrador', 'autenticacao'].forEach(n => { const r = M3.R[n], x = r.topo.x; cabo([V(Math.sign(x) * 0.05, CALHA_Y - 0.03, r.topo.z + 0.05), V(x, CALHA_Y - 0.03, r.topo.z + 0.05), V(x, r.topo.y + 0.01, r.topo.z + 0.05)], 0.0035, 0xf0c419, 0.06); });
  }
  // caixote do pacote (1500 bytes) e a tampa do PPPoE (8 bytes), em cima da bancada
  function caixote() {
    const g = new THREE.Group(); g.position.set(-0.15, MESA_Y + 0.2, 1.42); g.scale.setScalar(0.6); CENA.add(g);   // caixote baixo e menor, fora do painel (prints 1 e 2)
    const bx = m(new THREE.BoxGeometry(0.42, 0.3, 0.3), bas(CIANO, { transparent: true, opacity: 0.25, toneMapped: false }), 0, 0, 0, g);
    m(new THREE.BoxGeometry(0.42, 0.3, 0.3), bas(CIANO, { wireframe: true, toneMapped: false }), 0, 0, 0, bx);
    TAMPA = m(new THREE.BoxGeometry(0.42, 0.035, 0.3), bas(VERMELHO, { transparent: true, opacity: 0.85, toneMapped: false }), 0, 0.17, 0, g);
    CAIXAET = etiqueta(700); g.visible = false; g.userData.bx = bx; return g;
  }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.3, 0.3, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    const pecas = []; M3._solidos.forEach(o => o.traverse(k => { if (k.isMesh) { k.geometry.computeBoundingBox(); pecas.push(k); } }));
    CENA.updateMatrixWorld(true);
    const out = { cabo_x_peca: [] };
    M3._cabos.forEach((cb, ci) => { const L = cb.c.getLength(); for (let i = 0; i <= 500; i++) { const u = i / 500; if (Math.min(u, 1 - u) * L < 0.05) continue; const p = cb.c.getPointAt(u);
      pecas.forEach(k => { const q = k.worldToLocal(p.clone()); if (k.geometry.boundingBox.clone().expandByScalar(cb.r * 0.9).containsPoint(q)) { let o = k; while (o && !o.userData.nome) o = o.parent; const n = ci + ':' + (o ? o.userData.nome : '?'); if (!out.cabo_x_peca.includes(n)) out.cabo_x_peca.push(n); } }); } });
    return out;
  };

  // ---------------------------------------------------------------- caminho do pacote
  let CAM_RT_BNG, CAM_BNG_RAD, CAM_RT_OLT;
  function caminhos() {
    if (CAM_RT_BNG) return;
    const yc = CALHA_Y + 0.08, bng = M3.R.concentrador.topo, rad = M3.R.autenticacao.topo, olt = M3.R.OLT.topo;
    const base = [V(RT.x, MESA_Y + 0.08, RT.z), V(ONU.x, MESA_Y + 0.08, ONU.z), V(SUBIDA.x, MESA_Y + 0.08, SUBIDA.z), V(SUBIDA.x, yc, SUBIDA.z), V(0, yc, SUBIDA.z - 0.3)];
    CAM_RT_OLT = rota(base.concat([V(0, yc, olt.z), V(olt.x, yc, olt.z), V(olt.x, olt.y + 0.1, olt.z)]), 0.12);
    CAM_RT_BNG = rota(base.concat([V(0, yc, olt.z), V(olt.x * 0.5, yc, olt.z), V(0, yc, bng.z + 0.2), V(0, yc, bng.z), V(bng.x, yc, bng.z), V(bng.x, bng.y + 0.1, bng.z)]), 0.12);
    CAM_BNG_RAD = rota([V(bng.x, bng.y + 0.1, bng.z), V(bng.x, yc, bng.z), V(0, yc, bng.z), V(0, yc, rad.z), V(rad.x, yc, rad.z), V(rad.x, rad.y + 0.1, rad.z)], 0.12);
  }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const BANCADA = { pos: V(0.1, 1.42, 2.15), alvo: V(-0.1, 0.98, 1.1) };
  const CORREDOR = { pos: V(0.15, 2.05, 3.0), alvo: V(0, 1.25, -2.6) };
  const ALTO = { pos: V(0.35, 2.75, 2.2), alvo: V(0, 1.0, -2.4) };
  const BNG_PLANO = { pos: V(-0.45, 1.55, -0.7), alvo: V(0.9, 1.25, -2.3) };
  const RAD_PLANO = { pos: V(0.5, 1.6, -1.3), alvo: V(-0.9, 1.2, -2.95) };
  const NB_FRENTE = (dist) => ({ pos: NB_TELA.clone().addScaledVector(NB_N, dist), alvo: NB_TELA.clone().add(V(0, -0.03, 0)) });
  const RT_FRENTE = { pos: V(-0.15, 1.42, 2.4), alvo: V(-0.15, 1.08, 1.12) };   // ONU e roteador inteiros, abaixo do título (prints 1: cortados na borda)
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return mistura(RT_FRENTE, { pos: V(-0.13, 1.38, 2.25), alvo: V(-0.15, 1.08, 1.12) }, s);   // PON verde e o LED de internet vermelho
      case 'o_que': return NB_FRENTE(0.8 - 0.05 * s);
      case 'descoberta': return mistura(CORREDOR, ALTO, s);
      case 'autentica': return mistura(BNG_PLANO, RAD_PLANO, s);
      case 'ip': return mistura(ALTO, BANCADA, s);
      case 'erro_senha': return mistura(RAD_PLANO, { pos: V(0.45, 1.5, -1.6), alvo: V(-0.9, 1.15, -2.95) }, s);
      case 'erro_vlan': return mistura(CORREDOR, { pos: V(0.4, 1.9, 0.2), alvo: V(-0.9, 1.3, -1.65) }, s);
      case 'mtu': return NB_FRENTE(0.8 - 0.05 * s);
      case 'por_que_mtu': return mistura({ pos: V(0.05, 1.6, 2.9), alvo: V(-0.1, 1.2, 1.3) }, { pos: V(0.0, 1.55, 2.75), alvo: V(-0.1, 1.2, 1.3) }, s);   // mais longe: caixote inteiro e etiqueta no quadro (prints 3)
      case 'sintoma_mtu': return mistura(BANCADA, ALTO, s);
      case 'dica': return NB_FRENTE(0.8 - 0.05 * s);
      case 'resumo': return mistura(CORREDOR, ALTO, s);
      case 'proximo_ep': return mistura(CORREDOR, { pos: V(0.2, 1.8, 2.2), alvo: V(0, 1.1, -2.8) }, s);   // a calha some neste plano: batia no título (prints 1 e 2)
      default: return CORREDOR;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function voa(c, u, cor, tam) { if (u < 0 || u > 1) return; pulso(c.getPointAt(u), cor, 0.95, tam); for (let k = 1; k <= 4; k++) { const v = u - 0.012 * k; if (v >= 0) pulso(c.getPointAt(v), cor, 0.55 - 0.1 * k, tam * (1 - 0.15 * k)); } }
  M3.render = function (t, seg) {
    caminhos();
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; PULSOS.forEach(p => { p.visible = false; }); XIS.material.opacity = 0; ET.nb.material.opacity = 0; CAIXAET.material.opacity = 0; CAIXA.visible = false;
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    let nb = 'desconectado', wan = VERMELHO, rad = null;
    if (id === 'gancho') nb = 'desconectado';
    else if (id === 'o_que') nb = 'login';
    else if (id === 'descoberta') {
      // PADI do roteador ao concentrador, PADO de volta, e a sessão combinada
      const f = mod(lt, 3.2) / 3.2; voa(CAM_RT_BNG, f < 0.5 ? f * 2 : 2 - f * 2, f < 0.5 ? CIANO : VERDE, 0.11); nb = 'login';
    } else if (id === 'autentica') {
      const f = mod(lt, 2.6) / 2.6; voa(CAM_BNG_RAD, f < 0.55 ? f / 0.55 : 1 - (f - 0.55) / 0.45, f < 0.55 ? AMBAR : VERDE, 0.11); rad = f > 0.5 ? VERDE : null; nb = 'login';
    } else if (id === 'ip') {
      const f = clamp(lt / Math.max(1.5, d * 0.5)); voa(CAM_RT_BNG, 1 - f, VERDE, 0.12); if (f >= 1) { wan = VERDE; nb = 'conectado'; } else nb = 'login';
    } else if (id === 'erro_senha') {
      const f = mod(lt, 2.6) / 2.6; voa(CAM_BNG_RAD, f < 0.55 ? f / 0.55 : 1 - (f - 0.55) / 0.45, f < 0.55 ? AMBAR : VERMELHO, 0.11); rad = f > 0.5 ? VERMELHO : null; nb = 'log_senha';
    } else if (id === 'erro_vlan') {
      // o pedido chega na OLT e morre ali: o concentrador nunca vê
      const f = mod(lt, 2.4) / 2.4; voa(CAM_RT_OLT, Math.min(1, f * 1.25), CIANO, 0.11);
      if (f > 0.75) { XIS.material.opacity = 0.95; XIS.position.set(-0.82, 1.0, OLT.z); } nb = 'log_vlan';   // X na frente da OLT, à meia altura (prints 1: subia até o selo do topo)
    } else if (id === 'mtu') nb = lt > quando(seg, 'mil') ? 'mtu1492' : 'mtu1500';
    else if (id === 'por_que_mtu') {
      // o caixote de 1500 recebe a tampa de 8 bytes e precisa encolher para caber: 1492
      CAIXA.visible = true; const tm = quando(seg, 'oito'), tz = quando(seg, 'menos'), k = ease(clamp((lt - tm + 0.3) / 0.8)), enc = ease(clamp((lt - tz) / 1.0));
      TAMPA.position.y = 0.45 - 0.28 * k; CAIXA.userData.bx.scale.y = 1 - 0.12 * enc; CAIXA.userData.bx.position.y = -0.018 * enc;
      ap(CAIXAET, 0.2, enc > 0.5 ? '1492 + 8 = 1500' : k > 0.5 ? '1500 + 8: não cabe' : 'pacote: 1500', enc > 0.5 ? '#3dff9a' : k > 0.5 ? '#ff5a4d' : '#19c3ff');
      CAIXAET.position.copy(CAIXA.position.clone().add(V(0, -0.16, 0.1))); wan = VERDE; nb = 'conectado';
    } else if (id === 'sintoma_mtu') {
      // o ping (pequeno) passa; o pacote grande bate e volta
      const f = mod(lt, 2.4) / 2.4; voa(CAM_RT_BNG, f, VERDE, 0.07); const g = mod(lt + 1.2, 2.4) / 2.4; voa(CAM_RT_BNG, g < 0.6 ? g / 0.6 * 0.8 : 0.8 - (g - 0.6) / 0.4 * 0.8, g < 0.6 ? AMBAR : VERMELHO, 0.16); wan = VERDE; nb = 'site';
    } else if (id === 'dica') { nb = 'check'; wan = VERDE; }
    else if (id === 'resumo' || id === 'proximo_ep') { const f = mod(lt, 3) / 3; voa(CAM_RT_BNG, f, VERDE, 0.1); wan = VERDE; nb = 'conectado'; }
    NBT(nb);
    LED.wan.material.color.setHex(wan);
    // LEDs dos racks piscando; o servidor de autenticação responde verde ou vermelho
    [M3.R.OLT, M3.R.concentrador, M3.R.autenticacao].concat(M3.R.outros).forEach((r, i) => r.leds.forEach((l, j) => l.material.color.setHex(Math.floor(t * 6 + hash(i * 17 + j) * 7) % 3 ? VERDE : 0x0e2a16)));
    if (rad) M3.R.autenticacao.leds.forEach(l => l.material.color.setHex(rad));
    // closes na bancada e no notebook: racks e calha somem (nada atrás do título)
    const close = ['gancho', 'o_que', 'mtu', 'dica'].includes(id); M3._fundo.forEach(o => { o.visible = !close; });
    M3._alto.forEach(o => { o.visible = !(close || id === 'proximo_ep'); });   // calha e fibras: cruzavam o título (prints 2 e 4)
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    [ET.nb, CAIXAET].forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.034 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes21 = M3;
})();
