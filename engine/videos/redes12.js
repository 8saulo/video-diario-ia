/* Cena própria do episódio #12 da série "Redes na Prática" (Cabo de rede: 100 ou 1 giga?) — 06/12.
   Feita em código (Three.js), em tamanho real e em macro:
   - a bancada do cliente: roteador com as portas na frente (LED âmbar = 100, verde = 1000), notebook com o teste de
     velocidade (94) e o status da placa, testador de cabo com os 8 LEDs e um switch pequeno (gancho do #13);
   - o cabo aberto em macro: capa cortada e os 4 pares trançados (passo de torção diferente em cada par). A luz corre só
     no laranja e no verde em 100 e nos quatro em 1000; o par azul rompido solta faísca e o link cai para 100;
   - o conector RJ45 gigante e transparente com os 8 fios no padrão T568B e o destrançado curto até os contatos;
   - dois cabos com a capa impressa (CAT5e e CAT6) e o corte do condutor (cobre maciço x alumínio cobreado, CCA);
   - o corredor de 100 m: o cabo no chão com marcas a cada 10 m e a placa vermelha no limite.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, MESA, MACRO, RJG, CATG, CORR;
  let TELA, LEDS_RT, TESTER, SWLEDS, PULSOS, PARES, FAISCA, ET;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, COBRE = 0xd07a3a;
  const COR_PAR = { laranja: 0xff7a1a, verde: 0x22b14c, azul: 0x2f6fe0, marrom: 0x7a4a2a };
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || MESA).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, pai, seg, rad) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 48, r, rad || 10, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  const hex = (c) => '#' + c.toString(16).padStart(6, '0');
  function etiqueta(txt, cor, alt, pai, larg) {
    const L = larg || 512, k = canvasTex(L, 128), g = k.g;
    g.font = 'bold 60px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8,12,18,.84)'; g.beginPath(); g.roundRect(6, 14, L - 12, 100, 50); g.fill();
    g.strokeStyle = cor; g.lineWidth = 5; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false })); s.renderOrder = 20;
    s.scale.set(alt * L / 128, alt, 1); s.userData.asp = L / 128; (pai || S).add(s); return s;
  }
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w).startsWith(k)) return Math.max(0, w.s - t0);
    const tx = String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), i = tx.indexOf(k);
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- posições (metros)
  const TAMPO = 0.75, RT = V(-0.30, TAMPO + 0.027, -0.15), NB = V(0.22, TAMPO, -0.05), TS = V(-0.05, TAMPO, 0.15), SWP = V(0.0, TAMPO, -0.36);
  const P_MACRO = V(0, 0, 300), P_RJ = V(300, 0, 0), P_CAT = V(300, 0, 300), P_CORR = V(0, 0, -300);
  // pares no macro: [nome, z, passo de torção]; azul = pinos 4 e 5 (o que rompe)
  const PAR_DEF = [['laranja', -0.75, 1.15], ['verde', -0.25, 1.5], ['azul', 0.25, 1.32], ['marrom', 0.75, 1.72]];
  const PX0 = -4.6, PX1 = 6.0, PY = 1.0, PR = 0.075, GAP = [1.3, 1.62];
  const T568B = ['wlaranja', 'laranja', 'wverde', 'azul', 'wazul', 'verde', 'wmarrom', 'marrom'];

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['roteador', 'cabo', 'conector', 'testador', 'pc', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x0a0e15);
    MESA = new THREE.Group(); MACRO = new THREE.Group(); RJG = new THREE.Group(); CATG = new THREE.Group(); CORR = new THREE.Group();
    S.add(MESA, MACRO, RJG, CATG, CORR); MACRO.position.copy(P_MACRO); RJG.position.copy(P_RJ); CATG.position.copy(P_CAT); CORR.position.copy(P_CORR);
    M3._solidos = []; M3._moveis = [];
    bancada(); LEDS_RT = roteador(); TELA = notebook(); caboPatch(); TESTER = testador(); SWLEDS = switchPequeno();
    PARES = caboAberto(); conectorRJ45(); capasECorte(); corredor(); ET = rotulos();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.005, 400);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- bancada do cliente
  function bancada() {
    const P = MESA;
    P.add(new THREE.HemisphereLight(0xdfe6f5, 0x2a2420, 1.0));
    const ab = new THREE.PointLight(0xffd6a0, 3, 3, 1.6); ab.position.set(0.5, 1.5, 0.6); P.add(ab);
    const fr = new THREE.SpotLight(0xffffff, 6, 3, 0.7, 0.5, 1.3); fr.position.set(-0.3, 1.6, 0.9); fr.target.position.set(-0.05, TAMPO, -0.1); P.add(fr, fr.target);
    m(new THREE.PlaneGeometry(6, 4), std(0x3a2c22, { roughness: 0.8 }), 0, 0, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(6, 3), std(0x2c3442, { roughness: 0.95 }), 0, 1.5, -0.5, P);   // parede escura: contraste com o título
    const madeira = tex(512, 256, (g) => { g.fillStyle = '#8a6038'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(60,35,15,${0.08 + hash(i) * 0.12})`; g.lineWidth = 1 + hash(i + 3) * 2; g.beginPath(); const y = hash(i + 7) * 256; g.moveTo(0, y); g.bezierCurveTo(170, y + 8 * Math.sin(i), 340, y - 6, 512, y + 4); g.stroke(); } });
    m(RB(1.5, 0.04, 0.9, 0.01), std(0xffffff, { map: madeira, roughness: 0.55 }), 0, TAMPO - 0.02, -0.03, P);   // fundo do tampo a 2 cm da parede (encostado, piscava)
    [[-0.7, -0.45], [0.7, -0.45], [-0.7, 0.35], [0.7, 0.35]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.04, TAMPO - 0.04, 0.04), std(0x2a2d33, { metalness: 0.4 }), x, (TAMPO - 0.04) / 2, z, P));
  }
  function roteador() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(RT); g.userData.nome = 'roteador';
    m(RB(0.24, 0.05, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0, 0, 0, g);   // 5 cm: a placa das portas cabe inteira acima do tampo (antes descia para dentro da mesa)
    [-0.09, 0.09].forEach(x => { const a = m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(0x15171b), x, 0.105, -0.07, g); a.rotation.x = -0.15; });
    // frente com as portas: WAN (amarela) e LAN 1 a 4; dois LEDs em cima de cada uma
    const leds = [];
    const placa = tex(1024, 200, (q) => { q.fillStyle = '#15171b'; q.fillRect(0, 0, 1024, 200); q.fillStyle = '#c9d2df'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.textAlign = 'center';
      ['WAN', 'LAN1', 'LAN2', 'LAN3', 'LAN4'].forEach((n, i) => q.fillText(n, 212 + i * 128, 190)); q.textAlign = 'left'; q.fillStyle = '#ffb020'; q.font = 'bold 44px "DejaVu Sans", sans-serif'; q.fillText('10/100', 18, 60); });
    m(new THREE.PlaneGeometry(0.22, 0.044), bas(0xffffff, { map: placa }), 0, -0.001, 0.0812, g);   // base em y −0,023: 2 mm acima do fundo do corpo
    for (let i = 0; i < 5; i++) {
      const x = -0.075 + i * 0.03;
      m(new THREE.BoxGeometry(0.018, 0.014, 0.006), bas(0x050608), x, -0.004, 0.083, g);
      m(new THREE.BoxGeometry(0.014, 0.002, 0.002), bas(0xb08a38), x, 0.001, 0.0865, g);
      if (i === 0) m(new THREE.BoxGeometry(0.019, 0.0015, 0.004), bas(0xf2c230), x, -0.0115, 0.0865, g);
      const led = m(new THREE.BoxGeometry(0.005, 0.003, 0.003), bas(0x0a1a10, { toneMapped: false }), x - 0.005, 0.0095, 0.0845, g);   // fundo 2 mm à frente da placa: não divide o plano com ela
      leds.push(led);
    }
    M3._solidos.push(g); return leds;
  }
  function notebook() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(NB); g.userData.nome = 'notebook';
    m(RB(0.32, 0.016, 0.22, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.008, 0, g);
    m(new THREE.PlaneGeometry(0.27, 0.11), std(0x14171c), 0, 0.0178, 0.02, g).rotation.x = -Math.PI / 2;
    m(new THREE.BoxGeometry(0.004, 0.006, 0.014), bas(0x050608), -0.161, 0.008, -0.03, g);   // porta de rede na lateral
    const tampa = new THREE.Group(); tampa.position.set(0, 0.016, -0.11); tampa.rotation.x = -0.22; g.add(tampa);
    m(RB(0.32, 0.21, 0.008, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.105, 0, tampa);
    const t = canvasTex(1024, 640);
    m(new THREE.PlaneGeometry(0.296, 0.185), bas(0xffffff, { map: t.t, toneMapped: false }), 0, 0.107, 0.0058, tampa);   // 1,8 mm à frente da tampa (0,2 mm piscava)
    let ultimo = '';
    function desenha(modo, gbps) {
      const chave = modo + gbps; if (chave === ultimo) return; ultimo = chave;
      const q = t.g; q.fillStyle = '#0b1220'; q.fillRect(0, 0, 1024, 640);
      if (modo === 'teste') {
        q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 80); q.fillStyle = '#9fc4ff'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.fillText('Teste de velocidade', 30, 54);
        q.fillStyle = '#9aa7b6'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.fillText('Plano: 500 Mega', 40, 160);
        q.textAlign = 'center'; q.fillStyle = '#ffb020'; q.font = 'bold 230px "DejaVu Sans", sans-serif'; q.fillText('94', 512, 420);
        q.font = 'bold 56px "DejaVu Sans", sans-serif'; q.fillText('Mbps download', 512, 520); q.textAlign = 'left';
      } else {
        q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 80); q.fillStyle = '#9fc4ff'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.fillText('Status da conexão Ethernet', 30, 54);
        q.font = 'bold 46px "DejaVu Sans Mono", monospace';
        q.fillStyle = '#9aa7b6'; q.fillText('Mídia', 40, 190); q.fillStyle = '#e8ecf2'; q.fillText('conectada', 420, 190);
        q.fillStyle = '#9aa7b6'; q.fillText('Velocidade', 40, 300);
        q.fillStyle = gbps ? '#3dff9a' : '#ffb020'; q.fillRect(410, 240, 400, 82); q.fillStyle = '#0b0d12'; q.fillText(gbps ? '1,0 Gbps' : '100 Mbps', 440, 298);
        q.fillStyle = gbps ? 'rgba(61,255,154,.15)' : 'rgba(255,176,32,.15)'; q.fillRect(30, 430, 964, 110);
        q.fillStyle = gbps ? '#3dff9a' : '#ffb020'; q.font = 'bold 50px "DejaVu Sans", sans-serif'; q.fillText(gbps ? '✓ gigabit: 4 pares' : '⚠ negociou em 100', 60, 503);
      }
      t.t.needsUpdate = true;
    }
    desenha('teste', false); M3._solidos.push(g); return { desenha };
  }
  function plugue(pai, x, y, z, rotY) {   // RJ45 de verdade (11,7 × 8 × 22 mm) com a capinha
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY || 0; pai.add(g);
    m(new THREE.BoxGeometry(0.0117, 0.008, 0.016), std(0xcfe6ff, { transparent: true, opacity: 0.75, roughness: 0.15 }), 0, 0, 0, g);
    m(new THREE.BoxGeometry(0.013, 0.01, 0.014), std(0x2f6fe0, { roughness: 0.5 }), 0, 0, 0.014, g);
    return g;
  }
  function caboPatch() {
    const azul = std(0x2f6fe0, { roughness: 0.45 });
    const lan1 = V(RT.x - 0.045, RT.y - 0.004, RT.z + 0.092);
    tubo([V(lan1.x, lan1.y, lan1.z + 0.02), V(lan1.x + 0.01, TAMPO + 0.008, lan1.z + 0.09), V(-0.05, TAMPO + 0.003, 0.0), V(0.03, TAMPO + 0.004, -0.04), V(NB.x - 0.185, NB.y + 0.008, NB.z - 0.03)], 0.0025, azul, MESA, 60);
    plugue(MESA, lan1.x, lan1.y, lan1.z + 0.006, 0);
    plugue(MESA, NB.x - 0.172, NB.y + 0.008, NB.z - 0.03, Math.PI / 2);
  }
  function testador() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(TS); g.userData.nome = 'testador';
    const un = (x, nome, larg) => {
      m(RB(larg, 0.022, 0.12, 0.006), std(0x24282f, { roughness: 0.45 }), x, 0.011, 0, g);
      m(RB(larg * 0.92, 0.004, 0.11, 0.003), std(0xf2b630, { roughness: 0.4 }), x, 0.0005, 0, g);
      const pl = tex(256, 512, (q) => { q.fillStyle = '#24282f'; q.fillRect(0, 0, 256, 512); q.fillStyle = '#c9d2df'; q.font = 'bold 44px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(nome, 128, 60);
        q.font = 'bold 34px "DejaVu Sans", sans-serif'; for (let i = 0; i < 8; i++) q.fillText(String(i + 1), 70, 120 + i * 46); });
      const p = m(new THREE.PlaneGeometry(larg * 0.9, 0.11), bas(0xffffff, { map: pl }), x, 0.0233, 0, g); p.rotation.x = -Math.PI / 2;
      const leds = [];
      for (let i = 0; i < 8; i++) { const l = m(new THREE.BoxGeometry(0.014, 0.004, 0.0075), bas(0x0d2414, { toneMapped: false }), x + 0.014, 0.0238, -0.0425 + i * 0.0098, g); leds.push(l); }
      return leds;
    };
    const mestre = un(-0.06, 'MASTER', 0.07), remoto = un(0.06, 'REMOTO', 0.06);
    const cinza = std(0x9aa3ad, { roughness: 0.5 });
    tubo([V(-0.06, 0.012, -0.065), V(-0.05, 0.004, -0.11), V(0.0, 0.004, -0.13), V(0.05, 0.004, -0.11), V(0.06, 0.012, -0.065)], 0.0028, cinza, g, 40);
    const faisca = glow(VERMELHO, 0.03, 0); faisca.position.set(0.072, 0.03, -0.02); g.add(faisca);
    M3._solidos.push(g); return { mestre, remoto, faisca };
  }
  function switchPequeno() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(SWP); g.position.y += 0.015; g.userData.nome = 'switch';
    m(RB(0.2, 0.03, 0.1, 0.006), std(0xc9ced6, { metalness: 0.6, roughness: 0.35 }), 0, 0, 0, g);
    const leds = [];
    for (let i = 0; i < 8; i++) { const x = -0.077 + i * 0.022;
      m(new THREE.BoxGeometry(0.016, 0.013, 0.004), bas(0x050608), x, -0.003, 0.0505, g);
      leds.push(m(new THREE.BoxGeometry(0.004, 0.0025, 0.002), bas(0x0a1a10, { toneMapped: false }), x, 0.009, 0.0515, g)); }
    M3._solidos.push(g); return leds;
  }

  // ---------------------------------------------------------------- cabo aberto em macro (4 pares trançados)
  const LISTRA = {};
  function fioTex(cor, branco) {
    const k = cor + (branco ? 'w' : '');
    if (LISTRA[k]) return LISTRA[k];
    return (LISTRA[k] = tex(64, 64, (q) => { q.fillStyle = branco ? '#eef0ee' : hex(cor); q.fillRect(0, 0, 64, 64); if (branco) { q.fillStyle = hex(cor); for (let i = -64; i < 64; i += 22) { q.beginPath(); q.moveTo(i, 0); q.lineTo(i + 10, 0); q.lineTo(i + 74, 64); q.lineTo(i + 64, 64); q.fill(); } } }, [30, 1]));
  }
  function helice(z, passo, fase, x0, x1) { const p = []; for (let x = x0; x <= x1 + 1e-6; x += 0.05) { const a = 2 * Math.PI * x / passo + fase; p.push(V(x, PY + PR * Math.cos(a), z + PR * Math.sin(a))); } return p; }
  function caboAberto() {
    const P = MACRO;
    P.add(new THREE.HemisphereLight(0xc8d6ef, 0x15181d, 1.2));
    const k = new THREE.DirectionalLight(0xffffff, 1.6); k.position.set(-3, 6, 5); P.add(k);
    const l2 = new THREE.PointLight(0x9fc4ff, 8, 14, 1.4); l2.position.set(3, 3, 3); P.add(l2);
    m(new THREE.PlaneGeometry(40, 20), std(0x161b22, { roughness: 0.9 }), 0, 0, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(40, 12), std(0x1c2330, { roughness: 0.95 }), 0, 6, -6, P);
    // capa cortada (cinza) com a ponta aberta
    const capa = std(0x9aa3ad, { roughness: 0.55, side: THREE.DoubleSide });
    const cp = m(new THREE.CylinderGeometry(1.0, 1.0, 5.0, 40, 1, true), capa, PX0 - 2.1, PY, 0, P); cp.rotation.z = Math.PI / 2;
    const anel = m(new THREE.RingGeometry(0.94, 1.0, 40), std(0x7d8692, { side: THREE.DoubleSide }), PX0 + 0.4, PY, 0, P); anel.rotation.y = Math.PI / 2;
    const pares = [];
    PAR_DEF.forEach(([nome, z, passo], j) => {
      const cor = COR_PAR[nome], fios = [];
      [0, 1].forEach(w => {
        const fase = w * Math.PI + j * 0.7, mat = std(0xffffff, { map: fioTex(cor, w === 1), roughness: 0.4 });
        if (nome === 'azul' && w === 0) {   // o fio azul rompido: dois pedaços e a ponta de cobre exposta
          fios.push(tubo(helice(z, passo, fase, PX0, GAP[0]), 0.052, mat, P, 140));
          fios.push(tubo(helice(z, passo, fase, GAP[1], PX1), 0.052, mat, P, 140));
          [GAP[0], GAP[1]].forEach((x, i) => { const a = 2 * Math.PI * x / passo + fase; const c = m(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 10), std(COBRE, { metalness: 0.35, roughness: 0.3, emissive: 0x4a2208, emissiveIntensity: 0.6 }), x + (i ? -0.03 : 0.03), PY + PR * Math.cos(a), z + PR * Math.sin(a), P); c.rotation.z = Math.PI / 2; });
        } else fios.push(tubo(helice(z, passo, fase, PX0, PX1), 0.052, mat, P, 220));
      });
      pares.push({ nome, z, passo, fase0: j * 0.7, fios });
    });
    FAISCA = glow(0xffd27a, 0.5, 0); const a = 2 * Math.PI * (GAP[0] + GAP[1]) / 2 / 1.32 + 2 * 0.7;
    FAISCA.position.set((GAP[0] + GAP[1]) / 2, PY + PR * Math.cos(a), 0.25 + PR * Math.sin(a)); P.add(FAISCA);
    PULSOS = []; for (let i = 0; i < 96; i++) { const s = glow(LUZ, 0.22, 0); s.visible = false; P.add(s); PULSOS.push(s); }
    return pares;
  }

  // ---------------------------------------------------------------- RJ45 gigante (×100), T568B
  function corFio(n) { const b = n[0] === 'w'; return { cor: COR_PAR[b ? n.slice(1) : n], b }; }
  function conectorRJ45() {
    const P = RJG;
    P.add(new THREE.HemisphereLight(0xc8d6ef, 0x15181d, 1.2));
    const k = new THREE.DirectionalLight(0xffffff, 1.5); k.position.set(-2, 5, 4); P.add(k);
    m(new THREE.PlaneGeometry(30, 20), std(0x161b22, { roughness: 0.9 }), 0, -0.45, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(30, 10), std(0x1c2330, { roughness: 0.95 }), 0, 4, -5, P);
    // corpo transparente: 1,17 × 0,8 × 2,2 (x: comprimento, z: largura)
    const vidro = std(0xd8ecff, { transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false });
    m(RB(2.2, 0.8, 1.17, 0.05), vidro, 0, 0, 0, P);
    const trava = m(new THREE.BoxGeometry(1.4, 0.06, 0.5), vidro, -0.2, -0.5, 0, P); trava.rotation.z = 0.18;
    // capa do cabo entrando no conector (crimpada até x = -0.3)
    const capa = m(new THREE.CylinderGeometry(0.32, 0.32, 5.2, 32), std(0x9aa3ad, { roughness: 0.55 }), -2.9, 0, 0, P); capa.rotation.z = Math.PI / 2;
    // 8 fios: saem do feixe na ponta da capa, abrem em leque e vão retos até os contatos
    T568B.forEach((n, i) => {
      const { cor, b } = corFio(n), zf = -0.357 + i * 0.102, a = i / 8 * 2 * Math.PI;
      tubo([V(-0.32, 0.12 * Math.cos(a), 0.12 * Math.sin(a)), V(-0.05, 0.16, zf * 0.8), V(0.25, 0.22, zf), V(1.02, 0.22, zf)], 0.04, std(0xffffff, { map: fioTex(cor, b), roughness: 0.4 }), P, 30);
      m(new THREE.BoxGeometry(0.3, 0.2, 0.025), std(0xd4a640, { metalness: 0.95, roughness: 0.2 }), 0.82, 0.3, zf, P);   // lâmina de contato
    });
    // trava de crimpagem (cunha) apertando a capa
    m(new THREE.BoxGeometry(0.3, 0.1, 0.9), vidro, -0.6, 0.33, 0, P);
  }

  // ---------------------------------------------------------------- capas impressas e o corte do condutor
  // CylinderGeometry: u dá a volta na capa e v corre no comprimento; o texto vai em pé no canvas, numa faixa do lado de cima
  function capaTex(txt, cor) { return tex(512, 2048, (q) => { q.fillStyle = cor; q.fillRect(0, 0, 512, 2048); q.save(); q.translate(256, 2048); q.rotate(-Math.PI / 2); q.fillStyle = '#1a1d22'; q.font = 'bold 66px "DejaVu Sans", sans-serif'; q.fillText(txt, 40, 22); q.fillText(txt, 1064, 22); q.restore(); }, [1, 3]); }
  function capasECorte() {
    const P = CATG;
    P.add(new THREE.HemisphereLight(0xc8d6ef, 0x15181d, 1.2));
    const k = new THREE.DirectionalLight(0xffffff, 1.6); k.position.set(-2, 6, 6); P.add(k);
    m(new THREE.PlaneGeometry(40, 20), std(0x161b22, { roughness: 0.9 }), 0, 0, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(40, 10), std(0x1c2330, { roughness: 0.95 }), 0, 5, -5, P);
    [['CAT5e  U/UTP  4PR  24AWG  ·  305 m', '#d9dee6', -0.55], ['CAT6  U/UTP  4PR  23AWG  ·  LSZH', '#5fa8ff', 0.55]].forEach(([txt, cor, z]) => {
      const c = m(new THREE.CylinderGeometry(0.3, 0.3, 12, 40, 1, true), std(0xffffff, { map: capaTex(txt, cor), roughness: 0.5 }), 0, 0.3, z, P);
      c.rotation.set(-Math.PI / 2, Math.PI, Math.PI / 2);   // faixa do texto para cima e lendo da esquerda para a direita (antes saía de cabeça para baixo)
    });
    // corte dos condutores: o fio descascado mostra o metal dentro do isolamento azul.
    // metal sem mapa de ambiente sai preto: metalness baixo e um pouco de emissivo para o cobre e o alumínio aparecerem
    const cobre = std(COBRE, { metalness: 0.35, roughness: 0.32, emissive: 0x4a2208, emissiveIntensity: 0.6 });
    const alu = std(0xd8dde4, { metalness: 0.3, roughness: 0.3, emissive: 0x30343a, emissiveIntensity: 0.6 });
    const rodaX = (o) => { o.rotation.z = Math.PI / 2; return o; };
    [[0, false], [1, true]].forEach(([i, cca]) => {
      const z = -0.7 + i * 1.4, X0 = 6.6, XI = 7.6, XF = 8.3;   // isolamento de X0 a XI; metal descascado até XF
      rodaX(m(new THREE.CylinderGeometry(0.55, 0.55, XI - X0, 40), std(0x2f6fe0, { roughness: 0.45 }), (X0 + XI) / 2, 0.55, z, P));
      if (!cca) rodaX(m(new THREE.CylinderGeometry(0.3, 0.3, XF - X0 + 0.1, 40), cobre, (X0 - 0.1 + XF) / 2, 0.55, z, P));
      else {   // alumínio por dentro e uma casca fina de cobre; na ponta, o anel de cobre em volta do miolo prateado
        rodaX(m(new THREE.CylinderGeometry(0.255, 0.255, XF - X0 + 0.1, 40), alu, (X0 - 0.1 + XF) / 2, 0.55, z, P));
        rodaX(m(new THREE.CylinderGeometry(0.3, 0.3, XF - X0 + 0.1, 40, 1, true), cobre, (X0 - 0.1 + XF) / 2, 0.55, z, P));
        const anel = m(new THREE.RingGeometry(0.255, 0.3, 40), cobre, XF, 0.55, z, P); anel.rotation.y = Math.PI / 2;
      }
    });
  }

  // ---------------------------------------------------------------- corredor de 100 m
  function corredor() {
    const P = CORR;
    P.add(new THREE.HemisphereLight(0xdfe6f5, 0x202328, 1.2));
    for (let x = 0; x <= 110; x += 15) { const l = new THREE.PointLight(0xe6eeff, 6, 18, 1.4); l.position.set(x, 3, 0); P.add(l); }
    const piso = tex(256, 256, (q) => { q.fillStyle = '#4a4f57'; q.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { q.fillStyle = `rgba(255,255,255,${hash(i) * 0.06})`; q.fillRect(hash(i + 1) * 256, hash(i + 2) * 256, 2, 2); } q.strokeStyle = 'rgba(0,0,0,.3)'; q.lineWidth = 3; q.strokeRect(0, 0, 256, 256); }, [60, 3]);
    m(new THREE.PlaneGeometry(130, 6), std(0xffffff, { map: piso, roughness: 0.8 }), 55, 0, 0, P).rotation.x = -Math.PI / 2;
    [-3, 3].forEach(z => m(new THREE.PlaneGeometry(130, 3.2), std(0x2c3442, { roughness: 0.95, side: THREE.DoubleSide }), 55, 1.6, z, P));
    const azul = std(0x2f6fe0, { roughness: 0.45 });
    tubo([V(-1, 0.03, 0.6), V(40, 0.03, 0.62), V(80, 0.03, 0.58), V(115, 0.03, 0.6)], 0.03, azul, P, 200, 8);
    for (let d = 10; d <= 100; d += 10) {
      const lim = d === 100, cor = lim ? '#ff4d4d' : '#e8ecf2';
      const t = tex(256, 128, (q) => { q.fillStyle = lim ? '#3a0d0d' : '#1a1f27'; q.fillRect(0, 0, 256, 128); q.fillStyle = cor; q.font = 'bold 70px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText(d + ' m', 128, 92); });
      const p = m(new THREE.PlaneGeometry(lim ? 1.6 : 0.9, lim ? 0.8 : 0.45), bas(0xffffff, { map: t }), d, 0.02, 1.4, P); p.rotation.x = -Math.PI / 2;
      m(new THREE.BoxGeometry(0.05, 0.004, 1.2), bas(lim ? VERMELHO : 0xc9d2df), d, 0.012, 0.6, P);
    }
    m(new THREE.BoxGeometry(0.1, 1.0, 0.1), std(VERMELHO, { emissive: VERMELHO, emissiveIntensity: 0.5 }), 100, 0.5, -0.4, P);   // baixo: o título fica no alto da tela
    const pl = tex(512, 256, (q) => { q.fillStyle = '#ff3a3a'; q.fillRect(0, 0, 512, 256); q.fillStyle = '#ffffff'; q.font = 'bold 120px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('100 m', 256, 170); });
    m(new THREE.PlaneGeometry(1.2, 0.6), bas(0xffffff, { map: pl }), 100, 1.15, -0.33, P);
  }

  function rotulos() {
    return {
      rompido: etiqueta('par azul rompido: link em 100', '#ffb020', 1, S, 1280),
      porta: etiqueta('porta 10/100: teto de 94', '#ffb020', 1, S, 1152),
      testar: etiqueta('4 e 5 apagados: par azul', '#ff5a5a', 1, S, 1152),
    };
  }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const ad = (p, o) => ({ pos: p.pos.clone().add(o), alvo: p.alvo.clone().add(o) });
  const TELA_ALVO = V(NB.x, NB.y + 0.118, NB.z - 0.1);
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return mistura({ pos: V(-0.1, 1.08, 0.62), alvo: V(0.0, 0.8, -0.12) }, { pos: V(0.2, 0.94, 0.26), alvo: TELA_ALVO }, s);
      case 'noventa': return { pos: V(0.21 + 0.02 * s, 0.93, 0.24), alvo: TELA_ALVO };
      case 'pares': return ad(mistura({ pos: V(-2.5, 3.6, 6.2), alvo: V(0.2, 1.0, 0) }, { pos: V(1.5, 3.4, 6.0), alvo: V(0.8, 1.0, 0) }, s), P_MACRO);
      case 'rompido': return ad(mistura({ pos: V(0.2, 3.4, 2.6), alvo: V(1.3, 1.0, 0.1) }, { pos: V(1.1, 2.5, 1.5), alvo: V(1.46, 1.0, 0.25) }, s), P_MACRO);   // de cima: o marrom não tampa o rompimento
      case 'crimpagem': { const a = -0.9 + 0.5 * s; return ad({ pos: V(3.6 * Math.sin(a) + 0.2, 1.9, 3.6 * Math.cos(a)), alvo: V(0.0, 0.1, 0) }, P_RJ); }
      case 'categoria': return ad(mistura({ pos: V(-4.2, 2.1, 1.5), alvo: V(-2.6, 0.45, 0) }, { pos: V(1.2, 2.1, 1.5), alvo: V(2.8, 0.45, 0) }, s), P_CAT);   // de cima: a faixa impressa inteira na tela
      case 'cca': return ad({ pos: V(11.6 + 0.3 * s, 2.3, 3.0), alvo: V(7.8, 1.65, 0) }, P_CAT);   // de lado e à frente: o isolamento e a ponta de metal
      case 'distancia': { const x = -2 + 96 * ease(clamp(lt / (d * 0.85))); return ad({ pos: V(x, 1.6, 2.4), alvo: V(x + 7, 0.3, 0) }, P_CORR); }
      case 'porta': return mistura({ pos: V(-0.2, 0.86, 0.2), alvo: V(-0.30, 0.775, -0.07) }, { pos: V(-0.31, 0.815, 0.07), alvo: V(-0.32, 0.788, -0.07) }, s);   // portas abaixo do rótulo fixo
      case 'testar': return mistura({ pos: V(-0.02, 1.1, 0.36), alvo: V(-0.05, 0.79, 0.12) }, { pos: V(-0.03, 1.0, 0.27), alvo: V(-0.04, 0.79, 0.12) }, s);   // alvo acima do testador: os LEDs descem, longe do rótulo
      case 'link': return { pos: V(0.22, 0.93, 0.24 - 0.02 * s), alvo: TELA_ALVO };
      case 'resumo': { const a = -0.7 + 1.1 * s; return { pos: V(0.85 * Math.sin(a), 1.2, -0.05 + 0.85 * Math.cos(a)), alvo: V(0, 0.8, -0.1) }; }
      case 'proximo_ep': return mistura({ pos: V(0.3, 1.1, 0.5), alvo: V(0, 0.8, -0.2) }, { pos: V(0.02, 0.85, -0.13), alvo: V(0.0, 0.776, -0.31) }, s);
      default: return { pos: V(0.85, 1.2, 0.6), alvo: V(0, 0.8, -0.1) };
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0;
  function pulso(p, op) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.opacity = op; }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const grupo = { pares: MACRO, rompido: MACRO, crimpagem: RJG, categoria: CATG, cca: CATG, distancia: CORR }[id] || MESA;
    [MESA, MACRO, RJG, CATG, CORR].forEach(g => { g.visible = g === grupo; });
    Object.values(ET).forEach(e => { e.material.opacity = 0; });
    const ap = (e, t0) => { e.material.opacity = clamp((lt - t0) / 0.5); return e; };
    // macro: quais pares carregam luz (100 = laranja e verde; 1000 = os quatro)
    if (grupo === MACRO) {
      NP = 0; PULSOS.forEach(p => { p.visible = false; });
      let ativos = ['laranja', 'verde', 'azul', 'marrom'], rompeu = false;
      if (id === 'pares') ativos = lt < quando(seg, 'gigabit') ? ['laranja', 'verde'] : ativos;
      if (id === 'rompido') { rompeu = true; if (lt > quando(seg, 'negocia')) ativos = ['laranja', 'verde']; }
      PARES.forEach((p, j) => {
        if (!ativos.includes(p.nome)) return;
        [0, 1].forEach(w => { for (let q = 0; q < 6; q++) {
          const x = PX0 + mod(t * 2.2 + q * 1.77 + j * 0.41, PX1 - PX0);
          if (p.nome === 'azul' && w === 0 && x > GAP[0]) continue;   // a luz para no rompimento (o fio está rompido em todas as cenas do macro)
          const a = 2 * Math.PI * x / p.passo + w * Math.PI + p.fase0;
          pulso(V(x, PY + PR * Math.cos(a), p.z + PR * Math.sin(a)), 0.9); } });
      });
      FAISCA.material.opacity = rompeu ? (Math.sin(t * 23) > 0.2 ? 0.9 : 0.15) * (lt > quando(seg, 'negocia') ? 0.6 : 1) : 0;
    }
    // bancada: tela do notebook, LED da LAN1 (âmbar = 100, verde = 1000), testador e switch
    if (grupo === MESA) {
      const giga = id === 'resumo' || (id === 'link' && lt > quando(seg, 'mil') - 0.2);
      TELA.desenha(id === 'link' || id === 'resumo' ? 'status' : 'teste', giga);
      LEDS_RT.forEach((l, i) => l.material.color.setHex(i === 1 ? (giga ? VERDE : AMBAR) : i === 0 ? VERDE : 0x0a1a10));   // acesos fixos: o pisca para preto parecia defeito
      // testador: corre do 1 ao 8; no remoto o 4 e o 5 não acendem (par azul rompido)
      const k = Math.floor(t * 3) % 9;
      TESTER.mestre.forEach((l, i) => l.material.color.setHex(i === k ? VERDE : 0x0d2414));
      TESTER.remoto.forEach((l, i) => l.material.color.setHex(i === k && i !== 3 && i !== 4 ? VERDE : 0x0d2414));
      TESTER.faisca.material.opacity = id === 'testar' && (k === 3 || k === 4) ? 0.8 : 0;
      SWLEDS.forEach((l, i) => l.material.color.setHex(i === 2 ? 0x0a1a10 : (Math.floor(t * 7 + hash(i) * 9) % 4 ? (i === 5 ? AMBAR : VERDE) : 0x0a1a10)));
    }
    const fixo = id === 'rompido' ? ap(ET.rompido, quando(seg, 'negocia')) : id === 'porta' ? ap(ET.porta, quando(seg, 'roteador')) : id === 'testar' ? ap(ET.testar, quando(seg, 'quatro')) : null;
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    if (fixo) {   // preso na frente da câmera: 4,5% da altura da tela, a 8% acima do centro (abaixo do título)
      C.updateMatrixWorld(); const dist = grupo === MESA ? 0.3 : 3, hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.045 * hv;
      fixo.position.copy(C.localToWorld(V(0, 0.08 * hv, -dist))); fixo.scale.set(a * fixo.userData.asp, a, 1);
    }
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes12 = M3;
})();
