/* Cena própria do episódio #24 da série "Redes na Prática" (MTU: o pacote que não passa) — 10/12.
   Feita em código (Three.js): o CENTRO DE DISTRIBUIÇÃO (o #23 foi a rodovia, o #22 o bairro, o #21 o datacenter, o
   #20 o prédio, o #19 a planta, o #18 o quarto gamer, o #17 a rota de luz, o #16 o globo, o #15 a sala, o #14 o
   escritório):
   - a esteira leva as caixas (os pacotes) do notebook, na mesa à esquerda, até a doca da internet, à direita; o
     tamanho da caixa é o tamanho do pacote (exagerado, para 8 bytes aparecerem);
   - dois gabaritos amarelos com a barra listrada na altura do MTU: 1500 na rede de casa e 1492 no trecho PPPoE;
     a caixa que não cabe bate na barra (ela acende em vermelho);
   - o cortador azul parte a caixa em pedaços (fragmentação); a caixa com o selo NÃO FRAGMENTAR para no gabarito e
     o aviso laranja (grande demais) volta pelo alto até o notebook; no buraco negro, um painel vermelho barra o
     aviso e ninguém fica sabendo;
   - o cabeçalho de 28 bytes é a faixa azul no topo da caixa (1472 + 28 = 1500; 1464 + 28 = 1492);
   - a tela do notebook mostra o ping que funciona e o site carregando, o ping -f -l e o MTU 1492 no roteador.
   IP de documentação (203.0.113.10); nada de sorteio (só hash), tudo é função do tempo t. */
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


  // ---------------------------------------------------------------- centro de distribuição (metros): esteira ao longo de x; casa à esquerda, internet à direita
  const BELT = 0.82, X0 = -4.2, X1 = 4.7;
  const ARCO1 = -3.0, ARCO2 = -0.55, CORTE = -1.35, FW = -2.0;
  const PC = V(-5.15, 0, 0.15), PORTA = V(5.35, 0, 0);
  const Hb = (b) => Math.max(0.1, 0.1 + (b - 1440) / 60 * 0.42);   // altura da caixa (exagerada para ver a diferença de 8 bytes)
  const VAO = { [ARCO1]: Hb(1500) + 0.012, [ARCO2]: Hb(1492) + 0.012 };

  const M3 = { on: false };
  M3.PECAS = ['esteira', 'arco', 'caixa', 'pc', 'final'];
  M3.Hb = Hb;
  let R, S, C, W, H, ST, PORT, GLOW, CENA, PULSOS, TAGS, XIS, CAIXAS, LAMINA, AVISO, MURO, NBT, CINTA, BARRAS = {}, NB_TELA, NB_N;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x1a2130); S.fog = new THREE.Fog(0x1a2130, 12, 26);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._fundo = []; M3._placas = [];
    galpao(); esteira(); arco(ARCO1, 1500); arco(ARCO2, 1492); cortador(); muro(); mesa(); doca();
    CAIXAS = []; for (let i = 0; i < 6; i++) CAIXAS.push(caixa());
    PULSOS = []; for (let i = 0; i < 30; i++) { const s = glow(0xffffff, 0.1, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    TAGS = []; for (let i = 0; i < 6; i++) TAGS.push(etiqueta(760));
    AVISO = aviso(); XIS = xis();
    CENA.updateMatrixWorld(true);
    NB_TELA = new THREE.Vector3(); M3._nbTela.getWorldPosition(NB_TELA);
    NB_N = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 60);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: [] };
    M3.on = true; return cv;
  };

  function galpao() {
    CENA.add(new THREE.HemisphereLight(0xe8f0ff, 0x3a3a40, 1.5));
    const sol = new THREE.DirectionalLight(0xfff2e0, 1.2); sol.position.set(-3, 8, 6); CENA.add(sol);
    const piso = tex(512, 512, (q) => { q.fillStyle = '#8c9096'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 1400; i++) { q.fillStyle = `rgba(0,0,0,${0.03 + hash(i) * 0.05})`; q.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 3, 3); } q.strokeStyle = 'rgba(0,0,0,.18)'; q.lineWidth = 3; q.strokeRect(0, 0, 512, 512); }, [8, 8]);
    m(new THREE.PlaneGeometry(30, 24), std(0xffffff, { map: piso, roughness: 0.85 }), 0, 0, -2).rotation.x = -Math.PI / 2;
    // faixas de segurança amarelas ao lado da esteira
    [-0.75, 0.75].forEach(z => { const f = m(new THREE.PlaneGeometry(X1 - X0 + 1.4, 0.08), bas(0xf2c200), (X0 + X1) / 2, 0.004, z); f.rotation.x = -Math.PI / 2; });
    // parede do fundo escura, com luminárias altas (nada claro atrás dos títulos)
    const pr = m(new THREE.PlaneGeometry(30, 9), std(0x2a3342, { roughness: 0.95 }), 0, 4.5, -5.5); M3._fundo.push(pr);
    for (let x = -6; x <= 6; x += 3) { const l = m(new THREE.CylinderGeometry(0.28, 0.36, 0.14, 20, 1, true), std(0x5a606a, { side: THREE.DoubleSide }), x, 4.2, -1.2); M3._fundo.push(l); const gl = glow(0xfff2d0, 1.2, 0.5); gl.position.set(x, 4.1, -1.2); CENA.add(gl); M3._fundo.push(gl); }
    // estantes porta-palete no fundo, baixas
    for (let i = 0; i < 4; i++) { const g = new THREE.Group(); g.position.set(-4.5 + i * 3, 0, -4.8); CENA.add(g); M3._fundo.push(g);   // mais longe: poluíam o meio do quadro (prints 2)
      [-1.2, 1.2].forEach(x => [-0.4, 0.4].forEach(z => m(new THREE.BoxGeometry(0.06, 1.3, 0.06), std(0x2a5aa8), x, 0.65, z, g)));   // estantes baixas: altas, batiam nos títulos (prints 1)
      [0.5, 1.25].forEach(y => { m(new THREE.BoxGeometry(2.5, 0.07, 0.08), std(0xe06a1a), 0, y, -0.4, g); m(new THREE.BoxGeometry(2.5, 0.07, 0.08), std(0xe06a1a), 0, y, 0.4, g); });
      for (let k = 0; k < 6; k++) { const h = 0.3 + hash(i * 6 + k) * 0.25; if (hash(i * 6 + k + 99) > 0.25) m(new THREE.BoxGeometry(0.62, h, 0.6), std(0xb58a5a), -0.9 + (k % 3) * 0.9, (k < 3 ? 0.54 : 1.29) + h / 2, 0, g); } }
  }
  function esteira() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'esteira';
    const L = X1 - X0, cx = (X0 + X1) / 2, aco = std(0x9aa2ae, { metalness: 0.6, roughness: 0.35 });
    [-0.39, 0.39].forEach(z => m(new THREE.BoxGeometry(L, 0.14, 0.05), aco, cx, BELT - 0.05, z, g));
    for (let x = X0 + 0.2; x < X1; x += 1.25) [-0.36, 0.36].forEach(z => m(new THREE.BoxGeometry(0.06, BELT - 0.1, 0.06), aco, x, (BELT - 0.1) / 2, z, g));
    const cinta = tex(256, 64, (q) => { q.fillStyle = '#23262b'; q.fillRect(0, 0, 256, 64); q.strokeStyle = '#30343a'; q.lineWidth = 6; for (let x = 0; x < 256; x += 32) { q.beginPath(); q.moveTo(x, 8); q.lineTo(x + 14, 32); q.lineTo(x, 56); q.stroke(); } }, [L * 2, 1]);
    CINTA = cinta; const c = m(new THREE.BoxGeometry(L, 0.04, 0.72), std(0xffffff, { map: cinta, roughness: 0.9 }), cx, BELT - 0.02, 0, g);
    M3._solidos.push(g);
    // placas no chão: o trecho de cada enlace
    [['rede de casa · 1500', (X0 + ARCO2) / 2 - 0.2, '#3dff9a'], ['PPPoE · 1492', (ARCO2 + 2.2) / 2, '#ffb020'], ['internet · 1500', 3.6, '#19c3ff']].forEach(([s, x, cor]) => {
      const t = tex(640, 110, (q) => { q.fillStyle = '#0b0f16'; q.beginPath(); q.roundRect(0, 0, 640, 110, 20); q.fill(); q.strokeStyle = cor; q.lineWidth = 8; q.stroke(); q.fillStyle = cor; q.font = 'bold 56px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s, 320, 58); });
      M3._placas.push(m(new THREE.PlaneGeometry(1.2, 0.2), bas(0xffffff, { map: t, toneMapped: false }), x, 0.45, 0.42)); });
  }
  function arco(x, mtu) {
    // o gabarito: duas colunas e a barra listrada na altura do MTU do enlace
    const g = new THREE.Group(); g.position.set(x, 0, 0); CENA.add(g); g.userData.nome = 'arco' + mtu;
    const aco = std(0xf2c200, { metalness: 0.3, roughness: 0.5 });
    [-0.5, 0.5].forEach(z => m(new THREE.BoxGeometry(0.1, 2.0, 0.1), aco, 0, 1.0, z, g));
    const lis = tex(256, 32, (q) => { for (let i = 0; i < 8; i++) { q.fillStyle = i % 2 ? '#111' : '#f2c200'; q.beginPath(); q.moveTo(i * 32, 0); q.lineTo(i * 32 + 32, 0); q.lineTo(i * 32 + 16, 32); q.lineTo(i * 32 - 16, 32); q.fill(); } });
    const y = BELT + VAO[x];
    const barra = m(new THREE.BoxGeometry(0.08, 0.07, 1.0), std(0xffffff, { map: lis, emissive: 0x000000 }), 0, y + 0.035, 0, g); BARRAS[x] = barra;
    m(new THREE.BoxGeometry(0.1, 0.1, 1.1), aco, 0, 2.0, 0, g);
    const t = tex(512, 140, (q) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 512, 140); q.strokeStyle = '#f2c200'; q.lineWidth = 10; q.strokeRect(5, 5, 502, 130); q.fillStyle = '#f2c200'; q.font = 'bold 74px "DejaVu Sans Mono", monospace'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('MTU ' + mtu, 256, 74); });
    const pl = m(new THREE.PlaneGeometry(0.95, 0.26), bas(0xffffff, { map: t, toneMapped: false }), 0.06, 1.75, 0, g); pl.rotation.y = Math.PI / 2;
    const pl2 = m(new THREE.PlaneGeometry(0.95, 0.26), bas(0xffffff, { map: t, toneMapped: false }), -0.06, 1.75, 0, g); pl2.rotation.y = -Math.PI / 2;
    M3._solidos.push(g);
  }
  function cortador() {
    const g = new THREE.Group(); g.position.set(CORTE, 0, 0); CENA.add(g); g.userData.nome = 'cortador';
    const az = std(0x2a6ad8, { metalness: 0.4 });
    [-0.48, 0.48].forEach(z => m(new THREE.BoxGeometry(0.14, 1.9, 0.14), az, 0, 0.95, z, g));
    m(new THREE.BoxGeometry(0.2, 0.22, 1.1), az, 0, 1.9, 0, g);
    LAMINA = m(new THREE.BoxGeometry(0.03, 0.4, 0.82), std(0xdfe6ee, { metalness: 0.9, roughness: 0.2 }), 0, 1.6, 0, g);
    M3._solidos.push(g); M3._cortador = g;
  }
  function muro() {
    // o firewall que barra o aviso de volta (buraco negro): painel vermelho translúcido no alto
    MURO = new THREE.Group(); MURO.position.set(FW, 1.5, 0); CENA.add(MURO); MURO.visible = false;
    m(new THREE.BoxGeometry(0.06, 0.6, 1.1), bas(0xff3a3a, { transparent: true, opacity: 0.45, toneMapped: false }), 0, 0, 0, MURO);
    const t = tex(512, 110, (q) => { q.fillStyle = '#ff5a4d'; q.font = 'bold 70px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('bloqueado', 256, 58); });
    const p = m(new THREE.PlaneGeometry(1.0, 0.22), bas(0xffffff, { map: t, transparent: true, toneMapped: false }), 0.04, 0.0, 0, MURO); p.rotation.y = Math.PI / 2;
  }
  function mesa() {
    const g = new THREE.Group(); g.position.copy(PC); CENA.add(g); g.userData.nome = 'mesa';
    m(RB(0.9, 0.05, 0.6, 0.01), std(0x6a4a2a), 0, 0.74, 0, g);
    [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.04, 0.72, 0.04), std(0x333), x, 0.36, z, g));
    const n = new THREE.Group(); n.position.set(0, 0.765, 0.02); n.rotation.y = 0.55; g.add(n);
    m(RB(0.36, 0.016, 0.24, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.008, 0, n);
    const tp = new THREE.Group(); tp.position.set(0, 0.016, -0.12); tp.rotation.x = -0.16; n.add(tp);
    m(RB(0.36, 0.235, 0.008, 0.006), std(0x9ea3ab, { metalness: 0.6, roughness: 0.3 }), 0, 0.118, 0, tp);
    const t = tela(1024, 660);
    M3._nbTela = m(new THREE.PlaneGeometry(0.336, 0.213), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.12, 0.0058, tp);
    M3._solidos.push(g);
    const lin = (q, s, x, y, cor, tam) => { q.fillStyle = cor; q.font = `bold ${tam || 34}px "DejaVu Sans Mono", monospace`; q.fillText(s, x, y); };
    NBT = function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0c0f14'; q.fillRect(0, 0, 1024, 660); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 64);
        if (modo === 'gancho') {
          lin(q, 'Prompt de comando', 24, 44, '#9fc4ff', 30);
          lin(q, '> ping 203.0.113.10', 30, 130, '#e8ecf2'); lin(q, 'Resposta: bytes=32 tempo=12ms', 30, 185, '#3dff9a', 30); lin(q, 'Resposta: bytes=32 tempo=11ms', 30, 230, '#3dff9a', 30);
          q.fillStyle = '#1a1e26'; q.fillRect(20, 290, 984, 340); lin(q, 'site.exemplo', 40, 345, '#9aa7b6', 30);
          q.strokeStyle = '#19c3ff'; q.lineWidth = 12; q.beginPath(); q.arc(512, 490, 58, 0.3, 4.9); q.stroke(); lin(q, 'carregando...', 400, 600, '#ffb020', 32);
        } else if (modo === 'teste' || modo === 'desce' || modo === 'pppoe') {
          lin(q, 'Prompt de comando', 24, 44, '#9fc4ff', 30);
          const ls = [['> ping 203.0.113.10 -f -l 1472', '#e8ecf2'], ['O pacote precisa ser fragmentado,', '#ff5a4d'], ['mas DF está definido.', '#ff5a4d']];
          if (modo !== 'teste') ls.push(['> ping 203.0.113.10 -f -l 1464', '#e8ecf2'], ['Resposta: bytes=1464 tempo=13ms', '#3dff9a']);
          ls.forEach(([s, c], i) => lin(q, s, 30, 130 + i * 62, c, 34));
          if (modo !== 'teste') lin(q, '1464 + 28 = 1492', 30, 600, '#ffb020', 44);
        } else if (modo === 'dica') {
          lin(q, 'Roteador · WAN · avançado', 24, 44, '#9fc4ff', 30);
          lin(q, 'Conexão', 40, 170, '#8a929e', 36); lin(q, 'PPPoE', 420, 170, '#e8ecf2', 38);
          lin(q, 'MTU', 40, 300, '#8a929e', 36); q.fillStyle = 'rgba(61,255,154,.12)'; q.fillRect(400, 248, 300, 74); lin(q, '1492', 420, 302, '#3dff9a', 48);
          lin(q, '✓ salvo', 40, 450, '#3dff9a', 40); lin(q, 'sites e VPN ok', 40, 540, '#e8ecf2', 38);
        } else {
          lin(q, 'Enviando...', 30, 130, '#9aa7b6', 34);
        }
      });
    };
  }
  function doca() {
    const g = new THREE.Group(); g.position.copy(PORTA); CENA.add(g); g.userData.nome = 'doca';
    m(new THREE.BoxGeometry(0.2, 2.4, 0.2), std(0x3a4250), 0, 1.2, -0.75, g); m(new THREE.BoxGeometry(0.2, 2.4, 0.2), std(0x3a4250), 0, 1.2, 0.75, g); m(new THREE.BoxGeometry(0.2, 0.2, 1.7), std(0x3a4250), 0, 2.4, 0, g);
    m(new THREE.PlaneGeometry(1.3, 2.3), bas(0x19c3ff, { transparent: true, opacity: 0.35, toneMapped: false }), -0.02, 1.15, 0, g).rotation.y = -Math.PI / 2;
    const t = tex(512, 110, (q) => { q.fillStyle = '#19c3ff'; q.font = 'bold 72px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('INTERNET', 256, 58); });
    m(new THREE.PlaneGeometry(1.2, 0.26), bas(0xffffff, { map: t, transparent: true, toneMapped: false }), -0.12, 2.65, 0, g).rotation.y = -Math.PI / 2;
    M3._solidos.push(g);
  }
  function caixa() {
    const g = new THREE.Group(); g.visible = false; CENA.add(g);
    const corpo = m(new THREE.BoxGeometry(0.5, 1, 0.46), std(0xc49a6a, { roughness: 0.85 }), 0, 0, 0, g);
    const fita = m(new THREE.BoxGeometry(0.505, 1, 0.08), std(0xd8b88a), 0, 0, 0, g);
    const cab = m(new THREE.BoxGeometry(0.51, 1, 0.47), std(0x2a8ad8, { roughness: 0.6 }), 0, 0, 0, g);   // os 28 bytes de cabeçalho
    const sel = m(new THREE.PlaneGeometry(0.36, 0.14), bas(0xffffff, { map: tex(256, 100, (q) => { q.fillStyle = '#d02020'; q.fillRect(0, 0, 256, 100); q.fillStyle = '#fff'; q.font = 'bold 30px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('NÃO', 128, 32); q.fillText('FRAGMENTAR', 128, 70); }), toneMapped: false }), 0, 0, 0.236, g);
    g.userData = { corpo, fita, cab, sel };
    return g;
  }
  function aviso() { const s = glow(0xff7a1a, 0.38, 0); CENA.add(s); const e = etiqueta(760); return { s, e }; }
  function xis() { const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.4, 0.4, 1); s.renderOrder = 22; CENA.add(s); return s; }
  M3.auditoria = function () {
    CENA.updateMatrixWorld(true);
    const out = { pecas_sobrepostas: [] }, cx = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.004) }));
    const pode = { 'esteira|arco1500': 1, 'esteira|arco1492': 1, 'esteira|cortador': 1, 'esteira|doca': 1 };
    for (let a = 0; a < cx.length; a++) for (let b = a + 1; b < cx.length; b++) { if (pode[cx[a].n + '|' + cx[b].n] || pode[cx[b].n + '|' + cx[a].n]) continue; if (cx[a].b.intersectsBox(cx[b].b)) out.pecas_sobrepostas.push(cx[a].n + ' x ' + cx[b].n); }
    // a regra do gabarito: 1500 passa no arco de 1500 e não no de 1492; 1464 + 28 passa no de 1492
    out.gabarito = { '1500_no_1500': Hb(1500) <= VAO[ARCO1], '1500_no_1492': Hb(1500) <= VAO[ARCO2], '1492_no_1492': Hb(1492) <= VAO[ARCO2] };
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const LARGO = { pos: V(-3.4, 3.4, 6.6), alvo: V(0.4, 0.9, -0.2) };
  const NO_ARCO2 = { pos: V(-1.0, 2.3, 4.4), alvo: V(-0.7, 1.65, 0) };
  const NB = (dist, sobe) => ({ pos: NB_TELA.clone().addScaledVector(NB_N, dist), alvo: NB_TELA.clone().add(V(0, sobe || 0, 0)) });
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return mistura(NB(0.86, -0.03), NB(0.82, -0.03), s);   // tela inteira (prints 1: cortada)
      case 'o_que': return mistura({ pos: V(-3.3, 2.4, 4.8), alvo: V(-2.9, 1.7, 0) }, { pos: V(-3.2, 2.35, 4.5), alvo: V(-2.9, 1.7, 0) }, s);
      case 'maior': return mistura({ pos: V(-1.6, 2.4, 4.8), alvo: V(-1.2, 1.7, 0) }, { pos: V(-1.5, 2.35, 4.5), alvo: V(-1.2, 1.7, 0) }, s);
      case 'df': return mistura({ pos: V(-2.2, 2.6, 5.6), alvo: V(-1.8, 1.75, 0) }, { pos: V(-2.3, 2.65, 5.9), alvo: V(-1.9, 1.75, 0) }, s);
      case 'buraco': return mistura({ pos: V(-1.8, 1.9, 4.4), alvo: V(-1.6, 1.45, 0) }, { pos: V(-1.8, 1.9, 4.1), alvo: V(-1.6, 1.45, 0) }, s);
      case 'sintoma': return mistura(LARGO, { pos: V(-3.0, 3.0, 5.6), alvo: V(-0.4, 0.95, -0.2) }, s);
      case 'teste': return mistura(NB(1.34, 0.04), NB(1.28, 0.04), s);   // tela inteira acima da legenda (prints 2: cortada embaixo)
      case 'conta': return mistura({ pos: V(-3.4, 2.25, 3.8), alvo: V(-3.0, 1.6, 0) }, { pos: V(-3.35, 2.2, 3.5), alvo: V(-3.0, 1.6, 0) }, s);
      case 'desce': return mistura(NO_ARCO2, { pos: V(-1.0, 2.25, 4.1), alvo: V(-0.7, 1.65, 0) }, s);
      case 'pppoe': return mistura({ pos: V(-1.0, 1.65, 3.8), alvo: V(-0.6, 1.25, 0) }, { pos: V(-1.0, 1.62, 3.5), alvo: V(-0.6, 1.25, 0) }, s);
      case 'dica': return mistura(NB(0.86, -0.03), NB(0.82, -0.03), s);
      case 'resumo': return mistura(LARGO, { pos: V(-2.6, 3.6, 7.2), alvo: V(0.8, 0.9, -0.2) }, s);
      case 'proximo_ep': return mistura({ pos: V(-0.8, 1.8, 6.8), alvo: V(0.5, 1.5, -1) }, { pos: V(-0.7, 1.75, 6.4), alvo: V(0.5, 1.5, -1) }, s);
      default: return LARGO;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, NT = 0, NC = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function tag(p, txt, cor, dy) { if (NT >= TAGS.length) return; const e = TAGS[NT++]; e.userData.poe(txt, cor); e.material.opacity = 1; e.position.copy(p).add(V(0, dy == null ? 0.3 : dy, 0)); }
  // uma caixa de b bytes (cab = quantos são cabeçalho, só para colorir), no x da esteira; larg < 1 para os pedaços
  function bota(x, b, o) {
    o = o || {}; if (NC >= CAIXAS.length) return null; const g = CAIXAS[NC++], h = Hb(b), hc = o.cab ? h - Hb(b - o.cab) : 0, ud = g.userData, w = o.larg || 1;
    g.visible = true; g.position.set(x, BELT, o.z || 0); g.scale.set(w, 1, 1);
    ud.corpo.scale.y = h - hc; ud.corpo.position.y = (h - hc) / 2; ud.fita.scale.y = h - hc + 0.002; ud.fita.position.y = (h - hc) / 2;
    ud.cab.visible = hc > 0; ud.cab.scale.y = Math.max(0.001, hc); ud.cab.position.y = h - hc / 2;
    ud.sel.visible = !!o.df; ud.sel.position.y = Math.min(h * 0.5, h - 0.08); ud.sel.scale.set(1 / w, 1, 1);
    if (o.rot !== false && o.tag !== null) tag(V(x, BELT + h, o.z || 0), o.tag || (b + ' bytes'), o.cor || '#e8ecf2', 0.2);
    return g;
  }
  // anda pela esteira e para no primeiro arco em que não cabe; devolve { x, parou }
  function anda(b, x0, v, tt) {
    let x = x0 + v * tt; const h = Hb(b);
    for (const a of [ARCO1, ARCO2]) if (h > VAO[a] && x0 < a - 0.27 && x > a - 0.27) return { x: a - 0.27, parou: a };
    return { x, parou: null };
  }
  function avisoVolta(u, bloqueio) {
    // o aviso (ICMP: grande demais) volta do arco 2 para o notebook pelo alto; com bloqueio, some no muro
    AVISO.s.material.opacity = 0; AVISO.e.material.opacity = 0;
    if (u <= 0 || u > 1) return;
    const xa = ARCO2, xb = PC.x + 0.3, uu = bloqueio ? Math.min(u, (FW - xa) / (xb - xa)) : u;
    const x = xa + (xb - xa) * uu, y = 1.45 + Math.sin(Math.PI * uu) * 0.2;
    const fim = bloqueio && uu < u;
    AVISO.s.material.opacity = fim ? Math.max(0, 1 - (u - uu) * 6) : 1; AVISO.s.position.set(x, y, 0);
    if (!fim) { AVISO.e.userData.poe('grande demais', '#ff9a3d'); AVISO.e.material.opacity = 1; AVISO.e.position.set(x, y + 0.28, 0); }
  }
  const ORDEM = ['gancho', 'o_que', 'maior', 'df', 'buraco', 'sintoma', 'teste', 'conta', 'desce', 'pppoe', 'dica', 'resumo', 'proximo_ep'];
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; NT = 0; NC = 0; PULSOS.forEach(p => { p.visible = false; }); CAIXAS.forEach(c => { c.visible = false; }); TAGS.forEach(e => { e.material.opacity = 0; }); XIS.material.opacity = 0;
    AVISO.s.material.opacity = 0; AVISO.e.material.opacity = 0; MURO.visible = false; LAMINA.position.y = 1.6;
    Object.values(BARRAS).forEach(b => b.material.emissive.setHex(0x000000));
    CINTA.offset.x = -t * 0.9;
    let nb = 'envia';
    const V0 = 1.3, bate = (a) => BARRAS[a].material.emissive.setHex(0xaa0000);
    if (id === 'gancho') nb = 'gancho';
    else if (id === 'o_que') { const f = mod(lt, 3.4); bota(X0 + 0.4 + f * V0, 1500, { cor: '#3dff9a' }); }
    else if (id === 'maior') {
      // sem DF: o cortador parte a caixa em dois pedaços que seguem
      const f = mod(lt, 4.2), x = X0 + 1.6 + f * V0;
      if (x < CORTE) bota(x, 1500);
      else { const k = clamp((x - CORTE) / 0.35); LAMINA.position.y = 1.6 - Math.sin(Math.PI * k) * 0.55; bota(x + 0.14 * k, 1464, { larg: 0.48, tag: 'pedaço 1' }); bota(x - 0.14 * k - 0.1 * k, 1464, { larg: 0.48, tag: 'pedaço 2', z: 0 }); }
    } else if (id === 'df' || id === 'buraco') {
      const f = mod(lt, 4.6), r = anda(1500, CORTE + 0.35, V0, f);
      bota(r.x, 1500, { df: true, tag: '1500 · não fragmentar', cor: '#ff5a4d' });
      if (r.parou) { const tp = (r.parou - 0.27 - CORTE - 0.35) / V0; if (f > tp) bate(r.parou); avisoVolta((f - tp - 0.3) / 1.6, id === 'buraco'); }
      if (id === 'buraco') { MURO.visible = true; if (f > 3.4) { XIS.material.opacity = 0.9; XIS.position.set(FW, 1.95, 0); } }
    } else if (id === 'sintoma' || id === 'resumo' || id === 'proximo_ep') {
      // pacotes pequenos (ping, começo da conexão) passam; o grande da página trava no trecho PPPoE
      const f = mod(lt, 5.0);
      [0, 1.6].forEach(o => { const ff = mod(f + o, 5.0); bota(X0 + 0.4 + ff * V0 * 1.6, 1440, { tag: id === 'sintoma' ? 'ping' : null, cor: '#3dff9a' }); });
      if (id !== 'proximo_ep') { const r = anda(1500, X0 + 0.4, V0, f); bota(r.x, 1500, { df: true, tag: id === 'sintoma' ? 'página' : null, cor: '#ff5a4d' }); if (r.parou) bate(r.parou); }
    } else if (id === 'teste') nb = 'teste';
    else if (id === 'conta') { const f = mod(lt, 3.6); bota(X0 + 0.25 + f * V0 * 0.9, 1500, { cab: 28, tag: '1472 + 28 = 1500', cor: '#19c3ff' }); }
    else if (id === 'desce') {
      // 1472 e 1468 batem no trecho PPPoE; 1464 passa
      nb = 'desce'; const etapa = Math.min(2, Math.floor(lt / (d / 3))), b = [1472, 1468, 1464][etapa], f = lt - etapa * d / 3;
      const r = anda(b + 28, ARCO2 - 1.6, V0, f); bota(r.x, b + 28, { cab: 28, df: true, tag: b + ' + 28', cor: r.parou ? '#ff5a4d' : '#3dff9a' }); if (r.parou) bate(r.parou);
    } else if (id === 'pppoe') { nb = 'pppoe'; const f = mod(lt, 3.2); bota(ARCO2 - 1.4 + f * V0 * 0.8, 1492, { cab: 28, df: true, tag: '1464 + 28 = 1492', cor: '#3dff9a' }); }
    else if (id === 'dica') nb = 'dica';
    NBT(nb);
    // closes no notebook: o resto some (nada atrás do título)
    const close = id === 'gancho' || id === 'teste' || id === 'dica';
    M3._fundo.forEach(o => { o.visible = !close; });
    M3._placas.forEach(o => { o.visible = ['sintoma', 'resumo', 'proximo_ep', 'df'].includes(id); });   // de perto cortavam na borda (prints 1)
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    TAGS.concat([AVISO.e]).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.03 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes24 = M3;
})();
