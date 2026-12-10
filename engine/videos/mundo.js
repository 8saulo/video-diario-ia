/* MUNDO — biblioteca compartilhada das cenas da série "Redes na Prática" (10/12).
   Pedido do usuário: "estudar o que a gente tem de melhor, aplicar e melhorar ainda mais" — os cenários dos #17 a #30
   ficavam soltos num vazio (chão cinza, casa sozinha no campo, poste sem fio). Aqui fica, num lugar só, o melhor dos
   episódios até o #13 e do reel do OTDR:
   - céu em shader (degradê com o brilho do sol e nuvens finas) do reel do OTDR, em três horas: dia, tarde e noite;
   - chão de grama com manchas, ruas de asfalto com faixa, calçada de placas e meio-fio (#06);
   - casas completas (paredes, telhado de telha cerâmica, beiral, janelas com peitoril, porta, muro e portão) do #06,
     com as partes separadas (telhado, laje, parede da frente) para a cena poder abrir a casa em corte só no zoom;
   - prédios com janelas acesas sorteadas por hash, platibanda, caixa-d'água e antena (#13);
   - poste de concreto com textura, cruzeta com isoladores, braço de luz com a lâmpada acesa, suporte da cordoalha;
     e a rede entre os postes: três fios de energia, cordoalha e o cabo óptico preto em catenária (#06 e OTDR);
   - a CTO do #06 (caixa preta aletada, tampa com o triângulo amarelo, adaptadores verdes e a reserva de cabo com fita
     laranja);
   - árvores de copa irregular (OTDR), carros, e o gerador de bairro: ruas em grade, lotes com casas e prédios, árvores,
     carros e postes com fiação, deixando livres os terrenos que a cena usa.
   Tudo é geometria em código (nada de modelo pronto) e nada de sorteio: só hash. Medidas em metros: quem usa escala
   o grupo devolvido. */
