// The web room: anyone with a browser (phone, Windows, Mac) walks around the same room and sees the others as glowing orbs.
// Phase 1 (29 Nov 2026): join with a name + room code, walk, see each other, share the closet door and the light switch.
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js"
import { RGBELoader } from "three/addons/loaders/RGBELoader.js"
import { Net, makeId } from "./net.js?v=20261129203025"
import { computeBoundsTree, acceleratedRaycast } from "three-mesh-bvh"
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast   // fast hit tests
import { Orb, COLOURS } from "./orb.js?v=20261129203025"
import { KINDS } from "./crew.js?v=20261129203025"
import { Ludo, LUDO_COLOURS, LUDO_STAIN } from "./ludo.js?v=20261129203025"

const Q = new URLSearchParams(location.search)
const CFG = window.ROOM_CONFIG || {}                       // config.js (optional): { roomUrl, supabaseUrl, supabaseKey }
const PHONE = matchMedia("(pointer: coarse)").matches
// public room (no personal photos); phones get the light copy (images ≤ 1024 px) — the full one needs ~590 MB of
// graphics memory and phone browsers give up (black screen)
const ROOM_URL = Q.get("glb") || CFG.roomUrl || (PHONE ? "room_mobile.glb?v=20261129203025" : "room.glb?v=20261129203025")
const EYE = 1.55, BOUNDS = { x: [0.2, 2.9], z: [0.2, 3.16] }   // the real room: 3.10 x 3.36 m (same limits as the Mac app)
const $ = (s) => document.querySelector(s)

// ---------------------------------------------------------------- join card
const form = $("#join form"), colourRow = $(".colours")
let colour = localStorage.ir_colour || COLOURS[Math.floor(Math.random() * 4)]
COLOURS.forEach((c) => {
  const b = document.createElement("button"); b.type = "button"; b.style.background = c; b.style.color = c
  b.className = c === colour ? "on" : ""; b.onclick = () => { colour = c; colourRow.querySelectorAll("button").forEach((x) => x.className = x === b ? "on" : "") }
  colourRow.appendChild(b)
})
KINDS.forEach((k) => { const o = document.createElement("option"); o.value = k.kind; o.textContent = k.animal; form.kind.appendChild(o) })
form.kind.value = localStorage.ir_kind || KINDS[Math.floor(Math.random() * KINDS.length)].kind
const pickColour = (c) => { colour = c; colourRow.querySelectorAll("button").forEach((x) => x.className = x.dataset.c === c ? "on" : "") }
colourRow.querySelectorAll("button").forEach((b, i) => b.dataset.c = COLOURS[i])
form.kind.onchange = () => pickColour(KINDS.find((k) => k.kind === form.kind.value).hex)
form.name.value = localStorage.ir_name || ""; form.room.value = Q.get("room") || localStorage.ir_room || ""
form.onsubmit = (e) => {
  e.preventDefault()
  const name = form.name.value.trim(), room = form.room.value.trim().toUpperCase()
  const kind = form.kind.value
  localStorage.ir_name = name; localStorage.ir_room = room; localStorage.ir_colour = colour; localStorage.ir_kind = kind
  goLandscape(); $("#join").remove(); checkRotate(); start({ id: makeId(), name, colour, kind }, room)
}

// testing / shared links: ?name=Ram&room=RAM-1 joins straight away; ?at=x,z,yaw places the view
if (Q.get("name") && Q.get("room")) queueMicrotask(() => { form.name.value = Q.get("name"); form.room.value = Q.get("room"); if (Q.get("kind")) form.kind.value = Q.get("kind"); form.requestSubmit() })

