// The web room: anyone with a browser (phone, Windows, Mac) walks around the same room and sees the others as glowing orbs.
// Phase 1 (29 Nov 2026): join with a name + room code, walk, see each other, share the closet door and the light switch.
import { icon } from "./icons.js?v=20261130093910"
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js"
import { RGBELoader } from "three/addons/loaders/RGBELoader.js"
import { Net, makeId } from "./net.js?v=20261130093910"
import { computeBoundsTree, acceleratedRaycast } from "three-mesh-bvh"
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast   // fast hit tests
import { Orb, COLOURS } from "./orb.js?v=20261130093910"
import { KINDS } from "./crew.js?v=20261130093910"
import { lobby, cleanCode, canonCode } from "./lobby.js?v=20261130093910"
import { Shell } from "./shell.js?v=20261130093910"
import { Ludo, LUDO_COLOURS, LUDO_STAIN } from "./ludo.js?v=20261130093910"
import { Coaster } from "./coaster.js?v=20261130093910"
import { Aarti } from "./aarti.js?v=20261130093910"
import { Ghost } from "./ghost.js?v=20261130093910"
import { Shades } from "./shades.js?v=20261130093910"
import { Chair } from "./chair.js?v=20261130093910"
import { CardTable, GAMES as CARD_GAMES } from "./cards.js?v=20261130093910"
import { cardsUI } from "./cardsui.js?v=20261130093910"
import { PostFX, PRESETS, defaultPreset } from "./postfx.js?v=20261130093910"

const Q = new URLSearchParams(location.search)
const CFG = window.ROOM_CONFIG || {}                       // config.js (optional): { roomUrl, supabaseUrl, supabaseKey }
const PHONE = matchMedia("(pointer: coarse)").matches
// public room (no personal photos); phones get the light copy (images ≤ 1024 px) — the full one needs ~590 MB of
// graphics memory and phone browsers give up (black screen)
const ROOM_URL = Q.get("glb") || CFG.roomUrl || (PHONE ? "room_mobile.glb?v=20261130093910" : "room.glb?v=20261130093910")
const EYE = 1.55, BOUNDS = { x: [0.2, 2.9], z: [0.2, 3.16] }   // the real room: 3.10 x 3.36 m (same limits as the Mac app)
const $ = (s) => document.querySelector(s)

// ---------------------------------------------------------------- start screen (lobby.js) → the room
// sound on/off for everything (every module makes its own AudioContext: keep a list, suspend them all)
const audioCtxs = []; let soundOn = localStorage.ir_sound !== "0"
{ const AC = window.AudioContext || window.webkitAudioContext
  if (AC) window.AudioContext = class extends AC { constructor(...a) { super(...a); audioCtxs.push(this); if (!soundOn) this.suspend() } } }
// phones only let sound start right after a tap: every tap / key wakes every sound engine (coaster, Ludo, ghost, …)
const unlockAudio = () => { if (soundOn) for (const c of audioCtxs) if (c.state !== "running") c.resume().catch(() => {}) }
for (const ev of ["pointerdown", "touchend", "keydown"]) addEventListener(ev, unlockAudio, { capture: true, passive: true })
if (Q.get("name") && Q.get("room")) queueMicrotask(() => enter({ name: Q.get("name"), room: canonCode(Q.get("room")), kind: Q.get("kind") || "tiger", colour: COLOURS[0], created: false }))
else lobby().then(enter)
function enter(p) { goLandscape(); $("#join").remove(); checkRotate(); start({ id: makeId(), name: p.name, colour: p.colour, kind: p.kind }, p.room, p.created) }

// ---------------------------------------------------------------- scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
renderer.setPixelRatio(Math.min(devicePixelRatio, localStorage.ir_hq === "0" ? 1 : 2)); renderer.setSize(innerWidth, innerHeight)   // phones too: crisp (owner: 1.25 looked low quality)
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2
document.body.prepend(renderer.domElement)
// if the phone's browser still runs out of graphics memory, say so instead of a silent black screen
renderer.domElement.addEventListener("webglcontextlost", (e) => {
  e.preventDefault()
  if (!Q.has("lite")) { const u = new URL(location.href); u.searchParams.set("lite", "1"); location.replace(u.href); return }   // try once in light mode
  const l = document.querySelector("#loading"); l.innerHTML = "Your phone ran out of graphics memory.<br><u>Tap to reload</u>"; l.style.pointerEvents = "auto"; l.onclick = () => location.reload()
})
addEventListener("error", (e) => { const l = document.querySelector("#loading"); if (l && !l.textContent) l.textContent = "Something went wrong: " + (e.message || "error") })
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6b9eeb)
// Lighting copied from the Mac app (RoomScene.daylight + skyLight), so the web room looks the same: the same CC0 sky
// (Poly Haven kloofendal_48d_partly_cloudy_puresky) for soft light and reflections, a sun in through the sliding door and
// three soft daylight fills, in the Mac's proportions (5200 : 650 : 1100 : 600). Baked walls / ceiling / carpet are
// shown exactly as rendered in Blender and are not lit again.
const pmrem = new THREE.PMREMGenerator(renderer)
new RGBELoader().load("sky_1k.hdr?v=20261130093910", (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose() })
scene.environmentIntensity = 1.1
const LUX = 1.6 / 5200
const sunLights = []
// real-time soft sun shadows (HIGHEND_PLAN phase 1) on High / Ultra: the sun through the sliding door; every live-lit
// object casts, live-lit surfaces (carpet, desk, bed, mats, boards) receive; baked walls keep their Blender shadows
function applyShadows(preset) {
  const on = preset === "high" || preset === "ultra", sun = sunLights[0]; if (!sun) return
  renderer.shadowMap.enabled = on; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  sun.castShadow = on
  if (on) { const c = sun.shadow.camera; c.left = -2.6; c.right = 2.6; c.top = 2.6; c.bottom = -2.6; c.near = 0.5; c.far = 12; c.updateProjectionMatrix()
    sun.shadow.mapSize.set(preset === "ultra" ? 4096 : 2048, preset === "ultra" ? 4096 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3
    sun.target.position.set(1.55, 0.4, 1.7); sun.position.set(1.55 + 5.6, 4.6, 1.7 - 1.0); sun.shadow.map?.dispose(); sun.shadow.map = null }
  const RECV = /Floor|Carpet|DeskTop|Desk|Duvet|Mattress|Blanket|Bedside|Pillow|Cushion|Mat$|Board/
  for (const r of [room, ludo?.root, cards?.root, coaster?.coinRoot].filter(Boolean)) r.traverse((o) => { if (!o.isMesh) return
    let lm = false, path = ""; for (let p = o; p; p = p.parent) { if (p.name.startsWith("LM_")) lm = true; path = "/" + p.name + path }
    const mats = Array.isArray(o.material) ? o.material : [o.material], basic = mats.every((m) => m?.isMeshBasicMaterial)
    o.castShadow = on && !lm && !/Outside|Pane|Glass|Ceil|Shade/.test(path) && !mats.some((m) => m?.transparent)
    o.receiveShadow = on && !basic && (RECV.test(path) || r !== room) })
  for (const o of others.values()) o.orb?.group?.traverse((x) => { if (x.isMesh) x.castShadow = on })
  renderer.shadowMap.needsUpdate = true
}
function dl(lux, col, from, to) { const l = new THREE.DirectionalLight(col, lux * LUX); l.position.set(...from); l.target.position.set(...to); scene.add(l, l.target); sunLights.push(l); l.userData.base = l.intensity; return l }
dl(5200, 0xffefd9, [7.0, 4.2, 0.6], [1.4, 0, 1.6])          // sun, in through the sliding door
dl(650, 0xf7faff, [4, 2.5, 5], [1.5, 1, 0])                  // fill
dl(1100, 0xffffff, [2.2, 5, 3], [1.6, 0, 1])                 // daylight bouncing round the room
dl(600, 0xffffff, [1, 2, 3], [6.5, 1.2, 3.5])                // bounce off the sunlit floor
const camera = new THREE.PerspectiveCamera(+(localStorage.ir_fov || 60), innerWidth / innerHeight, 0.004, 60); camera.rotation.order = "YXZ"
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); fx?.resize() })
let fx = null
const ACCENTS = { saffron: ["#F9A23A", "#E8532A"], ocean: ["#4FB3FF", "#2F5FA8"], jade: ["#46D19A", "#1F8A5C"], violet: ["#B98CFF", "#7A4CD6"], rose: ["#FF8FB8", "#D2457E"] }
function applyAccent() { const a = ACCENTS[localStorage.ir_accent] || ACCENTS.saffron; const r = document.documentElement.style
  r.setProperty("--acc", a[0]); r.setProperty("--g1", a[0]); r.setProperty("--g2", a[1]) }
applyAccent()

const shared = { closet: false, lights: true }        // lights ON = the room as it normally looks
let closetParts = [], ceilingLamps = []

function prepareRoom(root, extra = false) {
  // like the Mac app: the static clock frame and the stupa mesh (painted into the wall lightmap) are hidden; the coaster
  // only appears once someone pulls PLAY (the lever stays)
  root.traverse((o) => {
    if (/^(WallClockText|MuralStupa)/.test(o.name) || /^CoasterChunk_\d+$/.test(o.name) || o.name === "CoasterCar") o.visible = false   // the coaster appears when built (coaster.js)
  })
  root.traverse((o) => {
    if (!o.isMesh) return
    let lm = false, path = ""; for (let p = o; p; p = p.parent) { if (p.name.startsWith("LM_")) lm = true; path = "/" + p.name + path }
    const tune = (fn) => { const arr = Array.isArray(o.material) ? o.material : [o.material]; const out = arr.map((m) => { const c = m.clone(); fn(c); return c }); o.material = Array.isArray(o.material) ? out : out[0] }
    const maxAni = PHONE ? 4 : renderer.capabilities.getMaxAnisotropy()                     // sharp at a distance + at glancing angles
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ["map", "normalMap", "roughnessMap"]) if (m?.[k]) m[k].anisotropy = maxAni
    if (Q.has("lite")) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ["map", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"]) {
      const t = m?.[k], im = t?.image; if (!im || !im.width || Math.max(im.width, im.height) <= 1024 || t.userData.small) continue
      const sc = 1024 / Math.max(im.width, im.height), c = document.createElement("canvas"); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc)
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); t.image = c; t.userData.small = true; t.needsUpdate = true
    }
    // phones: skip the fine surface-relief maps (about half the graphics memory, barely visible on a small screen)
    if (PHONE) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.normalMap) { m.normalMap.dispose(); m.normalMap = null; m.needsUpdate = true }
    // printed / inlaid details that sit on a surface (keyboard legends, logos, LEDs, stitching strips) always win over it
    if (/(Legends|Logo|LED|Strip|Stitch|Print|Label|Engrav)$/i.test(o.name.replace(/[._]\d+$/, ""))) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -6 }
    // Blender exports a white "sheen" on leather / cloth that the Mac's USD never shows (black leather went silver): off
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && "sheen" in m && m.sheen > 0) { m.sheen = 0; m.needsUpdate = true }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.clearcoat > 0) m.clearcoat *= 0.4      // gloss as subtle as on the Mac
    // no mirror-glare at low angles (owner: the desk went white from afar): non-metal surfaces keep a soft sheen only
    if (!lm) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.isMeshStandardMaterial && !m.transparent && m.metalness < 0.5) {
      m.roughness = Math.max(m.roughness, 0.5); if ("specularIntensity" in m) m.specularIntensity = Math.min(m.specularIntensity ?? 1, 0.35)
      if (/desk_acacia|Desk/i.test(m.name + path) && !m.userData.deskTuned) { m.userData.deskTuned = true; m.clearcoat = 0; m.roughness = Math.max(m.roughness, 0.62); m.color.multiplyScalar(0.8) } }
    if (/Shade/.test(path) && !lm) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.color && /ShadeFabric/.test(m.name)) m.color.multiplyScalar(0.95)   // blinds: light grey as on the Mac
    if (!lm && o.material?.isMeshStandardMaterial) {
      // the Mac's touch-ups: cloth never shines (and is a touch darker), painted joinery is satin, the ceiling glows softly
      if (/Duvet|SleepPillow|StripeCushion|CushionYarn|Blanket|Mattress|Fabric|HandleTab|Garland_marigold|Strap|LumbarCushion|SeatCushion|BackCushion|ArmPad|DuvetHem|Floor|Carpet|Mat|NotebookPages|NotebookRibbon|Notebook/.test(path))
        tune((m) => { m.roughness = 1; m.metalness = 0; if (!/Frame|Floor/.test(path)) m.color.multiplyScalar(0.84); if ("specularIntensity" in m) m.specularIntensity = 0; if ("clearcoat" in m) m.clearcoat = 0 })
      else if (/^(Door|Closet|Skirting|Architrave|Jamb|Switch)/.test(o.name) || /\/(Door|Closet|Skirting|Architrave|Jamb|Switch)/.test(path)) {
        if (!/^(SD|SlideDoor)/.test(o.name)) tune((m) => { const hsl = {}; m.color.getHSL(hsl); if (hsl.l >= 0.15) { m.metalness = 0; m.roughness = 0.62; if ("clearcoat" in m) m.clearcoat = 0 } })
      } else if (/\/Ceiling(\/|$)/.test(path)) tune((m) => { m.color.setRGB(0.93, 0.91, 0.88); m.roughness = 0.95; m.emissive.setRGB(0.93, 0.9, 0.86); m.emissiveIntensity = 0.55 })
      else if (/^(CeilDownlight|SmokeAlarm)/.test(o.name)) { const w = /^SmokeAlarmVents/.test(o.name) ? 0.62 : /^SmokeAlarmLED/.test(o.name) ? 0.5 : /^CeilDownlightLens/.test(o.name) ? 0.86 : 0.92
        o.material = new THREE.MeshBasicMaterial({ color: /^SmokeAlarmLED/.test(o.name) ? 0xbf1f1a : new THREE.Color(w, w, w), toneMapped: false }) }
      else if (/PhotoFrames/.test(path) && /Photo$/.test(o.name) && o.material.map) o.material = new THREE.MeshBasicMaterial({ map: o.material.map, color: new THREE.Color(0.93, 0.93, 0.93), toneMapped: false })
    }
    const m = o.material
    if (lm && m.map) {                                            // baked Cycles lighting: show the texture exactly as rendered
      // as baked, like the Mac; a touch below pure white (owner: walls too bright), and drawn a hair BEHIND anything mounted
      // on them (window frames, skirting, switch, frames) so those edges never flicker against the wall
      o.material = new THREE.MeshBasicMaterial({ map: m.map, color: new THREE.Color(0.92, 0.92, 0.92), toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })
    } else if ((/Pane/.test(o.name) && !/Panel/.test(o.name)) || /Glass$/.test(o.name)) {  // window + sliding-door glass
      o.material = new THREE.MeshBasicMaterial({ color: 0xe6edf2, transparent: true, opacity: /PhotoFrames/.test(path) ? 0.02 : 0.035, depthWrite: false, toneMapped: false })   // clear glass, no sky-glare film
    } else if (/Outside/.test(o.name) && m.map) {
      o.material = new THREE.MeshBasicMaterial({ map: m.map, toneMapped: false })
    }
  })
  if (extra) return
  // the left closet leaf slides open like in the Mac app (its floor groove stays)
  root.traverse((o) => { if (o.name.startsWith("ClosetLeft") && !o.name.includes("Groove") && !closetPartsHasAncestor(o)) closetParts.push({ o, x: o.position.x }) })

}
function closetPartsHasAncestor(o) { for (let p = o.parent; p; p = p.parent) if (p.name.startsWith("ClosetLeft")) return true; return false }

