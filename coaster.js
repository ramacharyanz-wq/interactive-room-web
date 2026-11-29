// The mini roller coaster, for the web room (port of the Mac app's CoasterRide.swift + CoinGame.swift, 29 Nov 2026).
// PLAY lever → "Roller coaster": the track builds itself across the room chunk by chunk, the bucket car waits at the
// station under a LET'S RIDE button. Riding: 7 cm eye height, 1:17 scale with Froude-scaled gravity, drive that ramps in,
// smooth brake that parks (hold to roll back), chain lift, trim + brake runs, station stop after a lap. The owner's coin
// set (रु 100 rhino / 500 tiger / 1000 elephant, gear rims) lies along the track: lean into a lane, hop for the high
// ones; caught coins arc into the bucket. Score on the handwritten wall board, best + name kept.
// Shared: the build, and the ride itself (one rider at a time; everyone sees the bucket go round with them in it).
import * as THREE from "three"
import { play as sfx, preload as sfxPreload } from "./sfx.js?v=20261130001616"

const Q_DEBUG = new URLSearchParams(location.search).has("debug")
const ZONES = { station: 1, brake: 2, trim: 3, chain: 4 }
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }
const easeOutBack = (x) => { const c1 = 1.6, c3 = c1 + 1, y = x - 1; return 1 + c3 * y * y * y + c1 * y * y }
const V = (a) => new THREE.Vector3(a[0], a[1], a[2])
function smoothLoop(a, sigma) {
  const n = a.length, r = Math.round(sigma * 3), w = []; let ws = 0
  for (let k = -r; k <= r; k++) { const x = Math.exp(-0.5 * k * k / (sigma * sigma)); w.push(x); ws += x }
  return a.map((_, i) => { const acc = new THREE.Vector3(); for (let k = -r; k <= r; k++) acc.addScaledVector(a[((i + k) % n + n) % n], w[k + r]); return acc.divideScalar(ws) })
}

// ---------------------------------------------------------------- sounds (light synths of the Mac's CoinSounds)
let actx = null
function tone(freqs, len, vol = 0.25, type = "sine", slide = 1) {
  try {
    actx ||= new AudioContext(); const t = actx.currentTime, g = actx.createGain(); g.connect(actx.destination)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len)
    for (const f of freqs) { const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + len); o.connect(g); o.start(t); o.stop(t + len) }
  } catch {}
}
// the ride's own sound: wheels rolling on the rails (rumble rises with speed), chain-lift clacks
const RIDE = {
  start() { try { actx ||= new AudioContext(); actx.resume?.(); const a = actx, len = a.sampleRate * 2, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0)
      let lp = 0; for (let i = 0; i < len; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.08; d[i] = lp * 3 }
      const src = a.createBufferSource(); src.buffer = b; src.loop = true; const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 300; const g = a.createGain(); g.gain.value = 0
      src.connect(f).connect(g).connect(a.destination); src.start(); this.n = { src, f, g } } catch {} },
  set(speed, chain) { const n = this.n; if (!n) return; const k = Math.min(1, Math.abs(speed) / 1.1), t = actx.currentTime
    n.g.gain.setTargetAtTime(0.05 + 0.5 * k, t, 0.08); n.f.frequency.setTargetAtTime(160 + 900 * k, t, 0.08)
    if (chain && Math.abs(speed) > 0.02 && actx.currentTime - (this.lastClack || 0) > 0.11) { this.lastClack = actx.currentTime; tone([1800], 0.03, 0.08, "square", 0.5) } },
  stop() { const n = this.n; if (!n) return; this.n = null; n.g.gain.setTargetAtTime(0, actx.currentTime, 0.15); setTimeout(() => { try { n.src.stop() } catch {} }, 800) },
}
const SND = {
  chime: (value, combo) => { const b = value >= 1000 ? 1320 : value >= 500 ? 1046 : 880; tone([b * (1 + combo * 0.06), b * 1.5 * (1 + combo * 0.06)], 0.35, 0.18, "triangle") },
  clink: () => tone([2600, 3900], 0.08, 0.06, "square"),
  whoosh: () => tone([300], 0.25, 0.05, "sawtooth", 1.8),
  thud: () => tone([110], 0.12, 0.2, "sine", 0.6),
  // construction: each track piece lands with a metal clank + a bolt rattle; a low whir while it builds
  clank: (soft = 1) => { const f = 380 + Math.random() * 260; tone([f, f * 2.76, f * 5.4], 0.22, 0.12 * soft, "triangle", 0.97)
    setTimeout(() => tone([2400 + Math.random() * 900], 0.04, 0.05 * soft, "square", 0.8), 60); setTimeout(() => tone([2900 + Math.random() * 700], 0.03, 0.04 * soft, "square", 0.8), 110) },
  whir: null,
  startWhir() { try { actx ||= new AudioContext(); const t = actx.currentTime, o = actx.createOscillator(), o2 = actx.createOscillator(), g = actx.createGain(); o.type = "sawtooth"; o.frequency.value = 62; o2.type = "triangle"; o2.frequency.value = 124.5
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.4); const f = actx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500; o.connect(f); o2.connect(f); f.connect(g).connect(actx.destination); o.start(); o2.start(); this.whir = { o, o2, g } } catch {} },
  stopWhir() { const w = this.whir; if (!w) return; this.whir = null; w.g.gain.setTargetAtTime(0, actx.currentTime, 0.2); setTimeout(() => { try { w.o.stop(); w.o2.stop() } catch {} }, 900) },
}

