/* Cena própria do episódio #16 da série "Redes na Prática" (Sem DNS, sem internet) — 10/12.
   Feita em código (Three.js), como uma MAQUETE em camadas na vertical (o #14 foi a mesa do escritório, o #15 a sala):
   - embaixo, o quarto/escritório do cliente em corte (piso e duas paredes baixas): mesa, monitor e roteador; a tela
     mostra o que o técnico vê (site que não abre com ping respondendo, o teste, nslookup, flushdns, página do roteador);
   - no meio, o cabo sobe para o poste e vai ao prédio do PROVEDOR, com a fachada aberta mostrando o servidor DNS;
   - em cima, o globo da internet com as três torres da consulta: raiz, .br e o servidor do domínio (exemplo.com.br).
   A pergunta e a resposta correm como pacotes de luz: monitor -> roteador -> provedor -> raiz -> .br -> domínio e de
   volta; quando o DNS do provedor cai, ele fica vermelho e a pergunta morre ali.
   Tudo é função do tempo t (o render pede quadros fora de ordem): nada de sorteio, só hash. */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, CENA, MONT, RTLEDS, DNSLEDS, DNSPLACA, PULSOS, CABO, ARCOS, ET, TORRES, CACHE, REDE;
  const VERDE = 0x2fd36b, AMBAR = 0xffa31a, VERMELHO = 0xff3a3a, LUZ = 0x9ff6ff, CIANO = 0x19c3ff, ROXO = 0xb06bff;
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

  // ---------------------------------------------------------------- posições (metros): quarto embaixo, provedor no meio, globo em cima
  const MURO = 1.1, MESA_Y = 0.75, MON = V(-0.15, MESA_Y, -0.62), RT = V(0.42, MESA_Y, -0.72);
  const POSTE = V(-0.9, 0, -2.4), POSTE_H = 3.2;   // à esquerda: fora da linha da câmera que olha o provedor (prints 1)
  const PROV = { c: V(1.3, 0, -5.6), w: 2.6, h: 2.9, d: 1.8 }, RACK = V(1.3, 0, -5.7);
  const GLOBO = { c: V(0.4, 7.6, -15), r: 3.6 };
  const DIRS = { raiz: V(-0.62, 0.72, 0.32), br: V(0.0, 0.8, 0.6), dom: V(0.66, 0.7, 0.3) };
  // 10/12 (pedido do usuário): não existe um DNS só. Servidores espalhados pelo globo (lat, lon a partir da frente):
  // o do provedor (perto do cliente), as cópias do DNS público (mesmo endereço, vários lugares) e os de outras redes
  const VOCE = [-15, -32];
  const NOS = [
    { k: 'prov', ll: [-24, -20], tipo: 'prov' }, { k: 'pub_perto', ll: [-2, -46], tipo: 'pub' }, { k: 'pub_longe', ll: [28, 36], tipo: 'pub' },
    { ll: [22, -12], tipo: 'pub' }, { ll: [6, 58], tipo: 'pub' }, { ll: [-32, 44], tipo: 'pub' }, { ll: [14, -62], tipo: 'pub' },
    { ll: [8, 14], tipo: 'outro' }, { ll: [-40, 8], tipo: 'outro' }, { ll: [-6, 30], tipo: 'outro' }, { ll: [-28, -62], tipo: 'outro' }, { ll: [32, 6], tipo: 'outro' },
  ];
  const dirLL = ([la, lo]) => { const a = la * Math.PI / 180, b = lo * Math.PI / 180; return V(Math.sin(b) * Math.cos(a), Math.sin(a), Math.cos(b) * Math.cos(a)); };

  const M3 = { on: false };
  M3.PECAS = ['pc', 'globo', 'roteador', 'terminal', 'final'];
  let MON_TELA, MON_N;
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x070a12); S.fog = new THREE.Fog(0x070a12, 14, 40);
    CENA = new THREE.Group(); S.add(CENA);
    M3._solidos = []; M3._moveis = []; M3._cabos = [];
    luzes(); quarto(); MONT = monitor(); RTLEDS = roteador(); poste(); provedor(); TORRES = globo(); REDE = nosDns();
    CABO = cabos(); ARCOS = arcos();
    PULSOS = []; for (let i = 0; i < 60; i++) { const s = glow(LUZ, 0.05, 0); s.visible = false; CENA.add(s); PULSOS.push(s); }
    ET = { raiz: etiqueta(), br: etiqueta(), dom: etiqueta(), dns: etiqueta(900), rt: etiqueta(900), pc: etiqueta(900), prov: etiqueta(900), pub: etiqueta(900), longe: etiqueta(900), voce: etiqueta() };
    CACHE = etiqueta(1100);
    // tudo o que fica atrás do quarto (poste, provedor, globo e o cabo da rua): some nos closes do monitor (prints 2:
    // a placa do provedor e o cabo aéreo cruzavam o título)
    M3._longe = CENA.children.filter(o => o.position.z < -1.5).concat([CABO.rua.malha]);
    CENA.updateMatrixWorld(true);
    MON_TELA = new THREE.Vector3(); M3._monTela.getWorldPosition(MON_TELA);
    MON_N = V(0, 0, 1).applyQuaternion(M3._monTela.getWorldQuaternion(new THREE.Quaternion())).normalize();
    C = new THREE.PerspectiveCamera(PORT ? 50 : 38, W / H, 0.01, 80);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.1, W, H);
    S.add(C);
    M3.colisao = { solidos: M3._solidos, moveis: M3._moveis };
    M3.on = true; return cv;
  };

  function luzes() {
    CENA.add(new THREE.HemisphereLight(0xcfdcf0, 0x1a1c22, 0.85));
    const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(3, 8, 6); CENA.add(sol);
    const qt = new THREE.PointLight(0xffd6a6, 3, 4, 1.5); qt.position.set(-0.4, 1.9, 0.4); CENA.add(qt);
    const pv = new THREE.PointLight(CIANO, 6, 6, 1.4); pv.position.set(PROV.c.x, 1.6, PROV.c.z + PROV.d / 2 + 0.8); CENA.add(pv); M3._pv = pv;
    const gl = new THREE.PointLight(CIANO, 30, 14, 1.2); gl.position.set(GLOBO.c.x, GLOBO.c.y + 1, GLOBO.c.z + GLOBO.r + 3); CENA.add(gl);
  }
  // o quarto em corte: piso de madeira, duas paredes baixas (não escondem o provedor atrás), mesa, cadeira
  function quarto() {
    const g = new THREE.Group(); CENA.add(g); g.userData.nome = 'quarto';
    const piso = tex(512, 512, (q) => { for (let i = 0; i < 8; i++) { q.fillStyle = i % 2 ? '#7a573b' : '#6d4c33'; q.fillRect(0, i * 64, 512, 64); q.fillStyle = 'rgba(0,0,0,.3)'; q.fillRect(0, i * 64, 512, 2); } for (let i = 0; i < 300; i++) { q.fillStyle = `rgba(40,25,15,${0.05 + hash(i) * 0.06})`; q.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 40, 1); } }, [2, 2]);
    m(new THREE.BoxGeometry(2.4, 0.06, 1.9), std(0xffffff, { map: piso, roughness: 0.7 }), 0, -0.03, -0.05, g);
    const par = std(0x56627a, { roughness: 0.95 });
    m(new THREE.BoxGeometry(2.4, MURO, 0.06), par, 0, MURO / 2, -1.03, g);
    m(new THREE.BoxGeometry(0.06, MURO, 1.9), par, -1.23, MURO / 2, -0.05, g);
    m(new THREE.BoxGeometry(2.42, 0.02, 0.08), std(0xe9e4da), 0, MURO + 0.01, -1.03, g);   // acabamento do corte
    m(new THREE.BoxGeometry(0.08, 0.02, 1.92), std(0xe9e4da), -1.23, MURO + 0.01, -0.05, g);
    // mesa
    m(RB(1.3, 0.035, 0.62, 0.008), std(0xe2dccf, { roughness: 0.5 }), 0, MESA_Y - 0.0175, -0.66, g);
    [[-0.6, -0.4], [0.6, -0.4], [-0.6, -0.92], [0.6, -0.92]].forEach(([x, z]) => m(new THREE.BoxGeometry(0.035, MESA_Y - 0.035, 0.035), std(0x2a2d33, { metalness: 0.4 }), x, (MESA_Y - 0.035) / 2, z, g));
    m(RB(0.44, 0.018, 0.14, 0.004), std(0x24262b), -0.15, MESA_Y + 0.009, -0.38, g);   // teclado
    m(RB(0.06, 0.02, 0.1, 0.01), std(0x24262b), 0.18, MESA_Y + 0.01, -0.38, g);        // mouse
    // cadeira
    m(RB(0.46, 0.06, 0.44, 0.02), std(0x2a2f3a), -0.12, 0.46, 0.05, g);
    m(RB(0.46, 0.5, 0.05, 0.02), std(0x2a2f3a), -0.12, 0.76, 0.27, g);
    m(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 10), std(0x1a1c20, { metalness: 0.5 }), -0.12, 0.22, 0.05, g);
    M3._solidos.push(g);
  }
  function linhaMono(q, txt, x, y, cor, tam) { q.fillStyle = cor; q.font = `bold ${tam || 40}px "DejaVu Sans Mono", monospace`; q.fillText(txt, x, y); }
  function monitor() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(MON); g.userData.nome = 'monitor';
    m(RB(0.22, 0.012, 0.15, 0.004), std(0x1d2026, { metalness: 0.4 }), 0, 0.006, 0, g);
    m(new THREE.BoxGeometry(0.03, 0.17, 0.02), std(0x1d2026, { metalness: 0.4 }), 0, 0.09, -0.03, g);
    m(RB(0.62, 0.37, 0.025, 0.008), std(0x111318, { roughness: 0.4 }), 0, 0.34, -0.015, g);
    const t = tela(1280, 760);
    M3._monTela = m(new THREE.PlaneGeometry(0.59, 0.345), bas(0xffffff, { map: t.k.t, toneMapped: false }), 0, 0.34, -0.0005, g);
    M3._solidos.push(g);
    const cmd = (q, y0) => { q.fillStyle = '#0b0f16'; q.fillRect(0, y0, 1280, 760 - y0); q.fillStyle = '#1c2a40'; q.fillRect(0, y0, 1280, 64); linhaMono(q, 'Prompt de Comando', 24, y0 + 44, '#9fc4ff', 32); };
    const nav = (q, h, ok) => { q.fillStyle = '#eef1f5'; q.fillRect(0, 0, 1280, h); q.fillStyle = '#d5dbe3'; q.fillRect(0, 0, 1280, 74);
      q.fillStyle = '#ffffff'; q.beginPath(); q.roundRect(110, 14, 900, 46, 23); q.fill(); linhaMono(q, 'exemplo.com.br', 140, 48, '#30363f', 30);
      if (ok) { q.fillStyle = '#19c3ff'; q.fillRect(0, 74, 1280, 110); linhaMono(q, 'exemplo.com.br', 60, 148, '#ffffff', 52); [0, 1, 2].forEach(i => { q.fillStyle = ['#ffb020', '#3dbd7d', '#9b5de5'][i]; q.fillRect(60 + i * 400, 220, 360, Math.max(0, h - 260)); }); }
      else { linhaMono(q, ':(', 80, 190, '#8a929e', 80); linhaMono(q, 'Não é possível acessar esse site', 80, 280, '#30363f', 44); linhaMono(q, 'endereço DNS não encontrado', 80, 340, '#c0392b', 34); } };
    return function (modo) {
      t.desenha(modo, (q) => {
        q.fillStyle = '#0b0f16'; q.fillRect(0, 0, 1280, 760);
        if (modo === 'gancho' || modo === 'erro') {
          nav(q, 400, false); cmd(q, 400);
          linhaMono(q, 'C:\\> ping 8.8.8.8', 30, 530, '#e8ecf2', 40);
          linhaMono(q, 'Resposta de 8.8.8.8: tempo=14ms', 30, 600, '#3dff9a', 40); linhaMono(q, 'Resposta de 8.8.8.8: tempo=13ms', 30, 670, '#3dff9a', 40);
        } else if (modo === 'site') { nav(q, 760, true); }
        else if (modo.startsWith('teste')) {
          cmd(q, 0); const k = Number(modo[5]);
          linhaMono(q, 'C:\\> ping 8.8.8.8', 30, 150, '#e8ecf2', 42); linhaMono(q, 'Resposta de 8.8.8.8: tempo=14ms', 30, 220, '#3dff9a', 42);
          if (k > 0) { linhaMono(q, 'C:\\> ping exemplo.com.br', 30, 360, '#e8ecf2', 42); linhaMono(q, 'A solicitação ping não pôde', 30, 430, '#ff5a4d', 42); linhaMono(q, 'encontrar o host exemplo.com.br', 30, 490, '#ff5a4d', 42); }
          if (k > 1) { q.fillStyle = 'rgba(255,176,32,.15)'; q.fillRect(20, 570, 1240, 120); linhaMono(q, 'IP responde, nome não: é DNS', 50, 648, '#ffb020', 50); }
        } else if (modo === 'nslookup') {
          cmd(q, 0); linhaMono(q, 'C:\\> nslookup exemplo.com.br', 30, 150, '#e8ecf2', 42);
          linhaMono(q, 'Servidor:  dns.provedor', 30, 250, '#b06bff', 42); linhaMono(q, 'Address:   192.168.1.1', 30, 310, '#b06bff', 42);
          linhaMono(q, 'Nome:      exemplo.com.br', 30, 420, '#e8ecf2', 42); linhaMono(q, 'Address:   203.0.113.10', 30, 480, '#3dff9a', 42);
          linhaMono(q, 'sem resposta: "Tempo limite esgotado"', 30, 640, '#8a929e', 34);
        } else if (modo === 'roteador') {
          q.fillStyle = '#f2f4f7'; q.fillRect(0, 0, 1280, 760); q.fillStyle = '#1f3b63'; q.fillRect(0, 0, 1280, 90); linhaMono(q, 'Roteador · Rede › WAN', 30, 60, '#ffffff', 38);
          [['Tipo de conexão', 'PPPoE', '#30363f'], ['DNS automático (DHCP)', 'Desligado', '#c0392b'], ['DNS primário', '10.255.0.1', '#c0392b'], ['DNS secundário', '(vazio)', '#c0392b']].forEach(([a, b, c], i) => {
            linhaMono(q, a, 50, 200 + i * 120, '#5b6472', 36); linhaMono(q, b, 700, 200 + i * 120, c, 42); });
          linhaMono(q, 'fixo à mão, servidor antigo', 50, 690, '#c0392b', 36);
        } else if (modo === 'flush') {
          cmd(q, 0); linhaMono(q, 'C:\\> ipconfig /flushdns', 30, 150, '#e8ecf2', 42);
          linhaMono(q, 'Configuração de IP do Windows', 30, 260, '#9aa7b6', 40);
          linhaMono(q, 'Liberação bem-sucedida do', 30, 370, '#3dff9a', 44); linhaMono(q, 'Cache do DNS Resolver.', 30, 435, '#3dff9a', 44);
        }
      });
    };
  }
  function roteador() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(RT); g.userData.nome = 'roteador';
    m(RB(0.24, 0.045, 0.16, 0.01), std(0x15171b, { roughness: 0.4 }), 0, 0.0225, 0, g);
    [-0.09, 0.09].forEach(x => { const a = m(new THREE.CylinderGeometry(0.006, 0.008, 0.17, 10), std(0x15171b), x, 0.13, -0.06, g); a.rotation.x = -0.1; });
    const leds = []; for (let i = 0; i < 5; i++) leds.push(m(new THREE.BoxGeometry(0.006, 0.003, 0.003), bas(0x0a1a10, { toneMapped: false }), -0.06 + i * 0.03, 0.03, 0.0815, g));
    M3._solidos.push(g); return leds;
  }
  function poste() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(POSTE); g.userData.nome = 'poste';
    m(new THREE.CylinderGeometry(0.07, 0.1, POSTE_H, 12), std(0x9a9a96, { roughness: 0.9 }), 0, POSTE_H / 2, 0, g);
    m(new THREE.BoxGeometry(0.7, 0.06, 0.06), std(0x9a9a96), 0, POSTE_H - 0.25, 0, g);
    m(RB(0.22, 0.26, 0.1, 0.01), std(0xdedbd2), 0, POSTE_H - 0.7, 0.1, g);   // caixa de atendimento (CTO)
    M3._solidos.push(g);
    m(new THREE.CylinderGeometry(1.6, 1.6, 0.04, 40), std(0x262b33, { roughness: 1 }), POSTE.x, -0.02, POSTE.z, CENA);   // calçada
  }
  // provedor: prédio com a fachada aberta embaixo (vitrine) mostrando o servidor DNS no rack
  function provedor() {
    const g = new THREE.Group(); CENA.add(g); g.position.copy(PROV.c); g.userData.nome = 'provedor';
    const P = PROV, par = std(0x8d939c, { roughness: 0.85 }), zf = P.d / 2;
    m(new THREE.BoxGeometry(P.w, P.h, 0.12), par, 0, P.h / 2, -zf + 0.06, g);
    [-1, 1].forEach(k => m(new THREE.BoxGeometry(0.12, P.h - 0.12, P.d), par, k * (P.w / 2 - 0.06), (P.h - 0.12) / 2, 0, g));   // sob a laje
    m(new THREE.BoxGeometry(P.w, 0.12, P.d), par, 0, P.h - 0.06, 0, g);
    m(new THREE.BoxGeometry(P.w - 0.24, P.h - 2.32, 0.12), par, 0, 2.2 + (P.h - 2.32) / 2, zf - 0.06, g);   // fachada acima da vitrine, entre as paredes e sob a laje (sem face dividida com elas: o CRIVO via piscando)
    m(new THREE.BoxGeometry(P.w, 0.1, P.d), std(0x8f9aa8), 0, 0.05, 0, g);   // piso
    const pl = tex(1024, 192, (q) => { q.fillStyle = '#10223a'; q.fillRect(0, 0, 1024, 192); q.fillStyle = '#19c3ff'; q.font = 'bold 110px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('PROVEDOR', 512, 140); });
    // placa num totem ao lado do prédio (na fachada ela ficava atrás do título no close do rack)
    const tot = new THREE.Group(); g.add(tot); tot.position.set(-P.w / 2 - 0.55, 0, zf + 0.3);
    m(new THREE.BoxGeometry(0.08, 1.2, 0.08), std(0x2a2d33, { metalness: 0.5 }), 0, 0.6, 0, tot);
    m(new THREE.BoxGeometry(0.98, 0.22, 0.05), std(0x10223a), 0, 1.3, 0, tot);
    m(new THREE.PlaneGeometry(0.94, 0.176), bas(0xffffff, { map: pl, toneMapped: false }), 0, 1.3, 0.027, tot);
    // rack do DNS
    const rk = new THREE.Group(); g.add(rk); rk.position.set(RACK.x - P.c.x, 0.1, RACK.z - P.c.z); rk.userData.nome = 'rack_dns';
    m(RB(0.62, 1.9, 0.8, 0.01), std(0x15181d, { metalness: 0.4, roughness: 0.4 }), 0, 0.95, 0, rk);
    const leds = [];
    for (let i = 0; i < 9; i++) { if (i === 7) continue; m(new THREE.BoxGeometry(0.54, 0.085, 0.01), std(0x262b33, { metalness: 0.5 }), 0, 0.3 + i * 0.16, 0.405, rk);
      for (let j = 0; j < 6; j++) leds.push(m(new THREE.BoxGeometry(0.014, 0.008, 0.004), bas(0x0a1a10, { toneMapped: false }), -0.2 + j * 0.03, 0.3 + i * 0.16, 0.412, rk)); }
    const dp = tela(512, 192); dp.desenha('ok', (q) => { q.fillStyle = '#0c1a2c'; q.fillRect(0, 0, 512, 192); q.fillStyle = '#3dff9a'; q.font = 'bold 120px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('DNS', 256, 145); });
    const placa = m(new THREE.PlaneGeometry(0.5, 0.19), bas(0xffffff, { map: dp.k.t, toneMapped: false }), 0, 1.4, 0.418, rk);   // abaixo do título e acima da legenda (prints 5 e 6)
    M3._solidos.push(g); DNSLEDS = leds; DNSPLACA = dp;
    m(new THREE.CylinderGeometry(3.4, 3.4, 0.04, 48), std(0x262b33, { roughness: 1 }), PROV.c.x, -0.035, PROV.c.z, CENA);   // chão em volta
  }
  // globo da internet com as três torres da consulta
  function globo() {
    const G = GLOBO;
    m(new THREE.SphereGeometry(G.r, 64, 32), std(0x0c1c33, { roughness: 0.7, emissive: 0x06223f, emissiveIntensity: 0.6 }), G.c.x, G.c.y, G.c.z);
    m(new THREE.SphereGeometry(G.r * 1.004, 36, 18), bas(CIANO, { wireframe: true, transparent: true, opacity: 0.22 }), G.c.x, G.c.y, G.c.z);
    const halo = glow(CIANO, G.r * 3.2, 0.25); halo.position.copy(G.c); CENA.add(halo);
    const tr = {};
    Object.entries(DIRS).forEach(([k, d]) => {
      const n = d.clone().normalize(), base = G.c.clone().addScaledVector(n, G.r - 0.05);
      const g = new THREE.Group(); CENA.add(g); g.position.copy(base); g.quaternion.setFromUnitVectors(V(0, 1, 0), n); g.userData.nome = 'torre_' + k;
      m(RB(0.55, 1.3, 0.55, 0.03), std(0x1a1e26, { metalness: 0.5, roughness: 0.35 }), 0, 0.65, 0, g);
      const tp = m(new THREE.BoxGeometry(0.58, 0.06, 0.58), bas(k === 'raiz' ? ROXO : k === 'br' ? VERDE : AMBAR, { toneMapped: false }), 0, 1.31, 0, g);
      for (let i = 0; i < 6; i++) m(new THREE.BoxGeometry(0.4, 0.02, 0.005), bas(0x2a6a9a, { toneMapped: false }), 0, 0.25 + i * 0.17, 0.28, g);
      tr[k] = { g, topo: base.clone().addScaledVector(n, 1.45), tp };
    });
    return tr;
  }
  function nosDns() {
    // luzes das cidades no globo (hash, sem sorteio) e os servidores DNS
    const G = GLOBO, pts = [];
    for (let i = 0; i < 420; i++) { const n = dirLL([-60 + hash(i) * 120, -90 + hash(i + 500) * 180]); pts.push(G.c.clone().addScaledVector(n, G.r * 1.006)); }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    CENA.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd58a, size: 0.05, transparent: true, opacity: 0.75, depthWrite: false })));
    const nos = NOS.map((o, i) => {
      const n = dirLL(o.ll), base = G.c.clone().addScaledVector(n, G.r - 0.02), cor = o.tipo === 'prov' ? VERDE : o.tipo === 'pub' ? CIANO : 0x5a7aa8;
      const g = new THREE.Group(); CENA.add(g); g.position.copy(base); g.quaternion.setFromUnitVectors(V(0, 1, 0), n); g.scale.setScalar(1.5);
      m(RB(0.2, 0.36, 0.2, 0.02), std(0x1a1e26, { metalness: 0.5, roughness: 0.35 }), 0, 0.18, 0, g);
      for (let j = 0; j < 3; j++) m(new THREE.BoxGeometry(0.15, 0.015, 0.005), bas(cor, { toneMapped: false }), 0, 0.09 + j * 0.09, 0.101, g);
      const luz = glow(cor, 0.9, 0.6); luz.position.copy(base.clone().addScaledVector(n, 0.66)); CENA.add(luz);
      return Object.assign({}, o, { n, topo: base.clone().addScaledVector(n, 0.42), luz, cor });
    });
    const nv = dirLL(VOCE), voce = G.c.clone().addScaledVector(nv, G.r);
    const pin = glow(0xffffff, 0.55, 0.95); pin.position.copy(voce.clone().addScaledVector(nv, 0.12)); CENA.add(pin);
    m(new THREE.CylinderGeometry(0.05, 0.0, 0.3, 12), bas(0xffffff), 0, 0, 0).position.copy(voce.clone().addScaledVector(nv, 0.15));
    // arcos sobre a superfície, do cliente a cada servidor
    nos.forEach(o => {
      const q = [], ang = nv.angleTo(o.n);
      for (let k = 0; k <= 30; k++) { const u = k / 30, d = new THREE.Vector3().copy(nv).multiplyScalar(Math.sin((1 - u) * ang)).addScaledVector(o.n, Math.sin(u * ang)).divideScalar(Math.sin(ang) || 1).normalize(); q.push(G.c.clone().addScaledVector(d, G.r + 0.1 + Math.sin(u * Math.PI) * (0.25 + ang * 0.9))); }
      o.arco = new THREE.CatmullRomCurve3(q);
      o.linha = m(new THREE.TubeGeometry(o.arco, 60, 0.02, 6, false), bas(o.cor, { transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), 0, 0, 0);
      o.dist = ang;
    });
    return { nos, voce, nv, por: Object.fromEntries(nos.filter(o => o.k).map(o => [o.k, o])) };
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
  // cabos: monitor -> roteador (na mesa), roteador -> sobe a parede por dentro -> poste -> fachada do provedor -> rack
  function cabos() {
    const y = MESA_Y + 0.004, zp = -0.975;
    const tub = (pts, cor, r, raio) => { const c = rota(pts, raio || 0.03); c.malha = m(new THREE.TubeGeometry(c, 300, r, 8, false), std(cor, { roughness: 0.5 })); M3._cabos.push({ c, r }); return c; };
    const pc = tub([V(MON.x + 0.05, y, MON.z - 0.08), V(MON.x + 0.05, y, -0.86), V(RT.x - 0.07, y, -0.86), V(RT.x - 0.07, y, RT.z - 0.081)], 0x2f6fe0, 0.004);
    const ac = PROV.c.z + PROV.d / 2;
    const rua = tub([V(RT.x + 0.07, y + 0.006, RT.z - 0.081), V(RT.x + 0.07, y + 0.006, zp), V(RT.x + 0.07, MURO + 0.1, zp), V(RT.x + 0.07, MURO + 0.1, -1.12),
      V(POSTE.x + 0.12, POSTE_H - 0.4, POSTE.z + 0.3),   // preso no poste pelo lado de fora (não atravessa o poste)
      V(PROV.c.x - 0.4, 2.1, ac + 0.25), V(PROV.c.x - 0.4, 2.1, ac - 0.4), V(RACK.x - 0.2, 2.1, RACK.z), V(RACK.x - 0.2, 2.0, RACK.z)], 0x111318, 0.008, 0.15);
    return { pc, rua };
  }
  // no ar: do topo do rack do DNS para cada torre e de uma torre para a outra (u = 0 no provedor)
  function arcos() {
    const dns = V(RACK.x, 2.1, RACK.z + 0.2);
    const arco = (a, b, alt) => { const meio = a.clone().add(b).multiplyScalar(0.5); meio.y += alt; meio.z += 1.2; return new THREE.QuadraticBezierCurve3(a.clone(), meio, b.clone()); };
    return { raiz: arco(dns, TORRES.raiz.topo, 1.5), br: arco(dns, TORRES.br.topo, 1.5), dom: arco(dns, TORRES.dom.topo, 1.5), dns };
  }
  M3.auditoria = function () {
    const pecas = []; M3._solidos.forEach(o => o.traverse(k => { if (k.isMesh) { k.geometry.computeBoundingBox(); pecas.push(k); } }));
    CENA.updateMatrixWorld(true);
    const out = { cabo_x_peca: [], cabo_x_cabo_mm: 1e9 };
    const amostras = M3._cabos.map(k => { const pts = [], L = k.c.getLength(); for (let i = 0; i <= 600; i++) { const u = i / 600, d = Math.min(u, 1 - u) * L; pts.push({ p: k.c.getPointAt(u), ponta: d < 0.05 }); } return pts; });
    amostras.forEach((pts, ci) => { const r = M3._cabos[ci].r;
      pts.forEach(({ p, ponta }) => { if (ponta) return;
        pecas.forEach(k => { const q = k.worldToLocal(p.clone()), bb = k.geometry.boundingBox.clone().expandByScalar(r * 0.9);
          if (bb.containsPoint(q)) { let o = k; while (o && !o.userData.nome) o = o.parent; const n = ci + ':' + (o ? o.userData.nome : k.geometry.type); if (!out.cabo_x_peca.includes(n)) out.cabo_x_peca.push(n); } }); }); });
    for (let a = 0; a < amostras.length; a++) for (let b = a + 1; b < amostras.length; b++)
      amostras[a].forEach(({ p, ponta }) => { if (ponta) return; amostras[b].forEach(o => { if (!o.ponta) out.cabo_x_cabo_mm = Math.min(out.cabo_x_cabo_mm, 1000 * (p.distanceTo(o.p) - M3._cabos[a].r - M3._cabos[b].r)); }); });
    out.cabo_x_cabo_mm = Math.round(out.cabo_x_cabo_mm * 10) / 10;
    return out;
  };

  // ---------------------------------------------------------------- câmera
  function mistura(a, b, k) { return { pos: a.pos.clone().lerp(b.pos, k), alvo: a.alvo.clone().lerp(b.alvo, k) }; }
  const MAQUETE = { pos: V(0.2, 3.2, 7.6), alvo: V(0.5, 3.6, -6) };            // as três camadas na vertical
  const QUARTO = { pos: V(0.6, 1.7, 1.9), alvo: V(0.0, 0.9, -0.7) };
  const PROV_FRENTE = { pos: V(PROV.c.x + 0.2, 2.5, PROV.c.z + 5.6), alvo: V(PROV.c.x, 1.45, PROV.c.z) };
  const GLOBO_FRENTE = { pos: V(GLOBO.c.x + 0.6, GLOBO.c.y + 1.6, GLOBO.c.z + 12.5), alvo: V(GLOBO.c.x, GLOBO.c.y + 2.2, GLOBO.c.z) };
  const RT_FRENTE = { pos: V(RT.x + 0.15, 1.2, RT.z + 1.15), alvo: V(RT.x, 0.86, RT.z) };
  const MON_FRENTE = (dist) => ({ pos: MON_TELA.clone().addScaledVector(MON_N, dist), alvo: MON_TELA.clone().add(V(0, -0.07, 0)) });
  const orbita = (a) => ({ pos: V(0.6 + 8.5 * Math.sin(a), 3.6, -4 + 11.5 * Math.cos(a)), alvo: V(0.6, 3.8, -6.5) });
  function plano(id, lt, d) {
    const u = clamp(lt / d), s = ease(u);
    switch (id) {
      case 'gancho': return MON_FRENTE(1.4 - 0.06 * s);   // o problema na tela desde o primeiro quadro: site não abre, ping responde
      case 'o_que': return mistura(QUARTO, MAQUETE, ease(clamp((lt - 0.4) / 2.2)));
      case 'varios': return mistura({ pos: V(GLOBO.c.x - 2.2, GLOBO.c.y + 0.4, GLOBO.c.z + 17), alvo: V(GLOBO.c.x, GLOBO.c.y + 1.6, GLOBO.c.z) }, { pos: V(GLOBO.c.x + 1.4, GLOBO.c.y + 0.4, GLOBO.c.z + 16.4), alvo: V(GLOBO.c.x, GLOBO.c.y + 1.6, GLOBO.c.z) }, s);   // globo inteiro abaixo do título (prints q1: só o topo aparecia)
      case 'perto': return mistura({ pos: V(GLOBO.c.x - 1.4, GLOBO.c.y - 0.6, GLOBO.c.z + 18.5), alvo: V(GLOBO.c.x - 0.4, GLOBO.c.y + 2.9, GLOBO.c.z) }, { pos: V(GLOBO.c.x - 1.0, GLOBO.c.y - 0.6, GLOBO.c.z + 18.0), alvo: V(GLOBO.c.x - 0.4, GLOBO.c.y + 2.9, GLOBO.c.z) }, s);
      case 'pergunta': return mistura(QUARTO, { pos: V(1.3, 2.6, 3.6), alvo: V(0.8, 1.6, -3.2) }, s);
      case 'caminho': return mistura({ pos: V(1.0, 4.2, 6.5), alvo: V(0.9, 4.0, -7) }, GLOBO_FRENTE, s);
      case 'cache': return mistura(PROV_FRENTE, { pos: V(PROV.c.x + 0.6, 2.3, PROV.c.z + 4.8), alvo: V(PROV.c.x, 1.4, PROV.c.z) }, s);
      case 'sintoma': return mistura({ pos: V(PROV.c.x + 0.3, 1.9, PROV.c.z + PROV.d / 2 + 2.5), alvo: V(PROV.c.x, 1.3, RACK.z) }, { pos: V(PROV.c.x - 0.1, 1.85, PROV.c.z + PROV.d / 2 + 2.2), alvo: V(PROV.c.x, 1.3, RACK.z) }, s);   // na porta da vitrine: a placa fica acima do quadro (prints 3: ficava atrás do título)
      case 'teste': return MON_FRENTE(1.42 - 0.05 * s);
      case 'nslookup': return MON_FRENTE(1.4 - 0.05 * s);
      case 'origem': return mistura(QUARTO, RT_FRENTE, ease(clamp((lt - 0.3) / 1.6)));
      case 'dica': return MON_FRENTE(1.42 - 0.06 * s);
      case 'flush': return MON_FRENTE(1.4 - 0.05 * s);
      case 'resumo': return orbita(-0.35 + 0.7 * s);
      case 'proximo_ep': return mistura(MAQUETE, { pos: V(0.4, 5.5, 9.5), alvo: V(0.4, 5.0, -10) }, s);
      default: return MAQUETE;
    }
  }

  // ---------------------------------------------------------------- render
  let NP = 0;
  function pulso(p, cor, op, tam) { if (NP >= PULSOS.length) return; const s = PULSOS[NP++]; s.visible = true; s.position.copy(p); s.material.color.setHex(cor); s.material.opacity = op; s.scale.set(tam, tam, 1); }
  function voa(curva, u, cor, tam) { if (u < 0 || u > 1) return; pulso(curva.getPointAt(u), cor, 0.95, tam); for (let k = 1; k <= 3; k++) { const v = u - 0.02 * k; if (v >= 0) pulso(curva.getPointAt(v), cor, 0.5 - 0.12 * k, tam * (1 - 0.18 * k)); } }
  // percurso em pernas: [curva, de, até] encadeadas no tempo (f de 0 a 1 no ciclo inteiro)
  function percurso(pernas, f, cor, tam) { const n = pernas.length, i = Math.min(n - 1, Math.floor(f * n)), k = f * n - i, [cv, a, b] = pernas[i]; voa(cv, a + (b - a) * k, cor, tam); }
  M3.render = function (t, seg) {
    const id = (seg && seg.id) || 'resumo';
    const lt = seg ? Math.max(0, t - seg.start) : 0, d = seg ? Math.max(1, seg.dur) : 5;
    NP = 0; PULSOS.forEach(p => { p.visible = false; });
    Object.values(ET).forEach(e => { e.material.opacity = 0; }); CACHE.material.opacity = 0;
    const ap = (e, t0, txt, cor) => { e.userData.poe(txt, cor); e.material.opacity = Math.max(e.material.opacity, clamp((lt - (t0 || 0)) / 0.35)); };
    const OK = '#3dff9a', RUIM = '#ff5a4d', AM = '#ffb020', AZ = '#19c3ff', RX = '#b06bff';
    let mon = 'site', dnsVivo = true;
    const ida = [[CABO.pc, 0, 1], [CABO.rua, 0, 1]], volta = [[CABO.rua, 1, 0], [CABO.pc, 1, 0]];
    // servidores DNS do globo: piscam devagar; em "varios" todos acendem; em "perto" o cliente pergunta ao mais perto
    REDE.nos.forEach((o, i) => { o.luz.material.opacity = 0.35 + 0.2 * Math.sin(t * 2 + i); o.linha.material.opacity = 0; });
    if (id === 'varios') {
      REDE.nos.forEach((o, i) => { const t0 = 0.3 + i * 0.22; o.luz.material.opacity = lt > t0 ? 0.85 + 0.15 * Math.sin(t * 5 + i) : 0.2; if (lt > t0) o.linha.material.opacity = 0.22; });
      ap(ET.voce, 0.2, 'você', '#ffffff'); ap(ET.prov, quando(seg, 'provedor'), 'DNS do provedor', OK); ap(ET.pub, quando(seg, 'publicos'), 'DNS público', AZ); ap(ET.longe, quando(seg, 'copias'), 'cópia do mesmo DNS', AZ);
      REDE.nos.forEach((o, i) => { if (lt > 0.3 + i * 0.22) voa(o.arco, mod(lt * 0.45 + hash(i), 1), o.cor, 0.12); });
    } else if (id === 'perto') {
      const P = REDE.por, f = mod(lt, 2.4) / 2.4;
      REDE.nos.forEach(o => { o.luz.material.opacity = 0.25; o.linha.material.opacity = 0.1; });
      [P.prov, P.pub_perto].forEach(o => { o.luz.material.opacity = 1; o.linha.material.opacity = 0.85; voa(o.arco, f < 0.5 ? f * 2 : 2 - f * 2, f < 0.5 ? AMBAR : VERDE, 0.16); });
      const tl = quando(seg, 'publico'); P.pub_longe.linha.material.opacity = lt > tl ? 0.45 : 0.15; P.pub_longe.luz.material.color.setHex(AMBAR);
      ap(ET.voce, 0.2, 'você', '#ffffff'); ap(ET.prov, 0.4, 'provedor: o mais perto', OK); if (lt > tl) { ap(ET.pub, tl, 'cópia mais próxima', AZ); ap(ET.longe, tl + 0.3, 'longe: demora mais', AM); }
    }
    if (id !== 'perto') REDE.por.pub_longe.luz.material.color.setHex(CIANO);
    if (id === 'gancho') mon = 'gancho';
    else if (id === 'o_que' || id === 'pergunta') {
      // pergunta do monitor até o DNS do provedor e a resposta voltando
      const P = 3.2, f = mod(lt, P) / P;
      if (f < 0.5) percurso(ida, f * 2, AMBAR, 0.08); else percurso(volta, (f - 0.5) * 2, VERDE, 0.08);
      ap(ET.pc, 0.3, 'exemplo.com.br = ?', AM); ap(ET.dns, 0.6, 'servidor DNS', AZ);
      if (id === 'pergunta' && lt > quando(seg, 'resposta')) ap(ET.pc, quando(seg, 'resposta'), '203.0.113.10', OK);
    } else if (id === 'caminho') {
      // provedor pergunta em ordem: raiz -> .br -> domínio; cada uma responde e a última traz o IP
      const tr = [['raiz', 'raiz'], ['br', 'final'], ['dom', 'dominio']], P = d / 3;
      tr.forEach(([k, pal], i) => { const t0 = Math.max(i * P * 0.8, quando(seg, pal) - 0.2), f = (lt - t0) / 1.6;
        if (f >= 0 && f < 1) voa(ARCOS[k], f < 0.5 ? f * 2 : 2 - f * 2, f < 0.5 ? AMBAR : (k === 'dom' ? VERDE : ROXO), 0.14);
        if (lt > t0) ap(ET[k], t0, k === 'raiz' ? '. raiz' : k === 'br' ? '.br' : 'exemplo.com.br', k === 'raiz' ? RX : k === 'br' ? OK : AM); });
      ap(ET.dns, 0.2, 'servidor DNS', AZ);
    } else if (id === 'cache') {
      const tc = quando(seg, 'cache'), tv = quando(seg, 'segunda');
      ap(ET.dns, 0.2, 'servidor DNS', AZ);
      if (lt > tc) ap(CACHE, tc, 'cache: exemplo.com.br → 203.0.113.10', OK);
      if (lt > tv) { const f = mod(lt - tv, 1.6) / 1.6; percurso(f < 0.5 ? [[CABO.rua, 0.7, 1]] : [[CABO.rua, 1, 0.7]], f < 0.5 ? f * 2 : (f - 0.5) * 2, f < 0.5 ? AMBAR : VERDE, 0.1); }
    } else if (id === 'sintoma') {
      dnsVivo = false;
      const f = mod(lt, 2.2) / 2.2; percurso([[CABO.rua, 0.55, 1]], Math.min(1, f * 1.3), AMBAR, 0.1);   // a pergunta chega e morre no DNS
      // sem etiqueta: o rack vermelho e o selo do título já dizem (a etiqueta ficava acima do selo, prints 6)
    } else if (id === 'teste') {
      const t1 = quando(seg, 'nome'), t2 = quando(seg, 'dns');
      mon = 'teste' + (lt > t2 ? 2 : lt > t1 ? 1 : 0); dnsVivo = false;
    } else if (id === 'nslookup') mon = 'nslookup';
    else if (id === 'origem') {
      const f = mod(lt, 2.4) / 2.4; percurso([[CABO.pc, 1, 0]], f, VERDE, 0.04);
      ap(ET.rt, quando(seg, 'dhcp'), 'DNS chega pelo DHCP', AZ);
    } else if (id === 'dica') { mon = 'roteador'; dnsVivo = false; }
    else if (id === 'flush') mon = 'flush';
    else if (id === 'resumo' || id === 'proximo_ep') {
      const f = mod(lt, 4) / 4; if (f < 0.25) percurso(ida, f * 4, AMBAR, 0.1); else if (f < 0.5) voa(ARCOS.dom, Math.sin((f - 0.25) * 4 * Math.PI), AMBAR, 0.14); else if (f < 0.75) percurso(volta, (f - 0.5) * 4, VERDE, 0.1);
      if (id === 'resumo') { ap(ET.raiz, 0.4, '. raiz', RX); ap(ET.br, 0.6, '.br', OK); ap(ET.dom, 0.8, 'exemplo.com.br', AM); ap(ET.dns, 1.0, 'servidor DNS', AZ); }
    }
    MONT(mon);
    M3._pv.color.setHex(dnsVivo ? CIANO : VERMELHO); M3._pv.intensity = dnsVivo ? 6 : 2.2;   // DNS caído: o provedor fica escuro e vermelho (contraste com o título)
    const close = ['gancho', 'teste', 'nslookup', 'dica', 'flush'].includes(id); M3._longe.forEach(o => { o.visible = !close; });
    Object.values(TORRES).forEach(o => { if (['varios', 'perto'].includes(id)) o.g.visible = false; });   // raiz/.br/domínio são do outro assunto (prints q1 e q2: atrás do título)
    DNSLEDS.forEach((l, i) => l.material.color.setHex(!dnsVivo ? (Math.floor(t * 3) % 2 ? 0x5a1010 : 0x200404) : (Math.floor(t * 8 + hash(i) * 11) % 3 ? VERDE : 0x10301a)));
    DNSPLACA.desenha(dnsVivo ? 'ok' : 'off', (q) => { q.fillStyle = dnsVivo ? '#0c1a2c' : '#2a0b0b'; q.fillRect(0, 0, 512, 192); q.fillStyle = dnsVivo ? '#3dff9a' : '#ff5a4d'; q.font = 'bold 120px "DejaVu Sans", sans-serif'; q.textAlign = 'center'; q.fillText('DNS', 256, 145); });
    RTLEDS.forEach((l, i) => l.material.color.setHex(i === 0 ? VERDE : (Math.floor(t * 5 + i) % 3 ? VERDE : 0x1a5a30)));
    Object.entries(TORRES).forEach(([k, o], i) => { o.tp.material.color.setHex([ROXO, VERDE, AMBAR][i]); });
    // etiquetas
    ET.pc.position.copy(V(MON.x, MON.y + 0.75, MON.z)); ET.rt.position.copy(V(RT.x, RT.y + 0.33, RT.z));
    ET.dns.position.copy(V(RACK.x, 2.55, PROV.c.z + PROV.d / 2 + 0.3)); CACHE.position.copy(V(RACK.x, 0.55, PROV.c.z + PROV.d / 2 + 0.5));
    Object.keys(TORRES).forEach(k => ET[k].position.copy(TORRES[k].topo.clone().add(V(0, 0.75, 0))));
    ET.voce.position.copy(REDE.voce.clone().addScaledVector(REDE.nv, 0.5).add(V(-0.5, -0.1, 0)));
    ET.prov.position.copy(REDE.por.prov.topo.clone().add(V(0.2, -0.45, 0.3))); ET.pub.position.copy(REDE.por.pub_perto.topo.clone().add(V(0.9, 0.45, 0.2))); ET.longe.position.copy(REDE.por.pub_longe.topo.clone().add(V(0, 0.5, 0.2)));
    const cam = plano(id, lt, d);
    C.position.copy(cam.pos); C.lookAt(cam.alvo); C.updateMatrixWorld();
    Object.values(ET).concat([CACHE]).forEach(e => { if (e.material.opacity <= 0) return; const dist = C.position.distanceTo(e.position), hv = 2 * dist * Math.tan(C.fov * Math.PI / 360), a = 0.034 * hv; e.scale.set(a * e.userData.asp, a, 1); });
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  M3.cena = function () { return { S: S, C: C, R: R }; };
  window.VIDEO3D.redes16 = M3;
})();
