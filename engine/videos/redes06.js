/* Cena própria do episódio #06 da série "Redes na Prática" (medindo com power meter).
   Modelos feitos só para este vídeo, em código (Three.js), numa casa de cliente em corte, à noite: piso de madeira,
   parede clara com rodapé, prateleira com a ONU e a roseta óptica de onde desce o drop. Peças: o power meter de
   campo (capa de borracha, teclas e tela de LCD que muda a leitura conforme a cena: params.leitura, params.lambda,
   params.alerta); a ponta de inspeção com a tela mostrando a face do conector (a poeira some); o conector verde saindo
   da ONU e entrando no medidor; do lado de fora, o poste com a CTO e o drop chegando na casa, com um medidor em cada
   ponta; e o power meter PON ligado no meio do caminho, lendo 1490 e 1310 nm.
   Tudo é função do tempo t (o render pede quadros fora de ordem). A câmera voa entre as peças (params.peca). */
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let R, S, C, W, H, ST, PORT, GLOW, ACC, ACC2;
  const ANIM = [], P = {};
  const VERDE = 0x2fae5b, PRETO = 0x15171b, AMARELO = 0xf2c230, BRANCO = 0xf1f1ec;
  const Y_PRAT = 2.6;  // tampo da prateleira
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.5, metalness: 0.05 }, o || {}));
  const bas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function RB(w, h, d, r) { return (window.THREEX && THREEX.RoundedBoxGeometry) ? new THREEX.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
  function m(geo, mat, x, y, z, pai) { const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); (pai || S).add(o); return o; }
  function glow(cor, t, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: cor, transparent: true, opacity: op == null ? 1 : op, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(t, t, 1); return s; }
  function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }
  function tex(w, h, f) { const k = canvasTex(w, h); f(k.g, w, h); k.t.needsUpdate = true; return k.t; }
  function tuboVivo(mat, pai, r, seg) {
    const o = m(new THREE.BufferGeometry(), mat, 0, 0, 0, pai);
    o.userData.refaz = (pts) => { const c = new THREE.CatmullRomCurve3(pts); o.geometry.dispose(); o.geometry = new THREE.TubeGeometry(c, seg || 64, r, 10, false); o.userData.curva = c; return c; };
    return o;
  }
  function tubo(pts, r, mat, pai, seg) { const o = tuboVivo(mat, pai, r, seg); o.userData.refaz(pts); return o; }

  // ---------------------------------------------------------------- casa em corte
  function casa() {
    const piso = tex(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) { const c = 70 + Math.round(hash(i) * 30); g.fillStyle = `rgb(${c + 40},${c + 14},${c - 18})`; g.fillRect(0, i * 64, w, 64);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, i * 64, w, 2); for (let k = 0; k < 18; k++) { g.fillStyle = 'rgba(40,20,5,.12)'; g.fillRect(hash(i * 31 + k) * w, i * 64 + hash(k + i) * 60, 60 + hash(k) * 120, 2); } } });
    piso.wrapS = piso.wrapT = THREE.RepeatWrapping; piso.repeat.set(5, 2);
    m(new THREE.BoxGeometry(34, 0.3, 9), std(0xffffff, { map: piso, roughness: 0.55 }), 10.5, -0.15, 3.5);
    const reboco = tex(256, 256, (g, w, h) => { g.fillStyle = '#3b414b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + hash(i) * 0.04})`; g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2, 2); } });
    reboco.wrapS = reboco.wrapT = THREE.RepeatWrapping; reboco.repeat.set(6, 2);
    m(new THREE.BoxGeometry(34, 8, 0.3), std(0xffffff, { map: reboco, roughness: 0.9 }), 10.5, 4, -1.15);                 // parede
    m(new THREE.BoxGeometry(34, 0.35, 0.1), std(0xf5f3ee, { roughness: 0.6 }), 10.5, 0.17, -0.95);                         // rodapé
    m(new THREE.BoxGeometry(0.3, 8, 1.4), std(0x6b7280, { roughness: 0.9 }), 27.6, 4, -0.6);                                // quina da parede (corte)
    // prateleira de madeira com mãos-francesas
    m(RB(8.5, 0.18, 1.6, 0.04), std(0x8a5a32, { roughness: 0.6 }), 19, Y_PRAT - 0.09, -0.2);
    [15.6, 22.4].forEach(x => m(RB(0.12, 0.9, 1.0, 0.02), std(0x2a2a2a, { metalness: 0.6, roughness: 0.4 }), x, Y_PRAT - 0.6, -0.5));
    // mesinha para a inspeção
    m(RB(3.6, 0.16, 2.4, 0.04), std(0x6f4a2c, { roughness: 0.55 }), 9, 2.1, 0.6);
    [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]].forEach(([dx, dz]) => m(new THREE.CylinderGeometry(0.07, 0.07, 2.0, 12), std(0x2a2a2a, { metalness: 0.6 }), 9 + dx, 1.0, 0.6 + dz));
    // abajur (luz quente da sala)
    const luz = new THREE.PointLight(0xffc98a, 60, 22, 1.6); luz.position.set(5, 5.5, 2.5); S.add(luz);
    const cup = m(new THREE.CylinderGeometry(0.5, 0.8, 0.9, 32, 1, true), std(0xf3e3c6, { side: THREE.DoubleSide, emissive: new THREE.Color(0xffc98a), emissiveIntensity: 0.6 }), 4.2, 3.1, 0.2);
    m(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 10), std(0x333333, { metalness: 0.7 }), 4.2, 1.5, 0.2); m(new THREE.CylinderGeometry(0.45, 0.5, 0.1, 24), std(0x333333, { metalness: 0.7 }), 4.2, 0.05, 0.2);
    void cup;
    // lado de fora (à direita do corte): chão da calçada e céu noturno
    m(new THREE.BoxGeometry(16, 0.3, 14), std(0x23262b, { roughness: 0.95 }), 36, -0.2, 1.5);
    m(new THREE.PlaneGeometry(40, 24), bas(0xffffff, { map: tex(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#02050c'); gr.addColorStop(0.7, '#0c1c33'); gr.addColorStop(1, '#05080e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }), 38, 8, -8);
    const lua = new THREE.DirectionalLight(0x8fb4ff, 1.1); lua.position.set(40, 12, 8); S.add(lua);
  }

  // ---------------------------------------------------------------- power meter de campo (modelo deste vídeo)
  function powerMeter(pai, x, y, z, esc) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(esc || 1); pai.add(g);
    m(RB(1.75, 3.0, 0.62, 0.2), std(0xe6b422, { roughness: 0.75 }), 0, 0, -0.05, g);                                 // capa de borracha
    m(RB(1.5, 2.8, 0.66, 0.14), std(0x2d3138, { roughness: 0.45 }), 0, 0, 0.02, g);                                  // corpo
    const lcd = canvasTex(512, 340);
    const tela = m(new THREE.PlaneGeometry(1.2, 0.8), bas(0xffffff, { map: lcd.t }), 0, 0.68, 0.39, g);
    m(RB(1.32, 0.92, 0.04, 0.04), std(0x111316, { roughness: 0.3 }), 0, 0.68, 0.34, g);
    const teclas = [[-0.45, -0.25, 0xd9452b], [0, -0.25, 0x4a515c], [0.45, -0.25, 0x4a515c], [-0.45, -0.7, 0x4a515c], [0, -0.7, 0x4a515c], [0.45, -0.7, 0x4a515c]];
    teclas.forEach(([tx, ty, c]) => m(RB(0.34, 0.26, 0.08, 0.05), std(c, { roughness: 0.4 }), tx, ty, 0.36, g));
    // bocal no topo com adaptador SC/APC verde
    m(new THREE.CylinderGeometry(0.2, 0.22, 0.25, 24), std(0xc9ced5, { metalness: 1, roughness: 0.25 }), 0, 1.55, 0, g);
    m(RB(0.34, 0.3, 0.34, 0.04), std(VERDE, { roughness: 0.35 }), 0, 1.78, 0, g);
    let ult = '';
    function desenha(leitura, lam, alerta, piscaLam) {
      const k = leitura + '|' + lam + '|' + alerta + '|' + piscaLam; if (k === ult) return; ult = k;
      const c = lcd.g, w = 512, h = 340;
      c.fillStyle = alerta === 'satura' ? '#d7b3a3' : alerta === 'atencao' ? '#d8c99a' : alerta === 'ruim' ? '#d9a59b' : '#b9c7a7'; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1);
      c.fillStyle = piscaLam ? '#0a3f8c' : '#1d2418'; c.font = 'bold 46px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('λ ' + lam + ' nm', 26, 62);
      c.fillStyle = '#1d2418'; c.font = 'bold 30px "DejaVu Sans Mono", monospace'; c.textAlign = 'right'; c.fillText(alerta === 'satura' ? 'ALTO' : alerta ? 'BAIXO' : 'OK', 490, 58);
      c.font = 'bold 150px "DejaVu Sans Mono", monospace'; c.textAlign = 'right'; c.fillText(leitura.replace('.', ','), 410, 230);
      c.font = 'bold 44px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('dBm', 416, 228);
      const v = parseFloat(leitura), f = clamp((v + 35) / 35);                                                          // barrinha de nível
      c.fillStyle = 'rgba(29,36,24,.25)'; c.fillRect(26, 270, 460, 30); c.fillStyle = '#1d2418'; c.fillRect(26, 270, 460 * f, 30);
      lcd.t.needsUpdate = true;
    }
    desenha('-18.4', '1490', '', false);
    return { g, desenha, tela };
  }

  // ---------------------------------------------------------------- ONU, roseta, drop e o medidor na prateleira
  let MED = null;
  function onuEMedidor() {
    // ONU branca com LEDs
    const onu = new THREE.Group(); onu.position.set(17.4, Y_PRAT + 0.28, -0.45); S.add(onu);
    m(RB(2.3, 0.52, 1.4, 0.12), std(BRANCO, { roughness: 0.4 }), 0, 0, 0, onu);
    const leds = ['PWR', 'PON', 'LOS', 'LAN'].map((n, i) => { const s = glow(n === 'LOS' ? 0xff3b30 : 0x3dff7a, 0.22, n === 'LOS' ? 0 : 0.9); s.position.set(-0.75 + i * 0.36, 0.05, 0.72); onu.add(s);
      m(new THREE.CircleGeometry(0.035, 12), bas(n === 'LOS' ? 0x5a1a18 : 0x1f6b3a), -0.75 + i * 0.36, 0.05, 0.705, onu); return s; });
    m(RB(0.24, 0.2, 0.08, 0.03), std(VERDE), -1.16, 0, 0, onu).rotation.y = Math.PI / 2;                              // porta PON (lateral)
    // roseta óptica na parede
    m(RB(0.9, 0.9, 0.25, 0.08), std(0xeeeeea, { roughness: 0.4 }), 15.3, 2.0, -0.92);
    m(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 10), std(PRETO), 15.3, 3.55, -0.98);                                 // drop vindo de cima (desce do teto)
    // medidor em pé na prateleira
    MED = powerMeter(S, 20.2, Y_PRAT + 1.52, 0.05, 1);
    MED.g.rotation.y = -0.18;
    // conector verde (origem na ponta; corpo para -z local) e o cordão preto até a roseta
    const con = new THREE.Group(); S.add(con);
    m(RB(0.3, 0.3, 0.62, 0.04), std(VERDE, { roughness: 0.35 }), 0, 0, -0.31, con);
    for (let i = 0; i < 3; i++) { const b = m(new THREE.CylinderGeometry(0.11 - i * 0.012, 0.12 - i * 0.012, 0.1, 18), std(VERDE), 0, 0, -0.68 - i * 0.12, con); b.rotation.x = Math.PI / 2; }
    const cordao = tuboVivo(std(PRETO, { roughness: 0.6 }), S, 0.06, 64);
    const qOnu = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(1, 0, 0));
    const qMed = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, -1, 0));
    const pOnu = V(16.12, Y_PRAT + 0.28, -0.45), pMed = V(20.2 + 0.0, Y_PRAT + 1.52 + 1.98, 0.05);
    const luzCon = glow(ACC2, 0.35, 0); S.add(luzCon);
    let uAnt = -1;
    ANIM.push((t, atual, lt, p) => {
      const noMed = ['lambda', 'leitura', 'medidor', 'pon'].includes(atual) ? 1 : 0;
      const u = atual === 'encaixe' ? ease((lt - 0.8) / 2.4) : noMed;
      if (Math.abs(u - uAnt) > 1e-4) {
        const pos = pOnu.clone().lerp(pMed, u); pos.y += Math.sin(Math.PI * u) * 1.2; pos.z += Math.sin(Math.PI * u) * 0.8;
        con.position.copy(pos); con.quaternion.copy(qOnu).slerp(qMed, u);
        const tras = V(0, 0, -1).applyQuaternion(con.quaternion), b1 = pos.clone().add(tras.clone().multiplyScalar(1.0)), b2 = b1.clone().add(tras.multiplyScalar(0.3 * (1 - u))).add(V(0, 0.15 * u, -0.9 * u));
        cordao.userData.refaz([V(15.3, 1.75, -0.88), V(15.5, 1.35, -0.75), V(16.2, Y_PRAT - 0.15, -0.85), V((16.2 + b2.x) / 2, Y_PRAT + 0.1 + 0.6 * u, -0.85), b2, b1]);
        uAnt = u;
      }
      luzCon.position.copy(pMed).add(V(0, 0.2, 0)); luzCon.material.opacity = u > 0.98 ? 0.5 + 0.3 * Math.sin(t * 4) : 0;
      leds[1].material.opacity = u > 0.02 ? 0 : 0.9; leds[2].material.opacity = u > 0.02 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 3)) : 0;  // sem fibra: PON apaga, LOS acende
      // tela do medidor: leitura e comprimento de onda da cena
      const lam = p.lambda_antes && lt < 2.2 ? p.lambda_antes : (p.lambda || '1490');
      const leit = p.lambda_antes && lt < 2.2 ? '-19.3' : (p.leitura || '-18.4');
      MED.desenha(u > 0.98 ? leit : '---', lam, u > 0.98 ? (p.alerta || '') : '', !!p.lambda_antes && lt >= 2.2 && lt < 3.4);
      MED.g.rotation.y = -0.18 + (atual === 'medidor' ? 0.12 * Math.sin(t * 0.5) : 0);
    });
    P.medidor = { alvo: V(19.4, 4.1, 0), cam: V(1.8, 3.6, 8.8) };
    P.encaixe = { alvo: V(18.8, 3.8, 0), cam: V(0.4, 1.4, 11) };
    P.lambda = P.leitura = { alvo: V(20.1, 4.3, 0.3), cam: V(0.6, 3.0, 5.8) };
  }

  // ---------------------------------------------------------------- ponta de inspeção e a face do conector
  function inspecao() {
    const g = new THREE.Group(); g.position.set(9, 2.18, 0.6); S.add(g);
    // ponta (sonda) apontada para o conector verde
    const sonda = new THREE.Group(); sonda.position.set(-0.6, 0.32, 0.2); sonda.rotation.y = Math.PI / 2; g.add(sonda);
    const b = m(new THREE.CylinderGeometry(0.22, 0.26, 1.9, 32), std(0x3b4049, { roughness: 0.35, metalness: 0.4 }), 0, 0, 0, sonda); b.rotation.x = Math.PI / 2;
    const bico = m(new THREE.CylinderGeometry(0.1, 0.16, 0.4, 24), std(0xc9ced5, { metalness: 1, roughness: 0.25 }), 0, 0, 1.15, sonda); bico.rotation.x = Math.PI / 2;
    const anel = m(new THREE.CylinderGeometry(0.27, 0.27, 0.2, 32), std(0x111111, { roughness: 0.3 }), 0, 0, -0.5, sonda); anel.rotation.x = Math.PI / 2;
    const con = new THREE.Group(); con.position.set(1.2, 0.32, 0.2); g.add(con);
    m(RB(0.62, 0.3, 0.3, 0.04), std(VERDE, { roughness: 0.35 }), 0, 0, 0, con);
    const fer = m(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 16), std(0xf1efe8), -0.38, 0, 0, con); fer.rotation.z = Math.PI / 2;
    tubo([V(1.5, 0.32, 0.2), V(2.0, 0.2, 0.3), V(2.6, 0.05, 0.9)], 0.06, std(PRETO), g);
    tubo([V(-1.55, 0.32, 0.2), V(-2.0, 0.15, -0.2), V(-1.4, 0.06, -0.7), V(-0.2, 0.06, -0.75)], 0.04, std(PRETO), g);
    // tela da sonda com a face do conector: poeira que some depois da limpeza
    const face = canvasTex(400, 400);
    const tela = new THREE.Group(); tela.position.set(0.3, 0.95, -0.7); tela.rotation.x = -0.35; g.add(tela);
    m(RB(1.7, 1.25, 0.18, 0.06), std(0x22262c, { roughness: 0.4 }), 0, 0, 0, tela);
    m(new THREE.PlaneGeometry(1.4, 1.0), bas(0xffffff, { map: face.t }), 0, 0, 0.1, tela);
    m(RB(0.5, 0.9, 0.2, 0.05), std(0x22262c), 0, -0.55, -0.25, tela).rotation.x = 0.6;                                   // pé da tela
    let ult = -1;
    ANIM.push((t, atual, lt) => {
      const limpo = atual === 'inspecao' ? clamp((lt - 2.4) / 0.9) : 0, k = Math.round(limpo * 20);
      if (k !== ult) { ult = k; const c = face.g; c.fillStyle = '#05070a'; c.fillRect(0, 0, 400, 400);
        const r = c.createRadialGradient(200, 200, 10, 200, 200, 190); r.addColorStop(0, '#e9eef2'); r.addColorStop(0.55, '#a9b4bf'); r.addColorStop(1, '#262b31'); c.fillStyle = r; c.beginPath(); c.arc(200, 200, 180, 0, 7); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.beginPath(); c.arc(200, 200, 70, 0, 7); c.stroke();
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(200, 200, 10, 0, 7); c.fill();
        for (let i = 0; i < 22; i++) { const a = hash(i) * 7, d = 15 + hash(i + 4) * 150; c.fillStyle = `rgba(60,42,22,${(1 - k / 20) * 0.95})`; c.beginPath(); c.arc(200 + Math.cos(a) * d, 200 + Math.sin(a) * d, 3 + hash(i + 9) * 9, 0, 7); c.fill(); }
        c.fillStyle = k >= 20 ? '#3dff9a' : '#ff5a4a'; c.font = 'bold 34px "DejaVu Sans Mono", monospace'; c.fillText(k >= 20 ? 'LIMPO' : 'SUJO', 18, 44); face.t.needsUpdate = true; }
      sonda.position.x = -0.6 + (atual === 'inspecao' ? 0.25 * ease(lt / 1.2) : 0);
    });
    P.inspecao = { alvo: V(9.1, 2.8, 0.3), cam: V(0.6, 1.9, 7.2) };
  }

  // ---------------------------------------------------------------- lado de fora: poste, CTO e um medidor em cada ponta
  function caminho() {
    const g = new THREE.Group(); S.add(g);
    m(new THREE.CylinderGeometry(0.22, 0.3, 11, 20), std(0x9a9690, { roughness: 0.9 }), 33.4, 5.3, -1.5, g);              // poste
    const cto = new THREE.Group(); cto.position.set(33.4, 5.2, -0.95); g.add(cto);
    m(RB(1.5, 1.9, 0.7, 0.14), std(0x3c4148, { roughness: 0.5 }), 0, 0, 0, cto);
    // portas de drop na face de baixo da CTO: placa de adaptadores colada no corpo e conectores encaixados nela
    m(RB(1.36, 0.08, 0.56, 0.03), std(0x2a2e34, { roughness: 0.6 }), 0, -0.99, 0, cto);
    for (let i = 0; i < 8; i++) m(RB(0.16, 0.16, 0.16, 0.03), std(VERDE), -0.5 + (i % 4) * 0.33, -1.1, 0.15 - Math.floor(i / 4) * 0.3, cto);
    m(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 16), std(PRETO), 0, 1.2, 0, cto);
    // drop em catenária da CTO até a parede da casa e descendo por dentro até a roseta
    tubo([V(32.9, 4.02, -0.8), V(32.85, 3.8, -0.78), V(31, 4.3, -0.6), V(29.5, 5.6, -0.7), V(27.8, 7.6, -0.9), V(25, 7.75, -0.98), V(18, 7.75, -0.98), V(15.5, 7.7, -0.98), V(15.3, 7.3, -0.98), V(15.3, 4.8, -0.98)], 0.06, std(PRETO), g, 120);
    const luz = [0, 1, 2].map(() => { const s = glow(ACC2, 0.4, 0.9); g.add(s); return s; });
    const cur = new THREE.CatmullRomCurve3([V(32.9, 4.02, -0.8), V(32.85, 3.8, -0.78), V(31, 4.3, -0.6), V(29.5, 5.6, -0.7), V(27.8, 6.4, -0.9), V(25, 6.5, -1.0)]);
    // medidor na porta da CTO (bom) e na casa (ruim)
    const mCto = powerMeter(g, 31.7, 2.9, 0.6, 1.0); mCto.g.rotation.y = -0.35; mCto.desenha('-21.5', '1490', '', false);
    const mCasa = powerMeter(g, 26.0, 2.9, 0.6, 1.0); mCasa.g.rotation.y = 0.35; mCasa.desenha('-27.8', '1490', 'ruim', false);
    tubo([V(31.7, 4.85, 0.6), V(32.4, 4.3, 0.0), V(33.23, 3.75, -0.75), V(33.23, 4.02, -0.8)], 0.035, std(AMARELO), g);
    const alerta = glow(0xff4d4d, 2.2, 0); alerta.position.set(26.0, 3.3, 1.0); g.add(alerta);
    const ok = glow(0x3dff9a, 2.0, 0); ok.position.set(31.7, 3.3, 1.0); g.add(ok);
    ANIM.push((t, atual, lt) => {
      luz.forEach((s, j) => { const u = ((t * 0.25) + j / 3) % 1; s.position.copy(cur.getPointAt(u)); });
      const on = atual === 'caminho';
      ok.material.opacity = on ? 0.35 * clamp((lt - 1.4) / 0.4) : 0; alerta.material.opacity = on ? 0.4 * clamp(lt / 0.4) * (0.7 + 0.3 * Math.sin(t * 5)) : 0;
    });
    P.caminho = { alvo: V(30.0, 4.3, 0), cam: V(0, 1.4, 16.5) };
  }

  // ---------------------------------------------------------------- power meter PON no meio do caminho
  function pon() {
    const g = new THREE.Group(); g.position.set(23.0, Y_PRAT + 1.1, -0.1); S.add(g);
    m(RB(1.6, 2.2, 0.6, 0.18), std(0x1f5fa8, { roughness: 0.6 }), 0, 0, -0.04, g);                                    // capa azul
    m(RB(1.38, 2.0, 0.64, 0.12), std(0x2a2e35, { roughness: 0.45 }), 0, 0, 0.02, g);
    const lcd = canvasTex(512, 400);
    (function () { const c = lcd.g; c.fillStyle = '#b9c7a7'; c.fillRect(0, 0, 512, 400); c.fillStyle = '#1d2418';
      c.font = 'bold 40px "DejaVu Sans Mono", monospace'; c.textAlign = 'left'; c.fillText('PON', 24, 56);
      [['1490', '-18,4', 'download'], ['1550', '  ---', ''], ['1310', '+2,1', 'upload']].forEach(([l, v, s], i) => { const y = 140 + i * 105;
        c.font = 'bold 44px "DejaVu Sans Mono", monospace'; c.fillText(l, 24, y); c.font = 'bold 64px "DejaVu Sans Mono", monospace'; c.textAlign = 'right'; c.fillText(v, 470, y); c.textAlign = 'left';
        c.font = 'bold 22px "DejaVu Sans Mono", monospace'; c.fillText(s, 24, y + 30); });
      lcd.t.needsUpdate = true; })();
    m(new THREE.PlaneGeometry(1.1, 0.86), bas(0xffffff, { map: lcd.t }), 0, 0.42, 0.35, g);
    [-0.35, 0.35].forEach((x, i) => { m(RB(0.3, 0.3, 0.3, 0.04), std(VERDE), x, 1.2, 0, g); const s = glow(i ? 0xff9a3c : ACC2, 0.3, 0.8); s.position.set(x, 1.45, 0.1); g.add(s); });
    tubo([V(22.65, Y_PRAT + 2.45, -0.1), V(22.4, Y_PRAT + 3.2, 0), V(21.0, Y_PRAT + 3.0, 0.2), V(20.4, Y_PRAT + 2.3, 0.3)], 0.05, std(AMARELO), S);
    tubo([V(23.35, Y_PRAT + 2.45, -0.1), V(23.7, Y_PRAT + 3.1, -0.2), V(24.6, Y_PRAT + 2.0, -0.6), V(24.7, Y_PRAT + 0.2, -0.7)], 0.05, std(AMARELO), S);
    const rajada = glow(0xff9a3c, 0.5, 0); g.add(rajada);
    ANIM.push((t, atual) => { const f = (t * 1.6) % 1; rajada.position.set(0.35, 1.45 + f * 0.8, 0.1); rajada.material.opacity = atual === 'pon' && f < 0.35 ? 1 : 0; });   // upload em rajadas
    P.pon = { alvo: V(23.0, Y_PRAT + 1.3, 0), cam: V(0.6, 0.9, 6.0) };
  }

  // ---------------------------------------------------------------- ciclo
  const M3 = { on: false };
  M3.PECAS = ['medidor', 'lambda', 'inspecao', 'encaixe', 'leitura', 'caminho', 'pon', 'geral'];
  M3.init = async function (stage, st) {
    ST = st; W = st.w; H = st.h; PORT = H > W;
    ACC = new THREE.Color(st.theme.accent || '#19c3ff'); ACC2 = new THREE.Color(st.theme.accent2 || '#3dff9a');
    GLOW = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(st.scale3d || 0.75); R.setSize(W, H, false);
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    const cv = R.domElement; cv.id = 'gl3d'; Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' }); stage.appendChild(cv);
    S = new THREE.Scene(); S.background = new THREE.Color(0x05070c); S.fog = new THREE.Fog(0x05070c, 20, 60);
    if (window.THREEX && THREEX.RoomEnvironment) { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new THREEX.RoomEnvironment(R), 0.04).texture; pm.dispose(); }
    S.add(new THREE.HemisphereLight(0xfff1dc, 0x1a1410, 0.45));
    const key = new THREE.SpotLight(0xfff0dd, 200, 40, 0.5, 0.7); key.position.set(18, 9, 10); key.target.position.set(19, 3.5, 0); S.add(key, key.target);
    const frente = new THREE.DirectionalLight(0xffffff, 0.9); frente.position.set(14, 6, 14); S.add(frente);
    C = new THREE.PerspectiveCamera(PORT ? 46 : 34, W / H, 0.03, 200);
    if (PORT) C.setViewOffset(W, H, 0, -H * 0.15, W, H);
    casa(); onuEMedidor(); inspecao(); caminho(); pon();
    P.geral = { alvo: V(20, 3.2, 0), cam: V(0.01, 7, 22) };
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
    const off = pos.clone().sub(alvo); off.applyAxisAngle(V(0, 1, 0), (atual === 'geral' ? 0.05 : 0.14) * Math.sin(k * Math.PI * 0.8)).multiplyScalar(1 - 0.05 * k);
    C.position.copy(alvo).add(off); C.lookAt(alvo);
    const params = (seg && seg.params) || {};
    ANIM.forEach(f => f(t, atual, lt, params));
    R.render(S, C);
  };
  window.VIDEO3D = window.VIDEO3D || {};
  window.VIDEO3D.redes06 = M3;
})();
