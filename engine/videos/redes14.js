/* Cena própria do episódio #14 da série "Redes na Prática" (IP e máscara sem mistério) — 09/12.
   Feita em código (Three.js), em tamanho real:
   - a mesa do escritório do cliente: switch de 8 portas no meio, notebook (192.168.1.10), computador com monitor
     (192.168.0.20 no começo: faixa errada) e impressora, todos no switch; o roteador (gateway 192.168.1.1) numa
     prateleira na parede, com o cabo da internet subindo pela parede;
   - as telas mostram o que o técnico vê: o ping que não responde no notebook e o ipconfig no computador
     (IPv4, máscara e gateway), primeiro na faixa errada e depois corrigido;
   - pacotes de luz correm pelos cabos: no gancho o ping para no switch (X vermelho); no gateway sai pelo roteador.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, MESA, NBT, MONT, SWLEDS, RTLEDS, PULSOS, CABOS, XIS, ET;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff;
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
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 64, r, 8, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  function etiqueta(txt, cor, alt, larg) {
    const L = larg || 640, k = canvasTex(L, 128), g = k.g;
    g.font = 'bold 60px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8,12,18,.86)'; g.beginPath(); g.roundRect(6, 14, L - 12, 100, 50); g.fill();
    g.strokeStyle = cor; g.lineWidth = 6; g.stroke(); g.fillStyle = cor; g.fillText(txt, L / 2, 66); k.t.needsUpdate = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false })); s.renderOrder = 20;
    s.scale.set(alt * L / 128, alt, 1); s.userData.asp = L / 128; S.add(s); return s;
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
  const TAMPO = 0.75, PAREDE_Z = -0.5;
  const SWP = V(0.0, TAMPO, -0.2), NB = V(-0.45, TAMPO, 0.02), MON = V(0.45, TAMPO, -0.2), IMP = V(-0.62, TAMPO, -0.32), RT = V(0.0, 1.42, PAREDE_Z + 0.11);
  const PORTA_SW = (i) => V(SWP.x - 0.0875 + i * 0.025, SWP.y + 0.012, SWP.z + 0.066);
  // gabinete no chão, debaixo da mesa (antes ficava pendurado fora da mesa, em x = 1 m; em cima dela empurrava o
  // monitor para trás do título)
  const GAB = { c: V(0.6, 0.2, -0.2), w: 0.18, h: 0.4, d: 0.4 };
  const CAIXA_NET = V(-0.32, 1.95, PAREDE_Z + 0.017);
  // portas do switch (da esquerda para a direita): 0 impressora, 1 notebook, 6 computador, 7 roteador
  const P_IMP = 0, P_NB = 1, P_PC = 6, P_RT = 7;

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['switch', 'pc', 'roteador', 'final'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x0a0e15);
    MESA = new THREE.Group(); S.add(MESA);
    M3._solidos = []; M3._moveis = [];
    sala(); SWLEDS = switchOito(); NBT = notebook(); MONT = computador(); impressora(); RTLEDS = roteador(); CABOS = cabos();
    PULSOS = []; for (let i = 0; i < 40; i++) { const s = glow(LUZ, 0.03, 0); s.visible = false; MESA.add(s); PULSOS.push(s); }
    XIS = xis(); ET = rotulos();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.005, 60);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- sala: parede escura, mesa clara, prateleira
  function sala() {
    const P = MESA;
    P.add(new THREE.HemisphereLight(0xdfe6f5, 0x2a2420, 1.0));
    const ab = new THREE.PointLight(0xffe2bd, 3, 3.5, 1.6); ab.position.set(0.4, 1.7, 0.6); P.add(ab);
    const fr = new THREE.SpotLight(0xffffff, 6, 3.5, 0.75, 0.5, 1.3); fr.position.set(-0.3, 1.8, 1.0); fr.target.position.set(0, TAMPO, -0.15); P.add(fr, fr.target);
    const rc = new THREE.PointLight(CIANO, 1.2, 2.5, 1.5); rc.position.set(0.9, 1.6, -0.3); P.add(rc);
    m(new THREE.PlaneGeometry(8, 5), std(0x2f3540, { roughness: 0.85 }), 0, 0, 0, P).rotation.x = -Math.PI / 2;
    m(new THREE.PlaneGeometry(8, 4), std(0x262d39, { roughness: 0.95 }), 0, 2, PAREDE_Z, P);   // parede escura: contraste com o título
    const tampo = tex(512, 256, (g) => { g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(90,80,70,${0.03 + hash(i) * 0.04})`; g.fillRect(hash(i + 1) * 512, hash(i + 2) * 256, 3, 1); } });
    m(RB(1.7, 0.04, 0.84, 0.01), std(0xffffff, { map: tampo, roughness: 0.55 }), 0, TAMPO - 0.02, -0.06, P);   // fundo a 2 cm da parede
    [[-0.8, -0.44], [0.8, -0.44], [-0.8, 0.32], [0.8, 0.32]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.04, TAMPO - 0.04, 0.04), std(0x2a2d33, { metalness: 0.4 }), x, (TAMPO - 0.04) / 2, z, P));
    // prateleira do roteador e a caixa de onde sai o cabo da internet (operadora) na parede
    M3._extras = [m(RB(0.42, 0.025, 0.2, 0.005), std(0xd9d4cb, { roughness: 0.6 }), RT.x, RT.y - 0.04, PAREDE_Z + 0.105, P),
      m(new THREE.BoxGeometry(0.1, 0.1, 0.03), std(0xe8e6e1, { roughness: 0.5 }), CAIXA_NET.x, CAIXA_NET.y, CAIXA_NET.z, P)];
    const pl = tex(256, 96, (q) => { q.fillStyle = '#e8e6e1'; q.fillRect(0, 0, 256, 96); q.fillStyle = '#3a4250'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('INTERNET', 128, 62); });
    m(new THREE.PlaneGeometry(0.09, 0.034), bas(0xffffff, { map: pl }), CAIXA_NET.x, CAIXA_NET.y, CAIXA_NET.z + 0.0155, P);   // placa na frente da caixa
  }
  function switchOito() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(SWP); g.position.y += 0.018; g.userData.nome = 'switch';
    m(RB(0.25, 0.035, 0.13, 0.006), std(0xc9ced6, { metalness: 0.55, roughness: 0.35 }), 0, 0, 0, g);
    const leds = [];
    for (let i = 0; i < 8; i++) { const x = -0.0875 + i * 0.025;
      m(new THREE.BoxGeometry(0.017, 0.014, 0.004), bas(0x050608), x, -0.004, 0.0655, g);
      leds.push(m(new THREE.BoxGeometry(0.004, 0.0025, 0.002), bas(0x0a1a10, { toneMapped: false }), x, 0.0095, 0.0665, g)); }
    const lg = tex(256, 64, (q) => { q.fillStyle = '#c9ced6'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#3a4250'; q.font = 'bold 34px "DejaVu Sans", sans-serif'; q.fillText('SWITCH 8P', 14, 44); });
    const p = m(new THREE.PlaneGeometry(0.09, 0.022), bas(0xffffff, { map: lg }), -0.06, 0.0185, 0.01, g); p.rotation.x = -Math.PI / 2;
    M3._solidos.push(g); return leds;
  }
  // tela em canvas: desenha só quando o conteúdo muda
  function tela(w, h) {
    const k = canvasTex(w, h); let ult = '';
    return { k, desenha(chave, f) { if (chave === ult) return; ult = chave; f(k.g, w, h); k.t.needsUpdate = true; } };
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans Mono", monospace`; q.fillText(txt, x, y); }
  function notebook() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(NB); g.rotation.y = 0.28; g.userData.nome = 'notebook';
    m(RB(0.32, 0.016, 0.22, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.008, 0, g);
    m(new THREE.PlaneGeometry(0.27, 0.11), std(0x14171c), 0, 0.0178, 0.02, g).rotation.x = -Math.PI / 2;
    const tampa = new THREE.Group(); tampa.position.set(0, 0.016, -0.11); tampa.rotation.x = -0.2; g.add(tampa);
    m(RB(0.32, 0.21, 0.008, 0.006), std(0x2b2f36, { metalness: 0.5, roughness: 0.35 }), 0, 0.105, 0, tampa);
    const t = tela(1024, 640);
    m(new THREE.PlaneGeometry(0.296, 0.185), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.107, 0.0058, tampa);
    M3._solidos.push(g);
    return function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 1024, 640); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1024, 70);
        linhaMono(q, 'Prompt de Comando', 24, 48, '#9fc4ff', 34);
        if (modo === 'ping') {
          linhaMono(q, 'C:\\> ping 192.168.0.20', 30, 150, '#e8ecf2');
          ['Esgotado o tempo limite.', 'Esgotado o tempo limite.', 'Esgotado o tempo limite.'].forEach((l, i) => linhaMono(q, l, 30, 240 + i * 70, '#ff5a4d'));
          linhaMono(q, 'Perdidos = 4 (100%)', 30, 520, '#ffb020');
        } else {
          linhaMono(q, 'C:\\> ipconfig', 30, 150, '#e8ecf2');
          [['IPv4', '192.168.1.10', '#19c3ff'], ['Máscara', '255.255.255.0', '#3dff9a'], ['Gateway', '192.168.1.1', '#b06bff']].forEach(([a, b, c], i) => {
            linhaMono(q, a, 30, 260 + i * 100, '#9aa7b6', 44); linhaMono(q, b, 400, 260 + i * 100, c, 52); });
        }
      });
    };
  }
  function computador() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(MON); g.rotation.y = -0.22; g.userData.nome = 'computador';
    m(RB(0.2, 0.012, 0.14, 0.004), std(0x1d2026, { metalness: 0.4 }), 0, 0.006, 0, g);
    m(new THREE.BoxGeometry(0.03, 0.17, 0.02), std(0x1d2026, { metalness: 0.4 }), 0, 0.09, -0.03, g);
    m(RB(0.58, 0.35, 0.025, 0.008), std(0x111318, { roughness: 0.4 }), 0, 0.33, -0.015, g);
    const t = tela(1280, 760);
    m(new THREE.PlaneGeometry(0.55, 0.325), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.33, -0.0005, g);   // 2 mm à frente da moldura
    M3._solidos.push(g);
    const gb = new THREE.Group(); MESA.add(gb); gb.position.copy(GAB.c); gb.userData.nome = 'gabinete';   // gabinete no chão, debaixo da mesa
    m(RB(GAB.w, GAB.h, GAB.d, 0.01), std(0x1d2026, { metalness: 0.3, roughness: 0.4 }), 0, 0, 0, gb);
    m(new THREE.BoxGeometry(0.02, 0.006, 0.004), bas(0x3dff9a, { toneMapped: false }), 0, 0.12, GAB.d / 2 + 0.002, gb);
    M3._solidos.push(gb);
    return function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 1280, 760); q.fillStyle = '#1c2a40'; q.fillRect(0, 0, 1280, 80);
        linhaMono(q, 'C:\\> ipconfig', 30, 56, '#9fc4ff', 40);
        const certo = modo === 'certo', ip = certo ? '192.168.1.20' : '192.168.0.20';
        const lin = [['Endereço IPv4', ip, certo ? '#19c3ff' : '#ff5a4d', 'ip'], ['Máscara de sub-rede', '255.255.255.0', '#3dff9a', 'masc'], ['Gateway padrão', '192.168.1.1', '#b06bff', 'gw']];
        lin.forEach(([a, b, c, k], i) => { const y = 220 + i * 170;
          if (modo === k || (modo === 'certo')) { q.fillStyle = 'rgba(255,255,255,.07)'; q.fillRect(16, y - 80, 1248, 130); q.fillStyle = c; q.fillRect(16, y - 80, 12, 130); }
          linhaMono(q, a, 50, y - 20, '#9aa7b6', 42); linhaMono(q, b, 50, y + 38, c, 64); });
      });
    };
  }
  function impressora() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(IMP); g.userData.nome = 'impressora';
    m(RB(0.3, 0.14, 0.24, 0.012), std(0xe6e8ec, { roughness: 0.45 }), 0, 0.07, 0, g);
    m(new THREE.BoxGeometry(0.22, 0.008, 0.1), std(0x9aa3ad), 0, 0.144, -0.04, g);
    m(new THREE.BoxGeometry(0.2, 0.004, 0.14), std(0xffffff, { roughness: 0.8 }), 0, 0.15, -0.02, g);   // folha
    m(new THREE.BoxGeometry(0.008, 0.008, 0.004), bas(0x3dff9a, { toneMapped: false }), 0.1, 0.11, 0.122, g);
    M3._solidos.push(g);
  }
  function roteador() {
    const g = new THREE.Group(); MESA.add(g); g.position.copy(RT); g.userData.nome = 'roteador';
    m(RB(0.26, 0.05, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0, 0, 0, g);
    [-0.1, 0.1].forEach(x => { const a = m(new THREE.CylinderGeometry(0.006, 0.008, 0.18, 10), std(0x15171b), x, 0.11, -0.06, g); a.rotation.x = -0.12; });
    const leds = [];
    for (let i = 0; i < 5; i++) leds.push(m(new THREE.BoxGeometry(0.006, 0.003, 0.003), bas(0x0a1a10, { toneMapped: false }), -0.07 + i * 0.03, 0.012, 0.0815, g));
    const pl = tex(512, 96, (q) => { q.fillStyle = '#15171b'; q.fillRect(0, 0, 512, 96); q.fillStyle = '#c9d2df'; q.font = 'bold 40px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('ROTEADOR', 256, 64); });
    m(new THREE.PlaneGeometry(0.16, 0.03), bas(0xffffff, { map: pl }), 0, -0.008, 0.0812, g);
    M3._solidos.push(g); return leds;
  }
  // caminho de cabo com cantos arredondados (como cabo de verdade dobrado em 90°, não uma curva solta que atravessa as coisas)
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
  // Prévia 1 (09/12): cabos atravessavam o switch, o monitor e o gabinete. Agora cada cabo sai reto da porta, desce
  // para a mesa e corre numa raia própria: quem vai para a esquerda sai pela esquerda (porta mais à esquerda na raia de
  // dentro), quem vai para a direita pela direita; atrás dos aparelhos e, na parede, preso rente a ela. Nenhum cruza.
  const R_CABO = 0.0028;
  function cabos() {
    const az = std(0x2f6fe0, { roughness: 0.45 }), am = std(0xf2c230, { roughness: 0.45 }), cz = std(0x9aa3ad, { roughness: 0.5 }), pr = std(0x15171b, { roughness: 0.5 });
    const yD = TAMPO + R_CABO + 0.0002, yP = SWP.y + 0.012, zW = PAREDE_Z + R_CABO + 0.0007;
    const sai = (i, raia) => { const p = PORTA_SW(i); return [p, V(p.x, yP, p.z + 0.016), V(p.x, yD, raia)]; };
    const NB_PORTA = NB.clone().add(V(0.161, 0.008, -0.05).applyAxisAngle(V(0, 1, 0), 0.28)), NB_DIR = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), 0.28);
    const tub = (pts, raio, mat, r) => { const c = rota(pts, raio); m(new THREE.TubeGeometry(c, 260, r || R_CABO, 8, false), mat); M3._cabos.push({ c, r: r || R_CABO }); return c; };
    M3._cabos = [];
    // esquerda: impressora na raia de dentro (z -0,105), notebook na de fora (z -0,085)
    const im = tub([...sai(P_IMP, -0.105), V(-0.2, yD, -0.105), V(-0.2, yD, -0.38), V(-0.44, yD, -0.38), V(-0.4705, TAMPO + 0.02, -0.38)].reverse(), 0.02, cz);
    const nb = tub([...sai(P_NB, -0.085), V(-0.24, yD, -0.085), NB_PORTA.clone().addScaledVector(NB_DIR, 0.035).setY(NB_PORTA.y - 0.002), NB_PORTA].reverse(), 0.02, az);
    // direita: roteador na raia de dentro (sobe pela parede), computador na de fora (desce atrás da mesa até o gabinete)
    const up = tub([...sai(P_RT, -0.105), V(0.165, yD, -0.105), V(0.165, yD, -0.46), V(0.235, yD, -0.46), V(0.235, TAMPO + 0.016, zW),
      V(0.235, 1.4, zW), V(0.15, 1.41, PAREDE_Z + 0.011), V(0.08, 1.41, PAREDE_Z + 0.011), V(0.08, 1.41, RT.z - 0.0795)], 0.025, am);
    const zT = PAREDE_Z + 0.01;   // entre o fundo da mesa (z -0,48) e a parede
    const pc = tub([...sai(P_PC, -0.085), V(0.7, yD, -0.085), V(0.7, yD, -0.46), V(0.7, TAMPO + 0.012, zT), V(0.7, 0.3, zT), V(0.62, 0.3, zT),
      V(0.62, 0.3, GAB.c.z - GAB.d / 2 - 0.0005)].reverse(), 0.025, az);
    // prints 6 (09/12): o cabo amarelo subindo a parede cortava o título nos planos abertos: na parede ele corre dentro
    // de uma canaleta da cor da parede, ao lado da prateleira (como o instalador faria)
    m(new THREE.BoxGeometry(0.026, 1.385 - TAMPO, 0.018), std(0x2c3441, { roughness: 0.8 }), 0.235, (1.385 + TAMPO) / 2, PAREDE_Z + 0.009);
    // internet: da porta WAN atrás do roteador até a caixa da operadora, contornando a prateleira
    const wan = tub([V(-0.08, 1.41, RT.z - 0.0795), V(-0.08, 1.41, PAREDE_Z + 0.011), V(-0.25, 1.41, zW), V(-0.25, 1.86, zW), V(CAIXA_NET.x, 1.86, zW), V(CAIXA_NET.x, 1.8995, zW)], 0.025, pr, 0.0032);
    return { nb, pc, im, up, wan };
  }
  // auditoria (prints_cena): cada cabo amostrado contra cada peça sólida (na caixa da própria peça, no espaço dela),
  // contra os outros cabos e contra o tampo. As pontas (3 cm) encostam no aparelho de propósito.
  M3.auditoria = function () {
    const pecas = []; M3._solidos.concat(M3._extras).forEach(o => o.traverse(k => { if (k.isMesh) { k.geometry.computeBoundingBox(); pecas.push(k); } }));
    MESA.updateMatrixWorld(true);
    const out = { cabo_x_peca: [], cabo_x_cabo_mm: 1e9, cabo_abaixo_do_tampo: 0 }, amostras = M3._cabos.map(k => { const pts = [], L = k.c.getLength();
      for (let i = 0; i <= 400; i++) { const u = i / 400, d = Math.min(u, 1 - u) * L; pts.push({ p: k.c.getPointAt(u), ponta: d < 0.03 }); } return pts; });
    amostras.forEach((pts, ci) => { const r = M3._cabos[ci].r;
      pts.forEach(({ p, ponta }) => {
        if (Math.abs(p.x) < 0.85 && p.z > -0.48 && p.z < 0.36 && p.y < TAMPO + r - 1e-4 && p.y > TAMPO - 0.06) out.cabo_abaixo_do_tampo++;   // dentro do tampo
        if (ponta) return;
        pecas.forEach(k => { const q = k.worldToLocal(p.clone()), bb = k.geometry.boundingBox.clone().expandByScalar(r * 0.9);
          if (bb.containsPoint(q)) { const n = ci + ':' + (k.parent.userData.nome || k.geometry.type); if (!out.cabo_x_peca.includes(n)) out.cabo_x_peca.push(n); } }); }); });
    for (let a = 0; a < amostras.length; a++) for (let b = a + 1; b < amostras.length; b++)
      amostras[a].forEach(({ p, ponta }) => { if (ponta) return; amostras[b].forEach(o => { if (!o.ponta) out.cabo_x_cabo_mm = Math.min(out.cabo_x_cabo_mm, 1000 * (p.distanceTo(o.p) - M3._cabos[a].r - M3._cabos[b].r)); }); });
    out.cabo_x_cabo_mm = Math.round(out.cabo_x_cabo_mm * 10) / 10;
    return out;
  };
  function xis() {
    const t = tex(128, 128, (q) => { q.strokeStyle = '#ff3a3a'; q.lineWidth = 22; q.lineCap = 'round'; q.beginPath(); q.moveTo(24, 24); q.lineTo(104, 104); q.moveTo(104, 24); q.lineTo(24, 104); q.stroke(); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false })); s.scale.set(0.06, 0.06, 1); s.renderOrder = 22;
    s.position.set(0.1, TAMPO + 0.09, -0.12); MESA.add(s); return s;
  }
  function rotulos() {
    return {
      nb: etiqueta('192.168.1.10', '#19c3ff', 1), pc: etiqueta('192.168.0.20', '#ff5a4d', 1), pcOk: etiqueta('192.168.1.20', '#3dff9a', 1),
      gw: etiqueta('gateway 192.168.1.1', '#b06bff', 1, 960),
    };
  }

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const MESA_TODA = { pos: V(0.15, 1.45, 1.25), alvo: V(0, 0.95, -0.2) };
  const NB_TELA = V(NB.x - 0.03, NB.y + 0.12, NB.z - 0.12), MON_TELA = V(MON.x - 0.01, MON.y + 0.33, MON.z - 0.01);
  // de frente para cada tela (na direção para onde ela aponta), longe o bastante para a largura inteira caber no vertical
  const NB_N = V(Math.sin(0.28), 0.1, Math.cos(0.28)).normalize(), MON_N = V(Math.sin(-0.22), 0.06, Math.cos(-0.22)).normalize();
  const NB_FRENTE = (dist) => ({ pos: NB_TELA.clone().addScaledVector(NB_N, dist), alvo: NB_TELA.clone().add(V(0, -0.02, 0)) });   // tela entre o título e a legenda
  const MON_FRENTE = (dist) => ({ pos: MON_TELA.clone().addScaledVector(MON_N, dist), alvo: MON_TELA.clone().add(V(0, -0.065, 0)) });   // linhas do ipconfig acima da legenda (antes a legenda cobria a máscara)
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return mistura({ pos: V(0.03, 1.02, 0.45), alvo: V(0.02, 0.79, -0.2) }, NB_FRENTE(0.66), ease(clamp((lt - quando(seg_, 'ping')) / 1.2)));   // abre no switch com os cabos; no 'pinga' vai para a tela do ping
      case 'ip': return NB_FRENTE(0.74 + 0.04 * s);
      case 'mascara': return NB_FRENTE(0.78 - 0.04 * s);
      case 'barra': return MON_FRENTE(1.12 - 0.08 * s);
      case 'hosts': { const a = -0.5 + 0.8 * s; return { pos: V(1.3 * Math.sin(a), 1.5, 1.3 * Math.cos(a) - 0.2), alvo: V(0, 0.85, -0.2) }; }
      case 'regra': return mistura({ pos: V(-0.1, 1.2, 0.75), alvo: V(0, 0.8, -0.2) }, { pos: V(0.05, 1.05, 0.45), alvo: V(0, 0.78, -0.2) }, s);
      case 'faixas': return mistura(MESA_TODA, { pos: V(-0.1, 1.4, 1.15), alvo: V(0, 0.95, -0.2) }, s);
      case 'gateway': return mistura({ pos: V(0.05, 1.08, 0.6), alvo: V(0.02, 0.8, -0.22) }, { pos: V(0.08, 1.42, 0.72), alvo: V(0.03, 1.32, -0.39) }, ease(clamp((lt - quando(seg_, 'gateway') + 0.3) / 1.2)));   // do switch sobe com o cabo até o roteador
      case 'gw_errado': return mistura({ pos: V(-0.6, 1.5, 1.0), alvo: V(-0.2, 0.95, -0.3) }, { pos: V(-0.4, 1.5, 1.05), alvo: V(-0.1, 1.0, -0.3) }, s);
      case 'duplicado': { const a = 0.4 - 0.6 * s; return { pos: V(1.2 * Math.sin(a), 1.45, 1.2 * Math.cos(a) - 0.2), alvo: V(0, 0.85, -0.2) }; }
      case 'dica': return MON_FRENTE(1.15 - 0.08 * s);
      case 'resumo': { const a = -0.6 + 1.0 * s; return { pos: V(1.25 * Math.sin(a), 1.5, 1.25 * Math.cos(a) - 0.2), alvo: V(0, 0.85, -0.2) }; }
      case 'proximo_ep': return mistura({ pos: V(0.2, 1.4, 0.9), alvo: V(0, 1.1, -0.3) }, { pos: V(0.05, 1.5, 0.35), alvo: V(0, 1.4, -0.4) }, s);
      default: return MESA_TODA;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0, seg_ = null;
  function pulso(p, cor, op) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; }
  function correr(curva, t, vel, n, cor, ate) { for (let q = 0; q < n; q++) { const u = mod(t * vel + q / n, 1); if (ate != null && u > ate) continue; pulso(curva.getPointAt(u), cor, 0.95); } }
  M3.render = function (t, seg) {
    seg_ = seg;
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; PULSOS.forEach(p => { p.visible = false; });
    Object.values(ET).forEach(e => { e.material.opacity = 0; });
    const ap = (e, t0) => { e.material.opacity = clamp((lt - t0) / 0.4); };
    // a faixa do computador fica errada até a dica (lá o ipconfig já mostra o IP corrigido)
    const corrigido = ['dica', 'resumo', 'proximo_ep'].includes(id);
    NBT(id === 'gancho' || id === 'regra' ? 'ping' : 'ipconfig');
    MONT(corrigido ? 'certo' : id === 'barra' ? 'masc' : 'ip');
    // pacotes: o ping sai do notebook e morre no switch (redes diferentes); a impressora conversa normal; o gateway leva para fora
    XIS.material.opacity = 0;
    if (id === 'gancho' || id === 'regra' || id === 'faixas') {
      const tp = id === 'gancho' ? quando(seg, 'ping') - 0.4 : 0.3;
      if (lt > tp) { correr(CABOS.nb, t, 0.7, 3, LUZ); XIS.material.opacity = Math.sin(t * 9) > -0.3 ? 0.95 : 0.4; }
    }
    if (id === 'gw_errado') correr(CABOS.im, t, 0.6, 3, VERDE);
    if (id === 'gateway') { const tg = quando(seg, 'gateway') - 0.2; correr(CABOS.nb, t, 0.8, 3, LUZ); if (lt > tg) { correr(CABOS.up, t, 0.6, 4, LUZ); correr(CABOS.wan, t, 0.9, 3, CIANO); } }
    if (['hosts', 'resumo', 'proximo_ep', 'dica'].includes(id)) { correr(CABOS.nb, t, 0.5, 2, LUZ); correr(CABOS.pc, t, 0.45, 2, LUZ); correr(CABOS.up, t, 0.5, 3, LUZ); }
    if (id === 'duplicado') correr(Math.floor(t * 1.2) % 2 ? CABOS.nb : CABOS.pc, t, 0.8, 3, AMBAR);
    // LEDs do switch: só as portas com cabo
    SWLEDS.forEach((l, i) => { const usa = [P_IMP, P_NB, P_PC, P_RT].includes(i); l.material.color.setHex(usa && Math.floor(t * 7 + hash(i) * 9) % 4 ? VERDE : usa ? 0x1a5a30 : 0x0a1a10); });
    RTLEDS.forEach((l, i) => l.material.color.setHex(i === 0 ? VERDE : (Math.floor(t * 5 + i) % 3 ? VERDE : 0x1a5a30)));
    // rótulos com o IP de cada aparelho (só nos planos abertos da mesa)
    const ac = (e, p) => { e.position.copy(p); };
    ac(ET.nb, V(NB.x, NB.y + 0.33, NB.z)); ac(ET.pc, V(MON.x, MON.y + 0.6, MON.z)); ac(ET.pcOk, V(MON.x, MON.y + 0.6, MON.z)); ac(ET.gw, V(RT.x, RT.y - 0.1, RT.z + 0.16));   // abaixo do roteador: em cima batia no título
    if (id === 'regra' || id === 'faixas') { ap(ET.nb, 0.5); ap(ET.pc, 0.8); }
    if (id === 'gateway') ap(ET.gw, quando(seg, 'gateway'));
    if (id === 'resumo') { ap(ET.nb, 0.4); ap(ET.pcOk, 0.6); ap(ET.gw, 0.8); }
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo);
    // tamanho dos rótulos constante na tela (3,6% da altura)
    C.updateMatrixWorld();
    Object.values(ET).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.036 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes14 = M3;
})();
