// The web room: anyone with a browser (phone, Windows, Mac) walks around the same room and sees the others as glowing orbs.
// Phase 1 (29 Nov 2026): join with a name + room code, walk, see each other, share the closet door and the light switch.
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { Net, makeId } from "./net.js"
import { Orb, COLOURS } from "./orb.js"
import { KINDS } from "./crew.js"
import { Ludo, LUDO_COLOURS, LUDO_STAIN } from "./ludo.js"

const Q = new URLSearchParams(location.search)
const CFG = window.ROOM_CONFIG || {}                       // config.js (optional): { roomUrl, supabaseUrl, supabaseKey }
const ROOM_URL = Q.get("glb") || CFG.roomUrl || "room.glb"          // public: the room without personal photos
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
  $("#join").remove(); start({ id: makeId(), name, colour, kind }, room)
}

// testing / shared links: ?name=Ram&room=RAM-1 joins straight away; ?at=x,z,yaw places the view
if (Q.get("name") && Q.get("room")) queueMicrotask(() => { form.name.value = Q.get("name"); form.room.value = Q.get("room"); if (Q.get("kind")) form.kind.value = Q.get("kind"); form.requestSubmit() })

// ---------------------------------------------------------------- scene
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0
document.body.prepend(renderer.domElement)
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6b9eeb)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.6
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 0.9))
const sun = new THREE.DirectionalLight(0xfff4e0, 1.6); sun.position.set(1.5, 4, 6); scene.add(sun)
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.004, 60); camera.rotation.order = "YXZ"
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
    let lm = false; for (let p = o; p; p = p.parent) if (p.name.startsWith("LM_")) lm = true
    const m = o.material
    if (lm && m.map) {                                            // baked Cycles lighting: show the texture exactly as rendered
      o.material = new THREE.MeshBasicMaterial({ map: m.map })
    } else if (/Pane/.test(o.name) && !/Panel/.test(o.name)) {  // window glass
      o.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0, transparent: true, opacity: 0.12, roughness: 0.05 })
    } else if (/Outside/.test(o.name) && m.map) {
      o.material = new THREE.MeshBasicMaterial({ map: m.map })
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
    ludo = new Ludo({ scene, room, net, me, nameOf: (id) => (id === me.id ? me.name : nameOf(id)), toast, ui }); window.__ludo = ludo
    for (const [i, step] of (Q.get("ludo") || "").split(",").filter(Boolean).entries())       // review: ?ludo=start,sit0,begin
      setTimeout(() => step === "start" ? ludo.start() : step === "begin" ? ludo.begin() : step.startsWith("sit") ? ludo.sit(+step.slice(3)) : 0, 1500 + i * 2500)
    if (Q.get("fan") === "off") setTimeout(() => setFan(false), 300)
    loadMedia()
  }, (p) => { if (p.total) $("#loading").textContent = `Loading the room… ${Math.round(100 * p.loaded / p.total)}%` },
  (e) => { $("#loading").textContent = "Couldn't load the room (" + e.message + ")" })
}
let room = null
if (Q.get("at")) { const [x, z, yw, pt, y] = Q.get("at").split(",").map(Number); queueMicrotask(() => { eye.x = x; eye.z = z; yaw = yw; if (!isNaN(pt)) pitch = pt; if (!isNaN(y)) eye.y = y }) }

