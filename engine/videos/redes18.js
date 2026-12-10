/* Cena própria do episódio #18 da série "Redes na Prática" (Latência, jitter e perda) — 10/12.
   Feita em código (Three.js): o QUARTO GAMER à noite (o #14 foi o escritório, o #15 a sala, o #16 a maquete, o #17 a
   rota de luz):
   - mesa gamer na parede do fundo com monitor (a tela mostra o jogo com o ping no canto, e o ping -t no teste),
     gabinete, headset no suporte e fita de LED; cama à direita com um notebook baixando um arquivo grande;
   - o roteador fica no corredor, do outro lado da parede da esquerda: o Wi-Fi atravessa a parede;
   - os pacotes correm do roteador até o PC: latência = fluxo constante; jitter = espaçamento irregular (uns chegam
     atrasados); perda = alguns somem no caminho (estalo vermelho); carga = o download do notebook lota a fila do
     roteador e os pacotes do jogo esperam empilhados; no teste, um cabo azul liga o PC direto no roteador.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, MONT, NBT, RTLEDS, PULSOS, WIFI, BAIXA, CABO, ET, ESTALOS;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff, ROXO = 0xa45bff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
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

  // ---------------------------------------------------------------- posições (metros)
  const FUNDO = -1.5, DIV_X = -1.0, ALT_P = 2.5, MESA_Y = 0.74, MURO = 1.1;
  const MON = V(0.35, MESA_Y, -1.22), GAB = V(0.95, 0, -1.15), CAMA = V(1.55, 0, 0.35), NBC = V(1.35, 0.52, 0.45);
  const RT = V(-1.85, 0.82, -0.95);   // no corredor, sobre o aparador, do outro lado da parede

  const M3 = { on: false };
  M3.PECAS = ['pc', 'rota', 'roteador', 'terminal', 'final'];
  let MON_TELA, MON_N;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x07060d); S.fog = new THREE.Fog(0x07060d, 6, 14);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._cabos = [];
    quarto(); MONT = mesaGamer(); NBT = cama(); RTLEDS = corredor(); CABO = caboAzul();
    WIFI = new THREE.QuadraticBezierCurve3(V(RT.x + 0.09, RT.y + 0.2, RT.z - 0.05), V(-0.6, 1.7, -0.9), V(MON.x - 0.15, MON.y + 0.45, MON.z + 0.05));
    BAIXA = new THREE.QuadraticBezierCurve3(V(RT.x - 0.09, RT.y + 0.2, RT.z - 0.05), V(0.0, 2.0, -0.2), V(NBC.x, NBC.y + 0.15, NBC.z - 0.08));
    PULSOS = []; for (let i = 0; i < 90; i++) { const s = glow(LUZ, 0.06, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    ESTALOS = []; for (let i = 0; i < 6; i++) { const s = glow(VERMELHO, 0.2, 0); s.visible = false; CENA.add(s); ESTALOS.push(s); }
    ET = { pc: etiqueta(980), rt: etiqueta(900), nb: etiqueta(900), cabo: etiqueta(900) };
    CENA.updateMatrixWorld(true);
    MON_TELA = new THREE.Vector3(); M3._monTela.getWorldPosition(MON_TELA);
    MON_N = V(0, 0, 1).applyQuaternion(M3._monTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 40);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  function quarto() {
    const P = CENA;
    P.add(new THREE.HemisphereLight(0xd8d0ff, 0x2a2430, 1.35));
    const led = new THREE.PointLight(ROXO, 5, 3.2, 1.4); led.position.set(MON.x, MESA_Y + 0.15, MON.z + 0.35); P.add(led);
    const mon = new THREE.PointLight(0x7fd0ff, 2.5, 2.5, 1.5); mon.position.set(MON.x, MESA_Y + 0.4, MON.z + 0.6); P.add(mon);
    const ab = new THREE.PointLight(0xffd6a6, 2.2, 5, 1.6); ab.position.set(0.6, 2.3, 0.8); P.add(ab);
    const co = new THREE.PointLight(0xffe0b8, 3, 3, 1.5); co.position.set(RT.x, 2.1, RT.z + 0.4); P.add(co);   // luz do corredor
    const piso = tex(512, 512, (q) => { q.fillStyle = '#3d3440'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { q.fillStyle = `rgba(255,255,255,${hash(i) * 0.04})`; q.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 3, 3); } }, [3, 3]);
    m(new THREE.PlaneGeometry(7, 5), std(0xffffff, { map: piso, roughness: 0.95 }), -0.6, 0, 0, P).rotation.x = -Math.PI / 2;
    const par = std(0x2a2638, { roughness: 0.95 });
    m(new THREE.PlaneGeometry(7, ALT_P), par, -0.6, ALT_P / 2, FUNDO, P);
    // parede do corredor em corte (maquete): baixa, para o roteador aparecer por cima nos planos abertos; vão da porta entre z 0,3 e 1,1
    const g = new THREE.Group(); P.add(g); g.userData.nome = 'parede';
    m(new THREE.BoxGeometry(0.1, MURO, 1.8), par, DIV_X, MURO / 2, FUNDO + 0.9, g);
    m(new THREE.BoxGeometry(0.1, 0.012, 1.8), bas(0x8a7fb0), DIV_X, MURO + 0.006, FUNDO + 0.9, g);   // borda do corte
    M3._solidos.push(g);
    // janela à noite na parede do fundo (lua e prédios)
    const jn = tex(512, 384, (q) => { const gr = q.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, '#0b1230'); gr.addColorStop(1, '#1d1840'); q.fillStyle = gr; q.fillRect(0, 0, 512, 384);
      q.fillStyle = '#e8e4d0'; q.beginPath(); q.arc(400, 80, 30, 0, 7); q.fill();
      for (let i = 0; i < 9; i++) { const x = i * 58, h = 120 + hash(i) * 150; q.fillStyle = '#0d0f1c'; q.fillRect(x, 384 - h, 52, h); for (let j = 0; j < 12; j++) if (hash(i * 31 + j) > 0.7) { q.fillStyle = '#ffcf6a'; q.fillRect(x + 8 + (j % 3) * 14, 384 - h + 14 + Math.floor(j / 3) * 26, 8, 12); } } });
    m(new THREE.PlaneGeometry(0.9, 0.68), bas(0xffffff, { map: jn }), 1.55, 1.55, FUNDO + 0.005, P);
    m(new THREE.BoxGeometry(0.98, 0.05, 0.06), std(0xdedbd2), 1.55, 1.86, FUNDO + 0.03, P); m(new THREE.BoxGeometry(0.98, 0.05, 0.08), std(0xdedbd2), 1.55, 1.2, FUNDO + 0.04, P);
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans Mono", monospace`; q.fillText(txt, x, y); }
  function mesaGamer() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'mesa';
    m(RB(1.4, 0.035, 0.65, 0.01), std(0x1b1b22, { roughness: 0.4 }), 0.35, MESA_Y - 0.0175, -1.15, g);
    [[-0.3, -1.42], [1.0, -1.42], [-0.3, -0.88], [1.0, -0.88]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.05, MESA_Y - 0.035, 0.05), std(0x111116, { metalness: 0.5 }), x, (MESA_Y - 0.035) / 2, z, g));
    m(new THREE.BoxGeometry(1.36, 0.012, 0.012), bas(ROXO, { toneMapped: false }), 0.35, MESA_Y - 0.04, -0.825, g);   // fita de LED na borda
    m(RB(0.9, 0.004, 0.4, 0.002), std(0x101015), 0.35, MESA_Y + 0.002, -1.02, g);   // mousepad
    m(RB(0.44, 0.025, 0.14, 0.005), std(0x18181e), 0.3, MESA_Y + 0.0125, -0.98, g);   // teclado
    m(new THREE.BoxGeometry(0.42, 0.003, 0.12), bas(0x6a3bd8, { toneMapped: false }), 0.3, MESA_Y + 0.0265, -0.98, g);
    m(RB(0.065, 0.035, 0.11, 0.015), std(0x18181e), 0.68, MESA_Y + 0.0175, -0.98, g);   // mouse
    // headset no suporte
    m(new THREE.CylinderGeometry(0.06, 0.07, 0.01, 20), std(0x18181e), -0.15, MESA_Y + 0.005, -1.25, g);
    m(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 8), std(0x18181e), -0.15, MESA_Y + 0.14, -1.25, g);
    const arco = m(new THREE.TorusGeometry(0.085, 0.012, 8, 24, Math.PI), std(0x18181e), -0.15, MESA_Y + 0.2, -1.25, g);
    [-1, 1].forEach(k => m(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 20), std(0x24242c), -0.15 + k * 0.085, MESA_Y + 0.19, -1.25, g).rotation.z = Math.PI / 2);
    // monitor
    m(RB(0.26, 0.012, 0.18, 0.004), std(0x111116, { metalness: 0.4 }), MON.x, MESA_Y + 0.006, MON.z, g);
    m(new THREE.BoxGeometry(0.04, 0.2, 0.025), std(0x111116, { metalness: 0.4 }), MON.x, MESA_Y + 0.1, MON.z - 0.04, g);
    m(RB(0.7, 0.41, 0.03, 0.008), std(0x0c0c10, { roughness: 0.4 }), MON.x, MESA_Y + 0.4, MON.z - 0.02, g);
    const t = tela(1280, 740);
    M3._monTela = m(new THREE.PlaneGeometry(0.67, 0.385), bas(0xffffff, { map: t.k.t, toneMapped: false }), MON.x, MESA_Y + 0.4, MON.z - 0.0045, g);
    M3._solidos.push(g);
    // gabinete no chão com vidro e LED
    const gb = new THREE.Group(); CENA.add(gb); gb.position.copy(GAB); gb.userData.nome = 'gabinete';
    m(RB(0.22, 0.48, 0.45, 0.01), std(0x121216, { metalness: 0.3 }), 0, 0.24, 0, gb);
    m(new THREE.PlaneGeometry(0.4, 0.4), bas(0x4a2a9a, { transparent: true, opacity: 0.7 }), -0.111, 0.26, 0, gb).rotation.y = -Math.PI / 2;
    M3._solidos.push(gb);
    const hud = (q, ping, cor, extra) => {
      const gr = q.createLinearGradient(0, 0, 0, 740); gr.addColorStop(0, '#2a3a5a'); gr.addColorStop(0.55, '#5a4a6a'); gr.addColorStop(0.56, '#3a3030'); gr.addColorStop(1, '#1e1a1a'); q.fillStyle = gr; q.fillRect(0, 0, 1280, 740);
      for (let i = 0; i < 6; i++) { q.fillStyle = `rgba(20,24,40,${0.6 + hash(i) * 0.3})`; const x = i * 230 - 40, h = 150 + hash(i + 3) * 160; q.fillRect(x, 407 - h, 180, h); }
      q.strokeStyle = '#ffffff'; q.lineWidth = 4; q.beginPath(); q.moveTo(620, 400); q.lineTo(660, 400); q.moveTo(640, 380); q.lineTo(640, 420); q.stroke();   // mira
      q.fillStyle = 'rgba(0,0,0,.6)'; q.beginPath(); q.roundRect(880, 24, 370, 84, 14); q.fill(); linhaMono(q, 'PING ' + ping, 905, 84, cor, 50);
      q.fillStyle = 'rgba(0,0,0,.5)'; q.fillRect(30, 640, 320, 70); q.fillStyle = '#3dff9a'; q.fillRect(40, 655, 260, 40);   // barra de vida
      if (extra) extra(q);
    };
    return function (modo) {
      t.desenha(modo, (q) => {
        if (modo.startsWith('ping')) { const v = Number(modo.slice(4)); hud(q, v + ' ms', v < 50 ? '#3dff9a' : v < 100 ? '#ffb020' : '#ff5a4d', v >= 100 ? (qq) => { qq.fillStyle = 'rgba(255,58,58,.85)'; qq.beginPath(); qq.roundRect(470, 260, 340, 110, 18); qq.fill(); linhaMono(qq, 'LAG', 575, 340, '#ffffff', 72); } : null); }
        else if (modo.startsWith('perda')) hud(q, '22 ms', '#3dff9a', (qq) => { qq.fillStyle = 'rgba(0,0,0,.6)'; qq.beginPath(); qq.roundRect(880, 120, 370, 84, 14); qq.fill(); linhaMono(qq, 'PERDA 3%', 905, 180, '#ff5a4d', 50); });
        else if (modo.startsWith('cmd')) {
          q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 1280, 740); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1280, 70); linhaMono(q, 'Prompt de Comando', 24, 48, '#9fc4ff', 34);
          linhaMono(q, 'C:\\> ping -t 192.168.1.1', 30, 140, '#e8ecf2', 42);
          const k = Number(modo.slice(3)), vs = [2, 1, 2, 1, 2, 1, 210, 340, 290, 380];
          vs.slice(0, 6 + k).slice(-7).forEach((v, i) => linhaMono(q, `Resposta: tempo=${v}ms`, 30, 220 + i * 70, v > 50 ? '#ff5a4d' : '#3dff9a', 40));
          if (k > 0) { q.fillStyle = 'rgba(255,176,32,.15)'; q.fillRect(700, 180, 550, 120); linhaMono(q, 'download pesado', 730, 255, '#ffb020', 44); }
        }
      });
    };
  }
  function cama() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(CAMA); g.userData.nome = 'cama';
    m(RB(1.0, 0.3, 1.95, 0.02), std(0x2c2430), 0, 0.15, 0, g);
    m(RB(0.98, 0.16, 1.9, 0.06), std(0xd8d4e0, { roughness: 1 }), 0, 0.38, 0, g);
    m(RB(1.0, 0.03, 1.2, 0.02), std(0x4a3d7a, { roughness: 1 }), 0, 0.47, 0.35, g);   // edredom
    m(RB(0.6, 0.12, 0.32, 0.06), std(0xf0eef4, { roughness: 1 }), 0, 0.52, -0.72, g);   // travesseiro
    m(RB(1.04, 0.7, 0.06, 0.02), std(0x2c2430), 0, 0.35, -1.0, g);   // cabeceira
    M3._solidos.push(g);
    // notebook aberto na cama, baixando
    const nb = new THREE.Group(); CENA.add(nb); nb.position.copy(NBC); nb.rotation.y = -0.5; nb.userData.nome = 'notebook';
    m(RB(0.32, 0.016, 0.22, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, nb);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.11); tp.rotation.x = -0.25; nb.add(tp);
    m(RB(0.32, 0.21, 0.008, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.105, 0, tp);
    const t = tela(512, 320);
    m(new THREE.PlaneGeometry(0.296, 0.185), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.107, 0.0058, tp);
    M3._solidos.push(nb);
    return function (pct) {
      t.desenha('d' + pct, (q) => { q.fillStyle = '#10141c'; q.fillRect(0, 0, 512, 320); linhaMono(q, 'Baixando 48 GB', 30, 90, '#e8ecf2', 40);
        q.fillStyle = '#2a3140'; q.fillRect(30, 140, 452, 40); q.fillStyle = '#ffb020'; q.fillRect(30, 140, 452 * pct / 100, 40); linhaMono(q, pct + '%', 30, 240, '#ffb020', 44); });
    };
  }
  function corredor() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'aparador';
    m(RB(0.7, 0.04, 0.35, 0.01), std(0x6a5440), RT.x, RT.y - 0.02, RT.z, g);
    [[-0.3, -0.13], [0.3, -0.13], [-0.3, 0.13], [0.3, 0.13]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.03, RT.y - 0.04, 0.03), std(0x3a2c20), RT.x + x, (RT.y - 0.04) / 2, RT.z + z, g));
    M3._solidos.push(g);
    const r = new THREE.Group(); CENA.add(r); r.position.copy(RT); r.userData.nome = 'roteador';
    m(RB(0.24, 0.045, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0, 0.0225, 0, r);
    [-0.09, 0.09].forEach(x => m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(0x15171b), x, 0.13, -0.06, r));
    const leds = []; for (let i = 0; i < 5; i++) leds.push(m(new THREE.BoxGeometry(0.006, 0.003, 0.003), bas(0x0a1a10, { toneMapped: false }), -0.06 + i * 0.03, 0.03, 0.0815, r));
    M3._solidos.push(r); return leds;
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
  // o teste do cabo: do gabinete, pelo rodapé da parede do fundo, passando pela porta, até o roteador
  function caboAzul() {
    const r = 0.004, y = r + 0.001;
    // sai por trás do gabinete, corre no rodapé atrás das pernas da mesa (z -1,47), passa pela porta e sobe pela frente do aparador
    const zR = FUNDO + 0.03;
    const c = rota([V(GAB.x, 0.12, GAB.z - 0.24), V(GAB.x, y, GAB.z - 0.24), V(GAB.x, y, zR), V(DIV_X + 0.08, y, zR), V(DIV_X + 0.08, y, 0.6),
      V(DIV_X - 0.15, y, 0.6), V(RT.x + 0.2, y, 0.2), V(RT.x + 0.2, y, RT.z + 0.25), V(RT.x + 0.05, y, RT.z + 0.25), V(RT.x + 0.05, RT.y + 0.025, RT.z + 0.25), V(RT.x + 0.05, RT.y + 0.025, RT.z + 0.085)], 0.06);
    const o = m(new THREE.TubeGeometry(c, 400, r, 8, false), std(0x2f6fe0, { roughness: 0.45 }));
    M3._cabos.push({ c, r }); c.malha = o; return c;
  }
  M3.auditoria = function () {
    const pecas = []; M3._solidos.forEach(o => o.traverse(k => { if (k.isMesh) { k.geometry.computeBoundingBox(); pecas.push(k); } }));
    CENA.updateMatrixWorld(true);
    const out = { cabo_x_peca: [] };
    M3._cabos.forEach((cb, ci) => { const L = cb.c.getLength(); for (let i = 0; i <= 600; i++) { const u = i / 600; if (Math.min(u, 1 - u) * L < 0.06) continue; const p = cb.c.getPointAt(u);
      pecas.forEach(k => { const q = k.worldToLocal(p.clone()); if (k.geometry.boundingBox.clone().expandByScalar(cb.r * 0.9).containsPoint(q)) { let o = k; while (o && !o.userData.nome) o = o.parent; const n = ci + ':' + (o ? o.userData.nome : '?'); if (!out.cabo_x_peca.includes(n)) out.cabo_x_peca.push(n); } }); } });
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const QUARTO = { pos: V(1.6, 2.9, 2.9), alvo: V(-0.5, 0.7, -0.9) };   // do alto: o quarto e, por cima da parede, o roteador no corredor
  const MESA = { pos: V(0.55, 1.35, 0.6), alvo: V(0.25, 0.95, -1.2) };
  const RT_PLANO = { pos: V(-2.2, 1.55, 0.75), alvo: V(RT.x + 0.1, 0.95, RT.z) };   // no corredor, de frente para o roteador (prints 1: a parede tampava)
  const MON_FRENTE = (dist) => ({ pos: MON_TELA.clone().addScaledVector(MON_N, dist), alvo: MON_TELA.clone().add(V(0, -0.075, 0)) });
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return MON_FRENTE(1.55 - 0.08 * s);   // o LAG na tela desde o primeiro quadro
      case 'latencia': return mistura(QUARTO, { pos: V(1.3, 2.7, 2.5), alvo: V(-0.5, 0.8, -0.9) }, s);
      case 'lat_valores': return MON_FRENTE(1.7 - 0.06 * s);
      case 'jitter': return mistura({ pos: V(0.9, 2.4, 1.8), alvo: V(-0.6, 0.9, -0.9) }, QUARTO, s);
      case 'jitter_valor': return MON_FRENTE(1.7 - 0.06 * s);
      case 'perda': return mistura(QUARTO, { pos: V(1.1, 2.6, 2.2), alvo: V(-0.6, 0.9, -0.9) }, s);
      case 'wifi': return mistura(MESA, RT_PLANO, ease(clamp((lt - quando(seg_, 'parede') + 0.4) / 1.6)));
      case 'cabo_x_wifi': return mistura(QUARTO, { pos: V(0.6, 3.2, 2.2), alvo: V(-0.6, 0.3, -0.6) }, s);
      case 'carga': return mistura({ pos: V(2.6, 2.2, 2.2), alvo: V(0.0, 0.7, -0.5) }, QUARTO, s);
      case 'teste_carga': return MON_FRENTE(1.55 - 0.06 * s);
      case 'onde': return mistura(QUARTO, RT_PLANO, s);
      case 'resumo': return mistura(QUARTO, MESA, s * 0.5);
      case 'proximo_ep': return mistura(MESA, QUARTO, s);
      default: return QUARTO;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, seg_ = null;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  // fluxo de pacotes numa curva: modo 'firme' (espaçamento igual), 'jitter' (atraso por pacote), 'perda' (alguns somem)
  function fluxo(curva, t, vel, n, cor, modo) {
    let ne = 0;
    for (let q = 0; q < n; q++) {
      const ciclo = Math.floor(t * vel + q / n), base = mod(t * vel + q / n, 1), id = ciclo * n + q;
      let u = base;
      if (modo === 'jitter') u = base - 0.35 * hash(id) * (hash(id + 7) > 0.5 ? 1 : 0);   // uns chegam bem depois
      if (u < 0 || u > 1) continue;
      if (modo === 'perda' && hash(id * 3 + 1) > 0.7 && u > 0.45) { if (u < 0.55 && ne < ESTALOS.length) { const e = ESTALOS[ne++]; e.visible = true; e.position.copy(curva.getPointAt(0.5)); e.material.opacity = 1 - (u - 0.45) * 10; } continue; }
      pulso(curva.getPointAt(u), cor, 0.95, 0.07);
    }
  }
  M3.render = function (t, seg) {
    seg_ = seg;
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; PULSOS.forEach(p => { p.visible = false; }); ESTALOS.forEach(e => { e.visible = false; });
    Object.values(ET).forEach(e => { e.material.opacity = 0; });
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    const OK = '#3dff9a', RUIM = '#ff5a4d', AM = '#ffb020', AZ = '#19c3ff';
    let tela = 'ping18', pct = 37 + Math.floor(t * 0.8) % 60, cabo = false;
    if (id === 'gancho') tela = 'ping' + (180 + Math.floor(hash(Math.floor(t * 3)) * 140));
    else if (id === 'latencia') { fluxo(WIFI, t, 0.6, 6, CIANO, 'firme'); }
    else if (id === 'lat_valores') tela = 'ping' + (lt < d * 0.45 ? 32 : lt < d * 0.75 ? 85 : 160);
    else if (id === 'jitter') { fluxo(WIFI, t, 0.6, 7, AMBAR, 'jitter'); tela = 'ping' + (Math.floor(t * 2) % 2 ? 120 : 20); }
    else if (id === 'jitter_valor') tela = 'ping24';
    else if (id === 'perda') { fluxo(WIFI, t, 0.6, 7, CIANO, 'perda'); tela = 'perda'; }
    else if (id === 'wifi') { fluxo(WIFI, t, 0.6, 7, AMBAR, Math.floor(t / 1.5) % 2 ? 'perda' : 'jitter'); ap(ET.rt, quando(seg, 'parede'), 'Wi-Fi atravessando parede', AM); }
    else if (id === 'cabo_x_wifi') {
      // primeiro o Wi-Fi variando, depois o cabo: tempo firme
      const tc = quando(seg, 'cabo'); cabo = lt > tc;
      fluxo(WIFI, t, 0.6, 6, AMBAR, 'jitter');
      if (cabo) fluxo(CABO, t, 0.35, 8, VERDE, 'firme');
    } else if (id === 'carga') {
      // o download enche a fila do roteador; os pacotes do jogo esperam empilhados
      fluxo(BAIXA, t, 0.9, 14, AMBAR, 'firme');
      const fila = 6; for (let i = 0; i < fila; i++) pulso(V(RT.x + 0.16 + i * 0.045, RT.y + 0.16 + 0.02 * Math.sin(t * 6 + i), RT.z + 0.05), CIANO, 0.9, 0.06);
      fluxo(WIFI, t, 0.2, 2, CIANO, 'firme'); tela = 'ping' + (250 + Math.floor(hash(Math.floor(t * 2)) * 150));
    } else if (id === 'teste_carga') { const td = quando(seg, 'download'); tela = 'cmd' + Math.min(4, Math.max(0, Math.floor((lt - td) / 0.6) + 1)); }
    else if (id === 'onde') { const t2 = quando(seg, 'provedor'); fluxo(WIFI, t, 0.6, 5, lt > t2 ? CIANO : VERDE, 'firme'); }
    else if (id === 'resumo' || id === 'proximo_ep') { fluxo(WIFI, t, 0.6, 6, VERDE, 'firme'); tela = 'ping18'; }
    MONT(tela); NBT(pct);
    CABO.malha.visible = cabo;
    RTLEDS.forEach((l, i) => l.material.color.setHex(i === 0 ? VERDE : (Math.floor(t * (id === 'carga' ? 14 : 5) + i) % 3 ? VERDE : 0x1a5a30)));
    ET.pc.position.copy(V(MON.x, MESA_Y + 0.8, MON.z + 0.05)); ET.rt.position.copy(V(RT.x + 0.1, RT.y + 0.5, RT.z + 0.1));
    ET.nb.position.copy(V(NBC.x, NBC.y + 0.45, NBC.z)); ET.cabo.position.copy(V(DIV_X + 0.5, 0.35, 0.3));
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    Object.values(ET).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.033 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes18 = M3;
})();