// ---------------------------------------------------------------- scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight)   // phones too: crisp (owner: 1.25 looked low quality)
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0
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
new RGBELoader().load("sky_1k.hdr?v=20261129203025", (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose() })
scene.environmentIntensity = 0.5
const LUX = 2.15 / 5200
function dl(lux, col, from, to) { const l = new THREE.DirectionalLight(col, lux * LUX); l.position.set(...from); l.target.position.set(...to); scene.add(l, l.target); return l }
dl(5200, 0xffefd9, [7.0, 4.2, 0.6], [1.4, 0, 1.6])          // sun, in through the sliding door
dl(650, 0xf7faff, [4, 2.5, 5], [1.5, 1, 0])                  // fill
dl(1100, 0xffffff, [2.2, 5, 3], [1.6, 0, 1])                 // daylight bouncing round the room
dl(600, 0xffffff, [1, 2, 3], [6.5, 1.2, 3.5])                // bounce off the sunlit floor
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.004, 60); camera.rotation.order = "YXZ"
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight) })

const shared = { closet: false, lights: false }
let closetParts = [], ceilingLamps = []

function prepareRoom(root, extra = false) {
  // like the Mac app: the static clock frame and the stupa mesh (painted into the wall lightmap) are hidden; the coaster
  // only appears once someone pulls PLAY (the lever stays)
  root.traverse((o) => {
    if (/^(WallClockText|MuralStupa)/.test(o.name) || (/^Coaster/.test(o.name) && !/^CoasterToggle/.test(o.name))) o.visible = false
  })
  root.traverse((o) => {
    if (!o.isMesh) return
    let lm = false, path = ""; for (let p = o; p; p = p.parent) { if (p.name.startsWith("LM_")) lm = true; path = "/" + p.name + path }
    const tune = (fn) => { const arr = Array.isArray(o.material) ? o.material : [o.material]; const out = arr.map((m) => { const c = m.clone(); fn(c); return c }); o.material = Array.isArray(o.material) ? out : out[0] }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.map) m.map.anisotropy = PHONE ? 4 : 8   // sharp at glancing angles
    if (Q.has("lite")) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ["map", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"]) {
      const t = m?.[k], im = t?.image; if (!im || !im.width || Math.max(im.width, im.height) <= 1024 || t.userData.small) continue
      const sc = 1024 / Math.max(im.width, im.height), c = document.createElement("canvas"); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc)
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); t.image = c; t.userData.small = true; t.needsUpdate = true
    }
    // phones: skip the fine surface-relief maps (about half the graphics memory, barely visible on a small screen)
    if (PHONE) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.normalMap) { m.normalMap.dispose(); m.normalMap = null; m.needsUpdate = true }
    // Blender exports a white "sheen" on leather / cloth that the Mac's USD never shows (black leather went silver): off
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && "sheen" in m && m.sheen > 0) { m.sheen = 0; m.needsUpdate = true }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.clearcoat > 0) m.clearcoat *= 0.4      // gloss as subtle as on the Mac
    if (/Shade/.test(path) && !lm) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.color && /ShadeFabric/.test(m.name)) m.color.multiplyScalar(1.3)   // blinds: light grey as on the Mac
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
      o.material = new THREE.MeshBasicMaterial({ map: m.map, toneMapped: false })   // as baked, like the Mac (no extra tone curve)
    } else if ((/Pane/.test(o.name) && !/Panel/.test(o.name)) || /Glass$/.test(o.name)) {  // window + sliding-door glass
      o.material = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.02, metalness: 0, transparent: true, opacity: /PhotoFrames/.test(path) ? 0.025 : 0.06, depthWrite: false })   // clear glass (as the Mac)
    } else if (/Outside/.test(o.name) && m.map) {
      o.material = new THREE.MeshBasicMaterial({ map: m.map, toneMapped: false })
    }
  })
  if (extra) return
  // the left closet leaf slides open like in the Mac app (its floor groove stays)
  root.traverse((o) => { if (o.name.startsWith("ClosetLeft") && !o.name.includes("Groove") && !closetPartsHasAncestor(o)) closetParts.push({ o, x: o.position.x }) })
  for (const x of [1.0, 2.1]) { const l = new THREE.PointLight(0xfff3e2, 0, 4.5, 1.6); l.position.set(x, 2.25, 1.68); scene.add(l); ceilingLamps.push(l) }
}
function closetPartsHasAncestor(o) { for (let p = o.parent; p; p = p.parent) if (p.name.startsWith("ClosetLeft")) return true; return false }

