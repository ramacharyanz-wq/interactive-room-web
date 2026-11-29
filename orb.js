// A remote player's presence: the glowing orb from the brief ("Interactive Room — player glow marker brief").
// The owner is designing the final floating character; when Web/character.glb exists it can replace makeBody().
import * as THREE from "three"
import { makeCharacter } from "./crew.js?v=20261129225936"

export const COLOURS = ["#E0503A", "#3BAA55", "#F2C23A", "#3A7BD5", "#9B59D0", "#2BB3A8", "#E86FA0", "#F28C28", "#8B5E3C", "#5A6B8C"]

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128
  const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)")
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
const GLOW = glowTexture()

function nameTexture(name) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128
  const g = c.getContext("2d")
  g.font = "italic 300 64px 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive"
  g.textAlign = "center"; g.textBaseline = "middle"
  g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 8; g.fillStyle = "#fff"; g.fillText(name, 256, 64)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

export class Orb {
  constructor(scene, { name, colour, kind }) {
    this.group = new THREE.Group(); scene.add(this.group)
    this.target = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.t = Math.random() * 10
    if (kind) {                                        // the owner's Paper Crew character (crew.js)
      this.char = makeCharacter(kind, colour, name); this.group.add(this.char.group)
      this.light = { color: new THREE.Color(colour) }; return
    }
    const col = new THREE.Color(colour)
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color("#fff"), 0.5) }))
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.halo.scale.setScalar(0.16)
    // two small light dots on the front show where the player is looking (front = -z)
    const dotM = new THREE.MeshBasicMaterial({ color: 0xffffff })
    for (const x of [-0.01, 0.01]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), dotM); d.position.set(x, 0.004, -0.029); core.add(d) }
    this.head = new THREE.Group(); this.head.add(core, this.halo); this.group.add(this.head)
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTexture(name), transparent: true, depthWrite: false }))
    this.label.scale.set(0.36, 0.09, 1); this.label.position.y = 0.25; this.group.add(this.label)
    this.light = new THREE.PointLight(col, 0.35, 1.0, 2); this.group.add(this.light)
    this.target = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.t = Math.random() * 10
  }
  setPose(p, yaw, pitch, riding = false, onCoaster = false) { this.target.set(p[0], p[1], p[2]); this.yaw = yaw; this.pitch = pitch; this.riding = riding; this.onCoaster = onCoaster; if (!this.placed) { this.group.position.copy(this.target); this.placed = true } }
  update(dt) {
    this.t += dt
    this.group.position.lerp(this.target, Math.min(1, dt * 10))                         // smooth between network updates
    if (this.char) {
      this.char.look.rotation.set(this.pitch * 0.6, this.yaw, 0, "YXZ")
      const sc = this.onCoaster ? 0.3 : 1; this.group.scale.setScalar(this.group.scale.x + (sc - this.group.scale.x) * Math.min(1, dt * 6))   // small enough to sit in the bucket
      this.char.head.position.y = Math.sin(this.t * 1.1) * 0.006                         // gentle float
      // pinwheel: spins while floating around; owner 29 Nov: off while riding the coaster (eases to a stop)
      this.spin = (this.spin ?? 6) + ((this.riding ? 0 : 6) - (this.spin ?? 6)) * Math.min(1, dt * 1.5)
      if (this.char.prop) this.char.prop.rotation.z -= this.spin * dt
      return
    }
    this.head.rotation.set(this.pitch, this.yaw, 0, "YXZ")
    this.halo.scale.setScalar(0.16 * (1 + 0.04 * Math.sin(this.t * 2 * Math.PI / 3)))     // breathing, every 3 s
  }
  dispose() { this.group.removeFromParent() }
}
