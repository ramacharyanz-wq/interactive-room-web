// Roller blinds you can pull (owner 30 Nov 2026): tap a blind's bead chain → it rolls all the way up / down; drag the chain
// (or the blind's bottom bar) up or down to set it anywhere. Shared with everyone in the room; late joiners get the state.
// The model (Blender/shades.py): <Name>Fabric hanging from the roll at `top`, <Name>BottomBar at its foot, <Name>Chain.
import * as THREE from "three"

const NAMES = { ShadeRight: "SDFixedGlass", ShadeFront: "WinFrontPane" }      // each blind and the glass it covers
const tmp = new THREE.Matrix4(), tmp2 = new THREE.Matrix4()

export class Shades {
  constructor({ room, scene, net }) {
    Object.assign(this, { room, scene, net }); this.list = []
    room.updateMatrixWorld(true)
    for (const [name, glassName] of Object.entries(NAMES)) {
      const fabric = room.getObjectByName(name + "Fabric"), bar = room.getObjectByName(name + "BottomBar"), chain = room.getObjectByName(name + "Chain")
      if (!fabric || !bar) continue
      const fb = new THREE.Box3().setFromObject(fabric), top = fb.max.y, drop0 = fb.min.y
      let lowest = 0.06; const glass = room.getObjectByName(glassName); if (glass) lowest = Math.max(0.06, new THREE.Box3().setFromObject(glass).min.y - 0.01)
      // owner: rolled fully down it cut through the MacBook — a real blind comes to rest on whatever stands under it.
      // Probe straight down along the fabric's width: the blind stops just above the highest thing it would hit.
      { const r = new THREE.Raycaster(), wideX = fb.max.x - fb.min.x > fb.max.z - fb.min.z, n = 28
        for (let i = 0; i <= n; i++) { const u = i / n
          const o = wideX ? new THREE.Vector3(fb.min.x + (fb.max.x - fb.min.x) * u, drop0 - 0.02, (fb.min.z + fb.max.z) / 2) : new THREE.Vector3((fb.min.x + fb.max.x) / 2, drop0 - 0.02, fb.min.z + (fb.max.z - fb.min.z) * u)
          for (const dd of [-0.012, 0.012]) { const oo = o.clone(); if (wideX) oo.z += dd; else oo.x += dd
            r.set(oo, new THREE.Vector3(0, -1, 0)); r.far = 2.5
            const h = r.intersectObject(room, true).find((x) => !/Shade|Pane|Glass|Outside/i.test(pathOf(x.object)) && x.object.visible)
            if (h) lowest = Math.max(lowest, h.point.y + 0.012) } } }
      lowest = Math.min(lowest, drop0)
      const sh = { name, fabric, bar, top, drop0, lowest, w0f: fabric.matrixWorld.clone(), w0b: bar.matrixWorld.clone(), level: 0, target: 0, shown: -1 }
      sh.level = sh.target = (top - drop0) / (top - lowest)                    // where it hangs now (half way)
      if (chain) {                                                            // a fat invisible handle along the chain: easy to grab
        const cb = new THREE.Box3().setFromObject(chain), c = cb.getCenter(new THREE.Vector3()), s = cb.getSize(new THREE.Vector3())
        const grab = new THREE.Mesh(new THREE.BoxGeometry(Math.max(s.x, 0.07), s.y + 0.06, Math.max(s.z, 0.07)), new THREE.MeshBasicMaterial({ visible: false }))
        grab.position.copy(c); grab.userData.shade = name; scene.add(grab); sh.grab = grab
      }
      bar.userData.shade = name; this.list.push(sh)
    }
    this.apply(true)
  }
  find(name) { return this.list.find((s) => s.name === name) }
  /** which blind (if any) a ray hits: its chain handle or its bottom bar */
  hit(ray, maxD = Infinity) {
    if (!this.list) return null
    const targets = this.list.flatMap((s) => [s.grab, s.bar].filter(Boolean))
    const h = ray.intersectObjects(targets, true)[0]; if (!h || h.distance > maxD + 0.02) return null
    for (let o = h.object; o; o = o.parent) if (o.userData.shade) return this.find(o.userData.shade)
    return null
  }
  tap(sh) { this.set(sh, sh.target > 0.5 ? 0 : 1, true) }
  set(sh, level, send = false, instant = false) {
    sh.target = Math.max(0, Math.min(1, level)); if (instant) sh.level = sh.target
    if (send) this.net?.send("act", { what: "shade", name: sh.name, level: +sh.target.toFixed(3) })
  }
  state() { return Object.fromEntries(this.list.map((s) => [s.name, +s.target.toFixed(3)])) }
  load(st) { if (st) for (const s of this.list) if (st[s.name] != null) this.set(s, st[s.name], false, true); this.apply(true) }
  onAct(m) { const s = this.find(m.name); if (s) this.set(s, m.level) }
  // drag: screen pixels → level (dragging down lowers the blind)
  dragStart(sh, y) { this.drag = { sh, y0: y, l0: sh.target, moved: 0 } }
  dragMove(y) { const d = this.drag; if (!d) return; d.moved = Math.max(d.moved, Math.abs(y - d.y0)); this.set(d.sh, d.l0 + (y - d.y0) / (innerHeight * 0.45), false) }
  dragEnd() { const d = this.drag; this.drag = null; if (!d) return; if (d.moved < 8) this.tap(d.sh); else this.set(d.sh, d.sh.target, true) }
  tick(dt) { for (const s of this.list) s.level += (s.target - s.level) * Math.min(1, dt * (this.drag?.sh === s ? 18 : 4)); this.apply() }
  apply(force = false) {
    for (const s of this.list) {
      if (!force && Math.abs(s.level - s.shown) < 0.0005) continue; s.shown = s.level
      const len0 = s.top - s.drop0, len = Math.max(0.012, (s.top - s.lowest) * s.level), k = len / len0
      // fabric: squash / stretch about the roll (world space), bar: follow the fabric's foot
      tmp.makeTranslation(0, s.top, 0).multiply(tmp2.makeScale(1, k, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -s.top, 0)).multiply(s.w0f)
      setWorld(s.fabric, tmp)
      setWorld(s.bar, new THREE.Matrix4().makeTranslation(0, (s.drop0 - (s.top - len)) * -1, 0).multiply(s.w0b))
    }
  }
}
function pathOf(o) { let p = ""; for (let x = o; x; x = x.parent) p = "/" + x.name + p; return p }
function setWorld(o, world) {
  o.parent.updateWorldMatrix(true, false)
  const local = o.parent.matrixWorld.clone().invert().multiply(world)
  local.decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true)
}
