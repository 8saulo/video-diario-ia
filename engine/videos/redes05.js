/* Cena própria do episódio #05 da série "Redes na Prática" (curvatura na fibra).
   Modelos feitos só para este vídeo, em código (Three.js), num laboratório de óptica: mesa óptica de aço com a grade
   de furos, postes com garras em V e luz de bancada fria. Peças: a fibra em camadas (capa amarela, revestimento,
   casca de vidro e núcleo aceso); um trecho em corte com o raio de luz quicando dentro do núcleo (reflexão interna
   total); a fibra que se dobra ao vivo e, quando a curva fecha, a luz escapa; o cabo drop com abraçadeira e grampo
   esmagando a fibra (microcurvatura); a lata (voltas largas, sem perda) ao lado do lápis (voltas fechadas, vazando);
   e a caneta de luz vermelha com o cordão acendendo na dobra.
   Sem texto e sem marca no 3D (os números ficam nos diagramas 2D). Materiais leves, sem transmissão real de vidro.
   Tudo é função do tempo t (o render pede quadros fora de ordem). A câmera voa entre as peças (params.peca). */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, ACC, ACC2;
  const ANIM = [], P = {};
  const AMARELO = 0xf2c230, VERMELHO = 0xff2a1f, VIDRO = 0x9fd6ff, ACO = 0x9aa3ae;
  const X = { heroi: 0, nucleo: 11, curva: 22, micro: 33, raio: 44, vfl: 55 };
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.45, metalness: 0.1 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || S).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  // tubo que pode ser refeito a cada quadro (curva viva): troca só a geometria
  function tuboVivo(mat, pai, r, seg) {
    const o = m(new THREE.BufferGeometry(), mat, 0, 0, 0, pai);
    o.userData.refaz = (pts) => { const c = new THREE.CatmullRomCurve3(pts); o.geometry.dispose(); o.geometry = new THREE.TubeGeometry(c, seg || 96, r, 12, false); o.userData.curva = c; return c; };
    return o;
  }
  function tubo(pts, r, mat, pai, seg) { const o = tuboVivo(mat, pai, r, seg); o.userData.refaz(pts); return o; }
  function hasteX(x0, x1, y, z, r, mat, pai) { const o = m(new THREE.CylinderGeometry(r, r, x1 - x0, 32), mat, (x0 + x1) / 2, y, z, pai); o.rotation.z = Math.PI / 2; return o; }

  // ---------------------------------------------------------------- laboratório: mesa óptica
  function mesaOptica() {
    const furos = tex(64, 64, (g, w, h) => { g.fillStyle = '#8b939d'; g.fillRect(0, 0, w, h); const r = g.createRadialGradient(32, 32, 2, 32, 32, 9); r.addColorStop(0, '#0c0f13'); r.addColorStop(0.8, '#2a3038'); r.addColorStop(1, 'rgba(139,147,157,0)'); g.fillStyle = r; g.beginPath(); g.arc(32, 32, 9, 0, 7); g.fill(); });
    furos.wrapS = furos.wrapT = THREE.RepeatWrapping; furos.repeat.set(84 / 0.7, 18 / 0.7);
    const tampo = m(new THREE.BoxGeometry(84, 0.5, 18), new THREE.MeshStandardMaterial({ color: 0xffffff, map: furos, metalness: 0.75, roughness: 0.38 }), 27, -0.25, 0);
    tampo.material.map.needsUpdate = true;
    m(new THREE.BoxGeometry(84.2, 1.6, 18.2), std(0x1a1e24, { roughness: 0.6, metalness: 0.3 }), 27, -1.3, 0);   // corpo da mesa (colmeia)
    m(new THREE.BoxGeometry(84.4, 0.06, 0.08), bas(ACC, { transparent: true, opacity: 0.7 }), 27, -0.02, 9.05);   // filete de luz na borda
    const fundo = m(new THREE.PlaneGeometry(160, 50), bas(0xffffff, { map: tex(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#010204'); gr.addColorStop(0.6, '#0a1522'); gr.addColorStop(1, '#020305'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }), 27, 10, -16);
    // luminárias de bancada (barras de luz fria no alto, fora de foco)
    for (let i = 0; i < 6; i++) { const g = glow(0x9fd6ff, 9, 0.12); g.position.set(i * 11, 8, -12); S.add(g); }
  }
  // poste óptico com garra em V (segura a fibra/cabo)
  function poste(x, z, alt, pai) {
    const g = new THREE.Group(); g.position.set(x, 0, z); (pai || S).add(g);
    const metal = new THREE.MeshStandardMaterial({ color: 0xc7ccd3, metalness: 1, roughness: 0.25 });
    m(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 32), std(0x22262d, { metalness: 0.8, roughness: 0.3 }), 0, 0.07, 0, g);
    m(new THREE.CylinderGeometry(0.16, 0.16, alt, 24), metal, 0, alt / 2, 0, g);
    m(RB(0.5, 0.36, 0.6, 0.05), std(0x22262d, { metalness: 0.8, roughness: 0.3 }), 0, alt, 0, g);
    return g;
  }

  // ---------------------------------------------------------------- herói: a fibra em camadas
  function fibraHeroi() {
    const g = new THREE.Group(); g.position.set(X.heroi, 2.0, 0); S.add(g);
    hasteX(-7, -2.6, 0, 0, 0.62, std(AMARELO, { roughness: 0.55 }), g);                                // capa do cordão
    const kev = m(new THREE.CylinderGeometry(0.5, 0.56, 0.7, 40, 1, true), std(0xe8c98a, { roughness: 0.9, side: THREE.DoubleSide }), -2.3, 0, 0, g); kev.rotation.z = Math.PI / 2;  // fios de aramida
    hasteX(-2.6, -0.4, 0, 0, 0.36, std(0xf4f4f0, { roughness: 0.35 }), g);                              // revestimento de 900 µm
    hasteX(-0.4, 3.2, 0, 0, 0.22, new THREE.MeshStandardMaterial({ color: VIDRO, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.38, depthWrite: false }), g);  // casca de vidro
    const nuc = hasteX(-0.4, 3.2, 0, 0, 0.07, bas(ACC2, { transparent: true, opacity: 0.9 }), g); nuc.renderOrder = 3;  // núcleo
    const face = glow(ACC2, 1.1, 0.9); face.position.set(3.25, 0, 0); g.add(face);
    const pulsos = [0, 1, 2].map(() => { const s = glow(ACC2, 0.5, 0.9); g.add(s); return s; });
    poste(X.heroi - 4.5, 0, 1.7); poste(X.heroi + 0.6, 0, 1.7);
    ANIM.push((t, ativo) => {
      g.rotation.y = -0.5 + (ativo === 'heroi' ? 0.12 * Math.sin(t * 0.4) : 0);
      pulsos.forEach((s, k) => { const u = ((t * 0.45) + k / 3) % 1; s.position.set(-0.4 + 3.6 * u, 0, 0); s.material.opacity = 0.9 * Math.sin(Math.PI * u); });
      face.material.opacity = 0.65 + 0.3 * Math.sin(t * 2.6);
    });
    P.heroi = { alvo: V(X.heroi - 0.6, 0.9, 0), cam: V(3.5, 3.4, 13) };
  }

  // ---------------------------------------------------------------- reflexão interna total: o raio quica no núcleo
  function guiaLuz() {
    const g = new THREE.Group(); g.position.set(X.nucleo, 2.4, 0); S.add(g);
    const L = 8.4, rc = 1.05, rn = 0.46;
    hasteX(-L / 2, L / 2, 0, 0, rc, new THREE.MeshStandardMaterial({ color: VIDRO, roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), g);  // casca
    hasteX(-L / 2, L / 2, 0, 0, rn, bas(ACC2, { transparent: true, opacity: 0.12, depthWrite: false }), g);                                                                          // núcleo
    [-1, 1].forEach(s => { const a = m(new THREE.TorusGeometry(rc, 0.025, 8, 80), bas(0xbfe6ff, { transparent: true, opacity: 0.5 }), s * L / 2, 0, 0, g); a.rotation.y = Math.PI / 2; });
    // raio em zigue-zague no plano XY (de raspão: bate na fronteira do núcleo e volta)
    const pts = []; const passo = 1.4; let y = -rn * 0.9, s = 1;
    for (let x = -L / 2; x <= L / 2 + 1e-6; x += passo / 2) { pts.push(V(x, y, 0)); y = s * rn * 0.92; s = -s; }
    const caminho = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) caminho.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    const raio = m(new THREE.TubeGeometry(caminho, pts.length * 8, 0.035, 8, false), bas(ACC2, { transparent: true, opacity: 0.55 }), 0, 0, 0, g); raio.renderOrder = 4;
    const ponta = glow(ACC2, 0.7, 1); g.add(ponta);
    const quiques = pts.slice(1, -1).map(p => { const q = glow(0xffffff, 0.5, 0); q.position.copy(p); g.add(q); return q; });
    poste(X.nucleo - 3, 0, 1.1); poste(X.nucleo + 3, 0, 1.1);
    ANIM.push((t, ativo) => {
      const u = (t * 0.22) % 1; ponta.position.copy(caminho.getPointAt(u));
      quiques.forEach((q, k) => { const uk = (k + 1) / (pts.length - 1); const d = Math.abs(u - uk); q.material.opacity = d < 0.05 ? 1 - d / 0.05 : 0; });
      g.rotation.y = ativo === 'nucleo' ? 0.12 * Math.sin(t * 0.35) : 0;
    });
    P.nucleo = { alvo: V(X.nucleo, 2.3, 0), cam: V(2.5, 1.8, 12.5) };
  }

  // ---------------------------------------------------------------- curva viva: a curva fecha e a luz escapa
  const R_LARGO = 1.7, R_FECHADO = 0.42;
  function pontosU(r) {  // U deitado (abre para a esquerda) no plano XY: entra em cima, volta embaixo
    const pts = [V(-5, r, 0), V(-2.5, r, 0), V(0, r, 0)];
    for (let i = 1; i < 12; i++) { const a = Math.PI / 2 - Math.PI * i / 12; pts.push(V(r * Math.cos(a), r * Math.sin(a), 0)); }
    pts.push(V(0, -r, 0), V(-2.5, -r, 0), V(-5, -r, 0)); return pts;
  }
  function curvaViva() {
    const g = new THREE.Group(); g.position.set(X.curva + 1.4, 2.6, 0); S.add(g);
    const casca = tuboVivo(new THREE.MeshStandardMaterial({ color: AMARELO, roughness: 0.5, transparent: true, opacity: 0.55, depthWrite: false }), g, 0.14);
    const nucleo = tuboVivo(bas(ACC2, { transparent: true, opacity: 0.9 }), g, 0.045); nucleo.renderOrder = 3;
    const luz = [0, 1, 2, 3].map(() => { const s = glow(ACC2, 0.55, 1); g.add(s); return s; });
    const N = 46, fuga = []; for (let i = 0; i < N; i++) { const s = glow(i % 3 ? ACC2 : 0xffffff, 0.32, 0); g.add(s); fuga.push(s); }
    poste(X.curva - 2.4, 1.6, 2.6 - 1.6); poste(X.curva - 2.4, -1.6, 0.9);
    let rAnt = -1;
    ANIM.push((t, ativo, lt) => {
      const fecha = ativo === 'curva' ? ease((lt - 0.6) / 2.2) : 0;
      const r = R_LARGO + (R_FECHADO - R_LARGO) * fecha, k = clamp((R_LARGO - r) / (R_LARGO - R_FECHADO));
      if (Math.abs(r - rAnt) > 1e-4) { const pts = pontosU(r); casca.userData.refaz(pts); nucleo.userData.refaz(pts); rAnt = r; }
      const cur = nucleo.userData.curva, Lt = 5 + Math.PI * r + 5, u0 = 5 / Lt, u1 = (5 + Math.PI * r) / Lt;
      luz.forEach((s, j) => { const u = ((t * 0.3) + j / 4) % 1; s.position.copy(cur.getPointAt(u)); s.material.opacity = u > u1 ? 1 - 0.8 * k : 1; s.scale.setScalar(u > u1 ? 0.55 - 0.3 * k : 0.55); });
      fuga.forEach((s, i) => {  // a luz que sai pela parede externa da curva
        const fase = ((t * 0.7) + hash(i)) % 1, a = Math.PI / 2 - Math.PI * (0.15 + 0.7 * hash(i + 50)), d = r + 0.15 + fase * (1.2 + 1.4 * hash(i + 9));
        s.position.set(d * Math.cos(a), d * Math.sin(a), (hash(i + 3) - 0.5) * 0.8 * fase);
        s.material.opacity = Math.pow(k, 1.5) * (1 - fase) * 0.95;
      });
      nucleo.material.opacity = 0.9;
      g.rotation.y = ativo === 'curva' ? -0.15 + 0.1 * Math.sin(t * 0.4) : -0.15;
      void u0;
    });
    P.curva = { alvo: V(X.curva + 2.0, 2.5, 0), cam: V(0.4, 1.3, 12.5) };
  }

  // ---------------------------------------------------------------- microcurvatura: abraçadeira e grampo esmagando o drop
  function microCurva() {
    const g = new THREE.Group(); g.position.set(X.micro, 1.2, 0); S.add(g);
    const L = 9, larg = 0.95, alt = 0.48;
    // drop plano com a capa preta translúcida (corte): dá para ver a fibra dentro
    m(RB(L, alt, larg, 0.2), new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.6, transparent: true, opacity: 0.42, depthWrite: false }), 0, 0, 0, g);
    [-1, 1].forEach(s => hasteX(-L / 2, L / 2, 0, s * 0.33, 0.06, new THREE.MeshStandardMaterial({ color: 0xb6bcc4, metalness: 0.9, roughness: 0.3 }), g));  // elementos de tração
    const fibra = tuboVivo(bas(ACC2, { transparent: true, opacity: 0.95 }), g, 0.05, 200); fibra.renderOrder = 3;
    // abraçadeira de nylon (em x = -1.4) e grampo (em x = +2.2)
    const XA = -1.4, XG = 2.2;
    const abr = new THREE.Group(); abr.position.set(XA, 0, 0); g.add(abr);
    const laco = m(new THREE.TorusGeometry(0.62, 0.05, 8, 64), std(0xf2f2ee, { roughness: 0.5 }), 0, 0, 0, abr); laco.rotation.y = Math.PI / 2; laco.scale.set(1, 0.72, 1);
    m(RB(0.26, 0.3, 0.34, 0.04), std(0xf2f2ee, { roughness: 0.5 }), 0, 0.48, 0, abr);
    const rabo = m(RB(0.08, 0.04, 1.4, 0.015), std(0xf2f2ee, { roughness: 0.5 }), 0, 0.6, 0.55, abr); rabo.rotation.x = -0.4;
    const grampo = tubo([V(XG, -0.05, 0.7), V(XG, 0.32, 0.62), V(XG, 0.34, 0), V(XG, 0.32, -0.62), V(XG, -0.05, -0.7)], 0.05, new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.25 }), g);
    const vaz = [XA, XG].map(x => { const s = glow(ACC2, 1.0, 0); s.position.set(x, 0, 0.1); g.add(s); return s; });
    const luz = glow(ACC2, 0.45, 1); g.add(luz);
    let kAnt = -1;
    ANIM.push((t, ativo, lt) => {
      const k = ativo === 'micro' ? ease((lt - 0.5) / 1.8) : 0.15;
      abr.scale.set(1, 1 - 0.18 * k, 1 - 0.12 * k); grampo.position.y = -0.1 * k;
      if (Math.abs(k - kAnt) > 1e-3) {  // ondinhas na fibra só perto da abraçadeira e do grampo
        const pts = []; for (let i = 0; i <= 120; i++) { const x = -L / 2 + L * i / 120;
          const w = Math.exp(-Math.pow((x - XA) / 0.55, 2)) + Math.exp(-Math.pow((x - XG) / 0.5, 2));
          pts.push(V(x, 0.07 * k * w * Math.sin(x * 22), 0.04 * k * w * Math.cos(x * 17))); }
        fibra.userData.refaz(pts); kAnt = k;
      }
      const u = (t * 0.2) % 1; luz.position.copy(fibra.userData.curva.getPointAt(u));
      luz.material.opacity = 1 - 0.35 * k * (u > (XA + L / 2) / L ? 1 : 0) - 0.3 * k * (u > (XG + L / 2) / L ? 1 : 0);
      vaz.forEach((s, i) => { s.material.opacity = k * (0.45 + 0.4 * Math.abs(Math.sin(t * 3.2 + i))); });
    });
    P.micro = { alvo: V(X.micro + 0.4, 1.1, 0), cam: V(-0.6, 3.4, 7.8) };
  }

  // ---------------------------------------------------------------- raio mínimo: lata (voltas largas) x lápis (voltas fechadas)
  function helice(cx, cz, r, y0, y1, voltas, n) { const pts = []; for (let i = 0; i <= n; i++) { const u = i / n, a = u * voltas * Math.PI * 2; pts.push(V(cx + r * Math.cos(a), y0 + (y1 - y0) * u, cz + r * Math.sin(a))); } return pts; }
  function mandris() {
    const g = new THREE.Group(); g.position.set(X.raio, 0, 0); S.add(g);
    // lata genérica (sem marca): alumínio com faixa lisa
    const rotulo = tex(512, 256, (c, w, h) => { c.fillStyle = '#c9ced5'; c.fillRect(0, 0, w, h); c.fillStyle = '#1e7f74'; c.fillRect(0, h * 0.22, w, h * 0.56); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(0, h * 0.44, w, h * 0.04); c.fillRect(0, h * 0.53, w, h * 0.02); });
    const lata = m(new THREE.CylinderGeometry(1.0, 1.0, 3.7, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, map: rotulo, metalness: 0.85, roughness: 0.3 }), -1.6, 1.85, 0, g);
    m(new THREE.CylinderGeometry(0.88, 1.0, 0.18, 64), new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 1, roughness: 0.2 }), -1.6, 3.79, 0, g);
    const cLata = tubo(helice(-1.6, 0, 1.09, 0.8, 2.9, 3, 240), 0.06, bas(ACC2, { transparent: true, opacity: 0.85 }), g, 240);
    tubo([V(-1.6 + 1.09, 0.8, 0), V(-0.2, 0.25, 1.2), V(1.0, 0.08, 2.4)], 0.05, bas(ACC2, { transparent: true, opacity: 0.6 }), g);
    // lápis (hexagonal, ponta de madeira) com a fibra enrolada bem apertada
    const lapis = m(new THREE.CylinderGeometry(0.17, 0.17, 3.4, 6), std(0xf0b429, { roughness: 0.5 }), 1.9, 1.7, 0, g);
    m(new THREE.ConeGeometry(0.17, 0.45, 6), std(0xe7c9a0, { roughness: 0.8 }), 1.9, 3.62, 0, g);
    m(new THREE.ConeGeometry(0.05, 0.13, 12), std(0x2b2b2b), 1.9, 3.8, 0, g);
    const cLapis = tubo(helice(1.9, 0, 0.23, 1.0, 2.5, 5, 300), 0.045, bas(ACC2, { transparent: true, opacity: 0.85 }), g, 300);
    const vaz = []; for (let i = 0; i < 26; i++) { const s = glow(i % 2 ? ACC2 : 0xffffff, 0.3, 0); g.add(s); vaz.push(s); }
    const luzLata = glow(ACC2, 0.45, 1), luzLapis = glow(ACC2, 0.4, 1); g.add(luzLata, luzLapis);
    ANIM.push((t, ativo) => {
      const on = ativo === 'raio' || ativo === 'reserva';
      const u = (t * 0.18) % 1;
      luzLata.position.copy(cLata.userData.curva.getPointAt(u)); luzLata.material.opacity = 1;              // na lata a luz passa inteira
      luzLapis.position.copy(cLapis.userData.curva.getPointAt(u)); luzLapis.material.opacity = 1 - 0.85 * u;  // no lápis ela se apaga volta a volta
      vaz.forEach((s, i) => { const f = ((t * 0.8) + hash(i)) % 1, a = hash(i + 7) * 7, y = 1.0 + 1.5 * hash(i + 2), d = 0.3 + f * 0.9;
        s.position.set(1.9 + d * Math.cos(a), y, d * Math.sin(a)); s.material.opacity = (on ? 0.9 : 0.35) * (1 - f); });
      lata.rotation.y = 0.2 * Math.sin(t * 0.3);
    });
    poste(X.raio + 0.3, 2.6, 0.6);
    P.raio = { alvo: V(X.raio + 0.2, 2.1, 0), cam: V(1.5, 2.6, 12) };
    P.reserva = { alvo: V(X.raio - 1.6, 3.0, 0), cam: V(-0.6, 2.4, 7.6) };
  }

  // ---------------------------------------------------------------- caneta de luz vermelha (localizador visual)
  function canetaVFL() {
    const g = new THREE.Group(); g.position.set(X.vfl, 0.45, 0.6); S.add(g);
    const corpo = new THREE.Group(); corpo.position.set(-3.2, 0, 0); g.add(corpo);
    hasteX(-1.6, 1.3, 0, 0, 0.38, std(0x24282f, { roughness: 0.35, metalness: 0.5 }), corpo);
    hasteX(0.4, 0.75, 0, 0, 0.4, std(VERMELHO, { roughness: 0.35 }), corpo);                                  // anel vermelho
    hasteX(1.3, 1.75, 0, 0, 0.26, new THREE.MeshStandardMaterial({ color: 0xd5dae0, metalness: 1, roughness: 0.25 }), corpo);  // bocal universal
    m(RB(0.5, 0.12, 0.32, 0.05), std(0x3a3f48), -0.4, 0.4, 0, corpo);                                          // botão
    const led = glow(VERMELHO, 0.4, 1); led.position.set(-0.9, 0.42, 0); corpo.add(led);
    // cordão amarelo saindo do bocal, com uma dobra fechada (laço) no meio
    const pts = [V(-1.45, 0, 0), V(-0.4, 0, 0.05), V(0.6, 0.02, 0.1), V(1.3, 0.25, 0.1), V(1.55, 0.75, 0.1), V(1.3, 1.15, 0.1), V(0.95, 1.0, 0.1), V(0.9, 0.55, 0.1), V(1.2, 0.12, 0.1), V(2.2, 0.0, 0.05), V(3.5, 0, -0.2), V(5, 0, -0.6)];
    const cordao = tubo(pts, 0.1, std(AMARELO, { roughness: 0.5, emissive: new THREE.Color(VERMELHO), emissiveIntensity: 0 }), g, 200);
    const cur = cordao.userData.curva;
    const laco = []; for (let i = 0; i < 22; i++) { const s = glow(i % 3 ? VERMELHO : 0xff9a7a, 0.55, 0); s.position.copy(cur.getPointAt(0.25 + 0.27 * i / 21)); g.add(s); laco.push(s); }
    const halo = glow(VERMELHO, 2.4, 0); halo.position.set(1.22, 0.62, 0.1); g.add(halo);
    const frente = glow(VERMELHO, 0.4, 0); g.add(frente);
    ANIM.push((t, ativo, lt) => {
      const on = ativo === 'vfl', liga = on ? clamp((lt - 0.4) / 0.3) : 0;
      led.material.opacity = 0.25 + 0.75 * liga * (0.75 + 0.25 * Math.sin(t * 9));
      const chega = on ? clamp((lt - 0.7) / 1.4) : 0;                // a luz percorre o cordão até a dobra
      frente.position.copy(cur.getPointAt(0.02 + 0.25 * chega)); frente.material.opacity = liga * (chega < 1 ? 1 : 0);
      const brilho = on ? clamp((lt - 2.0) / 0.6) : 0, pis = 0.75 + 0.25 * Math.sin(t * 6);
      laco.forEach(s => { s.material.opacity = brilho * pis; }); halo.material.opacity = 0.55 * brilho * pis;
      cordao.material.emissiveIntensity = 0.12 * liga;
    });
    poste(X.vfl - 1.2, 0.6, 0.35);
    P.vfl = { alvo: V(X.vfl - 0.4, 0.2, 0.6), cam: V(0.6, 4.2, 11) };
  }

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['heroi', 'nucleo', 'curva', 'micro', 'raio', 'reserva', 'vfl', 'geral'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    ACC = new THREE.Color(st.theme.accent || '#19c3ff'); ACC2 = new THREE.Color(st.theme.accent2 || '#3dff9a');
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x020306); S.fog = new THREE.Fog(0x020306, 16, 62);
    if (window.THREEX && THREEX.RoomEnvironment) { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new THREEX.RoomEnvironment(R), 0.04).texture; pm.dispose(); }
    S.add(new THREE.HemisphereLight(0xbcd4f0, 0x05070b, 0.55));
    const key = new THREE.SpotLight(0xeaf4ff, 300, 70, 0.9, 0.6); key.position.set(27, 16, 12); key.target.position.set(27, 0, 0); S.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x4aa8ff, 1.4); rim.position.set(27, 6, -12); S.add(rim);
    const frente = new THREE.DirectionalLight(0xffffff, 1.0); frente.position.set(20, 7, 14); S.add(frente);
    C = new THREE.PerspectiveCamera(PORT ? 46 : 34, W / H, 0.03, 220);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.15, W, H);
    mesaOptica(); fibraHeroi(); guiaLuz(); curvaViva(); microCurva(); mandris(); canetaVFL();
    P.geral = { alvo: V(27, 1.2, 0), cam: V(0.01, 17, 24) };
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
    const off = pos.clone().sub(alvo); off.applyAxisAngle(V(0, 1, 0), (atual === 'geral' ? 0.05 : 0.16) * Math.sin(k * Math.PI * 0.8)).multiplyScalar(1 - 0.06 * k);
    C.position.copy(alvo).add(off); C.lookAt(alvo);
    ANIM.forEach(f => f(t, atual, lt));
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };   // para o crivo 3D (câmera e luz)
  window.VIDEO3D.redes05 = M3;
})();
