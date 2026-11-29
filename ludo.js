// Ludo on the desk, for everyone in the room (web room, 29 Nov 2026). Same rules and look as the Mac app
// (LudoGame.swift / LudoArt.swift, from the owner's "3D Game Coins" design: honey-maple board, turned-wood pawns stained
// red / green / yellow / blue, maple die with carved pips). Multiplayer: whoever pulls the lever and picks Ludo is the
// referee — their device rolls every die and applies every move, then tells everyone, so all screens agree. Each player
// takes a colour and clicks the die on their own device on their turn; colours nobody takes are played by the computer.
import * as THREE from "three"
import { play as sfx, preload as sfxPreload } from "./sfx.js?v=20261130093910"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"

// ---------------------------------------------------------------- rules (port of LudoGame.swift)
const COLOURS = ["Red", "Green", "Yellow", "Blue"], STARTS = [0, 13, 26, 39], SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47])
const STAIN = ["#C2452E", "#3A9A48", "#E8B52A", "#3270C0"]
const TRACK = (() => {
  const t = []
  for (let c = 1; c <= 5; c++) t.push([c, 6]); for (let r = 5; r >= 0; r--) t.push([6, r]); t.push([7, 0], [8, 0])
  for (let r = 1; r <= 5; r++) t.push([8, r]); for (let c = 9; c <= 14; c++) t.push([c, 6]); t.push([14, 7], [14, 8])
  for (let c = 13; c >= 9; c--) t.push([c, 8]); for (let r = 9; r <= 14; r++) t.push([8, r]); t.push([7, 14], [6, 14])
  for (let r = 13; r >= 9; r--) t.push([6, r]); for (let c = 5; c >= 0; c--) t.push([c, 8]); t.push([0, 7], [0, 6])
  return t
})()
function homeCells(s) {
  const r = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o }
  if (s === 0) return [...r(1, 5).map((c) => [c + 0.5, 7.5]), [6.55, 7.5]]
  if (s === 1) return [...r(1, 5).map((c) => [7.5, c + 0.5]), [7.5, 6.55]]
  if (s === 2) return [...r(9, 13).reverse().map((c) => [c + 0.5, 7.5]), [8.45, 7.5]]
  return [...r(9, 13).reverse().map((c) => [7.5, c + 0.5]), [7.5, 8.45]]
}
const yard = (s) => { const o = [[0, 0], [9, 0], [9, 9], [0, 9]][s]; return [[2, 2], [4, 2], [2, 4], [4, 4]].map(([x, y]) => [o[0] + x, o[1] + y]) }
const absolute = (s, p) => (p >= 0 && p <= 50 ? (STARTS[s] + p) % 52 : null)
function spot(s, k, p) {
  if (p < 0) return yard(s)[k]
  const a = absolute(s, p); if (a !== null) return [TRACK[a][0] + 0.5, TRACK[a][1] + 0.5]
  return homeCells(s)[Math.min(5, p - 51)]
}
export function newState(playing = [true, true, true, true]) {
  return { pos: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]), playing, current: playing.indexOf(true), sixes: 0, finished: [], roll: 0, phase: "roll" }
}
const legal = (st, s, roll) => [0, 1, 2, 3].filter((k) => { const p = st.pos[s][k]; return p < 0 ? roll === 6 : p < 56 && p + roll <= 56 })
function applyMove(st, s, k, roll) {
  const o = { captured: [], home: false, again: false, from: st.pos[s][k] }
  const np = o.from < 0 ? 0 : o.from + roll; st.pos[s][k] = np; o.to = np
  const a = absolute(s, np)
  if (a !== null && !SAFE.has(a)) for (let t = 0; t < 4; t++) if (t !== s && st.playing[t]) for (let j = 0; j < 4; j++) if (absolute(t, st.pos[t][j]) === a) { st.pos[t][j] = -1; o.captured.push([t, j]) }
  if (np === 56) o.home = true
  if (st.pos[s].every((p) => p === 56) && !st.finished.includes(s)) st.finished.push(s)
  o.again = roll === 6 || o.captured.length > 0 || o.home
  return o
}
const active = (st) => [0, 1, 2, 3].filter((s) => st.playing[s] && !st.finished.includes(s))
function nextTurn(st) { st.sixes = 0; for (let i = 1; i <= 4; i++) { const n = (st.current + i) % 4; if (st.playing[n] && !st.finished.includes(n)) { st.current = n; return } } }
function choose(st, s, roll) {                                   // the computer: capture > finish > out > safety > advance
  const opts = legal(st, s, roll); if (!opts.length) return null
  const threatened = (a) => { for (let t = 0; t < 4; t++) if (t !== s && st.playing[t]) for (let j = 0; j < 4; j++) { const b = absolute(t, st.pos[t][j]); if (b !== null) { const d = (a - b + 52) % 52; if (d >= 1 && d <= 6) return true } } return false }
  let best = opts[0], bs = -Infinity
  for (const k of opts) {
    const p = st.pos[s][k], np = p < 0 ? 0 : p + roll; let sc = np * 0.2
    const a = absolute(s, np)
    if (a !== null) { if (!SAFE.has(a)) { for (let t = 0; t < 4; t++) if (t !== s && st.playing[t]) for (let j = 0; j < 4; j++) if (absolute(t, st.pos[t][j]) === a) sc += 120 + st.pos[t][j]; if (threatened(a)) sc -= 30 } else sc += 18 } else sc += 40
    if (np === 56) sc += 90; if (p < 0) sc += 65
    const a0 = absolute(s, p); if (p >= 0 && a0 !== null && !SAFE.has(a0) && threatened(a0)) sc += 35
    sc += Math.random() * 2; if (sc > bs) { bs = sc; best = k }
  }
  return best
}