// ---------------------------------------------------------------- the owner's coins (CoinArt.swift → canvas + three)
const COIN_R = 0.0135, COIN_T = 0.0022
function coinFace(c, front, set, n = 256) {
  const cv = document.createElement("canvas"); cv.width = cv.height = n; const g = cv.getContext("2d")
  const gr = g.createRadialGradient(0.34 * n, 0.28 * n, 0, 0.34 * n, 0.28 * n, Math.hypot(0.66 * n, 0.72 * n))
  gr.addColorStop(0, c.light); gr.addColorStop(0.52, c.mid); gr.addColorStop(1, c.dark); g.fillStyle = gr; g.fillRect(0, 0, n, n)
  const ring = (inset, w, col, dash) => { const r = n / 2 - inset * n / 168 - w * n / 336; g.save(); g.lineWidth = w * n / 168; g.strokeStyle = col; if (dash) g.setLineDash([n * 0.022, n * 0.016]); g.beginPath(); g.arc(n / 2, n / 2, r, 0, 7); g.stroke(); g.restore() }
  ring(5, 2, c.rim); ring(4, 1, "rgba(255,255,255,.25)"); ring(16, 3, "rgba(255,255,255,.35)", !front)
  if (front) {
    g.save(); g.translate(n * 20 / 168, n * 20 / 168); g.scale(n * 128 / 168 / 100, n * 128 / 168 / 100)
    g.fillStyle = c.ink + "2e"; g.fill(new Path2D(c.fillPath), "evenodd"); g.fillStyle = c.ink; g.fill(new Path2D(c.path), "evenodd"); g.restore()
  } else {
    g.fillStyle = c.ink; g.textAlign = "center"; g.textBaseline = "middle"
    g.font = `700 ${n * 24 / 168}px "Kohinoor Devanagari", "Noto Sans Devanagari", sans-serif`; g.fillText("रु", n / 2, n * 0.40)
    g.font = `900 ${n * (c.value >= 1000 ? 36 : 44) / 168}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`; g.fillText(String(c.value), n / 2, n * 0.64)
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
function coinProto(c, set) {
  const teeth = set.teeth, ri = COIN_R * set.inner / set.outer, sh = new THREE.Shape()
  for (let i = 0; i < teeth; i++) { const t0 = 2 * Math.PI * i / teeth, st = 2 * Math.PI / teeth
    for (const [f, r] of [[0, ri], [0.15, COIN_R], [0.5, COIN_R], [0.65, ri]]) { const a = t0 + f * st; i === 0 && f === 0 ? sh.moveTo(Math.cos(a) * r, Math.sin(a) * r) : sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) } }
  const body = new THREE.ExtrudeGeometry(sh, { depth: COIN_T, bevelEnabled: false, curveSegments: 1 }); body.translate(0, 0, -COIN_T / 2)
  const g = new THREE.Group()
  g.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color: c.edge, metalness: 0.8, roughness: 0.32 })))
  const rf = COIN_R * set.inner / set.outer, disc = new THREE.CircleGeometry(rf, 40)
  const fm = (front) => new THREE.MeshStandardMaterial({ map: coinFace(c, front, set), metalness: 0.55, roughness: 0.35, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 })
  const f = new THREE.Mesh(disc, fm(true)); f.position.z = COIN_T / 2 + 0.00005; g.add(f)
  const b = new THREE.Mesh(disc, fm(false)); b.position.z = -COIN_T / 2 - 0.00005; b.rotation.y = Math.PI; g.add(b)
  return g
}

