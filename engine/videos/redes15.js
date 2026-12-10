/* Cena própria do episódio #15 da série "Redes na Prática" (DHCP: como o IP chega) — 09/12.
   Feita em código (Three.js), em tamanho real, numa SALA DE ESTAR do cliente (o #14 foi a mesa do escritório):
   - no rack baixo, a ONU (a fibra entra pela tomada da parede) e o roteador, que é o servidor DHCP da casa; o
     videogame ao lado; a TV na parede; na mesa de centro o notebook (a tela mostra o ipconfig) e o celular no suporte;
     o sofá de frente para a TV;
   - o DORA acontece no ar: o Discover e o Request saem do notebook como uma onda (broadcast, para todos), o Offer e o
     Acknowledge voltam do roteador como um pacote só para ele; cada aparelho tem a etiqueta com o IP que recebeu;
   - 169.254 em vermelho quando ninguém responde; um segundo roteador ligado pela porta LAN entrega 10.0.0.x para
     metade da casa (TV e videogame), que fica sem internet.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, SALA, NBT, CELT, TVT, RTLEDS, RT2, PULSOS, ONDAS, CABOS, ET, LEASE;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mod = (a, n) => ((a % n) + n) % n;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.02 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || SALA).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  // tela/etiqueta em canvas: só redesenha quando o conteúdo muda
  function tela(w, h) {
    const k = canvasTex(w, h); let ult = '';
    return { k, desenha(chave, f) { if (chave === ult) return; ult = chave; f(k.g, w, h); k.t.needsUpdate = true; } };
  }
  // etiqueta com texto e cor trocáveis (o IP de cada aparelho muda ao longo do vídeo)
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
  const PAREDE_Z = -1.6, RACK = { c: V(0.3, 0.225, -1.38), w: 1.8, h: 0.45, d: 0.4 }, TOPO = 0.45;
  const RT = V(-0.25, TOPO, -1.36), ONU = V(-0.5, TOPO, -1.38), RT2P = V(0.98, TOPO, -1.36), CONS = V(0.4, TOPO, -1.33);
  const TV = V(0.3, 1.2, PAREDE_Z + 0.025), TOMADA = V(-0.5, 0.62, PAREDE_Z + 0.01);
  const MESA_C = V(0.3, 0.42, 0.25), NB = V(0.12, 0.42, 0.25), CEL = V(0.62, 0.42, 0.3), SOFA = V(0.3, 0, 1.35);
  const ANT = V(RT.x, TOPO + 0.2, RT.z - 0.04), ANT2 = V(RT2P.x, TOPO + 0.2, RT2P.z - 0.04);

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['pc', 'roteador', 'switch', 'final'];
  let NB_TELA, NB_N;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x0b0d14); S.fog = new THREE.Fog(0x0b0d14, 5, 11);
    SALA = new THREE.Group(); S.add(SALA);
    M3._solidos = []; M3._moveis = []; M3._cabos = [];
    sala(); rack(); onu(); RTLEDS = roteador(RT, 'roteador'); RT2 = roteador(RT2P, 'roteador2'); videogame();
    TVT = televisao(); NBT = notebook(); CELT = celular(); CABOS = cabos();
    PULSOS = []; for (let i = 0; i < 60; i++) { const s = glow(LUZ, 0.05, 0); s.visible = false; SALA.add(s); PULSOS.push(s); }
    ONDAS = [0, 1].map(() => { const o = m(new THREE.SphereGeometry(1, 18, 10), bas(AMBAR, { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: true })); o.visible = false; return o; });
    ARCOS = arcos();
    ET = { nb: etiqueta(), cel: etiqueta(), tv: etiqueta(), cons: etiqueta(), rt: etiqueta(900), rt2: etiqueta(900) };
    LEASE = etiqueta(900);
    SALA.updateMatrixWorld(true);
    NB_TELA = new THREE.Vector3(); M3._nbTela.getWorldPosition(NB_TELA);
    NB_N = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 40);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- sala: piso de madeira, parede, tapete, sofá, mesa de centro, luminária
  function sala() {
    const P = SALA;
    P.add(new THREE.HemisphereLight(0xe8dcc8, 0x2a2420, 0.9));
    const lum = new THREE.PointLight(0xffc98a, 4, 4.5, 1.5); lum.position.set(-1.05, 1.45, -1.15); P.add(lum);   // luminária de chão: luz quente de noite
    const fr = new THREE.SpotLight(0xffffff, 7, 6, 0.8, 0.6, 1.2); fr.position.set(0.6, 2.6, 1.6); fr.target.position.set(0.3, 0.4, -0.5); P.add(fr, fr.target);
    const tvl = new THREE.PointLight(0x6fb8ff, 1.4, 2.5, 1.6); tvl.position.set(TV.x, TV.y, TV.z + 0.5); P.add(tvl);   // brilho da TV
    const piso = tex(512, 512, (g) => { for (let i = 0; i < 8; i++) { const c = 0x6b4a32 + Math.floor(hash(i) * 6) * 0x030201; g.fillStyle = '#' + c.toString(16); g.fillRect(0, i * 64, 512, 64); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, i * 64, 512, 2); g.fillRect(((hash(i + 9) * 512) | 0), i * 64, 2, 64); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(40,25,15,${0.05 + hash(i + 3) * 0.06})`; g.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 30 + hash(i + 4) * 60, 1); } }, [4, 4]);
    m(new THREE.PlaneGeometry(8, 8), std(0xffffff, { map: piso, roughness: 0.7 }), 0, 0, 1.0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(8, 3.2), std(0x3a3f4a, { roughness: 0.95 }), 0, 1.6, PAREDE_Z, P);   // parede escura: contraste com o título
    const tap = tex(256, 256, (g) => { g.fillStyle = '#4a5563'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#5d6877'; g.lineWidth = 10; g.strokeRect(14, 14, 228, 228); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${hash(i) * 0.05})`; g.fillRect(hash(i + 1) * 256, hash(i + 2) * 256, 2, 2); } });
    m(new THREE.PlaneGeometry(2.2, 1.5), std(0xffffff, { map: tap, roughness: 1 }), MESA_C.x, 0.006, MESA_C.z + 0.15, P).rotation.x = -Math.PI / 2;   // tapete 6 mm acima do piso
    // mesa de centro
    const mesa = new THREE.Group(); P.add(mesa); mesa.position.copy(MESA_C); mesa.userData.nome = 'mesa';
    m(RB(1.0, 0.035, 0.5, 0.008), std(0x8a6a4c, { roughness: 0.5 }), 0, -0.0175, 0, mesa);
    [[-0.45, -0.2], [0.45, -0.2], [-0.45, 0.2], [0.45, 0.2]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.035, 0.385, 0.035), std(0x2a2520), x, -0.035 - 0.1925, z, mesa));
    M3._solidos.push(mesa);
    // sofá de frente para a TV (encosto do lado da câmera dos planos abertos, abaixo da linha de visão)
    const so = new THREE.Group(); P.add(so); so.position.copy(SOFA); so.userData.nome = 'sofa';
    const tec = std(0x3b4656, { roughness: 0.95 });
    m(RB(2.0, 0.24, 0.85, 0.03), tec, 0, 0.2, 0, so);
    m(RB(2.0, 0.5, 0.2, 0.04), tec, 0, 0.6, 0.33, so);
    [-1, 1].forEach(k => m(RB(0.18, 0.36, 0.85, 0.04), tec, k * 0.91, 0.5, 0, so));
    [-0.55, 0, 0.55].forEach(x => m(RB(0.54, 0.12, 0.62, 0.05), std(0x46536a, { roughness: 1 }), x, 0.38, -0.08, so));
    M3._solidos.push(so);
    // luminária de chão no canto
    const lu = new THREE.Group(); P.add(lu); lu.position.set(-1.05, 0, -1.15); lu.userData.nome = 'luminaria';
    m(new THREE.CylinderGeometry(0.15, 0.17, 0.03, 24), std(0x1c1d20, { metalness: 0.6 }), 0, 0.015, 0, lu);
    m(new THREE.CylinderGeometry(0.012, 0.012, 1.35, 10), std(0x1c1d20, { metalness: 0.6 }), 0, 0.7, 0, lu);
    m(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 28, 1, true), std(0xf4e3c4, { emissive: 0xffc98a, emissiveIntensity: 0.5, side: THREE.DoubleSide }), 0, 1.45, 0, lu);
    M3._solidos.push(lu);
  }
  function rack() {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(RACK.c); g.userData.nome = 'rack';
    m(RB(RACK.w, RACK.h, RACK.d, 0.01), std(0xd8d2c6, { roughness: 0.55 }), 0, 0, 0, g);
    [-0.45, 0.45].forEach(x => m(new THREE.BoxGeometry(0.86, 0.33, 0.004), std(0xc7c0b2, { roughness: 0.5 }), x, -0.03, RACK.d / 2 + 0.003, g));   // portas 3 mm à frente
    [-0.45, 0.45].forEach(x => m(new THREE.BoxGeometry(0.12, 0.012, 0.01), std(0x2a2520, { metalness: 0.5 }), x, 0.11, RACK.d / 2 + 0.01, g));
    M3._solidos.push(g);
    // tomada de fibra na parede (de onde sai o cordão da operadora)
    const tm = new THREE.Group(); SALA.add(tm); tm.position.copy(TOMADA); tm.userData.nome = 'tomada';
    m(new THREE.BoxGeometry(0.08, 0.08, 0.02), std(0xeeece8, { roughness: 0.5 }), 0, 0, 0, tm);
    m(new THREE.BoxGeometry(0.016, 0.01, 0.006), bas(0x2fbf5a), 0, 0, 0.012, tm);   // adaptador SC/APC verde
    M3._solidos.push(tm);
  }
  function onu() {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(ONU); g.userData.nome = 'onu';
    m(RB(0.16, 0.035, 0.12, 0.006), std(0xf0f0f2, { roughness: 0.4 }), 0, 0.0175, 0, g);
    ['PON', 'LOS', 'LAN'].forEach((n, i) => m(new THREE.BoxGeometry(0.006, 0.004, 0.002), bas(i === 1 ? 0x1a0a0a : 0x2fd36b, { toneMapped: false }), -0.05 + i * 0.025, 0.022, 0.0605, g));
    const pl = tex(256, 64, (q) => { q.fillStyle = '#f0f0f2'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#4a5260'; q.font = 'bold 36px "DejaVu Sans", sans-serif'; q.fillText('ONU', 150, 46); });
    m(new THREE.PlaneGeometry(0.05, 0.0125), bas(0xffffff, { map: pl }), 0.045, 0.012, 0.0605, g);
    M3._solidos.push(g);
  }
  function roteador(p, nome) {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(p); g.userData.nome = nome;
    const cor = nome === 'roteador' ? 0x15171b : 0xe9e9ec;
    m(RB(0.24, 0.045, 0.16, 0.01), std(cor, { roughness: 0.4 }), 0, 0.0225, 0, g);
    [-0.09, 0.09].forEach(x => { const a = m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(cor), x, 0.13, -0.06, g); a.rotation.x = -0.1; });
    const leds = [];
    for (let i = 0; i < 5; i++) leds.push(m(new THREE.BoxGeometry(0.006, 0.003, 0.003), bas(0x0a1a10, { toneMapped: false }), -0.06 + i * 0.03, 0.03, 0.0815, g));
    M3._solidos.push(g); g.userData.leds = leds; return g;
  }
  function videogame() {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(CONS); g.userData.nome = 'videogame';
    m(RB(0.3, 0.06, 0.22, 0.012), std(0x1a1c22, { roughness: 0.35, metalness: 0.2 }), 0, 0.03, 0, g);
    m(new THREE.BoxGeometry(0.2, 0.004, 0.004), bas(0x3a8bff, { toneMapped: false }), 0, 0.035, 0.112, g);
    M3._solidos.push(g);
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans Mono", monospace`; q.fillText(txt, x, y); }
  function televisao() {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(TV); g.userData.nome = 'tv';
    m(RB(1.24, 0.72, 0.04, 0.008), std(0x0c0d10, { roughness: 0.3 }), 0, 0, 0, g);
    const t = tela(1280, 720);
    m(new THREE.PlaneGeometry(1.21, 0.68), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0, 0.025, g);   // 5 mm à frente da moldura: a 1,5 mm o CRIVO via as duas piscando (#15 barrado no YouTube, 10/12)
    M3._solidos.push(g);
    return function (modo) {
      t.desenha(modo, (q) => {
        if (modo === 'ok') {
          const gr = q.createLinearGradient(0, 0, 1280, 720); gr.addColorStop(0, '#0b1222'); gr.addColorStop(1, '#140b22'); q.fillStyle = gr; q.fillRect(0, 0, 1280, 720);
          linhaMono(q, 'Início', 70, 110, '#6f7a8a', 52);
          for (let i = 0; i < 10; i++) { const x = 70 + (i % 5) * 232, y = 180 + Math.floor(i / 5) * 250; q.fillStyle = ['#e2574c', '#3f8cff', '#f2b134', '#3dbd7d', '#9b5de5'][(i * 3) % 5]; q.globalAlpha = 0.3; q.beginPath(); q.roundRect(x, y, 206, 210, 18); q.fill(); q.globalAlpha = 1; }
        } else {
          q.fillStyle = '#0a0c12'; q.fillRect(0, 0, 1280, 720);
          q.strokeStyle = '#ff5a4d'; q.lineWidth = 18; q.lineCap = 'round';
          [150, 100, 50].forEach(r => { q.beginPath(); q.arc(640, 330, r, Math.PI * 1.25, Math.PI * 1.75); q.stroke(); });
          q.beginPath(); q.moveTo(560, 160); q.lineTo(720, 340); q.stroke();
          q.textAlign = 'center'; linhaMono(q, 'Sem conexão com a internet', 640, 470, '#ff5a4d', 54); q.textAlign = 'start';
        }
      });
    };
  }
  function notebook() {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(NB); g.rotation.y = -0.15; g.userData.nome = 'notebook';
    m(RB(0.32, 0.016, 0.22, 0.006), std(0xa9adb4, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, g);
    m(new THREE.PlaneGeometry(0.27, 0.11), std(0x1a1c20), 0, 0.0178, 0.02, g).rotation.x = -Math.PI / 2;
    const tampa = new THREE.Group(); tampa.position.set(0, 0.016, -0.11); tampa.rotation.x = -0.2; g.add(tampa);
    m(RB(0.32, 0.21, 0.008, 0.006), std(0xa9adb4, { metalness: 0.6, roughness: 0.3 }), 0, 0.105, 0, tampa);
    const t = tela(1024, 640);
    M3._nbTela = m(new THREE.PlaneGeometry(0.296, 0.185), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.107, 0.0058, tampa);
    M3._solidos.push(g);
    const cab = (q, cmd) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 1024, 640); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 70); linhaMono(q, 'Prompt de Comando', 24, 48, '#9fc4ff', 34); linhaMono(q, cmd, 30, 140, '#e8ecf2'); };
    const lin = (q, rot, val, cor, i, y0) => { linhaMono(q, rot, 30, (y0 || 230) + i * 100, '#9aa7b6', 38); linhaMono(q, val, 390, (y0 || 230) + i * 100, cor, 48); };
    return function (modo) {
      t.desenha(modo, (q) => {
        if (modo === 'apipa') {
          cab(q, 'C:\\> ipconfig');
          lin(q, 'IPv4', '169.254.37.112', '#ff5a4d', 0); lin(q, 'Máscara', '255.255.0.0', '#9aa7b6', 1); lin(q, 'Gateway', '(vazio)', '#ff5a4d', 2);
          linhaMono(q, 'Sem internet', 30, 560, '#ffb020', 42);
        } else if (modo.startsWith('espera')) {
          cab(q, 'C:\\> ipconfig /renew');
          linhaMono(q, 'Pedindo endereço ao DHCP' + '...'.slice(0, Number(modo[6])), 30, 260, '#ffb020', 44);
          ['Discover', 'Offer', 'Request', 'Ack'].forEach((n, i) => { const x = 30 + i * 245, ok = i < Number(modo[7]); q.fillStyle = ok ? 'rgba(61,255,154,.18)' : 'rgba(255,255,255,.05)'; q.beginPath(); q.roundRect(x, 340, 225, 110, 16); q.fill(); linhaMono(q, n, x + 22, 410, ok ? '#3dff9a' : '#5d6877', 40); });
        } else if (modo === 'ok' || modo === 'renew1') {
          cab(q, modo === 'ok' ? 'C:\\> ipconfig' : 'C:\\> ipconfig /renew');
          lin(q, 'IPv4', '192.168.1.105', '#19c3ff', 0, 220); lin(q, 'Máscara', '255.255.255.0', '#3dff9a', 1, 220); lin(q, 'Gateway', '192.168.1.1', '#b06bff', 2, 220); lin(q, 'DNS', '192.168.1.1', '#e8ecf2', 3, 220);
        } else if (modo.startsWith('lease')) {
          cab(q, 'C:\\> ipconfig /all');
          lin(q, 'DHCP', 'Sim', '#3dff9a', 0); lin(q, 'Servidor', '192.168.1.1', '#b06bff', 1); lin(q, 'Concessão', '24 horas', '#19c3ff', 2);
          linhaMono(q, 'Renova em  ' + modo.slice(5), 30, 560, '#ffb020', 46);
        } else if (modo === 'renew0') {
          cab(q, 'C:\\> ipconfig /release');
          linhaMono(q, 'IPv4 liberado: 0.0.0.0', 30, 260, '#9aa7b6', 44);
          linhaMono(q, 'C:\\> ipconfig /renew', 30, 400, '#e8ecf2'); linhaMono(q, 'Pedindo endereço...', 30, 490, '#ffb020', 44);
        }
      });
    };
  }
  function celular() {
    const g = new THREE.Group(); SALA.add(g); g.position.copy(CEL); g.rotation.y = -0.35; g.userData.nome = 'celular';
    m(new THREE.BoxGeometry(0.07, 0.02, 0.06), std(0x2a2d33), 0, 0.01, 0, g);   // suporte
    const ph = new THREE.Group(); ph.position.set(0, 0.02, -0.005); ph.rotation.x = -0.3; g.add(ph);
    m(RB(0.074, 0.155, 0.008, 0.006), std(0x101114, { roughness: 0.3 }), 0, 0.0775, 0, ph);
    const t = tela(360, 760);
    m(new THREE.PlaneGeometry(0.068, 0.146), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.0775, 0.0045, ph);
    M3._solidos.push(g);
    return function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0d1118'; q.fillRect(0, 0, 360, 760); linhaMono(q, 'Wi-Fi', 30, 90, '#e8ecf2', 44);
        const ok = modo === 'ok', cor = ok ? '#3dff9a' : modo === 'outro' ? '#ffb020' : '#ff5a4d';
        q.strokeStyle = cor; q.lineWidth = 12; q.lineCap = 'round'; [90, 60, 30].forEach(r => { q.beginPath(); q.arc(180, 330, r, Math.PI * 1.25, Math.PI * 1.75); q.stroke(); });
        linhaMono(q, ok ? 'Conectado' : 'Sem internet', 30, 420, cor, 40);
        linhaMono(q, ok ? '192.168.1.106' : '169.254.8.20', 30, 500, ok ? '#19c3ff' : '#ff5a4d', 36);
      });
    };
  }
  // caminho de cabo com cantos arredondados (cabo de verdade dobrado em 90°)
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
  const R_CABO = 0.0028;
  // cabos atrás dos aparelhos, deitados no tampo do rack: fibra (tomada -> ONU), ONU -> roteador (WAN) e, só no
  // problema dos dois servidores, roteador (LAN) -> segundo roteador (LAN), passando atrás do videogame
  function cabos() {
    const y = TOPO + R_CABO + 0.0004, zF = RT.z - 0.08 - 0.004;
    const tub = (pts, mat, r) => { const c = rota(pts, 0.02); const o = m(new THREE.TubeGeometry(c, 220, r || R_CABO, 8, false), mat); M3._cabos.push({ c, r: r || R_CABO }); o.userData.curva = c; return o; };
    const fibra = tub([V(ONU.x - 0.03, y, ONU.z - 0.06), V(ONU.x - 0.03, y, -1.53), V(ONU.x - 0.03, TOMADA.y, -1.53), V(ONU.x - 0.03, TOMADA.y, TOMADA.z + 0.012)], std(0xf2c230, { roughness: 0.45 }), 0.0018);
    const wan = tub([V(ONU.x + 0.05, y, ONU.z - 0.06), V(ONU.x + 0.05, y, -1.5), V(RT.x - 0.07, y, -1.5), V(RT.x - 0.07, y, zF)], std(0x2f6fe0, { roughness: 0.45 }));
    const lan2 = tub([V(RT.x + 0.08, y, zF), V(RT.x + 0.08, y, -1.53), V(RT2P.x - 0.08, y, -1.53), V(RT2P.x - 0.08, y, zF)], std(0xff8a2a, { roughness: 0.45 }));
    return { fibra, wan, lan2 };
  }
  // Wi-Fi: um arco no ar da antena de cada roteador até cada aparelho (u = 0 no roteador)
  let ARCOS;
  function arcos() {
    const alvo = { nb: V(NB.x, NB.y + 0.12, NB.z - 0.1), cel: V(CEL.x, CEL.y + 0.1, CEL.z), tv: V(TV.x - 0.3, TV.y - 0.2, TV.z + 0.05), cons: V(CONS.x, CONS.y + 0.07, CONS.z + 0.05) };
    const arco = (a, b) => { const meio = a.clone().add(b).multiplyScalar(0.5); meio.y += 0.25 + 0.25 * a.distanceTo(b); return new THREE.QuadraticBezierCurve3(a.clone(), meio, b.clone()); };
    const o = {}; Object.keys(alvo).forEach(k => { o[k] = arco(ANT, alvo[k]); o['2' + k] = arco(ANT2, alvo[k]); });
    o.alvo = alvo; return o;
  }
  // auditoria (prints_cena): cada cabo amostrado contra cada peça sólida (na caixa da própria peça), contra os outros
  // cabos e contra o tampo do rack. As pontas (3 cm) encostam no aparelho de propósito.
  M3.auditoria = function () {
    const pecas = []; M3._solidos.forEach(o => o.traverse(k => { if (k.isMesh) { k.geometry.computeBoundingBox(); pecas.push(k); } }));
    SALA.updateMatrixWorld(true);
    const out = { cabo_x_peca: [], cabo_x_cabo_mm: 1e9, cabo_dentro_do_rack: 0 }, amostras = M3._cabos.map(k => { const pts = [], L = k.c.getLength();
      for (let i = 0; i <= 400; i++) { const u = i / 400, d = Math.min(u, 1 - u) * L; pts.push({ p: k.c.getPointAt(u), ponta: d < 0.03 }); } return pts; });
    amostras.forEach((pts, ci) => { const r = M3._cabos[ci].r;
      pts.forEach(({ p, ponta }) => {
        if (Math.abs(p.x - RACK.c.x) < RACK.w / 2 && Math.abs(p.z - RACK.c.z) < RACK.d / 2 && p.y < TOPO + r - 1e-4) out.cabo_dentro_do_rack++;
        if (ponta) return;
        pecas.forEach(k => { if (k.parent.userData.nome === 'rack') return; const q = k.worldToLocal(p.clone()), bb = k.geometry.boundingBox.clone().expandByScalar(r * 0.9);
          if (bb.containsPoint(q)) { const n = ci + ':' + (k.parent.userData.nome || k.parent.parent.userData.nome || k.geometry.type); if (!out.cabo_x_peca.includes(n)) out.cabo_x_peca.push(n); } }); }); });
    for (let a = 0; a < amostras.length; a++) for (let b = a + 1; b < amostras.length; b++)
      amostras[a].forEach(({ p, ponta }) => { if (ponta) return; amostras[b].forEach(o => { if (!o.ponta) out.cabo_x_cabo_mm = Math.min(out.cabo_x_cabo_mm, 1000 * (p.distanceTo(o.p) - M3._cabos[a].r - M3._cabos[b].r)); }); });
    out.cabo_x_cabo_mm = Math.round(out.cabo_x_cabo_mm * 10) / 10;
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const ABERTO = { pos: V(0.3, 1.75, 3.1), alvo: V(0.3, 0.68, -0.6) };
  const RT_FRENTE = { pos: V(RT.x + 0.12, 0.78, RT.z + 0.8), alvo: V(RT.x + 0.05, 0.56, RT.z) };
  const LADO_D = { pos: V(1.95, 1.35, 1.25), alvo: V(0.0, 0.62, -0.55) }, LADO_E = { pos: V(-1.45, 1.35, 1.35), alvo: V(0.25, 0.62, -0.55) };
  const RACK_FRENTE = { pos: V(0.36, 1.45, 2.45), alvo: V(0.36, 0.7, -1.3) };
  // de frente para a tela do notebook (na normal dela), longe o bastante para a tela inteira caber no vertical
  const NB_FRENTE = (dist, sobe) => ({ pos: NB_TELA.clone().addScaledVector(NB_N, dist), alvo: NB_TELA.clone().add(V(0, -0.02 + (sobe || 0), 0)) });
  const orbita = (a, r) => ({ pos: V(0.3 + r * Math.sin(a), 1.6, -0.5 + r * Math.cos(a)), alvo: V(0.3, 0.62, -0.6) });
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return NB_FRENTE(0.6 - 0.05 * s);   // o problema na tela desde o primeiro quadro
      case 'o_que': return mistura(ABERTO, RT_FRENTE, ease(clamp((lt - quando(seg_, 'roteador') + 0.8) / 1.4)));   // da sala inteira para o roteador
      case 'discover': return mistura(LADO_D, { pos: V(1.85, 1.42, 1.05), alvo: V(0.0, 0.62, -0.55) }, s);
      case 'offer': return mistura(LADO_E, { pos: V(-1.35, 1.4, 1.15), alvo: V(0.25, 0.62, -0.55) }, s);
      case 'request': return mistura({ pos: V(1.85, 1.42, 1.05), alvo: V(0.0, 0.62, -0.55) }, LADO_D, s);
      case 'ack': return mistura(LADO_E, NB_FRENTE(0.9), ease(clamp((lt - quando(seg_, 'confirma')) / 1.4)));   // na confirmação vai para a tela com o IP
      case 'lease': return NB_FRENTE(0.95 - 0.08 * s, 0.06);
      case 'apipa': return NB_FRENTE(0.66 - 0.05 * s);
      case 'causas': return orbita(-0.55 + 0.9 * s, 3.4);
      case 'dois': return mistura(ABERTO, RACK_FRENTE, ease(clamp((lt - quando(seg_, 'segundo') + 0.5) / 1.5)));
      case 'dica': return NB_FRENTE(0.66 - 0.05 * s);
      case 'resumo': return orbita(0.5 - 0.9 * s, 3.4);
      case 'proximo_ep': return mistura(ABERTO, { pos: V(0.3, 1.45, 1.6), alvo: V(0.3, 1.05, -1.5) }, s);
      default: return ABERTO;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, seg_ = null;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam || 0.05, tam || 0.05, 1); }
  // pacote no arco: u de 0 (roteador) a 1 (aparelho); volta = true faz o caminho contrário
  function voa(curva, u, cor, tam) { if (u < 0 || u > 1) return; const p = curva.getPointAt(clamp(u)); pulso(p, cor, 0.95, tam || 0.06); for (let k = 1; k <= 4; k++) { const v = u - 0.025 * k; if (v >= 0) pulso(curva.getPointAt(v), cor, 0.5 - 0.1 * k, (tam || 0.06) * (1 - 0.15 * k)); } }
  function trem(curva, t, vel, n, cor, volta) { for (let q = 0; q < n; q++) { const u = mod(t * vel + q / n, 1); voa(curva, volta ? 1 - u : u, cor, 0.045); } }
  function cabo(c, t, vel, n, cor) { const cv = c.userData.curva; for (let q = 0; q < n; q++) pulso(cv.getPointAt(mod(t * vel + q / n, 1)), cor, 0.9, 0.03); }
  // onda de broadcast: esfera saindo do aparelho e apagando ao crescer
  function onda(i, centro, fase, cor) { const o = ONDAS[i]; if (fase < 0 || fase > 1) return; o.visible = true; o.position.copy(centro); o.scale.setScalar(0.05 + 2.6 * fase); o.material.color.setHex(cor); o.material.opacity = 0.22 * (1 - fase); }
  M3.render = function (t, seg) {
    seg_ = seg;
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; PULSOS.forEach(p => { p.visible = false; }); ONDAS.forEach(o => { o.visible = false; });
    Object.values(ET).forEach(e => { e.material.opacity = 0; }); LEASE.material.opacity = 0;
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    const A = ARCOS, NBc = A.alvo.nb, OK = '#3dff9a', RUIM = '#ff5a4d', AM = '#ffb020', AZ = '#19c3ff';
    const IP = { nb: '192.168.1.105', cel: '192.168.1.106', tv: '192.168.1.107', cons: '192.168.1.108' };
    // ---- o que cada cena mostra
    let nbModo = 'ok', celModo = 'ok', tvModo = 'ok', dhcpLigado = true;
    RT2.visible = id === 'dois'; CABOS.lan2.visible = id === 'dois';
    if (id === 'gancho' || id === 'apipa') {
      nbModo = 'apipa'; celModo = 'sem'; tvModo = 'ok';
      // câmera colada na tela: sem onda, pacote nem etiqueta na frente dela (a própria tela mostra o 169.254)
    } else if (id === 'o_que') {
      ['nb', 'cel', 'tv', 'cons'].forEach((k, i) => trem(A[k], t + i * 0.13, 0.55, 2, VERDE));
      ap(ET.rt, quando(seg, 'dhcp'), 'servidor DHCP', AZ);
    } else if (['discover', 'offer', 'request', 'ack'].includes(id)) {
      const P = 2.2, f = mod(lt, P) / P;
      const passo = ['discover', 'offer', 'request', 'ack'].indexOf(id);
      nbModo = 'espera' + (Math.floor(lt * 2.5) % 4) + passo;
      if (id === 'discover' || id === 'request') {   // broadcast: a onda alcança todo mundo, e o pacote chega no roteador
        onda(0, NBc, f, id === 'discover' ? AMBAR : CIANO); voa(A.nb, 1 - f * 1.25, id === 'discover' ? AMBAR : CIANO);
        ap(ET.nb, 0.2, id === 'discover' ? 'sem IP: 0.0.0.0' : 'quero o 192.168.1.105', id === 'discover' ? AM : AZ);
      } else {   // offer e ack: unicast, do roteador só para o notebook
        voa(A.nb, f * 1.25, VERDE, 0.07);
        const tc = id === 'ack' ? quando(seg, 'confirma') : 0;
        if (id === 'ack' && lt > tc) nbModo = 'ok';
        ap(ET.nb, 0.2, id === 'offer' ? 'oferta: 192.168.1.105' : lt > tc ? '192.168.1.105' : 'quero o 192.168.1.105', id === 'offer' ? AM : lt > tc ? OK : AZ);
      }
      Object.values(ET).forEach(e => { e.material.opacity = 0; });   // prints 1 (09/12): cortavam na borda; o painel já mostra o DORA
    } else if (id === 'lease') {
      // concessão de 24 h; na metade (12 h) o notebook pede para renovar e o roteador confirma de novo
      const tm = quando(seg, 'metade'), k = clamp(lt / Math.max(0.5, tm));
      const resta = lt < tm ? 24 - 12 * k : 24, hh = Math.floor(resta), mm = Math.floor((resta - hh) * 60);
      nbModo = 'lease' + String(Math.max(0, resta - 12) | 0).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
      ap(LEASE, 0.3, lt < tm ? `concessão: ${hh} h` : lt < tm + 1.2 ? 'renovando…' : 'renovada: 24 h', lt < tm ? AZ : lt < tm + 1.2 ? AM : OK);
      if (lt > tm && lt < tm + 1.2) { const f = (lt - tm) / 1.2; voa(A.nb, f < 0.5 ? 1 - f * 2 : (f - 0.5) * 2, f < 0.5 ? CIANO : VERDE, 0.06); }
    } else if (id === 'causas') {
      nbModo = 'apipa'; celModo = 'sem'; tvModo = 'sem'; dhcpLigado = false;
      const P = 1.8; ['nb', 'cel'].forEach((k, i) => onda(i, A.alvo[k], mod(lt + i * 0.8, P) / P, AMBAR));
      ap(ET.nb, 0.3, '169.254.37.112', RUIM); ap(ET.cel, 0.5, '169.254.8.20', RUIM); ap(ET.tv, 0.7, '169.254.90.3', RUIM); ap(ET.cons, 0.9, '169.254.4.77', RUIM);
      ap(ET.rt, 0.2, 'DHCP sem resposta', RUIM);
    } else if (id === 'dois') {
      // o segundo roteador, ligado pela LAN, também responde: TV e videogame recebem 10.0.0.x e ficam sem internet
      const t2 = quando(seg, 'segundo'); tvModo = lt > t2 + 0.8 ? 'sem' : 'ok';
      trem(A.nb, t, 0.5, 2, VERDE); trem(A.cel, t + 0.3, 0.5, 2, VERDE);
      ap(ET.nb, 0.2, IP.nb, OK); ap(ET.cel, 0.4, IP.cel, OK); ap(ET.rt, 0.3, 'DHCP 192.168.1.x', OK);
      if (lt > t2) { cabo(CABOS.lan2, t, 0.7, 4, AMBAR); trem(A['2tv'], t, 0.55, 2, AMBAR); trem(A['2cons'], t + 0.4, 0.55, 2, AMBAR);
        ap(ET.rt2, t2 + 0.2, '2º DHCP: 10.0.0.x', AM); ap(ET.tv, t2 + 0.8, '10.0.0.12', AM); ap(ET.cons, t2 + 1.0, '10.0.0.13', AM); }
    } else if (id === 'dica') {
      const tr = quando(seg, 'renew');
      nbModo = lt < tr + 0.6 ? 'renew0' : 'renew1';
      if (lt > tr && lt < tr + 1.6) { const f = (lt - tr) / 1.6; if (f < 0.5) onda(0, NBc, f * 2, CIANO); else voa(A.nb, (f - 0.5) * 2, VERDE, 0.06); }
      // sem etiqueta: na câmera colada ela batia no selo do topo (prints 3); a tela já mostra o 192.168.1.105
    } else if (id === 'resumo' || id === 'proximo_ep') {
      ['nb', 'cel', 'tv', 'cons'].forEach((k, i) => trem(A[k], t + i * 0.13, 0.45, 2, VERDE));
      if (id === 'resumo') { ap(ET.nb, 0.4, IP.nb, OK); ap(ET.cel, 0.6, IP.cel, OK); ap(ET.tv, 0.8, IP.tv, OK); ap(ET.cons, 1.0, IP.cons, OK); }
    }
    NBT(nbModo); CELT(celModo); TVT(tvModo);
    cabo(CABOS.wan, t, 0.5, dhcpLigado ? 2 : 0, LUZ);
    RTLEDS.userData.leds.forEach((l, i) => l.material.color.setHex(!dhcpLigado && i > 1 ? 0x5a1010 : i === 0 ? VERDE : (Math.floor(t * 5 + i) % 3 ? VERDE : 0x1a5a30)));
    RT2.userData.leds.forEach((l, i) => l.material.color.setHex(Math.floor(t * 6 + i) % 3 ? AMBAR : 0x4a3008));
    // etiquetas: em cima de cada aparelho (TV abaixo da tela, roteadores acima das antenas)
    const pos = { nb: V(NB.x, NB.y + 0.36, NB.z - 0.08), cel: V(CEL.x + 0.05, CEL.y + 0.27, CEL.z), tv: V(TV.x, TV.y - 0.27, TV.z + 0.1), cons: V(CONS.x + 0.2, CONS.y + 0.14, CONS.z + 0.1),
      rt: V(RT.x + 0.15, RT.y + 0.32, RT.z + 0.05), rt2: V(RT2P.x - 0.25, RT2P.y + 0.32, RT2P.z + 0.05) };
    Object.keys(pos).forEach(k => ET[k].position.copy(pos[k])); LEASE.position.copy(V(NB.x, NB.y + 0.29, NB.z - 0.08));
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    // tamanho das etiquetas constante na tela (3,4% da altura)
    C.updateMatrixWorld();
    Object.values(ET).concat([LEASE]).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.034 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes15 = M3;
})();
