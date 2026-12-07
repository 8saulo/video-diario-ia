/* Reel de TESTE sobre OTDR (07/12, versão 4, 30 s) — fora da série: chamada para quem ainda não segue.
   A v3 era aula (69 s, tabelas, plano parado). A v4 segue o roteiro de 30 s aprovado:
   gancho  — close no vão: o galho do eucalipto desce SOB a rede elétrica, encosta no cabo, o cabo verga e estala; a ponta
             exposta (capa cortada, kevlar, fibras de vidro) brilha com a luz escapando; recua e mostra os 75 postes;
   start   — OTDR de campo azul EM CIMA de uma mesa de alumínio: o START afunda, o traço corre e a tela crava 1.500,0 m,
             com a tabela de eventos (distância, perda, tipo);
   mapa    — o pulso corre no cabo e a faixa do traço anda junto (cada ponto do gráfico = o pulso no cabo); no rompimento
             o gráfico despenca: QUEBROU;
   conta   — 15 µs, ÷ 2, = 1,5 km, um número por vez;
   macete  — desconta descida e sobras (as bobinas acendem); o drone corre os postes com placas "POSTE N · distância até
             o rompimento" e trava no 37 (5 m); fecha na ponta exposta;
   final   — escada encostada no poste 37, cones e capacete.
   Escala real (1 unidade = 1 m, postes a cada 40 m). Fibra até o rompimento = 1.500 m = 15 m de descida + 1.445 m de rota
   + 2 sobras de 20 m. Nada encosta ou atravessa: cabo e abraçadeiras por fora do poste, OTDR assentado no tampo pela
   caixa do próprio modelo, galho abaixo dos fios. Tudo é função do tempo t: nada de sorteio aleatório, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW;
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const ease = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  const suave = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7, metalness: 0, envMapIntensity: ENV_K }, o || {}));
  const ENV_K = 0.3;   // o ambiente é uma sala clara: forte demais lava a cena da hora azul
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  const aditivo = (c, op) => bas(c, { transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false });
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || S).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f, rep) { const k = canvasTex(w, h); f(k.g, w, h); if (rep) { k.t.wrapS = k.t.wrapT = THREE.RepeatWrapping; k.t.repeat.set(rep[0], rep[1]); } k.t.needsUpdate = true; return k.t; }
  function tubo(pts, r, mat, seg, pai) { const c = new THREE.CatmullRomCurve3(pts); const o = m(new THREE.TubeGeometry(c, seg || 48, r, 8, false), mat, 0, 0, 0, pai); o.userData.curva = c; return o; }
  function caten(a, b, flecha, n) { const p = []; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= flecha * 4 * u * (1 - u); p.push(q); } return p; }
  function sombra(o, recebe) { o.traverse(k => { if (k.isMesh) { k.castShadow = true; if (recebe) k.receiveShadow = true; } }); return o; }

  // instante (s, dentro da cena) em que a narração diz a palavra; sem legenda com tempo, estima pela posição no texto
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  function quando(seg, chave) {
    if (!seg) return 0;
    const t0 = seg.start, t1 = seg.start + seg.dur, k = norm(chave);
    for (const c of (ST.captions || [])) for (const w of (c.words || [])) if (w.s >= t0 - 0.05 && w.s < t1 && norm(w.w) === k) return Math.max(0, w.s - t0);
    const tx = ' ' + String(seg.text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ') + ' ', i = tx.indexOf(' ' + k + ' ');
    return i < 0 ? seg.dur * 0.5 : seg.dur * i / Math.max(1, tx.length);
  }

  // ---------------------------------------------------------------- medidas (metros)
  const VAO = 40, N_POSTES = 46, POSTE_Z = -5.2, FIBRA_Y = 6.2, REDE_Y = 9.75;
  const DESCIDA = 15, SOBRA = 20, POSTES_SOBRA = [8, 22];          // reserva técnica de 20 m no 9º e no 23º poste
  const X_ROMPE = 1445, P_ROMPE = 36;                               // logo depois do 37º poste (índice 36, x = 1440)
  const EV = { A: 555, B: 1015, C: 1500 };                           // metros de FIBRA: conector (CEO), emenda/curva, rompimento
    const SOL = V(0.84, 0.012, 0.5).normalize();                      // sol que acabou de se pôr à frente da rota (hora azul)
  const raioPoste = (y) => 0.2 - 0.09 * y / 11;                      // poste cônico: 0,20 m no pé, 0,11 m no topo (11 m)
  const CABO_Z = POSTE_Z + 0.21;                                   // o cabo corre por FORA do poste, preso na alça (nunca dentro dele)
  // metros de fibra -> x da rota (desconta a descida até o OTDR e as sobras já passadas)
  function xDaFibra(mf) {
    let x = mf - DESCIDA;
    for (const p of POSTES_SOBRA) { const xp = p * VAO; if (x > xp) x -= Math.min(SOBRA, x - xp); }
    return x;
  }

  // ---------------------------------------------------------------- traço do OTDR (dB x metros de fibra)
  const degrau = (mf, c, dw) => 1 / (1 + Math.exp(-(mf - c) / dw));
  const pico = (mf, c, w, a) => a * Math.exp(-Math.pow((mf - c) / w, 2));
  function ruido(mf) { const i = Math.floor(mf / 3), f = mf / 3 - i, a = hash(i * 1.7), b = hash((i + 1) * 1.7); return (lerp(a, b, f * f * (3 - 2 * f)) - 0.5) * 2; }
  function tracoDB(mf) {
    let v = -0.35 * mf / 1000;                                       // 0,35 dB/km em 1310 nm
    v += pico(mf, 0, 9, 8.5);                                       // reflexo do conector de saída (zona morta)
    v += pico(mf, EV.A, 5, 3.4) - 0.55 * degrau(mf, EV.A, 1.2);      // A: pico + degrau = conector
    v -= 1.35 * degrau(mf, EV.B, 1.6);                              // B: degrau sem pico = emenda ou curva
    v += pico(mf, EV.C, 4.5, 5.6);                                  // C: reflexo da ponta quebrada...
    const piso = -10.6 + 0.9 * ruido(mf) + 0.35 * ruido(mf * 3.1 + 40);
    return lerp(v, piso, degrau(mf, EV.C + 5, 1.4));               // ...e depois só ruído: rompimento
  }
  const AMOSTRAS = []; for (let mf = 0; mf <= 2000; mf += 2) AMOSTRAS.push([mf, tracoDB(mf)]);

  // desenha o traço num canvas (tela do OTDR e painel do traço usam o mesmo desenho)
  function desenhaTraco(g, X, Y, Wd, Hd, o) {
    const fx = (mf) => X + Wd * mf / 2000, fy = (db) => Y + Hd * (7 - db) / 20;
    g.save();
    g.strokeStyle = 'rgba(120,200,255,.10)'; g.lineWidth = Math.max(1, Wd / 900);
    for (let i = 0; i <= 8; i++) { const x = X + Wd * i / 8; g.beginPath(); g.moveTo(x, Y); g.lineTo(x, Y + Hd); g.stroke(); }
    for (let j = 0; j <= 5; j++) { const y = Y + Hd * j / 5; g.beginPath(); g.moveTo(X, y); g.lineTo(X + Wd, y); g.stroke(); }
    g.fillStyle = 'rgba(160,190,215,.75)'; g.font = `600 ${Math.round(Hd * 0.06)}px Figtree, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    [0, 500, 1000, 1500, 2000].forEach(mf => g.fillText(mf === 0 ? '0 m' : mf.toLocaleString('pt-BR'), Math.min(X + Wd - Hd * 0.08, Math.max(X + Hd * 0.06, fx(mf))), Y + Hd + Hd * 0.03));
    // traço com brilho
    const ate = o.ate == null ? 2000 : o.ate;
    const caminho = () => { g.beginPath(); let ini = true; for (const [mf, db] of AMOSTRAS) { if (mf > ate) break; const x = fx(mf), y = fy(db); if (ini) { g.moveTo(x, y); ini = false; } else g.lineTo(x, y); } };
    g.lineJoin = 'round'; g.lineCap = 'round';
    caminho(); g.strokeStyle = 'rgba(25,195,255,.25)'; g.lineWidth = Hd * 0.03; g.stroke();
    caminho(); g.strokeStyle = '#5fdcff'; g.shadowColor = '#19c3ff'; g.shadowBlur = Hd * 0.04; g.lineWidth = Hd * 0.009; g.stroke();
    g.shadowBlur = 0;
    if (ate < 2000 && ate > 0) { const db = tracoDB(ate); const r = g.createRadialGradient(fx(ate), fy(db), 0, fx(ate), fy(db), Hd * 0.06); r.addColorStop(0, 'rgba(220,250,255,1)'); r.addColorStop(1, 'rgba(25,195,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(fx(ate), fy(db), Hd * 0.06, 0, 7); g.fill(); }
    // eventos: linha tracejada + etiqueta; o evento falado ganha anel e brilho
    if (o.eventos) {
      const ev = { perda: [260, '#3dff9a', 'PERDA NORMAL'], B: [EV.B, '#e8ecf2', 'EMENDA / CURVA'], A: [EV.A, '#ffb020', 'CONECTOR'], C: [EV.C, '#ff5a4d', 'FIM / ROMPIMENTO'] };
      Object.entries(ev).forEach(([k, [mf, cor, nome]]) => {
        if (!o.eventos.includes(k)) return;
        const foco = o.foco === k, x = fx(mf), y = fy(tracoDB(mf + (k === 'C' ? -2 : 0)));
        g.globalAlpha = o.foco && !foco ? 0.45 : 1;
        if (k === 'perda') {   // seta ao longo da inclinação
          const x2 = fx(470), y1 = fy(tracoDB(140)) - Hd * 0.07, y2 = fy(tracoDB(470)) - Hd * 0.07;
          g.strokeStyle = cor; g.lineWidth = Hd * 0.01; g.beginPath(); g.moveTo(fx(140), y1); g.lineTo(x2, y2); g.stroke();
          g.fillStyle = cor; g.beginPath(); g.moveTo(x2 + Hd * 0.02, y2); g.lineTo(x2 - Hd * 0.03, y2 - Hd * 0.025); g.lineTo(x2 - Hd * 0.03, y2 + Hd * 0.025); g.fill();
          g.font = `800 ${Math.round(Hd * 0.055)}px Figtree, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(nome, fx(305), y1 - Hd * 0.03);
          g.globalAlpha = 1; return;
        }
        const topo = fy(Math.max(tracoDB(mf), tracoDB(mf - 4), tracoDB(mf + 4)));
        g.strokeStyle = cor; g.lineWidth = Hd * 0.005; g.setLineDash([Hd * 0.012, Hd * 0.012]);
        g.beginPath(); g.moveTo(x, topo - Hd * 0.1); g.lineTo(x, Y + Hd); g.stroke(); g.setLineDash([]);
        if (foco) { g.lineWidth = Hd * 0.012; g.shadowColor = cor; g.shadowBlur = Hd * 0.05; g.beginPath(); g.arc(x, y, Hd * 0.055, 0, 7); g.stroke(); g.shadowBlur = 0; }
        g.font = `800 ${Math.round(Hd * (foco ? 0.06 : 0.05))}px Figtree, sans-serif`; const tw = g.measureText(nome).width + Hd * 0.06;
        const px = Math.min(X + Wd - tw / 2, Math.max(X + tw / 2, x)), py = topo - Hd * 0.16;
        g.fillStyle = 'rgba(6,12,22,.9)'; g.beginPath(); g.roundRect(px - tw / 2, py - Hd * 0.045, tw, Hd * 0.09, Hd * 0.045); g.fill();
        g.strokeStyle = cor; g.lineWidth = Hd * 0.006; g.stroke();
        g.fillStyle = cor; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nome, px, py + Hd * 0.004);
        g.globalAlpha = 1;
      });
    }
    if (o.cursor) {   // cursor no C com a distância
      const x = fx(EV.C); g.strokeStyle = '#ff5a4d'; g.lineWidth = Hd * 0.008; g.beginPath(); g.moveTo(x, Y); g.lineTo(x, Y + Hd); g.stroke();
      g.fillStyle = '#ff5a4d'; g.beginPath(); g.roundRect(x - Hd * 0.2, Y - Hd * 0.005, Hd * 0.4, Hd * 0.085, Hd * 0.02); g.fill();
      g.fillStyle = '#fff'; g.font = `800 ${Math.round(Hd * 0.055)}px Figtree, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1.500,0 m', x, Y + Hd * 0.038);
    }
    g.restore();
  }

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['rompe', 'otdr', 'pulso', 'conta', 'poste', 'final'];
  let FLASH, POS, CABO, PONTAS, GALHO, OTDR, PAINEL, PULSO, PLACAS = [], RESERVAS = [], LUZ, ALVO_LUZ;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    R.setPixelRatio(Math.max(0.75, Math.min(1, (st.scale3d || 0.75) + 0.25))); R.setSize(W, H, false);
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;   // a curva e o sRGB vão no pós
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene();
    S.fog = new THREE.Fog(new THREE.Color(0.06, 0.055, 0.1), 60, 1100);
    C = new THREE.PerspectiveCamera(PORT ? 46 : 34, W / H, 0.02, 6000); S.add(C);
    if (window.THREEX && THREEX.RoomEnvironment) { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new THREEX.RoomEnvironment(R), 0.04).texture; pm.dispose(); }
    luzes(); ceu(); chao(); estrada(); morros(); arvores(); capim(); iluminacao(); cidades(); postes(); redeEletrica(); mesa(); CABO = caboFibra(); reservas(); caixasEmenda();
    PONTAS = pontasRompidas(); GALHO = galho(); OTDR = aparelho(); PULSO = pulso(); PLACAS = placas(); canteiro(); PAINEL = painel();
    FLASH = glow(0xd8fbff, 3.5, 0); FLASH.position.copy(pontoCabo(X_ROMPE)); FLASH.material.fog = false; S.add(FLASH);
    POS = posProcesso();
    M3.on = true; return cv;
  };

  // ---------------------------------------------------------------- luz do fim de tarde
  function luzes() {
    S.add(new THREE.HemisphereLight(new THREE.Color(0.16, 0.22, 0.45), new THREE.Color(0.05, 0.04, 0.035), 0.7));
    LUZ = new THREE.DirectionalLight(new THREE.Color(0.5, 0.62, 1.0), 1.1);   // luz do céu da hora azul (sombra suave)
    LUZ.castShadow = true; LUZ.shadow.mapSize.set(2048, 2048); LUZ.shadow.bias = -0.0004; LUZ.shadow.normalBias = 0.03;
    const sc = LUZ.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 700;
    ALVO_LUZ = new THREE.Object3D(); S.add(ALVO_LUZ); LUZ.target = ALVO_LUZ; S.add(LUZ);
    const borda = new THREE.DirectionalLight(new THREE.Color(1.0, 0.45, 0.2), 0.8); borda.position.copy(SOL).multiplyScalar(500).add(V(0, 40, 0)); S.add(borda);   // recorte quente do horizonte
  }
  function luzEm(alvo, raio) {   // a sombra acompanha o que a câmera olha
    ALVO_LUZ.position.copy(alvo); LUZ.position.copy(alvo).add(V(-160, 330, 140));
    const sc = LUZ.shadow.camera; if (sc.right !== raio) { sc.left = -raio; sc.right = raio; sc.top = raio; sc.bottom = -raio; sc.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- céu: degradê, sol, nuvens (shader)
  function ceu() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sol: { value: SOL } },
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `
        varying vec3 vd; uniform vec3 sol;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*ns(p); p *= 2.03; a *= 0.5; } return v; }
        void main(){
          vec3 d = normalize(vd); float h = d.y;
          float s = max(dot(d, sol), 0.0);
          vec3 zen = vec3(0.004, 0.012, 0.05), meio = vec3(0.04, 0.05, 0.15), hor = vec3(1.25, 0.38, 0.1);
          float k = pow(clamp(h, 0.0, 1.0), 0.32);
          vec3 c = mix(hor, meio, smoothstep(0.0, 0.35, k)); c = mix(c, zen, smoothstep(0.3, 1.0, k));
          c += vec3(1.1, 0.4, 0.12) * pow(s, 5.0) * (1.0 - smoothstep(0.0, 0.25, h));      // brilho onde o sol se pôs
          c += vec3(1.6, 0.7, 0.25) * pow(s, 60.0) * (1.0 - smoothstep(-0.02, 0.06, h));
                    // nuvens finas, acesas por baixo perto do sol
          vec2 uv = d.xz / max(h + 0.08, 0.02) * 0.9;
          float n = fbm(uv * 1.4 + vec2(3.0, 1.0)); float nu = smoothstep(0.52, 0.78, n) * smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.35, 0.7, h));
          vec3 cn = mix(vec3(0.03, 0.03, 0.07), vec3(1.4, 0.45, 0.16), pow(s, 3.0) * (1.0 - smoothstep(0.0, 0.3, h)));
          c = mix(c, cn, nu * 0.85);
          if (h < 0.0) c = mix(hor * 0.55, vec3(0.2, 0.12, 0.1), smoothstep(0.0, -0.2, h));
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    const ceu = m(new THREE.SphereGeometry(4000, 48, 24), mat); ceu.frustumCulled = false; ceu.renderOrder = -10;
    M3._ceu = ceu;
  }

  // ---------------------------------------------------------------- chão: capim seco, estrada, acostamento
  function chao() {
    const t = tex(512, 512, (g, w, h) => {
      g.fillStyle = '#23241a'; g.fillRect(0, 0, w, h);
      const mancha = (x, y, r, cor) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, cor); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr;
        for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); };   // repete nas bordas: sem emenda
      for (let i = 0; i < 70; i++) mancha(hash(i * 1.7) * w, hash(i * 2.3) * h, 30 + 70 * hash(i * 3.1), hash(i * 4.9) < 0.5 ? 'rgba(70,62,34,.35)' : 'rgba(20,24,14,.4)');
      for (let i = 0; i < 260; i++) mancha(hash(i * 5.3) * w, hash(i * 6.1) * h, 6 + 14 * hash(i * 7.7), hash(i * 8.3) < 0.5 ? 'rgba(88,76,40,.3)' : 'rgba(16,18,12,.35)');
      g.lineCap = 'round';
      for (let i = 0; i < 5000; i++) { const x = hash(i) * w, y = hash(i + 0.37) * h, k = hash(i + 0.71), an = hash(i + 0.53) * Math.PI * 2, l = 1.5 + 3 * hash(i + 0.9);
        g.strokeStyle = k < 0.4 ? 'rgba(104,88,48,.28)' : k < 0.8 ? 'rgba(40,44,24,.3)' : 'rgba(128,108,64,.18)'; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); }
    }, [600, 160]);
    const geo = new THREE.PlaneGeometry(6000, 1600, 300, 80), ps = geo.attributes.position, cores = new Float32Array(ps.count * 3);
    const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = hash(i * 57 + j * 131), b = hash(i * 57 + 57 + j * 131), c = hash(i * 57 + (j + 1) * 131), d = hash(i * 57 + 57 + (j + 1) * 131), sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return lerp(lerp(a, b, sx), lerp(c, d, sx), sy); };
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i); const v = 0.55 * n2(x / 90, y / 90) + 0.3 * n2(x / 23, y / 23) + 0.15 * n2(x / 7, y / 7);
      const k = 0.3 + 0.65 * v; cores[i * 3] = k * (0.95 + 0.1 * n2(x / 140 + 9, y / 140)); cores[i * 3 + 1] = k; cores[i * 3 + 2] = k * 0.85; }
    geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    const solo = m(geo, std(0xffffff, { map: t, roughness: 1, vertexColors: true }), 600, 0, 0); solo.rotation.x = -Math.PI / 2; solo.receiveShadow = true;
  }
  function estrada() {
    const t = tex(256, 1024, (g, w, h) => {
      g.fillStyle = '#2b2b2e'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) { g.fillStyle = hash(i) < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.18)'; g.fillRect(hash(i + 0.3) * w, hash(i + 0.6) * h, 1.5, 1.5); }
      g.fillStyle = '#a9a69f'; g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h);
      g.fillStyle = '#e2b437'; for (let y = 0; y < h; y += 256) g.fillRect(w / 2 - 4, y, 8, 150);
    }, [1, 300]);
    // camadas: solo (y 0) < acostamento (y 0,03, offset -2) < asfalto (y 0,05, offset -4); o acostamento entra 0,2 m sob o asfalto
    const e = m(new THREE.PlaneGeometry(7.2, 6000), std(0xffffff, { map: t, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 600, 0.05, 0); e.rotation.x = -Math.PI / 2; e.rotation.z = Math.PI / 2; e.receiveShadow = true;
    t.repeat.set(1, 450);
    const terra = std(0x47392a, { roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    [-4.3, 4.3].forEach(z => { const a = m(new THREE.PlaneGeometry(6000, 1.8), terra, 600, 0.03, z); a.rotation.x = -Math.PI / 2; a.receiveShadow = true; });
    M3._rua = { meia: 3.6, terra: [3.4, 5.2], comp: 6000, x0: 600 };
  }
  function morros() {
    const mat = std(0x3a3040, { roughness: 1 });
    for (let i = 0; i < 26; i++) { const x = -900 + i * 120 + 60 * hash(i), z = (i % 2 ? -1 : 1) * (700 + 500 * hash(i + 3));
      const s = m(new THREE.SphereGeometry(1, 24, 12), mat, x, -40, z); s.scale.set(260 + 200 * hash(i + 1), 70 + 90 * hash(i + 2), 200); }
  }
  // iluminação pública do outro lado da estrada: braço, luminária acesa, brilho e a poça de luz no asfalto
  function iluminacao() {
    const xs = []; for (let x = -60; x <= 1820; x += 70) xs.push(x);
    const haste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 8, 10), std(0x6c7075, { metalness: 0.7, roughness: 0.4 }), xs.length);
    const braco = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 2.2), std(0x6c7075, { metalness: 0.7, roughness: 0.4 }), xs.length);
    const cab = new THREE.InstancedMesh(RB(0.55, 0.12, 0.28, 0.04), std(0x2a2c30, { emissive: 0xffc27a, emissiveIntensity: 0.0, roughness: 0.4 }), xs.length);
    const lente = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.45, 0.2), bas(0xffd9a0), xs.length);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), qx = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    const poca = tex(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,200,130,.55)'); r.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
    xs.forEach((x, i) => {
      mt.compose(V(x, 4, 5.4), q.identity(), V(1, 1, 1)); haste.setMatrixAt(i, mt);
      mt.compose(V(x, 7.95, 4.4), q, V(1, 1, 1)); braco.setMatrixAt(i, mt);
      mt.compose(V(x, 7.9, 3.3), q, V(1, 1, 1)); cab.setMatrixAt(i, mt);
      mt.compose(V(x, 7.83, 3.3), qx, V(1, 1, 1)); lente.setMatrixAt(i, mt);
      const gl = glow(0xffc27a, 1.1, 0.75); gl.position.set(x, 7.75, 3.3); S.add(gl);
      const pc = m(new THREE.PlaneGeometry(10, 6.4), new THREE.MeshBasicMaterial({ map: poca, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), x, 0.06, 1.9); pc.rotation.x = -Math.PI / 2;   // só sobre a pista (z -1,3..5,1 cobre pista e meio acostamento do lado da luz)
    });
    [haste, braco, cab].forEach(o => { o.castShadow = true; S.add(o); }); S.add(lente);
  }
  // luzes de casas e cidades ao longe (pontos quentes no horizonte)
  function cidades() {
    const n = 900, pos = new Float32Array(n * 3), cor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const grupo = Math.floor(hash(i * 0.37) * 9), cx = -400 + grupo * 330 + (hash(i * 1.9) - 0.5) * 220, lado = grupo % 2 ? -1 : 1;
      pos[i * 3] = cx; pos[i * 3 + 1] = 2 + hash(i * 2.3) * 22; pos[i * 3 + 2] = lado * (650 + hash(i * 3.1) * 500);
      const quente = hash(i * 4.7) < 0.8; cor[i * 3] = 1; cor[i * 3 + 1] = quente ? 0.72 : 0.95; cor[i * 3 + 2] = quente ? 0.42 : 1;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 5, map: GLOW, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, sizeAttenuation: true }));
    S.add(pts);
  }
  // eucaliptos e árvores baixas (instanciados), fora da faixa da estrada e dos postes
  function arvores() {
    const lugares = [];
    for (let i = 0; i < 520; i++) {
      const x = -300 + hash(i * 3.1) * 2300, lado = hash(i * 5.7) < 0.55 ? -1 : 1;
      const z = lado < 0 ? -(14 + Math.pow(hash(i * 7.3), 0.7) * 220) : (12 + Math.pow(hash(i * 7.3), 0.7) * 260);
      lugares.push([x, z, 0.7 + 0.6 * hash(i * 9.1), hash(i * 2.2)]);
    }
    const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.32, 1, 7), std(0x3b352e, { roughness: 0.95 }), lugares.length);
    const copaG = new THREE.SphereGeometry(1, 16, 12); const pos = copaG.attributes.position;   // indexada: normais suaves
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const k = 0.86 + 0.16 * Math.sin(3.1 * x + 1.3) * Math.sin(2.7 * y + 0.4) * Math.sin(3.3 * z + 2.1) + 0.06 * Math.sin(7 * x + 5 * z); pos.setXYZ(i, x * k, y * k, z * k); } copaG.computeVertexNormals();
    const copa = new THREE.InstancedMesh(copaG, std(0x1d2615, { roughness: 0.95 }), lugares.length * 8);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let j = 0;
    const cor = new THREE.Color();
    lugares.forEach(([x, z, s, k], i) => {
      const alto = k < 0.7, h = (alto ? 16 : 6) * s;
      mt.compose(V(x, h * 0.5, z), q.identity(), V(s, h, s)); tronco.setMatrixAt(i, mt);
      for (let b = 0; b < 8; b++) {
        const r = (alto ? 2.0 : 1.7) * s * (0.7 + 0.5 * hash(i * 13 + b)); e.set(0, hash(i + b) * 6, 0); q.setFromEuler(e);
        mt.compose(V(x + (hash(i * 3 + b) - 0.5) * 4.2 * s, h * (alto ? 0.72 : 0.7) + (hash(i * 19 + b)) * 4.5 * s, z + (hash(i * 5 + b) - 0.5) * 4.2 * s), q, V(r, r * 0.85, r));
        copa.setMatrixAt(j, mt); cor.setRGB(0.75 + 0.35 * hash(i * 7 + b), 0.8 + 0.3 * hash(i * 11 + b), 0.7 + 0.2 * hash(i * 17 + b)); copa.setColorAt(j, cor); j++;
      }
    });
    tronco.castShadow = copa.castShadow = true; tronco.receiveShadow = copa.receiveShadow = true; S.add(tronco); S.add(copa);
  }
  function capim() {   // tufos perto da estrada e dos postes (dão escala nos planos baixos)
    const v = [];   // 7 lâminas por tufo: base larga, ponta fina, curvadas para fora
    for (let b = 0; b < 7; b++) { const an = b / 7 * Math.PI * 2 + hash(b) * 0.6, inc = 0.25 + 0.35 * hash(b + 4), alt = 0.26 + 0.18 * hash(b + 9), lw = 0.007;
      const dx = Math.cos(an), dz = Math.sin(an), px = -dz * lw, pz = dx * lw, mx = dx * inc * alt * 0.45, mz = dz * inc * alt * 0.45, tx = dx * inc * alt, tz = dz * inc * alt;
      v.push(-px, 0, -pz, px, 0, pz, mx + px * 0.6, alt * 0.55, mz + pz * 0.6, -px, 0, -pz, mx + px * 0.6, alt * 0.55, mz + pz * 0.6, mx - px * 0.6, alt * 0.55, mz - pz * 0.6,
             mx - px * 0.6, alt * 0.55, mz - pz * 0.6, mx + px * 0.6, alt * 0.55, mz + pz * 0.6, tx, alt, tz); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const n = 60000, im = new THREE.InstancedMesh(g, std(0x5a4e2c, { roughness: 1, side: THREE.DoubleSide }), n);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cor = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const perto = i < 16000, x = perto ? -20 + hash(i * 1.3) * 60 : -40 + hash(i * 1.3) * 1600;
      const lado = hash(i * 2.9) < 0.5 ? -1 : 1, z = lado * (5.4 + hash(i * 4.1) * (perto ? 10 : 18));
      e.set((hash(i) - 0.5) * 0.5, hash(i * 3) * 6, (hash(i * 5) - 0.5) * 0.5); q.setFromEuler(e);
      const s = 0.55 + hash(i * 7) * 0.8; mt.compose(V(x, 0, z), q, V(s, s * (0.7 + 0.6 * hash(i * 8)), s)); im.setMatrixAt(i, mt);
      cor.setRGB(0.8 + 0.4 * hash(i * 9), 0.75 + 0.35 * hash(i * 11), 0.6 + 0.3 * hash(i * 13)); im.setColorAt(i, cor);
    }
    im.receiveShadow = true; S.add(im);
  }

  // ---------------------------------------------------------------- postes de concreto com cruzeta e isoladores
  function postes() {
    const conc = tex(128, 512, (g, w, h) => { g.fillStyle = '#86847f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = hash(i) < 0.5 ? 'rgba(90,85,78,.18)' : 'rgba(255,255,255,.12)'; g.fillRect(hash(i + 0.2) * w, hash(i + 0.5) * h, 2, 2 + 6 * hash(i + 0.8)); }
      const gr = g.createLinearGradient(0, h, 0, h * 0.82); gr.addColorStop(0, 'rgba(60,50,40,.55)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const n = N_POSTES;
    const haste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.2, 11, 14), std(0x6a6966, { map: conc, roughness: 0.9 }), n);
    const cruz = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 2.4), std(0x8c8c88, { roughness: 0.6, metalness: 0.3 }), n);
    const isol = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 10), std(0x6f8f7a, { roughness: 0.25, metalness: 0.1 }), n * 3);
    const yAbr = FIBRA_Y + 0.15, rAbr = raioPoste(yAbr) + 0.012;   // abraçadeira POR FORA do poste, na altura do cabo
    const abr = new THREE.InstancedMesh(new THREE.CylinderGeometry(rAbr, rAbr, 0.07, 18), std(0x55585c, { roughness: 0.4, metalness: 0.8 }), n);
    const alca = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, CABO_Z - POSTE_Z - rAbr + 0.03), std(0x55585c, { roughness: 0.4, metalness: 0.8 }), n);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const x = i * VAO;
      mt.compose(V(x, 5.5, POSTE_Z), q.identity(), V(1, 1, 1)); haste.setMatrixAt(i, mt);
      const xc = x - (raioPoste(REDE_Y - 0.2) + 0.06);   // cruzeta encostada na face do poste (não atravessa o concreto)
      mt.compose(V(xc, REDE_Y - 0.2, POSTE_Z), q, V(1, 1, 1)); cruz.setMatrixAt(i, mt);
      [-0.95, 0.6, 0.95].forEach((dz, k) => { mt.compose(V(xc, REDE_Y - 0.03, POSTE_Z + (k === 1 ? -0.55 : dz)), q, V(1, 1, 1)); isol.setMatrixAt(i * 3 + k, mt); });
      mt.compose(V(x, yAbr, POSTE_Z), q, V(1, 1, 1)); abr.setMatrixAt(i, mt);
      mt.compose(V(x, yAbr - 0.03, (POSTE_Z + rAbr + CABO_Z) / 2 - 0.015), q, V(1, 1, 1)); alca.setMatrixAt(i, mt);
    }
    [haste, cruz, isol, abr, alca].forEach(o => { o.castShadow = true; o.receiveShadow = true; S.add(o); });
    M3._postes = { cruzetaX: -(raioPoste(REDE_Y - 0.2) + 0.06), rAbr };
  }
  function redeEletrica() {
    const mat = std(0x2a2a2a, { roughness: 0.5, metalness: 0.6 });
    const xc = -(raioPoste(REDE_Y - 0.2) + 0.06);
    [-0.95, -0.55, 0.95].forEach(dz => {
      const p = []; for (let i = 0; i < N_POSTES - 1; i++) caten(V(i * VAO + xc, REDE_Y + 0.1, POSTE_Z + dz), V((i + 1) * VAO + xc, REDE_Y + 0.1, POSTE_Z + dz), 0.9, 10).slice(i ? 1 : 0).forEach(q => p.push(q));
      tubo(p, 0.016, mat, 2400);
    });
  }
  // cabo de fibra: do OTDR sobe o 1º poste e segue até o rompimento; depois do rompimento continua até o fim
  const CABO_MAT = () => std(0x111214, { roughness: 0.55 });
  function pontoCabo(x) { const i = Math.floor(x / VAO), u = (x - i * VAO) / VAO; return V(x, FIBRA_Y + 0.15 - 0.55 * 4 * u * (1 - u), CABO_Z); }
  const Y_RES = FIBRA_Y - 1.05, Z_RES = raioPoste(FIBRA_Y - 1.05) + 0.11;   // bobina de reserva: altura e plano (à frente da face do poste)
  function desvioReserva(xp) {   // o cabo sai do vão, desce até a bobina presa no poste, passa por ela e volta a subir
    const z0 = POSTE_Z + Z_RES;
    return [pontoCabo(xp - 2.2), V(xp - 1.2, FIBRA_Y - 0.05, CABO_Z), V(xp - 0.66, Y_RES + 0.4, z0), V(xp - 0.6, Y_RES + 0.05, z0), V(xp, Y_RES - 0.02, z0 + 0.03), V(xp + 0.6, Y_RES + 0.05, z0 + 0.06), V(xp + 0.66, Y_RES + 0.4, z0 + 0.06), V(xp + 1.2, FIBRA_Y - 0.05, CABO_Z), pontoCabo(xp + 2.2)];
  }
  const Y_CX = 1.3;   // caixa de terminação no 1º poste: o cabo desce até ela e o cordão do OTDR liga ali
  const zFora = (y, folga) => POSTE_Z + raioPoste(y) + folga;   // afastamento do poste na altura y (encostado por fora)
  function caboFibra() {
    // descida do cabo no 1º poste: sempre do lado de fora do concreto (raio do poste + raio do cabo + folga)
    const desce = [V(0, Y_CX + 0.16, zFora(Y_CX, 0.085)), V(0.02, 2.6, zFora(2.6, 0.045)), V(0.03, 4.4, zFora(4.4, 0.045)), V(0.04, FIBRA_Y - 0.25, zFora(FIBRA_Y - 0.25, 0.045)), V(0.6, FIBRA_Y + 0.12, CABO_Z)];
    // rota até o rompimento em trechos; nas reservas o cabo faz o desvio pela bobina (tubo fino próprio, bem amostrado)
    const rota = desce.slice(), trechos = [desce.slice()];
    for (let x = 2; x < P_ROMPE * VAO; x += 2) {
      const xp = POSTES_SOBRA.map(i => i * VAO).find(v => Math.abs(x - v) <= 2.2);
      if (xp != null) { if (x - 2 < xp - 2.2 || Math.abs(x - 2 - xp) > 2.2) { const d = desvioReserva(xp); trechos[trechos.length - 1].push(d[0]); trechos.push(d, [d[d.length - 1]]); d.slice(1, -1).forEach(q => rota.push(q)); } continue; }
      const q = pontoCabo(x); rota.push(q); trechos[trechos.length - 1].push(q);
    }
    const tubos = trechos.filter(t => t.length > 1).map(t => tubo(t, 0.03, CABO_MAT(), t.length < 12 ? 60 : Math.round(t.length * 4)));
    const ida = tubos[0];
    // caixa de terminação presa ao poste por fita de aço
    const cx = m(RB(0.2, 0.28, 0.09, 0.015), std(0xd9d6cf, { roughness: 0.6 }), 0, Y_CX, zFora(Y_CX, 0.05)); cx.castShadow = true;
    m(new THREE.CylinderGeometry(raioPoste(Y_CX) + 0.006, raioPoste(Y_CX) + 0.006, 0.025, 20), std(0x8a9096, { metalness: 0.8, roughness: 0.35 }), 0, Y_CX + 0.08, POSTE_Z);
    m(new THREE.CylinderGeometry(raioPoste(Y_CX) + 0.006, raioPoste(Y_CX) + 0.006, 0.025, 20), std(0x8a9096, { metalness: 0.8, roughness: 0.35 }), 0, Y_CX - 0.08, POSTE_Z);
    // cordão do OTDR: sai da bobina, passa POR CIMA da borda esquerda da mesa (fora da perna), desce, corre no chão e sobe até a caixa
    const bob = M3._bobina, mx0 = MESA.x - MESA.larg / 2;
    const cord = [bob.saida.clone(), V(mx0 + 0.02, MESA.y + 0.012, bob.saida.z + 0.02), V(mx0 - 0.03, MESA.y - 0.01, bob.saida.z + 0.04), V(mx0 - 0.07, 0.35, bob.saida.z + 0.14), V(mx0 - 0.2, 0.012, bob.saida.z + 0.3),
      V(1.0, 0.012, POSTE_Z + 0.9), V(0.25, 0.012, zFora(0.05, 0.03)), V(0.06, 0.4, zFora(0.4, 0.012)), V(0.03, Y_CX - 0.3, zFora(Y_CX - 0.3, 0.012)), V(0, Y_CX - 0.14, zFora(Y_CX, 0.05))];
    tubo(cord, 0.009, CABO_MAT(), 120).castShadow = true;
    const q = []; for (let x = (P_ROMPE + 1) * VAO; x <= (N_POSTES - 1) * VAO; x += 2) q.push(pontoCabo(x));
    tubo(q, 0.03, CABO_MAT(), 800);
    const curvaRota = new THREE.CatmullRomCurve3(rota.slice(3).concat([pontoCabo(X_ROMPE)]));
    tubos.forEach(o => sombra(o));
    return { ida, curvaRota, desce, cord };
  }
  function reservas() {   // reserva técnica: bobina presa na cruzeta de reserva, que é fixada no poste com abraçadeira; o cabo desce e sobe
    POSTES_SOBRA.forEach(pi => {
      const x = pi * VAO, yc = Y_RES, rp = raioPoste(yc);
      const g = new THREE.Group(); g.position.set(x, yc, POSTE_Z); S.add(g);
      const aco = std(0x555a60, { metalness: 0.7, roughness: 0.4 });
      // abraçadeira por fora do poste + suporte curto até a cruzeta (que fica no plano à frente do poste)
      m(new THREE.CylinderGeometry(rp + 0.012, rp + 0.012, 0.08, 20), aco, 0, 0, 0, g);
      const zc = rp + 0.06;   // plano da cruzeta: 6 cm à frente da face do poste
      m(new THREE.BoxGeometry(0.06, 0.06, zc - rp + 0.02), aco, 0, 0, (rp + zc) / 2, g);
      [Math.PI / 4, -Math.PI / 4].forEach(a => { const c = m(new THREE.BoxGeometry(1.25, 0.045, 0.045), aco, 0, 0, zc, g); c.rotation.z = a; });
      // ganchos nas 4 pontas da cruzeta seguram as voltas do cabo
      const zb = Z_RES;   // voltas do cabo logo à frente da cruzeta (zc + 0,05)
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sy]) => m(new THREE.BoxGeometry(0.03, 0.03, 0.12), aco, sx * 0.42, sy * 0.42, zc + 0.05, g));
      for (let k = 0; k < 5; k++) { const t = m(new THREE.TorusGeometry(0.58 + k * 0.01, 0.022, 8, 56), CABO_MAT(), 0, 0, zb + k * 0.012, g); t.castShadow = true; }
      const anel = m(new THREE.TorusGeometry(0.66, 0.05, 8, 64), aditivo(0x19c3ff, 0), 0, 0, zb + 0.1, g); anel.material.fog = false;
      const brilho = glow(0x19c3ff, 4, 0); brilho.position.z = zb + 0.15; g.add(brilho); brilho.material.fog = false;
      RESERVAS.push({ anel, brilho, x, g });
    });
  }
  function caixasEmenda() {   // CEO nos pontos A (conectores) e B (emenda)
    const mat = std(0x2f3337, { roughness: 0.45, metalness: 0.2 });
    [EV.A, EV.B].forEach(mf => { const x = xDaFibra(mf), p = pontoCabo(x);
      const g = new THREE.Group(); g.position.copy(p).add(V(0, -0.05, 0)); S.add(g);
      const c = m(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 20), mat, 0, 0, 0, g); c.rotation.z = Math.PI / 2;
      [-0.3, 0.3].forEach(dx => { const s = m(new THREE.SphereGeometry(0.15, 20, 10), mat, dx, 0, 0, g); s.scale.x = 0.5; });
      m(new THREE.TorusGeometry(0.155, 0.015, 6, 24), std(0x9aa0a6, { metalness: 0.8, roughness: 0.3 }), 0, 0, 0, g).rotation.y = Math.PI / 2;
      sombra(g);
    });
  }
  // as duas pontas do cabo rompido (refeitas por quadro enquanto balançam) com a PONTA EXPOSTA: capa cortada, kevlar
  // amarelo desfiado e as fibras de vidro, a mais comprida com a luz do OTDR escapando
  function pontasRompidas() {
    const xa = P_ROMPE * VAO, xb = (P_ROMPE + 1) * VAO;
    const mat = CABO_MAT(); let a = null, b = null, inteiro = null;
    const luzA = glow(0x7fe8ff, 0.06, 0), luzB = glow(0x7fe8ff, 0.05, 0);
    const luzP = new THREE.PointLight(0x5fdcff, 0, 0.45, 2); S.add(luzP); S.add(luzA); S.add(luzB);
    const vidro = []; for (let i = 0; i < 14; i++) { const s = glow(0xcff7ff, 0.08, 0); S.add(s); vidro.push(s); }
    // detalhe da ponta (construído uma vez, reposicionado por quadro na direção do último trecho)
    function detalhe() {
      const g = new THREE.Group(); S.add(g);
      m(new THREE.CylinderGeometry(0.031, 0.031, 0.012, 20, 1, true), std(0x0c0d0f, { roughness: 0.5, side: THREE.DoubleSide }), 0, 0.006, 0, g);   // borda da capa cortada
      m(new THREE.CircleGeometry(0.028, 20), std(0x1a1b1e, { roughness: 0.9 }), 0, 0.0005, 0, g).rotation.x = -Math.PI / 2;
      const kev = std(0xd9b44a, { roughness: 0.9 });
      for (let i = 0; i < 9; i++) { const an = i / 9 * Math.PI * 2, r0 = 0.018, len = 0.03 + 0.03 * hash(i * 3.3);
        tubo([V(Math.cos(an) * r0, 0, Math.sin(an) * r0), V(Math.cos(an) * (r0 + 0.006), len * 0.5, Math.sin(an) * (r0 + 0.006)), V(Math.cos(an + 0.3) * (r0 + 0.016 * hash(i)), len, Math.sin(an + 0.3) * (r0 + 0.016 * hash(i)))], 0.0012, kev, 8, g); }
      const fib = new THREE.MeshPhysicalMaterial({ color: 0xeaf6ff, roughness: 0.15, transmission: 0.3, thickness: 0.002, clearcoat: 1 });
      let ponta = null;
      for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2 + 0.4, r0 = 0.007, len = 0.05 + 0.07 * hash(i * 5.1) + (i === 0 ? 0.05 : 0);
        const p2 = V(Math.cos(an) * (r0 + 0.01 * hash(i + 2)), len, Math.sin(an) * (r0 + 0.01 * hash(i + 2)));
        tubo([V(Math.cos(an) * r0, 0, Math.sin(an) * r0), V(Math.cos(an) * r0 * 1.3, len * 0.55, Math.sin(an) * r0 * 1.3), p2], 0.0011, fib, 10, g);
        if (i === 0) ponta = p2; }
      const brilho = glow(0x9ff0ff, 0.035, 0); brilho.position.copy(ponta); brilho.material.fog = false; g.add(brilho);
      return { g, brilho, ponta };
    }
    const DA = detalhe(), DB = detalhe();
    function poe(D, pts, op) { const n = pts.length, fim = pts[n - 1], dir = fim.clone().sub(pts[n - 2]).normalize();
      D.g.position.copy(fim); D.g.quaternion.setFromUnitVectors(V(0, 1, 0), dir); D.g.visible = op > 0; D.brilho.material.opacity = op; }
    function troca(o, pts) { if (o) { S.remove(o); o.geometry.dispose(); } const n = tubo(pts, 0.03, mat, 40); n.castShadow = true; return n; }
    function mostra(estado, tq, peso) {   // estado: 'inteiro' (com o peso do galho) ou 'rompido' (tq: segundos desde o estalo)
      if (estado === 'inteiro') {
        if (a) { S.remove(a); a = null; } if (b) { S.remove(b); b = null; }
        const pts = []; for (let k = 0; k <= 24; k++) { const u = k / 24, x = lerp(xa, xb, u); const p = pontoCabo(x); p.y -= peso * Math.exp(-Math.pow((x - X_ROMPE - 1) / 7, 2)); pts.push(p); }
        inteiro = troca(inteiro, pts); luzA.material.opacity = luzB.material.opacity = 0; vidro.forEach(s => s.material.opacity = 0); DA.g.visible = DB.g.visible = false; luzP.intensity = 0;
        M3._pontaA = pontoCabo(X_ROMPE); return;
      }
      if (inteiro) { S.remove(inteiro); inteiro = null; }
      const bal = Math.exp(-tq * 1.6), osc = Math.sin(tq * 5.5) * bal;
      const ponta = (x0, sentido, comp) => { const ancor = pontoCabo(x0), pts = [ancor];
        const queda = Math.min(1, tq * 2.2);
        for (let k = 1; k <= 12; k++) { const u = k / 12, dx = sentido * comp * u * (1 - 0.55 * queda) * (1 + 0.1 * osc);
          pts.push(V(x0 + dx, ancor.y - comp * u * queda * (0.85 + 0.15 * u) - 0.4 * u * (1 - queda), ancor.z + 0.6 * u * osc)); }
        return pts; };
      const pa = ponta(xa, 1, X_ROMPE - xa), pb = ponta(xb, -1, xb - X_ROMPE - 0.4);
      a = troca(a, pa); b = troca(b, pb);
      const pul = 0.75 + 0.25 * Math.sin(tq * 9);
      poe(DA, pa, pul); poe(DB, pb, 0.4 * pul);
      DA.g.updateMatrixWorld(true); const pw = DA.g.localToWorld(DA.ponta.clone());
      luzA.position.copy(pw); luzB.position.copy(pb[pb.length - 1]); luzP.position.copy(pw); luzP.intensity = 0.25;
      luzA.material.opacity = 0.6 * pul; luzB.material.opacity = 0.3 * pul;
      M3._pontaA = pw; M3._pontaAdir = pa[pa.length - 1].clone().sub(pa[pa.length - 2]).normalize();
      vidro.forEach((s, i) => { const vida = tq * 1.3 - i * 0.04; if (vida < 0 || vida > 1) { s.material.opacity = 0; return; }
        const dir = V(hash(i) - 0.5, hash(i + 3) * 0.8, hash(i + 7) - 0.5).normalize();
        s.position.copy(pontoCabo(X_ROMPE)).addScaledVector(dir, vida * 1.6); s.position.y -= vida * vida * 4; s.material.opacity = 1 - vida; });
    }
    return { mostra };
  }
  // eucalipto atrás da linha de postes e o galho que cai sobre o cabo. Trajetória SOB a rede elétrica (pivô a 8,5 m,
  // abaixo dos fios a ~9,3 m): o galho gira de 0,05 rad até encostar no cabo (0,32 rad) e cai mais um pouco quando rompe.
  const GALHO_PIV = V(X_ROMPE + 1, 8.5, -12), GALHO_ENCOSTA = 0.32;
  function galho() {
    const casca = std(0x7d6e5c, { roughness: 0.9 }), folha = std(0x24301a, { roughness: 0.9 });
    // tronco com copa (o pivô fica na superfície do tronco)
    const tr = m(new THREE.CylinderGeometry(0.22, 0.38, 17, 12), casca, GALHO_PIV.x + 0.3, 8.5, GALHO_PIV.z - 0.32); tr.castShadow = true;
    for (let i = 0; i < 9; i++) { const c = m(new THREE.SphereGeometry(1.6 + 0.8 * hash(i), 14, 10), folha, GALHO_PIV.x + 0.3 + (hash(i * 3) - 0.5) * 4, 15 + hash(i * 5) * 3.5, GALHO_PIV.z - 0.3 + (hash(i * 7) - 0.5) * 4 - 1.5); c.castShadow = true; }
    const piv = new THREE.Group(); piv.position.copy(GALHO_PIV); S.add(piv);
    const g = new THREE.Group(); piv.add(g);
    const br = m(new THREE.CylinderGeometry(0.06, 0.13, 9.5, 10), casca, 0, 0, 4.75, g); br.rotation.x = Math.PI / 2;
    [[2.6, 0.8], [5.1, -0.7], [7.4, 0.6]].forEach(([z, ang]) => { const r = m(new THREE.CylinderGeometry(0.025, 0.05, 2.4, 7), casca, 0, 0, 0, g); r.position.set(Math.sin(ang) * 1.0, 0.45, z); r.rotation.set(Math.PI / 2 - 0.4, 0, ang); });
    for (let i = 0; i < 26; i++) { m(new THREE.SphereGeometry(0.42 + 0.28 * hash(i), 12, 8), folha, (hash(i * 3) - 0.5) * 2.4, 0.35 + hash(i * 5) * 0.8, 2.0 + i * 0.3, g); }
    sombra(g);
    return function (ang) { piv.rotation.x = ang; };
  }

  // ---------------------------------------------------------------- mesa de trabalho, OTDR de campo azul e bobina
  // mesa dobrável de alumínio no acostamento de terra, ao pé do 1º poste (o OTDR fica EM CIMA da mesa, não no chão)
  const MESA = { x: 2.7, z: -4.4, y: 0.76, larg: 1.0, prof: 0.6 };
  let TELA;
  function mesa() {
    const g = new THREE.Group(); g.position.set(MESA.x, 0, MESA.z); S.add(g);
    const alu = std(0xa7adb3, { metalness: 0.85, roughness: 0.32 }), tampo = std(0x6f757c, { roughness: 0.75 }), borr = std(0x15171a, { roughness: 0.9 });
    m(RB(MESA.larg, 0.022, MESA.prof, 0.006), tampo, 0, MESA.y - 0.011, 0, g);
    // moldura de alumínio sob o tampo (não aparece por cima)
    [[0, MESA.prof / 2 - 0.015, MESA.larg - 0.02, 0.03], [0, -MESA.prof / 2 + 0.015, MESA.larg - 0.02, 0.03]].forEach(([x, z, w]) => m(new THREE.BoxGeometry(w, 0.05, 0.022), alu, x, MESA.y - 0.047, z, g));
    [-1, 1].forEach(sx => m(new THREE.BoxGeometry(0.022, 0.05, MESA.prof - 0.05), alu, sx * (MESA.larg / 2 - 0.02), MESA.y - 0.047, 0, g));
    // pernas tubulares, travessas e sapatas
    const hp = MESA.y - 0.072;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => {
      const x = sx * (MESA.larg / 2 - 0.06), z = sz * (MESA.prof / 2 - 0.06);
      m(new THREE.CylinderGeometry(0.014, 0.014, hp - 0.02, 14), alu, x, 0.02 + (hp - 0.02) / 2, z, g);
      m(new THREE.CylinderGeometry(0.02, 0.022, 0.02, 14), borr, x, 0.01, z, g);
    });
    [-1, 1].forEach(sx => { const x = sx * (MESA.larg / 2 - 0.06); m(new THREE.CylinderGeometry(0.009, 0.009, MESA.prof - 0.12, 10), alu, x, 0.16, 0, g).rotation.x = Math.PI / 2; });
    m(new THREE.CylinderGeometry(0.009, 0.009, MESA.larg - 0.12, 10), alu, 0, 0.16, 0, g).rotation.z = Math.PI / 2;
    // bobina de lançamento sobre o tampo, à esquerda do OTDR
    const bx = -0.4, bz = 0.03, bh = 0.045, by = MESA.y + bh / 2;
    m(new THREE.CylinderGeometry(0.075, 0.075, bh, 40), std(0x24282d, { roughness: 0.45 }), bx, by, bz, g);
    m(new THREE.TorusGeometry(0.05, 0.012, 10, 40), std(0xe6b52c, { roughness: 0.55 }), bx, by + bh / 2 - 0.012, bz, g).rotation.x = Math.PI / 2;
    m(new THREE.CylinderGeometry(0.0765, 0.0765, 0.004, 40), new THREE.MeshPhysicalMaterial({ color: 0xd9ecff, transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1 }), bx, by + bh / 2 + 0.002, bz, g);
    const cn = std(0x2fb35a, { roughness: 0.4 });
    m(new THREE.BoxGeometry(0.02, 0.012, 0.012), cn, bx + 0.083, by, bz, g); m(new THREE.BoxGeometry(0.02, 0.012, 0.012), cn, bx - 0.083, by, bz, g);
    // lanterna de LED no canto direito do tampo (luz quente de trabalho)
    const lx = 0.38, lz = -0.12;
    m(new THREE.CylinderGeometry(0.04, 0.045, 0.11, 24), std(0x1d1f22, { roughness: 0.5 }), lx, MESA.y + 0.055, lz, g);
    m(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 1.3 }), lx, MESA.y + 0.135, lz, g);
    m(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 24), std(0x1d1f22, { roughness: 0.5 }), lx, MESA.y + 0.166, lz, g);
    const lg = glow(0xffd29a, 0.35, 0.8); lg.position.set(lx, MESA.y + 0.135, lz); g.add(lg);
    const pl = new THREE.PointLight(0xffd7a8, 0.35, 1.6, 2); pl.position.set(lx, MESA.y + 0.2, lz); g.add(pl);
    sombra(g, true);
    const base = V(MESA.x, 0, MESA.z);
    M3._bobina = { entrada: base.clone().add(V(bx + 0.093, by, bz)), saida: base.clone().add(V(bx - 0.093, by, bz)), centro: base.clone().add(V(bx, by, bz)), raio: 0.075 };
    M3._mesa = { topo: MESA.y, x0: MESA.x - MESA.larg / 2, x1: MESA.x + MESA.larg / 2, z0: MESA.z - MESA.prof / 2, z1: MESA.z + MESA.prof / 2 };
  }
  // OTDR de campo robusto, carcaça azul com bordas chanfradas (extrusão com bisel), moldura emborrachada, cantoneiras
  // que protegem a tela, tela grande com vidro, coluna de teclas com START, portas no topo e pé de apoio traseiro
  const OTDR_W = 0.284, OTDR_H = 0.174, OTDR_INCL = -0.5, OTDR_X = -0.11, OTDR_Z = 0.0;
  function aparelho() {
    const g = new THREE.Group(); g.position.set(MESA.x + OTDR_X, MESA.y + 0.2, MESA.z + OTDR_Z); g.rotation.x = OTDR_INCL; S.add(g);
    const forma = new THREE.Shape(), w = OTDR_W / 2, h = OTDR_H / 2, r = 0.022;
    forma.moveTo(-w + r, -h); forma.lineTo(w - r, -h); forma.quadraticCurveTo(w, -h, w, -h + r); forma.lineTo(w, h - r); forma.quadraticCurveTo(w, h, w - r, h);
    forma.lineTo(-w + r, h); forma.quadraticCurveTo(-w, h, -w, h - r); forma.lineTo(-w, -h + r); forma.quadraticCurveTo(-w, -h, -w + r, -h);
    const geo = new THREE.ExtrudeGeometry(forma, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 5, curveSegments: 10 }); geo.translate(0, 0, -0.015);
    const azul = new THREE.MeshPhysicalMaterial({ color: 0x1b58ad, roughness: 0.42, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.4, envMapIntensity: 0.6 });
    const borracha = std(0x1b1d21, { roughness: 0.92 }), tecla = std(0x2a2e34, { roughness: 0.55 });
    m(geo, azul, 0, 0, 0, g);
    // moldura emborrachada atrás (faixa lateral) e cantoneiras (passam 6 mm à frente da tela: protegem numa queda)
    m(RB(OTDR_W + 0.022, OTDR_H + 0.022, 0.024, 0.012), borracha, 0, 0, -0.016, g);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => m(RB(0.046, 0.046, 0.054, 0.016), std(0x23272d, { roughness: 0.85 }), sx * (w - 0.004), sy * (h - 0.004), 0.0, g));
    // tela: moldura preta, painel com a interface (canvas) e vidro por cima
    const fz = 0.023;
    m(RB(0.204, 0.134, 0.004, 0.006), bas(0x040506), -0.032, 0.006, fz + 0.001, g);
    TELA = canvasTex(1600, 1000);
    const tela = m(new THREE.PlaneGeometry(0.19, 0.119), new THREE.MeshBasicMaterial({ map: TELA.t, toneMapped: false, fog: false }), -0.032, 0.006, fz + 0.0045, g);   // 1,5 mm à frente da moldura (frente em fz+0,003): sem briga de profundidade
    tela.material.color.setScalar(1.0);
    m(new THREE.PlaneGeometry(0.196, 0.125), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.025, roughness: 0.04, clearcoat: 1, depthWrite: false, envMapIntensity: ENV_K }), -0.032, 0.006, fz + 0.0052, g);
    // coluna de teclas à direita: liga, cursor (direcional) e START (anel azul aceso)
    const cxk = 0.104;
    m(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 20), tecla, cxk, 0.058, fz + 0.002, g).rotation.x = Math.PI / 2;
    m(new THREE.TorusGeometry(0.0095, 0.0016, 6, 24), std(0x3dff9a, { emissive: 0x3dff9a, emissiveIntensity: 1.2 }), cxk, 0.058, fz + 0.005, g);
    m(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 32), tecla, cxk, 0.012, fz + 0.002, g).rotation.x = Math.PI / 2;
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dy]) => m(new THREE.BoxGeometry(0.006, 0.006, 0.003), std(0x8a929c, { roughness: 0.4 }), cxk + dx * 0.012, 0.012 + dy * 0.012, fz + 0.0055, g));
    const botao = m(new THREE.CylinderGeometry(0.015, 0.015, 0.007, 32), std(0x22262b, { roughness: 0.4 }), cxk, -0.045, fz + 0.0025, g); botao.rotation.x = Math.PI / 2;
    const anel = new THREE.MeshStandardMaterial({ color: 0x19c3ff, emissive: 0x19c3ff, emissiveIntensity: 1.0, roughness: 0.3 });
    m(new THREE.TorusGeometry(0.0165, 0.0022, 8, 32), anel, cxk, -0.045, fz + 0.004, g);
    // rótulos impressos na carcaça (sem marca)
    const rot = canvasTex(512, 96); rot.g.fillStyle = '#d9e6f5'; rot.g.font = '700 46px Figtree, sans-serif'; rot.g.textBaseline = 'middle'; rot.g.fillText('OTDR  ·  1310 / 1550 nm', 8, 48); rot.t.needsUpdate = true;
    m(new THREE.PlaneGeometry(0.12, 0.0225), new THREE.MeshBasicMaterial({ map: rot.t, transparent: true }), -0.07, -0.072, fz + 0.0012, g);
    const st = canvasTex(256, 64); st.g.fillStyle = '#d9e6f5'; st.g.font = '800 44px Figtree, sans-serif'; st.g.textAlign = 'center'; st.g.textBaseline = 'middle'; st.g.fillText('START', 128, 34); st.t.needsUpdate = true;
    m(new THREE.PlaneGeometry(0.032, 0.008), new THREE.MeshBasicMaterial({ map: st.t, transparent: true }), cxk, -0.068, fz + 0.0012, g);
    // portas no topo: OTDR (conector APC verde com o cordão) e VFL (tampa vermelha)
    const porta = std(0x8a9096, { metalness: 0.8, roughness: 0.3 });
    m(new THREE.BoxGeometry(0.02, 0.012, 0.022), porta, -0.075, h + 0.012, 0.0, g);
    m(new THREE.BoxGeometry(0.014, 0.026, 0.014), std(0x2fb35a, { roughness: 0.4 }), -0.075, h + 0.031, 0.0, g);
    m(new THREE.CylinderGeometry(0.0045, 0.0065, 0.026, 12), std(0x2a8c48, { roughness: 0.5 }), -0.075, h + 0.057, 0.0, g);
    m(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 16), std(0xc0392b, { roughness: 0.5 }), -0.035, h + 0.013, 0.0, g);
    // assenta na mesa: o ponto mais baixo encosta no tampo (1 mm acima)
    g.updateMatrixWorld(true); const cx = new THREE.Box3().setFromObject(g);
    g.position.y += MESA.y + 0.001 - cx.min.y; g.updateMatrixWorld(true);
    const wl = (v) => g.localToWorld(v.clone());
    // pé de apoio: placa fina da traseira (alto do aparelho) até o tampo
    [-0.07, 0.07].forEach(dx => { const a = wl(V(dx, 0.05, -0.03)), b = V(a.x, MESA.y + 0.004, a.z - 0.1);
      const p = m(new THREE.BoxGeometry(0.03, 0.006, a.distanceTo(b)), std(0x2a2e34, { metalness: 0.4, roughness: 0.5 }), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); p.lookAt(b); p.castShadow = true; });
    sombra(g);
    // cordão amarelo: do conector sobe 2 cm e desce de lado até a entrada da bobina
    const topo = wl(V(-0.075, h + 0.07, 0.0)), sobe = wl(V(-0.08, h + 0.09, -0.01)), ent = M3._bobina.entrada;
    tubo([topo, sobe, V((sobe.x + ent.x) / 2, (sobe.y + ent.y) / 2 + 0.03, (sobe.z + ent.z) / 2), ent.clone().add(V(0.035, 0.02, 0)), ent], 0.0028, std(0xd6a92a, { roughness: 0.6 }), 48).castShadow = true;
    M3._otdr = { caixa: new THREE.Box3().setFromObject(g) };
    return { g, tela, botao, anel };
  }
  // interface do OTDR: cabeçalho, traço (desenhado até "ate"), cursor e a TABELA DE EVENTOS (o que o técnico reconhece)
  function desenhaTela(estado) {   // estado: { liga, ate, cursor, tabela }
    const g = TELA.g, w = 1600, h = 1000;
    g.fillStyle = '#050a12'; g.fillRect(0, 0, w, h);
    if (estado.liga <= 0) { TELA.t.needsUpdate = true; return; }
    g.globalAlpha = clamp(estado.liga);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1828'); gr.addColorStop(1, '#060c16'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#123459'; g.fillRect(0, 0, w, 90);
    g.font = '800 44px Figtree, sans-serif'; g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('OTDR', 36, 46);
    g.font = '600 34px Figtree, sans-serif'; g.fillStyle = '#9fd8ff'; g.fillText('1310 nm  ·  30 ns  ·  2 km', 180, 46);
    g.textAlign = 'right'; g.fillStyle = '#c9d6e4'; g.fillText('17:42', w - 130, 46);
    g.strokeStyle = '#3dff9a'; g.lineWidth = 4; g.strokeRect(w - 106, 30, 60, 32); g.fillStyle = '#3dff9a'; g.fillRect(w - 102, 34, 42, 24);
    desenhaTraco(g, 50, 140, 960, 640, { ate: estado.ate, cursor: estado.cursor });
    // tabela de eventos
    const tx = 1060, ty = 140, tw = 500;
    g.fillStyle = 'rgba(18,52,89,.55)'; g.fillRect(tx, ty, tw, 640);
    g.font = '800 30px Figtree, sans-serif'; g.fillStyle = '#9fd8ff'; g.textAlign = 'left'; g.fillText('EVENTOS', tx + 20, ty + 40);
    g.font = '700 26px Figtree, sans-serif'; g.fillStyle = '#7d93ab'; g.fillText('#', tx + 20, ty + 92); g.fillText('dist. (m)', tx + 70, ty + 92); g.fillText('perda', tx + 260, ty + 92); g.fillText('tipo', tx + 380, ty + 92);
    const ev = [['1', '0', '—', 'saída', '#c9d6e4', 0], ['2', '555,0', '0,55', 'conector', '#ffb020', 555], ['3', '1.015,0', '1,35', 'emenda', '#e8ecf2', 1015], ['4', '1.500,0', 'FIM', 'quebra', '#ff5a4d', 1500]];
    ev.forEach(([n, d, p, t, cor, mf], i) => { const y = ty + 150 + i * 92; const on = estado.tabela && estado.ate >= mf;
      g.globalAlpha = clamp(estado.liga) * (on ? 1 : 0.15);
      if (i === 3 && on) { g.fillStyle = 'rgba(255,90,77,.18)'; g.fillRect(tx + 8, y - 36, tw - 16, 72); }
      g.font = '700 32px Figtree, sans-serif'; g.fillStyle = cor; g.fillText(n, tx + 20, y); g.fillText(d, tx + 70, y); g.fillText(p, tx + 260, y); g.fillText(t, tx + 380, y); });
    g.globalAlpha = clamp(estado.liga);
    // rodapé: medindo... / resultado grande
    if (estado.ate >= 2000 && estado.cursor) {
      g.fillStyle = 'rgba(255,90,77,.16)'; g.fillRect(50, 830, 960, 130);
      g.font = '900 96px Figtree, sans-serif'; g.fillStyle = '#ff6a5d'; g.textAlign = 'left'; g.fillText('1.500,0 m', 80, 898);
      g.font = '700 36px Figtree, sans-serif'; g.fillStyle = '#ffd0cb'; g.textAlign = 'right'; g.fillText('fim da fibra', 990, 898);
    } else {
      g.font = '700 40px Figtree, sans-serif'; g.textAlign = 'left'; g.fillStyle = estado.ate >= 2000 ? '#3dff9a' : '#ffb020';
      g.fillText(estado.ate >= 2000 ? '● medição concluída' : '● medindo…  ' + Math.round(Math.min(estado.ate, 2000)) + ' m', 70, 895);
    }
    g.globalAlpha = 1; TELA.t.needsUpdate = true;
  }

  // ---------------------------------------------------------------- placas dos postes: número e distância até o rompimento
  const POSTE_INI_PLACA = 20;
  function placas() {
    const lista = [];
    for (let i = POSTE_INI_PLACA; i <= P_ROMPE; i++) {
      const k = canvasTex(512, 256), g = k.g, n = i + 1, dist = X_ROMPE - i * VAO, alvo = i === P_ROMPE;
      g.fillStyle = alvo ? 'rgba(120,16,12,.92)' : 'rgba(6,14,26,.88)'; g.beginPath(); g.roundRect(8, 8, 496, 240, 40); g.fill();
      g.strokeStyle = alvo ? '#ff5a4d' : 'rgba(127,220,255,.6)'; g.lineWidth = 8; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 64px Figtree, sans-serif'; g.fillStyle = alvo ? '#ffd0cb' : '#9fd8ff'; g.fillText('POSTE ' + n, 256, 82);
      g.font = '900 92px Figtree, sans-serif'; g.fillStyle = alvo ? '#ffffff' : '#e8ecf2'; g.fillText(dist.toLocaleString('pt-BR') + ' m', 256, 176);
      k.t.needsUpdate = true;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k.t, transparent: true, depthWrite: false, fog: false })); s.scale.set(6.0, 3.0, 1);
      s.position.set(i * VAO, 13.6, POSTE_Z); s.visible = false; S.add(s);
      lista.push({ s, i, dist, alvo });
    }
    return lista;
  }
  // final: escada encostada no poste 37 (topo por FORA do concreto), cones e capacete no acostamento
  function canteiro() {
    const x = P_ROMPE * VAO, g = new THREE.Group(); S.add(g);
    const alu = std(0xb5bbc1, { metalness: 0.8, roughness: 0.35 });
    const yTop = 5.0, zTop = POSTE_Z + raioPoste(yTop) + 0.06, zPe = POSTE_Z + 1.55;
    [-0.24, 0.24].forEach(dx => { const a = V(x + dx, 0.02, zPe), b = V(x + dx, yTop, zTop);
      const t = m(new THREE.BoxGeometry(0.03, 0.07, a.distanceTo(b)), alu, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, g); t.lookAt(b); });
    for (let k = 1; k < 17; k++) { const u = k / 17, p = V(x, lerp(0.02, yTop, u), lerp(zPe, zTop, u));
      m(new THREE.CylinderGeometry(0.014, 0.014, 0.48, 10), alu, p.x, p.y, p.z, g).rotation.z = Math.PI / 2; }
    m(new THREE.BoxGeometry(0.56, 0.05, 0.06), std(0x16181b, { roughness: 0.9 }), x, 0.025, zPe, g);
    const laranja = std(0xff6a1a, { roughness: 0.6 }), branco = std(0xf2f2f2, { roughness: 0.5 });
    [[-1.6, 1.2], [1.8, 1.0], [0.2, 2.1]].forEach(([dx, dz]) => { const c = new THREE.Group(); c.position.set(x + dx, 0, POSTE_Z + dz); g.add(c);
      m(new THREE.ConeGeometry(0.13, 0.5, 24), laranja, 0, 0.27, 0, c); m(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 24, 1, true), branco, 0, 0.3, 0, c);
      m(new THREE.BoxGeometry(0.34, 0.03, 0.34), std(0x1b1b1b), 0, 0.015, 0, c); });
    const cap = m(new THREE.SphereGeometry(0.14, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0xf5c518, { roughness: 0.35 }), x + 0.9, 0.0, POSTE_Z + 1.9, g);
    m(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 28), std(0xf5c518, { roughness: 0.35 }), x + 0.9, 0.006, POSTE_Z + 1.9, g);
    cap.position.y = 0.012; sombra(g, true);
    M3._escada = { x, yTop, zTop, zPe };
  }

  // ---------------------------------------------------------------- pulso de luz correndo no cabo (e o eco voltando)
  function pulso() {
    const s = glow(0xbff6ff, 0.8, 0); S.add(s); s.material.fog = false;
    const rastro = []; for (let i = 0; i < 18; i++) { const r = glow(0x19c3ff, 0.55 - i * 0.02, 0); r.material.fog = false; S.add(r); rastro.push(r); }
    const ecos = []; for (let i = 0; i < 14; i++) { const e = glow(0xffa94d, 0.35, 0); e.material.fog = false; S.add(e); ecos.push(e); }
    function em(x, op, volta) {
      const L = X_ROMPE, curva = CABO.curvaRota, u = (x0) => clamp(x0 / L), sent = volta ? -1 : 1;
      s.position.copy(curva.getPointAt(u(x))); s.material.opacity = op; s.material.color.set(volta ? 0xffc27a : 0xbff6ff); M3._pPulso = s.position;
      rastro.forEach((r, i) => { const xr = x - sent * (i + 1) * 1.2; r.position.copy(curva.getPointAt(u(xr))); r.material.opacity = xr > 0 && xr < L ? op * 0.5 * (1 - i / 18) : 0; r.material.color.set(volta ? 0xffa94d : 0x19c3ff); });
      ecos.forEach((e, i) => { const xe = x - 14 - i * 11 - ((x * 0.7) % 11); e.position.copy(curva.getPointAt(u(xe))); e.material.opacity = !volta && xe > 2 ? op * 0.8 * (1 - i / 14) : 0; });
    }
    em(0, 0); return { em };
  }

  // ---------------------------------------------------------------- HUD preso à câmera: faixa (traço / conta / desconto / poste)
  function painel() {
    const k = canvasTex(1500, 540);
    const D = 1, alt = 2 * Math.tan(THREE.MathUtils.degToRad(C.fov / 2)) * D, larg = alt * C.aspect;
    const pw = larg * 0.9, ph = pw * 540 / 1500;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: k.t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    pl.material.color.setScalar(1.15); pl.renderOrder = 20; C.add(pl);
    pl.position.set(0, alt * (0.5 - 0.47), -D);   // faixa com centro a 47% da altura: abaixo do título, acima da marca d'água e da legenda
    pl.visible = false;
    return { k, pl, ult: '' };
  }
  function fundoPainel(g, w, h, cor) {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(5,11,20,.84)'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 40); g.fill();
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(25,195,255,.10)'); gr.addColorStop(1, 'rgba(25,195,255,0)'); g.fillStyle = gr; g.fill();
    g.strokeStyle = cor || 'rgba(127,220,255,.5)'; g.lineWidth = 4; g.stroke();
  }
  // metros de rota -> metros de fibra (soma a descida e as sobras já passadas): o traço anda junto com o pulso
  function fibraDaRota(x) { let mf = x + DESCIDA; for (const p of POSTES_SOBRA) if (x > p * VAO) mf += SOBRA; return mf; }
  function desenhaPainel(modo, o) {   // modo: 'traco' | 'conta' | 'desconto' | 'poste'
    const chave = modo + JSON.stringify(o); if (chave === PAINEL.ult) return; PAINEL.ult = chave;
    const g = PAINEL.k.g, w = 1500, h = 540;
    g.textBaseline = 'middle';
    if (modo === 'traco') {
      fundoPainel(g, w, h, o.quebra ? 'rgba(255,90,77,.8)' : null);
      g.font = '800 40px Figtree, sans-serif'; g.fillStyle = '#7fdcff'; g.textAlign = 'left'; g.fillText('TRAÇO  ·  o ponto do gráfico = o pulso no cabo', 60, 62);
      desenhaTraco(g, 70, 110, w - 140, 330, { ate: o.ate });
      if (o.quebra) { const x = 70 + (w - 140) * EV.C / 2000; g.fillStyle = '#ff5a4d'; g.beginPath(); g.roundRect(x - 230, 118, 230, 64, 18); g.fill();
        g.font = '900 40px Figtree, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('QUEBROU', x - 115, 152); }
    } else if (modo === 'conta') {
      fundoPainel(g, w, h);
      const itens = [['15 µs', '#ffb020'], ['÷ 2', '#7fdcff'], ['= 1,5 km', '#19c3ff']];
      g.font = '700 40px Figtree, sans-serif'; g.fillStyle = '#9fb0c4'; g.textAlign = 'center'; g.fillText('luz na fibra ≈ 200.000 km/s  ·  ida e volta', w / 2, 80);
      const xs = [270, 640, 1110];
      itens.forEach(([t, cor], i) => { const on = o.passo > i; g.globalAlpha = on ? 1 : 0.12; g.font = `900 ${i === 2 ? 170 : 150}px Figtree, sans-serif`; g.fillStyle = cor; g.fillText(t, xs[i], 300); });
      g.globalAlpha = 1;
    } else if (modo === 'desconto') {
      fundoPainel(g, w, h);
      const linhas = [['cursor do OTDR', '1.500 m', '#e8ecf2'], ['− descida até a mesa', '15 m', '#ffb020'], ['− sobras enroladas (2 × 20 m)', '40 m', '#ffb020']];
      linhas.forEach(([a, b, cor], i) => { const y = 80 + i * 92; g.globalAlpha = o.passo > i ? 1 : 0.15;
        g.font = '600 46px Figtree, sans-serif'; g.fillStyle = '#c9d2df'; g.textAlign = 'left'; g.fillText(a, 60, y);
        g.font = '800 54px Figtree, sans-serif'; g.fillStyle = cor; g.textAlign = 'right'; g.fillText(b, w - 60, y); });
      g.globalAlpha = o.passo > 3 ? 1 : 0.12; g.strokeStyle = 'rgba(127,220,255,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 352); g.lineTo(w - 60, 352); g.stroke();
      g.font = '700 50px Figtree, sans-serif'; g.fillStyle = '#e8ecf2'; g.textAlign = 'left'; g.fillText('pela rota dos postes', 60, 440);
      g.font = '900 120px Figtree, sans-serif'; g.fillStyle = '#19c3ff'; g.textAlign = 'right'; g.fillText('1.445 m', w - 60, 440);
      g.globalAlpha = 1;
    } else if (modo === 'cta') {
      fundoPainel(g, w, h, 'rgba(61,255,154,.75)');
      g.textAlign = 'center'; g.font = '900 210px Figtree, sans-serif'; g.fillStyle = '#3dff9a'; g.fillText('SIGA', w / 2, 200);
      g.font = '800 84px Figtree, sans-serif'; g.fillStyle = '#ffffff'; g.fillText('para aprender', w / 2, 352);
      g.fillStyle = '#19c3ff'; g.fillText('redes na prática!', w / 2, 452);
    } else {   // poste: contador correndo poste a poste com a distância até o rompimento
      const alvo = o.n === P_ROMPE + 1;
      fundoPainel(g, w, h, alvo ? 'rgba(255,90,77,.9)' : null);
      g.textAlign = 'center'; g.font = '800 48px Figtree, sans-serif'; g.fillStyle = alvo ? '#ffb3ab' : '#7fdcff'; g.fillText(alvo ? 'SOBE NESTE' : 'DISTÂNCIA ATÉ O ROMPIMENTO', w / 2, 80);
      g.font = '900 200px Figtree, sans-serif'; g.fillStyle = alvo ? '#ff6a5d' : '#ffffff'; g.fillText('POSTE ' + o.n, w / 2, 255);
      g.font = '800 92px Figtree, sans-serif'; g.fillStyle = alvo ? '#ffffff' : '#19c3ff'; g.fillText(o.dist.toLocaleString('pt-BR') + ' m', w / 2, 430);
    }
    PAINEL.k.t.needsUpdate = true;
  }
  // ---------------------------------------------------------------- pós-processamento: bloom, ACES, vinheta, grão
  function posProcesso() {
    const pr = R.getPixelRatio(), w = Math.round(W * pr), h = Math.round(H * pr);
    const op = { type: THREE.HalfFloatType };
    const rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: 4 }, op));
    const meio = [new THREE.WebGLRenderTarget(w >> 1, h >> 1, op), new THREE.WebGLRenderTarget(w >> 1, h >> 1, op)];
    const quarto = [new THREE.WebGLRenderTarget(w >> 2, h >> 2, op), new THREE.WebGLRenderTarget(w >> 2, h >> 2, op)];
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const claro = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, lim: { value: 1.0 } }, vertexShader: vs,
      fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float lim; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(lim, lim + 0.6, l), 1.0); }' });
    const borra = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 dir;
        void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227;
          c += (texture2D(t, vUv + dir * 1.38).rgb + texture2D(t, vUv - dir * 1.38).rgb) * 0.316;
          c += (texture2D(t, vUv + dir * 3.23).rgb + texture2D(t, vUv - dir * 3.23).rgb) * 0.070;
          gl_FragColor = vec4(c, 1.0); }` });
    const final = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, b1: { value: meio[0].texture }, b2: { value: quarto[0].texture }, escurece: { value: 0 }, grao: { value: 0 }, expo: { value: 1.05 } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, b1, b2; uniform float escurece, grao, expo;
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main(){
          vec3 c = texture2D(t, vUv).rgb + texture2D(b1, vUv).rgb * 0.35 + texture2D(b2, vUv).rgb * 0.55;
          c = aces(c * expo);
          vec2 q = vUv - 0.5; q.x *= 0.62; float v = smoothstep(0.85, 0.2, length(q));
          c *= mix(0.62, 1.0, v); c *= 1.0 - escurece;
          c = srgb(c);
          float n = fract(sin(dot(vUv * 1000.0 + grao, vec2(12.9898, 78.233))) * 43758.5453);
          c += (n - 0.5) * 0.022;
          gl_FragColor = vec4(c, 1.0); }` });
    // o HUD fica fora do pós (não pode borrar nem escurecer): renderizado por cima, já em sRGB
    const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc2 = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc2.add(quad);
    function passa(mat, alvo) { quad.material = mat; R.setRenderTarget(alvo); R.render(sc2, cam2); }
    function desenha(escurece, t) {
      const hud = PAINEL.pl.visible; PAINEL.pl.visible = false;
      R.setRenderTarget(rt); R.render(S, C);
      claro.uniforms.t.value = rt.texture; passa(claro, meio[0]);
      [[meio, 1 / (w >> 1), 1 / (h >> 1)], [quarto, 1 / (w >> 2), 1 / (h >> 2)]].forEach(([par, dx, dy], nivel) => {
        if (nivel === 1) { borra.uniforms.t.value = meio[0].texture; borra.uniforms.dir.value.set(0, 0); passa(borra, quarto[0]); }
        for (let i = 0; i < 2; i++) {
          borra.uniforms.t.value = par[0].texture; borra.uniforms.dir.value.set(dx * (1 + i), 0); passa(borra, par[1]);
          borra.uniforms.t.value = par[1].texture; borra.uniforms.dir.value.set(0, dy * (1 + i)); passa(borra, par[0]);
        }
      });
      final.uniforms.escurece.value = escurece; final.uniforms.grao.value = (t * 24) % 97;
      passa(final, null);
      if (hud) {   // painel por cima, sem névoa nem pós (cores do canvas como estão)
        PAINEL.pl.visible = true; const vis = []; S.children.forEach(o => { if (o !== C) { vis.push([o, o.visible]); o.visible = false; } });
        const bg = S.background; R.autoClear = false; R.outputColorSpace = THREE.SRGBColorSpace; R.render(S, C); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = true;
        vis.forEach(([o, v]) => { o.visible = v; }); S.background = bg;
      }
    }
    return { desenha };
  }

  // ---------------------------------------------------------------- câmera: um plano em movimento por cena
  const cam = (pos, alvo) => ({ pos, alvo });
  const mistura = (a, b, k) => cam(a.pos.clone().lerp(b.pos, k), a.alvo.clone().lerp(b.alvo, k));
  const telaCentro = () => OTDR.g.localToWorld(V(-0.032, 0.006, 0.026));
  const telaNormal = () => V(0, Math.sin(-OTDR_INCL), Math.cos(-OTDR_INCL));
  const telaPos = (dist) => { const c = telaCentro(); return cam(c.clone().addScaledVector(telaNormal(), dist), c.clone().add(V(0.0, 0.045, -0.025))); };   // alvo acima da tela: o aparelho fica abaixo do título
  const T_ESTALO = 0.95;
  function plano(id, lt, d, seg) {
    const u = clamp(lt / d), s = suave(u);
    switch (id) {
      case 'gancho': {   // close no vão: o galho cai, o cabo estala, a ponta exposta brilha; depois recua e mostra a fileira de postes
        const p = M3._pontaA || pontoCabo(X_ROMPE);
        const perto = cam(V(X_ROMPE - 2.6, 5.5, CABO_Z + 2.6), V(X_ROMPE + 0.4, 5.9, CABO_Z - 0.3));
        const ponta = cam(p.clone().add(V(-0.55, -0.45, 0.8)), p.clone().add(V(0.05, 0.12, -0.05)));
        const longe = cam(V(X_ROMPE - 70, 15, 30), V(X_ROMPE + 90, 3, POSTE_Z - 8));
        if (lt < T_ESTALO + 0.15) return perto;
        if (lt < T_ESTALO + 1.0) return mistura(perto, ponta, ease((lt - T_ESTALO - 0.15) / 0.5));
        return mistura(ponta, longe, ease((lt - T_ESTALO - 1.0) / Math.max(0.6, d - T_ESTALO - 1.1)));
      }
      case 'start': {    // do lado da mesa até a tela do OTDR; o dedo aperta START e o resultado aparece
        const c0 = OTDR.g.position, largo = cam(c0.clone().add(V(0.55, 0.42, 0.75)), c0.clone().add(V(-0.05, 0.03, 0)));
        return mistura(largo, telaPos(0.9), ease(clamp(lt / Math.max(1, d * 0.55))));
      }
      case 'mapa': {     // segue o pulso no cabo, com o céu atrás; a faixa do traço anda junto
        const k = ease(clamp(lt / 0.9)), xp = M3._pPulso ? M3._pPulso.x : 0;
        const voo = cam(V(xp - 11, 4.6, POSTE_Z + 7.5), V(xp + 4, 6.6, POSTE_Z));
        return mistura(telaPos(0.9), voo, k);
      }
      case 'conta': {    // plano lateral do vão com o pulso indo e voltando
        return cam(V(700 - 30 + 40 * s, 7.5, POSTE_Z + 26), V(720 + 40 * s, 6.2, POSTE_Z));
      }
      case 'macete': {   // a bobina de sobra acende; o drone corre a fileira com as placas e trava no 37; fecha na ponta exposta
        const tVoo = M3._tVoo, tTrava = M3._tTrava;
        const sobra = cam(V(POSTES_SOBRA[1] * VAO - 5, 5.6, POSTE_Z + 6), V(POSTES_SOBRA[1] * VAO, 5.3, POSTE_Z));
        const xIni = POSTE_INI_PLACA * VAO - 20, xFim = P_ROMPE * VAO;
        const kv = ease(clamp((lt - tVoo) / Math.max(0.8, tTrava - tVoo)));
        const xv = lerp(xIni, xFim, kv);
        const voo = cam(V(xv - 26, 13, POSTE_Z + 22), V(xv + 6, 10.5, POSTE_Z));
        const p = M3._pontaA || pontoCabo(X_ROMPE);
        const ponta = cam(p.clone().add(V(-0.55, -0.45, 0.8)), p.clone().add(V(0.05, 0.12, -0.05)));
        if (lt < tVoo) return sobra;
        if (lt < tVoo + 0.5) return mistura(sobra, voo, ease((lt - tVoo) / 0.5));
        if (lt < tTrava + 0.8) return voo;
        return mistura(voo, ponta, ease((lt - tTrava - 0.8) / 0.8));
      }
      case 'final': {    // pé do poste 37 com a escada e os cones; a placa do 37 em cima
        const x = P_ROMPE * VAO;
        return cam(V(x - 7 + 1.5 * s, 2.0 + 0.6 * s, POSTE_Z + 9 - 1.5 * s), V(x + 0.5, 4.2, POSTE_Z));
      }
      default: return cam(V(X_ROMPE - 70, 15, 30), V(X_ROMPE + 90, 3, POSTE_Z - 8));
    }
  }

  // ---------------------------------------------------------------- render
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'final';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    // galho e cabo: no gancho o galho desce, encosta, o cabo verga e estala; depois o cabo fica rompido
    if (id === 'gancho') {
      const kq = ease(clamp(lt / (T_ESTALO - 0.25)));
      if (lt < T_ESTALO) { GALHO(lerp(0.05, GALHO_ENCOSTA, kq)); PONTAS.mostra('inteiro', 0, 0.35 * clamp((lt - (T_ESTALO - 0.3)) / 0.3)); }
      else { GALHO(lerp(GALHO_ENCOSTA, 0.5, ease((lt - T_ESTALO) / 0.6))); PONTAS.mostra('rompido', lt - T_ESTALO); }
    } else { GALHO(0.5); PONTAS.mostra('rompido', 8 + lt); }
    FLASH.material.opacity = id === 'gancho' && lt >= T_ESTALO ? Math.exp(-(lt - T_ESTALO) * 6) : 0;
    // tela do OTDR
    let tela = { liga: 1, ate: 2000, cursor: true, tabela: true };
    if (id === 'gancho') tela = { liga: 0, ate: 0 };
    else if (id === 'start') { const tS = Math.min(d * 0.45, quando(seg, 'start') + 0.1); M3._tStart = tS;
      tela = { liga: clamp((lt - tS + 0.2) / 0.3), ate: 2000 * ease(clamp((lt - tS) / 0.9)), cursor: lt > tS + 1.0, tabela: true }; }
    desenhaTela(tela);
    // botão START afunda e o anel acende no aperto
    const tS = M3._tStart || 0, aperto = id === 'start' ? Math.exp(-Math.pow((lt - tS) / 0.12, 2)) : 0;
    OTDR.botao.position.z = 0.023 + 0.0025 - 0.0025 * aperto; OTDR.anel.emissiveIntensity = 1.0 + 3.5 * aperto;
    // pulso no cabo
    let xP = 0, opP = 0, volta = false;
    if (id === 'mapa') { const k = clamp((lt - 0.4) / (d * 0.82)); xP = 10 + k * (X_ROMPE - 10); opP = k > 0 && k < 1 ? 1 : 0; }
    else if (id === 'conta') { const k = (lt * 0.55) % 1; volta = k > 0.5; xP = 600 + 240 * (volta ? 2 - 2 * k : 2 * k); opP = 1; }
    PULSO.em(xP, opP, volta);
    // HUD
    let escurece = 0; PAINEL.pl.visible = false;
    const entra = clamp(lt / 0.35);
    if (id === 'mapa') {
      const mf = opP > 0 || lt > 1 ? fibraDaRota(xP) : 0, quebra = xP >= X_ROMPE - 1 || lt > 0.4 + d * 0.82;
      desenhaPainel('traco', { ate: quebra ? 2000 : Math.round(mf / 4) * 4, quebra }); PAINEL.pl.visible = lt > 0.6; escurece = 0.25 * entra;
    } else if (id === 'conta') {
      const marcos = [quando(seg, 'quinze') - 0.1, quando(seg, 'divide') - 0.1, quando(seg, 'quilometro') - 0.2];
      desenhaPainel('conta', { passo: marcos.filter(tm => lt >= tm).length }); PAINEL.pl.visible = true; escurece = 0.35 * entra;
    } else if (id === 'macete') {
      M3._tVoo = Math.min(d * 0.5, quando(seg, 'postes') + 0.3); M3._tTrava = Math.min(d - 1.8, quando(seg, 'trinta') + 0.1);
      if (lt < M3._tVoo) {
        const marcos = [0.2, quando(seg, 'descida') - 0.2, quando(seg, 'sobras') - 0.2, quando(seg, 'postes') - 0.1];
        desenhaPainel('desconto', { passo: marcos.filter(tm => lt >= tm).length }); PAINEL.pl.visible = true; escurece = 0.3;
      } else if (lt < M3._tTrava + 0.8) {
        const kv = ease(clamp((lt - M3._tVoo) / Math.max(0.8, M3._tTrava - M3._tVoo))), xv = lerp(POSTE_INI_PLACA * VAO - 20, P_ROMPE * VAO, kv);
        const i = Math.max(POSTE_INI_PLACA, Math.min(P_ROMPE, Math.round(xv / VAO)));
        desenhaPainel('poste', { n: i + 1, dist: X_ROMPE - i * VAO }); PAINEL.pl.visible = true; escurece = 0.15;
      }
    } else if (id === 'final') {   // CTA escrito quando a fala chega em "segue"
      const tC = Math.min(d * 0.55, quando(seg, 'segue') - 0.15);
      if (lt >= tC) { desenhaPainel('cta', {}); PAINEL.pl.visible = true; escurece = 0.3 * clamp((lt - tC) / 0.3); }
    }
    // sobras acendem quando a fala diz "sobras"; placas dos postes só no macete e no final (a do 37)
    const kS = id === 'macete' ? clamp((lt - quando(seg, 'sobras') + 0.3) / 0.4) : 0;
    RESERVAS.forEach(r => { const p = 0.7 + 0.3 * Math.sin(t * 6); r.anel.material.opacity = kS * p; r.brilho.material.opacity = kS * 0.8 * p; });
    PLACAS.forEach(pl => { pl.s.visible = (id === 'macete' && lt >= (M3._tVoo || 0)) || (id === 'final' && pl.alvo); });
    // câmera e sombra
    const c = M3.camConferencia ? cam(M3.camConferencia.pos.clone(), M3.camConferencia.alvo.clone()) : plano(id, lt, d, seg);   // câmera livre só para conferir (crivo)
    C.near = Math.min(0.5, Math.max(0.01, c.pos.distanceTo(c.alvo) * 0.03)); C.updateProjectionMatrix();
    C.position.copy(c.pos); C.lookAt(c.alvo); C.updateMatrixWorld(true);
    const foco = c.pos.clone().lerp(c.alvo, c.pos.distanceTo(c.alvo) > 200 ? 0.15 : 0.6), dc = C.position.distanceTo(c.alvo);
    luzEm(foco, C.position.y > 30 ? 220 : dc < 2 ? 2.5 : dc < 12 ? 14 : 40);
    M3._ceu.position.copy(C.position);
    POS.desenha(escurece, t);
  };
  // para o crivo 3D (câmera e luz) e para a auditoria de colisões
  M3.cena = function () { return { S: S, C: C, R: R }; };
  M3.V = V; M3.raioPoste = (y) => raioPoste(y); M3.pontoCabo = (x) => pontoCabo(x);
  M3.medidas = { POSTE_Z, CABO_Z, FIBRA_Y, VAO, POSTES_SOBRA, Y_RES, Z_RES, MESA, X_ROMPE, P_ROMPE, GALHO_PIV, GALHO_ENCOSTA, REDE_Y };
  M3.cabo = () => CABO;
  // auditoria de colisões (roda no navegador; o prints_cena imprime no log): folgas em metros, positivas = sem encostar
  M3.auditoria = function () {
    const out = {}, P = (x) => Math.round(x * 1000) / 1000;
    let pior = 9; for (const p of CABO.curvaRota.getSpacedPoints(20000).concat(CABO.desce)) { const i = Math.round(p.x / VAO); if (Math.abs(p.x - i * VAO) > 0.5 || p.y > 11) continue;
      pior = Math.min(pior, Math.hypot(p.x - i * VAO, p.z - POSTE_Z) - raioPoste(p.y) - 0.03); }
    out.cabo_x_poste = P(pior);
    let pc = 9; for (const p of CABO.cord) { if (p.x > 0.6 || p.y < 0.02) continue; pc = Math.min(pc, Math.hypot(p.x, p.z - POSTE_Z) - raioPoste(p.y) - 0.009); }
    out.cordao_x_poste = P(pc);
    const cx = M3._otdr.caixa, b = M3._bobina, me = M3._mesa;
    out.otdr_acima_do_tampo = P(cx.min.y - me.topo);
    out.otdr_dentro_do_tampo = cx.min.x > me.x0 && cx.max.x < me.x1 && cx.min.z > me.z0 && cx.max.z < me.z1;
    out.otdr_x_bobina = P(cx.min.x - (b.centro.x + b.raio));
    // galho: ponto mais alto da trajetória sobre a faixa dos fios (z de -6,2 a -4,2) tem de ficar abaixo dos fios
    let gal = 9; for (let k = 0; k <= 20; k++) { const ang = lerp(0.05, 0.5, k / 20); for (let dd = 0; dd <= 9.5; dd += 0.1) {
      const z = GALHO_PIV.z + dd * Math.cos(ang), y = GALHO_PIV.y - dd * Math.sin(ang); if (z > -6.3 && z < -4.1) gal = Math.min(gal, (REDE_Y + 0.1 - 0.6) - (y + 0.5)); } }
    out.galho_abaixo_dos_fios = P(gal);
    const e = M3._escada; out.escada_x_poste = P(e.zTop - POSTE_Z - raioPoste(e.yTop) - 0.014);
    return out;
  };
  window.VIDEO3D = window.VIDEO3D || {};
  window.VIDEO3D.reel_otdr = M3;
})();