// Photos people put into the room from inside the game (owner 29 Nov 2026): click a photo frame or the window view →
// "Change photo" → pick a picture. It is stored privately under the room code (Supabase function room-media) and
// shown to everyone in the room; the public room shows painted demo pictures until then.
const SLOTS = { frame1: "FrameBottomPhoto", frame2: "FrameLeftPhoto", frame3: "FrameRightPhoto", frame4: "FrameTopPhoto", outside: "OutsidePano", side: "OutsideSide", monitor: "MonitorScreen", phone: "iPhoneDisplay" }
const MEDIA = CFG.mediaFunction || (CFG.supabaseUrl && CFG.supabaseUrl + "/functions/v1/room-media")
let roomCode = ""
function slotOf(o) { for (let p = o; p; p = p.parent) for (const [k, n] of Object.entries(SLOTS)) if (p.name === n) return k; return null }
function slotMeshes(slot) { const out = []; room?.getObjectByName(SLOTS[slot])?.traverse((m) => m.isMesh && out.push(m)); return out }
const mediaOrig = {}, mediaCustom = new Set()
async function applyMedia(slot, url) {
  const tex = await new THREE.TextureLoader().loadAsync(url); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  mediaCustom.add(slot)
  if (screens[slot]) { screens[slot].tex = tex; screens[slot].dirty = true; return }
  const ms = slotMeshes(slot); mediaOrig[slot] ||= ms.map((m) => m.material)
  for (const m of ms) { m.material = m.material.clone(); m.material.map = tex; m.material.needsUpdate = true }
}
function resetMediaLocal(slot) {
  mediaCustom.delete(slot)
  if (screens[slot]) { screens[slot].tex = screens[slot].defTex; screens[slot].dirty = true; return }
  const o = mediaOrig[slot]; if (o) slotMeshes(slot).forEach((m, i) => m.material = o[i] || m.material)
}
async function loadMedia() {
  if (!MEDIA) return
  const r = await fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "list" }) })
  const j = await r.json().catch(() => ({}))
  wallLayout = j.layout && typeof j.layout === "object" ? j.layout : {}
  for (const [slot, url] of Object.entries(j.media || {})) { if (/^wall/.test(slot)) { if (wallLayout[slot]) hangPicture(slot, url, wallLayout[slot]) } else applyMedia(slot, url) }
}
// ---------------------------------------------------------------- pictures hung anywhere on the walls (owner 29 Nov)
let wallLayout = {}, placing = null; const wallPics = {}
async function hangPicture(slot, url, L) {
  const tex = await new THREE.TextureLoader().loadAsync(url); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  const old = wallPics[slot]; if (old) old.group.removeFromParent()
  const w = L.w || 0.42, h = w * tex.image.height / tex.image.width, f = 0.022, d = 0.016
  const g = new THREE.Group(); g.name = "WallPic_" + slot
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })); pic.position.z = d / 2 + 0.0005; g.add(pic)
  const oak = new THREE.MeshStandardMaterial({ color: 0xc89a5e, roughness: 0.6 })
  for (const [x, y, bw, bh] of [[0, h / 2 + f / 2, w + 2 * f, f], [0, -h / 2 - f / 2, w + 2 * f, f], [-w / 2 - f / 2, 0, f, h], [w / 2 + f / 2, 0, f, h]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), oak); b.position.set(x, y, 0); g.add(b) }
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.6), new THREE.MeshStandardMaterial({ color: 0x3a2a18 })); back.position.z = -d * 0.2; g.add(back)
  const p = new THREE.Vector3(...L.p), n = new THREE.Vector3(...L.n); g.position.copy(p).addScaledVector(n, d / 2 + 0.002); g.lookAt(g.position.clone().add(n))
  ;(room || scene).add(g); wallPics[slot] = { group: g, url, L }; darkDirty = true
}
function takeDown(slot) { const w = wallPics[slot]; if (w) w.group.removeFromParent(); delete wallPics[slot]; delete wallLayout[slot] }
function saveLayout() { fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "layout", layout: wallLayout }) }).catch(() => {}) }
function wallSlotOf(o) { for (let p = o; p; p = p.parent) if (p.name?.startsWith("WallPic_")) return p.name.slice(8); return null }
function startPlacing(slot, url) {
  placing = { slot, url }; $("#placeBar")?.remove()
  const b = document.createElement("div"); b.id = "placeBar"; b.className = "row"
  b.innerHTML = `<span style="padding:0 6px;font-weight:600">Tap a wall to hang your picture</span><button class="btn sm" id="pcancel">Cancel</button>`
  b.style.cssText = "position:fixed;z-index:9;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));align-items:center;padding:8px 8px 8px 14px;border-radius:18px;background:rgba(18,20,26,.85);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.14);margin:0;gap:10px"
  document.body.appendChild(b); b.querySelector("#pcancel").onclick = (e) => { e.stopPropagation(); placing = null; b.remove(); fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "delete", slot }) }).catch(() => {}) }
}
function placeAt(hit) {
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : null
  let isWall = false; for (let o = hit.object; o; o = o.parent) if (/^(LM_)?(Front|Back|Left|Right)Wall/.test(o.name)) isWall = true
  if (!n || Math.abs(n.y) > 0.35 || !isWall) { toast("Tap a bare wall — pictures hang on walls"); return }
  n.y = 0; n.normalize()
  const p = hit.point.clone(); p.y = Math.max(0.5, Math.min(2.0, p.y))
  const { slot, url } = placing; placing = null; $("#placeBar")?.remove()
  const L = { p: p.toArray().map((v) => +v.toFixed(3)), n: n.toArray().map((v) => +v.toFixed(3)), w: 0.42 }
  wallLayout[slot] = L; hangPicture(slot, url, L); saveLayout(); net?.send("act", { what: "wallpic", slot, url, L }); toast("Hung on the wall — everyone in the room can see it")
}
function offerWallPic(slot, x, y) {
  $("#wallMenu")?.remove()
  const c = document.createElement("div"); c.id = "wallMenu"; c.className = "row"; c.innerHTML = `<button class="btn sm primary" data-a="ch">Change</button><button class="btn sm" data-a="rm">Take it down</button>`
  c.style.cssText = `position:fixed;z-index:9;left:${Math.min(innerWidth - 240, x)}px;top:${Math.max(60, y - 60)}px;padding:6px;border-radius:14px;background:rgba(18,20,26,.85);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.14);margin:0`
  document.body.appendChild(c); clampToView(c); setTimeout(() => c.remove(), 4500)
  c.onclick = (e) => { e.stopPropagation(); const a = e.target.dataset.a; c.remove()
    if (a === "ch") { pickSlot = slot; picker.click() }
    if (a === "rm") { takeDown(slot); saveLayout(); fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "delete", slot }) }).catch(() => {}); net?.send("act", { what: "wallpic", slot, remove: true }); toast("Taken down") } }
}
// fit the chosen picture to the shape of the frame / window it goes into (cover-crop), at most 2048 px, as WebP
// any photo → something we can draw: normal images directly; iPhone HEIC / HEIF converted to JPEG on the device
// (Safari reads HEIC itself; elsewhere the converter loads only when a HEIC is picked)
const isHeic = (f) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name || "")
async function decodePicture(file) {
  try { return await createImageBitmap(file) } catch {}
  try { const u = URL.createObjectURL(file), im = new Image(); im.src = u; await im.decode(); URL.revokeObjectURL(u); return im } catch {}
  if (isHeic(file)) {
    toast("Converting your iPhone photo…")
    const { default: heic2any } = await import("https://cdn.jsdelivr.net/npm/heic2any@0.0.4/+esm")
    let out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 }); if (Array.isArray(out)) out = out[0]
    return await createImageBitmap(out)
  }
  throw new Error("That file isn't a photo we can read — try a JPG, PNG or HEIC")
}
async function fitPicture(file, slot) {
  const img = await decodePicture(file)
  const cur = /^wall/.test(slot) ? null : slotMeshes(slot)[0]?.material?.map?.image
  const aspect = cur && cur.width ? cur.width / cur.height : img.width / img.height
  let w = Math.min(2048, img.width), h = Math.round(w / aspect); if (h > 2048) { h = 2048; w = Math.round(h * aspect) }
  const c = document.createElement("canvas"); c.width = w; c.height = h
  const s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s
  c.getContext("2d").drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  return await new Promise((res) => c.toBlob(res, "image/webp", 0.86))
}
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*,.heic,.heif" }); picker.style.display = "none"; document.body.appendChild(picker)
let pickSlot = null
picker.onchange = async () => {
  const file = picker.files[0]; picker.value = ""; if (!file || !pickSlot) return
  const slot = pickSlot; toast("Uploading your photo…")
  try {
    const fd = new FormData(); fd.append("code", roomCode); fd.append("slot", slot); fd.append("file", await fitPicture(file, slot), "photo.webp")
    const r = await fetch(MEDIA, { method: "POST", body: fd }); const j = await r.json()
    if (!r.ok) throw new Error(j.error || "Upload failed")
    if (/^wall/.test(slot)) { if (wallPics[slot]) { hangPicture(slot, j.url, wallLayout[slot]); net?.send("act", { what: "wallpic", slot, url: j.url, L: wallLayout[slot] }); toast("Picture changed") } else startPlacing(slot, j.url); return }
    await applyMedia(slot, j.url); net?.send("act", { what: "media", slot, url: j.url }); toast("Photo changed for everyone in the room")
  } catch (e) { toast(e.message) }
}
function offerPhoto(slot, x, y) {
  let b = $("#photoBtn")
  if (!b) { b = document.createElement("button"); b.id = "photoBtn"; document.body.appendChild(b)
    b.style.cssText = "position:fixed;z-index:6;padding:9px 14px;border:0;border-radius:20px;background:rgba(20,22,28,0.82);color:#fff;font:600 13px/1 system-ui;backdrop-filter:blur(8px);box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer" }
  b.textContent = slot.startsWith("frame") ? "Change photo" : slot === "monitor" || slot === "phone" ? "Change wallpaper" : "Change the view outside"
  b.style.left = (x + 12) + "px"; b.style.top = (y - 44) + "px"; b.style.display = "block"; clampToView(b)
  b.onclick = (e) => { e.stopPropagation(); b.style.display = "none"; pickSlot = slot; picker.click() }
  clearTimeout(offerPhoto.t); offerPhoto.t = setTimeout(() => b.style.display = "none", 4000)
}

