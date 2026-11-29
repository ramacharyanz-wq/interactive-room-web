// The gaming chair swivels (owner 30 Nov 2026): tap it → it spins round with momentum and slows to a stop; drag it
// sideways → it turns under your finger and keeps the flick. The five-star base, casters and gas cover stay put; the seat,
// back, arms, footrest and piston turn round the base hub. Shared with everyone in the room.
import * as THREE from "three"

const STILL = /^(Base|Caster|GasCover)/
export class Chair {
  constructor({ room, net }) {
    this.net = net; this.angle = 0; this.vel = 0
    const chair = room.getObjectByName("GamingChair"); if (!chair) return
    room.updateMatrixWorld(true)
    const hub = room.getObjectByName("BaseHub"), c = new THREE.Box3().setFromObject(hub || chair).getCenter(new THREE.Vector3())
    this.pivot = new THREE.Group(); this.pivot.name = "ChairSwivel"; chair.add(this.pivot); chair.updateMatrixWorld(true)
    this.pivot.position.copy(chair.worldToLocal(c.clone())); this.pivot.updateMatrixWorld(true)
    for (const ch of chair.children.slice()) if (ch !== this.pivot && !STILL.test(ch.name)) this.pivot.attach(ch)
    // spin round the world's up axis, expressed in the chair's own frame
    const inv = chair.getWorldQuaternion(new THREE.Quaternion()).invert(); this.axis = new THREE.Vector3(0, 1, 0).applyQuaternion(inv).normalize()
    this.q0 = this.pivot.quaternion.clone(); this.chair = chair; this.ready = true
  }
  /** does this hit belong to the turning part of the chair? */
  owns(o) { for (let p = o; p; p = p.parent) { if (p === this.pivot) return true; if (p === this.chair) return false } return false }
  tap() { this.vel = (this.vel >= 0 ? 1 : -1) * 9 + this.vel * 0.3; this.share() }
  dragStart(x) { this.drag = { x, t: performance.now(), last: x, v: 0 }; this.vel = 0 }
  dragMove(x) { const d = this.drag; if (!d) return; const dx = x - d.last, now = performance.now(), dt = Math.max(1, now - d.t) / 1000
    const da = dx * 0.012; this.angle += da; d.v = d.v * 0.6 + (da / dt) * 0.4; d.last = x; d.t = now
    if (now - (this.sent || 0) > 120) { this.sent = now; this.share() } }
  dragEnd(moved) { const d = this.drag; this.drag = null; if (!d) return; if (moved < 8) this.tap(); else { this.vel = Math.max(-14, Math.min(14, d.v)); this.share() } }
  share() { this.net?.send("act", { what: "chair", a: +this.angle.toFixed(3), v: +this.vel.toFixed(2) }) }
  onAct(m) { this.angle = m.a; this.vel = m.v }
  tick(dt) {
    if (!this.ready) return
    if (!this.drag) { this.angle += this.vel * dt; this.vel *= Math.exp(-dt * 1.6); if (Math.abs(this.vel) < 0.02) this.vel = 0 }
    this.pivot.quaternion.copy(this.q0).premultiply(new THREE.Quaternion().setFromAxisAngle(this.axis, this.angle))
  }
}