// Photos people put into the room from inside the game (owner 29 Nov 2026): click a photo frame or the window view →
// "Change photo" → pick a picture. It is stored privately under the room code (Supabase function room-media) and
// shown to everyone in the room; the public room shows painted demo pictures until then.
const SLOTS = { frame1: "FrameBottomPhoto", frame2: "FrameLeftPhoto", frame3: "FrameRightPhoto", frame4: "FrameTopPhoto", outside: "OutsidePano", side: "OutsideSide" }
const MEDIA = CFG.mediaFunction || (CFG.supabaseUrl && CFG.supabaseUrl + "/functions/v1/room-media")
let roomCode = ""
function slotOf(o) { for (let p = o; p; p = p.parent) for (const [k, n] of Object.entries(SLOTS)) if (p.name === n) return k; return null }
function slotMeshes(slot) { const out = []; room?.getObjectByName(SLOTS[slot])?.traverse((m) => m.isMesh && out.push(m)); return out }
async function applyMedia(slot, url) {
  const tex = await new THREE.TextureLoader().loadAsync(url); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  for (const m of slotMeshes(slot)) { m.material = m.material.clone(); m.material.map = tex; m.material.needsUpdate = true }
}
async function loadMedia() {
  if (!MEDIA) return
  const r = await fetch(MEDIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: roomCode, action: "list" }) })
  const j = await r.json().catch(() => ({}))
  for (const [slot, url] of Object.entries(j.media || {})) applyMedia(slot, url)
}
// fit the chosen picture to the shape of the frame / window it goes into (cover-crop), at most 2048 px, as WebP
async function fitPicture(file, slot) {
  const img = await createImageBitmap(file)
  const cur = slotMeshes(slot)[0]?.material?.map?.image
  const aspect = cur && cur.width ? cur.width / cur.height : img.width / img.height
  let w = Math.min(2048, img.width), h = Math.round(w / aspect); if (h > 2048) { h = 2048; w = Math.round(h * aspect) }
  const c = document.createElement("canvas"); c.width = w; c.height = h
  const s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s
  c.getContext("2d").drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  return await new Promise((res) => c.toBlob(res, "image/webp", 0.86))
}
const picker = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" }); picker.style.display = "none"; document.body.appendChild(picker)
let pickSlot = null
picker.onchange = async () => {
  const file = picker.files[0]; picker.value = ""; if (!file || !pickSlot) return
  const slot = pickSlot; toast("Uploading your photo…")
  try {
    const fd = new FormData(); fd.append("code", roomCode); fd.append("slot", slot); fd.append("file", await fitPicture(file, slot), "photo.webp")
    const r = await fetch(MEDIA, { method: "POST", body: fd }); const j = await r.json()
    if (!r.ok) throw new Error(j.error || "Upload failed")
    await applyMedia(slot, j.url); net?.send("act", { what: "media", slot, url: j.url }); toast("Photo changed for everyone in the room")
  } catch (e) { toast(e.message) }
}
function offerPhoto(slot, x, y) {
  let b = $("#photoBtn")
  if (!b) { b = document.createElement("button"); b.id = "photoBtn"; document.body.appendChild(b)
    b.style.cssText = "position:fixed;z-index:6;padding:9px 14px;border:0;border-radius:20px;background:rgba(20,22,28,0.82);color:#fff;font:600 13px/1 system-ui;backdrop-filter:blur(8px);box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer" }
  b.textContent = slot.startsWith("frame") ? "Change photo" : "Change the view outside"
  b.style.left = Math.min(innerWidth - 200, x + 12) + "px"; b.style.top = Math.max(10, y - 44) + "px"; b.style.display = "block"
  b.onclick = (e) => { e.stopPropagation(); b.style.display = "none"; pickSlot = slot; picker.click() }
  clearTimeout(offerPhoto.t); offerPhoto.t = setTimeout(() => b.style.display = "none", 4000)
}