// the loading screen (HIGHEND_PLAN phase 3): your character turning, a progress ring, the room code, rotating tips
function loadingScreen() {
  const TIPS = ["Tap the closet door twice… if you dare", "Pull the brass lever on the desk for games", "Turn the fan off to land on any surface",
    "Two fingers twist the room on a phone", "Hang your own photos — Photos → Hang a picture", "Tilt your phone to steer the roller coaster",
    "The aarati lever is on the shrine shelf", "Drag the bead chain to pull the blinds", "Spin the chair — just tap it"]
  const el = document.createElement("div"); el.id = "loadScreen"
  el.innerHTML = `<div class="ls-in"><div class="ls-stage"><canvas></canvas><svg class="ls-ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" class="bg"/><circle cx="60" cy="60" r="54" class="fg"/></svg></div>
    <div class="ls-pct">0%</div><div class="ls-code">${esc(roomCode || "")}</div><div class="ls-tip"></div></div>`
  document.body.appendChild(el)
  let pv = null; import("./lobby.js").then(({ Preview }) => { pv = new Preview(el.querySelector("canvas")); pv.show(me.kind, me.colour, me.name) }).catch(() => {})
  let ti = Math.floor(Math.random() * TIPS.length); const tip = el.querySelector(".ls-tip"), showTip = () => { tip.style.opacity = 0; setTimeout(() => { tip.textContent = TIPS[ti++ % TIPS.length]; tip.style.opacity = 1 }, 250) }
  showTip(); const tt = setInterval(showTip, 3500), fg = el.querySelector(".fg"), C = 2 * Math.PI * 54; fg.style.strokeDasharray = C; fg.style.strokeDashoffset = C
  let shown = 0
  return {
    progress(f) { shown = Math.max(shown, f * 0.95); fg.style.strokeDashoffset = C * (1 - shown); el.querySelector(".ls-pct").textContent = Math.round(shown * 100) + "%" },
    done() { fg.style.strokeDashoffset = 0; el.querySelector(".ls-pct").textContent = "100%"; clearInterval(tt)
      setTimeout(() => { el.classList.add("out"); setTimeout(() => { pv?.dispose(); el.remove() }, 600) }, 350) },
    fail(m) { clearInterval(tt); tip.textContent = "Couldn't load the room: " + m + " — tap to retry"; el.onclick = () => location.reload() },
  }
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])) }
async function load(code) {
  const url = ROOM_URL
  const LS = loadingScreen()
  const draco = new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/")
  new GLTFLoader().setDRACOLoader(draco).load(url, (g) => {
    scene.add(g.scene); prepareRoom(g.scene); room = g.scene; LS.done()
    fixCoplanar(g.scene)
    fx = new PostFX(renderer, scene, camera); fx.set(Q.get("gfx") || defaultPreset(PHONE)); window.__fx = fx
    setTimeout(() => applyShadows(fx.preset), 1500)                       // after the games have built their pieces
    { const meshes = []; g.scene.traverse((m) => m.isMesh && meshes.push(m))                // speed up hit tests, a few at a time
      const step = () => { for (const m of meshes.splice(0, 60)) try { m.geometry.computeBoundsTree() } catch {} if (meshes.length) setTimeout(step, 0) }; step() }
    setupScreens(g.scene); scene.add(wallClock); shades = new Shades({ room: g.scene, scene, net }); if (pendingShades) shades.load(pendingShades); window.__shades = shades; chair = new Chair({ room: g.scene, net }); window.__chair = chair
    cards = new CardTable({ scene, room: g.scene, camera, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui }); window.__cards = cards;
    if (Q.has("autocards")) setInterval(() => { const q = (x) => document.querySelector(x)                // review: play my seat by itself
      const b = q('#cardCtl .bid[data-bid="3"]') || q('#cardCtl .colb') || q('#cardCtl [data-call]') || q('#cardCtl [data-draw]') || q('#cardCtl [data-pass]') || q('#cardHand .hc.ok'); if (b) b.click() }, 700)
    for (const [i, step] of (Q.get("cards") || "").split(",").filter(Boolean).entries())       // review: ?cards=callbreak,sit0,begin
      setTimeout(() => step === "callbreak" || step === "jhatpat" ? cards.start(step) : step === "begin" ? cards.begin() : step.startsWith("sit") ? cards.sit(+step.slice(3)) : step === "nofill" ? cards.setSetting("fill", false) : step.startsWith("r") ? cards.setSetting("rounds", +step.slice(1)) : 0, 1500 + i * 2000)
    if (Q.get("screens")) setTimeout(() => { wakeScreen("monitor"); wakeScreen("phone") }, 2500)
    ludo = new Ludo({ scene, room, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui }); window.__ludo = ludo
    coaster = new Coaster({ scene, room, camera, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui }); window.__coaster = coaster
    aarti = new Aarti({ scene, room, camera, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui }); window.__aarti = aarti
    ghost = new Ghost({ scene, room, camera, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui, hooks: {
      setCloset: (open, amt) => { setCloset(open); closetAmt = amt ?? (open ? 1 : 0); net?.send("act", { what: "closet", open }) },
      smoke: (on) => { smokeOn = on } } }); window.__ghost = ghost; window.__room = room; window.__THREE = THREE; if (Q.get("ghost")) { setTimeout(() => { ghost.toggleArm(); ghost.closetClick() }, 4000); setTimeout(() => ghost.closetClick(), 5500) } if (Q.get("aarti")) setTimeout(() => aarti.enter({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch }), 3000)
    for (const [i, step] of (Q.get("coaster") || "").split(",").filter(Boolean).entries())  // review: ?coaster=build,,,,ride,go
      setTimeout(function go() { if (!coaster.ready || (step === "ride" && coaster.phase !== "ready") || (step === "go" && !coaster.riding)) return setTimeout(go, 300)
        step === "build" ? coaster.build() : step === "ride" ? coaster.enterRide({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch, fan }) : step === "go" ? (coaster.keys.up = true) : 0 }, 2000 + i * 2500)
    for (const [i, step] of (Q.get("ludo") || "").split(",").filter(Boolean).entries())       // review: ?ludo=start,sit0,begin
      setTimeout(() => step === "start" ? ludo.start() : step === "begin" ? ludo.begin() : step.startsWith("sit") ? ludo.sit(+step.slice(3)) : 0, 1500 + i * 2500)
    if (Q.get("fan") === "off") setTimeout(() => setFan(false), 300)
    loadMedia()
  }, (p) => { if (p.total) LS.progress(p.loaded / p.total) },
  (e) => LS.fail(e.message))
}
// flicker-proofing (owner: "keyboard flicker — find the same everywhere"): any thin part that lies within a millimetre of a
// bigger surface (door / closet panels, switch rocker, iPhone glass + logo, stitching, cable clips, socket, lens rims,
// decals…) is drawn on top of it, so the two never fight. Runs once per room load; ~1 ms per 100 meshes.
function fixCoplanar(root) {
  root.updateMatrixWorld(true); const ms = [], done = new Set()
  root.traverse((m) => { if (m.isMesh && m.visible) { const b = new THREE.Box3().setFromObject(m); if (!b.isEmpty()) ms.push({ m, b, s: b.getSize(new THREE.Vector3()) }) } })
  for (const a of ms) {
    const lm = (() => { for (let p = a.m; p; p = p.parent) if (p.name.startsWith("LM_")) return true; return false })(); if (lm) continue
    for (const k of ["x", "y", "z"]) { if (a.s[k] >= 0.004 || done.has(a.m)) continue
      for (const b of ms) { if (b === a || b.s[k] <= a.s[k]) continue
        const o = ["x", "y", "z"].filter((q) => q !== k)
        if (!o.every((q) => a.b.min[q] < b.b.max[q] - 0.001 && a.b.max[q] > b.b.min[q] + 0.001)) continue
        const near = Math.min(Math.abs(a.b.min[k] - b.b.max[k]), Math.abs(a.b.max[k] - b.b.min[k]), Math.abs(a.b.min[k] - b.b.min[k]), Math.abs(a.b.max[k] - b.b.max[k]))
        if (near < 0.0012) { done.add(a.m); break } } } }
  for (const m of done) { const arr = Array.isArray(m.material) ? m.material : [m.material]
    const out = arr.map((x) => { if (!x || x.transparent) return x; const c = x.clone(); c.polygonOffset = true; c.polygonOffsetFactor = -1.5; c.polygonOffsetUnits = -4; return c })
    m.material = Array.isArray(m.material) ? out : out[0] }
  return done.size
}
let room = null
if (Q.get("at")) { const [x, z, yw, pt, y] = Q.get("at").split(",").map(Number); queueMicrotask(() => { eye.x = x; eye.z = z; setView(yw, isNaN(pt) ? pitch : pt); if (!isNaN(y)) eye.y = y }) }

// ---------------------------------------------------------------- moving (owner 29 Nov: smooth and effortless everywhere)
// computer: WASD / arrows, drag to look, scroll / two-finger swipe glides, click any surface to glide there, double-click
//   = back to the start, F fan, Space/E up, Q/C down, I flips the scroll direction
// phone (landscape): left thumb anywhere on the left side = a joystick right where it lands; right thumb drags to look;
//   tap any surface to glide there (fan off: land on it); ▲ ▼ rise / sink; the fan button lands / takes off
const TOUCH = matchMedia("(pointer: coarse)").matches
const eye = new THREE.Vector3(2.7, EYE, 0.35); let yaw = Math.PI * 0.85, pitch = -0.05, lookYaw = yaw, lookPitch = pitch
function setView(y, p) { yaw = lookYaw = y; pitch = lookPitch = p }
const vel = new THREE.Vector3(); let glide = null
const typing = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || "")
const keys = new Set()
addEventListener("keydown", (e) => { if (aarti?.active && !typing()) { if (e.key === "Escape") aarti.leave(); e.preventDefault(); return }
  if (coaster?.riding && !typing()) { if (coaster.key(e, true)) e.preventDefault(); return } if (!typing()) { keys.add(e.key.toLowerCase()); glide = null; if (e.key === " ") e.preventDefault() } })
