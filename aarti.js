// DO AARATI, for the web room (port of the Mac app's AartiMode.swift, 29 Nov 2026). A "Do aarati" card floats among the
// malas on the temple shelf. Tap it: the view glides to a kneeling spot in front of Ganesh and the brass diya lights —
// nested flame shells (orange skin, golden body, white-hot core, blue root at the wick), a soft halo and a warm
// flickering light on the shelf. The music card plays the aarati (https://youtu.be/H9tWRGxuKTw) in YouTube's own small
// player. Esc / ✕ glides back to where you were. Shared: friends see the diya lit and get a nudge to join the music.
import * as THREE from "three"

const VIDEO = "H9tWRGxuKTw"
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }
function teardrop(r, h) {                                   // round belly low, drawn up to a fine tip
  const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = t * h, w = r * Math.sin(Math.PI * Math.pow(t, 0.62)) * Math.pow(1 - t, 0.35); pts.push(new THREE.Vector2(Math.max(0, w), y)) }
  return new THREE.LatheGeometry(pts, 24)
}
const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })

export class Aarti {
  constructor({ scene, room, camera, net, me, nameOf, toast, ui }) {
    Object.assign(this, { scene, room, camera, net, me, nameOf, toast, ui })
    this.phase = "idle"; this.t = 0; this.lit = false; this.k = 0
    const tip = room.getObjectByName("DiyaWickTip"); if (!tip) return
    room.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(tip); this.wick = b.getCenter(new THREE.Vector3()); this.wick.y = b.max.y
    const mala = room.getObjectByName("ShelfGarlands")
    if (mala) { const mb = new THREE.Box3().setFromObject(mala), c = mb.getCenter(new THREE.Vector3()); this.home = c.add(new THREE.Vector3(-0.72, 0, -0.69).normalize().multiplyScalar(0.05)); this.home.y -= 0.02 }
    else this.home = this.wick.clone().add(new THREE.Vector3(-0.06, -0.16, -0.06))
    // the flame
    this.flame = new THREE.Group(); this.flame.position.copy(this.wick); this.flame.visible = false; scene.add(this.flame)
    this.body = new THREE.Group(); this.flame.add(this.body)
    for (const [r, h, y, c, o] of [[0.0058, 0.026, 0, 0xff6b14, 0.45], [0.0044, 0.021, 0.001, 0xffb338, 0.7], [0.0028, 0.013, 0.0015, 0xfff2c7, 0.95]]) { const m = new THREE.Mesh(teardrop(r, h), glow(c, o)); m.position.y = y; this.body.add(m) }
    const root = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 12, 8), glow(0x4d80ff, 0.55)); root.scale.set(1, 0.7, 1); root.position.y = 0.0012; this.body.add(root)
    const hc = document.createElement("canvas"); hc.width = hc.height = 128; const g = hc.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, "rgba(255,170,80,.55)"); gr.addColorStop(0.4, "rgba(255,140,60,.18)"); gr.addColorStop(1, "rgba(255,120,40,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    this.halo.scale.setScalar(0.12); this.halo.position.y = 0.011; this.flame.add(this.halo)
    this.lamp = new THREE.PointLight(0xff9e4d, 0, 1.4, 1.6); this.lamp.position.y = 0.02; this.flame.add(this.lamp)
    this.makeLever()
    this.ready = true
  }
  // the AARATI lever (owner 29 Nov: "make the do aarati button a lever too"): a little brass lever on a carved plinth,
  // standing on the shelf among the malas, its saffron jewel breathing — pull it to do aarati; it flips back when you leave
  makeLever() {
    const down = new THREE.Raycaster(this.home.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3(0, -1, 0), 0, 0.6)
    const hit = down.intersectObject(this.room, true).find((h) => h.object.visible)
    const base = this.home.clone(); base.y = hit ? hit.point.y : this.home.y - 0.04
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a35b, metalness: 0.85, roughness: 0.3 })
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b3f1f, roughness: 0.7 })
    const g = new THREE.Group(); g.name = "AartiLever"; g.position.copy(base)
    const face = new THREE.Vector3(-0.78, 0, -0.62); g.rotation.y = Math.atan2(face.x, face.z)        // faces into the room
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.034), wood); plinth.position.y = 0.006; g.add(plinth)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.003, 0.026), brass); plate.position.y = 0.0135; g.add(plate)
    const pivot = new THREE.Group(); pivot.position.set(0, 0.016, 0); g.add(pivot)
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0019, 0.034, 12), brass); rod.position.y = 0.017; pivot.add(rod)
    this.jewel = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 20, 14), new THREE.MeshStandardMaterial({ color: 0xff8a1e, emissive: 0xff6a00, emissiveIntensity: 0.6, roughness: 0.3 }))
    this.jewel.position.y = 0.036; pivot.add(this.jewel)
    // a hand-lettered label on the plinth front
    const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#f3d9a0"; x.font = "700 40px Caveat, cursive"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("aarati", 128, 34)
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.011), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }))
    lbl.position.set(0, 0.006, 0.0171); g.add(lbl)
    // a generous invisible handle so it's easy to tap on a phone
    const grab = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.06), new THREE.MeshBasicMaterial({ visible: false })); grab.position.y = 0.03; g.add(grab)
    g.scale.setScalar(1.5); this.pivot = pivot; this.lever = g; this.leverK = 0; this.scene.add(g)
    pivot.rotation.x = -0.45
  }
  hitLever(ray) { return !!this.lever && ray.intersectObject(this.lever, true).length > 0 }
  get active() { return this.phase !== "idle" }
  pose() {
    const target = this.wick.clone().add(new THREE.Vector3(0.02, 0.025, 0.02)), away = new THREE.Vector3(-0.78, 0, -0.62).normalize()
    const p = target.clone().addScaledVector(away, 0.40).add(new THREE.Vector3(0, 0.10, 0))
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, target, new THREE.Vector3(0, 1, 0)))
    return { p, q }
  }
  enter(saved) {
    if (!this.ready || this.phase !== "idle") return
    this.saved = saved; this.from = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() }
    this.phase = "in"; this.t = 0; this.ui.aarti(true, this)
  }
  leave() {
    if (this.phase !== "lit" && this.phase !== "in") return
    this.stopMusic(); this.from = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() }; this.phase = "out"; this.t = 0
    this.setLit(false); this.net?.send("act", { what: "aarti", lit: false }); this.ui.aarti(false, this)
  }
  setLit(on) { this.lit = on; if (on) this.flame.visible = true }
  onAct(m) {
    if (!this.ready) return
    if ("lit" in m) { this.setLit(m.lit); if (m.lit) this.toast(`${this.nameOf(m.from)} lit the diya — tap "Do aarati" to join`) }
    if (m.music) this.toast(`${this.nameOf(m.from)} is playing the aarati — tap ♪ at the shrine to hear it`)
  }
  // ---------------- music: YouTube's own player, small, in the corner
  toggleMusic() {
    if (this.player && this.playing) { this.player.pauseVideo(); this.playing = false; this.ui.aartiMusic(false); return }
    if (this.player) { this.player.playVideo(); this.playing = true; this.ui.aartiMusic(true); return }
    const box = document.createElement("div"); box.id = "aartiPlayer"
    box.style.cssText = "position:fixed;z-index:6;left:calc(14px + env(safe-area-inset-left));bottom:calc(14px + env(safe-area-inset-bottom));width:200px;height:113px;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.4)"
    const inner = document.createElement("div"); inner.id = "aartiYT"; box.appendChild(inner); document.body.appendChild(box)
    const make = () => { this.player = new YT.Player("aartiYT", { width: 200, height: 113, videoId: VIDEO, playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 },
      events: { onReady: (e) => { e.target.setVolume(85); e.target.playVideo() }, onError: () => { this.toast("This video can't play here — opening it on YouTube"); open("https://youtu.be/" + VIDEO, "_blank") } } }) }
    if (window.YT?.Player) make(); else { window.onYouTubeIframeAPIReady = make; const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s) }
    this.playing = true; this.ui.aartiMusic(true); this.net?.send("act", { what: "aarti", music: true })
  }
  stopMusic() { if (this.player) { try { this.player.stopVideo() } catch {} } $rm("#aartiPlayer"); this.player = null; this.playing = false }
  // ---------------- per frame (true while it owns the camera)
  tick(dt) {
    if (!this.ready) return false
    this.t += dt
    // the flame: alive whenever lit (also when a friend lit it)
    this.k += ((this.lit ? 1 : 0) - this.k) * Math.min(1, dt * 3)
    if (this.k < 0.01 && !this.lit) this.flame.visible = false
    const n = performance.now() / 1000, fl = 1 + 0.06 * Math.sin(n * 17) + 0.04 * Math.sin(n * 29 + 1) + 0.03 * Math.sin(n * 7.3)
    this.body.scale.set(this.k * (1 - (fl - 1) * 0.5), this.k * fl, this.k * (1 - (fl - 1) * 0.5)); this.body.rotation.z = Math.sin(n * 3.1) * 0.06
    this.halo.material.opacity = this.k * (0.85 + 0.15 * Math.sin(n * 13)); this.lamp.intensity = this.k * 0.9 * fl
    this.leverK += ((this.phase === "idle" ? 0 : 1) - this.leverK) * Math.min(1, dt * 8)
    if (this.pivot) { this.pivot.rotation.x = -0.45 + 0.9 * this.leverK; this.jewel.material.emissiveIntensity = this.phase === "idle" ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(n * 2.6)) : 1.4 }
    if (this.phase === "idle") return false
    const P = this.pose()
    if (this.phase === "in") {
      const k = smooth(this.t / 1.6); this.camera.position.lerpVectors(this.from.p, P.p, k); this.camera.quaternion.slerpQuaternions(this.from.q, P.q, k)
      if (this.t > 1.1 && !this.lit) { this.setLit(true); this.net?.send("act", { what: "aarti", lit: true }) }
      if (this.t >= 1.6) this.phase = "lit"
    } else if (this.phase === "lit") { this.camera.position.copy(P.p); this.camera.quaternion.copy(P.q) }
    else if (this.phase === "out") {
      const k = smooth(this.t / 1.3), back = this.saved, bp = back.eye, bq = new THREE.Quaternion().setFromEuler(new THREE.Euler(back.pitch, back.yaw, 0, "YXZ"))
      this.camera.position.lerpVectors(this.from.p, bp, k); this.camera.quaternion.slerpQuaternions(this.from.q, bq, k)
      if (this.t >= 1.3) { this.phase = "idle"; this.ui.aartiDone(back); return false }
    }
    return true
  }
}
function $rm(sel) { document.querySelector(sel)?.remove() }
