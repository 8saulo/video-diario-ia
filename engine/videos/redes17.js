/* Cena própria do episódio #17 da série "Redes na Prática" (Ping e traceroute) — 10/12.
   Feita em código (Three.js): A ROTA, salto por salto, como uma estrada de luz num chão escuro (o #14 foi a mesa do
   escritório, o #15 a sala, o #16 a maquete com o globo):
   - no começo, a bancada do técnico com o notebook (a tela mostra ping, tracert, os asteriscos e o teste por partes);
   - depois, cinco estações em pedestais, numeradas como os saltos do traceroute: 1 roteador do cliente, 2 OLT do
     provedor, 3 roteador do provedor, 4 backbone, 5 servidor do site;
   - o pacote corre pela estrada com o TTL escrito nele: o ping vai e volta (eco); no truque do traceroute o pacote com
     TTL 1 morre no salto 1 e o roteador avisa, depois TTL 2 morre no 2, e assim por diante;
   - tempo de cada salto na etiqueta: no "salto que conta" o atraso começa no 3 e continua até o fim; quando o caminho
     trava, do 4 em diante vira asterisco.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, NBT, PULSOS, ROTA, VOLTA, EST, ET, TTL, XIS, ANEIS, CID, CLINHA, FITA;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff;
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
  const NB = V(0, 0.75, 0.6);   // notebook na bancada, tela virada para a câmera (+z); a rota segue para o fundo (-z)
  const HOPS = [
    { p: V(0.7, 0, -2.0), nome: 'roteador', ip: '192.168.1.1', ms: [1, 1, 1] },
    { p: V(-0.8, 0, -4.4), nome: 'OLT', ip: '100.64.0.1', ms: [3, 4, 3] },
    { p: V(0.9, 0, -7.0), nome: 'provedor', ip: '172.16.5.1', ms: [5, 5, 6] },
    { p: V(-0.7, 0, -9.9), nome: 'backbone', ip: '198.51.100.1', ms: [12, 11, 12] },
    { p: V(0.4, 0, -13.0), nome: 'site', ip: '203.0.113.10', ms: [14, 14, 15] },
  ];
  const ALT = 0.62;   // altura do topo dos pedestais
  // 10/12 (pedido do usuário): antes da estrada, a cidade vista de cima com cada salto num prédio (casa, provedor,
  // operadora, ponto de troca de tráfego, servidor do site); depois os prédios somem e os roteadores se juntam em fila
  const CP = [V(-3.0, 0, 3.4), V(1.6, 0, 1.0), V(-2.4, 0, -2.4), V(2.8, 0, -4.2), V(-0.6, 0, -6.4)];   // tudo na metade de baixo do quadro (prints q2: 4 e 5 atrás do título)
  const HB = [0.5, 2.4, 3.2, 2.8, 3.6];   // altura do prédio de cada salto (a casa é baixinha)
  const NOMES_CID = ['casa', 'provedor', 'operadora', 'PTT', 'site'];

  const M3 = { on: false };
  M3.PECAS = ['terminal', 'rota', 'final'];
  let NB_TELA, NB_N;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x05080f); S.fog = new THREE.Fog(0x05080f, 9, 26);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._longe = [];
    chao(); bancada(); NBT = notebook(); EST = HOPS.map((h, i) => estacao(h, i)); estrada(); cidade();
    PULSOS = []; for (let i = 0; i < 70; i++) { const s = glow(LUZ, 0.08, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    ET = HOPS.map(() => etiqueta(980)); ET.nb = etiqueta(900);
    TTL = etiqueta(520); XIS = xis();
    CENA.updateMatrixWorld(true);
    NB_TELA = new THREE.Vector3(); M3._nbTela.getWorldPosition(NB_TELA);
    NB_N = V(0, 0, 1).applyQuaternion(M3._nbTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 400);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  function chao() {
    CENA.add(new THREE.HemisphereLight(0xbcd2f0, 0x10141c, 1.15));
    const k = new THREE.DirectionalLight(0xffffff, 1.4); k.position.set(2, 5, 4); CENA.add(k);
    const nb = new THREE.PointLight(0xffd6a6, 2.5, 3, 1.6); nb.position.set(0.4, 1.6, 1.4); CENA.add(nb);
    const grade = tex(512, 512, (g) => { g.fillStyle = '#0c1220'; g.fillRect(0, 0, 512, 512); g.strokeStyle = 'rgba(25,195,255,.3)'; g.lineWidth = 2;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(512, i * 64); g.stroke(); } }, [12, 12]);
    const p = m(new THREE.PlaneGeometry(24, 24), std(0xffffff, { map: grade, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), 0, 0, -6); p.rotation.x = -Math.PI / 2; M3._grade = p;   // sobre o chão da cidade: com offset não briga com ele
  }
  function bancada() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'bancada';
    m(RB(0.9, 0.035, 0.55, 0.008), std(0x3a3f48, { roughness: 0.5, metalness: 0.3 }), 0, 0.7325, 0.55, g);
    [[-0.4, 0.33], [0.4, 0.33], [-0.4, 0.77], [0.4, 0.77]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.03, 0.715, 0.03), std(0x1c1e22, { metalness: 0.5 }), x, 0.3575, z, g));
    // maleta de ferramentas ao lado (bancada do técnico)
    m(RB(0.26, 0.09, 0.16, 0.01), std(0xd4472f, { roughness: 0.5 }), 0.32, 0.795, 0.66, g);
    m(new THREE.BoxGeometry(0.12, 0.015, 0.02), std(0x1c1e22), 0.32, 0.85, 0.66, g);
    M3._solidos.push(g);
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans Mono", monospace`; q.fillText(txt, x, y); }
  function notebook() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(NB); g.rotation.y = -0.12; g.userData.nome = 'notebook';
    m(RB(0.34, 0.016, 0.23, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.008, 0, g);
    m(new THREE.PlaneGeometry(0.29, 0.11), std(0x14171c), 0, 0.0178, 0.025, g).rotation.x = -Math.PI / 2;
    const tampa = new THREE.Group(); tampa.position.set(0, 0.016, -0.115); tampa.rotation.x = -0.18; g.add(tampa);
    m(RB(0.34, 0.22, 0.008, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.11, 0, tampa);
    const t = tela(1024, 640);
    M3._nbTela = m(new THREE.PlaneGeometry(0.316, 0.198), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.112, 0.0058, tampa);
    M3._solidos.push(g);
    const cab = (q, cmd) => { q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 1024, 640); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 64); linhaMono(q, 'Prompt de Comando', 22, 44, '#9fc4ff', 30); linhaMono(q, cmd, 24, 120, '#e8ecf2', 36); };
    const tr = (q, linhas) => linhas.forEach(([n, a, b, c, ip, cor], i) => { const y = 190 + i * 78; linhaMono(q, String(n), 24, y, '#8a929e', 34); linhaMono(q, a, 80, y, cor, 34); linhaMono(q, b, 230, y, cor, 34); linhaMono(q, c, 380, y, cor, 34); linhaMono(q, ip, 540, y, '#c9d2df', 32); });
    const ms = (v) => v < 1 ? '<1 ms' : v + ' ms';
    return function (modo) {
      t.desenha(modo, (q) => {
        if (modo === 'gancho') {
          cab(q, 'C:\\> ping exemplo.com.br');
          [['182', '#ffb020'], ['240', '#ff5a4d'], ['176', '#ffb020'], ['311', '#ff5a4d']].forEach(([v, c], i) => linhaMono(q, `Resposta de 203.0.113.10: tempo=${v}ms`, 24, 200 + i * 80, c, 36));
          linhaMono(q, 'Onde está a demora?', 24, 560, '#ffb020', 44);
        } else if (modo === 'ping') {
          cab(q, 'C:\\> ping 203.0.113.10');
          [14, 14, 15, 14].forEach((v, i) => linhaMono(q, `Resposta de 203.0.113.10: tempo=${v}ms TTL=56`, 24, 200 + i * 80, '#3dff9a', 34));
          linhaMono(q, 'Perdidos = 0 (0%)', 24, 560, '#3dff9a', 40);
        } else if (modo === 'tracert' || modo === 'asterisco') {
          cab(q, 'C:\\> tracert exemplo.com.br');
          tr(q, HOPS.map((h, i) => (modo === 'asterisco' && i === 2) ? [i + 1, '*', '*', '*', 'Esgotado o tempo limite', '#ffb020'] : [i + 1, ms(h.ms[0]), ms(h.ms[1]), ms(h.ms[2]), h.ip, '#3dff9a']));
          linhaMono(q, 'Rastreamento concluído.', 24, 600, '#9aa7b6', 32);
        } else if (modo === 'dica') {
          cab(q, 'Teste por partes');
          [['ping 192.168.1.1', '<1 ms', '#3dff9a', 'roteador do cliente'], ['ping 100.64.0.1', '4 ms', '#3dff9a', 'gateway do provedor'], ['ping exemplo.com.br', '14 ms', '#3dff9a', 'site']].forEach(([c, v, cor, d], i) => {
            const y = 210 + i * 130; linhaMono(q, 'C:\\> ' + c, 24, y, '#e8ecf2', 34); linhaMono(q, 'tempo=' + v, 24, y + 52, cor, 36); linhaMono(q, d, 560, y + 52, '#8a929e', 30); });
          linhaMono(q, 'onde o tempo pular, é ali', 24, 610, '#ffb020', 38);
        }
      });
    };
  }
  // estação de cada salto: pedestal com anel aceso e o número; equipamento em escala 3x em cima (vitrine)
  function estacao(h, i) {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(h.p); g.userData.nome = 'salto' + (i + 1);
    m(new THREE.CylinderGeometry(0.42, 0.48, ALT, 40), std(0x161b24, { metalness: 0.5, roughness: 0.4 }), 0, ALT / 2, 0, g);
    const anel = m(new THREE.TorusGeometry(0.455, 0.018, 8, 60), bas(CIANO, { toneMapped: false }), 0, ALT - 0.06, 0, g); anel.rotation.x = Math.PI / 2;
    const nt = tex(256, 256, (q) => { q.fillStyle = '#0d1420'; q.beginPath(); q.arc(128, 128, 120, 0, 7); q.fill(); q.fillStyle = '#19c3ff'; q.font = 'bold 170px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(i + 1), 128, 140); });
    const num = m(new THREE.CircleGeometry(0.17, 40), bas(0xffffff, { map: nt, toneMapped: false }), 0, ALT / 2, 0.46, g);   // número na frente do pedestal
    num.rotation.x = -0.06;
    const eq = new THREE.Group(); eq.position.y = ALT; eq.scale.setScalar(3); g.add(eq);
    const preto = std(0x15171b, { roughness: 0.4 }), cinza = std(0x8c939e, { metalness: 0.6, roughness: 0.35 });
    const leds = [];
    const led = (x, y, z, pai) => { const l = m(new THREE.BoxGeometry(0.006, 0.004, 0.003), bas(0x0a1a10, { toneMapped: false }), x, y, z, pai); leds.push(l); return l; };
    if (i === 0) { m(RB(0.24, 0.045, 0.16, 0.01), preto, 0, 0.0225, 0, eq); [-0.09, 0.09].forEach(x => m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), preto, x, 0.13, -0.06, eq)); for (let k = 0; k < 5; k++) led(-0.06 + k * 0.03, 0.03, 0.0815, eq); }
    else if (i === 1) { m(RB(0.2, 0.16, 0.14, 0.006), cinza, 0, 0.08, 0, eq); for (let k = 0; k < 6; k++) { m(new THREE.BoxGeometry(0.02, 0.13, 0.004), std(0x262b33), -0.075 + k * 0.03, 0.08, 0.071, eq); led(-0.075 + k * 0.03, 0.14, 0.0745, eq); } }
    else if (i === 2) { m(RB(0.22, 0.06, 0.15, 0.006), cinza, 0, 0.03, 0, eq); for (let k = 0; k < 8; k++) { m(new THREE.BoxGeometry(0.016, 0.012, 0.004), bas(0x050608), -0.084 + k * 0.024, 0.03, 0.0755, eq); led(-0.084 + k * 0.024, 0.045, 0.0755, eq); } }
    else if (i === 3) { [-0.055, 0.055].forEach(x => { m(RB(0.1, 0.3, 0.12, 0.006), preto, x, 0.15, 0, eq); for (let k = 0; k < 8; k++) led(x - 0.03 + (k % 4) * 0.02, 0.05 + Math.floor(k / 4) * 0.2, 0.0615, eq); }); }
    else { m(RB(0.14, 0.26, 0.14, 0.006), preto, 0, 0.13, 0, eq); for (let k = 0; k < 6; k++) { m(new THREE.BoxGeometry(0.11, 0.025, 0.004), std(0x262b33), 0, 0.04 + k * 0.035, 0.0715, eq); led(0.04, 0.04 + k * 0.035, 0.074, eq); } }
    const luz = new THREE.PointLight(0xcfe8ff, 3.2, 3.2, 1.5); luz.position.set(0.6, ALT + 1.6, 0.9); g.add(luz);   // cada vitrine com a sua luz (prints 1: tudo escuro)
    M3._solidos.push(g); M3._longe.push(g);
    return { g, anel, leds, topo: V(h.p.x, ALT + (i === 3 ? 0.95 : i === 4 ? 0.85 : 0.55), h.p.z) };
  }
  // estrada de luz no chão ligando as estações, e o caminho do pacote no ar (do notebook até o servidor)
  function estrada() {
    const pts = [V(NB.x, 0.012, NB.z - 0.5)].concat(HOPS.map(h => V(h.p.x, 0.012, h.p.z)));
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const fita = m(new THREE.TubeGeometry(c, 400, 0.02, 6, false), bas(0x1a6a9a, { toneMapped: false }));
    fita.scale.y = 0.3; M3._longe.push(fita); FITA = fita;
    const ar = [V(NB.x, NB.y + 0.16, NB.z - 0.12), V(NB.x + 0.3, 0.9, NB.z - 1.1)];
    HOPS.forEach((h, i) => { ar.push(V(h.p.x, ALT + 0.4, h.p.z + 0.9)); ar.push(V(h.p.x, ALT + 0.35, h.p.z)); });
    ROTA = new THREE.CatmullRomCurve3(ar, false, 'centripetal');
    // fração da rota em que fica cada salto (para morrer no salto certo)
    const N = 800; M3._uHop = HOPS.map(h => { let best = 0, bd = 1e9; for (let k = 0; k <= N; k++) { const d = ROTA.getPointAt(k / N).distanceTo(V(h.p.x, ALT + 0.35, h.p.z)); if (d < bd) { bd = d; best = k / N; } } return best; });
  }
  function cidade() {
    // a cidade de verdade (biblioteca MUNDO) em miniatura, à noite: ruas com calçada e faixa, casas com telhado, prédios
    // com janelas acesas, postes com fiação e luz, árvores e carros. Cada salto fica no seu prédio: a casa do cliente,
    // o provedor, a operadora, o ponto de troca de tráfego e o data center do site. Na transição tudo afunda e os
    // roteadores descem para a fila.
    const MU = window.MUNDO, K = 0.12;
    S.add(MU.ceu('noite')); MU.luzes(S, 'noite', V(0, 0, -6), 12);
    CID = new THREE.Group(); CENA.add(CID);
    const mun = new THREE.Group(); mun.scale.setScalar(K); mun.position.y = 0.004; CID.add(mun);
    mun.add(MU.chao(400));
    const livres = CP.map(c => [c.x / K - 9, c.z / K - 9, c.x / K + 9, c.z / K + 9]);
    mun.add(MU.bairro({ x0: -95, x1: 95, z0: -150, z1: 48, quadra: 30, rua: 7, seed: 17, noite: true, predios: 0.4, centro: [0, -50, 70], livres }));
    CP.forEach((c, i) => {
      const b = i === 0 ? MU.casa({ w: 9, d: 9, seed: 171 }) : MU.predio({ w: 13, d: 13, h: HB[i] / K, seed: 172 + i, noite: true });
      b.position.set(c.x / K, 0, c.z / K); mun.add(b);
    });
    CID.userData.mats = []; CID.userData.chao = { material: {} };
    CID.userData.feixes = CP.map((c, i) => { const f = m(new THREE.CylinderGeometry(0.16, 0.16, 3, 16, 1, true), new THREE.MeshBasicMaterial({ color: VERDE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), c.x, HB[i] + 1.5, c.z); return f; });   // feixe de luz no salto que está respondendo
    CLINHA = new THREE.Mesh(new THREE.BufferGeometry(), bas(CIANO, { transparent: true, opacity: 0, toneMapped: false, depthWrite: false })); CENA.add(CLINHA);   // tubo grosso (a linha fina sumia, prints q1)
  }
  // caminho que liga os saltos onde eles estiverem (na cidade, no meio da transição ou na fila)
  function curvaSaltos() {
    const pts = [];
    EST.forEach((e, i) => { const t = e.g.position.clone().add(V(0, (ALT + 0.3) * e.g.scale.x, 0)); if (i) { const a = pts[pts.length - 1]; pts.push(a.clone().lerp(t, 0.5).add(V(0, 0.9 + a.distanceTo(t) * 0.12, 0))); } pts.push(t); });
    return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  }
  function xis() {
    const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.45, 0.45, 1); s.renderOrder = 22; CENA.add(s); return s;
  }
  M3.auditoria = function () {
    // sem cabos nesta cena: confere que nenhuma estação invade outra nem a bancada (caixas no mundo)
    CENA.updateMatrixWorld(true);
    const caixas = M3._solidos.map(o => ({ n: o.userData.nome, b: new THREE.Box3().setFromObject(o).expandByScalar(-0.003) }));   // encostar (notebook na bancada) não conta
    const out = { pecas_sobrepostas: [] };
    for (let a = 0; a < caixas.length; a++) for (let b = a + 1; b < caixas.length; b++) if (caixas[a].b.intersectsBox(caixas[b].b) && !(caixas[a].n === 'bancada' && caixas[b].n === 'notebook')) out.pecas_sobrepostas.push(caixas[a].n + ' x ' + caixas[b].n);
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const ESTRADA = { pos: V(0.1, 4.4, 3.6), alvo: V(0.1, 0.2, -6.8) };   // por trás do notebook, a rota subindo no quadro
  const NB_FRENTE = (dist) => ({ pos: NB_TELA.clone().addScaledVector(NB_N, dist), alvo: NB_TELA.clone().add(V(0, -0.03, 0)) });
  const DO_ALTO = (u) => ({ pos: V(3.6 - 1.0 * u, 6.0, 0.5 - 4 * u), alvo: V(0, 0.3, -6 - 2 * u) });   // de cima: as estações se espalham no quadro vertical
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return NB_FRENTE(0.78 - 0.06 * s);   // os tempos altos na tela desde o primeiro quadro
      case 'ping': return mistura(ESTRADA, DO_ALTO(0.3), s);
      case 'tempo': return DO_ALTO(0.2 + 0.4 * s);
      case 'ttl': return mistura(DO_ALTO(0.6), ESTRADA, s);
      case 'trace': return mistura({ pos: V(-0.8, 23, 2.6), alvo: V(0, 0, -3.0) }, { pos: V(0.8, 22.5, 2.4), alvo: V(0, 0, -3.0) }, s);   // quase de cima: a cidade inteira sob o título   // a cidade de cima
      case 'saltos': return mistura({ pos: V(0.8, 22.5, 2.4), alvo: V(0, 0, -3.0) }, DO_ALTO(0.05), ease(clamp((lt - 0.2) / (d * 0.75))));
      case 'truque': return mistura({ pos: V(-2.6, 2.4, 1.2), alvo: V(0.3, 0.5, -5.5) }, { pos: V(-2.4, 2.8, -1.5), alvo: V(0.3, 0.5, -8.5) }, s);
      case 'tres': return NB_FRENTE(0.8 - 0.05 * s);
      case 'asterisco': return mistura({ pos: V(2.6, 1.8, -3.6), alvo: V(0.9, 0.9, -7.0) }, { pos: V(2.3, 1.7, -4.4), alvo: V(0.9, 0.9, -7.0) }, s);   // o salto 3 de perto, com o tráfego passando por ele
      case 'salto': return DO_ALTO(0.3 + 0.5 * s);
      case 'trava': return mistura({ pos: V(-2.4, 2.2, -5.5), alvo: V(0, 0.6, -10) }, { pos: V(-2.2, 2.4, -6.5), alvo: V(0, 0.6, -11) }, s);
      case 'dica': return NB_FRENTE(0.8 - 0.05 * s);
      case 'resumo': return mistura(ESTRADA, DO_ALTO(0.4), s);
      case 'proximo_ep': return mistura(ESTRADA, { pos: V(0.2, 1.6, -1.0), alvo: V(0.2, 0.9, -13) }, s);
      default: return ESTRADA;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function voa(u, cor, tam) { if (u < 0 || u > 1) return; pulso(ROTA.getPointAt(u), cor, 0.95, tam); for (let k = 1; k <= 4; k++) { const v = u - 0.008 * k; if (v >= 0) pulso(ROTA.getPointAt(v), cor, 0.55 - 0.1 * k, tam * (1 - 0.15 * k)); } }
  function voaC(cv, u, cor, tam) { if (u < 0 || u > 1) return; pulso(cv.getPointAt(u), cor, 0.95, tam); for (let k = 1; k <= 4; k++) { const v = u - 0.01 * k; if (v >= 0) pulso(cv.getPointAt(v), cor, 0.55 - 0.1 * k, tam * (1 - 0.15 * k)); } }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; PULSOS.forEach(p => { p.visible = false; });
    ET.forEach(e => { e.material.opacity = 0; }); ET.nb.material.opacity = 0; TTL.material.opacity = 0; XIS.material.opacity = 0;
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    const OK = '#3dff9a', RUIM = '#ff5a4d', AM = '#ffb020', AZ = '#19c3ff';
    const UH = M3._uHop, UF = UH[4];
    let nb = 'tracert', aneis = EST.map(() => CIANO);
    const passou = (u) => UH.slice(0, 4).filter(h => u > h + 0.002).length;   // roteadores que o pacote já atravessou (cada um tira 1 do TTL)
    const tempos = (lista, t0, cor) => HOPS.forEach((h, i) => ap(ET[i], t0 + i * 0.25, `${i + 1}  ${lista[i]}`, (cor && cor[i]) || OK));
    if (id === 'gancho') nb = 'gancho';
    else if (id === 'ping' || id === 'tempo' || id === 'ttl') {
      // eco: vai até o servidor e volta
      const P = 3.0, f = mod(lt, P) / P, u = f < 0.5 ? f * 2 * UF : (1 - f) * 2 * UF;
      voa(u, f < 0.5 ? CIANO : VERDE, 0.16); nb = 'ping';
      if (id === 'tempo') { ap(ET.nb, quando(seg, 'milissegundos'), 'ida e volta: 14 ms', OK); ap(ET[0], quando(seg, 'casa'), 'casa: <1 ms', OK); ap(ET[1], quando(seg, 'provedor'), 'provedor: 4 ms', OK); }
      if (id === 'ttl' && f < 0.5) { ap(TTL, 0.3, 'TTL ' + (64 - passou(u)), AM); TTL.position.copy(ROTA.getPointAt(clamp(u)).add(V(0, 0.42, 0))); }
      if (id === 'ping') ap(ET[4], quando(seg, 'volta'), 'eco: chegou e voltou', OK);
    } else if (id === 'trace' || id === 'saltos') {
      // cidade: cada salto acende na hora em que é dito; em "saltos" os prédios baixam e os roteadores vão para a fila
      const k = id === 'trace' ? 0 : ease(clamp((lt - 0.2) / (d * 0.75)));
      const ts = id === 'trace' ? ['casa', 'provedor', 'operadora', 'troca', 'servidor'].map(w => quando(seg, w)) : [0, 0, 0, 0, 0];
      const cv = curvaSaltos(), alc = ts.filter(x => lt >= x).length;
      EST.forEach((e, i) => { CID.userData.feixes[i].material.opacity = lt >= ts[i] ? 0.35 * (1 - k) * clamp((lt - ts[i]) / 0.3) : 0; if (lt >= ts[i]) { aneis[i] = VERDE; if (k < 0.6) ap(ET[i], ts[i], `${i + 1}  ${NOMES_CID[i]}`, OK); } });
      const fim = alc <= 1 ? 0 : (alc - 1) / 4;
      if (fim > 0) { const f = mod(lt, 2.2) / 2.2; voaC(cv, f * fim, CIANO, 0.3 * (1 - k) + 0.14); }
      CLINHA.geometry.dispose(); CLINHA.material.opacity = 0;
      if (fim > 0) { const pts = []; for (let q = 0; q <= 80; q++) pts.push(cv.getPointAt(fim * q / 80)); CLINHA.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.07 * (1 - k) + 0.02, 8, false); CLINHA.material.opacity = 0.9 * (1 - k); }
    } else if (id === 'truque') {
      // TTL 1 morre no salto 1 e o salto avisa; TTL 2 no 2... cada volta descobre mais um salto
      const P = Math.max(1.6, (d - 0.6) / 5), k = Math.min(4, Math.floor(lt / P)), f = (lt - k * P) / P, uh = UH[k];
      const u = f < 0.55 ? (f / 0.55) * uh : uh * (1 - (f - 0.55) / 0.45);
      voa(u, f < 0.55 ? CIANO : AMBAR, 0.15);
      if (f < 0.55) { ap(TTL, 0, 'TTL ' + Math.max(1, k + 1 - passou(u)), AM); TTL.position.copy(ROTA.getPointAt(clamp(u)).add(V(0, 0.42, 0))); }
      else if (f < 0.65) { XIS.material.opacity = 0.95; XIS.position.copy(ROTA.getPointAt(uh).add(V(0, 0.1, 0))); }
      for (let i = 0; i <= k; i++) if (i < k || f >= 0.55) { aneis[i] = AMBAR; ap(ET[i], 0, `${i + 1}  ${HOPS[i].ip}`, AM); }
    } else if (id === 'tres') nb = 'tracert';
    else if (id === 'asterisco') {
      nb = 'asterisco';
      const f = mod(lt, 3.2) / 3.2; voa(f * UF, VERDE, 0.14); voa(mod(f + 0.5, 1) * UF, VERDE, 0.14);   // o tráfego passa normal pelo 3
      ap(ET[2], 0.3, '3  *  *  *', AM); aneis[2] = AMBAR;   // só o 3: a etiqueta do 4 batia no título (prints 2)
    } else if (id === 'salto') {
      // primeiro: atraso que começa no 3 e continua até o fim; depois: só o 3 lento (e o resto normal)
      const tv = quando(seg, 'volta'), segunda = lt > tv - 0.3;
      const lista = segunda ? ['1 ms', '4 ms', '90 ms', '12 ms', '14 ms'] : ['1 ms', '4 ms', '85 ms', '92 ms', '95 ms'];
      const cor = segunda ? [OK, OK, AM, OK, OK] : [OK, OK, RUIM, RUIM, RUIM];
      tempos(lista, segunda ? tv - 0.3 : 0.3, cor);
      EST.forEach((e, i) => { aneis[i] = cor[i] === OK ? VERDE : cor[i] === AM ? AMBAR : VERMELHO; });
      const f = mod(lt, 3) / 3; voa(f * UF, segunda ? VERDE : AMBAR, 0.14);
    } else if (id === 'trava') {
      const f = mod(lt, 2.4) / 2.4; voa(Math.min(f * 1.4, 1) * UH[2], CIANO, 0.14);
      XIS.material.opacity = 0.95; XIS.position.copy(ROTA.getPointAt((UH[2] + UH[3]) / 2).add(V(0, 0.1, 0)));
      tempos(['1 ms', '4 ms', '5 ms', '*  *  *', '*  *  *'], 0.3, [OK, OK, OK, RUIM, RUIM]);
      aneis = [VERDE, VERDE, VERDE, VERMELHO, VERMELHO];
    } else if (id === 'dica') nb = 'dica';
    else if (id === 'resumo' || id === 'proximo_ep') {
      const f = mod(lt, 3.6) / 3.6; voa(f * UF, CIANO, 0.14); voa(mod(f + 0.5, 1) * UF, VERDE, 0.14);
      if (id === 'resumo') tempos(HOPS.map(h => h.ms[0] < 2 ? '<1 ms' : h.ms[0] + ' ms'), 0.4);
      aneis = EST.map(() => VERDE);
    }
    // posição dos saltos: na cidade (em cima do prédio) ou na fila; os prédios somem na transição
    const kc = id === 'trace' ? 0 : id === 'saltos' ? ease(clamp((lt - 0.2) / (d * 0.75))) : 1;
    EST.forEach((e, i) => { e.g.position.copy(V(CP[i].x, HB[i], CP[i].z)).lerp(HOPS[i].p, kc); e.g.scale.setScalar(2.0 + (1 - 2.0) * kc); });
    CID.visible = kc < 0.6; CID.scale.y = Math.max(0.001, 1 - kc); CID.userData.chao.material.opacity = 1 - kc; CID.userData.mats.forEach(o => { o.opacity = clamp(1 - kc * 1.4); });
    if (kc < 1) CLINHA.visible = true; else { CLINHA.visible = false; }
    FITA.material.opacity = kc; FITA.material.transparent = true;
    S.fog.near = 9 + 60 * (1 - kc); S.fog.far = 26 + 120 * (1 - kc); M3._grade.visible = kc > 0.6;   // a grade da fila só aparece quando a cidade já afundou
    // a cidade some quando já está achatada e quase transparente (achatada, as ruas e o chão ficavam no mesmo plano e piscavam)
    M3._solidos.forEach(o => { if (o.userData.nome === 'bancada' || o.userData.nome === 'notebook') o.visible = kc > 0.85; });
    NBT(nb);
    EST.forEach((e, i) => { e.anel.material.color.setHex(aneis[i]); e.leds.forEach((l, j) => l.material.color.setHex(Math.floor(t * 7 + hash(i * 13 + j) * 9) % 3 ? VERDE : 0x10301a)); });
    const close = ['gancho', 'tres', 'dica'].includes(id); M3._longe.forEach(o => { o.visible = !close; });
    // etiquetas acima de cada estação
    EST.forEach((e, i) => ET[i].position.copy(e.g.position.clone().add(V(0, (e.topo.y + 0.32) * e.g.scale.x, 0)))); ET.nb.position.copy(V(NB.x, NB.y + 0.55, NB.z));
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    ET.concat([ET.nb, TTL]).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.032 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes17 = M3;
})();
