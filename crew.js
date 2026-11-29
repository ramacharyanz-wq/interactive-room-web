// The Paper Crew — the owner's player characters (Claude Design "3D Game Coins" → "Player characters — The Paper
// Crew", 29 Nov 2026), ported from its artboard code: papercraft animal heads with a paper collar in the player's
// colour and a spinning pinwheel on top. Only changes: three r170 colour-space names, and a wrapper that turns the
// head to face the way the player looks (the artboard faces +z; the room's camera looks along -z).
import * as THREE from "three"

class Crew {
  constructor() {
    this.cast = [
      { name: 'Ram', hex: '#E0503A', kind: 'tiger', animal: 'Tiger', male: true },
      { name: 'Kiran', hex: '#2BB3A8', kind: 'wolf', animal: 'Wolf', male: true },
      { name: 'Hari', hex: '#F2C23A', kind: 'bull', animal: 'Yak bull', male: true },
      { name: 'Bishal', hex: '#8B5E3C', kind: 'rhino', animal: 'Armoured rhino', male: true },
      { name: 'Suman', hex: '#5A6B8C', kind: 'eagle', animal: 'Eagle', male: true },
      { name: 'Sita', hex: '#3BAA55', kind: 'snowLeopard', animal: 'Snow leopard' },
      { name: 'Gita', hex: '#3A7BD5', kind: 'cloudedLeopard', animal: 'Clouded leopard' },
      { name: 'Maya', hex: '#9B59D0', kind: 'fox', animal: 'Fox' },
      { name: 'Asha', hex: '#E86FA0', kind: 'cobra', animal: 'King cobra' },
      { name: 'Puja', hex: '#F28C28', kind: 'raven', animal: 'Raven' }
    ];
  }
  nameSprite(T, text, hex) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '400 84px "Bebas Neue", Impact, sans-serif'; g.font = font;
    const label = text.toUpperCase();
    const w = Math.ceil(g.measureText(label).width) + 60, h = 110; c.width = w; c.height = h;
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(255,250,240,0.95)'; g.lineJoin = 'round'; g.strokeText(label, w / 2, h / 2 + 4);
    g.fillStyle = '#2B2420'; g.fillText(label, w / 2, h / 2 + 4);
    g.fillStyle = hex; g.fillRect(w / 2 - 22, h - 12, 44, 6);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(0.055 * w / h, 0.055, 1); return s;
  }

  // ---------- painted skins ----------
  furBumpTex(T) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, l = 3 + Math.random() * 7, a = Math.PI / 2 + (Math.random() - 0.5) * 0.7;
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2); return t;
  }

  skinSpec(kind, hex) {
    const S = {
      tiger: { base: '#C9621C', dark: '#5A2408', light: '#F1E8D8', pattern: 'fur', fur: 9, marks: (m) => {
        m.sym((s) => {
          for (let k = 0; k < 6; k++) m.stripe([[s * (0.72 + k * 0.2), 0.62], [s * (0.95 + k * 0.2), 0.12], [s * (0.82 + k * 0.2), -0.4]], 15, '#141010');
          m.stripe([[s * 0.14, 0.8], [s * 0.1, 0.55], [s * 0.07, 0.36]], 10, '#141010');
          m.stripe([[s * 0.3, 0.74], [s * 0.26, 0.55], [s * 0.2, 0.4]], 9, '#141010');
          m.stripe([[s * 0.34, -0.04], [s * 0.31, -0.18], [s * 0.26, -0.32]], 6, '#141010');
          m.blob(s * 0.4, 0.24, 26, 9, '#F1E8D8');
          for (let k = 0; k < 4; k++) m.stripe([[Math.PI + s * (0.2 + k * 0.25), 0.7], [Math.PI + s * (0.28 + k * 0.25), 0.2], [Math.PI + s * (0.22 + k * 0.25), -0.3]], 13, '#141010');
        });
        m.stripe([[0, 0.9], [0.01, 0.65], [0, 0.45]], 12, '#141010');
        m.scar([[0.34, 0.36], [0.4, 0.1], [0.46, -0.2]]);
      } },
      wolf: { base: '#6E6A66', dark: '#24211F', light: '#D6CFC2', pattern: 'fur', fur: 11, marks: (m) => {
        m.sym((s) => {
          m.blob(s * 0.42, 0.06, 46, 20, 'rgba(26,24,22,0.7)');
          m.blob(s * 0.4, 0.26, 16, 7, '#E3DCCF');
          m.stripe([[s * 0.36, 0.34], [s * 0.38, 0.05], [s * 0.42, -0.26]], 7, hex);
          m.stripe([[s * 0.5, 0.3], [s * 0.52, 0.02], [s * 0.56, -0.22]], 6, hex);
        });
        m.scar([[-0.3, 0.34], [-0.36, 0.08], [-0.42, -0.18]]);
      } },
      bull: { base: '#2C211A', dark: '#120C08', light: '#5A4433', pattern: 'curls', fur: 6, marks: (m) => {
        m.poly([[0, 0.72], [0.08, 0.5], [0, 0.3], [-0.08, 0.5]], '#CDBFA6');
        m.scar([[-0.12, 0.62], [0.05, 0.48], [0.2, 0.4]]);
      } },
      rhino: { base: '#6E6B66', dark: '#3E3C38', light: '#8C8984', pattern: 'hide', marks: (m) => {
        for (let i = 0; i < 26; i++) m.blob((Math.random() - 0.5) * 6.2, -0.2 - Math.random() * 0.9, 10 + Math.random() * 30, 6 + Math.random() * 14, 'rgba(92,70,48,0.35)');
        m.scar([[0.2, 0.3], [0.28, 0.05], [0.34, -0.2]]);
        m.scar([[-0.5, 0.1], [-0.6, -0.05]]);
      } },
      eagle: { base: '#3B2A1E', dark: '#B8862E', darkTop: true, light: '#4E3826', pattern: 'feathers', marks: (m) => {
        m.sym((s) => { m.stripe([[s * 0.46, 0.22], [s * 0.5, 0.0], [s * 0.54, -0.22]], 7, hex); m.stripe([[s * 0.3, 0.3], [s * 0.5, 0.33], [s * 0.7, 0.28]], 4, '#E9DCC4'); });
      } },
      snowLeopard: { base: '#C9C4BA', dark: '#8E897F', light: '#F0ECE4', pattern: 'fur', fur: 8, marks: (m) => {
        for (let i = 0; i < 70; i++) {
          const ax = (Math.random() - 0.5) * 6.2, ay = -0.3 + Math.random() * 1.15;
          if (Math.abs(ax) < 0.45 && ay < 0.25) continue;
          m.ring(ax, ay, 7 + Math.random() * 8, '#3E3B37');
        }
        m.sym((s) => { m.dot(s * 0.12, 0.45, 4, '#3E3B37'); m.dot(s * 0.22, 0.52, 4, '#3E3B37'); m.dot(s * 0.08, 0.62, 3, '#3E3B37'); m.stripe([[s * 0.44, -0.08], [s * 0.5, -0.2]], 5, hex); });
      } },
      cloudedLeopard: { base: '#A8834E', dark: '#5E4528', light: '#EAE1CC', pattern: 'fur', fur: 8, marks: (m) => {
        for (let i = 0; i < 16; i++) {
          const ax = (Math.random() - 0.5) * 6.2, ay = -0.35 + Math.random() * 1.0;
          if (Math.abs(ax) < 0.5 && ay < 0.3) continue;
          m.cloud(ax, ay, 26 + Math.random() * 24);
        }
        m.sym((s) => { m.stripe([[s * 0.1, 0.75], [s * 0.12, 0.5]], 5, '#2A2016'); m.dot(s * 0.22, 0.56, 4, '#2A2016'); m.stripe([[s * 0.42, -0.02], [s * 0.4, -0.2]], 5, '#2A2016'); });
      } },
      fox: { base: '#B8461A', dark: '#5E200A', light: '#F2ECE2', pattern: 'fur', fur: 10, marks: (m) => {
        m.sym((s) => {
          m.blob(s * 0.55, -0.28, 70, 34, '#F2ECE2');
          m.stripe([[s * 0.38, 0.0], [s * 0.26, -0.1], [s * 0.14, -0.16]], 5, '#3A1408');
          [0, 1, 2].forEach((k) => m.dot(s * (0.36 + k * 0.07), -0.2 - k * 0.03, 3.5, hex));
        });
      } },
      cobra: { base: '#4E4E26', dark: '#24240F', light: '#C9B45A', pattern: 'scales', marks: (m) => {
        [0.5, 0.25, 0.0].forEach((y) => m.band(y, 10, 'rgba(201,180,90,0.55)'));
        m.sym((s) => m.stripe([[s * 0.3, 0.06], [s * 0.6, 0.0]], 5, '#141408'));
      } },
      raven: { base: '#15151C', dark: '#05050A', light: '#20202A', pattern: 'feathers', sheen: true, marks: (m) => {
        m.sym((s) => m.stripe([[s * 0.44, -0.06], [s * 0.5, -0.16], [s * 0.58, -0.22]], 5, hex));
      } }
    };
    return Object.assign({ key: kind }, S[kind]);
  }

  paintSkin(T, sp) {
    const W = 1024, H = 512;
    const c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = b.width = W; c.height = b.height = H;
    const g = c.getContext('2d'), gb = b.getContext('2d');
    const P = (ax, ay) => [((0.25 + ax / (Math.PI * 2)) % 1 + 1) % 1 * W, (0.5 - ay / Math.PI) * H];
    const R = (() => { let st = sp.key.length * 977 + 13; return () => { st = (st * 16807) % 2147483647; return st / 2147483647; }; })();
    g.fillStyle = sp.base; g.fillRect(0, 0, W, H);
    gb.fillStyle = '#808080'; gb.fillRect(0, 0, W, H);
    // shading: top/back darker (or golden top for the eagle), lighter lower face
    let gr = g.createLinearGradient(0, 0, 0, H * 0.5); gr.addColorStop(0, sp.dark); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = sp.darkTop ? 0.85 : 0.55; g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.5); g.globalAlpha = 1;
    const [bx, by] = P(Math.PI, 0); gr = g.createRadialGradient(bx, by, 0, bx, by, W * 0.3); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const [lx, ly] = P(0, -0.5); gr = g.createRadialGradient(lx, ly, 0, lx, ly, W * 0.2); gr.addColorStop(0, sp.light); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // marking helpers (drawn on colour; grooves/raised lines on bump)
    const m = {
      sym: (fn) => [-1, 1].forEach(fn),
      stripe: (pts, w, col) => {
        const q = pts.map(([a, y]) => P(a, y)); const n = 24;
        const at = (t) => { if (q.length === 2) return [q[0][0] + (q[1][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * t];
          const u = 1 - t; return [u * u * q[0][0] + 2 * u * t * q[1][0] + t * t * q[2][0], u * u * q[0][1] + 2 * u * t * q[1][1] + t * t * q[2][1]]; };
        if (Math.abs(q[0][0] - q[q.length - 1][0]) > W / 2) return;
        g.fillStyle = col; gb.fillStyle = 'rgba(0,0,0,0.25)';
        for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = at(t), r = Math.max(0.6, w * 0.5 * Math.sin(Math.PI * (0.15 + t * 0.85))); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); gb.beginPath(); gb.arc(x, y, r * 0.6, 0, 7); gb.fill(); }
      },
      blob: (ax, ay, rx, ry, col) => { const [x, y] = P(ax, ay); g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); },
      dot: (ax, ay, r, col) => { const [x, y] = P(ax, ay); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
      ring: (ax, ay, r, col) => { const [x, y] = P(ax, ay); g.strokeStyle = col; g.lineWidth = 3.5; const a0 = R() * 6; g.beginPath(); g.arc(x, y, r, a0, a0 + 4.6); g.stroke(); gb.strokeStyle = 'rgba(0,0,0,0.25)'; gb.lineWidth = 2; gb.beginPath(); gb.arc(x, y, r, a0, a0 + 4.6); gb.stroke(); },
      cloud: (ax, ay, r) => { const [x, y] = P(ax, ay); g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rr = r * (0.6 + R() * 0.5); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.6; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fillStyle = 'rgba(94,69,40,0.85)'; g.fill(); g.strokeStyle = '#2A2016'; g.lineWidth = 5; g.stroke(); },
      poly: (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([a, y], i) => { const [x, yy] = P(a, y); i ? g.lineTo(x, yy) : g.moveTo(x, yy); }); g.closePath(); g.fill(); },
      band: (ay, w, col) => { const [, y] = P(0, ay); g.fillStyle = col; g.fillRect(0, y - w / 2, W, w); },
      scar: (pts) => {
        const q = pts.map(([a, y]) => P(a, y));
        [[g, '#E9C9B4', 3.2], [gb, 'rgba(255,255,255,0.8)', 3.5]].forEach(([ctx, col, w]) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); });
        for (let i = 0; i < q.length - 1; i++) { const mx = (q[i][0] + q[i + 1][0]) / 2, my = (q[i][1] + q[i + 1][1]) / 2; g.strokeStyle = '#D9A890'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(mx - 6, my - 3); g.lineTo(mx + 6, my + 3); g.stroke(); }
      }
    };
    if (sp.marks) sp.marks(m);
    // surface pattern
    if (sp.pattern === 'paper') {
      for (let i = 0; i < 5000; i++) { const x = R() * W, y = R() * H, l = 2 + R() * 6, a = R() * 6.28; g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    } else if (sp.pattern === 'fur' || sp.pattern === 'curls') {
      const n = sp.pattern === 'curls' ? 2600 : 9000;
      for (let i = 0; i < n; i++) {
        const x = R() * W, y = R() * H, l = (sp.fur || 8) * (0.5 + R());
        const light = R() < 0.45, a = 0.05 + R() * 0.12;
        g.strokeStyle = light ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + (a + 0.04) + ')';
        gb.strokeStyle = light ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
        g.lineWidth = gb.lineWidth = 1 + R();
        [g, gb].forEach((ctx) => { ctx.beginPath(); if (sp.pattern === 'curls') { ctx.arc(x, y, l * 0.6, R() * 6, R() * 6 + 3.5); } else { const ang = Math.PI / 2 + (R() - 0.5) * 0.8; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(ang) * l * 0.5 + (R() - 0.5) * 3, y + Math.sin(ang) * l * 0.5, x + Math.cos(ang) * l, y + Math.sin(ang) * l); } ctx.stroke(); });
      }
    } else if (sp.pattern === 'feathers' || sp.pattern === 'scales') {
      const sx = sp.pattern === 'feathers' ? 22 : 13, sy = sp.pattern === 'feathers' ? 14 : 9;
      for (let row = 0, y = 0; y < H + sy; row++, y += sy) {
        for (let x = (row % 2) * sx / 2; x < W + sx; x += sx) {
          g.lineWidth = gb.lineWidth = sp.pattern === 'feathers' ? 2 : 1.4;
          g.strokeStyle = 'rgba(0,0,0,0.35)'; gb.strokeStyle = 'rgba(0,0,0,0.45)';
          [g, gb].forEach((ctx) => { ctx.beginPath(); ctx.ellipse(x, y, sx * 0.55, sy * 0.85, 0, 0.1, Math.PI - 0.1); ctx.stroke(); });
          if (sp.sheen && R() < 0.6) { g.strokeStyle = R() < 0.5 ? 'rgba(120,80,220,0.35)' : 'rgba(60,140,220,0.3)'; g.beginPath(); g.ellipse(x, y - 2, sx * 0.4, sy * 0.6, 0, 0.3, Math.PI - 0.3); g.stroke(); }
          else { g.strokeStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(x, y - 2, sx * 0.4, sy * 0.6, 0, 0.3, Math.PI - 0.3); g.stroke(); }
        }
      }
    } else if (sp.pattern === 'hide') {
      for (let i = 0; i < 420; i++) {
        let x = R() * W, y = R() * H; const len = 20 + R() * 70;
        [[g, 'rgba(30,28,24,0.28)', 1.6], [gb, 'rgba(0,0,0,0.6)', 2.2]].forEach(([ctx, col, w]) => {
          ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y);
          for (let k = 1; k <= 6; k++) ctx.lineTo(x + k * len / 6, y + Math.sin(k * 1.3 + i) * 3); ctx.stroke();
        });
      }
      for (let i = 0; i < 2500; i++) { const x = R() * W, y = R() * H; g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)'; g.fillRect(x, y, 2, 2); }
    }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const bump = new T.CanvasTexture(b);
    return { map, bump };
  }

  folds(T, m) {
    if (!m.material || Array.isArray(m.material) || !m.material.color) return;
    const col = m.material.color.clone().multiplyScalar(0.55);
    const l = new T.LineSegments(new T.EdgesGeometry(m.geometry, 18), new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.45 }));
    m.add(l);
  }

  // ---------- hard-edged kit ----------
  kit(T, g) {
    const fb = this.furBump;
    const M = (hex, o) => { const mt = new T.MeshStandardMaterial(Object.assign({ color: new T.Color(hex), roughness: 0.92, flatShading: true }, o || {})); mt.bumpMap = null; mt.roughness = Math.max(mt.roughness, 0.55); return mt; };
    const add = (geo, hex, p, r, o) => {
      const m = new T.Mesh(geo, typeof hex === 'string' ? M(hex, o) : hex);
      if (p) m.position.set(p[0], p[1], p[2]); if (r) m.rotation.set(r[0], r[1], r[2]);
      m.castShadow = true; g.add(m); this.folds(T, m); return m;
    };
    const ell = (hex, p, h, r, o, det) => { const m = add(new T.IcosahedronGeometry(1, det ?? 1), hex, p, r, o); m.scale.set(h[0], h[1], h[2]); return m; };
    const cone = (hex, rad, len, p, r, o, seg) => add(new T.ConeGeometry(rad, len, seg || 6), hex, p, r, o);
    const box = (hex, s3, p, r, o) => add(new T.BoxGeometry(s3[0], s3[1], s3[2]), hex, p, r, o);
    const torus = (hex, R, tube, p, r, o) => add(new T.TorusGeometry(R, tube, 6, 24), hex, p, r, o);
    const mirror = (fn) => [-1, 1].forEach(fn);
    const skin = (spec, p, h) => {
      const tx = this.paintSkin(T, Object.assign({}, spec, { pattern: 'paper' }));
      const m = new T.Mesh(new T.SphereGeometry(1, 12, 9), new T.MeshStandardMaterial({ map: tx.map, roughness: 0.9, flatShading: true }));
      m.position.set(p[0], p[1], p[2]); m.scale.set(h[0], h[1], h[2]); m.castShadow = true; g.add(m); this.folds(T, m); return m;
    };
    // narrow glowing eye with an angry brow ridge
    const eye = (x, y, z, glow, browHex, o) => {
      o = o || {}; const s = Math.sign(x) || 1;
      const grp = new T.Group(); grp.position.set(x, y, z); grp.rotation.set(0, s * 0.4, 0); g.add(grp);
      const put = (geo, mat, p, sc, rz) => { const m = new T.Mesh(geo, mat); m.position.set(p[0], p[1], p[2]); m.scale.set(sc[0], sc[1], sc[2]); if (rz) m.rotation.z = rz; grp.add(m); return m; };
      const I = new T.IcosahedronGeometry(1, 1);
      put(I, M('#0B0A0C', { roughness: 0.4 }), [0, 0, 0], [0.014, 0.0075, 0.004], s * 0.12);
      put(I, new T.MeshStandardMaterial({ color: new T.Color(glow), emissive: new T.Color(glow), emissiveIntensity: 0.25, roughness: 0.8 }), [0, 0, 0.0025], [0.0095, 0.0034, 0.0025], s * 0.12);
      if (o.slit) put(new T.BoxGeometry(1, 1, 1), M('#000000'), [0, 0, 0.0048], [0.0013, 0.0058, 0.001]);
      // brow: a slim sculpted ridge that hugs the head, angled down toward the nose
      const browMat = M(browHex, { bumpMap: null });
      if (o.female) {
        put(I, M('#050505', { bumpMap: null }), [s * 0.0125, 0.0028, 0.0022], [0.0055, 0.0009, 0.001], s * 0.4);
        [0, 1].forEach((k) => put(new T.BoxGeometry(1, 1, 1), M('#050505', { bumpMap: null }), [s * (0.004 + k * 0.004), 0.0058, 0.0028], [0.0007, 0.0032, 0.0007], s * (-0.55 - k * 0.25)));
      }
      return grp;
    };
    return { M, add, ell, cone, box, torus, mirror, eye, skin };
  }

  // neck wrap in the player colour, rotor, gender extras
  finish(T, g, K, o) {
    const { hex, neckHex, neckR, neckY, top, beard, earrings, scar } = o;
    if (neckHex) K.add(new T.CylinderGeometry(neckR * 0.85, neckR, 0.07, 8), neckHex, [0, neckY, 0]);
    // folded paper collar in the player colour
    K.add(new T.CylinderGeometry(neckR + 0.012, neckR + 0.02, 0.024, 10, 1, true), hex, [0, neckY - 0.03, 0], null, { side: T.DoubleSide });
    K.add(new T.CylinderGeometry(neckR + 0.0125, neckR + 0.0125, 0.004, 10, 1, true), '#FFF8EE', [0, neckY - 0.017, 0], null, { side: T.DoubleSide });
    if (beard) K.ell(beard[3], [beard[0], beard[1], beard[2]], beard[4]);
    if (earrings) earrings.forEach((p) => K.torus('#D4AF37', 0.007, 0.0017, p, [0, Math.PI / 2, 0], { roughness: 0.4, metalness: 0.6 }));
    if (scar) K.box('#E9C9B4', [0.0035, 0.05, 0.003], scar[0], [0, 0, scar[1]], { roughness: 0.8 });
    // paper pinwheel on a stick
    K.add(new T.CylinderGeometry(0.0025, 0.0025, 0.075, 6), '#C9A06A', [0, top + 0.037, 0], null, { roughness: 0.8 });
    const wheel = new T.Group(); wheel.position.set(0, top + 0.078, 0.006); g.add(wheel);
    const tri = (pts, color) => {
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); geo.computeVertexNormals();
      const m = new T.Mesh(geo, K.M(color, { side: T.DoubleSide, roughness: 0.9 })); m.castShadow = true; wheel.add(m); this.folds(T, m); return m;
    };
    const Rw = 0.045;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, c = Math.cos(a), sn = Math.sin(a);
      const P = (x, y, z) => [x * c - y * sn, x * sn + y * c, z];
      tri([P(0, 0, 0), P(Rw, 0, 0), P(Rw * 0.55, Rw * 0.55, 0.012)], hex);
      tri([P(0, 0, 0), P(Rw * 0.55, Rw * 0.55, 0.012), P(0, Rw, 0)], '#FFF8EE');
    }
    K.ell('#D4AF37', [0, top + 0.078, 0.02], [0.005, 0.005, 0.005], null, { roughness: 0.4, metalness: 0.6 });
    g.userData.prop = wheel;
  }

  // ================= MEN =================
  tiger(T, g, p) {
    const K = this.kit(T, g), O = '#C9621C', W = '#E9E1D2', D = '#141010';
    K.skin(this.skinSpec('tiger', p.hex), [0, 0.02, 0], [0.086, 0.08, 0.09]);
    K.ell(W, [0, -0.036, 0.07], [0.046, 0.03, 0.045]);
    K.ell('#2A1A16', [0, -0.012, 0.112], [0.015, 0.009, 0.008]);
    K.mirror((s) => {
      K.cone(O, 0.017, 0.032, [s * 0.06, 0.088, -0.01], [0, 0, s * -0.35]);
      K.cone(D, 0.011, 0.021, [s * 0.061, 0.091, -0.006], [0, 0, s * -0.35]);
      [0, 1, 2].forEach((k) => K.cone(W, 0.011, 0.03, [s * 0.078, -0.025 - k * 0.016, 0.03 - k * 0.012], [0, 0, s * (Math.PI / 2 + 0.35 + k * 0.15)]));
      K.cone('#F5F1E8', 0.0055, 0.022, [s * 0.014, -0.058, 0.098], [Math.PI, 0, 0]);
      K.eye(s * 0.036, 0.024, 0.084, '#FFB020', '#7A3A10', { slit: true });
    });
    this.finish(T, g, K, { hex: p.hex, neckHex: O, neckR: 0.052, neckY: -0.095, top: 0.105, scar: [[0.04, 0.03, 0.093], 0.35], earrings: [[0.074, 0.075, -0.012]] });
  }

  wolf(T, g, p) {
    const K = this.kit(T, g), G = '#5E5B58', L = '#A9A49C', D = '#1A1816';
    K.skin(this.skinSpec('wolf', p.hex), [0, 0.025, -0.01], [0.075, 0.075, 0.085]);
    K.ell(L, [0, -0.02, 0.085], [0.036, 0.03, 0.06]);
    K.ell(D, [0, -0.006, 0.145], [0.013, 0.009, 0.009]);
    K.ell(L, [0, -0.05, 0.07], [0.035, 0.016, 0.045]);
    K.mirror((s) => {
      K.cone(G, 0.017, 0.046, [s * 0.046, 0.098, -0.025], [-0.1, 0, s * -0.2]);
      K.cone(D, 0.009, 0.028, [s * 0.046, 0.095, -0.014], [-0.1, 0, s * -0.2]);
      [0, 1, 2, 3].forEach((k) => K.cone(G, 0.013, 0.036, [s * (0.068 - k * 0.005), -0.03 - k * 0.018, -0.03 - k * 0.01], [0, 0, s * (Math.PI / 2 + 0.6 + k * 0.2)]));
      K.cone('#F2EEE6', 0.005, 0.022, [s * 0.016, -0.04, 0.12], [Math.PI, 0, 0]);
      K.eye(s * 0.034, 0.03, 0.074, '#7FD4FF', '#2B2826');
    });
    K.ell(D, [0, -0.06, 0.05], [0.04, 0.02, 0.04]);
    this.finish(T, g, K, { hex: p.hex, neckHex: G, neckR: 0.05, neckY: -0.095, top: 0.13, scar: [[-0.035, 0.03, 0.082], -0.3], earrings: [[0.065, 0.1, -0.03], [0.06, 0.088, -0.03]] });
  }

  bull(T, g, p) {
    const K = this.kit(T, g), B = '#2C211A', B2 = '#4A3628', H = '#E2D5BA';
    K.skin(this.skinSpec('bull', p.hex), [0, 0.025, -0.01], [0.088, 0.082, 0.095]);
    K.ell(B2, [0, -0.032, 0.075], [0.052, 0.045, 0.058]);
    K.ell('#1A120D', [0, -0.034, 0.128], [0.038, 0.022, 0.012]);
    K.torus('#C9A23A', 0.016, 0.0035, [0, -0.06, 0.138], null, { roughness: 0.2, metalness: 0.95 });
    K.mirror((s) => {
      K.cone(H, 0.013, 0.044, [s * 0.1, 0.07, 0], [0, 0, s * Math.PI / 2 + s * -0.15]);
      K.cone(H, 0.008, 0.042, [s * 0.126, 0.097, 0.01], [0.2, 0, s * 0.35]);
      K.ell(B, [s * 0.09, 0.03, -0.01], [0.028, 0.012, 0.016], [0, 0, s * -0.2]);
      K.eye(s * 0.045, 0.028, 0.074, '#FF3B2E', '#120C08');
    });
    [[-0.03, 0.09, 0.05], [0, 0.1, 0.05], [0.03, 0.09, 0.05]].forEach(([x, y, z]) => K.cone(B, 0.013, 0.028, [x, y - 0.004, z], [0.6, 0, x * -6]));
    this.finish(T, g, K, { hex: p.hex, neckHex: B, neckR: 0.06, neckY: -0.105, top: 0.11, beard: [0, -0.082, 0.052, B, [0.026, 0.034, 0.022]] });
  }

  rhino(T, g, p) {
    const K = this.kit(T, g), G = '#6E6B66', G2 = '#57544F', S = '#A8ADB5';
    K.skin(this.skinSpec('rhino', p.hex), [0, 0.03, -0.015], [0.08, 0.078, 0.095]);
    K.ell(G, [0, -0.025, 0.07], [0.058, 0.052, 0.075]);
    K.cone('#B8AE9A', 0.019, 0.062, [0, 0.03, 0.128], [-0.5, 0, 0]);
    K.cone('#B8AE9A', 0.011, 0.028, [0, 0.066, 0.085], [-0.6, 0, 0]);
    [[0, 0.1, 0.0], [0, 0.09, 0.04], [0, 0.095, -0.04]].forEach(([x, y, z]) => K.box(G2, [0.054, 0.009, 0.027], [x, y - 0.004, z], [z * -3, 0, 0]));
    K.mirror((s) => {
      K.cone(G, 0.012, 0.034, [s * 0.056, 0.095, -0.05], [0.2, 0, s * -0.35]);
      [[0.07, 0.06, 0.03], [0.078, 0.03, 0.04], [0.074, 0.0, 0.05]].forEach(([x, y, z]) => K.ell(S, [s * x, y, z], [0.006, 0.006, 0.006], null, { roughness: 0.2, metalness: 0.95 }));
      K.eye(s * 0.058, 0.03, 0.058, '#FF8A1E', G2);
    });
    this.finish(T, g, K, { hex: p.hex, neckHex: G, neckR: 0.06, neckY: -0.1, top: 0.11, scar: [[-0.04, -0.02, 0.11], 0.6] });
  }

  eagle(T, g, p) {
    const K = this.kit(T, g), Br = '#3B2A1E', Gd = '#B8862E';
    K.skin(this.skinSpec('eagle', p.hex), [0, 0.015, -0.005], [0.066, 0.07, 0.078]);
    K.ell(Gd, [0, 0.04, -0.045], [0.06, 0.05, 0.05]);
    K.cone(Br, 0.045, 0.1, [0, -0.07, -0.015], [0.15, 0, 0], null, 8);
    K.ell('#E0B53A', [0, -0.004, 0.068], [0.022, 0.016, 0.018]);
    K.cone('#E0B53A', 0.017, 0.055, [0, -0.008, 0.098], [Math.PI / 2, 0, 0]);
    K.cone('#1A1410', 0.009, 0.03, [0, -0.025, 0.122], [Math.PI / 2 + 1.0, 0, 0]);
    K.mirror((s) => {
      [0, 1, 2].forEach((k) => K.cone(Br, 0.009, 0.032, [s * 0.03, 0.05 - k * 0.012, -0.07 - k * 0.01], [-1.2, 0, s * 0.3]));
      K.eye(s * 0.038, 0.022, 0.06, '#FFC21A', '#1F150E');
    });
    this.finish(T, g, K, { hex: p.hex, neckHex: null, neckR: 0.048, neckY: -0.1, top: 0.1 });
  }

  // ================= WOMEN =================
  snowLeopard(T, g, p) {
    const K = this.kit(T, g), G = '#C9C4BA', W = '#EDE9E1', S = '#3E3B37';
    K.skin(this.skinSpec('snowLeopard', p.hex), [0, 0.022, -0.005], [0.078, 0.076, 0.088]);
    K.ell(W, [0, -0.034, 0.072], [0.038, 0.026, 0.042]);
    K.ell('#8E5E5A', [0, -0.012, 0.108], [0.012, 0.008, 0.007]);
    K.mirror((s) => {
      K.cone(G, 0.02, 0.035, [s * 0.058, 0.085, -0.02], [0, 0, s * -0.35]);
      [[0.03, 0.075, 0.055], [0.058, 0.055, 0.045], [0.076, 0.022, 0.035], [0.072, -0.012, 0.045], [0.045, 0.085, 0.02]].forEach(([x, y, z]) => K.ell(S, [s * x, y, z], [0.008, 0.006, 0.004], [0, s * 0.6, 0]));
      K.cone('#F5F1E8', 0.004, 0.016, [s * 0.012, -0.054, 0.1], [Math.PI, 0, 0]);
      K.eye(s * 0.034, 0.024, 0.08, '#6CFFB0', '#5A5650', { female: true, slit: true });
    });
    this.finish(T, g, K, { hex: p.hex, neckHex: G, neckR: 0.046, neckY: -0.09, top: 0.1, earrings: [[0.066, 0.075, -0.022], [-0.066, 0.075, -0.022], [-0.07, 0.062, -0.022]] });
  }

  cloudedLeopard(T, g, p) {
    const K = this.kit(T, g), T1 = '#A8834E', W = '#E8DFC9', D = '#2A2016';
    K.skin(this.skinSpec('cloudedLeopard', p.hex), [0, 0.02, -0.005], [0.076, 0.074, 0.088]);
    K.ell(W, [0, -0.034, 0.072], [0.036, 0.026, 0.042]);
    K.ell('#2A1A16', [0, -0.012, 0.108], [0.012, 0.008, 0.007]);
    K.mirror((s) => {
      K.cone(T1, 0.018, 0.03, [s * 0.056, 0.082, -0.02], [0, 0, s * -0.35]);
      [[0.062, 0.04, 0.05], [0.074, 0.005, 0.045]].forEach(([x, y, z]) => K.ell(D, [s * x, y, z], [0.016, 0.01, 0.005], [0, s * 0.7, s * 0.4]));
      K.cone('#F5F1E8', 0.004, 0.016, [s * 0.012, -0.054, 0.1], [Math.PI, 0, 0]);
      K.eye(s * 0.033, 0.024, 0.08, '#C9FF4A', '#4E3A22', { female: true, slit: true });
    });
    K.ell('#C9CED6', [0.015, -0.006, 0.112], [0.003, 0.003, 0.003], null, { roughness: 0.2, metalness: 0.95 });
    this.finish(T, g, K, { hex: p.hex, neckHex: T1, neckR: 0.046, neckY: -0.09, top: 0.1, earrings: [[0.064, 0.07, -0.022]] });
  }

  fox(T, g, p) {
    const K = this.kit(T, g), R = '#B8461A', W = '#EFE8DC', D = '#141110';
    K.skin(this.skinSpec('fox', p.hex), [0, 0.025, -0.01], [0.072, 0.07, 0.08]);
    K.ell(R, [0, -0.012, 0.08], [0.03, 0.026, 0.06]);
    K.ell(W, [0, -0.03, 0.075], [0.028, 0.016, 0.055]);
    K.ell(D, [0, -0.002, 0.14], [0.01, 0.008, 0.008]);
    K.mirror((s) => {
      K.cone(R, 0.019, 0.05, [s * 0.048, 0.094, -0.025], [-0.1, 0, s * -0.3]);
      K.cone(D, 0.011, 0.021, [s * 0.054, 0.11, -0.027], [-0.1, 0, s * -0.3]);
      K.cone(W, 0.014, 0.032, [s * 0.058, -0.02, 0.03], [0, 0, s * (Math.PI / 2 + 0.5)]);
      K.eye(s * 0.032, 0.028, 0.074, '#FFA21A', '#5E200A', { female: true, slit: true });
    });
    this.finish(T, g, K, { hex: p.hex, neckHex: R, neckR: 0.044, neckY: -0.09, top: 0.11, earrings: [[-0.062, 0.088, -0.028]] });
  }

  cobra(T, g, p) {
    const K = this.kit(T, g), O = '#4E4E26', Y = '#C9B45A', D = '#1C1C10';
    K.ell(O, [0, -0.02, -0.04], [0.086, 0.094, 0.014], null, null, 2);
    K.skin(Object.assign(this.skinSpec('cobra', p.hex), { base: '#C9B45A', light: '#E3D48A', dark: '#8A7A30' }), [0, -0.02, -0.03], [0.067, 0.075, 0.01]);
    K.skin(this.skinSpec('cobra', p.hex), [0, 0.02, 0.025], [0.05, 0.035, 0.065]);
    K.ell(Y, [0, 0.0, 0.035], [0.042, 0.02, 0.055]);
    K.mirror((s) => {
      K.cone('#F5F1E8', 0.0045, 0.02, [s * 0.016, -0.013, 0.08], [Math.PI, 0, 0]);
      K.eye(s * 0.03, 0.03, 0.06, '#FF2E3A', D, { female: true, slit: true });
    });
    K.box('#B0122A', [0.0025, 0.0015, 0.035], [0, -0.012, 0.1]);
    K.mirror((s) => K.box('#B0122A', [0.002, 0.0015, 0.012], [s * 0.004, -0.012, 0.12], [0, s * 0.4, 0]));
    K.add(new T.CylinderGeometry(0.03, 0.04, 0.1, 8), O, [0, -0.07, -0.005]);
    this.finish(T, g, K, { hex: p.hex, neckHex: null, neckR: 0.042, neckY: -0.1, top: 0.06 });
  }

  raven(T, g, p) {
    const K = this.kit(T, g), Bk = '#15151C', sheen = { roughness: 0.35, metalness: 0.45 };
    K.skin(this.skinSpec('raven', p.hex), [0, 0.015, -0.005], [0.066, 0.068, 0.078]);
    K.cone(Bk, 0.046, 0.1, [0, -0.07, -0.015], [0.15, 0, 0], sheen, 8);
    K.cone('#22222A', 0.019, 0.075, [0, -0.008, 0.11], [Math.PI / 2 + 0.12, 0, 0], { roughness: 0.3, metalness: 0.5 });
    [0, 1, 2, 3, 4].forEach((k) => K.cone('#2A1E40', 0.0065, 0.034 + k * 0.004, [0, 0.07 - k * 0.006, 0.02 - k * 0.022], [-0.9 - k * 0.15, 0, 0], sheen));
    K.mirror((s) => K.eye(s * 0.038, 0.022, 0.062, '#E8E8FF', '#0E0E14', { female: true }));
    this.finish(T, g, K, { hex: p.hex, neckHex: null, neckR: 0.048, neckY: -0.1, top: 0.1, earrings: [[0.062, 0.0, 0.0], [-0.062, 0.0, 0.0]] });
  }

}

const crew = new Crew()
export const HEAD_SCALE = 0.285
export const CAST = crew.cast
export const KINDS = CAST.map((c) => ({ kind: c.kind, animal: c.animal, hex: c.hex }))

/** a player's character: { group, head, prop, tag } — group sits at the eyes, head turns with the player's look */
export function makeCharacter(kind, hex, name) {
  if (!crew.furBump) crew.furBump = crew.furBumpTex(THREE)
  const group = new THREE.Group(), look = new THREE.Group(), head = new THREE.Group()
  look.add(head); head.rotation.y = Math.PI; group.add(look)
  look.scale.setScalar(HEAD_SCALE)                                   // owner 29 Nov: whole character about 10 cm tall (collar to pinwheel tip)
  ;(crew[kind] ? crew[kind] : crew.tiger).call(crew, THREE, head, { hex, name })
  const tag = crew.nameSprite(THREE, name, hex); tag.position.y = 0.085; tag.scale.multiplyScalar(0.6); group.add(tag)
  return { group, look, head, prop: head.userData.prop, tag }
}