// ---------------------------------------------------------------- the pieces (port of LudoArt.swift)
const C = new THREE.Vector3(2.77, 0.71, 1.77), BOARD = 0.34, FRAME = 0.009, THICK = 0.011, CELL = (BOARD - 2 * FRAME) / 15
const local = ([gx, gy], lift = 0) => new THREE.Vector3((gx - 7.5) * CELL, THICK + lift, (gy - 7.5) * CELL)
function grain(g, w, h, ring, seed, scale = 1) {
  let s = seed >>> 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / (1 << 24) }
  for (let x = -20; x < w + 20;) {
    const band = (10 + rnd() * 34) * scale, amp = (6 + rnd() * 18) * scale, f = (0.004 + rnd() * 0.006) / scale, ph = rnd() * 6.28
    const lw = 3 * scale + rnd() * band * 0.45, dark = 0.1 + rnd() * 0.22
    for (const [al, wd] of [[dark, lw], [dark + 0.16, 1.1 * scale]]) {
      g.strokeStyle = ring.replace("A", al); g.lineWidth = wd; g.beginPath()
      for (let y = -10; y <= h + 10; y += 6 * scale) { const xx = x + Math.sin(y * f + ph) * amp + Math.sin(y * f * 3.1 + ph) * amp * 0.25; y < 0 ? g.moveTo(xx, y) : g.lineTo(xx, y) }
      g.stroke()
    }
    x += band
  }
}
function boardTexture(n = 2048) {
  const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), u = n / 15
  const rgba = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})` }
  g.fillStyle = "#EFD7AE"; g.fillRect(0, 0, n, n); grain(g, n, n, "rgba(154,98,48,A)", 7, 2)
  const rect = (cx, r, w = 1, h = 1) => [cx * u, r * u, w * u, h * u]
  const yards = [[0, 0], [9, 0], [9, 9], [0, 9]]
  yards.forEach(([yc, yr], s) => {
    g.fillStyle = rgba(STAIN[s], 0.86); g.fillRect(...rect(yc, yr, 6, 6))
    const [ix, iy, iw, ih] = rect(yc + 1, yr + 1, 4, 4); g.fillStyle = "rgba(239,215,174,0.95)"
    g.beginPath(); g.roundRect(ix + u * 0.1, iy + u * 0.1, iw - u * 0.2, ih - u * 0.2, u * 0.45); g.fill()
    g.strokeStyle = "#5A3A1E"; g.lineWidth = u * 0.07; g.stroke()
    for (const [wx, wy] of yard(s)) { g.beginPath(); g.arc(wx * u, wy * u, u * 0.62, 0, 7); g.fillStyle = rgba(STAIN[s], 0.55); g.fill(); g.strokeStyle = "rgba(90,58,30,0.65)"; g.lineWidth = u * 0.06; g.stroke() }
  })
  for (let s = 0; s < 4; s++) {
    g.fillStyle = rgba(STAIN[s], 0.82)
    for (const [hx, hy] of homeCells(s).slice(0, 5)) g.fillRect(...rect(hx - 0.5, hy - 0.5))
    const st = TRACK[STARTS[s]]; g.fillRect(...rect(st[0], st[1]))
  }
  const ctr = [7.5 * u, 7.5 * u], corners = [[6 * u, 6 * u], [9 * u, 6 * u], [9 * u, 9 * u], [6 * u, 9 * u]]
  ;[[3, 0], [0, 1], [1, 2], [2, 3]].forEach(([a, b], s) => { g.beginPath(); g.moveTo(...corners[a]); g.lineTo(...corners[b]); g.lineTo(...ctr); g.closePath(); g.fillStyle = rgba(STAIN[s], 0.9); g.fill() })
  for (const a of [8, 21, 34, 47]) {
    const [tx, ty] = TRACK[a], cx = tx * u + u / 2, cy = ty * u + u / 2, R = u * 0.36
    g.beginPath(); for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * 0.42 : R; g.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr) } g.closePath(); g.fillStyle = "#C9A35B"; g.fill()
  }
  g.strokeStyle = "rgba(90,58,30,0.85)"; g.lineWidth = u * 0.07
  const squares = [...TRACK.map(([x, y]) => [x + 0.5, y + 0.5]), ...[0, 1, 2, 3].flatMap((s) => homeCells(s).slice(0, 5))]
  for (const [x, y] of squares) g.strokeRect(...rect(x - 0.5, y - 0.5))
  yards.forEach(([yc, yr]) => g.strokeRect(...rect(yc, yr, 6, 6))); g.strokeRect(...rect(6, 6, 3, 3))
  for (let s = 0; s < 4; s++) {                                        // start arrows
    const a0 = TRACK[STARTS[s]], a1 = TRACK[STARTS[s] + 1], p0 = [(a0[0] + 0.5) * u, (a0[1] + 0.5) * u], d = [a1[0] - a0[0], a1[1] - a0[1]], nr = [-d[1], d[0]]
    const tip = [p0[0] + d[0] * u * 0.3, p0[1] + d[1] * u * 0.3], back = [p0[0] - d[0] * u * 0.22, p0[1] - d[1] * u * 0.22]
    g.beginPath(); g.moveTo(...tip); g.lineTo(back[0] + nr[0] * u * 0.24, back[1] + nr[1] * u * 0.24); g.lineTo(back[0] - nr[0] * u * 0.24, back[1] - nr[1] * u * 0.24); g.closePath(); g.fillStyle = "rgba(255,255,255,0.85)"; g.fill()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
function woodTexture(base, ring, seed, n = 512) {
  const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d")
  g.fillStyle = base; g.fillRect(0, 0, n, n); grain(g, n, n, ring, seed, 0.5)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
function pawnGeometry() {                                          // the owner's pawn profile (Ludo.dc.html)
  const p = [[0, 0], [0.95, 0], [1.0, 0.04], [1.03, 0.12], [1.0, 0.24], [0.94, 0.3], [0.76, 0.33], [0.68, 0.42], [0.55, 0.7], [0.43, 1.05], [0.33, 1.42], [0.28, 1.66], [0.42, 1.7], [0.49, 1.76], [0.49, 1.84], [0.42, 1.9], [0.27, 1.93]]
  const r = 0.56, cy = 2.44, a0 = -Math.acos(0.27 / r)
  for (let i = 0; i <= 28; i++) { const a = a0 + (Math.PI / 2 - a0) * i / 28; p.push([Math.max(0, r * Math.cos(a)), cy + r * Math.sin(a)]) }
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x * 0.0083, y * 0.0083)), 48)
}
const FACE = [2, 5, 1, 6, 3, 4]                                    // BoxGeometry order +x −x +y −y +z −z (as on the Mac die)
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }
function dieFace(v) {
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d")
  g.fillStyle = "#E8C99A"; g.fillRect(0, 0, n, n); grain(g, n, n, "rgba(154,98,48,A)", 11 + v, 0.4)
  for (const [x, y] of PIPS[v]) {
    const cx = n / 2 + x * n * 0.26, cy = n / 2 + y * n * 0.26, r = v === 1 ? n * 0.13 : n * 0.085
    const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r)
    if (v === 1) { gr.addColorStop(0, "#D9573E"); gr.addColorStop(1, "#5E150C") } else { gr.addColorStop(0, "#5A3418"); gr.addColorStop(1, "#1E0F06") }
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
const UP_FOR = { 2: [0, 0, 1, Math.PI / 2], 5: [0, 0, 1, -Math.PI / 2], 1: [1, 0, 0, 0], 6: [1, 0, 0, Math.PI], 3: [1, 0, 0, -Math.PI / 2], 4: [1, 0, 0, Math.PI / 2] }
const dieRest = (v) => { const [x, y, z, a] = UP_FOR[v]; return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z).normalize(), a) }

// tiny synthesised wood sounds (the Mac app uses modal synthesis; this is the light web version)
let actx = null
function tock(freq = 520, len = 0.09, vol = 0.35) {
  try {
    actx ||= new AudioContext(); const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain()
    o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + len)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + len)
  } catch {}
}

// ---------------------------------------------------------------- the mode
export class Ludo {
  constructor({ scene, room, net, me, nameOf, toast, ui }) {
    Object.assign(this, { scene, room, net, me, nameOf, toast, ui })
    this.root = new THREE.Group(); this.root.position.copy(C); this.root.visible = false; scene.add(this.root)
    this.open = false; this.k = 0; this.host = null; this.seats = [null, null, null, null]; this.st = null; this.anims = []
    this.build(); this.deskItems(); this.makeWall(); sfxPreload("woodHeavy", "plank")
    this.send("want")                                                 // my room just finished loading: is a game already on?
  }
  build() {
    const top = new THREE.Mesh(new THREE.PlaneGeometry(BOARD - 2 * FRAME, BOARD - 2 * FRAME), new THREE.MeshStandardMaterial({ map: boardTexture(), color: 0xbdbdbd, roughness: 0.9 }))   // toned to the room's lighting (owner: board looked washed out)
    top.rotation.x = -Math.PI / 2; top.position.y = THICK + 0.0004
    const wood = new THREE.MeshStandardMaterial({ map: woodTexture("#D9B27A", "rgba(120,70,30,A)", 3), roughness: 0.8 })
    const slab = new THREE.Mesh(new THREE.BoxGeometry(BOARD, THICK, BOARD), wood); slab.position.y = THICK / 2
    const rim = new THREE.Group()
    for (const [x, z, w, d] of [[0, -(BOARD - FRAME) / 2, BOARD, FRAME], [0, (BOARD - FRAME) / 2, BOARD, FRAME], [-(BOARD - FRAME) / 2, 0, FRAME, BOARD], [(BOARD - FRAME) / 2, 0, FRAME, BOARD]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, d), wood); m.position.set(x, THICK + 0.003, z); rim.add(m)
    }
    this.board = new THREE.Group(); this.board.add(slab, top, rim); this.root.add(this.board)
    const pg = pawnGeometry()
    this.pawns = [0, 1, 2, 3].map((s) => [0, 1, 2, 3].map((k) => {
      const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: new THREE.Color(STAIN[s]).multiplyScalar(0.82), roughness: 0.72, map: woodTexture("#ffffff", "rgba(0,0,0,A)", 20 + s * 4 + k, 128) }))
      m.userData = { seat: s, pawn: k }; m.position.copy(local(yard(s)[k])); this.root.add(m)
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.03, 12), new THREE.MeshBasicMaterial({ visible: false }))   // easy to tap on a phone
      hit.position.y = 0.014; hit.userData = { seat: s, pawn: k }; m.add(hit); return m
    }))
    this.rings = this.pawns.map((row, s) => row.map(() => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0015, 8, 32), new THREE.MeshBasicMaterial({ color: STAIN[s], transparent: true, opacity: 0 }))
      r.rotation.x = Math.PI / 2; this.root.add(r); return r
    }))
    this.die = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.016, 0.016, 4, 0.0019), FACE.map((v) => new THREE.MeshStandardMaterial({ map: dieFace(v), roughness: 0.6 })))
    this.dieHome = new THREE.Vector3(BOARD / 2 + 0.03, 0.008, 0.06); this.die.position.copy(this.dieHome); this.die.quaternion.copy(dieRest(6)); this.root.add(this.die)
  }
  // the score wall (as the Mac's LudoWall): hand-written on the wall strip by the door while Ludo is out
  makeWall() {
    this.wallCv = document.createElement("canvas"); this.wallCv.width = 1024; this.wallCv.height = 900
    this.wallTex = new THREE.CanvasTexture(this.wallCv); this.wallTex.colorSpace = THREE.SRGBColorSpace
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.405), new THREE.MeshBasicMaterial({ map: this.wallTex, transparent: true, toneMapped: false }))
    this.wall = new THREE.Group(); this.wall.add(m); m.position.set(0.01, 0.13, 0)
    this.wall.position.set(3.0985 - 0.002, 1.38, 0.29); this.wall.scale.setScalar(1.35); this.wall.rotation.set(0, -Math.PI / 2, 0.025); this.wall.visible = false; this.scene.add(this.wall)
    this.wins = JSON.parse(localStorage.ir_ludoWins || "{}"); this.lastGame = JSON.parse(localStorage.ir_ludoLast || "[]"); this.drawWall()
  }
  drawWall() {
    const g = this.wallCv.getContext("2d"), ink = "#2B2420", muted = "rgba(43,36,32,.55)"; g.clearRect(0, 0, 1024, 900)
    g.fillStyle = muted; g.font = "600 64px Caveat, cursive"; g.fillText("ludo", 40, 90)
    const rows = Object.entries(this.wins).sort((a, b) => b[1] - a[1]).slice(0, 5)
    g.fillStyle = ink; g.font = "600 76px Caveat, cursive"
    if (!rows.length) { g.fillStyle = muted; g.font = "500 60px Caveat, cursive"; g.fillText("no games yet", 40, 210) }
    rows.forEach(([n, w], i) => { g.fillStyle = ink; g.fillText(n, 40, 200 + i * 86); g.fillStyle = muted; g.fillText("|".repeat(Math.min(w, 12)) + (w > 12 ? " " + w : ""), 560, 200 + i * 86) })
    if (this.lastGame.length) { g.fillStyle = muted; g.font = "500 54px Caveat, cursive"; g.fillText("last game: " + this.lastGame.map((n, i) => ["1st", "2nd", "3rd"][i] + " " + n).join(", "), 40, 830) }
    this.wallTex.needsUpdate = true
  }
  // the desk makes way (as on the Mac): keyboard + mouse toward the monitor, chair rolls back, notebook + phone turned aside
  deskItems() {
    this.room.updateMatrixWorld(true)                                // world positions are only right once the room is placed
    const get = (n) => this.room.getObjectByName(n)
    this.desk = []
    const add = (name, fn) => { const o = get(name); if (!o) return; const w0 = o.getWorldPosition(new THREE.Vector3()), q0 = o.getWorldQuaternion(new THREE.Quaternion()); const [w1, q1] = fn(w0.clone(), q0.clone()); this.desk.push({ o, p0: o.position.clone(), q0: o.quaternion.clone(), w1, q1 }) }
    add("Keyboard", (w, q) => [w.add(new THREE.Vector3(0, 0, 0.08)), q])
    add("Mouse", (w, q) => [w.add(new THREE.Vector3(0, 0, 0.08)), q])
    add("GamingChair", (w, q) => [w.add(new THREE.Vector3(-0.28, 0, 0.22)), q])
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
    let nb = null; add("Notebook", (w, q) => { nb = [new THREE.Vector3(2.62, w.y, 2.104), turn.clone().multiply(q)]; return nb })
    if (nb) add("iPhone12Pro", (w, q) => [nb[0].clone().add(new THREE.Vector3(-0.058, 0.0134, 0.06).applyQuaternion(nb[1])), nb[1].clone()])
    for (const d of this.desk) {                                     // targets in each object's parent space
      const par = d.o.parent; par.updateWorldMatrix(true, false)
      d.p1 = par.worldToLocal(d.w1.clone())
      const pq = par.getWorldQuaternion(new THREE.Quaternion()).invert(); d.qq1 = pq.multiply(d.q1)
    }
  }

  // ---------------- network + input
  isHost() { return this.host === this.me.id }
  send(op, body = {}) { this.net?.send("act", { what: "ludo", op, ...body }) }
  start() { this.host = this.me.id; this.seats = [null, null, null, null]; this.st = null; this.setOpen(true); this.send("open", { host: this.host }); this.ui.ludoPanel(this) }
  stop() { if (this.isHost()) this.send("close"); this.setOpen(false); this.ui.rollButton(false) }
  // construction sounds: desk things scrape aside, the board lands with a wooden thud, the pawns click into their yards
  setupSounds(open) {
    try { actx ||= new AudioContext(); const a = actx, t = a.currentTime, len = a.sampleRate * 0.9, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len)
      const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); n.buffer = b; f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.7; g.gain.value = 0.10
      n.connect(f).connect(g).connect(a.destination); n.start(t + (open ? 0 : 0.9)) } catch {}
    const thud = () => { sfx("woodHeavy", { vol: 0.75, spread: 0.03 }); sfx("plank", { vol: 0.35, delay: 0.05 }) }
    if (open) { setTimeout(thud, 650); for (let i = 0; i < 16; i++) setTimeout(() => tock(560 + Math.random() * 160, 0.06, 0.22), 950 + i * 55) }
    else { for (let i = 0; i < 16; i++) setTimeout(() => tock(520 + Math.random() * 160, 0.05, 0.18), i * 45); setTimeout(thud, 800) }
  }
  setOpen(on) { if (on !== this.open) this.setupSounds(on); this.open = on; if (on) this.root.visible = true; if (this.wall) this.wall.visible = on; if (!on) { this.ui.ludoPanel(null); this.ui.banner("") } }
  snapshot() { return { host: this.host, seats: this.seats, st: this.st } }
  onAct(m) {
    if (m.op === "open") { this.host = m.host; this.seats = [null, null, null, null]; this.st = null; this.setOpen(true); this.ui.ludoPanel(this); this.toast(`${this.nameOf(m.from)} opened Ludo`) }
    if (m.op === "close") { this.setOpen(false); this.ui.rollButton(false); this.toast("Ludo packed away") }
    if (m.op === "snap" && m.to === this.me.id) { Object.assign(this, { host: m.host, seats: m.seats, st: m.st }); this.setOpen(true); if (this.st) { this.ui.ludoPanel(null); this.placeAll() } else this.ui.ludoPanel(this); this.updateBanner() }
    if (m.op === "seats") { this.seats = m.seats; if (!this.open) { this.host = m.from; this.setOpen(true) } if (!this.st) this.ui.ludoPanel(this) }
    if (m.op === "state") { if (!this.open) { this.host = m.from; this.setOpen(true) } this.receive(m) }
    if (!this.isHost()) return
    if (m.op === "want" && this.open) this.send("snap", { to: m.from, ...this.snapshot() })
    if (m.op === "end" && this.open) { this.toast(`${this.nameOf(m.from)} ended the game`); this.stop() }
    if (m.op === "quit" && this.open) { this.seats = this.seats.map((x) => (x?.id === m.from ? null : x)); this.send("seats", { seats: this.seats }); if (!this.st) this.ui.ludoPanel(this)
      else if (this.st.phase !== "over" && !this.seats[this.st.current]) { clearTimeout(this.timer); this.turn() } }
    // the referee handles requests from players
    if (m.op === "sit" && this.st === null) { if (m.seat === -1) this.seats = this.seats.map((x) => (x?.id === m.from ? null : x)); else if (!this.seats[m.seat]) { this.seats = this.seats.map((x) => (x?.id === m.from ? null : x)); this.seats[m.seat] = { id: m.from, name: this.nameOf(m.from) } } this.send("seats", { seats: this.seats }); this.ui.ludoPanel(this) }
    if (m.op === "rollReq" && this.st && this.st.phase === "roll" && this.seats[this.st.current]?.id === m.from) this.doRoll()
    if (m.op === "pick" && this.st && this.st.phase === "pick" && this.seats[this.st.current]?.id === m.from) this.doMove(m.pawn)
  }
  get mySeat() { return this.seats.findIndex((x) => x?.id === this.me.id) }
  /** end the game for everyone: the referee does it; anyone else asks the referee (or does it if the referee has gone) */
  end(hostHere = true) { if (!this.open) return; if (this.isHost() || !hostHere) { this.send("close"); this.setOpen(false); this.ui.rollButton(false); this.toast("Ludo ended") } else this.send("end") }
  /** leave my seat: the computer plays my colour from here */
  quit() { if (this.mySeat < 0) return; if (this.isHost()) this.onAct({ op: "quit", from: this.me.id }); else this.send("quit"); this.ui.rollButton(false); this.toast("You left the game — the computer plays your colour") }
  sit(seat) { if (this.isHost()) this.onAct({ op: "sit", seat, from: this.me.id }); else this.send("sit", { seat }) }
  begin() {                                                          // referee: everyone seated → play (empty colours = computer)
    this.st = newState(); this.ui.ludoPanel(null); this.publish({ ev: "start" }); this.turn()
  }
  click(ray, maxD = Infinity) {
    if (!this.open || !this.st) return false
    const hit = ray.intersectObjects([this.die, ...this.pawns.flat()], true)[0]; if (!hit || hit.distance > maxD + 0.02) return false
    const mine = this.seats[this.st.current]?.id === this.me.id
    if (hit.object === this.die) { if (mine && this.st.phase === "roll") this.roll(); else if (!mine) this.toast(this.whoseTurn()); return true }
    const { seat, pawn } = hit.object.userData
    if (mine && this.st.phase === "pick" && seat === this.st.current && legal(this.st, seat, this.st.roll).includes(pawn)) { this.isHost() ? this.doMove(pawn) : this.send("pick", { pawn }); return true }
    return true
  }
  /** my own roll trigger (the big Roll button, Space / R, or the die itself) — the wooden die still tumbles on the desk */
  roll() { if (!this.st || this.st.phase !== "roll" || this.seats[this.st.current]?.id !== this.me.id) return false; this.isHost() ? this.doRoll() : this.send("rollReq"); this.ui.rollButton(false); return true }
  whoseTurn() { const s = this.st.current, o = this.seats[s]; return `${o ? o.name : "Computer"} (${COLOURS[s]}) is playing` }

  // ---------------- referee logic
  publish(ev) { this.send("state", { st: this.st, ...ev }); this.receive({ st: this.st, ...ev }) }
  turn() {
    clearTimeout(this.timer); const st = this.st
    if (active(st).length <= 1) { st.phase = "over"; this.publish({ ev: "over" }); return }
    st.phase = "roll"; this.publish({ ev: "turn" })
    if (!this.seats[st.current]) this.timer = setTimeout(() => this.doRoll(), 900)        // computer
  }
  doRoll() {
    const st = this.st; if (st.phase !== "roll") return
    const n = 1 + Math.floor(Math.random() * 6); st.roll = n; st.sixes = n === 6 ? st.sixes + 1 : 0
    if (st.sixes === 3) { st.phase = "rolled"; this.publish({ ev: "roll", n, note: "three 6s — turn lost" }); this.timer = setTimeout(() => { nextTurn(st); this.turn() }, 1700); return }
    const opts = legal(st, st.current, n)
    st.phase = opts.length ? "pick" : "rolled"; this.publish({ ev: "roll", n })
    if (!opts.length) { this.timer = setTimeout(() => { nextTurn(st); this.turn() }, 1700); return }
    const auto = !this.seats[st.current] ? choose(st, st.current, n) : opts.length === 1 ? opts[0] : null
    if (auto !== null) this.timer = setTimeout(() => this.doMove(auto), 1500)
  }
  doMove(k) {
    const st = this.st; if (st.phase !== "pick") return
    clearTimeout(this.timer); const s = st.current, o = applyMove(st, s, k, st.roll); st.phase = "moving"
    this.publish({ ev: "move", seat: s, pawn: k, from: o.from, to: o.to, captured: o.captured, home: o.home })
    const steps = o.from < 0 ? 1 : o.to - o.from
    this.timer = setTimeout(() => { if (!o.again || st.finished.includes(s)) nextTurn(st); this.turn() }, 400 + steps * 190 + (o.captured.length ? 700 : 0))
  }

  // ---------------- everyone: show what the referee says
  receive(m) {
    const prev = this.st; this.st = m.st
    if (m.st) this.ui.ludoPanel(null)                               // the game is on: the colour card closes for everyone
    if (m.ev === "start") { this.placeAll(); this.toast("Ludo: game on!") }
    if (m.ev === "roll") { this.rollDie(m.n); if (m.note) setTimeout(() => this.toast(m.note), 1200) }
    if (m.ev === "move") this.animateMove(m)
    if (m.ev === "over") { this.ui.rollButton(false); const names = m.st.finished.map((s) => this.seats[s]?.name || COLOURS[s] + " (computer)")
      if (names[0]) { this.wins[names[0]] = (this.wins[names[0]] || 0) + 1; this.lastGame = names.slice(0, 3); localStorage.ir_ludoWins = JSON.stringify(this.wins); localStorage.ir_ludoLast = JSON.stringify(this.lastGame); this.drawWall() } this.ui.banner(`Game over — 1st ${names[0] || "?"}${names[1] ? ", 2nd " + names[1] : ""}${names[2] ? ", 3rd " + names[2] : ""}`); return }
    if (!prev && m.st) this.placeAll()
    this.updateBanner()
  }
  updateBanner() {
    const st = this.st; if (!st || st.phase === "over") return
    const s = st.current, who = this.seats[s], mine = who?.id === this.me.id
    const what = st.phase === "roll" ? (mine ? "your turn — tap ROLL" : "rolling…") : st.phase === "pick" ? (mine ? `you rolled ${st.roll} — tap a glowing pawn` : `rolled ${st.roll}`) : `rolled ${st.roll}`
    this.ui.banner(`<b style="color:${STAIN[s]}">${who ? who.name : "Computer"}</b> (${COLOURS[s]}) · ${what}`)
    this.ui.rollButton(mine && st.phase === "roll", STAIN[s])
    // my turn just started: bring me to my side of the board, whatever corner of the room I'm in
    const key = st.phase === "roll" && mine ? `${s}:${st.turnNo ?? ""}` : null
    if (key && !this.cameToSeat) { this.cameToSeat = true; this.ui.goToSeat(this.seatPose(s)) }
    if (!mine) this.cameToSeat = false
  }
  /** a seat view on my colour's side: above the board edge, looking down across it (pawns big and easy to pick) */
  seatPose(s) {
    const side = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)][s]
    const p = C.clone().addScaledVector(side, 0.27).add(new THREE.Vector3(0, 0.30, 0))
    p.x = Math.max(0.2, Math.min(2.9, p.x)); p.z = Math.max(0.2, Math.min(3.16, p.z))      // the room's walls
    const target = C.clone().addScaledVector(side, 0.04); return { p, target }
  }
  pawnSpot(s, k, pos = this.st?.pos) {
    const p = pos ? pos[s][k] : -1, base = local(spot(s, k, p))
    if (p >= 0 && pos) {                                              // pawns sharing a square sit in a little cluster
      const mates = []; for (let t = 0; t < 4; t++) for (let j = 0; j < 4; j++) if (pos[t][j] >= 0) { const a = spot(t, j, pos[t][j]), b = spot(s, k, p); if (a[0] === b[0] && a[1] === b[1]) mates.push(t * 4 + j) }
      if (mates.length > 1) { const i = mates.indexOf(s * 4 + k), an = i / mates.length * Math.PI * 2; base.x += Math.cos(an) * CELL * 0.22; base.z += Math.sin(an) * CELL * 0.22 }
    }
    return base
  }
  placeAll() { for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) this.pawns[s][k].position.copy(this.pawnSpot(s, k)) }
  rollDie(n) {
    const from = this.dieHome.clone(), to = new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.008 + THICK, BOARD / 2 + 0.035), q0 = this.die.quaternion.clone()
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 9, Math.random() * 9, Math.random() * 9)), q1 = dieRest(n).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28))
    this.anims.push({ t: 0, len: 1.2, f: (k) => {
      const e = 1 - Math.pow(1 - k, 3); this.die.position.lerpVectors(from, to, e); this.die.position.y += Math.sin(Math.PI * Math.min(1, k * 1.3)) * 0.07 * (1 - k)
      this.die.quaternion.slerpQuaternions(q0, spin, Math.min(1, k * 1.6)); if (k > 0.55) this.die.quaternion.slerpQuaternions(spin, q1, (k - 0.55) / 0.45)
    }, end: () => { this.dieHome.copy(to); tock(380, 0.12, 0.4) } })
    for (let i = 0; i < 5; i++) setTimeout(() => tock(300 + Math.random() * 400, 0.05, 0.25), 150 + i * 140)
  }
  animateMove(m) {
    const { seat: s, pawn: k, from, to } = m, pm = this.pawns[s][k], path = []
    if (from < 0) path.push(local(spot(s, k, 0))); else for (let p = from + 1; p <= to; p++) path.push(local(spot(s, k, p)))
    const final = this.pawnSpot(s, k, m.st.pos); path[path.length - 1] = final
    let i = 0; const hop = () => {
      if (i >= path.length) { if (m.home) this.toast(`${COLOURS[s]} pawn reached home!`); return }
      const a = pm.position.clone(), b = path[i++]
      this.anims.push({ t: 0, len: 0.18, f: (q) => { pm.position.lerpVectors(a, b, q); pm.position.y += Math.sin(Math.PI * q) * 0.012 }, end: () => { tock(560 + Math.random() * 80, 0.07, 0.3); hop() } })
    }
    hop()
    setTimeout(() => {                                                // victims fly back to their yards
      for (const [t, j] of m.captured || []) { const v = this.pawns[t][j], a = v.position.clone(), b = local(yard(t)[j]); this.anims.push({ t: 0, len: 0.7, f: (q) => { v.position.lerpVectors(a, b, q); v.position.y += Math.sin(Math.PI * q) * 0.06 } }) }
      if ((m.captured || []).length) this.toast("Captured!")
    }, path.length * 190)
  }
  tick(dt) {
    this.k += ((this.open ? 1 : 0) - this.k) * Math.min(1, dt * 3)
    if (!this.open && this.k < 0.01) this.root.visible = false
    const e = this.k * this.k * (3 - 2 * this.k)
    this.root.scale.setScalar(Math.max(0.001, e)); this.root.position.y = C.y + (1 - e) * 0.05
    for (const d of this.desk) { d.o.position.lerpVectors(d.p0, d.p1, e); d.o.quaternion.slerpQuaternions(d.q0, d.qq1, e) }
    for (let i = this.anims.length - 1; i >= 0; i--) { const a = this.anims[i]; a.t += dt; const q = Math.min(1, a.t / a.len); a.f(q); if (q >= 1) { this.anims.splice(i, 1); a.end?.() } }
    // glowing rings under the pawns you may move
    const st = this.st, t = performance.now() / 1000
    for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) {
      const r = this.rings[s][k], on = st && st.phase === "pick" && s === st.current && legal(st, s, st.roll).includes(k)
      r.material.opacity = on ? 0.55 + 0.4 * Math.sin(t * 6) : 0; r.position.copy(this.pawns[s][k].position); r.position.y += 0.001
    }
  }
}
export { COLOURS as LUDO_COLOURS, STAIN as LUDO_STAIN }