(function () {
  'use strict';
  const T = () => window.THREE;
  const V = (x, y, z) => new (T().Vector3)(x, y, z);
  function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function std(c, o) { return new (T().MeshStandardMaterial)(Object.assign({ color: c, roughness: 0.6, metalness: 0 }, o || {})); }
  function bas(c, o) { return new (T().MeshBasicMaterial)(Object.assign({ color: c }, o || {})); }
  function m(geo, mat, x, y, z, pai) { const o = new (T().Mesh)(geo, mat); o.position.set(x || 0, y || 0, z || 0); if (pai) pai.add(o); return o; }
  function grupo(pai) { const g = new (T().Group)(); if (pai) pai.add(g); return g; }
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 2, r) : new (T().BoxGeometry)(w, h, d); }
  function tex(w, h, f, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h);
    const t = new (T().CanvasTexture)(c); t.colorSpace = T().SRGBColorSpace; t.anisotropy = 8;
    if (rep) { t.wrapS = t.wrapT = T().RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    t.needsUpdate = true; return t;
  }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }
  function caten(a, b, flecha, n) { const p = []; n = n || 10; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= flecha * 4 * u * (1 - u); p.push(q); } return p; }
  function tubo(pts, r, mat, seg, pai) { const c = new (T().CatmullRomCurve3)(pts); const o = m(new (T().TubeGeometry)(c, seg || 24, r, 6, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  let GLOW = null;
  function glow(cor, t, op) {
    if (!GLOW) GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const s = new (T().Sprite)(new (T().SpriteMaterial)({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: T().AdditiveBlending, depthWrite: false }));
    s.scale.set(t, t, 1); return s;
  }

  // ---------------------------------------------------------------- texturas (feitas uma vez)
  const TX = {};
  function texturas() {
    if (TX.ok) return TX;
    TX.asfalto = tex(512, 512, (g, w, h) => { g.fillStyle = '#3a3c40'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = hash(i * 3.1) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.1)'; g.fillRect(hash(i) * w, hash(i + 7) * h, 2, 2); }
      g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(hash(i + 40) * w, hash(i + 50) * h, 30 + 40 * hash(i), 10, hash(i + 60) * 3, 0, 7); g.fill(); } });
    TX.calcada = tex(256, 256, (g, w, h) => { g.fillStyle = '#a19b92'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 3;
      for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
      for (let i = 0; i < 2500; i++) { g.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.07)'; g.fillRect(hash(i + 3) * w, hash(i + 5) * h, 2, 2); } });
    TX.grama = tex(512, 512, (g, w, h) => { g.fillStyle = '#4d6a35'; g.fillRect(0, 0, w, h);
      const mancha = (x, y, r, cor) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, cor); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); };
      for (let i = 0; i < 60; i++) mancha(hash(i * 1.7) * w, hash(i * 2.3) * h, 30 + 70 * hash(i * 3.1), hash(i * 4.9) < 0.5 ? 'rgba(110,140,60,.35)' : 'rgba(30,50,20,.35)');
      for (let i = 0; i < 14000; i++) { const k = hash(i * 1.3); g.fillStyle = k > 0.6 ? '#6b8a45' : k > 0.3 ? '#3f5a2b' : '#58773c'; g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2, 3); } });
    TX.telha = tex(256, 256, (g, w, h) => { g.fillStyle = '#9c4a2f'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y + 13, w, 3); for (let x = (y / 16) % 2 ? 0 : 10; x < w; x += 20) { g.fillStyle = hash(x + y) > 0.5 ? 'rgba(255,180,140,.12)' : 'rgba(40,10,0,.12)'; g.fillRect(x, y, 18, 13); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 18, y, 2, 13); } } });
    TX.concreto = tex(128, 512, (g, w, h) => { g.fillStyle = '#9a9790'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = hash(i) < 0.5 ? 'rgba(90,85,78,.18)' : 'rgba(255,255,255,.12)'; g.fillRect(hash(i + 0.2) * w, hash(i + 0.5) * h, 2, 2 + 6 * hash(i + 0.8)); }
      const gr = g.createLinearGradient(0, h, 0, h * 0.82); gr.addColorStop(0, 'rgba(60,50,40,.55)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    TX.reboco = tex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = hash(i * 1.1) > 0.5 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.05)'; g.fillRect(hash(i + 0.3) * w, hash(i + 0.6) * h, 2, 2); } }, [2, 2]);
    TX.ok = true; return TX;
  }
  // janelas de prédio: dia (vidro azulado com reflexo) ou noite (acesas por hash)
  const JAN = {};
  function janelas(noite, k) {
    const ch = (noite ? 'n' : 'd') + k; if (JAN[ch]) return JAN[ch];
    JAN[ch] = tex(128, 256, (g, w, h) => { g.fillStyle = noite ? '#1d2433' : '#c9c4ba'; g.fillRect(0, 0, w, h);
      for (let y = 8; y < h; y += 24) for (let x = 8; x < w; x += 20) { const q = hash(x * 7 + y * 13 + k * 101);
        g.fillStyle = noite ? (q > 0.55 ? (q > 0.85 ? '#cfe6ff' : '#ffd38a') : '#2a3246') : (q > 0.7 ? '#9fc2dc' : '#5f7d96'); g.fillRect(x, y, 12, 15);
        if (!noite) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 4, 15); } } });
    JAN[ch].wrapS = JAN[ch].wrapT = T().RepeatWrapping; return JAN[ch];
  }

  // ---------------------------------------------------------------- céu (shader) e luz
  const HORAS = {
    dia: { zen: [0.16, 0.36, 0.78], meio: [0.42, 0.62, 0.92], hor: [0.86, 0.9, 0.94], brilho: [0.6, 0.55, 0.4], sol: [-0.45, 0.6, 0.65], nuv: [1.0, 1.0, 1.0],
      hemi: [0xbfd8ff, 0x5a6a40, 0.9], dir: [0xfff2dc, 2.6], fog: 0xb8cce0, expo: 1.0 },
    tarde: { zen: [0.05, 0.1, 0.28], meio: [0.32, 0.32, 0.52], hor: [1.2, 0.55, 0.28], brilho: [1.2, 0.5, 0.15], sol: [-0.75, 0.12, -0.6], nuv: [1.3, 0.6, 0.35],
      hemi: [0x9fb4e8, 0x4a3a30, 0.85], dir: [0xffc48a, 2.6], fog: 0x8a7f86, expo: 1.05 },
    noite: { zen: [0.004, 0.012, 0.05], meio: [0.03, 0.05, 0.14], hor: [0.18, 0.16, 0.3], brilho: [0.2, 0.2, 0.35], sol: [0.3, 0.45, -0.8], nuv: [0.1, 0.1, 0.18],
      hemi: [0x5a6ea8, 0x1a1a24, 0.7], dir: [0x9fb4ff, 0.9], fog: 0x141a2c, expo: 1.1 },
  };
  function ceu(hora) {
    const H = HORAS[hora] || HORAS.tarde, v3 = a => new (T().Vector3)(a[0], a[1], a[2]);
    const mat = new (T().ShaderMaterial)({ side: T().BackSide, depthWrite: false, fog: false,
      uniforms: { sol: { value: v3(H.sol).normalize() }, zen: { value: v3(H.zen) }, meio: { value: v3(H.meio) }, hor: { value: v3(H.hor) }, bri: { value: v3(H.brilho) }, nuv: { value: v3(H.nuv) }, noite: { value: hora === 'noite' ? 1 : 0 } },
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 vd; uniform vec3 sol, zen, meio, hor, bri, nuv; uniform float noite;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*ns(p); p *= 2.03; a *= 0.5; } return v; }
        void main(){ vec3 d = normalize(vd); float h = d.y; float s = max(dot(d, sol), 0.0);
          float k = pow(clamp(h, 0.0, 1.0), 0.35);
          vec3 c = mix(hor, meio, smoothstep(0.0, 0.3, k)); c = mix(c, zen, smoothstep(0.3, 1.0, k));
          c += bri * pow(s, 6.0) * (1.0 - smoothstep(0.0, 0.3, h));
          vec2 uv = d.xz / max(h + 0.08, 0.02) * 0.9; float n = fbm(uv * 1.4 + vec2(3.0, 1.0));
          float nu = smoothstep(0.5, 0.8, n) * smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.4, 0.8, h));
          c = mix(c, nuv * (0.55 + 0.45 * pow(s, 2.0)), nu * 0.55);
          if (noite > 0.5) { float e = step(0.9965, h2(floor(d.xz / max(h, 0.05) * 60.0))) * smoothstep(0.1, 0.4, h); c += vec3(e); }
          if (h < 0.0) c = hor * 0.5;
          gl_FragColor = vec4(c, 1.0); }` });
    const o = m(new (T().SphereGeometry)(3000, 48, 24), mat); o.frustumCulled = false; o.renderOrder = -10; o.userData.nome = 'ceu'; return o;
  }
  // luz: hemisfério + sol com sombra centrada em 'alvo' (raio = meia largura da área com sombra)
  function luzes(S, hora, alvo, raio) {
    const H = HORAS[hora] || HORAS.tarde; alvo = alvo || V(0, 0, 0); raio = raio || 30;
    const he = new (T().HemisphereLight)(H.hemi[0], H.hemi[1], H.hemi[2]); S.add(he);
    const sol = new (T().DirectionalLight)(H.dir[0], H.dir[1]); const d = V(H.sol[0], Math.max(0.35, H.sol[1]), H.sol[2]).normalize();
    sol.position.copy(alvo).addScaledVector(d, raio * 2.5); sol.target.position.copy(alvo);
    sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    const sc = sol.shadow.camera; sc.left = -raio; sc.right = raio; sc.top = raio; sc.bottom = -raio; sc.near = 1; sc.far = raio * 6;
    S.add(sol, sol.target);
    const pre = new (T().DirectionalLight)(hora === 'noite' ? 0x6a7fc8 : 0x8fa6ff, hora === 'noite' ? 0.25 : 0.35); pre.position.set(alvo.x + 30, 18, alvo.z + 30); S.add(pre);
    S.fog = new (T().Fog)(H.fog, raio * 2.2, raio * 7);
    return { sol, hemi: he, H };
  }

  // ---------------------------------------------------------------- chão, ruas, calçadas
  function chao(tam) {
    const X = texturas(); tam = tam || 400; const t = X.grama.clone(); t.needsUpdate = true; t.repeat.set(tam / 8, tam / 8);
    const o = m(new (T().PlaneGeometry)(tam, tam), std(0xffffff, { map: t, roughness: 1 }), 0, -0.02, 0); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; o.userData.nome = 'chao'; return o;
  }
  // rua reta: centro (x, z), comprimento, largura do asfalto; eixo 'x' (corre em x) ou 'z'; calçada de 2,2 m dos dois lados
  function rua(x, z, comp, larg, eixo, op) {
    op = op || {}; const X = texturas(); larg = larg || 7; const g = grupo(); g.position.set(x, 0, z); if (eixo === 'z') g.rotation.y = Math.PI / 2;
    const ta = X.asfalto.clone(); ta.needsUpdate = true; ta.repeat.set(comp / 10, larg / 10);
    const a = m(new (T().PlaneGeometry)(comp, larg), std(0xffffff, { map: ta, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0, 0.01, 0, g); a.rotation.x = -Math.PI / 2; a.receiveShadow = true;
    if (op.faixa !== false) { const fm = bas(0xe8c23a, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); for (let p = -comp / 2 + 2; p < comp / 2 - 2; p += 6) { const f = m(new (T().PlaneGeometry)(2.6, 0.14), fm, p + 1.3, 0.012, 0, g); f.rotation.x = -Math.PI / 2; } }
    if (op.calcada !== false) {
      const tc = X.calcada.clone(); tc.needsUpdate = true; tc.repeat.set(comp / 2.2, 1);
      // calçada começa atrás do meio-fio (antes os dois dividiam a face do lado da rua e piscavam)
      [-1, 1].forEach(sd => { const c = m(new (T().BoxGeometry)(comp, 0.16, 2.06), std(0xffffff, { map: tc, roughness: 0.95 }), 0, 0.08, sd * (larg / 2 + 0.14 + 1.03), g); c.receiveShadow = true;
        m(new (T().BoxGeometry)(comp - 0.004, 0.18, 0.14), std(0xc9c4ba, { roughness: 0.8 }), 0, 0.09, sd * (larg / 2 + 0.07), g); });
    }
    g.userData = { nome: 'rua', larg, comp }; return g;
  }

  // ---------------------------------------------------------------- casas
  const PAREDES = [0xe9d8b4, 0xc9dccf, 0xe7c6b0, 0xd7d2e6, 0xf0e6cf, 0xb9cfe0, 0xe5b98f, 0xd9e2c3];
  function telhado(pai, w, d, h, y0, mat) {
    const sh = new (T().Shape)(); sh.moveTo(-d / 2 - 0.45, 0); sh.lineTo(0, h); sh.lineTo(d / 2 + 0.45, 0); sh.lineTo(-d / 2 - 0.45, 0);
    const geo = new (T().ExtrudeGeometry)(sh, { depth: w + 0.7, bevelEnabled: false }); geo.translate(0, 0, -(w + 0.7) / 2); geo.rotateY(Math.PI / 2);
    const o = m(geo, mat, 0, y0, 0, pai); o.castShadow = true; return o;
  }
  function janela(pai, x, y, z, w, h, rotY, acesa) {
    const g = grupo(pai); g.position.set(x, y, z); g.rotation.y = rotY || 0;
    m(new (T().BoxGeometry)(w + 0.16, h + 0.16, 0.08), std(0xf2f0ea, { roughness: 0.5 }), 0, 0, 0.02, g);
    m(new (T().PlaneGeometry)(w, h), std(acesa ? 0xffd9a0 : 0x2a3a4e, { emissive: acesa ? 0xffb860 : 0x000000, emissiveIntensity: acesa ? 0.9 : 0, roughness: 0.1, metalness: 0.3 }), 0, 0, 0.065, g);
    m(new (T().BoxGeometry)(0.05, h, 0.05), std(0xf2f0ea), 0, 0, 0.08, g);
    m(new (T().BoxGeometry)(w + 0.3, 0.06, 0.18), std(0xd8d4cc), 0, -h / 2 - 0.1, 0.06, g);
    return g;
  }
  /* casa completa, frente para +z, centro do térreo na origem. op: { w, d, h (pé-direito), andares (1|2), cor, seed,
     acesa, muro (true), lote (profundidade da frente até o muro), corte (false) }.
     userData.partes: { telhado, laje, frente, paredes, muro } — a cena esconde telhado/laje/frente para abrir em corte. */
  function casa(op) {
    op = op || {}; const X = texturas(), k = op.seed || 1;
    const w = op.w || (7 + hash(k) * 3), d = op.d || (7.5 + hash(k + 1) * 2), pd = op.h || 2.9, and = op.andares || (hash(k + 2) > 0.8 ? 2 : 1), h = pd * and;
    const g = grupo(); g.userData.nome = 'casa';
    const cor = op.cor != null ? op.cor : PAREDES[Math.floor(hash(k + 3) * PAREDES.length)];
    const pm = std(cor, { map: X.reboco, roughness: 0.92 }), E = 0.15;
    const P = { paredes: [], frente: [], telhado: null, laje: null, muro: null };
    const par = (x, z, ww, dd, lista) => { const o = m(new (T().BoxGeometry)(ww, h, dd), pm, x, h / 2, z, g); o.castShadow = true; o.receiveShadow = true; (lista || P.paredes).push(o); return o; };
    // laterais entre a frente e o fundo (inteiras, as quinas dividiam faces com elas e piscavam no CRIVO 3D)
    par(-w / 2 + E / 2, 0, E, d - 2 * E); par(w / 2 - E / 2, 0, E, d - 2 * E); par(0, -d / 2 + E / 2, w, E);
    // frente: com o vão da porta (x = +w*0.22) e o da janela (x = -w*0.22)
    const fz = d / 2 - E / 2, px = w * 0.22, jx = -w * 0.22;
    const fr = (x0, x1, y0, y1) => { if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return; const o = m(new (T().BoxGeometry)(x1 - x0, y1 - y0, E), pm, (x0 + x1) / 2, (y0 + y1) / 2, fz, g); o.castShadow = true; o.receiveShadow = true; P.frente.push(o); };
    fr(-w / 2, jx - 0.7, 0, h); fr(jx + 0.7, px - 0.55, 0, h); fr(px + 0.55, w / 2, 0, h);
    fr(jx - 0.7, jx + 0.7, 0, 0.95); fr(jx - 0.7, jx + 0.7, 2.15, h); fr(px - 0.55, px + 0.55, 2.15, h);
    const jf = janela(g, jx, 1.55, d / 2, 1.3, 1.1, 0, op.acesa != null ? op.acesa : hash(k + 4) > 0.45); P.frente.push(jf);
    const porta = m(new (T().BoxGeometry)(1.0, 2.1, 0.06), std(0x6b4a33, { roughness: 0.6 }), px, 1.05, d / 2 - 0.02, g); P.frente.push(porta); P.porta = porta;
    m(new (T().SphereGeometry)(0.035, 8, 6), std(0xd8c070, { metalness: 0.8, roughness: 0.3 }), px + 0.38, 1.05, d / 2 + 0.03, porta.parent);
    if (and > 1) { P.frente.push(janela(g, jx, pd + 1.4, d / 2, 1.3, 1.0, 0, hash(k + 5) > 0.5)); P.frente.push(janela(g, px, pd + 1.4, d / 2, 1.3, 1.0, 0, false)); }
    janela(g, w / 2, 1.55, -d * 0.15, 1.1, 1.0, Math.PI / 2, hash(k + 6) > 0.6); janela(g, -w / 2, 1.55, -d * 0.15, 1.1, 1.0, -Math.PI / 2, false);
    m(new (T().BoxGeometry)(w + 0.16, 0.35, d + 0.16), std(0x6b6660, { roughness: 1 }), 0, 0.17, 0, g);   // rodapé (8 cm para fora: rente, piscava na maquete)
    P.laje = m(new (T().BoxGeometry)(w, 0.12, d), std(0xe9e4da, { roughness: 1 }), 0, h + 0.06, 0, g); P.laje.castShadow = true;
    P.telhado = telhado(g, w, d, 1.5, h + 0.12, std(0xffffff, { map: X.telha, roughness: 0.8 }));
    // calçada da casa até o portão e o muro com portão
    const lote = op.lote == null ? 2.2 : op.lote;
    if (op.muro !== false && lote > 0.6) {
      const mz = d / 2 + lote, mur = grupo(g); P.muro = mur; const mm = std(0xd9d4c9, { map: X.reboco, roughness: 0.95 });
      const L = op.loteW || w + 2;
      m(new (T().BoxGeometry)(L / 2 + px - 1.15 + 0.0, 1.6, 0.16), mm, (-L / 2 + px - 1.15) / 2, 0.8, mz, mur).castShadow = true;
      m(new (T().BoxGeometry)(L / 2 - px - 1.15, 1.6, 0.16), mm, (L / 2 + px + 1.15) / 2, 0.8, mz, mur).castShadow = true;
      const ferro = std(0x2a2c30, { metalness: 0.6, roughness: 0.4 }), por = grupo(mur); por.position.set(px, 0, mz);
      for (let i = 0; i < 9; i++) m(new (T().BoxGeometry)(0.035, 1.6, 0.035), ferro, -0.95 + i * 0.24, 0.85, 0, por);
      [0.1, 1.55].forEach(yy => m(new (T().BoxGeometry)(2.1, 0.06, 0.05), ferro, 0, yy, 0, por));
      [-1, 1].forEach(sd => m(new (T().BoxGeometry)(0.16, 1.6, d + lote), mm, sd * L / 2, 0.8, lote / 2, mur));
      const pis = m(new (T().PlaneGeometry)(1.2, lote), std(0xb0a898, { roughness: 0.95 }), px, 0.02, d / 2 + lote / 2, g); pis.rotation.x = -Math.PI / 2; pis.receiveShadow = true;
    }
    g.userData.partes = P; g.userData.dim = { w, d, h };
    sombra(g, true); return g;
  }
  // abre/fecha a casa em corte: k = 0 fechada (inteira), 1 aberta (sem telhado, laje e frente)
  function corte(casaG, k) {
    const P = casaG.userData.partes, fechado = k < 0.5;
    P.telhado.visible = fechado; P.laje.visible = fechado; P.frente.forEach(o => { o.visible = fechado; });
  }

  /* casca: a casa INTEIRA por fora em volta de uma planta que a cena já tem por dentro (paredes externas na altura toda,
     com vãos de porta e janelas, laje, telhado de telha). op: { x0, x1, z0, z1, h (2,8), base (y do piso), cor,
     porta: [x, largura] na frente (+z), janelas: { frente: [[x, larg]], fundo: [[x, larg]], esq: [[z, larg]], dir: [[z, larg]] },
     acesa }. userData.partes: { telhado, laje, paredes } — a cena esconde para abrir em corte. */
  function casca(op) {
    const X = texturas(), g = grupo(); g.userData.nome = 'casca';
    const x0 = op.x0, x1 = op.x1, z0 = op.z0, z1 = op.z1, h = op.h || 2.8, y0 = op.base || 0, E = 0.14;
    const pm = std(op.cor || 0xe9d8b4, { map: X.reboco, roughness: 0.92 });
    const P = { paredes: [], janelas: [], telhado: null, laje: null }; const pg = grupo(g); P.paredesG = pg;
    // parede com vãos ao longo de um eixo: [a, b] comprimento, vaos [[c, larg, y0, y1]]
    function parede(eixo, fixo, a, b, vaos, rot) {
      const cortes = [a]; const vs = (vaos || []).slice().sort((p, q) => p[0] - q[0]);
      const peca = (u0, u1, v0, v1) => { if (u1 - u0 < 0.02 || v1 - v0 < 0.02) return; const L = u1 - u0, c = (u0 + u1) / 2;
        const o = eixo === 'x' ? m(new (T().BoxGeometry)(L, v1 - v0, E), pm, c, (v0 + v1) / 2, fixo, pg) : m(new (T().BoxGeometry)(E, v1 - v0, L), pm, fixo, (v0 + v1) / 2, c, pg);
        o.castShadow = true; o.receiveShadow = true; P.paredes.push(o); };
      let u = a;
      vs.forEach(([c, w, v0, v1]) => { peca(u, c - w / 2, 0, h); peca(c - w / 2, c + w / 2, 0, v0); peca(c - w / 2, c + w / 2, v1, h); u = c + w / 2; });
      peca(u, b, 0, h);
      vs.forEach(([c, w, v0, v1, tipo]) => { if (tipo === 'porta') return; const j = janela(pg, eixo === 'x' ? c : fixo, (v0 + v1) / 2, eixo === 'x' ? fixo : c, w - 0.1, v1 - v0 - 0.1, rot, !!op.acesa); P.janelas.push(j); P.paredes.push(j); });
    }
    pg.position.y = y0; const J = op.janelas || {};
    const vf = (J.frente || []).map(([c, w]) => [c, w, 0.95, 2.1]); if (op.porta) vf.push([op.porta[0], op.porta[1], -1, 2.15, 'porta']);
    parede('x', z1 - E / 2, x0, x1, vf, 0);
    parede('x', z0 + E / 2, x0, x1, (J.fundo || []).map(([c, w]) => [c, w, 0.95, 2.1]), Math.PI);
    parede('z', x0 + E / 2, z0 + E, z1 - E, (J.esq || []).map(([c, w]) => [c, w, 0.95, 2.1]), -Math.PI / 2);
    parede('z', x1 - E / 2, z0 + E, z1 - E, (J.dir || []).map(([c, w]) => [c, w, 0.95, 2.1]), Math.PI / 2);
    if (op.porta) { const pt = m(new (T().BoxGeometry)(op.porta[1] - 0.06, 2.1, 0.05), std(0x6b4a33, { roughness: 0.6 }), op.porta[0], 1.05, z1 - 0.03, pg); P.paredes.push(pt); P.porta = pt;
      m(new (T().SphereGeometry)(0.035, 8, 6), std(0xd8c070, { metalness: 0.8, roughness: 0.3 }), op.porta[1] / 2 - 0.15, 0, 0.04, pt); }
    m(new (T().BoxGeometry)(x1 - x0 + 0.06, 0.3, z1 - z0 + 0.06), std(0x6b6660, { roughness: 1 }), (x0 + x1) / 2, y0 + 0.15, (z0 + z1) / 2, g);
    P.laje = m(new (T().BoxGeometry)(x1 - x0, 0.12, z1 - z0), std(0xe9e4da, { roughness: 1 }), (x0 + x1) / 2, y0 + h + 0.06, (z0 + z1) / 2, g); P.laje.castShadow = true;
    P.telhado = telhado(g, x1 - x0, z1 - z0, Math.min(1.6, (z1 - z0) * 0.3), y0 + h + 0.12, std(0xffffff, { map: X.telha, roughness: 0.8 }));
    P.telhado.position.x = (x0 + x1) / 2; P.telhado.position.z = (z0 + z1) / 2;
    g.userData.partes = P; return g;
  }
  // abre a casca em u (0 = fechada, 1 = aberta): o telhado e a laje sobem e somem, depois as paredes descem até o piso
  function abre(cas, u) {
    const P = cas.userData.partes; u = Math.max(0, Math.min(1, u));
    if (P.telhado.userData.y0 == null) { P.telhado.userData.y0 = P.telhado.position.y; P.laje.userData.y0 = P.laje.position.y; }
    const a = Math.min(1, u / 0.55), b = Math.max(0, (u - 0.45) / 0.55), ea = a * a * (3 - 2 * a), eb = b * b * (3 - 2 * b);
    P.telhado.position.y = P.telhado.userData.y0 + ea * 4; P.laje.position.y = P.laje.userData.y0 + ea * 4;
    P.telhado.visible = P.laje.visible = a < 0.98;
    P.paredesG.scale.y = Math.max(0.001, 1 - eb); P.paredesG.visible = b < 0.99;
  }

  // ---------------------------------------------------------------- prédios
  function predio(op) {
    op = op || {}; const k = op.seed || 1, w = op.w || (10 + hash(k) * 8), d = op.d || (10 + hash(k + 1) * 8), h = op.h || (12 + hash(k + 2) * 30);
    const g = grupo(); g.userData.nome = 'predio';
    const jt = janelas(!!op.noite, k % 5).clone(); jt.needsUpdate = true; jt.repeat.set(Math.max(1, Math.round(w / 3.2)), Math.max(1, Math.round(h / 6)));
    const cor = [0xd8d2c8, 0xc8ccd2, 0xe0d6c4, 0xb8c2cc, 0xd2c8bc][Math.floor(hash(k + 3) * 5)];
    const mat = std(cor, { map: jt, roughness: 0.75, emissive: op.noite ? 0xffffff : 0x000000, emissiveMap: op.noite ? jt : null, emissiveIntensity: op.noite ? 0.7 : 0 });
    const b = m(new (T().BoxGeometry)(w, h, d), mat, 0, h / 2, 0, g); b.castShadow = true; b.receiveShadow = true;
    m(new (T().BoxGeometry)(w + 0.3, 0.6, d + 0.3), std(0x8a8680, { roughness: 0.9 }), 0, h + 0.3, 0, g);   // platibanda
    m(new (T().BoxGeometry)(w * 0.25, 1.8, d * 0.25), std(0xb8b2a8, { roughness: 0.9 }), w * 0.2, h + 1.2, -d * 0.15, g);   // caixa-d'água
    if (hash(k + 4) > 0.6) { m(new (T().CylinderGeometry)(0.05, 0.08, 5, 6), std(0x9aa0a8, { metalness: 0.6 }), -w * 0.3, h + 2.8, d * 0.2, g); const l = glow(0xff4a3a, 1.2, 0.9); l.position.set(-w * 0.3, h + 5.3, d * 0.2); g.add(l); }
    m(new (T().BoxGeometry)(w + 0.4, 3.2, d + 0.4), std(0x6a6660, { roughness: 0.6 }), 0, 1.6, 0, g);   // térreo/loja
    g.userData.dim = { w, d, h }; return g;
  }

  // ---------------------------------------------------------------- árvore, carro
  let COPA = null;
  function arvore(s, k) {
    s = s || 1; k = k || 1; const g = grupo(); g.userData.nome = 'arvore';
    if (!COPA) { COPA = new (T().SphereGeometry)(1, 14, 10); const p = COPA.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 0.86 + 0.16 * Math.sin(3.1 * x + 1.3) * Math.sin(2.7 * y + 0.4) * Math.sin(3.3 * z + 2.1); p.setXYZ(i, x * q, y * q, z * q); } COPA.computeVertexNormals(); }
    m(new (T().CylinderGeometry)(0.12 * s, 0.2 * s, 2.4 * s, 8), std(0x5a4030, { roughness: 1 }), 0, 1.2 * s, 0, g);
    const cores = [0x3f6b30, 0x4f7d3a, 0x355e2a];
    for (let i = 0; i < 5; i++) { const r = (0.9 + 0.5 * hash(k * 7 + i)) * s; const f = m(COPA, std(cores[i % 3], { roughness: 0.95 }), (hash(k + i) - 0.5) * 1.6 * s, (2.6 + hash(k * 3 + i) * 1.3) * s, (hash(k * 5 + i) - 0.5) * 1.6 * s, g); f.scale.set(r, r * 0.85, r); f.rotation.y = i; }
    return sombra(g);
  }
  function carro(cor, k) {
    const g = grupo(); g.userData.nome = 'carro'; k = k || 1;
    cor = cor || [0xc0392b, 0x2f6fb0, 0xe8e8e8, 0x2a2c30, 0x8a8f96, 0xe0a030][Math.floor(hash(k) * 6)];
    const lat = std(cor, { roughness: 0.3, metalness: 0.5 });
    m(RB(4.1, 0.7, 1.75, 0.2), lat, 0, 0.62, 0, g); m(RB(2.2, 0.62, 1.6, 0.2), lat, -0.2, 1.22, 0, g);
    const vid = std(0x1b2430, { roughness: 0.1, metalness: 0.6 });
    m(new (T().BoxGeometry)(2.0, 0.5, 1.62), vid, -0.2, 1.22, 0, g);
    [[-1.3, 0.82], [-1.3, -0.82], [1.3, 0.82], [1.3, -0.82]].forEach(([x, z]) => { const r = m(new (T().CylinderGeometry)(0.34, 0.34, 0.24, 18), std(0x151515, { roughness: 0.8 }), x, 0.34, z, g); r.rotation.x = Math.PI / 2; });
    [0.55, -0.55].forEach(z => { m(new (T().BoxGeometry)(0.05, 0.14, 0.32), bas(0xfff2c8), 2.06, 0.72, z, g); m(new (T().BoxGeometry)(0.05, 0.14, 0.32), bas(0xd02020), -2.06, 0.72, z, g); });
    return sombra(g);
  }

  // ---------------------------------------------------------------- poste de concreto e a rede
  // poste com a base na origem; a cruzeta corre em z (perpendicular à rua, que corre em x). userData: alturas
  const ALT = { energia: 9.45, cordoalha: 7.0, fibra: 6.85, luz: 8.2 };
  function poste(op) {
    op = op || {}; const X = texturas(), g = grupo(); g.userData.nome = 'poste';
    const ha = m(new (T().CylinderGeometry)(0.12, 0.2, 10, 14), std(0xffffff, { map: X.concreto, roughness: 0.9 }), 0, 5, 0, g); ha.castShadow = true; ha.receiveShadow = true;
    m(new (T().BoxGeometry)(0.12, 0.12, 2.2), std(0x7d7a74, { roughness: 0.7 }), 0, 9.3, 0, g);
    [-0.9, 0, 0.9].forEach(cz => m(new (T().CylinderGeometry)(0.05, 0.07, 0.18, 10), std(0x6f8f7a, { roughness: 0.25 }), 0, 9.45, cz, g));
    const ab = m(new (T().CylinderGeometry)(0.165, 0.165, 0.08, 16), std(0x55585c, { metalness: 0.8, roughness: 0.4 }), 0, ALT.cordoalha, 0, g);
    m(new (T().BoxGeometry)(0.06, 0.05, 0.26), std(0x55585c, { metalness: 0.8, roughness: 0.4 }), 0, ALT.cordoalha - 0.02, 0.24, g);
    if (op.luz !== false) {
      const br = m(new (T().CylinderGeometry)(0.035, 0.035, 1.6, 8), std(0x5c5f63, { metalness: 0.5 }), 0, ALT.luz, 0.75 * (op.ladoLuz || 1), g); br.rotation.x = (Math.PI / 2 - 0.2) * (op.ladoLuz || 1);
      m(RB(0.25, 0.12, 0.5, 0.05), std(0x4a4d52, { metalness: 0.4, emissive: 0xffc27a, emissiveIntensity: op.acesa ? 0.6 : 0 }), 0, ALT.luz + 0.15, 1.5 * (op.ladoLuz || 1), g);
      if (op.acesa) { const l = glow(0xffd08a, 1.8, 0.8); l.position.set(0, ALT.luz + 0.05, 1.5 * (op.ladoLuz || 1)); g.add(l); }
    }
    sombra(g); g.userData.alt = ALT; return g;
  }
  /* rede entre postes: bases (Vector3, no chão) em ordem; desenha 3 fios de energia, a cordoalha e o cabo óptico
     (op.fibra: cor/raio), em catenária. op.lado: deslocamento da fibra para fora do poste (padrão 0,26 em z local). */
  function rede(bases, op) {
    op = op || {}; const g = grupo(); g.userData.nome = 'rede';
    const fio = std(0x3a3a3a, { metalness: 0.6, roughness: 0.5 }), cord = std(0x55585c, { metalness: 0.6 }), cabo = std(op.corFibra || 0x15171a, { roughness: 0.55 });
    for (let i = 0; i < bases.length - 1; i++) {
      const a = bases[i], b = bases[i + 1], dir = b.clone().sub(a); dir.y = 0; const L = dir.length(); dir.normalize(); const n = V(-dir.z, 0, dir.x);
      const off = (p, y, o) => p.clone().addScaledVector(n, o).setY(y);
      const fl = Math.min(0.6, 0.012 * L + 0.1);
      if (op.energia !== false) [-0.9, 0, 0.9].forEach(o => tubo(caten(off(a, ALT.energia + 0.07, o), off(b, ALT.energia + 0.07, o), fl * 1.3, 10), 0.012, fio, 12, g));
      if (op.cordoalha !== false) tubo(caten(off(a, ALT.cordoalha, 0.26), off(b, ALT.cordoalha, 0.26), fl, 10), 0.012, cord, 12, g);
      if (op.fibra !== false) { const fb = tubo(caten(off(a, ALT.fibra, 0.3), off(b, ALT.fibra, 0.3), fl * 1.05, 12), op.raioFibra || 0.03, cabo, 16, g); fb.userData.fibra = true; }
    }
    sombra(g); return g;
  }
  // CTO do #06 (frente para +z). op.aberta: tampa aberta mostrando os adaptadores verdes e o splitter
  function cto(op) {
    op = op || {}; const g = grupo(); g.userData.nome = 'cto';
    const preto = std(0x1f2226, { roughness: 0.55 });
    m(RB(0.44, 0.58, 0.16, 0.03), preto, 0, 0, 0, g);
    for (let i = 0; i < 9; i++) m(new (T().BoxGeometry)(0.02, 0.03, 0.17), preto, 0.23, -0.24 + i * 0.06, 0, g);
    const tampa = grupo(g); tampa.position.set(-0.22, 0, 0.085); tampa.rotation.y = op.aberta ? -1.9 : 0;
    m(RB(0.44, 0.58, 0.035, 0.02), std(0x24272c, { roughness: 0.5 }), 0.22, 0, 0, tampa);
    const tri = m(new (T().CircleGeometry)(0.03, 3), bas(0xf2c230), 0.22, 0.12, 0.019, tampa); tri.rotation.z = Math.PI / 2;
    const dentro = grupo(g); dentro.position.set(0, 0.02, 0.07);
    m(new (T().BoxGeometry)(0.36, 0.12, 0.02), std(0xd8dce2, { roughness: 0.5 }), 0, -0.16, -0.02, dentro);   // splitter
    const portas = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) portas.push(m(RB(0.04, 0.05, 0.03, 0.006), std(0x2fb34a, { roughness: 0.35 }), -0.15 + i * 0.043, 0.1 - r * 0.12, 0, dentro));
    m(new (T().TorusGeometry)(0.5, 0.05, 10, 40), std(0x15171a, { roughness: 0.6 }), 0, -0.05, -0.04, g);   // reserva de cabo
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const f = m(new (T().BoxGeometry)(0.06, 0.13, 0.13), std(0xff7a1a, { roughness: 0.6 }), Math.cos(a) * 0.5, -0.05 + Math.sin(a) * 0.5, -0.04, g); f.rotation.z = a; }
    g.userData.tampa = tampa; g.userData.portas = portas; sombra(g); return g;
  }

  // ---------------------------------------------------------------- bairro em grade
  /* op: { x0, x1, z0, z1 (área), quadra (lado da quadra, m), rua (largura do asfalto), livres: [[x0,z0,x1,z1]] (terrenos
     da cena, sem casa), ladoPoste (+1/−1: lado da rua com os postes), postesOff (desloca os postes em x), seed, noite, predios (fração), postes (true), carros (true), centro: [x,z,raio] (prédios
     altos perto do centro), ruasExtra (false) }.  As ruas correm nas linhas x = x0 + i*passo e z = z0 + j*passo. */
  function bairro(op) {
    op = op || {}; const g = grupo(); g.userData.nome = 'bairro';
    const q = op.quadra || 40, R = op.rua || 7, passo = q + R + 4.4, k0 = op.seed || 7;
    const x0 = op.x0 == null ? -100 : op.x0, x1 = op.x1 == null ? 100 : op.x1, z0 = op.z0 == null ? -100 : op.z0, z1 = op.z1 == null ? 100 : op.z1;
    const livres = op.livres || [];
    const livre = (x, z, r) => livres.some(([a, b, c, d]) => x + r > a && x - r < c && z + r > b && z - r < d);
    const xs = [], zs = []; for (let x = x0; x <= x1 + 0.01; x += passo) xs.push(x); for (let z = z0; z <= z1 + 0.01; z += passo) zs.push(z);
    const W = x1 - x0 + passo, D = z1 - z0 + passo, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (op.ruas !== false) { xs.forEach(x => g.add(rua(x, cz, D, R, 'z', { faixa: true }))); zs.forEach(z => g.add(rua(cx, z, W, R, 'x', { faixa: true }))); }
    // cruzamentos: um quadrado de asfalto sobre as calçadas
    const X = texturas();
    xs.forEach(x => zs.forEach(z => { const c = m(new (T().PlaneGeometry)(R + 4.6, R + 4.6), std(0xffffff, { map: X.asfalto, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), x, 0.17, z, g); c.rotation.x = -Math.PI / 2; }));
    let k = k0; const postesBase = [];
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const bx0 = xs[i] + R / 2 + 2.2, bx1 = xs[i + 1] - R / 2 - 2.2, bz0 = zs[j] + R / 2 + 2.2, bz1 = zs[j + 1] - R / 2 - 2.2;
      const mx = (bx0 + bx1) / 2, mz = (bz0 + bz1) / 2;
      const perto = op.centro ? Math.hypot(mx - op.centro[0], mz - op.centro[1]) < op.centro[2] : false;
      if (perto || hash(k * 1.3 + i * 7 + j * 13) < (op.predios || 0)) {   // quadra de prédios
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const px = bx0 + (a + 0.5) * (bx1 - bx0) / 2, pz = bz0 + (b + 0.5) * (bz1 - bz0) / 2, r = (bx1 - bx0) / 4;
          if (livre(px, pz, r)) continue; const h = perto ? 25 + hash(k + a * 3 + b) * 45 : 12 + hash(k + a * 3 + b) * 22;
          const p = predio({ w: (bx1 - bx0) / 2 - 2, d: (bz1 - bz0) / 2 - 2, h, seed: k++, noite: op.noite }); p.position.set(px, 0.16, pz); g.add(p); }
        continue;
      }
      // quadra de casas: duas fileiras, frente para as ruas de z (cima e baixo)
      const n = Math.max(2, Math.floor((bx1 - bx0) / 9.6)), lw = (bx1 - bx0) / n;
      for (let a = 0; a < n; a++) [-1, 1].forEach(lado => {
        const px = bx0 + (a + 0.5) * lw, d = 8, lote = 2.4, pz = lado < 0 ? bz0 + lote + d / 2 : bz1 - lote - d / 2;
        if (livre(px, pz, lw / 2)) return;
        const c = casa({ w: lw - 2.4, d, seed: k++ * 11, loteW: lw - 0.2, lote, acesa: op.noite ? hash(k) > 0.35 : hash(k) > 0.75 });
        c.position.set(px, 0.16, pz); c.rotation.y = lado < 0 ? Math.PI : 0; g.add(c);
        if (hash(k * 3) > 0.55) { const t = arvore(0.9 + hash(k) * 0.4, k); t.position.set(px + lw * 0.42, 0.16, lado < 0 ? bz0 - 1.0 : bz1 + 1.0); g.add(t); }
      });
      if (op.carros !== false) for (let c = 0; c < 2; c++) if (hash(k * 5 + c) > 0.45) { const ca = carro(null, k * 3 + c); const xx = bx0 + hash(k + c * 9) * (bx1 - bx0); if (livre(xx, bz1 + 3, 3)) continue; ca.position.set(xx, 0.02, zs[j + 1] - R / 2 + 1.2); g.add(ca); }
    }
    if (op.postes !== false) zs.forEach((z, j) => { const lado = op.ladoPoste || (j % 2 ? 1 : -1), pz = z + lado * (R / 2 + 0.6), bases = [];
      for (let x = x0 + R + (op.postesOff || 0); x <= x1 + passo - R; x += 30) { if (livre(x, pz, 1)) { if (bases.length > 1) g.add(rede(bases)); bases.length = 0; continue; }
        const p = poste({ acesa: op.noite, ladoLuz: -lado }); p.position.set(x, 0.16, pz); g.add(p); bases.push(V(x, 0, pz)); postesBase.push(V(x, 0, pz)); }
      if (bases.length > 1) g.add(rede(bases)); });
    g.userData.postes = postesBase; g.userData.ruasX = xs; g.userData.ruasZ = zs; g.userData.passo = passo;
    return g;
  }

  window.MUNDO = { V, hash, std, bas, tex, glow, caten, tubo, sombra, texturas, janelas, ceu, luzes, chao, rua, casa, corte, casca, abre, telhado, janela, predio, arvore, carro, poste, rede, cto, bairro, ALT, HORAS };
})();