addEventListener("keyup", (e) => { if (coaster?.riding) coaster.key(e, false); keys.delete(e.key.toLowerCase()) })
addEventListener("blur", () => keys.clear())
const canvas = renderer.domElement, pointers = new Map(); let drag = null
// two fingers (owner 29 Nov): twist = turn the room round you, slide together = look around, pinch = glide in / out.
// A second finger that lands soon after the first (before either has really moved) makes both a two-finger gesture.
let duo = null
function duoState() { const [a, b] = [...pointers.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) } }
const shadeRay = new THREE.Raycaster()
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId)
  if (shades && !coaster?.riding && !aarti?.active && pointers.size === 0) {              // a blind's bead chain / bottom bar
    shadeRay.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera)
    const near = room ? shadeRay.intersectObject(room, true)[0]?.distance : undefined, sh = shades.hit(shadeRay, near)
    if (sh) { pointers.set(e.pointerId, { role: "shade", x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 }); shades.dragStart(sh, e.clientY); return }
    const ch = chair?.ready && room ? shadeRay.intersectObject(room, true)[0] : null
    if (ch && chair.owns(ch.object)) { pointers.set(e.pointerId, { role: "chair", x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 }); chair.dragStart(e.clientX); return }
  }
  const first = [...pointers.values()][0]
  if (TOUCH && pointers.size === 1 && (performance.now() - first.t0 < 350 || first.moved < 12)) {
    if (first.role === "stick") hideStick()
    first.role = "duo"; pointers.set(e.pointerId, { role: "duo", x: e.clientX, y: e.clientY, t0: performance.now(), moved: 99 }); first.moved = 99
    duo = duoState(); glide = null; return
  }
  const role = TOUCH && e.clientX < innerWidth * 0.42 && ![...pointers.values()].some((p) => p.role === "stick") ? "stick" : "look"
  pointers.set(e.pointerId, { role, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 })
  if (role === "stick") showStick(e.clientX, e.clientY)
})
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId); if (!p) return
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy)
  if (p.role === "shade") { shades?.dragMove(e.clientY); return }
  if (p.role === "chair") { chair?.dragMove(e.clientX); return }
  if (p.role === "duo") {
    if (pointers.size < 2 || !duo) return
    const now = duoState(), k = 3.4 / Math.max(innerWidth, innerHeight)
    let da = now.ang - duo.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI
    lookYaw += da                                                          // twist turns the room with your fingers
    lookYaw -= (now.cx - duo.cx) * k; lookPitch = Math.max(-1.35, Math.min(1.35, lookPitch - (now.cy - duo.cy) * k))
    wheelF += (now.d - duo.d) * 0.006                                      // pinch out = glide forward
    duo = now; drag = p; return
  }
  if (p.role === "stick") return moveStick(p)
  if (p.moved < 4) return                                                  // a tap is not a look
  if (coaster?.riding) { coaster.look(dx, dy); return }
  const k = TOUCH ? 3.4 / Math.max(innerWidth, innerHeight) : 0.0042
  lookYaw -= dx * k; lookPitch = Math.max(-1.35, Math.min(1.35, lookPitch - dy * k)); drag = p; glide = null
})
function endPointer(e) {
  const p = pointers.get(e.pointerId); if (!p) return; pointers.delete(e.pointerId)
  if (p.role === "shade") { shades?.dragEnd(); return }
  if (p.role === "chair") { chair?.dragEnd(p.moved); return }
  if (p.role === "duo") { duo = null; for (const q of pointers.values()) if (q.role === "duo") { q.role = "look"; q.moved = 99 } if (!pointers.size) drag = null; return }
  if (p.role === "stick") hideStick()
  if (p.moved < 10 && performance.now() - p.t0 >= 1500 && room) {                 // long press on the closet = arm the ghost (phones)
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera)
    for (let o = ray.intersectObject(room, true)[0]?.object; o; o = o.parent) if (/^Closet(Left|Right)/.test(o.name)) { ghost?.toggleArm(); break }
  }
  if (p.moved < 10 && performance.now() - p.t0 < 400) click(e)
  if (![...pointers.values()].some((q) => q.role === "look")) drag = null
}
canvas.addEventListener("pointerup", endPointer); canvas.addEventListener("pointercancel", endPointer)
// the floating joystick: rests bottom-left, jumps to wherever the left thumb lands
const stickEl = $("#stick"), knob = stickEl.querySelector("i"); let stick = null
function showStick(x, y) { stick = { cx: x, cy: y, x: 0, y: 0 }; Object.assign(stickEl.style, { left: x - 55 + "px", top: y - 55 + "px", bottom: "auto", opacity: 1 }) }
function moveStick(p) {
  let x = (p.x - stick.cx) / 48, y = (p.y - stick.cy) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
  const m = Math.hypot(x, y), dz = 0.12, sc = m < dz ? 0 : (m - dz) / (1 - dz) / m
  stick.x = x * sc; stick.y = y * sc; knob.style.transform = `translate(${x * 35}px, ${y * 35}px)`; glide = null
}
function hideStick() { stick = null; knob.style.transform = ""; Object.assign(stickEl.style, { left: "26px", top: "auto", bottom: "26px", opacity: "" }) }

// Flying and landing (owner 29 Nov 2026): fan on = fly anywhere (Space/E up, Q/C down); fan off (F) = drop and land on
// whatever is below — carpet, bed, desk, sill — gliding over that surface; no climbing onto taller things without the fan.
let fan = true, vy = 0
const HEAD = 0.036, CEIL = 2.32, down = new THREE.Raycaster(); down.far = 3; down.firstHitOnly = true
const DOWN = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3()
function groundAt(x, z, fromY) {
  if (!room) return 0
  down.set(from.set(x, fromY, z), DOWN)
  for (const h of down.intersectObject(room, true)) if (visibleChain(h.object)) return h.point.y
  return 0
}
function visibleChain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true }
function setFan(on) { fan = on; vy = 0; toast(on ? "Fan on — flying" : "Fan off — landing"); $("#fanBtn") && ($("#fanBtn").textContent = on ? "Land" : "Fly") }
addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "f" && !e.repeat && !$("#join") && !typing()) setFan(!fan) })
addEventListener("keydown", (e) => { if ((e.key === " " || e.key.toLowerCase() === "r") && !e.repeat && !typing() && ludo?.open && ludo.roll()) { e.preventDefault(); e.stopImmediatePropagation() } }, true)
addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "g" && !e.repeat && !$("#join") && !typing() && !coaster?.riding && !aarti?.active) ghost?.toggleArm() })   // secret: arm the closet ghost
let upHeld = false, downHeld = false, wheelF = 0, wheelS = 0
// wheel forward = move forward. macOS "natural scrolling" flips the wheel and a page can't detect it, so Macs default to
// the flipped sign; I swaps it and the choice is remembered on this device. Scroll glides (no jumps).
let scrollSign = +(localStorage.ir_scroll2 || -1)                      // owner 29 Nov: wheel forward must move forward on his Mac too
addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "i" && !e.repeat && !$("#join") && !typing()) { scrollSign = -scrollSign; localStorage.ir_scroll2 = scrollSign; toast("Scroll direction flipped") } })
canvas.addEventListener("wheel", (e) => {
  e.preventDefault(); if (e.ctrlKey) return                               // pinch: no page zoom
  const k = e.deltaMode === 1 ? 0.25 : 0.008; glide = null
  wheelF += scrollSign * e.deltaY * k; wheelS += e.deltaX * k
}, { passive: false })
const START = { x: 2.7, y: EYE, z: 0.35, yaw: Math.PI * 0.85, pitch: -0.05 }
canvas.addEventListener("dblclick", () => { glideTo(new THREE.Vector3(START.x, START.y, START.z)); setView(yaw, pitch); lookYaw = START.yaw; lookPitch = START.pitch; if (!fan) setFan(true) })
function glideTo(to, land = false) {
  to.x = Math.max(BOUNDS.x[0], Math.min(BOUNDS.x[1], to.x)); to.z = Math.max(BOUNDS.z[0], Math.min(BOUNDS.z[1], to.z))
  to.y = Math.max(HEAD + 0.01, Math.min(CEIL - 0.1, to.y))
  const d = eye.distanceTo(to); glide = { a: eye.clone(), b: to, t: 0, len: Math.min(1.6, 0.35 + d * 0.45), land }; vel.set(0, 0, 0); vy = 0
}
const hoverRay = new THREE.Raycaster(); hoverRay.firstHitOnly = true; let hoverT = 0
canvas.addEventListener("pointermove", (e) => {
  if (TOUCH || drag || !room || performance.now() - hoverT < 80) return; hoverT = performance.now()
  hoverRay.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera)
  const h = hoverRay.intersectObject(room, true)[0]; let clickable = false
  const lh = ludo?.open && hoverRay.intersectObjects([ludo.die, ...ludo.pawns.flat()], false)[0]
  if (lh && (!h || lh.distance <= h.distance + 0.02)) clickable = true
  if (aarti?.hitLever(hoverRay, h?.distance) || shades?.hit(hoverRay, h?.distance) || (h && chair?.owns(h.object))) clickable = true
  if (placing || (h && wallSlotOf(h.object))) clickable = true
  for (let o = h?.object; o; o = o.parent) if (/^(Closet(Left|Right)|Switch(Plate|Rocker)|CoasterToggle)/.test(o.name) || (MEDIA && slotOf(o))) { clickable = true; break }
  canvas.style.cursor = clickable ? "pointer" : "grab"
})
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tv = new THREE.Vector3()
let nearTick = 0, nearTarget = 0.03; const nearRay = new THREE.Raycaster(); nearRay.firstHitOnly = true; const tmpDir = new THREE.Vector3()
const nearDirs = [[0, 0, -1], [0.5, 0, -0.85], [-0.5, 0, -0.85], [0, 0.5, -0.85], [0, -0.5, -0.85]].map((v) => new THREE.Vector3(...v).normalize())
function walk(dt) {
  // look: light smoothing so drags and swipes feel soft
  const lk = Math.min(1, dt * (TOUCH ? 16 : 22)); yaw += (lookYaw - yaw) * lk; pitch += (lookPitch - pitch) * lk
  let f = 0, s = 0, u = 0
  if (keys.has("w") || keys.has("arrowup")) f += 1; if (keys.has("s") || keys.has("arrowdown")) f -= 1
  if (keys.has("a") || keys.has("arrowleft")) s -= 1; if (keys.has("d") || keys.has("arrowright")) s += 1
  if (keys.has(" ") || keys.has("e") || upHeld) u += 1; if (keys.has("q") || keys.has("c") || downHeld) u -= 1
  if (stick) { f -= stick.y; s += stick.x }
  if (glide) {                                                             // tap / click to go: an eased glide
    glide.t += dt; const q = Math.min(1, glide.t / glide.len), e = q * q * (3 - 2 * q)
    eye.lerpVectors(glide.a, glide.b, e)
    if (q >= 1) { if (glide.land && fan) setFan(false); glide = null }
  } else {
    const max = (fan ? 1.3 : 0.55) * (keys.has("shift") ? 2 : 1)
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)); right.set(Math.cos(yaw), 0, -Math.sin(yaw))
    tv.copy(fwd).multiplyScalar(f * max).addScaledVector(right, s * max); tv.y = fan ? u * 1.0 : 0
    const acc = Math.min(1, dt * (f || s || u ? 7 : 9)); vel.x += (tv.x - vel.x) * acc; vel.z += (tv.z - vel.z) * acc; vel.y += (tv.y - vel.y) * acc
    const wf = wheelF * Math.min(1, dt * 10), ws = wheelS * Math.min(1, dt * 10); wheelF -= wf; wheelS -= ws
    const sc = fan ? 1 : 0.5
    let nx = eye.x + vel.x * dt + (fwd.x * wf + right.x * ws) * sc, nz = eye.z + vel.z * dt + (fwd.z * wf + right.z * ws) * sc
    nx = Math.max(BOUNDS.x[0], Math.min(BOUNDS.x[1], nx)); nz = Math.max(BOUNDS.z[0], Math.min(BOUNDS.z[1], nz))
    if (fan) {
      eye.x = nx; eye.z = nz; eye.y = Math.max(HEAD + 0.03, Math.min(CEIL - 0.1, eye.y + vel.y * dt))
      if (eye.y < 1.8) { const g = groundAt(eye.x, eye.z, eye.y + 0.02); if (eye.y < g + HEAD) eye.y = g + HEAD }   // never sink into furniture
    } else {
      if (nx !== eye.x || nz !== eye.z) { const g = groundAt(nx, nz, eye.y + 0.05); if (g + HEAD <= eye.y + 0.04) { eye.x = nx; eye.z = nz } else vel.set(0, 0, 0) }
      const g = groundAt(eye.x, eye.z, eye.y + 0.05)
      vy -= 4.0 * dt; eye.y += vy * dt                                     // a soft fall (paper is light)
      if (eye.y <= g + HEAD) { eye.y = g + HEAD; vy = 0 }
    }
  }
  camera.position.copy(eye); camera.rotation.set(pitch, yaw, 0)
  // near clipping, adaptive (owner: door seams / edges flickered): as far forward as is safe — the closest surface in
  // front of / below you × 0.35, between 4 mm (landed close-ups) and 12 cm (across the room: thin seams stay steady)
  if (room && ++nearTick % 6 === 0) {
    let d = 9; nearRay.far = 3
    for (const dir of nearDirs) { nearRay.set(camera.position, tmpDir.copy(dir).applyQuaternion(camera.quaternion)); const h = nearRay.intersectObject(room, true)[0]; if (h && h.distance < d) d = h.distance }
    nearRay.set(camera.position, DOWN); const h = nearRay.intersectObject(room, true)[0]; if (h && h.distance < d) d = h.distance
    nearTarget = Math.max(0.004, Math.min(0.12, d * 0.35))
  }
  const near = nearTarget
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix() }
}
function phoneButtons() {                                                 // phones: rise, land / fly, sink
  const wrap = document.createElement("div"); wrap.id = "flyBtns"
  wrap.style.cssText = "position:fixed;right:calc(20px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));display:none;flex-direction:column;gap:10px;z-index:5;touch-action:none"
  const mk = (id, label) => { const b = document.createElement("button"); b.id = id; b.textContent = label
    b.style.cssText = "width:58px;height:58px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(20,22,28,.45);color:#fff;font:600 14px system-ui;backdrop-filter:blur(8px);-webkit-user-select:none;user-select:none;touch-action:none"; wrap.appendChild(b); return b }
  const up = mk("upBtn", "▲"), fanB = mk("fanBtn", "Land"), dn = mk("downBtn", "▼")
  const hold = (b, set) => { b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); set(true); glide = null }; b.onpointerup = b.onpointercancel = () => set(false) }
  hold(up, (v) => upHeld = v); hold(dn, (v) => downHeld = v)
  fanB.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); setFan(!fan) }
  document.body.appendChild(wrap)
  if (TOUCH) wrap.style.display = "flex"
}
phoneButtons()
// phones play in landscape: on Android the room goes full screen and locks sideways; iPhones get a gentle "turn your
// phone" card while held upright (iOS doesn't let pages lock rotation)
function goLandscape() {
  if (!TOUCH) return
  const el = document.documentElement
  ;(el.requestFullscreen?.() || Promise.reject()).then(() => screen.orientation?.lock?.("landscape")).catch(() => {})
}
// iPhone in Safari: pages can't hide the browser bars, but from the Home Screen the room runs full screen like an app
const IOS = /iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
const STANDALONE = navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches
if (IOS && !STANDALONE && $("#fsTip")) $("#fsTip").style.display = "block"
const rotateCard = document.createElement("div"); rotateCard.id = "rotate"
rotateCard.innerHTML = '<div style="font-size:46px;transform:rotate(90deg);margin-bottom:14px">📱</div>Turn your phone sideways<br><span style="opacity:.6;font-size:13px">the room plays in landscape</span>'
rotateCard.style.cssText = "position:fixed;inset:0;z-index:20;display:none;place-items:center;align-content:center;text-align:center;background:#0d0f12;color:#f3f1ec;font:600 17px/1.5 system-ui"
document.body.appendChild(rotateCard)
function checkRotate() { rotateCard.style.display = TOUCH && innerHeight > innerWidth && !$("#join") ? "grid" : "none" }
addEventListener("resize", checkRotate); addEventListener("orientationchange", () => setTimeout(checkRotate, 200))

