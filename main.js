// The web room: anyone with a browser (phone, Windows, Mac) walks around the same room and sees the others as glowing orbs.
// Phase 1 (29 Nov 2026): join with a name + room code, walk, see each other, share the closet door and the light switch.
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js"
import { RGBELoader } from "three/addons/loaders/RGBELoader.js"
import { Net, makeId } from "./net.js?v=20261129211545"
import { computeBoundsTree, acceleratedRaycast } from "three-mesh-bvh"
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast   // fast hit tests
import { Orb, COLOURS } from "./orb.js?v=20261129211545"
import { KINDS } from "./crew.js?v=20261129211545"
import { Ludo, LUDO_COLOURS, LUDO_STAIN } from "./ludo.js?v=20261129211545"
import { Coaster } from "./coaster.js?v=20261129211545"
import { Aarti } from "./aarti.js?v=20261129211545"
import { Ghost } from "./ghost.js?v=20261129211545"

const Q = new URLSearchParams(location.search)
const CFG = window.ROOM_CONFIG || {}                       // config.js (optional): { roomUrl, supabaseUrl, supabaseKey }
const PHONE = matchMedia("(pointer: coarse)").matches
// public room (no personal photos); phones get the light copy (images ≤ 1024 px) — the full one needs ~590 MB of
// graphics memory and phone browsers give up (black screen)
const ROOM_URL = Q.get("glb") || CFG.roomUrl || (PHONE ? "room_mobile.glb?v=20261129211545" : "room.glb?v=20261129211545")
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
new RGBELoader().load("sky_1k.hdr?v=20261129211545", (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose() })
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
    if (/^(WallClockText|MuralStupa)/.test(o.name) || /^CoasterChunk_\d+$/.test(o.name) || o.name === "CoasterCar") o.visible = false   // the coaster appears when built (coaster.js)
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
const SLOTS = { frame1: "FrameBottomPhoto", frame2: "FrameLeftPhoto", frame3: "FrameRightPhoto", frame4: "FrameTopPhoto", outside: "OutsidePano", side: "OutsideSide", monitor: "MonitorScreen", phone: "iPhoneDisplay" }
const MEDIA = CFG.mediaFunction || (CFG.supabaseUrl && CFG.supabaseUrl + "/functions/v1/room-media")
let roomCode = ""
function slotOf(o) { for (let p = o; p; p = p.parent) for (const [k, n] of Object.entries(SLOTS)) if (p.name === n) return k; return null }
function slotMeshes(slot) { const out = []; room?.getObjectByName(SLOTS[slot])?.traverse((m) => m.isMesh && out.push(m)); return out }
async function applyMedia(slot, url) {
  const tex = await new THREE.TextureLoader().loadAsync(url); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  if (screens[slot]) { screens[slot].tex = tex; screens[slot].dirty = true; return }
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
  b.textContent = slot.startsWith("frame") ? "Change photo" : slot === "monitor" || slot === "phone" ? "Change wallpaper" : "Change the view outside"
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
    setupScreens(g.scene); scene.add(wallClock); if (Q.get("screens")) setTimeout(() => { wakeScreen("monitor"); wakeScreen("phone") }, 2500)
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
addEventListener("keydown", (e) => { if (aarti?.active && !typing()) { if (e.key === "Escape") aarti.leave(); e.preventDefault(); return }
  if (coaster?.riding && !typing()) { if (coaster.key(e, true)) e.preventDefault(); return } if (!typing()) { keys.add(e.key.toLowerCase()); glide = null; if (e.key === " ") e.preventDefault() } })
addEventListener("keyup", (e) => { if (coaster?.riding) coaster.key(e, false); keys.delete(e.key.toLowerCase()) })
addEventListener("blur", () => keys.clear())
const canvas = renderer.domElement, pointers = new Map(); let drag = null
// two fingers (owner 29 Nov): twist = turn the room round you, slide together = look around, pinch = glide in / out.
// A second finger that lands soon after the first (before either has really moved) makes both a two-finger gesture.
let duo = null
function duoState() { const [a, b] = [...pointers.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) } }
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId)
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
// Android: a full-screen button in the room whenever the page isn't full screen (the browser needs a tap to allow it)
if (TOUCH && !IOS && document.fullscreenEnabled) {
  const fb = document.createElement("button"); fb.textContent = "⛶ Full screen"
  fb.style.cssText = "position:fixed;z-index:6;top:calc(10px + env(safe-area-inset-top));right:calc(14px + env(safe-area-inset-right));padding:8px 12px;border-radius:18px;border:1px solid rgba(255,255,255,.25);background:rgba(20,22,28,.5);color:#fff;font:600 12px system-ui;backdrop-filter:blur(8px)"
  fb.onclick = () => goLandscape(); document.body.appendChild(fb)
  const sync = () => fb.style.display = document.fullscreenElement || $("#join") ? "none" : "block"
  document.addEventListener("fullscreenchange", sync); setInterval(sync, 1000); sync()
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
  if (aarti?.active || ghost?.phase) return                                // at the shrine / mid-scare: clicks do nothing (the switch is dead)
  if (ludo?.click(ray)) return
  const hit = ray.intersectObject(room, true)[0]; if (!hit) return
  net?.send("act", { what: "beam", to: hit.point.toArray() })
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
let closetT = 0, lightT = 0
function animateShared(dt) {
  closetT += (closetAmt - closetT) * Math.min(1, dt * 4)
  for (const c of closetParts) c.o.position.x = c.x + 0.56 * closetT
  lightT += ((shared.lights ? 1 : 0) - lightT) * Math.min(1, dt * 5)
  for (const l of ceilingLamps) l.intensity = 3.2 * lightT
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
    screens[slot] = { meshes, off: meshes.map((m) => m.material), tex: paintedWallpaper(phone ? 590 : 1920, phone ? 1280 : 1080, phone), level: 0, target: 0, until: 0, dirty: true }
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
    if (!sc.mat || sc.mat.map !== sc.tex) sc.mat = new THREE.MeshBasicMaterial({ map: sc.tex, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })   // always over its cover glass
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
function card(html) { const d = document.createElement("div"); d.style.cssText = "position:fixed;z-index:7;padding:16px 18px;border-radius:16px;background:rgba(18,20,26,.86);backdrop-filter:blur(14px);box-shadow:0 14px 40px rgba(0,0,0,.45);color:#f3f1ec;font:14px/1.45 system-ui"; d.innerHTML = html; document.body.appendChild(d); return d }
let coaster = null, aarti = null, ghost = null
function lever(x, y) {
  if (ludo?.open) { if (ludo.isHost()) { ludo.stop(); toast("Ludo packed away") } else toast(`Ludo is on — ${nameOf(ludo.host)} can pack it away`); return }
  if (coaster?.busy) { if (coaster.rider) toast(`${coaster.rider === me.id ? "You are" : nameOf(coaster.rider) + " is"} riding — wait till the ride ends`); else { coaster.unbuild(); toast("The coaster packs away") } return }
  $("#chooser")?.remove()
  const c = card(`<div style="font-weight:700;margin-bottom:10px">What shall we play?</div>
    <button data-g="ludo" style="display:block;width:220px;margin:6px 0;padding:11px;border:0;border-radius:10px;background:#f3f1ec;color:#111;font:600 14px system-ui;cursor:pointer">🎲 Ludo — everyone together</button>
    <button data-g="coaster" style="display:block;width:220px;margin:6px 0;padding:11px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:transparent;color:#f3f1ec;font:600 14px system-ui;cursor:pointer">🎢 Roller coaster</button>`)
  c.id = "chooser"; c.style.left = Math.min(innerWidth - 270, x + 14) + "px"; c.style.top = Math.max(10, y - 130) + "px"
  c.onclick = (e) => { const g = e.target.dataset?.g; if (!g) return; c.remove()
    if (g === "ludo") { if (coaster?.busy) toast("Pack the coaster away first (pull the lever)"); else ludo?.start() }
    else if (ludo?.open) toast("Quit Ludo first"); else coaster?.build() }
  setTimeout(() => addEventListener("pointerdown", function off(e) { if (!c.contains(e.target)) { c.remove(); removeEventListener("pointerdown", off) } }), 0)
}
const ui = {
  asset(name) { return name },                                               // publish.sh adds version tags
  rideButton(p) {
    let b = $("#rideBtn")
    if (!p) { if (b) b.style.display = "none"; return }
    if (!b) { b = document.createElement("button"); b.id = "rideBtn"; b.innerHTML = "🎢 Let's ride<br><span style='font-weight:500;font-size:11px;opacity:.75'>hold ↑ to go · Space to hop</span>"
      b.style.cssText = "position:fixed;z-index:6;transform:translate(-50%,-100%);padding:10px 16px;border:0;border-radius:16px;background:linear-gradient(135deg,#F98C1E,#E8532A);color:#fff;font:700 15px/1.25 system-ui;box-shadow:0 8px 26px rgba(232,83,42,.45);cursor:pointer"
      b.onclick = (e) => { e.stopPropagation(); coaster?.enterRide({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch, fan }) }; document.body.appendChild(b) }
    const v = p.clone().project(camera), off = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1
    b.style.display = off ? "none" : "block"; b.style.left = (v.x + 1) / 2 * innerWidth + "px"; b.style.top = (1 - v.y) / 2 * innerHeight + "px"
  },
  ride(on, c) {
    for (const id of ["#stick", "#flyBtns", "#status"]) { const el = $(id); if (el) el.style.visibility = on ? "hidden" : "" }
    let h = $("#rideHud"); if (!h) { h = document.createElement("div"); h.id = "rideHud"; h.style.cssText = "position:fixed;z-index:6;left:calc(14px + env(safe-area-inset-left));top:calc(10px + env(safe-area-inset-top));padding:8px 12px;border-radius:12px;background:rgba(0,0,0,.45);color:#fff;font:600 13px system-ui;pointer-events:none"; document.body.appendChild(h) }
    let sc = $("#coinScore"); if (!sc) { sc = document.createElement("div"); sc.id = "coinScore"; sc.style.cssText = "position:fixed;z-index:6;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);padding:8px 16px;border-radius:20px;background:rgba(20,22,28,.6);backdrop-filter:blur(8px);color:#FFD69E;font:800 16px system-ui;pointer-events:none;transition:transform .15s"; document.body.appendChild(sc) }
    h.style.display = sc.style.display = on ? "block" : "none"; if (on) ui.coinScore(0, 0, c.coins.length)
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
    const b = ui.floatCard("aartiBtn", "🪔 Do aarati<br><span style='font-weight:500;font-size:11px;opacity:.8'>light the lamp · music</span>", p, () => aarti?.enter({ eye: eye.clone(), yaw: lookYaw, pitch: lookPitch }))
    if (b) b.style.background = "linear-gradient(135deg,#E8A33A,#C9521E)", b.style.boxShadow = "0 8px 24px rgba(201,82,30,.45)"
  },
  aarti(on, a) {
    for (const id of ["#stick", "#flyBtns"]) { const el = $(id); if (el) el.style.visibility = on ? "hidden" : "" }
    $("#aartiCtl")?.remove(); if (!on) return
    const c = card(`<button data-a="music" style="padding:10px 14px;border:0;border-radius:12px;background:#E8A33A;color:#fff;font:700 14px system-ui;cursor:pointer">♪ Aarati music</button>
      <button data-a="back" style="margin-left:8px;padding:10px 14px;border:1px solid rgba(255,255,255,.3);border-radius:12px;background:transparent;color:#fff;font:600 14px system-ui;cursor:pointer">✕ Back to the room${TOUCH ? "" : " (Esc)"}</button>`)
    c.id = "aartiCtl"; c.style.left = "50%"; c.style.bottom = "calc(18px + env(safe-area-inset-bottom))"; c.style.transform = "translateX(-50%)"; c.style.padding = "10px"
    c.onclick = (e) => { const x = e.target.closest("button")?.dataset.a; if (x === "music") a.toggleMusic(); if (x === "back") a.leave() }
  },
  rollButton(show, colour = "#3BAA55") {
    let b = $("#rollBtn")
    if (!b) { b = document.createElement("button"); b.id = "rollBtn"; b.innerHTML = "🎲<br>ROLL"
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
  aartiMusic(playing) { const b = document.querySelector('#aartiCtl [data-a="music"]'); if (b) b.textContent = playing ? "❚❚ Pause music" : "♪ Aarati music" },
  aartiDone(saved) { eye.copy(saved.eye); setView(saved.yaw, saved.pitch) },
  rideHud(st, kmh) {
    const h = $("#rideHud"); if (!h) return
    const keysTxt = TOUCH ? "" : " · ↑ go · ← → lean · Space hop · ↓ brake (hold = reverse) · Esc"
    h.textContent = st.stopped ? `Stopped${keysTxt}` : st.reversing && st.v < -0.002 ? `Reverse ${kmh} km/h` : st.brake > 0.05 ? `Braking ${kmh} km/h` : `${kmh} km/h${keysTxt}`
  },
  coinScore(score, taken, total) { const sc = $("#coinScore"); if (!sc) return; sc.textContent = `रु ${score.toLocaleString()}  ·  ${taken}/${total} coins`; sc.style.transform = "translateX(-50%) scale(1.12)"; setTimeout(() => sc.style.transform = "translateX(-50%)", 150) },
  coinToast(text, col, big) {
    const t = document.createElement("div"); t.textContent = text
    t.style.cssText = `position:fixed;z-index:7;left:50%;top:${big ? 40 : 52}%;transform:translate(-50%,0);color:${col};font:900 ${big ? 26 : 20}px system-ui;text-shadow:0 2px 10px rgba(0,0,0,.6);pointer-events:none;transition:all .8s ease-out;opacity:1`
    document.body.appendChild(t); requestAnimationFrame(() => { t.style.top = (big ? 34 : 44) + "%"; t.style.opacity = 0 }); setTimeout(() => t.remove(), 900)
  },
  lapCard(score, taken, total, best, record, onName) {
    $("#lapCard")?.remove()
    const c = card(`<div style="font-weight:800;font-size:18px">${record ? "New record! 🎉" : "Lap complete"}</div>
      <div style="margin:6px 0 10px;opacity:.85">रु ${score.toLocaleString()} · ${taken} of ${total} coins${record ? "" : ` · best रु ${best.toLocaleString()}`}</div>
      ${record ? `<input id="recName" maxlength="18" placeholder="your name for the wall" style="width:100%;box-sizing:border-box;padding:9px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.3);color:#fff;font:15px system-ui;-webkit-user-select:text;user-select:text">` : ""}
      <div style="display:flex;gap:8px;margin-top:10px">${record ? `<button data-a="save" style="flex:1;padding:9px;border:0;border-radius:9px;background:#F98C1E;color:#fff;font:700 14px system-ui">Write it</button>` : ""}
      <button data-a="again" style="flex:1;padding:9px;border:0;border-radius:9px;background:#f3f1ec;color:#111;font:700 14px system-ui">${record ? "Skip" : "OK"}</button></div>`)
    c.id = "lapCard"; c.style.left = "50%"; c.style.top = "50%"; c.style.transform = "translate(-50%,-50%)"; c.style.width = "280px"
    if (record) setTimeout(() => $("#recName")?.focus(), 50)
    c.onclick = (e) => { const a = e.target.dataset?.a; if (!a) return; onName(a === "save" ? ($("#recName")?.value || "").trim() : ""); c.remove() }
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
    p.id = "ludoPanel"; p.style.right = "18px"; p.style.top = "60px"; p.style.width = "300px"
    p.onclick = (e) => { const d = e.target.dataset || {}; if (d.s !== undefined) l.sit(+d.s); if (d.go) l.begin() }
  },
}

function rideControls(on, c) {
  $("#rideBtns")?.remove(); if (!on) return
  const w = document.createElement("div"); w.id = "rideBtns"; document.body.appendChild(w)
  const mk = (label, css, down, up) => { const b = document.createElement("button"); b.textContent = label
    b.style.cssText = "position:fixed;z-index:7;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:rgba(20,22,28,.5);color:#fff;font:800 14px system-ui;backdrop-filter:blur(8px);touch-action:none;-webkit-user-select:none;user-select:none;" + css
    b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); down() }; b.onpointerup = b.onpointercancel = () => up?.(); w.appendChild(b); return b }
  const K = c.keys, SA = (side) => `calc(${side} + env(safe-area-inset-${side.startsWith("l") ? "left" : "right"}))`
  if (TOUCH) {
    mk("GO", `right:calc(24px + env(safe-area-inset-right));bottom:calc(24px + env(safe-area-inset-bottom));width:84px;height:84px;background:rgba(249,140,30,.75);font-size:18px`, () => K.up = true, () => K.up = false)
    mk("HOP", `right:calc(122px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:60px;height:60px`, () => c.hop())
    mk("BRAKE", `left:calc(24px + env(safe-area-inset-left));bottom:calc(24px + env(safe-area-inset-bottom));width:84px;height:84px;background:rgba(200,40,40,.55);font-size:13px`, () => K.down = true, () => K.down = false)
    mk("◀", `left:calc(122px + env(safe-area-inset-left));bottom:calc(30px + env(safe-area-inset-bottom));width:60px;height:60px`, () => K.left = true, () => K.left = false)
    mk("▶", `left:calc(192px + env(safe-area-inset-left));bottom:calc(30px + env(safe-area-inset-bottom));width:60px;height:60px`, () => K.right = true, () => K.right = false)
  }
  const x = mk("✕ Exit", `right:calc(14px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));width:auto;height:auto;padding:8px 12px;border-radius:16px;font-size:12px`, () => c.leaveRide())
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
  net.on("pose", (m) => { const o = others.get(m.from); if (o) { o.orb.setPose(m.p, m.yaw, m.pitch, !!m.riding || m.fan === false, !!m.riding); o.seen = performance.now() } })
  net.on("act", (m) => {
    const who = others.get(m.from)?.orb ? nameOf(m.from) : null
    if (m.what === "closet") setCloset(m.open, who)
    if (m.what === "lights") setLights(m.on, who)
    if (m.what === "beam") beam(m.from, m.to)
    if (m.what === "ludo") ludo?.onAct(m)
    if (m.what === "aarti") aarti?.onAct(m)
    if (m.what === "ghost") ghost?.onAct(m)
    if (m.what === "screen" && screens[m.slot]) wakeScreen(m.slot)
    if (m.what === "coaster") { coaster?.onAct(m); if (m.op === "best") toast(`${nameOf(m.from)} set a coin record: रु ${m.score}`) }
    if (m.what === "media" && m.slot in SLOTS) { applyMedia(m.slot, m.url); if (who) toast(`${who} changed a photo`) }
  })
  net.on("bye", (m) => drop(m.from))
  setInterval(() => net.send("pose", { p: (coaster?.riding ? camera.position : eye).toArray(), yaw, pitch, riding: !!coaster?.riding, fan }), 100)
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
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05)
  const ownC = coaster?.tick(dt), ownA = aarti?.tick(dt), ownG = ghost?.tick(dt); if (!ownC && !ownA && !ownG) walk(dt); animateShared(dt); ludo?.tick(dt); tickSmoke(dt); tickScreens(dt); tickClock()
  for (const o of others.values()) o.orb.update(dt)
  for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t += dt; b.l.material.opacity = 0.9 * (1 - b.t / 0.4); if (b.t > 0.4) { b.l.removeFromParent(); beams.splice(i, 1) } }
  $("#status").textContent = status()
  renderer.render(scene, camera)
})
