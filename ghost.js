// The closet ghost prank, for the web room (port of the Mac app's GhostPrank.swift v3, 29 Nov 2026).
// Arm it secretly — G on a computer, or press and hold the closet for 1.5 s on a phone (a tiny red dot shows it's armed).
// It arms in everyone's room. Then whoever opens the closet finds it empty; when they click again to close it the door
// jerks and won't shut, smoke pours out, the lights flicker and go out for 10 s (cold dark room, red glow in the closet,
// a horror drone) — then all of a sudden the ghost is IN THEIR FACE, wherever they're looking, screaming, for 5 s. It
// whips back into the closet, the sound fades, the lights come back, the door shuts itself, and the prank disarms.
// The ghost is the owner's picture cut out with real depth (ghost/ghost_c, _h, _m, eyes.txt from Blender/make_ghost.py).
// Sounds: the owner's scream + build-up files (owner 29 Nov: "use the horror sound we kept"); synthesised fallback.
import * as THREE from "three"

const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }
const S = 1.45                                             // the picture's width in metres (as on the Mac)

// ---------------------------------------------------------------- sounds
let ctx = null
const AC = () => (ctx ||= new AudioContext())
function noiseBuf(sec) { const a = AC(), b = a.createBuffer(1, a.sampleRate * sec, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b }
// the owner's own sounds (ghost/scare_bed.m4a: the 12 s creepy build-up for the dark; ghost/scare.m4a: the 2:18 scream
// at full volume + its tail) — the synthesised ones below are only a fallback if the files can't load
const FILES = { bed: null, scream: null }, RAW = {}
async function preload(base) { for (const k of ["bed", "scream"]) { try { RAW[k] = await (await fetch(base + (k === "bed" ? "scare_bed.m4a" : "scare.m4a"))).arrayBuffer() } catch {} } }
async function decode() { const a = AC(); try { await a.resume() } catch {} for (const k of ["bed", "scream"]) if (!FILES[k] && RAW[k]) { try { FILES[k] = await a.decodeAudioData(RAW[k].slice(0)) } catch {} } }
function playFile(k, vol) { const a = AC(), b = FILES[k]; if (!b) return null; const src = a.createBufferSource(), g = a.createGain(); src.buffer = b; g.gain.value = vol; src.connect(g).connect(a.destination); src.start(); return { out: g, nodes: [src] } }
const SND = {
  bed: null,
  startBed() { const f = playFile("bed", 0.8); if (f) { this.bed = { ...f, hb: 0 }; return } this.synthBed() },
  synthBed() {                                             // a dissonant drone + heartbeat + whispering air
    try {
      const a = AC(), t = a.currentTime, out = a.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.35, t + 1.2); out.connect(a.destination)
      const nodes = []
      for (const [f, v] of [[55, 0.3], [58.3, 0.26], [82.4, 0.18], [116.5, 0.1], [622, 0.03], [659, 0.03]]) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.value = v; o.connect(g).connect(out); o.start(); nodes.push(o) }
      const n = a.createBufferSource(); n.buffer = noiseBuf(4); n.loop = true; const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; const ng = a.createGain(); ng.gain.value = 0.25; n.connect(lp).connect(ng).connect(out); n.start(); nodes.push(n)
      const hb = setInterval(() => { const tt = a.currentTime; for (const dt of [0, 0.18]) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 48; g.gain.setValueAtTime(0.6, tt + dt); g.gain.exponentialRampToValueAtTime(0.001, tt + dt + 0.25); o.connect(g).connect(out); o.start(tt + dt); o.stop(tt + dt + 0.3) } }, 750)
      this.bed = { out, nodes, hb }
    } catch {}
  },
  stopBed(fade = 0.6) { const b = this.bed; if (!b) return; this.bed = null; clearInterval(b.hb); const a = AC(); b.out.gain.cancelScheduledValues(a.currentTime); b.out.gain.linearRampToValueAtTime(0, a.currentTime + fade); setTimeout(() => b.nodes.forEach((n) => { try { n.stop() } catch {} }), fade * 1000 + 100) },
  scream: null,
  startScream() { const f = playFile("scream", 1.0); if (f) { this.scream = f; return } this.synthScream() },
  synthScream() {                                          // layered, pitch-falling, distorted shriek + rasp + rumble, full volume
    try {
      const a = AC(), t = a.currentTime, out = a.createGain(); out.gain.value = 1.0; const ws = a.createWaveShaper(), curve = new Float32Array(1024)
      for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.6) * 0.9 } ws.curve = curve; ws.connect(out).connect(a.destination)
      const nodes = []
      for (const [f, v] of [[880, 0.5], [1237, 0.35], [1663, 0.25], [2210, 0.18]]) {
        const o = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain(); o.type = "sawtooth"
        o.frequency.setValueAtTime(f * 1.35, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.7); lfo.frequency.value = 7.5; lg.gain.value = f * 0.03; lfo.connect(lg).connect(o.frequency)
        g.gain.value = v * 0.35; o.connect(g).connect(ws); o.start(); lfo.start(); nodes.push(o, lfo)
      }
      const n = a.createBufferSource(); n.buffer = noiseBuf(2); n.loop = true; const ng = a.createGain(); ng.gain.value = 0.5; n.connect(ng).connect(ws); n.start(); nodes.push(n)
      const r = a.createOscillator(), rg = a.createGain(); r.frequency.setValueAtTime(52, t); r.frequency.linearRampToValueAtTime(30, t + 3); rg.gain.value = 0.5; r.connect(rg).connect(out); r.start(); nodes.push(r)
      this.scream = { out, nodes }
    } catch {}
  },
  stopScream(fade = 1.2) { const s = this.scream; if (!s) return; this.scream = null; const a = AC(); s.out.gain.cancelScheduledValues(a.currentTime); s.out.gain.setValueAtTime(s.out.gain.value, a.currentTime); s.out.gain.linearRampToValueAtTime(0, a.currentTime + fade); setTimeout(() => s.nodes.forEach((n) => { try { n.stop() } catch {} }), fade * 1000 + 100) },
  whoosh() { try { const a = AC(), n = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(); n.buffer = noiseBuf(1); f.type = "bandpass"; f.frequency.value = 700; g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.linearRampToValueAtTime(0.35, a.currentTime + 0.4); g.gain.linearRampToValueAtTime(0, a.currentTime + 1); n.connect(f).connect(g).connect(a.destination); n.start() } catch {} },
  slam() { try { const a = AC(), o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(70, a.currentTime); g.gain.setValueAtTime(0.9, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.7) } catch {} },
}