// ---------------------------------------------------------------- clicking things (shared with everyone)
const ray = new THREE.Raycaster()
function click(e) {
  if (!room) return
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera)
  if (aarti?.active || ghost?.phase) return                                // at the shrine / mid-scare: clicks do nothing (the switch is dead)
  const hit = ray.intersectObject(room, true)[0], near = hit?.distance         // nothing acts through a wall: only the nearest thing counts
  if (aarti?.hitLever(ray, near)) { playGame("aarti"); return }
  if (ludo?.click(ray, near)) return
  if (!hit) return
  net?.send("act", { what: "beam", to: hit.point.toArray() })
  if (placing) { placeAt(hit); return }
  const ws = wallSlotOf(hit.object); if (ws) { offerWallPic(ws, e.clientX, e.clientY); return }
  const slot = slotOf(hit.object)
  if (slot && screens[slot]) { wakeScreen(slot); net?.send("act", { what: "screen", slot }); if (MEDIA) offerPhoto(slot, e.clientX, e.clientY); return }
  if (slot && MEDIA) { offerPhoto(slot, e.clientX, e.clientY); return }
  for (let o = hit.object; o; o = o.parent) if (o.name.startsWith("CoasterToggle")) { lever(e.clientX, e.clientY); return }
  for (let o = hit.object; o; o = o.parent) {
    if ((o.name.startsWith("ClosetLeft") || o.name.startsWith("ClosetRight")) && ghost?.closetClick()) return
    if (o.name.startsWith("ClosetLeft") || o.name.startsWith("ClosetRight")) { setCloset(!shared.closet, me.name); net?.send("act", { what: "closet", open: shared.closet }); return }
    if (o.name.startsWith("SwitchPlate") || o.name.startsWith("SwitchRocker")) { setLights(!shared.lights, me.name); net?.send("act", { what: "lights", on: shared.lights }); return }
  }
  // nothing to press: glide there. A floor / desk / bed (facing up) = come down close to it (fan off: land on it);
  // a wall = stop a little in front of it.
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0)
  if (n.y > 0.6) glideTo(hit.point.clone().add(new THREE.Vector3(0, fan ? 0.28 : HEAD, 0)).addScaledVector(fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)), fan ? -0.25 : 0), false)
  else glideTo(hit.point.clone().addScaledVector(n, 0.35))
}
let closetAmt = 0
function setCloset(open, who) { shared.closet = open; closetAmt = open ? 1 : 0; if (who) toast(`${who} ${open ? "opened" : "closed"} the closet`) }
function setLights(on, who) { shared.lights = on; if (who) toast(`${who} switched the lights ${on ? "on" : "off"}`) }
let closetT = 0, lightT = 1
function animateShared(dt) {
  closetT += (closetAmt - closetT) * Math.min(1, dt * 4)
  for (const c of closetParts) c.o.position.x = c.x + 0.56 * closetT
  // the wall switch (owner 29 Nov): ON = the room as it normally looks; OFF = the room goes dark and cold, like the
  // ghost's blackout (no red glow). Shared with everyone. Fades over about half a second.
  const k0 = lightT; lightT += ((shared.lights ? 1 : 0) - lightT) * Math.min(1, dt * 5); if (Math.abs(lightT - (shared.lights ? 1 : 0)) < 0.002) lightT = shared.lights ? 1 : 0
  if (lightT !== k0 || darkDirty) setDarkness(1 - lightT)
}
let darkDirty = true; const darkBase = new Map(), COLD = new THREE.Color(0.07, 0.10, 0.12), WHITE = new THREE.Color(1, 1, 1), tmpC = new THREE.Color()
let skyBase = null, envBase = null
function setDarkness(d) {
  darkDirty = false
  const roots = [room, ludo?.root, coaster?.coinRoot, coaster?.board?.root, ludo?.wall, aarti?.lever, wallClock].filter(Boolean)
  for (const r of roots) r.traverse((o) => { if (!o.isMesh || o.userData.noDark) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m?.color || m.userData?.screenGlow) continue
      if (!darkBase.has(m)) darkBase.set(m, { c: m.color.clone(), e: m.emissiveIntensity })
      const b = darkBase.get(m); m.color.copy(b.c).multiply(tmpC.copy(WHITE).lerp(COLD, d)); if (b.e !== undefined) m.emissiveIntensity = b.e * (1 - d) } })
  skyBase ||= scene.background.clone(); envBase ??= scene.environmentIntensity
  if (!ghost?.saved) { scene.background = skyBase.clone().lerp(new THREE.Color(0x05070a), d); scene.environmentIntensity = envBase * (1 - 0.9 * d) }
  for (const l of sunLights) l.intensity = l.userData.base * (1 - 0.92 * d)
}
// smoke curling out of the closet (the ghost prank)
let smokeOn = false; const puffs = []
const puffTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c) })()
function tickSmoke(dt) {
  if (smokeOn && Math.random() < dt * 30) {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xb8b8b8, transparent: true, opacity: 0, depthWrite: false }))
    p.position.set(0.45 + Math.random() * 0.55, 0.02 + Math.random() * 0.2, -0.1); p.scale.setScalar(0.15); scene.add(p)
    puffs.push({ p, v: new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.03, 0.3 + Math.random() * 0.4), age: 0 })
  }
  for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.age += dt; q.p.position.addScaledVector(q.v, dt); q.v.multiplyScalar(0.985)
    q.p.scale.setScalar(0.15 + q.age * 0.35); q.p.material.opacity = Math.min(q.age / 0.8, 1) * Math.max(0, 1 - (q.age - 1.6) / 1.6) * 0.16
    if (q.age > 3.2) { q.p.removeFromParent(); q.p.material.dispose(); puffs.splice(i, 1) } }
}
// ---------------------------------------------------------------- the MSI monitor + iPhone (port of DeviceScreens.swift)
// tap a screen: it wakes with its wallpaper (fades in) for 15 s, for everyone. A painted wallpaper unless someone in the
// room has put their own ("Change wallpaper", stored privately per room code).
const screens = {}
function paintedWallpaper(w, h, phone) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, phone ? "#1b2a6b" : "#20194a"); gr.addColorStop(0.55, "#b8507a"); gr.addColorStop(1, "#f3a15a"); g.fillStyle = gr; g.fillRect(0, 0, w, h)
  for (const [base, col, amp] of [[0.62, "#3a2350", 0.10], [0.72, "#26173a", 0.08], [0.84, "#160d24", 0.06]]) {
    g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) { const t = x / w; g.lineTo(x, h * (base - amp * (0.6 * Math.sin(t * 9 + base * 20) + 0.4 * Math.sin(t * 23 + base * 7)))) } g.lineTo(w, h); g.closePath(); g.fillStyle = col; g.fill()
  }
  g.fillStyle = "rgba(255,240,220,.85)"; g.beginPath(); g.arc(w * 0.7, h * 0.34, Math.min(w, h) * 0.06, 0, 7); g.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t
}
function setupScreens(root) {
  for (const [slot, name, phone] of [["monitor", "MonitorScreen", false], ["phone", "iPhoneDisplay", true]]) {
    const o = root.getObjectByName(name); if (!o) continue
    const meshes = []; o.traverse((m) => m.isMesh && meshes.push(m))
    screens[slot] = { meshes, off: meshes.map((m) => m.material), get defTex() { return this._def }, _def: null, tex: paintedWallpaper(phone ? 590 : 1920, phone ? 1280 : 1080, phone), level: 0, target: 0, until: 0, dirty: true }; screens[slot]._def = screens[slot].tex
  }
}
function wakeScreen(slot) { const sc = screens[slot]; if (!sc) return; sc.target = 1; sc.until = performance.now() / 1000 + 15 }
function tickScreens(dt) {
  const now = performance.now() / 1000
  for (const sc of Object.values(screens)) {
    if (sc.target > 0 && now > sc.until) sc.target = 0
    const before = sc.level; sc.level += (sc.target - sc.level) * Math.min(1, dt / (sc.target > sc.level ? 0.12 : 0.18)); if (Math.abs(sc.target - sc.level) < 0.003) sc.level = sc.target
    if (sc.level === before && !sc.dirty) continue
    sc.dirty = false
    if (sc.level <= 0.001) { sc.meshes.forEach((m, i) => m.material = sc.off[i]); continue }
    if (!sc.mat || sc.mat.map !== sc.tex) { sc.mat = new THREE.MeshBasicMaterial({ map: sc.tex, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); sc.mat.userData.screenGlow = true }   // always over its cover glass
    sc.mat.color.setScalar(0.92 * sc.level); sc.meshes.forEach((m) => m.material = sc.mat)
  }
}
// ---------------------------------------------------------------- the live hand-written clock above the sliding door
const clockCv = document.createElement("canvas"); clockCv.width = 2048; clockCv.height = 420
const clockTex = new THREE.CanvasTexture(clockCv); clockTex.colorSpace = THREE.SRGBColorSpace
const wallClock = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.332), new THREE.MeshBasicMaterial({ map: clockTex, transparent: true, toneMapped: false }))
wallClock.position.set(3.10 - 0.0016, 2.16, 1.515); wallClock.rotation.y = -Math.PI / 2
let clockLast = ""
function tickClock() {
  const d = new Date(), h = d.getHours() % 12 || 12, mm = String(d.getMinutes()).padStart(2, "0"), ss = String(d.getSeconds()).padStart(2, "0"), ap = d.getHours() < 12 ? "am" : "pm"
  const key = `${h}:${mm}:${ss}`; if (key === clockLast) return; clockLast = key
  const g = clockCv.getContext("2d"), W = clockCv.width, H = clockCv.height; g.clearRect(0, 0, W, H)
  const ink = "#2B2420", sec = "#C9521E"
  g.textBaseline = "alphabetic"; g.font = "400 330px 'Caveat Brush', Caveat, cursive"
  const hm = `${h}:${mm}`, wHM = g.measureText(hm).width
  g.font = "400 150px 'Caveat Brush', Caveat, cursive"; const wS = g.measureText(":" + ss).width
  g.font = "600 120px Caveat, cursive"; const month = d.toLocaleDateString("en-US", { month: "long" }), day = d.toLocaleDateString("en-US", { weekday: "long", day: "numeric" })
  const wD = Math.max(g.measureText(month).width, g.measureText(day).width)
  const total = wHM + 30 + wS + 90 + wD; let x = (W - total) / 2; const y = 330
  g.fillStyle = ink; g.font = "400 330px 'Caveat Brush', Caveat, cursive"; g.fillText(hm, x, y); x += wHM + 30
  g.fillStyle = sec; g.font = "400 150px 'Caveat Brush', Caveat, cursive"; g.fillText(":" + ss, x, y)
  g.fillStyle = "rgba(43,36,32,.65)"; g.font = "400 96px 'Caveat Brush', Caveat, cursive"; g.fillText(ap, x + 20, y - 170); x += wS + 90
  g.fillStyle = ink; g.font = "600 120px Caveat, cursive"; g.fillText(month, x, y - 150); g.fillText(day, x, y - 20)
  g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y + 12); g.quadraticCurveTo(x + wD / 2, y + 26, x + wD, y + 8); g.stroke()
  clockTex.needsUpdate = true
}

let toastTimer; function toast(s) { const t = $("#toast"); t.textContent = s; t.style.opacity = 1; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, 2200) }