// ---------------------------------------------------------------- walking: keys + mouse drag on a computer, stick + drag on a phone
const eye = new THREE.Vector3(2.7, EYE, 0.35); let yaw = Math.PI * 0.85, pitch = -0.05
const keys = new Set(); addEventListener("keydown", (e) => keys.add(e.key.toLowerCase())); addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()))
let drag = null, moved = 0, stick = null
renderer.domElement.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; moved = 0 })
addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy)
  yaw -= dx * 0.004; pitch = Math.max(-1.3, Math.min(1.3, pitch - dy * 0.004)); drag.x = e.clientX; drag.y = e.clientY
})
addEventListener("pointerup", (e) => { if (drag && e.pointerId === drag.id) { if (moved < 6) click(e); drag = null } })
const stickEl = $("#stick"), knob = stickEl.querySelector("i")
stickEl.addEventListener("pointerdown", (e) => { e.stopPropagation(); stick = { id: e.pointerId, x: 0, y: 0 }; stickEl.setPointerCapture(e.pointerId) })
stickEl.addEventListener("pointermove", (e) => {
  if (!stick) return; const r = stickEl.getBoundingClientRect()
  let x = (e.clientX - r.left - 55) / 45, y = (e.clientY - r.top - 55) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
  stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 35}px, ${y * 35}px)`
})
stickEl.addEventListener("pointerup", () => { stick = null; knob.style.transform = "" })

// Flying and landing (owner 29 Nov 2026): with the fan (pinwheel) on you fly anywhere in the room (Space/E up,
// Q/C down); switch the fan off (F) and you drop and land on whatever is below — carpet, bed, desk, sill — for a
// close first-person look, gliding over that surface; you can't climb onto something taller without the fan.
let fan = true, vy = 0
const HEAD = 0.011, CEIL = 2.32, down = new THREE.Raycaster(); down.far = 3
function groundAt(x, z, fromY) {
  if (!room) return 0
  down.set(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0))
  for (const h of down.intersectObject(room, true)) if (h.object.visible && visibleChain(h.object)) return h.point.y
  return 0
}
function visibleChain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true }
function setFan(on) { fan = on; vy = 0; toast(on ? "Fan on — flying" : "Fan off — landing"); $("#fanBtn") && ($("#fanBtn").textContent = on ? "Fan off" : "Fan on") }
addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "f" && !e.repeat && !$("#join")) setFan(!fan) })
function walk(dt) {
  let f = 0, s = 0, u = 0
  if (keys.has("w") || keys.has("arrowup")) f += 1; if (keys.has("s") || keys.has("arrowdown")) f -= 1
  if (keys.has("a") || keys.has("arrowleft")) s -= 1; if (keys.has("d") || keys.has("arrowright")) s += 1
  if (keys.has(" ") || keys.has("e") || upHeld) u += 1; if (keys.has("q") || keys.has("c") || downHeld) u -= 1
  if (stick) { f -= stick.y; s += stick.x }
  const speed = (fan ? 1.2 : 0.6) * dt * (keys.has("shift") ? 2 : 1)
  const wf = wheelF * (fan ? 1 : 0.5), ws = wheelS * (fan ? 1 : 0.5); wheelF = wheelS = 0    // scroll steps, in metres
  let nx = eye.x + (-Math.sin(yaw) * f + Math.cos(yaw) * s) * speed + (-Math.sin(yaw) * wf + Math.cos(yaw) * ws)
  let nz = eye.z + (-Math.cos(yaw) * f - Math.sin(yaw) * s) * speed + (-Math.cos(yaw) * wf - Math.sin(yaw) * ws)
  nx = Math.max(BOUNDS.x[0], Math.min(BOUNDS.x[1], nx)); nz = Math.max(BOUNDS.z[0], Math.min(BOUNDS.z[1], nz))
  if (fan) {
    eye.x = nx; eye.z = nz
    eye.y = Math.max(HEAD + 0.03, Math.min(CEIL - 0.1, eye.y + u * 1.0 * dt))
    const g = groundAt(eye.x, eye.z, eye.y + 0.02)                         // never sink into furniture while flying low
    if (eye.y < g + HEAD) eye.y = g + HEAD
  } else {
    if (nx !== eye.x || nz !== eye.z) {                                    // glide over the surface, fall off edges,
      const g = groundAt(nx, nz, eye.y + 0.05)                             // but don't climb onto taller things
      if (g + HEAD <= eye.y + 0.04) { eye.x = nx; eye.z = nz }
    }
    const g = groundAt(eye.x, eye.z, eye.y + 0.05)
    vy -= 4.0 * dt; eye.y += vy * dt                                       // a soft fall (paper is light)
    if (eye.y <= g + HEAD) { eye.y = g + HEAD; vy = 0 }
  }
  camera.position.copy(eye); camera.rotation.set(pitch, yaw, 0)
}
let upHeld = false, downHeld = false
// same mouse as the Mac app: two-finger scroll / wheel moves you (up/down = forward/back, sideways = strafe),
// double-click jumps back to the start view, and the pointer turns into a hand over anything you can click
let wheelF = 0, wheelS = 0
// wheel forward = move forward. macOS "natural scrolling" flips the wheel and a page can't detect it, so Macs default to
// the flipped sign; I swaps it and the choice is remembered on this device.
let scrollSign = +(localStorage.ir_scroll || (/Mac/.test(navigator.platform) ? 1 : -1))
addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "i" && !e.repeat && !$("#join")) { scrollSign = -scrollSign; localStorage.ir_scroll = scrollSign; toast("Scroll direction flipped") } })
renderer.domElement.addEventListener("wheel", (e) => {
  e.preventDefault(); if (e.ctrlKey) return                               // pinch: no page zoom
  const k = e.deltaMode === 1 ? 0.3 : 0.01                                // lines vs pixels
  wheelF += scrollSign * e.deltaY * k; wheelS += e.deltaX * k
}, { passive: false })
const START = { x: 2.7, y: EYE, z: 0.35, yaw: Math.PI * 0.85, pitch: -0.05 }
renderer.domElement.addEventListener("dblclick", () => { eye.set(START.x, START.y, START.z); yaw = START.yaw; pitch = START.pitch; vy = 0; if (!fan) setFan(true) })
const hoverRay = new THREE.Raycaster(); let hoverT = 0
renderer.domElement.addEventListener("pointermove", (e) => {
  if (drag || !room || performance.now() - hoverT < 90) return; hoverT = performance.now()
  hoverRay.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera)
  const h = hoverRay.intersectObject(room, true)[0]; let clickable = false
  if (ludo?.open && hoverRay.intersectObjects([ludo.die, ...ludo.pawns.flat()], false).length) clickable = true
  for (let o = h?.object; o; o = o.parent) if (/^(Closet(Left|Right)|Switch(Plate|Rocker)|CoasterToggle)/.test(o.name) || (MEDIA && slotOf(o))) { clickable = true; break }
  renderer.domElement.style.cursor = clickable ? "pointer" : "grab"
})
function phoneButtons() {                                                 // phones: fan, up, down
  const wrap = document.createElement("div"); wrap.id = "flyBtns"
  wrap.style.cssText = "position:fixed;right:22px;bottom:26px;display:none;flex-direction:column;gap:10px;z-index:5"
  const mk = (id, label) => { const b = document.createElement("button"); b.id = id; b.textContent = label
    b.style.cssText = "width:64px;height:48px;border-radius:14px;border:1px solid rgba(255,255,255,.2);background:rgba(20,22,28,.6);color:#fff;font:600 13px system-ui;backdrop-filter:blur(8px)"; wrap.appendChild(b); return b }
  const up = mk("upBtn", "▲"), fanB = mk("fanBtn", "Fan off"), dn = mk("downBtn", "▼")
  const hold = (b, set) => { b.onpointerdown = (e) => { e.stopPropagation(); set(true) }; b.onpointerup = b.onpointerleave = () => set(false) }
  hold(up, (v) => upHeld = v); hold(dn, (v) => downHeld = v)
  fanB.onpointerdown = (e) => { e.stopPropagation(); setFan(!fan) }
  document.body.appendChild(wrap)
  if (matchMedia("(pointer: coarse)").matches) wrap.style.display = "flex"
}
phoneButtons()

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
  status = () => `${code} · ${others.size + 1} here${net.mode === "local" ? " (this computer only)" : ""} · ${fan ? "flying" : "landed"} — WASD move · Space/Q up/down · F fan`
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