function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src }) }
function pixels(img) { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height } }

export class Ghost {
  constructor({ scene, room, camera, net, me, nameOf, toast, ui, hooks }) {
    Object.assign(this, { scene, room, camera, net, me, nameOf, toast, ui, hooks })
    this.armed = false; this.stage = 0; this.phase = null; this.pt = 0; this.ready = false
    this.dot = document.createElement("div"); this.dot.style.cssText = "position:fixed;z-index:9;right:10px;bottom:8px;width:6px;height:6px;border-radius:3px;background:rgba(204,26,26,.7);display:none"; document.body.appendChild(this.dot)
    this.dark = document.createElement("div"); this.dark.style.cssText = "position:fixed;inset:0;z-index:8;background:#000;opacity:0;pointer-events:none"; document.body.appendChild(this.dark)
    this.build().catch((e) => console.warn("ghost", e))
  }
  async build() {
    const base = this.ui.asset("ghost/"); preload(base)
    const [cImg, hImg, mImg, eyesTxt] = await Promise.all([loadImage(base + "ghost_c.png"), loadImage(base + "ghost_h.png"), loadImage(base + "ghost_m.png"), fetch(base + "eyes.txt").then((r) => r.text())])
    const H = pixels(hImg), M = pixels(mImg), samp = (P, u, v) => { const x = Math.min(P.w - 1, Math.max(0, Math.floor(u * P.w))), y = Math.min(P.h - 1, Math.max(0, Math.floor(v * P.h))); return P.d[(y * P.w + x) * 4] / 255 }
    const N = 160, depth = 0.16, pos = [], uv = [], inside = [], idx = []
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N; pos.push((u - 0.5) * S, (0.9 - v) * S, depth * samp(H, u, v)); uv.push(u, 1 - v)
      const k = 1.5 / N; inside.push(samp(M, u, v) > 0.5 || samp(M, u + k, v) > 0.5 || samp(M, u - k, v) > 0.5 || samp(M, u, v + k) > 0.5 || samp(M, u, v - k) > 0.5)
    }
    const w = N + 1
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (inside[a] || inside[b] || inside[c] || inside[d]) idx.push(a, c, b, b, c, d) }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
    const tex = new THREE.Texture(cImg); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true
    this.mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0x000000, toneMapped: false })
    this.ghost = new THREE.Group(); this.ghost.add(new THREE.Mesh(g, this.mat)); this.ghost.visible = false; this.scene.add(this.ghost)
    this.eyes = []; const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff0d05, toneMapped: false })
    for (const line of eyesTxt.trim().split("\n")) { const [u, v] = line.split(" ").map(Number); const e = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 12, 8), eyeMat); e.position.set((u - 0.5) * S, (0.9 - v) * S, depth * samp(H, u, v) + 0.004); this.ghost.add(e); this.eyes.push(e) }
    this.headLocal = this.eyes.length ? this.eyes.reduce((a, e) => a.add(e.position), new THREE.Vector3()).divideScalar(this.eyes.length) : new THREE.Vector3(0, 0.6 * S, 0.1)
    this.home = new THREE.Vector3(0.70, 0, -0.50); this.red = new THREE.PointLight(0xff140a, 0, 3.5, 1.4); this.red.position.set(0.75, 1.1, -0.25); this.scene.add(this.red)
    this.ready = true
  }
  // ---------------- arming (secret)
  toggleArm(remote = false, by = null) {
    this.armed = !this.armed; this.stage = 0; this.dot.style.display = this.armed ? "block" : "none"
    if (!remote) { this.net?.send("act", { what: "ghost", op: "arm", armed: this.armed }); this.armedBy = this.me.id } else this.armedBy = by
  }
  onAct(m) {
    if (m.op === "arm") { if (this.armed !== m.armed) this.toggleArm(true, m.from) }
    if (m.op === "scared" && this.armedBy === this.me.id) this.toast(`👻 ${this.nameOf(m.from)} got the ghost!`)
    if (m.op === "disarm") { this.armed = false; this.stage = 0; this.dot.style.display = "none" }
  }
  /** a click on the closet; returns true when the prank used it */
  closetClick() {
    if (!this.ready || !this.armed || this.phase) return !!this.phase
    if (this.stage === 0) { this.stage = 1; this.hooks.setCloset(true); return true }       // open: nothing there… yet
    this.start(); return true
  }
  // ---------------- the scare
  start() {
    decode()                                                               // this click unlocks audio on phones; decode now
    this.phase = "jerk"; this.pt = 0; this.hooks.setCloset(true, 0.55); SND.whoosh()
    this.armed = false; this.dot.style.display = "none"; this.net?.send("act", { what: "ghost", op: "disarm" })
  }
  blackout(on) {
    if (on) {
      this.saved = []; const cold = new THREE.Color(0.07, 0.10, 0.12)
      this.room.traverse((o) => { if (!o.isMesh || o.parent === this.ghost) return; const mats = Array.isArray(o.material) ? o.material : [o.material]
        for (const m of mats) if (m?.color && !this.saved.some((s) => s.m === m)) { this.saved.push({ m, c: m.color.clone(), e: m.emissiveIntensity }); m.color.multiply(cold); if ("emissiveIntensity" in m) m.emissiveIntensity = 0 } })
      this.saved.bg = this.scene.background; this.scene.background = new THREE.Color(0); this.saved.env = this.scene.environmentIntensity; this.scene.environmentIntensity = 0.05
      this.red.intensity = 3
    } else if (this.saved) {
      for (const s of this.saved) { s.m.color.copy(s.c); if (s.e !== undefined) s.m.emissiveIntensity = s.e }
      this.scene.background = this.saved.bg; this.scene.environmentIntensity = this.saved.env; this.saved = null; this.red.intensity = 0
    }
  }
  setBody(k) { this.mat.color.setRGB(0.78 * k, 0.84 * k, 0.9 * k) }
  tick(dt) {
    if (!this.phase) return false
    this.pt += dt; const cam = this.camera
    switch (this.phase) {
      case "jerk":
        if (this.pt > 0.25) this.hooks.setCloset(true)
        this.dark.style.opacity = Math.floor(this.pt * 22) % 3 === 0 ? 0.85 : 0
        this.hooks.smoke(true)
        if (this.pt >= 0.6) { this.dark.style.opacity = 0; this.blackout(true); SND.startBed(); this.phase = "dark"; this.pt = 0 }
        break
      case "dark":
        this.red.intensity = 3 * (0.6 + Math.random() * 0.55)
        if (this.pt >= 10) {                                              // all of a sudden, in your face
          SND.stopBed(0.1); SND.startScream(); this.setBody(1); this.ghost.visible = true; this.phase = "face"; this.pt = 0
          this.camBase = cam.position.clone(); this.net?.send("act", { what: "ghost", op: "scared" })
        }
        break
      case "face": {
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
        const dist = 0.42 + 0.9 * Math.max(0, 1 - this.pt / 0.12), head = cam.position.clone().addScaledVector(fwd, dist).addScaledVector(up, -0.02)
        const toCam = cam.position.clone().sub(head); toCam.y = 0
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(toCam.x, toCam.z))
        this.ghost.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (Math.random() - 0.5) * 0.1))
        this.ghost.position.copy(head).sub(this.headLocal.clone().applyQuaternion(q)).add(new THREE.Vector3((Math.random() - 0.5) * 0.024, (Math.random() - 0.5) * 0.024, 0))
        const amp = this.pt < 2 ? 0.016 : 0.008; cam.position.copy(this.camBase).add(new THREE.Vector3((Math.random() - 0.5) * 2 * amp, (Math.random() - 0.5) * 2 * amp, (Math.random() - 0.5) * 2 * amp))
        this.dark.style.opacity = this.pt < 0.25 && Math.floor(this.pt * 30) % 2 === 0 ? 0.5 : 0
        if (this.pt >= 5) { this.dark.style.opacity = 0; cam.position.copy(this.camBase); this.leaveFrom = this.ghost.position.clone(); this.phase = "leave"; this.pt = 0; SND.stopScream(1.8) }
        return true
      }
      case "leave": {
        const k = Math.min(1, this.pt / 0.7); this.ghost.position.lerpVectors(this.leaveFrom, this.home.clone().add(new THREE.Vector3(0, 0, -0.1)), k * k)
        if (this.pt >= 0.7 && this.saved) { this.blackout(false); this.ghost.visible = false; this.hooks.setCloset(false); this.hooks.smoke(false) }
        if (this.pt >= 1.0 && !this.slammed) { this.slammed = true; SND.slam() }
        if (this.pt > 2.2) { this.phase = null; this.stage = 0; this.slammed = false }
        break
      }
    }
    return this.phase === "face"
  }
}