// ---------------------------------------------------------------- games: the PLAY lever, the chooser, Ludo's panels
let ludo = null
// every floating card stays fully on screen (owner: the lever's game chooser was cut off) — measured after layout
function clampToView(el, pad = 10) {
  requestAnimationFrame(() => { const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight
    let x = r.left, y = r.top
    if (r.width > W - 2 * pad || r.height > H - 2 * pad) { el.style.maxHeight = (H - 2 * pad) + "px"; el.style.overflowY = "auto" }
    x = Math.max(pad, Math.min(W - pad - Math.min(r.width, W - 2 * pad), x)); y = Math.max(pad + 50, Math.min(H - pad - Math.min(r.height, H - 2 * pad), y))
    if (y + r.height > H - pad) y = Math.max(pad, H - pad - r.height)
    el.style.left = x + "px"; el.style.top = y + "px"; el.style.right = "auto"; el.style.bottom = "auto"; el.style.transform = "none" })
}
function card(html) { const d = document.createElement("div"); d.style.cssText = "position:fixed;z-index:7;padding:16px 18px;border-radius:16px;background:rgba(18,20,26,.86);backdrop-filter:blur(14px);box-shadow:0 14px 40px rgba(0,0,0,.45);color:#f3f1ec;font:14px/1.45 system-ui"; d.innerHTML = html; document.body.appendChild(d); return d }
let coaster = null, aarti = null, ghost = null, shades = null, pendingShades = null, chair = null, cards = null
function lever(x, y) {
  if (ludo?.open) { shell?.open("ludo"); return }
  if (coaster?.busy) { if (coaster.rider) toast(`${coaster.rider === me.id ? "You are" : nameOf(coaster.rider) + " is"} riding — wait till the ride ends`); else { coaster.unbuild(); toast("The coaster packs away") } return }
  $("#chooser")?.remove()
  if (shell) { shell.open("play"); return }                                   // the same panel as the top bar: never cut off
  const c = card(`<div style="font-weight:700;margin-bottom:10px">What shall we play?</div>
    <button data-g="ludo" style="display:block;width:220px;margin:6px 0;padding:11px;border:0;border-radius:10px;background:#f3f1ec;color:#111;font:600 14px system-ui;cursor:pointer">🎲 Ludo — everyone together</button>
    <button data-g="coaster" style="display:block;width:220px;margin:6px 0;padding:11px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:transparent;color:#f3f1ec;font:600 14px system-ui;cursor:pointer">🎢 Roller coaster</button>
    <button data-g="callbreak" style="display:block;width:220px;margin:6px 0;padding:11px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:transparent;color:#f3f1ec;font:600 14px system-ui;cursor:pointer">♠ Call Break — on the bed</button>
    <button data-g="jhatpat" style="display:block;width:220px;margin:6px 0;padding:11px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:transparent;color:#f3f1ec;font:600 14px system-ui;cursor:pointer">🃏 Jhatpat — on the bed</button>`)
  c.id = "chooser"; c.style.left = (x + 14) + "px"; c.style.top = (y - 130) + "px"; clampToView(c)
  c.onclick = (e) => { const g = e.target.dataset?.g; if (!g) return; c.remove(); playGame(g) }
  setTimeout(() => addEventListener("pointerdown", function off(e) { if (!c.contains(e.target)) { c.remove(); removeEventListener("pointerdown", off) } }), 0)
}
function playGame(g) {
  if (g === "callbreak" || g === "jhatpat") {
    if (!cards) return
    if (cards.open) { if (cards.game !== g) return toast(`${CARD_GAMES[cards.game].title} is on the bed — end it first (the cards button in the top bar)`); if (cards.mySeat >= 0) cards.ui.cardsToSeat(cards.seatPose(cards.mySeat)); else { cards.ui.cardsPanel(cards); goToCards() } return }
    cards.start(g); goToCards(); return
  }
  if (g === "aarti") { if (coaster?.riding) return toast("Get off the coaster first"); aarti?.enter({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch }); return }
  if (g === "ludo") { if (ludo?.open) { glideTo(new THREE.Vector3(2.5, 1.05, 1.77)); return } if (coaster?.busy) return toast("Pack the coaster away first (pull the lever)"); ludo?.start(); glideTo(new THREE.Vector3(2.45, 1.05, 1.77)); lookYaw = -Math.PI / 2; lookPitch = -0.6; return }
  if (g === "coaster") { if (ludo?.open) return toast("Quit Ludo first"); if (coaster?.built) { glideTo(new THREE.Vector3(2.3, 1.2, 1.4)); return toast("The coaster is built — tap Let's ride") } coaster?.build(); glideTo(new THREE.Vector3(1.6, 1.4, 1.2)); lookYaw = -2.1; lookPitch = -0.35 }
}
function goToCards() { const p = cards.C.clone().add(new THREE.Vector3(0, 0.5, -0.55)); if (!fan) setFan(true); glideTo(p); const d = cards.C.clone().sub(p); lookYaw = Math.atan2(-d.x, -d.z); lookPitch = Math.asin(d.y / d.length()) }
const cui = cardsUI({ camera, toast, touch: TOUCH, me: () => me, eyeNow: () => eye,
  goToSeat: (pose) => { if (coaster?.riding || aarti?.active) return; if (!fan) setFan(true); glideTo(pose.p.clone()); const d = pose.target.clone().sub(pose.p); lookYaw = Math.atan2(-d.x, -d.z); lookPitch = Math.asin(d.y / d.length()) } })
const ui = {
  ...cui, noHelp: Q.has("nohelp"),
  asset(name) { return name },                                               // publish.sh adds version tags
  rideButton(p) {
    let b = $("#rideBtn")
    if (!p) { if (b) b.style.display = "none"; return }
    if (!b) { b = document.createElement("button"); b.id = "rideBtn"; b.innerHTML = icon("coaster", 20) + " Let's ride<br><span style='font-weight:500;font-size:11px;opacity:.75'>" + (TOUCH ? "tilt to lean · hold to go" : "hold ↑ to go · Space to hop") + "</span>"
      b.style.cssText = "position:fixed;z-index:6;transform:translate(-50%,-100%);padding:10px 16px;border:0;border-radius:16px;background:linear-gradient(135deg,#F98C1E,#E8532A);color:#fff;font:700 15px/1.25 system-ui;box-shadow:0 8px 26px rgba(232,83,42,.45);cursor:pointer"
      b.onclick = (e) => { e.stopPropagation(); if (TOUCH && localStorage.ir_rideGuide) askMotion(); coaster?.enterRide({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch, fan }) }; document.body.appendChild(b) }
    const v = p.clone().project(camera), off = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1
    b.style.display = off ? "none" : "block"; b.style.left = (v.x + 1) / 2 * innerWidth + "px"; b.style.top = (1 - v.y) / 2 * innerHeight + "px"
  },
  ride(on, c) {
    for (const id of ["#stick", "#flyBtns", "#status"]) { const el = $(id); if (el) el.style.visibility = on ? "hidden" : "" }
    shell?.hide(on)
    let h = $("#rideHud"); if (!h) { h = document.createElement("div"); h.id = "rideHud"; h.style.cssText = "position:fixed;z-index:6;left:calc(14px + env(safe-area-inset-left));top:calc(10px + env(safe-area-inset-top));padding:8px 12px;border-radius:12px;background:rgba(0,0,0,.45);color:#fff;font:600 13px system-ui;pointer-events:none"; document.body.appendChild(h) }
    let sc = $("#coinScore"); if (!sc) { sc = document.createElement("div"); sc.id = "coinScore"; sc.style.cssText = "position:fixed;z-index:6;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);padding:8px 16px;border-radius:20px;background:rgba(20,22,28,.6);backdrop-filter:blur(8px);color:#FFD69E;font:800 16px system-ui;pointer-events:none;transition:transform .15s"; document.body.appendChild(sc) }
    h.style.display = sc.style.display = on ? "block" : "none"; if (on) ui.coinScore(0, 0, c.coins.length)
    if (on) ui.warmToasts()
    rideControls(on, c)
    if (!on) { const sv = c.saved; if (sv) { eye.copy(sv.eye); setView(sv.yaw, sv.pitch) } camera.fov = 60; camera.near = 0.03; camera.updateProjectionMatrix() }
  },
  exitRide() { coaster?.leaveRide() },
  // a floating HTML card that stays over a spot in the room (hidden when behind you or far away)
  floatCard(id, html, p, onClick, maxDist = 3.2) {
    let b = document.getElementById(id)
    if (!p) { if (b) b.style.display = "none"; return }
    if (!b) { b = document.createElement("button"); b.id = id; b.innerHTML = html; b.onclick = (e) => { e.stopPropagation(); onClick() }
      b.style.cssText = "position:fixed;z-index:6;transform:translate(-50%,-100%);padding:" + (TOUCH ? "6px 10px" : "9px 14px") + ";border:0;border-radius:14px;color:#fff;font:700 " + (TOUCH ? 11 : 14) + "px/1.25 system-ui;cursor:pointer"; document.body.appendChild(b) }
    const v = p.clone().project(camera), off = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 || camera.position.distanceTo(p) > maxDist
    b.style.display = off ? "none" : "block"; b.style.left = (v.x + 1) / 2 * innerWidth + "px"; b.style.top = (1 - v.y) / 2 * innerHeight + "px"; return b
  },
  aartiButton(p) {
    const b = ui.floatCard("aartiBtn", icon("diya", 20) + " Do aarati<br><span style='font-weight:500;font-size:11px;opacity:.8'>light the lamp · music</span>", p, () => aarti?.enter({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch }))
    if (b) b.style.background = "linear-gradient(135deg,#E8A33A,#C9521E)", b.style.boxShadow = "0 8px 24px rgba(201,82,30,.45)"
  },
  aarti(on, a) {
    for (const id of ["#stick", "#flyBtns"]) { const el = $(id); if (el) el.style.visibility = on ? "hidden" : "" }
    shell?.hide(on); $("#aartiCtl")?.remove(); if (!on) return
    const c = document.createElement("div"); c.className = "row"; c.innerHTML = `<button class="btn primary" data-a="music">${icon("music", 18)} Aarati music</button><button class="btn" data-a="back">${icon("close", 18)} Back to the room${TOUCH ? "" : " (Esc)"}</button>`
    document.body.appendChild(c); c.id = "aartiCtl"; c.style.cssText = "position:fixed;z-index:7;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));padding:8px;border-radius:18px;background:rgba(18,20,26,.7);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.12);margin:0"
    c.onclick = (e) => { const x = e.target.closest("button")?.dataset.a; if (x === "music") a.toggleMusic(); if (x === "back") a.leave() }
  },
  rollButton(show, colour = "#3BAA55") {
    let b = $("#rollBtn")
    if (!b) { b = document.createElement("button"); b.id = "rollBtn"; b.innerHTML = icon("dice", 26) + "<br>ROLL"
      b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); ludo?.roll() }; document.body.appendChild(b) }
    b.style.cssText = `position:fixed;z-index:7;${TOUCH ? "right:calc(96px + env(safe-area-inset-right));bottom:calc(24px + env(safe-area-inset-bottom))" : "left:50%;bottom:28px;transform:translateX(-50%)"};width:${TOUCH ? 84 : 96}px;height:${TOUCH ? 84 : 96}px;border-radius:50%;border:3px solid rgba(255,255,255,.85);background:${colour};color:#fff;font:900 ${TOUCH ? 15 : 17}px/1.15 system-ui;box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 6px ${colour}55;cursor:pointer;touch-action:none;animation:rollPulse 1.2s ease-in-out infinite;display:${show ? "block" : "none"}`
    if (!$("#rollPulseCss")) { const st = document.createElement("style"); st.id = "rollPulseCss"; st.textContent = "@keyframes rollPulse{0%,100%{box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 4px rgba(255,255,255,.25)}50%{box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 12px rgba(255,255,255,.05)}}"; document.head.appendChild(st) }
  },
  goToSeat({ p, target }) {
    if (coaster?.riding || aarti?.active) return
    if (!fan) setFan(true)
    glideTo(p.clone()); const d = target.clone().sub(p)
    lookYaw = Math.atan2(-d.x, -d.z); lookPitch = Math.asin(d.y / d.length())
    toast("Your turn — roll!")
  },
  aartiMusic(playing) { const b = document.querySelector('#aartiCtl [data-a="music"]'); if (b) b.innerHTML = playing ? icon("pause", 18) + " Pause music" : icon("music", 18) + " Aarati music" },
  aartiDone(saved) { eye.copy(saved.eye); setView(saved.yaw, saved.pitch) },
  rideHud(st, kmh) {
    const h = $("#rideHud"); if (!h) return
    const keysTxt = TOUCH ? "" : " · ↑ go · ← → lean · Space hop · ↓ brake (hold = reverse) · Esc"
    const txt = st.stopped ? `Stopped${keysTxt}` : st.reversing && st.v < -0.002 ? `Reverse ${kmh} km/h` : st.brake > 0.05 ? `Braking ${kmh} km/h` : `${kmh} km/h${keysTxt}`
    if (txt !== h.textContent) h.textContent = txt
  },
  coinScore(score, taken, total) { const sc = $("#coinScore"); if (!sc) return; sc.textContent = `रु ${score.toLocaleString()}  ·  ${taken}/${total} coins`; sc.style.transform = "translateX(-50%) scale(1.12)"; setTimeout(() => sc.style.transform = "translateX(-50%)", 150) },
  // +रु pop-ups: a small reusable pool, animated with transform + opacity only (no layout) — catching a coin must not
  // hitch the ride (the old pop-up re-laid-out the page and loaded its font on the first coin: a 70–150 ms stutter)
  coinToast(text, col, big) {
    const pool = ui._toasts ||= Array.from({ length: 6 }, () => { const t = document.createElement("div")
      t.style.cssText = "position:fixed;z-index:7;left:50%;top:50%;font:900 20px system-ui;text-shadow:0 2px 10px rgba(0,0,0,.6);pointer-events:none;opacity:0;will-change:transform,opacity;white-space:nowrap"
      document.body.appendChild(t); return t })
    const t = pool[(ui._ti = ((ui._ti || 0) + 1) % pool.length)]
    t.textContent = text; t.style.color = col; t.style.fontSize = big ? "26px" : "20px"
    t.getAnimations().forEach((a) => a.cancel())
    t.animate([{ transform: `translate(-50%, ${big ? -10 : 0}vh)`, opacity: 1 }, { transform: `translate(-50%, ${big ? -16 : -8}vh)`, opacity: 0 }], { duration: 850, easing: "ease-out", fill: "forwards" })
  },
  warmToasts() { ui.coinToast("+रु 100", "transparent"); ui.coinToast("COMBO ×2", "transparent", true) },

  lapCard(score, taken, total, best, record, onName) {
    $("#lapCard")?.remove()
    const c = card(`<div style="font-weight:800;font-size:18px">${record ? "New record! 🎉" : "Lap complete"}</div>
      <div style="margin:6px 0 10px;opacity:.85">रु ${score.toLocaleString()} · ${taken} of ${total} coins${record ? "" : ` · best रु ${best.toLocaleString()}`}</div>
      ${record ? `<input id="recName" maxlength="18" placeholder="your name for the wall" style="width:100%;box-sizing:border-box;padding:9px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.3);color:#fff;font:15px system-ui;-webkit-user-select:text;user-select:text">` : ""}
      <div style="display:flex;gap:8px;margin-top:10px">${record ? `<button data-a="save" style="flex:1;padding:9px;border:0;border-radius:9px;background:#F98C1E;color:#fff;font:700 14px system-ui">Write it</button>` : ""}
      <button data-a="again" style="flex:1;padding:9px;border:0;border-radius:9px;background:#f3f1ec;color:#111;font:700 14px system-ui">${record ? "Skip" : "OK"}</button></div>`)
    c.id = "lapCard"; c.style.left = "50%"; c.style.top = "50%"; c.style.transform = "translate(-50%,-50%)"; c.style.width = "280px"
    c.style.zIndex = 14; const pad = $("#rideTouch"); if (pad) pad.style.pointerEvents = "none"      // the ride pedal must not cover the name box
    c.addEventListener("pointerdown", (e) => e.stopPropagation())
    if (record) setTimeout(() => $("#recName")?.focus(), 50)
    const done = (save) => { onName(save ? ($("#recName")?.value || "").trim() : ""); c.remove(); const p2 = $("#rideTouch"); if (p2) p2.style.pointerEvents = "" }
    c.onclick = (e) => { const a = e.target.dataset?.a; if (a) done(a === "save") }
    $("#recName")?.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") done(true) })
  },
  banner(html) {
    let b = $("#banner"); if (!b) { b = card(""); b.id = "banner"; b.style.cssText += ";left:50%;top:calc(44px + env(safe-area-inset-top));transform:translateX(-50%);padding:9px 16px;border-radius:22px;font-size:14px;pointer-events:none" }   // below the hint line
    b.innerHTML = html; b.style.display = html ? "block" : "none"
  },
  ludoPanel(l) {
    $("#ludoPanel")?.remove(); if (!l) return
    const mine = l.seats.findIndex((x) => x?.id === me.id)
    const rows = LUDO_COLOURS.map((c, s) => { const o = l.seats[s]
      return `<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="width:12px;height:12px;border-radius:3px;background:${LUDO_STAIN[s]}"></span><span style="width:60px">${c}</span>
        <span style="flex:1;opacity:.85">${o ? o.name + (o.id === me.id ? " (you)" : "") : "Computer"}</span>
        ${!o && mine < 0 ? `<button data-s="${s}" style="padding:6px 10px;border:0;border-radius:8px;background:#f3f1ec;color:#111;font:600 12px system-ui;cursor:pointer">Sit here</button>` : ""}
        ${o?.id === me.id ? `<button data-s="-1" style="padding:6px 10px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:transparent;color:#fff;font:600 12px system-ui;cursor:pointer">Leave</button>` : ""}</div>` }).join("")
    const p = card(`<div style="font-weight:700;margin-bottom:6px">Ludo — pick your colour</div><div style="opacity:.7;font-size:12px;margin-bottom:6px">Colours nobody takes are played by the computer. ${l.isHost() ? "" : `${nameOf(l.host)} starts the game.`}</div>${rows}
      ${l.isHost() ? `<button data-go="1" style="margin-top:10px;width:100%;padding:11px;border:0;border-radius:10px;background:#3BAA55;color:#fff;font:700 14px system-ui;cursor:pointer">Start the game</button>` : ""}`)
    p.id = "ludoPanel"; p.style.right = "18px"; p.style.top = "60px"; p.style.width = "min(300px, calc(100vw - 36px))"; p.style.maxHeight = "calc(100dvh - 76px)"; p.style.overflowY = "auto"
    p.onclick = (e) => { const d = e.target.dataset || {}; if (d.s !== undefined) l.sit(+d.s); if (d.go) l.begin() }
  },
}