async function load(code) {
  const url = ROOM_URL
  $("#loading").textContent = "Loading the room…"
  const draco = new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/")
  new GLTFLoader().setDRACOLoader(draco).load(url, (g) => {
    scene.add(g.scene); prepareRoom(g.scene); room = g.scene; $("#loading").textContent = ""
    { const meshes = []; g.scene.traverse((m) => m.isMesh && meshes.push(m))                // speed up hit tests, a few at a time
      const step = () => { for (const m of meshes.splice(0, 60)) try { m.geometry.computeBoundsTree() } catch {} if (meshes.length) setTimeout(step, 0) }; step() }
    ludo = new Ludo({ scene, room, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui }); window.__ludo = ludo
    for (const [i, step] of (Q.get("ludo") || "").split(",").filter(Boolean).entries())       // review: ?ludo=start,sit0,begin
      setTimeout(() => step === "start" ? ludo.start() : step === "begin" ? ludo.begin() : step.startsWith("sit") ? ludo.sit(+step.slice(3)) : 0, 1500 + i * 2500)
    if (Q.get("fan") === "off") setTimeout(() => setFan(false), 300)
    loadMedia()
  }, (p) => { if (p.total) $("#loading").textContent = `Loading the room… ${Math.round(100 * p.loaded / p.total)}%` },
  (e) => { $("#loading").textContent = "Couldn't load the room (" + e.message + ")" })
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
addEventListener("keydown", (e) => { if (!typing()) { keys.add(e.key.toLowerCase()); glide = null; if (e.key === " ") e.preventDefault() } })
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()))
addEventListener("blur", () => keys.clear())
const canvas = renderer.domElement, pointers = new Map(); let drag = null
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId)
  const role = TOUCH && e.clientX < innerWidth * 0.42 && ![...pointers.values()].some((p) => p.role === "stick") ? "stick" : "look"
  pointers.set(e.pointerId, { role, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 })
  if (role === "stick") showStick(e.clientX, e.clientY)
})
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId); if (!p) return
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy)
  if (p.role === "stick") return moveStick(p)
  if (p.moved < 4) return                                                  // a tap is not a look
  const k = TOUCH ? 3.4 / Math.max(innerWidth, innerHeight) : 0.0042
  lookYaw -= dx * k; lookPitch = Math.max(-1.35, Math.min(1.35, lookPitch - dy * k)); drag = p; glide = null
})
function endPointer(e) {
  const p = pointers.get(e.pointerId); if (!p) return; pointers.delete(e.pointerId)
  if (p.role === "stick") hideStick()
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
  if (ludo?.open && hoverRay.intersectObjects([ludo.die, ...ludo.pawns.flat()], false).length) clickable = true
  for (let o = h?.object; o; o = o.parent) if (/^(Closet(Left|Right)|Switch(Plate|Rocker)|CoasterToggle)/.test(o.name) || (MEDIA && slotOf(o))) { clickable = true; break }
  canvas.style.cursor = clickable ? "pointer" : "grab"
})
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tv = new THREE.Vector3()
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
  // near clipping: 4 mm only when landed (tiny close-ups); 3 cm while flying, so thin layers far away (the MSI's screen
  // under its glass) don't flicker through each other — owner saw the monitor "cracky" from across the room
  const near = !fan || glide?.land ? 0.004 : eye.y - groundAt(eye.x, eye.z, eye.y + 0.02) < 0.12 ? 0.008 : 0.03
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix() }
}
function phoneButtons() {                                                 // phones: rise, land / fly, sink
  const wrap = document.createElement("div"); wrap.id = "flyBtns"
  wrap.style.cssText = "position:fixed;right:20px;bottom:22px;display:none;flex-direction:column;gap:10px;z-index:5;touch-action:none"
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
  if (ludo?.click(ray)) return
  const hit = ray.intersectObject(room, true)[0]; if (!hit) return
  net?.send("act", { what: "beam", to: hit.point.toArray() })
  const slot = slotOf(hit.object); if (slot && MEDIA) { offerPhoto(slot, e.clientX, e.clientY); return }
  for (let o = hit.object; o; o = o.parent) if (o.name.startsWith("CoasterToggle")) { lever(e.clientX, e.clientY); return }
  for (let o = hit.object; o; o = o.parent) {
    if (o.name.startsWith("ClosetLeft") || o.name.startsWith("ClosetRight")) { setCloset(!shared.closet, me.name); net?.send("act", { what: "closet", open: shared.closet }); return }
    if (o.name.startsWith("SwitchPlate") || o.name.startsWith("SwitchRocker")) { setLights(!shared.lights, me.name); net?.send("act", { what: "lights", on: shared.lights }); return }
  }
  // nothing to press: glide there. A floor / desk / bed (facing up) = come down close to it (fan off: land on it);
  // a wall = stop a little in front of it.
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0)
  if (n.y > 0.6) glideTo(hit.point.clone().add(new THREE.Vector3(0, fan ? 0.28 : HEAD, 0)).addScaledVector(fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)), fan ? -0.25 : 0), false)
  else glideTo(hit.point.clone().addScaledVector(n, 0.35))
}
function setCloset(open, who) { shared.closet = open; if (who) toast(`${who} ${open ? "opened" : "closed"} the closet`) }
function setLights(on, who) { shared.lights = on; if (who) toast(`${who} switched the lights ${on ? "on" : "off"}`) }
let closetT = 0, lightT = 0
function animateShared(dt) {
  closetT += ((shared.closet ? 1 : 0) - closetT) * Math.min(1, dt * 4)
  for (const c of closetParts) c.o.position.x = c.x + 0.56 * closetT
  lightT += ((shared.lights ? 1 : 0) - lightT) * Math.min(1, dt * 5)
  for (const l of ceilingLamps) l.intensity = 3.2 * lightT
}
let toastTimer; function toast(s) { const t = $("#toast"); t.textContent = s; t.style.opacity = 1; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, 2200) }