// ---------------------------------------------------------------- the wall board (Scoreboard), handwritten
class Board {
  constructor(scene) {
    this.cv = document.createElement("canvas"); this.cv.width = 640; this.cv.height = 563        // drawn at 1024×900, stored lighter
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.405), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false }))
    this.root = new THREE.Group(); this.root.add(this.mesh); this.mesh.position.set(0.01, 0.13, 0)
    this.root.position.set(3.0985 - 0.002, 1.38, 0.29); this.root.scale.setScalar(1.35)
    this.root.rotation.set(0, -Math.PI / 2, 0.025); scene.add(this.root)
    this.best = +(localStorage.ir_coinBest || 0); this.bestName = localStorage.ir_coinBestName || ""
    this.set(0, 0, 0)
  }
  // the wall redraws at most ~once a second during a ride (a redraw + upload on every catch made phones hitch)
  set(score, taken, total, now = false) { this.score = score; this.taken = taken; this.total = total; this.dirty = true; if (now) this.flush() }
  flush() { if (!this.dirty) return; this.dirty = false; this.lastDraw = performance.now(); this.draw() }
  record(score, name) { if (score <= this.best) return false; this.best = score; this.bestName = name || ""; localStorage.ir_coinBest = score; localStorage.ir_coinBestName = this.bestName; this.draw(); return true }
  draw() {
    const g = this.cv.getContext("2d"), W = 1024, ink = "#2B2420", muted = "rgba(43,36,32,.55)"
    g.setTransform(0.625, 0, 0, 0.625, 0, 0); g.clearRect(0, 0, W, 900); g.fillStyle = ink; g.textBaseline = "alphabetic"
    g.font = "600 64px Caveat, 'Bradley Hand', cursive"; g.fillStyle = muted; g.fillText("coin ride", 40, 90)
    g.fillStyle = ink; g.font = "700 150px Caveat, 'Bradley Hand', cursive"; g.fillText(`रु ${this.score.toLocaleString()}`, 40, 280)
    const bw = 900, p = this.total ? this.taken / this.total : 0
    g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.roundRect(40, 330, bw, 46, 23); g.stroke()
    g.fillStyle = "#F28C28"; g.beginPath(); g.roundRect(46, 336, Math.max(0, (bw - 12) * p), 34, 17); g.fill()
    g.fillStyle = muted; g.font = "500 56px Caveat, 'Bradley Hand', cursive"; g.fillText(`${this.taken} of ${this.total} coins`, 40, 450)
    g.fillStyle = ink; g.font = "600 70px Caveat, 'Bradley Hand', cursive"; g.fillText(`best रु ${this.best.toLocaleString()}`, 40, 580)
    if (this.bestName) { g.fillStyle = muted; g.font = "500 58px Caveat, 'Bradley Hand', cursive"; g.fillText(`— ${this.bestName}`, 70, 660) }
    this.tex.needsUpdate = true
  }
}

