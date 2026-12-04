/* Cena própria do episódio #04 da série "Redes na Prática" (conector APC x UPC).
   Modelos feitos só para este vídeo, em código (Three.js), num estúdio de produto (piso escuro polido, pedestais
   giratórios com anel de luz): conectores SC/APC (verde) e SC/UPC (azul) em escala de herói; os dois ferrolhos de
   cerâmica em macro (ponta reta com leve domo x ponta em 8°); corte das conexões com a luz indo e o reflexo voltando
   (UPC: volta pelo núcleo; APC: sai para a casca); APC encaixado num UPC com o vão de ar em cunha; e a limpeza
   (caneta de limpeza entrando no adaptador e a face da fibra no microscópio, com poeira que some).
   Materiais leves (sem transmissão real de vidro). A câmera voa entre as peças (params.peca). */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, ACC, ACC2;
  const ANIM = [], P = {};
  const GIRO = 0.42, VERDE = 0x2fae5b, AZUL = 0x1f6fe0, AMARELO = 0xf2c230, CERAMICA = 0xf1efe8, ANG = 8 * Math.PI / 180;
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.45, metalness: 0.1 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || S).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  function tubo(pts, r, mat, pai, seg) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 64, r, 10, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }

  // ferrolho de cerâmica ao longo de +Y, com a face polida: 'upc' (reta com leve domo) ou 'apc' (plano a 8°)
  function geoFerrolho(tipo, r, comp) {
    const g = new THREE.CylinderGeometry(r, r, comp, 64, 6, false), p = g.attributes.position, topo = comp / 2;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (y < topo - 1e-5) continue;
      const rr = Math.min(1, (x * x + z * z) / (r * r));
      p.setY(i, tipo === 'apc' ? topo + Math.tan(ANG) * x : topo + r * 0.09 * (1 - rr));
    }
    g.computeVertexNormals(); return g;
  }

  // ---------------------------------------------------------------- estúdio
  function estudio() {
    const piso = m(new THREE.PlaneGeometry(120, 60), std(0x0b0e13, { roughness: 0.22, metalness: 0.6 }), 16, 0, 0); piso.rotation.x = -Math.PI / 2;
    const fundo = m(new THREE.PlaneGeometry(140, 40), bas(0xffffff, { map: tex(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#020305'); gr.addColorStop(0.65, '#0b1d2c'); gr.addColorStop(1, '#020305'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }), 16, 8, -14);
    // pedestais com anel de luz sob cada peça
    [[0, VERDE, AZUL], [8, CERAMICA], [16], [24], [32]].forEach(([x, c1, c2]) => {
      const ped = new THREE.Group(); ped.position.set(x, 0, 0); S.add(ped);
      m(new THREE.CylinderGeometry(3.2, 3.35, 0.3, 72), std(0x161a21, { roughness: 0.35, metalness: 0.7 }), 0, 0.15, 0, ped);
      const anel = m(new THREE.TorusGeometry(3.28, 0.035, 8, 120), bas(ACC, { transparent: true, opacity: 0.85 }), 0, 0.3, 0, ped); anel.rotation.x = Math.PI / 2;
    });
  }

  // ---------------------------------------------------------------- conector SC em escala de herói
  function conectorHeroi(cor, tipo, pai) {
    const g = new THREE.Group(); pai.add(g);
    const corpo = std(cor, { roughness: 0.32 }), interno = std(new THREE.Color(cor).lerp(new THREE.Color(0xffffff), 0.35), { roughness: 0.4 });
    m(RB(0.92, 0.92, 1.55, 0.07), corpo, 0, 0, 0, g);                                     // capa externa (corpo de engate)
    for (let i = 0; i < 9; i++) m(RB(0.96, 0.05, 0.06, 0.02), corpo, 0, 0.47, -0.62 + i * 0.075, g);  // estrias de pega
    m(RB(0.6, 0.12, 0.3, 0.03), corpo, 0, 0.49, 0.3, g);                                   // chave de posição
    m(RB(0.72, 0.72, 0.5, 0.05), interno, 0, 0, 0.92, g);                                  // corpo interno
    const fer = m(geoFerrolho(tipo, 0.13, 0.5), std(CERAMICA, { roughness: 0.18 }), 0, 0, 1.3, g); fer.rotation.x = Math.PI / 2;
    const nucleo = glow(ACC2, 0.18, 0.9); nucleo.position.set(0, 0, 1.58); g.add(nucleo);
    // bota com anéis e o cordão amarelo
    for (let i = 0; i < 7; i++) { const b = m(new THREE.CylinderGeometry(0.26 - i * 0.018, 0.27 - i * 0.018, 0.13, 32), corpo, 0, 0, -0.85 - i * 0.16, g); b.rotation.x = Math.PI / 2; }
    tubo([V(0, 0, -1.9), V(0, 0, -2.6), V(0.2, -0.3, -3.6), V(0.8, -0.55, -4.6)], 0.11, std(AMARELO, { roughness: 0.5 }), g);
    return { g, nucleo };
  }
  function par() {
    const apc = conectorHeroi(VERDE, 'apc', S), upc = conectorHeroi(AZUL, 'upc', S);
    // afastados o bastante para os ferrolhos nunca se tocarem no giro; sem adaptadores atrás (o cordão os atravessava):
    // o adaptador aparece na foto real da cena "cores"
    apc.g.position.set(-1.7, 1.35, 0); upc.g.position.set(1.7, 1.35, 0);
    ANIM.push((t, ativo) => {
      const gira = ativo === 'par' ? 0.18 * Math.sin(t * 0.5) : 0.1;
      apc.g.rotation.y = GIRO + gira; upc.g.rotation.y = -GIRO - gira;
      apc.g.position.y = upc.g.position.y = 1.35 + 0.05 * Math.sin(t * 1.3);
      apc.nucleo.material.opacity = upc.nucleo.material.opacity = 0.6 + 0.4 * Math.sin(t * 3);
    });
    P.par = { alvo: V(0, 1.1, -0.4), cam: V(0, 2.9, 11.5) };
  }

  // ---------------------------------------------------------------- os dois ferrolhos em macro
  function ferrolhos() {
    const g = new THREE.Group(); g.position.set(8, 0.3, 0); S.add(g);
    const cer = std(0xc9c2b2, { roughness: 0.55, metalness: 0 });
    [['upc', 1.0, AZUL], ['apc', -1.0, VERDE]].forEach(([tipo, x, cor]) => {
      const f = m(geoFerrolho(tipo, 0.7, 1.6), cer, x, 1.0, 0, g);
      const topo = 1.8 + (tipo === 'upc' ? 0.7 * 0.09 : 0);
      m(new THREE.CircleGeometry(0.26, 48), bas(0x6f7d8c), x, topo + 0.012, 0, g).rotation.set(-Math.PI / 2, 0, tipo === 'apc' ? ANG : 0, 'ZYX');  // casca (no APC, inclinada junto com a face)
      const cn = m(new THREE.CylinderGeometry(0.06, 0.06, 1.62, 20), bas(ACC2), x, 1.0 + 0.02 + (tipo === 'upc' ? 0.03 : 0), 0, g);
      // flange metálico e o corpo colorido atrás (só para dizer quem é quem)
      m(new THREE.CylinderGeometry(0.88, 0.88, 0.25, 64), new THREE.MeshStandardMaterial({ color: 0xb9c0ca, metalness: 1, roughness: 0.3 }), x, 0.15, 0, g);
      m(new THREE.CylinderGeometry(0.98, 0.98, 0.12, 64), std(cor, { roughness: 0.3 }), x, 0.0, 0, g);
      // núcleo da fibra brilhando no centro da face
      const n = glow(ACC2, 0.45, 0.8); n.position.set(x, topo + 0.05, 0); g.add(n);
      f.userData = { tipo, n };
    });
    // plano de referência mostrando a inclinação de 8° do APC
    const reg = m(new THREE.PlaneGeometry(2.0, 2.0), bas(ACC2, { transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), -1.0, 1.82, 0, g);
    reg.rotation.x = -Math.PI / 2; reg.rotation.y = ANG;
    ANIM.push((t, ativo) => { g.rotation.y = ativo === 'ferrolho' ? 0.35 * Math.sin(t * 0.45) : 0; reg.material.opacity = ativo === 'ferrolho' ? 0.1 + 0.08 * Math.sin(t * 2) : 0.05; });
    P.ferrolho = { alvo: V(8, 1.3, 0), cam: V(0, 2.4, 7.6) };
  }

  // ---------------------------------------------------------------- corte da conexão: ida e reflexo
  function faixa(pai, y, tipoEsq, tipoDir, cor, vao) {
    const g = new THREE.Group(); g.position.set(0, y, 0); pai.add(g);
    const casca = new THREE.MeshStandardMaterial({ color: 0x9fd6ff, roughness: 0.15, transparent: true, opacity: 0.22, depthWrite: false });
    const nucleo = bas(ACC2, { transparent: true, opacity: 0.7, depthWrite: false });
    const L = 1.7, r = 0.38, rn = 0.055;
    // metade esquerda e direita, faces conforme o polimento
    const esq = m(geoFerrolho(tipoEsq, r, L), casca, -L / 2 - vao / 2, 0, 0, g); esq.rotation.z = -Math.PI / 2;
    const dir = m(geoFerrolho(tipoDir, r, L), casca, L / 2 + vao / 2, 0, 0, g); dir.rotation.z = Math.PI / 2;
    [-1, 1].forEach(s => { const n = m(new THREE.CylinderGeometry(rn, rn, L, 16), nucleo, s * (L / 2 + vao / 2), 0, 0, g); n.rotation.z = Math.PI / 2; n.renderOrder = 3; });
    // capas coloridas nas pontas (identificam APC/UPC)
    m(new THREE.CylinderGeometry(r * 1.4, r * 1.4, 0.6, 40), std(cor === 'misto' ? VERDE : cor, { roughness: 0.3 }), -L - 0.3, 0, 0, g).rotation.z = Math.PI / 2;
    m(new THREE.CylinderGeometry(r * 1.4, r * 1.4, 0.6, 40), std(cor === 'misto' ? AZUL : cor, { roughness: 0.3 }), L + 0.3, 0, 0, g).rotation.z = Math.PI / 2;
    return { g, L, r };
  }
  function reflexo() {
    const g = new THREE.Group(); g.position.set(16, 0.4, 0); S.add(g);
    const upc = faixa(g, 2.55, 'upc', 'upc', AZUL, 0.0), apc = faixa(g, 0.9, 'apc', 'apc', VERDE, 0.0);
    // interface (onde a luz reflete): disco reto no UPC, disco a 8° no APC
    const disco = (fx, ang) => { const d = m(new THREE.CircleGeometry(0.39, 48), bas(0xffffff, { transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, fx.g); d.rotation.y = Math.PI / 2; d.rotation.x = ang; return d; };
    disco(upc, 0); disco(apc, ANG);
    const ida = [glow(ACC2, 0.42), glow(ACC2, 0.42)], volta = [glow(0xff5a3c, 0.34), glow(0xff5a3c, 0.34)];
    ida.forEach((s, k) => [upc, apc][k].g.add(s)); volta.forEach((s, k) => [upc, apc][k].g.add(s));
    ANIM.push(t => {
      const u = (t * 0.32) % 1;
      [upc, apc].forEach((fx, k) => {
        const L = fx.L, sI = ida[k], sV = volta[k];
        sI.position.set(-L + 2 * L * u, 0, 0); sI.material.opacity = 1;
        if (u < 0.5) { sV.visible = false; return; }
        const v = (u - 0.5) * 2; sV.visible = true;
        if (k === 0) { sV.position.set(-L * v, 0, 0); sV.material.opacity = 0.85; }                 // UPC: volta reta para o laser
        else { const a = 2 * ANG + 0.25; sV.position.set(-L * v * Math.cos(a), L * v * Math.sin(a), 0); sV.material.opacity = Math.max(0, 0.85 - v * 1.6); }  // APC: escapa para a casca
      });
    });
    P.reflexo = { alvo: V(16, 1.9, 0), cam: V(0, 1.4, 10.5) };
  }

  // ---------------------------------------------------------------- APC encaixado num UPC: o vão de ar
  function mistura() {
    const g = new THREE.Group(); g.position.set(24, 1.7, 0); S.add(g);
    const fx = faixa(g, 0, 'apc', 'upc', 'misto', 0.16);
    // luva de alinhamento (bucha partida) translúcida
    const luva = m(new THREE.CylinderGeometry(0.48, 0.48, 2.2, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xd6dde6, metalness: 0.6, roughness: 0.3, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, g); luva.rotation.z = Math.PI / 2;
    const vaz = [glow(0xff4d4d, 0.9, 0.7), glow(0xff4d4d, 0.6, 0.5)]; vaz[0].position.set(0, 0.25, 0.1); vaz[1].position.set(0, -0.3, -0.1); vaz.forEach(s => g.add(s));
    const ida = glow(ACC2, 0.42), depois = glow(ACC2, 0.42), volta = glow(0xff5a3c, 0.36); g.add(ida, depois, volta);
    ANIM.push((t, ativo) => {
      const u = (t * 0.32) % 1, L = fx.L;
      ida.visible = u < 0.5; ida.position.set(-L + 2 * L * u, 0, 0);
      depois.visible = volta.visible = u >= 0.5; const v = (u - 0.5) * 2;
      depois.position.set(L * v, 0, 0); depois.material.opacity = 0.35;                       // passa pouca luz
      volta.position.set(-L * v, 0, 0); volta.material.opacity = 0.7;                          // e mais luz volta
      const pis = ativo === 'mistura' ? 0.55 + 0.45 * Math.abs(Math.sin(t * 4)) : 0.3; vaz.forEach(s => { s.material.opacity = pis; });
      g.rotation.y = ativo === 'mistura' ? 0.25 * Math.sin(t * 0.4) : 0;
    });
    P.mistura = { alvo: V(24, 1.6, 0), cam: V(0, 2.0, 9.6) };
  }

  // ---------------------------------------------------------------- limpeza: caneta no adaptador e a face no microscópio
  function limpeza() {
    const g = new THREE.Group(); g.position.set(32, 0.3, 0); S.add(g);
    const painel = m(RB(2.2, 1.6, 0.18, 0.05), new THREE.MeshStandardMaterial({ color: 0x2c3138, metalness: 0.8, roughness: 0.35 }), -0.9, 1.2, -0.6, g);
    m(RB(0.62, 0.62, 0.7, 0.05), std(VERDE, { roughness: 0.3 }), -0.9, 1.2, -0.3, g);           // adaptador SC/APC
    m(RB(1.1, 0.1, 0.06, 0.02), std(VERDE), -0.9, 1.2, -0.48, g);
    // caneta de limpeza (corpo, anel de clique e ponteira)
    const caneta = new THREE.Group(); g.add(caneta);
    const cz = m(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 40), std(0x3a4350, { roughness: 0.4 }), 0, 0, 0, caneta); cz.rotation.x = Math.PI / 2;
    const an = m(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 40), std(ACC.getHex(), { roughness: 0.3 }), 0, 0, -0.6, caneta); an.rotation.x = Math.PI / 2;
    const pt = m(new THREE.CylinderGeometry(0.09, 0.14, 0.5, 24), std(0xe8ecf1), 0, 0, 1.4, caneta); pt.rotation.x = Math.PI / 2;
    // face da fibra vista no microscópio: casca, núcleo e poeira que some depois da limpeza
    const face = tex(512, 512, (c, w, h) => { c.fillStyle = '#0a0c10'; c.fillRect(0, 0, w, h);
      const r = c.createRadialGradient(256, 256, 10, 256, 256, 240); r.addColorStop(0, '#d8dee6'); r.addColorStop(0.5, '#9aa4b2'); r.addColorStop(1, '#2a3038'); c.fillStyle = r; c.beginPath(); c.arc(256, 256, 236, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.beginPath(); c.arc(256, 256, 120, 0, 7); c.stroke();
      c.fillStyle = '#7ff5c0'; c.beginPath(); c.arc(256, 256, 18, 0, 7); c.fill(); });
    const lente = new THREE.Group(); lente.position.set(1.15, 2.35, 0.2); lente.scale.setScalar(0.72); g.add(lente);
    m(new THREE.CircleGeometry(1.15, 72), bas(0xffffff, { map: face }), 0, 0, 0, lente);
    const aro = m(new THREE.TorusGeometry(1.18, 0.07, 10, 96), new THREE.MeshStandardMaterial({ color: 0x8b95a3, metalness: 1, roughness: 0.3 }), 0, 0, 0, lente);
    const poeira = []; for (let i = 0; i < 14; i++) { const a = i * 2.4, rr = 0.08 + (i % 5) * 0.09;
      const p = m(new THREE.CircleGeometry(0.025 + (i % 3) * 0.018, 12), bas(0x2b2116, { transparent: true }), Math.cos(a) * rr, Math.sin(a) * rr, 0.01, lente); poeira.push(p); }
    ANIM.push((t, ativo, lt) => {
      const on = ativo === 'limpeza', k = on ? lt : 0;
      const ent = on ? ease(Math.min(1, Math.max(0, (k - 0.6) / 0.9))) : 0;                 // a caneta entra no adaptador
      caneta.position.set(-0.9, 1.2, 2.6 - ent * 1.9); caneta.rotation.z = on && k > 1.5 && k < 2.6 ? (k - 1.5) * 3 : 0;  // gira no clique
      an.position.z = -0.6 + (on && k > 1.5 && k < 1.9 ? 0.12 : 0);
      const limpo = on ? Math.min(1, Math.max(0, (k - 2.4) / 0.8)) : 0;                       // depois do clique a poeira some
      poeira.forEach(p => { p.material.opacity = 1 - limpo; });
      lente.rotation.y = -0.35;
    });
    P.limpeza = { alvo: V(32.1, 1.6, 0.4), cam: V(-0.8, 2.0, 9.4) };
  }

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['par', 'ferrolho', 'reflexo', 'mistura', 'limpeza', 'geral'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    ACC = new THREE.Color(st.theme.accent || '#19c3ff'); ACC2 = new THREE.Color(st.theme.accent2 || '#3dff9a');
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x030508); S.fog = new THREE.Fog(0x030508, 14, 60);
    if (window.THREEX && THREEX.RoomEnvironment) { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new THREEX.RoomEnvironment(R), 0.04).texture; pm.dispose(); }
    S.add(new THREE.HemisphereLight(0xb8c8e8, 0x05070b, 0.6));
    const key = new THREE.SpotLight(0xffffff, 260, 40, 0.9, 0.6); key.position.set(10, 14, 10); key.target.position.set(16, 0, 0); S.add(key, key.target);
    const rimV = new THREE.DirectionalLight(VERDE, 1.6); rimV.position.set(-10, 5, -8); S.add(rimV);
    const rimA = new THREE.DirectionalLight(AZUL, 1.6); rimA.position.set(40, 5, -8); S.add(rimA);
    const frente = new THREE.DirectionalLight(0xffffff, 1.2); frente.position.set(16, 6, 14); S.add(frente);
    C = new THREE.PerspectiveCamera(PORT ? 46 : 34, W / H, 0.03, 200);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.15, W, H);
    estudio(); par(); ferrolhos(); reflexo(); mistura(); limpeza();
    P.geral = { alvo: V(16, 1.2, 0), cam: V(0.01, 16, 20) };
    M3.on = true; return cv;
  };
  function pose(n) { const p = P[n] || P.geral; return { pos: p.alvo.clone().add(p.cam), alvo: p.alvo.clone() }; }
  M3.render = function (t, seg) {
    const segs = (ST.segments || []).filter(s => s.kind === 'scene');
    const i = Math.max(0, segs.indexOf(seg));
    const pc = s => (s && s.params && s.params.peca) || null;
    let atual = pc(seg); if (!atual) for (let k = i; k >= 0; k--) if (pc(segs[k])) { atual = pc(segs[k]); break; } atual = atual || 'geral';
    let ant = null; for (let k = i - 1; k >= 0; k--) if (pc(segs[k])) { ant = pc(segs[k]); break; }
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    const a = pose(ant || atual), b = pose(atual), dist = a.pos.distanceTo(b.pos), voo = Math.min(1.8, 0.8 + dist / 25), u = ease(lt / voo);
    const pos = a.pos.clone().lerp(b.pos, u), alvo = a.alvo.clone().lerp(b.alvo, u);
    pos.y += Math.sin(Math.PI * u) * Math.min(3, dist * 0.1);
    const k = Math.max(0, lt - voo) / Math.max(1, d - voo);
    const off = pos.clone().sub(alvo); off.applyAxisAngle(V(0, 1, 0), (atual === 'geral' ? 0.05 : 0.18) * Math.sin(k * Math.PI * 0.8)).multiplyScalar(1 - 0.06 * k);
    C.position.copy(alvo).add(off); C.lookAt(alvo);
    ANIM.forEach(f => f(t, atual, lt));
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes04 = M3;
})();