// ---------------------------------------------------------------- coaster on a phone (owner 29 Nov: buttons were awful)
// tilt the phone like a steering wheel to lean · touch and hold anywhere = go · swipe up = hop · two fingers = brake
// (keep holding: roll back) · ✕ = off. First ride shows a guide; its "Let's go" asks iPhones for motion permission.
let tiltOn = false, tiltZero = null, tiltSeen = 0, tiltSm = 0
function tiltAngle(e) {
  const a = (screen.orientation?.angle ?? window.orientation ?? 0) % 360
  if (a === 90) return e.beta; if (a === 270 || a === -90) return -e.beta; return e.gamma          // landscape: rolling the phone = beta
}
addEventListener("deviceorientation", (e) => {
  if (e.beta == null || !coaster?.riding) return
  tiltSeen = performance.now(); const t = tiltAngle(e); if (tiltZero == null) tiltZero = t
  let d = t - tiltZero; if (d > 180) d -= 360; if (d < -180) d += 360
  const dz = 5, full = 22, m = Math.abs(d) < dz ? 0 : Math.sign(d) * Math.min(1, (Math.abs(d) - dz) / (full - dz))
  if (!tiltOn && TOUCH) { tiltOn = true; document.querySelectorAll("#rideBtns .lean").forEach((b) => b.remove()) }   // tilt arrived: steer by tilting
  tiltSm += (m - tiltSm) * 0.35                                       // sensor noise filtered out
  if (tiltOn) coaster.tilt = Math.sign(tiltSm) * Math.pow(Math.abs(tiltSm), 1.25)
})
async function askMotion() {
  try { if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) return (await DeviceOrientationEvent.requestPermission()) === "granted" } catch { return false }
  return true
}
function rideControls(on, c) {
  $("#rideBtns")?.remove(); $("#rideTouch")?.remove(); $("#rideGuide")?.remove(); coaster && (coaster.tilt = null); tiltOn = false
  if (!on) return
  const w = document.createElement("div"); w.id = "rideBtns"; document.body.appendChild(w)
  const mk = (label, css, down, up) => { const b = document.createElement("button"); b.innerHTML = label
    b.style.cssText = "position:fixed;z-index:9;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:rgba(20,22,28,.5);color:#fff;font:800 14px system-ui;backdrop-filter:blur(8px);touch-action:none;-webkit-user-select:none;user-select:none;" + css
    b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); down() }; b.onpointerup = b.onpointercancel = () => up?.(); w.appendChild(b); return b }
  const K = c.keys
  mk(icon("close", 18), `right:calc(14px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));width:44px;height:44px;font-size:16px`, () => c.leaveRide())
  if (!TOUCH) return
  // the whole screen is the pedal
  const pad = document.createElement("div"); pad.id = "rideTouch"; pad.style.cssText = "position:fixed;inset:0;z-index:8;touch-action:none"; document.body.appendChild(pad)
  const touches = new Map()
  const sync = () => { const n = touches.size; K.down = n >= 2; K.up = n === 1; if (n) $("#rideGuide")?.remove() }
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); touches.set(e.pointerId, { y: e.clientY, t: performance.now(), hop: false }); sync() }
  pad.onpointermove = (e) => { const t = touches.get(e.pointerId); if (t && !t.hop && t.y - e.clientY > 45 && performance.now() - t.t < 400) { t.hop = true; c.hop() } }
  pad.onpointerup = pad.onpointercancel = (e) => { touches.delete(e.pointerId); sync() }
  // tilt steering; if the phone gives no tilt, small lean buttons instead
  tiltZero = null; tiltOn = false; coaster.tilt = null
  setTimeout(() => { if (coaster?.riding && performance.now() - tiltSeen > 1500) { tiltOn = false; coaster.tilt = null
    mk("◀", `left:calc(18px + env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom));width:64px;height:64px`, () => K.left = true, () => K.left = false).classList.add("lean")
    mk("▶", `right:calc(18px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));width:64px;height:64px`, () => K.right = true, () => K.right = false).classList.add("lean")
    toast("Tilt isn't available — use ◀ ▶ to lean") } }, 2500)
  if (!localStorage.ir_rideGuide) rideGuide()
}
function rideGuide() {
  const g = document.createElement("div"); g.id = "rideGuide"
  g.innerHTML = `<div class="sheet" style="opacity:1;transform:none;width:min(440px,88vw)"><h2>How to ride</h2>
    <div class="tiltdemo"><div class="phone"><i></i></div></div>
    <div class="help">
      <div><span class="he">📱</span><b>Tilt</b><span>lean left / right into a coin lane</span></div>
      <div><span class="he">👆</span><b>Hold</b><span>touch anywhere to go · let go to roll</span></div>
      <div><span class="he">⬆️</span><b>Swipe up</b><span>hop for the high coins</span></div>
      <div><span class="he">✌️</span><b>Two fingers</b><span>brake · keep holding to roll back</span></div></div>
    <button class="btn primary wide" id="rgo">Let's go</button></div>`
  g.style.cssText = "position:fixed;inset:0;z-index:12;display:grid;place-items:center;background:rgba(5,6,9,.45)"
  document.body.appendChild(g)
  g.querySelector("#rgo").onclick = async (e) => { e.stopPropagation(); localStorage.ir_rideGuide = "1"; await askMotion(); tiltZero = null; g.remove() }
}