// ---------------------------------------------------------------- games: the PLAY lever, the chooser, Ludo's panels
let ludo = null
function card(html) { const d = document.createElement("div"); d.style.cssText = "position:fixed;z-index:7;padding:16px 18px;border-radius:16px;background:rgba(18,20,26,.86);backdrop-filter:blur(14px);box-shadow:0 14px 40px rgba(0,0,0,.45);color:#f3f1ec;font:14px/1.45 system-ui"; d.innerHTML = html; document.body.appendChild(d); return d }
function lever(x, y) {
  if (ludo?.open) { if (ludo.isHost()) { ludo.stop(); toast("Ludo packed away") } else toast(`Ludo is on — ${nameOf(ludo.host)} can pack it away`); return }
  $("#chooser")?.remove()
  const c = card(`<div style="font-weight:700;margin-bottom:10px">What shall we play?</div>
    <button data-g="ludo" style="display:block;width:220px;margin:6px 0;padding:11px;border:0;border-radius:10px;background:#f3f1ec;color:#111;font:600 14px system-ui;cursor:pointer">🎲 Ludo — everyone together</button>
    <button data-g="coaster" style="display:block;width:220px;margin:6px 0;padding:11px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:transparent;color:#f3f1ec;font:600 14px system-ui;cursor:pointer">🎢 Roller coaster</button>`)
  c.id = "chooser"; c.style.left = Math.min(innerWidth - 270, x + 14) + "px"; c.style.top = Math.max(10, y - 130) + "px"
  c.onclick = (e) => { const g = e.target.dataset?.g; if (!g) return; c.remove()
    if (g === "ludo") ludo?.start(); else toast(ludo?.open ? "Quit Ludo first" : "The roller coaster is coming to the web room soon") }
  setTimeout(() => addEventListener("pointerdown", function off(e) { if (!c.contains(e.target)) { c.remove(); removeEventListener("pointerdown", off) } }), 0)
}
const ui = {
  banner(html) {
    let b = $("#banner"); if (!b) { b = card(""); b.id = "banner"; b.style.cssText += ";left:50%;top:14px;transform:translateX(-50%);padding:9px 16px;border-radius:22px;font-size:14px;pointer-events:none" }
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
    p.id = "ludoPanel"; p.style.right = "18px"; p.style.top = "60px"; p.style.width = "300px"
    p.onclick = (e) => { const d = e.target.dataset || {}; if (d.s !== undefined) l.sit(+d.s); if (d.go) l.begin() }
  },
}