// ---------------------------------------------------------------- the coaster
export class Coaster {
  constructor({ scene, room, camera, net, me, nameOf, toast, ui }) {
    Object.assign(this, { scene, room, camera, net, me, nameOf, toast, ui })
    this.phase = "idle"; this.phaseT = 0; this.ready = false; this.clock = 0
    this.rider = null                                   // id of whoever is riding (me or a friend)
    this.st = { s: 0, v: 0, throttle: 0, lean: 0, jh: 0, jv: 0, brake: 0, rev: 0, relBrake: 0, parkedFor: 0, reversing: false, stopped: true, travelled: 0, lapArmed: false, score: 0, combo: 0, lastCatch: -10 }
    this.keys = { up: false, down: false, left: false, right: false }
    this.head = { yaw: 0, pitch: 0, last: 0 }
    this.load()
  }
  async load() {
    const [j, set] = await Promise.all([fetch(this.ui.asset("coaster.json?v=20261130001616")).then((r) => r.json()), fetch(this.ui.asset("coin_set.json?v=20261130001616")).then((r) => r.json())])
    const P = { p: j.p.map(V), t: smoothLoop(j.t.map(V), 4).map((v) => v.normalize()), ds: j.ds, length: j.length, g: j.g, eye: j.eye, stopS: j.stop_s ?? 0.16, zone: j.zone.map((z) => ZONES[z] || 0) }
    P.u = smoothLoop(j.u.map(V), 8).map((u, i) => u.addScaledVector(P.t[i], -u.dot(P.t[i])).normalize())
    this.path = P
    this.chunks = []; for (let k = 0; k < j.chunks; k++) { const c = this.room.getObjectByName("CoasterChunk_" + String(k).padStart(3, "0")); if (c) this.chunks.push(c) }
    this.room.updateMatrixWorld(true)
    this.chunkBase = this.chunks.map((c) => { const box = new THREE.Box3().setFromObject(c), ctr = box.getCenter(new THREE.Vector3()); c.parent.worldToLocal(ctr); return { pos: c.position.clone(), pivot: ctr } })
    this.car = this.room.getObjectByName("CoasterCar"); this.bail = this.room.getObjectByName("CoasterBail")
    this.bat = this.room.getObjectByName("CoasterToggleBat"); this.batQ = this.bat?.quaternion.clone()
    this.jewel = this.room.getObjectByName("CoasterToggleJewel"); this.jewelMats = []
    this.jewel?.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); this.jewelMats.push(m.material) } })
    // the car's own frame vs the track frame at the station (the export's axis conversion, measured once)
    if (this.car) {
      const f = this.frame(P.stopS), q = new THREE.Quaternion().setFromRotationMatrix(f.m)
      this.carQ = q.clone().invert().multiply(this.car.getWorldQuaternion(new THREE.Quaternion()))
      this.carOff = this.car.getWorldPosition(new THREE.Vector3()).sub(f.p).applyQuaternion(q.clone().invert())
      const lamp = new THREE.SpotLight(0xffeed1, 1.2, 0.9, 0.42, 0.5, 1.5); lamp.position.set(0, 0, 0); const tgt = new THREE.Object3D(); this.lamp = lamp; this.lampT = tgt
      this.scene.add(lamp, tgt)
    }
    this.coins = []; this.coinRoot = new THREE.Group(); this.scene.add(this.coinRoot)
    const protos = {}; for (const c of set.coins) protos[c.value] = coinProto(c, set)
    this.makeCoins(protos)
    this.board = new Board(this.scene); this.board.set(0, 0, this.coins.length); this.board.root.visible = false
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.0125, 0.0145, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); this.aim.visible = false; this.scene.add(this.aim)
    sfxPreload("metalLight", "metalMedium", "metalHeavy", "plate")
    this.hideAll(); this.ready = true
    this.net?.send("act", { what: "coaster", op: "want" })                  // is the track already built in this room?
  }

  // ---------------- track sampling (Catmull-Rom position, lerped frame)
  sample(s0) {
    const P = this.path, n = P.p.length; let f = s0 / P.ds; f %= n; if (f < 0) f += n
    const i = Math.floor(f) % n, j = (i + 1) % n, a = f - Math.floor(f), p0 = P.p[(i - 1 + n) % n], p1 = P.p[i], p2 = P.p[j], p3 = P.p[(j + 1) % n]
    const a2 = a * a, a3 = a2 * a, p = new THREE.Vector3()
    p.copy(p1).multiplyScalar(2).addScaledVector(p2.clone().sub(p0), a).addScaledVector(p0.clone().multiplyScalar(2).addScaledVector(p1, -5).addScaledVector(p2, 4).sub(p3), a2).addScaledVector(p1.clone().multiplyScalar(3).sub(p0).addScaledVector(p2, -3).add(p3), a3).multiplyScalar(0.5)
    const t = P.t[i].clone().lerp(P.t[j], a).normalize(), u = P.u[i].clone().lerp(P.u[j], a); u.addScaledVector(t, -u.dot(t)).normalize()
    return { p, t, u, zone: P.zone[i] }
  }
  frame(s0) { const f = this.sample(s0), r = new THREE.Vector3().crossVectors(f.t, f.u).normalize(); f.r = r; f.m = new THREE.Matrix4().makeBasis(r, f.u, f.t.clone().negate()); return f }
  wrap(x) { const L = this.path.length; let y = x % L; if (y < 0) y += L; return y }

  // ---------------- coins along the track (the Mac's patterns)
  makeCoins(protos) {
    const P = this.path, skip = (s) => { const z = this.sample(s).zone; return z === 1 || z === 2 || s < 0.9 }
    let rng = 0x5eedc0; const rnd = () => { rng = (Math.imul(rng, 1103515245) + 12345) >>> 0; return (rng >>> 8) / (1 << 24) }
    const EYE = 0.048, HIGH = 0.098, LW = 0.033
    const place = (s0, lane, h, v) => {
      if (skip(s0)) return; const f = this.frame(s0), e = protos[v].clone()
      e.position.copy(f.p).addScaledVector(f.r, lane * LW).addScaledVector(f.u, h); e.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.r, f.u, f.t))
      this.coinRoot.add(e); this.coins.push({ s: s0, lane: lane * LW, h, v, e, base: e.position.clone(), q0: e.quaternion.clone(), state: 0, t: 0 })
    }
    let s = 1.0, pattern = 0
    while (s < P.length - 0.9) {
      if (skip(s)) { s += 0.25; continue }
      const L = [-1, 0, 1][Math.floor(rnd() * 3) % 3]
      switch (pattern % 5) {
        case 0: for (let i = 0; i < 5; i++) place(s + i * 0.055, L, EYE, 100); s += 0.30; break
        case 1: [-1, 0, 1, 0, -1].forEach((l, i) => place(s + i * 0.07, l, EYE, i === 2 ? 500 : 100)); s += 0.38; break
        case 2: [EYE, EYE + 0.018, HIGH, EYE + 0.018, EYE].forEach((h, i) => place(s + i * 0.05, L, h, i === 2 ? 1000 : 100)); s += 0.30; break
        case 3: { const l = rnd() < 0.5 ? -1 : 1; for (let i = 0; i < 3; i++) place(s + i * 0.06, l, EYE, i === 1 ? 500 : 100); s += 0.22; break }
        default: place(s, rnd() < 0.5 ? -1 : 1, HIGH, 1000); s += 0.12
      }
      pattern++; s += 0.55 + rnd() * 0.35
    }
    this.EYE = EYE; this.HIGH = HIGH; this.LW = LW
  }
  resetCoins() { for (const c of this.coins) { c.state = 0; c.t = 0; c.e.visible = true; c.e.scale.setScalar(1); c.e.position.copy(c.base); c.e.quaternion.copy(c.q0) } this.pile = 0 }
  reach() {
    const st = this.st, L = this.path.length, got = []
    for (const c of this.coins) {
      if (c.state !== 0) continue
      let d = c.s - st.s; if (d > L / 2) d -= L; if (d < -L / 2) d += L
      const laneOK = Math.abs(st.lean * this.LW - c.lane) < 0.016, high = c.h > (this.EYE + this.HIGH) / 2, hOK = high ? st.jh > 0.022 : st.jh < 0.03
      if (st.v > 0 && d > 0 && d < 0.045 && laneOK && hOK) { c.state = 1; c.t = 0; c.from = c.e.position.clone(); got.push(c.v) }
      else if (d < -0.02 && d > -0.5) { c.state = 3; c.t = 0 }
    }
    return got
  }
  linedUp() { const st = this.st; return this.coins.some((c) => { if (c.state) return false; const d = c.s - st.s, high = c.h > (this.EYE + this.HIGH) / 2; return d > 0 && d < 0.35 && Math.abs(st.lean * this.LW - c.lane) < 0.016 && (high || st.jh < 0.03) }) }
  get taken() { return this.coins.filter((c) => c.state === 1 || c.state === 2).length }

  // ---------------- build / unbuild + lever
  setLever(k) {
    if (this.bat && this.batQ) this.bat.quaternion.copy(this.batQ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (k - 0) * 0.76 * (k ? 1 : 0)))
    for (const m of this.jewelMats) { m.emissive?.setRGB(k ? 1 : 0, k ? 0.16 : 0, k ? 0.08 : 0); if ("emissiveIntensity" in m) m.emissiveIntensity = k ? 1.6 : 0 }
  }
  hideAll() { for (const c of this.chunks) c.visible = false; if (this.car) this.car.visible = false; this.coinRoot.visible = false; if (this.board) this.board.root.visible = false; this.setLever(0); this.phase = "idle"; this.built = false; this.ui.rideButton(null) }
  showBuilt() {
    this.chunks.forEach((c, k) => { c.visible = true; c.scale.setScalar(1); c.position.copy(this.chunkBase[k].pos) })
    if (this.car) this.car.visible = true; this.st.s = this.path.stopS; this.placeCar(); this.setLever(1); this.coinRoot.visible = true; this.board.root.visible = true
    this.phase = "ready"; this.built = true
  }
  animateBuild(t, reverse) {
    const n = this.chunks.length, gap = 0.085, each = 0.5; let done = true
    this.chunks.forEach((c, k) => {
      const order = reverse ? n - 1 - k : k, x = (t - order * gap) / each
      const a = reverse ? 1 - smooth(x) : x <= 0 ? 0 : x >= 1 ? 1 : easeOutBack(x)
      if (x < 1) done = false
      const sc = Math.max(0.001, a), b = this.chunkBase[k]
      if (x > 0 && !c.userData.sounded) { c.userData.sounded = true                                  // a recorded metal clank per piece
        sfx(k % 7 === 0 ? "metalMedium" : "metalLight", { vol: reverse ? 0.32 : 0.5, rate: reverse ? 1.15 : 1 })
        if (!reverse && k % 9 === 4) sfx("plate", { vol: 0.25, delay: 0.09 }) }
      c.visible = a > 0.002; c.scale.setScalar(sc)
      c.position.copy(b.pivot).addScaledVector(b.pos.clone().sub(b.pivot), sc); c.position.y += (1 - Math.min(1, Math.max(0, reverse ? 1 - x : x))) * 0.05
    })
    return done
  }
  build(remote = false) { if (!this.ready || this.phase !== "idle") return; this.phase = "building"; this.phaseT = 0; this.chunks.forEach((c) => c.userData.sounded = false); if (!remote) this.net?.send("act", { what: "coaster", op: "build" }) }
  unbuild(remote = false) { if (this.phase !== "ready" || this.rider) return; this.phase = "unbuilding"; this.phaseT = 0; this.chunks.forEach((c) => c.userData.sounded = false); this.ui.rideButton(null); if (!remote) this.net?.send("act", { what: "coaster", op: "unbuild" }) }
  get busy() { return this.phase !== "idle" }

  // ---------------- multiplayer
  onAct(m) {
    if (!this.ready) return
    if (m.op === "build") this.build(true)
    if (m.op === "unbuild") this.unbuild(true)
    if (m.op === "want" && this.built) this.net?.send("act", { what: "coaster", op: "built", to: m.from, rider: this.rider })
    if (m.op === "built" && m.to === this.me.id && !this.built) { this.showBuilt(); this.rider = m.rider || null }
    if (m.op === "ride") { this.rider = m.from; this.toast(`${this.nameOf(m.from)} is riding the coaster`) }
    if (m.op === "off") { if (this.rider === m.from) this.rider = null; this.st.s = this.path.stopS; this.placeCar() }
    if (m.op === "pos" && this.rider === m.from && !this.riding) { this.remote = m }
  }

  // ---------------- riding (me)
  get riding() { return this.phase === "flyingIn" || this.phase === "riding" }
  enterRide(view) {
    if (Q_DEBUG) console.log("enterRide phase=" + this.phase)
    if (this.phase !== "ready") return
    if (this.rider && this.rider !== this.me.id) { this.toast(`${this.nameOf(this.rider)} is on the coaster — wait for your turn`); return }
    this.saved = view; this.rider = this.me.id; this.net?.send("act", { what: "coaster", op: "ride" })
    Object.assign(this.st, { s: this.path.stopS, v: 0, throttle: 0, travelled: 0, lapArmed: false, stopped: true, lean: 0, jh: 0, jv: 0, score: 0, combo: 0, brake: 0, rev: 0, reversing: false })
    try { actx ||= new AudioContext(); actx.resume?.(); tone([440], 0.01, 0.0001) } catch {}                // warm the sound engine now, not on the first coin
    this.resetCoins(); this.board.set(0, 0, this.coins.length, true); this.ui.ride(true, this); this.ui.rideButton(null)
    this.flyFrom = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() }; this.phase = "flyingIn"; this.phaseT = 0; RIDE.start()
    if (this.bail) this.bail.visible = false; this.aim.visible = true
  }
  leaveRide() {
    if (Q_DEBUG) console.log("leaveRide", new Error().stack.split("\n").slice(1, 4).join(" | "))
    if (!this.riding) return
    this.phase = "ready"; this.rider = null; RIDE.stop(); this.net?.send("act", { what: "coaster", op: "off" })
    Object.assign(this.keys, { up: false, down: false, left: false, right: false }); this.st.s = this.path.stopS; this.st.v = 0; this.placeCar()
    if (this.bail) this.bail.visible = true; this.aim.visible = false; this.camera.fov = 60; this.camera.updateProjectionMatrix()
    this.ui.ride(false, this); return this.saved
  }
  key(e, down) {
    if (!this.riding) return false
    const k = e.key
    if (k === "ArrowUp" || k === "PageUp") { if (down && !e.repeat) { if (this.clock - (this.lastUp || -1) < 0.32) this.hop(); this.lastUp = this.clock } this.keys.up = down; return true }
    if (k === "ArrowDown" || k === "PageDown") { this.keys.down = down; return true }
    if (k === "ArrowLeft") { this.keys.left = down; return true }
    if (k === "ArrowRight") { this.keys.right = down; return true }
    if (k === " ") { if (down && !e.repeat) this.hop(); return true }
    if (k === "Escape") { if (down) this.ui.exitRide(); return true }
    return true                                                        // swallow walking keys while riding
  }
  hop() { const st = this.st; if (st.jh === 0 && !st.stopped) st.jv = 0.48 }
  look(dx, dy) { this.head.yaw = Math.max(-1.7, Math.min(1.7, this.head.yaw - dx * 0.005)); this.head.pitch = Math.max(-1, Math.min(0.9, this.head.pitch - dy * 0.004)); this.head.last = this.clock }

  step(h) {
    const st = this.st, P = this.path, g = P.g, sm = this.sample(st.s), K = this.keys
    st.brake = K.down && !st.reversing ? Math.min(1, st.brake + h / 0.5) : Math.max(0, st.brake - h / 0.3)
    if (st.stopped) {
      st.v = 0
      if (K.up) { st.stopped = false; st.reversing = false; st.parkedFor = 0 }
      else if (K.down) { st.parkedFor += h; if (st.parkedFor > 0.35) { st.stopped = false; st.reversing = true; st.rev = 0; st.relBrake = 0 } }
      else st.parkedFor = 0
      if (st.stopped) return
    }
    let a = -g * sm.t.y
    if (Math.abs(st.v) > 0.0005) a -= 0.012 * g * Math.sign(st.v)
    a -= 0.02 * st.v * Math.abs(st.v)
    st.throttle = K.up ? Math.min(1, st.throttle + h / 1.4) : Math.max(0, st.throttle - h / 0.4)
    a += 0.42 * smooth(st.throttle) * Math.max(0, 1 - st.v / 1.25)
    if (st.reversing) { st.rev = K.down ? Math.min(1, st.rev + h / 1.2) : Math.max(0, st.rev - h / 0.3); a -= 0.30 * smooth(st.rev) * Math.max(0, 1 + st.v / 0.35) }
    st.v += a * h
    if (st.brake > 0.001) { const d = 1.4 * smooth(st.brake) * h; st.v = st.v > 0 ? Math.max(0, st.v - d) : Math.min(0, st.v + d); if (Math.abs(st.v) < 0.0005 && K.down) { st.v = 0; st.stopped = true; st.parkedFor = 0 } }
    if (st.reversing) {
      if (st.v < -0.35) st.v = Math.min(-0.35, st.v + 1.2 * h)
      if (K.up) { st.reversing = false; st.relBrake = 0; if (st.v < 0) st.v = Math.min(0, st.v + 1.2 * h) }
      else if (!K.down) { st.relBrake = Math.min(1, st.relBrake + h / 0.35); const d = 1.3 * smooth(st.relBrake) * h; st.v = st.v < 0 ? Math.min(0, st.v + d) : Math.max(0, st.v - d); if (Math.abs(st.v) < 0.0005) { st.v = 0; st.stopped = true; st.reversing = false; st.parkedFor = 0 } }
    }
    if (sm.zone === 4 && !st.reversing && !K.down && st.v < 0.25) st.v = Math.min(0.25, Math.max(0, st.v) + 1.2 * h)      // chain lift
    if (sm.zone === 3 && st.v > 0.45) st.v = Math.max(0.45, st.v - 1.6 * h)                                           // trim brakes
    if (sm.zone === 2 && st.v > 0.22) st.v = Math.max(0.22, st.v - 1.2 * h)                                           // brake run
    if (sm.zone === 1) { const d = P.stopS - st.s; if (st.lapArmed && st.v > 0 && d >= 0 && d < 0.5) { st.v = Math.min(st.v, Math.sqrt(2 * 0.9 * d) + 0.004); if (d < 0.002) { st.v = 0; st.s = P.stopS; st.lapArmed = false; st.stopped = true; st.travelled = 0; this.lapDone() } } }
    const leanTo = this.tilt != null ? this.tilt : (K.right ? 1 : 0) - (K.left ? 1 : 0)        // phone tilt steers (−1…1)
    st.lean += (leanTo - st.lean) * Math.min(1, h * 9)
    if (st.jh > 0 || st.jv > 0) { st.jv -= 1.6 * h; st.jh = Math.max(0, st.jh + st.jv * h); if (st.jh === 0) st.jv = 0 }
    st.s = this.wrap(st.s + st.v * h); st.travelled += Math.abs(st.v) * h
    if (Math.abs(st.v) > 0.001) for (const v of this.reach()) this.caught(v)
    if (st.travelled > P.length * 0.6) st.lapArmed = true
  }
  caught(v) {
    const st = this.st; st.combo = this.clock - st.lastCatch < 1.6 ? Math.min(st.combo + 1, 5) : 1; st.lastCatch = this.clock
    const pts = v * st.combo; st.score += pts; SND.chime(v, st.combo)
    this.ui.coinToast(`+रु ${pts}`, v >= 1000 ? "#EEF3FF" : v >= 500 ? "#FFD69E" : "#B8FF9E"); if (st.combo >= 2) this.ui.coinToast(`COMBO ×${st.combo}`, "#FF9E2E", true)
    this.board.set(st.score, this.taken, this.coins.length); this.ui.coinScore(st.score, this.taken, this.coins.length)
  }
  lapDone() {
    const st = this.st, rec = st.score > this.board.best
    this.ui.lapCard(st.score, this.taken, this.coins.length, this.board.best, rec, (name) => { this.board.record(st.score, name); this.net?.send("act", { what: "coaster", op: "best", score: st.score, name }) })
  }
  placeCar(s = this.st.s, lean = this.st.lean, jh = this.st.jh) {
    if (!this.car) return
    const f = this.frame(s), q = new THREE.Quaternion().setFromRotationMatrix(f.m), tilt = new THREE.Quaternion().setFromAxisAngle(f.t, -lean * 0.26)
    const wq = tilt.multiply(q), wp = f.p.clone().addScaledVector(f.u, jh).add(this.carOff.clone().applyQuaternion(wq))
    wq.multiply(this.carQ)
    const par = this.car.parent; par.updateWorldMatrix(true, false)
    this.car.position.copy(par.worldToLocal(wp)); this.car.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq))
    if (this.lamp) { const fw = this.frame(s + 0.05); this.lamp.position.copy(f.p).addScaledVector(f.u, 0.045); this.lampT.position.copy(fw.p).addScaledVector(fw.u, 0.05); this.lamp.target = this.lampT; this.lamp.visible = this.riding || !!this.rider }
  }
  eyePose() {
    const st = this.st, sm = this.sample(st.s), f = new THREE.Vector3(), up = new THREE.Vector3()
    for (const [k, w] of [[0, 1], [0.015, 1], [0.03, 0.8], [0.045, 0.5]]) { const q = this.sample(st.s + (st.v < -0.002 ? -k : k)); f.addScaledVector(q.t, w); up.addScaledVector(q.u, w) }
    f.normalize(); up.addScaledVector(f, -up.dot(f)).normalize()
    const f1 = f.clone().applyAxisAngle(up, this.head.yaw), right = new THREE.Vector3().crossVectors(f1, up).normalize(), f2 = f1.clone().applyAxisAngle(right, this.head.pitch)
    const side = new THREE.Vector3().crossVectors(sm.t, sm.u).normalize()
    const p = sm.p.clone().addScaledVector(sm.u, this.path.eye + st.jh).addScaledVector(side, st.lean * 0.02)
    const u1 = up.clone().applyAxisAngle(f2, -st.lean * 0.26), r = new THREE.Vector3().crossVectors(f2, u1).normalize(), u2 = new THREE.Vector3().crossVectors(r, f2).normalize()
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u2, f2.clone().negate())) }
  }

  // ---------------- per frame (returns true while it owns the camera)
  tick(dt) {
    if (!this.ready) return false
    dt = Math.min(dt, 1 / 30); this.clock += dt; this.phaseT += dt
    const t = this.clock
    if (this.phase === "idle" && this.jewelMats.length) for (const m of this.jewelMats) { if (m.emissive) { const k = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.6)); m.emissive.setRGB(0.35 + 0.65 * k, 0.05 + 0.12 * k, 0.04 + 0.08 * k); m.emissiveIntensity = 0.8 } }
    // coins: waiting ones spin + bob, caught ones arc into the bucket, missed ones drop away
    if (this.coinRoot.visible) for (const c of this.coins) {
      if (c.state === 0) { c.e.quaternion.copy(c.q0); c.e.rotateY(t * 2.4 + c.s * 7); c.e.position.copy(c.base); c.e.position.y += Math.sin(t * 2 + c.s * 9) * 0.0015 }
      else if (c.state === 1) { c.t += dt / 0.42; const k = Math.min(1, c.t), e = smooth(k), tgt = this.car ? this.car.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.03, 0)) : c.from
        c.e.position.lerpVectors(c.from, tgt, e); c.e.position.y += Math.sin(Math.PI * k) * 0.04; c.e.rotateX(dt * 12); c.e.scale.setScalar(1 - 0.6 * e); if (k >= 1) { c.state = 2; c.e.visible = false; SND.clink() } }
      else if (c.state === 3) { c.t += dt; c.e.position.y -= dt * dt * 60 * c.t; c.e.rotateZ(dt * 8); if (c.t > 0.8) { c.e.visible = false; c.state = 4 } }
    }
    switch (this.phase) {
      case "building": this.setLever(smooth(this.phaseT / 0.25)); if (this.animateBuild(this.phaseT - 0.3, false)) { sfx("metalHeavy", { vol: 0.75, spread: 0.02 }); if (this.car) this.car.visible = true; this.st.s = this.path.stopS; this.placeCar(); this.phase = "ready"; this.built = true; this.coinRoot.visible = true; this.board.root.visible = true } break
      case "unbuilding": if (this.car) this.car.visible = false; this.coinRoot.visible = false; this.board.root.visible = false; if (this.animateBuild(this.phaseT, true)) { sfx("plate", { vol: 0.4 }); this.hideAll() } break
      case "flyingIn": {
        const k = smooth(this.phaseT / 1.4), e = this.eyePose()
        this.camera.near = 0.002; this.camera.fov = 60 + 14 * k; this.camera.updateProjectionMatrix()
        this.camera.position.lerpVectors(this.flyFrom.p, e.p, k * k * (3 - 2 * k)); this.camera.quaternion.slerpQuaternions(this.flyFrom.q, e.q, k)
        this.placeCar(); if (this.phaseT >= 1.4) { this.phase = "riding"; this.camQ = e.q.clone() }
        return true
      }
      case "riding": {
        this.dtS = (this.dtS || 1 / 60) + (dt - (this.dtS || 1 / 60)) * 0.2
        for (let i = 0; i < 4; i++) this.step(this.dtS / 4)
        if (t - this.head.last > 2) { this.head.yaw *= Math.exp(-dt * 2.5); this.head.pitch *= Math.exp(-dt * 2.5) }
        this.placeCar(); const e = this.eyePose(); this.camQ.slerp(e.q, 1 - Math.exp(-dt * 14))
        this.camera.near = 0.002; this.camera.updateProjectionMatrix(); this.camera.position.copy(e.p); this.camera.quaternion.copy(this.camQ)
        const st = this.st, f = this.frame(st.s + 0.09)
        this.aim.position.copy(f.p).addScaledVector(f.r, st.lean * this.LW).addScaledVector(f.u, this.EYE + st.jh); this.aim.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.r, f.u, f.t))
        const lined = this.linedUp(); this.aim.material.color.set(lined ? 0xffcc40 : 0xffffff); this.aim.scale.setScalar(lined ? 1 + 0.08 * Math.sin(t * 14) : 1)
        if (st.jh > 0.001 && !this.wasAir) SND.whoosh(); if (st.jh <= 0.001 && this.wasAir) SND.thud(); this.wasAir = st.jh > 0.001
        this.ui.rideHud(st, Math.round(Math.abs(st.v) * 17 * 3.6))
        if (this.board.dirty && (st.stopped || performance.now() - this.board.lastDraw > 6000)) this.board.flush()   // the wall catches up when you stop
        RIDE.set(st.stopped ? 0 : st.v, this.sample(st.s).zone === 4)
        if (t - (this.lastSend || 0) > 0.1) { this.lastSend = t; this.net?.send("act", { what: "coaster", op: "pos", s: st.s, lean: st.lean, jh: st.jh }) }
        return true
      }
      case "ready":
        if (this.remote && this.rider && this.rider !== this.me.id) {         // a friend riding: their bucket goes round here too
          const r = this.remote; this.rs = this.rs ?? r.s; let d = r.s - this.rs; if (d > this.path.length / 2) d -= this.path.length; if (d < -this.path.length / 2) d += this.path.length
          this.rs = this.wrap(this.rs + d * Math.min(1, dt * 8)); this.placeCar(this.rs, r.lean, r.jh)
        }
        if (!this.rider) this.ui.rideButton(this.sample(this.path.stopS).p.clone().add(new THREE.Vector3(0, 0.15, 0)))
        else this.ui.rideButton(null)
        break
    }
    return false
  }
  /** where a friend's character should sit while riding (their eye in the bucket) */
  riderEye() { if (!this.rider || this.riding || this.rs === undefined) return null; const f = this.frame(this.rs); return f.p.clone().addScaledVector(f.u, this.path.eye + (this.remote?.jh || 0)) }
}