// ---------------------------------------------------------------- multiplayer
let net = null, me = null; const others = new Map()
let shell = null, sayHello = () => {}
const SLOT_LABEL = { frame1: "Photo — bottom", frame2: "Photo — left", frame3: "Photo — right", frame4: "Photo — top", monitor: "Monitor wallpaper", phone: "Phone wallpaper", outside: "View outside", side: "Side window view" }
function thumbOf(slot) {
  let im = wallPics[slot] ? wallPics[slot].group.children[0].material.map?.image : screens[slot] ? screens[slot].tex?.image : slotMeshes(slot)[0]?.material?.map?.image
  if (!im || !(im.width || im.videoWidth)) return null
  const c = document.createElement("canvas"); c.width = 248; c.height = 186; const g = c.getContext("2d"), w = im.width, h = im.height, sc = Math.max(248 / w, 186 / h)
  try { g.drawImage(im, (248 - w * sc) / 2, (186 - h * sc) / 2, w * sc, h * sc) } catch { return null } return c
}
function shellApi(created) {
  return {
    get code() { return roomCode }, created, noHelp: Q.has("nohelp"), touch: TOUCH, canFullscreen: !!document.fullscreenEnabled && !IOS, toast,
    me: () => me,
    players: () => [{ id: me.id, name: me.name, kind: me.kind, colour: me.colour, me: true, fan, riding: !!coaster?.riding, aarti: !!aarti?.active, ludo: !!ludo?.seats?.some((x) => x?.id === me.id) },
      ...[...others.entries()].map(([id, o]) => ({ id, name: o.name || nameOf(id), kind: o.kind, colour: o.colour, ...(o.pose || {}) }))],
    goTo(id) { const o = others.get(id); if (!o?.pose) return toast("Can't find them right now"); const p = new THREE.Vector3(...o.pose.p), d = new THREE.Vector3(-Math.sin(o.pose.yaw), 0, -Math.cos(o.pose.yaw))
      const to = p.clone().addScaledVector(d, 0.5); to.y = p.y + 0.05; if (!fan) setFan(true); glideTo(to); const v = p.clone().sub(to); lookYaw = Math.atan2(-v.x, -v.z); lookPitch = Math.asin(Math.max(-1, Math.min(1, v.y / v.length()))) },
    games: () => ({ callbreak: cards?.open && cards.game === "callbreak" ? "on the bed" : "", jhatpat: cards?.open && cards.game === "jhatpat" ? "on the bed" : "", ludo: ludo?.open ? "on now" : "", coaster: coaster?.rider ? "someone's riding" : coaster?.built ? "built" : "", aarti: aarti?.lit ? "lit" : "" }),
    play: playGame,
    ludoState() { const L = ludo; if (!L?.open) return { open: false }; const seat = L.mySeat, hostHere = L.isHost() || others.has(L.host)
      return { open: true, started: !!L.st, host: L.isHost(), seated: seat >= 0, colour: LUDO_COLOURS[seat], canEnd: L.isHost() || seat >= 0 || !hostHere } },
    ludoEnd() { ludo?.end(ludo.isHost() || others.has(ludo.host)) },
    ludoQuit() { ludo?.quit() },
    cardsState() { const T = cards; if (!T?.open) return { open: false }; const seat = T.mySeat, hostHere = T.isHost() || others.has(T.host)
      return { open: true, game: T.game, title: CARD_GAMES[T.game].title, started: !!T.st, host: T.isHost(), seated: seat >= 0, canEnd: T.isHost() || seat >= 0 || !hostHere } },
    cardsEnd() { cards?.end(cards.isHost() || others.has(cards.host)) }, cardsQuit() { cards?.quit() },
    cardsSeat() { if (cards?.mySeat >= 0) cards.ui.cardsToSeat(cards.seatPose(cards.mySeat)); else { cards?.ui.cardsPanel(cards); goToCards() } },
    cardsRules() { cards && cards.ui.cardsGuide(cards.game) },
    mediaSlots: () => Object.keys(SLOTS).filter((k) => screens[k] || slotMeshes(k).length).map((k) => ({ slot: k, label: SLOT_LABEL[k] || k, custom: mediaCustom.has(k) })),
    thumb: thumbOf,
    changeMedia(slot) { pickSlot = slot; picker.click() },
    addWallPicture() { for (let i = 1; i <= 16; i++) if (!wallPics["wall" + i] && !wallLayout["wall" + i]) { pickSlot = "wall" + i; picker.click(); return } toast("That's plenty of pictures — take one down first") },
    wallPictures: () => Object.keys(wallPics).map((k) => ({ slot: k, label: "Wall picture " + k.slice(4) })),
    takeDownWall(slot) { takeDown(slot); saveLayout(); fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "delete", slot }) }).catch(() => {}); net?.send("act", { what: "wallpic", slot, remove: true }) },
    async resetMedia(slot) {
      try { await fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "delete", slot }) }) } catch {}
      resetMediaLocal(slot); net?.send("act", { what: "media", slot, reset: true }); toast("Back to the original")
    },
    graphics: () => ({ preset: fx?.preset || defaultPreset(PHONE), list: Object.entries(PRESETS).map(([k, v]) => ({ k, label: v.label })) }),
    setGraphics(k) { localStorage.ir_gfx = k; fx?.set(k); applyShadows(k); toast(`Graphics: ${PRESETS[k].label}`) },
    fov: () => +(localStorage.ir_fov || 60), setFov(v) { localStorage.ir_fov = v; camera.fov = v; camera.updateProjectionMatrix() },
    cardSize: () => localStorage.ir_cardsize || "normal", setCardSize(v) { localStorage.ir_cardsize = v; if (cards?.st) cards.ui.cardsHUD(cards) },
    accent: () => localStorage.ir_accent || "saffron", setAccent(a) { localStorage.ir_accent = a; applyAccent() },
    settings: () => ({ sound: soundOn, hq: localStorage.ir_hq !== "0", scrollRev: scrollSign === 1, armed: !!ghost?.armed }),
    toggle(id) {
      if (id === "sound") { soundOn = !soundOn; localStorage.ir_sound = soundOn ? "1" : "0"; audioCtxs.forEach((c) => soundOn ? c.resume() : c.suspend()); return soundOn }
      if (id === "hq") { const on = localStorage.ir_hq === "0"; localStorage.ir_hq = on ? "1" : "0"; renderer.setPixelRatio(Math.min(devicePixelRatio, on ? 2 : 1)); renderer.setSize(innerWidth, innerHeight); return on }
      if (id === "scroll") { scrollSign = -scrollSign; localStorage.ir_scroll2 = scrollSign; return scrollSign === 1 }
    },
    prank() { ghost?.toggleArm(); toast(ghost?.armed ? "🤫 Armed — the next person to open the closet…" : "Prank disarmed") },
    fullscreen: goLandscape,
    leave() { try { net?.send("bye", {}) } catch {} location.href = location.pathname },
    setCharacter(kind, colour) { me.kind = kind; me.colour = colour; localStorage.ir_kind = kind; localStorage.ir_colour = colour; sayHello(); toast("Character changed") },
  }
}
function start(self, code, created = false) {
  me = self; roomCode = code; load(code)
  history.replaceState(null, "", location.pathname + "?room=" + encodeURIComponent(code))     // the address bar = the invite link
  shell = new Shell(shellApi(created)); window.__shell = shell; window.__decode = decodePicture; window.__wall = { startPlacing, hangPicture }; if (Q.get("dark")) setTimeout(() => setLights(false), 3000)
  const supa = CFG.supabaseUrl && CFG.supabaseKey && Q.get("net") !== "local"
  net = new Net({ mode: supa ? "supabase" : "local", room: code, me, url: CFG.supabaseUrl, key: CFG.supabaseKey })
  const hello = sayHello = () => net.send("hello", { name: me.name, colour: me.colour, kind: me.kind, state: { ...shared, shades: shades?.state() } })
  net.on("open", hello)
  net.on("hello", (m) => {
    const isNew = !others.has(m.from); names.set(m.from, m.name)
    const prev = others.get(m.from)
    if (prev && (prev.kind !== m.kind || prev.colour !== m.colour || prev.name !== m.name)) {           // they changed character
      prev.orb.dispose(); prev.orb = new Orb(scene, m); Object.assign(prev, { kind: m.kind, colour: m.colour, name: m.name }); if (prev.name !== m.name) toast(`${m.name} changed character`) }
    if (isNew) { others.set(m.from, { orb: new Orb(scene, m), seen: performance.now(), kind: m.kind, colour: m.colour, name: m.name }); toast(`${m.name} joined`); hello()
      if (ludo?.open && ludo.isHost()) ludo.send("snap", { to: m.from, ...ludo.snapshot() }) }
    if (m.state && isNew && others.size >= 1 && !started) { shared.closet = m.state.closet; closetAmt = m.state.closet ? 1 : 0; shared.lights = m.state.lights !== false; if (shades) shades.load(m.state.shades); else pendingShades = m.state.shades }   // catch up with the room
  })
  net.on("pose", (m) => { const o = others.get(m.from); if (o) { o.pose = m; o.orb.setPose(m.p, m.yaw, m.pitch, !!m.riding || m.fan === false, !!m.riding); o.seen = performance.now() } })
  net.on("act", (m) => {
    const who = others.get(m.from)?.orb ? nameOf(m.from) : null
    if (m.what === "closet") setCloset(m.open, who)
    if (m.what === "lights") setLights(m.on, who)
    if (m.what === "beam") beam(m.from, m.to)
    if (m.what === "ludo") ludo?.onAct(m)
    if (m.what === "aarti") aarti?.onAct(m)
    if (m.what === "ghost") ghost?.onAct(m)
    if (m.what === "shade") shades?.onAct(m)
    if (m.what === "chair") chair?.onAct(m)
    if (m.what === "cards") cards?.onAct(m)
    if (m.what === "screen" && screens[m.slot]) wakeScreen(m.slot)
    if (m.what === "wallpic") { if (m.remove) takeDown(m.slot); else { wallLayout[m.slot] = m.L; hangPicture(m.slot, m.url, m.L); if (who) toast(`${who} hung a picture`) } }
    if (m.what === "coaster") { coaster?.onAct(m); if (m.op === "best") toast(`${nameOf(m.from)} set a coin record: रु ${m.score}`) }
    if (m.what === "media" && m.slot in SLOTS) { if (m.reset) resetMediaLocal(m.slot); else applyMedia(m.slot, m.url); if (who) toast(`${who} ${m.reset ? "reset" : "changed"} a ${m.slot === "monitor" || m.slot === "phone" ? "wallpaper" : "photo"}`) }
  })
  net.on("bye", (m) => drop(m.from))
  setInterval(() => net.send("pose", { p: (coaster?.riding ? camera.position : eye).toArray(), yaw, pitch, riding: !!coaster?.riding, fan, aarti: !!aarti?.active, ludo: !!ludo?.seats?.some((x) => x?.id === me.id) }), 100)
  setInterval(() => { for (const [id, o] of others) if (performance.now() - o.seen > 30000) drop(id) }, 2000)
  setTimeout(() => started = true, 1500)
  status = () => `${code} · ${others.size + 1} here${net.mode === "local" ? " (this computer only)" : ""} · ${fan ? "flying" : "landed"} — ${TOUCH ? "left thumb moves · right thumb looks · two fingers turn / pinch · tap to go there" : "WASD or scroll to move · drag to look · click anywhere to go there · Space/Q up/down · F fan"}`
}
let started = false, status = () => "", riding = false   // riding: true while on the coaster (coaster comes in a later step)
const names = new Map(); function nameOf(id) { return names.get(id) || "Someone" }
function drop(id) { const o = others.get(id); if (!o) return; o.orb.dispose(); others.delete(id); toast(`${nameOf(id)} left`) }
const beams = []
function beam(from, to) {
  const o = others.get(from); if (!o) return
  const g = new THREE.BufferGeometry().setFromPoints([o.orb.group.position.clone(), new THREE.Vector3(...to)])
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: o.orb.light.color, transparent: true, opacity: 0.9 }))
  scene.add(l); beams.push({ l, t: 0 })
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock()
let frAcc = 0, frN = 0, frGood = 0, frBad = 0, prNow = renderer.getPixelRatio()
function adaptResolution(dt) {
  if (fx && (fx.preset === "high" || fx.preset === "ultra")) return             // the chosen preset decides; no auto drop
  frAcc += dt; frN++; if (frAcc < 0.75) return
  const ms = (frAcc / frN) * 1000; frAcc = 0; frN = 0; prNow = renderer.getPixelRatio()
  if (document.hidden) return
  // computers stay sharp (owner: "too low from a distance"): never below 1.5x; only phones trade sharpness for frame rate
  const prMax = Math.min(devicePixelRatio, localStorage.ir_hq === "0" ? 1 : 2), prMin = Math.min(1.5, prMax)   // phones too: 1x on a 2-3x screen looked soft from a distance (owner)
  if (ms > 21 && prNow > prMin) { if (++frBad >= 2) { prNow = Math.max(prMin, +(prNow - 0.25).toFixed(2)); renderer.setPixelRatio(prNow); renderer.setSize(innerWidth, innerHeight); frBad = 0 } frGood = 0 }
  else if (ms < 15 && prNow < prMax && !coaster?.riding) { frBad = 0; if (++frGood >= 6) { prNow = Math.min(prMax, +(prNow + 0.25).toFixed(2)); renderer.setPixelRatio(prNow); renderer.setSize(innerWidth, innerHeight); frGood = 0 } }
  else { frGood = 0; frBad = 0 }
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05)
  adaptResolution(dt)
  const ownC = coaster?.tick(dt), ownA = aarti?.tick(dt), ownG = ghost?.tick(dt); if (!ownC && !ownA && !ownG) walk(dt); animateShared(dt); ludo?.tick(dt); shades?.tick(dt); chair?.tick(dt); cards?.tick(dt); tickSmoke(dt); tickScreens(dt); tickClock()
  for (const o of others.values()) o.orb.update(dt)
  for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t += dt; b.l.material.opacity = 0.9 * (1 - b.t / 0.4); if (b.t > 0.4) { b.l.removeFromParent(); beams.splice(i, 1) } }
  $("#status").textContent = status()
  if (fx) fx.render(); else renderer.render(scene, camera)
})