// ---------------------------------------------------------------- multiplayer
let net = null, me = null; const others = new Map()
function start(self, code) {
  me = self; roomCode = code; load(code)
  const supa = CFG.supabaseUrl && CFG.supabaseKey && Q.get("net") !== "local"
  net = new Net({ mode: supa ? "supabase" : "local", room: code, me, url: CFG.supabaseUrl, key: CFG.supabaseKey })
  const hello = () => net.send("hello", { name: me.name, colour: me.colour, kind: me.kind, state: shared })
  net.on("open", hello)
  net.on("hello", (m) => {
    const isNew = !others.has(m.from); names.set(m.from, m.name)
    if (isNew) { others.set(m.from, { orb: new Orb(scene, m), seen: performance.now() }); toast(`${m.name} joined`); hello()
      if (ludo?.open && ludo.isHost()) ludo.send("snap", { to: m.from, ...ludo.snapshot() }) }
    if (m.state && isNew && others.size >= 1 && !started) { shared.closet = m.state.closet; shared.lights = m.state.lights }   // catch up with the room
  })
  net.on("pose", (m) => { const o = others.get(m.from); if (o) { o.orb.setPose(m.p, m.yaw, m.pitch, !!m.riding || m.fan === false); o.seen = performance.now() } })
  net.on("act", (m) => {
    const who = others.get(m.from)?.orb ? nameOf(m.from) : null
    if (m.what === "closet") setCloset(m.open, who)
    if (m.what === "lights") setLights(m.on, who)
    if (m.what === "beam") beam(m.from, m.to)
    if (m.what === "ludo") ludo?.onAct(m)
    if (m.what === "media" && m.slot in SLOTS) { applyMedia(m.slot, m.url); if (who) toast(`${who} changed a photo`) }
  })
  net.on("bye", (m) => drop(m.from))
  setInterval(() => net.send("pose", { p: eye.toArray(), yaw, pitch, riding, fan }), 100)
  setInterval(() => { for (const [id, o] of others) if (performance.now() - o.seen > 30000) drop(id) }, 2000)
  setTimeout(() => started = true, 1500)
  status = () => `${code} · ${others.size + 1} here${net.mode === "local" ? " (this computer only)" : ""} · ${fan ? "flying" : "landed"} — ${TOUCH ? "left thumb moves · right thumb looks · tap anywhere to go there" : "WASD or scroll to move · drag to look · click anywhere to go there · Space/Q up/down · F fan"}`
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
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05)
  walk(dt); animateShared(dt); ludo?.tick(dt)
  for (const o of others.values()) o.orb.update(dt)
  for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t += dt; b.l.material.opacity = 0.9 * (1 - b.t / 0.4); if (b.t > 0.4) { b.l.removeFromParent(); beams.splice(i, 1) } }
  $("#status").textContent = status()
  renderer.render(scene, camera)
})
