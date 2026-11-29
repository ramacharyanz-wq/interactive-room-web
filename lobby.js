// The start screen (owner 29 Nov 2026: "let the user choose their character along with its view directly from the main
// screen"). Left / top: your Paper Crew character turning in live 3D — swipe or ‹ › through all ten, pick a colour.
// Right / below: your name, then Create a room (a code is made for you; you invite friends with a link) or Join with a
// code. An invite link (?room=CODE) skips straight to "You're invited". Also used in-room to change character.
import * as THREE from "three"
import { makeCharacter, CAST } from "./crew.js?v=20261130093910"
import { COLOURS } from "./orb.js?v=20261130093910"

const ANIMALS = ["TIGER", "YAK", "RHINO", "EAGLE", "FOX", "WOLF", "LEOPARD", "RAVEN", "COBRA", "PANDA"]
export const newCode = () => ANIMALS[Math.floor(Math.random() * ANIMALS.length)] + "-" + String(Math.floor(1000 + Math.random() * 9000))
export const cleanCode = (s) => s.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16)
/** the one true form of a room code: COBRA9185, cobra 9185, Cobra-9185 → COBRA-9185 (owner: a missing dash put friends in different rooms) */
export const canonCode = (s) => { const t = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); const m = t.match(/^([A-Z]+)(\d+)$/); return m ? `${m[1]}-${m[2]}`.slice(0, 16) : cleanCode(String(s || "").trim()) }

/** a live, turning 3D preview of one character on its own small canvas */
export class Preview {
  constructor(canvas) {
    this.canvas = canvas
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); this.r.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(28, 1, 0.01, 5)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.1))
    const key = new THREE.DirectionalLight(0xfff1de, 1.6); key.position.set(0.6, 1, -1.2); this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xbfd4ff, 0.8); rim.position.set(-1, 0.6, 1); this.scene.add(rim)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.06, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }))
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.052; this.scene.add(disc); this.disc = disc
    this.t = 0; this.spin = 0; this.drag = null
    canvas.addEventListener("pointerdown", (e) => { this.drag = { x: e.clientX, t: performance.now(), x0: e.clientX }; canvas.setPointerCapture(e.pointerId) })
    canvas.addEventListener("pointermove", (e) => { if (!this.drag) return; this.spin += (e.clientX - this.drag.x) * 0.012; this.drag.x = e.clientX })
    canvas.addEventListener("pointerup", (e) => { const d = this.drag; this.drag = null; if (d && performance.now() - d.t < 350 && Math.abs(e.clientX - d.x0) > 40) this.onSwipe?.(e.clientX < d.x0 ? 1 : -1) })
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(canvas); this.fit()
    const loop = (now) => { if (this.dead) return; this.frame(now / 1000); this.raf = requestAnimationFrame(loop) }; this.raf = requestAnimationFrame(loop)
  }
  fit() { const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
    const d = 0.34 / Math.min(1, this.cam.aspect * 1.1); this.cam.position.set(0, 0.03, -d); this.cam.lookAt(0, 0.008, 0)
    if (this.char && this.last$) this.show(...this.last$) }
  show(kind, colour, name) {
    this.last$ = [kind, colour, name]
    if (this.char) this.scene.remove(this.char.group)
    this.char = makeCharacter(kind, colour, name || " "); this.char.tag.visible = !!name; this.scene.add(this.char.group); this.pop = 0
    // the name tag must fit inside the preview: just above the pinwheel, never wider than the stage (long names shrink)
    const t = this.char.tag, half = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)) * Math.abs(this.cam.position.z)
    const maxW = half * this.cam.aspect * 1.6, maxH = half * 0.16
    const k = Math.min(1, maxW / t.scale.x, maxH / t.scale.y); t.scale.multiplyScalar(k); t.position.y = Math.min(0.068, 0.008 + half - t.scale.y * 0.75)
  }
  frame(t) {
    const dt = Math.min(0.05, t - (this.last || t)); this.last = t; if (!this.char) return
    this.pop = Math.min(1, (this.pop ?? 1) + dt * 4); const e = 1 - Math.pow(1 - this.pop, 3)
    if (!this.drag) this.spin += dt * 0.5
    this.char.group.scale.setScalar(0.6 + 0.4 * e); this.char.look.rotation.y = Math.sin(this.spin) * 0.9
    this.char.head.position.y = Math.sin(t * 1.4) * 0.004; if (this.char.prop) this.char.prop.rotation.z -= dt * 6
    this.r.render(this.scene, this.cam)
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.r.dispose(); this.r.forceContextLoss?.() }
}

/** the character + colour picker block (used by the lobby and by "Change character" in the room) */
export function characterPicker(root, { kind, colour, name }, onChange) {
  root.innerHTML = `<div class="stage"><canvas></canvas>
      <button class="nav prev" aria-label="Previous character">‹</button><button class="nav next" aria-label="Next character">›</button></div>
    <div class="who"><div class="cname"></div><div class="canimal"></div></div>
    <div class="dots"></div><div class="swatches" role="radiogroup" aria-label="Colour"></div>`
  const pv = new Preview(root.querySelector("canvas"))
  let i = Math.max(0, CAST.findIndex((c) => c.kind === kind)); let col = colour || CAST[i].hex
  const dots = root.querySelector(".dots"), sw = root.querySelector(".swatches")
  CAST.forEach((_, k) => { const d = document.createElement("i"); d.onclick = () => go(k - i); dots.appendChild(d) })
  COLOURS.forEach((c) => { const b = document.createElement("button"); b.type = "button"; b.style.setProperty("--c", c); b.dataset.c = c; b.setAttribute("aria-label", "colour " + c); b.onclick = () => { col = c; draw(true) }; sw.appendChild(b) })
  const draw = (colourOnly) => {
    const c = CAST[i]; root.querySelector(".cname").textContent = c.animal; root.querySelector(".canimal").textContent = `${i + 1} of ${CAST.length} · Paper Crew`
    dots.querySelectorAll("i").forEach((d, k) => d.className = k === i ? "on" : "")
    sw.querySelectorAll("button").forEach((b) => b.className = b.dataset.c === col ? "on" : "")
    root.style.setProperty("--accent", col); pv.show(c.kind, col, name?.()); onChange?.({ kind: c.kind, colour: col })
  }
  const go = (d) => { i = (i + d + CAST.length) % CAST.length; col = CAST[i].hex; draw() }
  root.querySelector(".prev").onclick = () => go(-1); root.querySelector(".next").onclick = () => go(1); pv.onSwipe = go
  root.tabIndex = 0; root.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1) })
  draw()
  return { get kind() { return CAST[i].kind }, get colour() { return col }, refresh: () => draw(true), dispose: () => pv.dispose() }
}

/** the start screen; resolves with { name, colour, kind, room, created } */
export function lobby() {
  return new Promise((resolve) => {
    const Q = new URLSearchParams(location.search), invited = canonCode(Q.get("room") || "")
    const el = document.getElementById("join"); el.innerHTML = `
      <div class="lobby">
        <section class="pick"></section>
        <section class="form">
          <div class="brand"><img src="icon-192.png" alt=""><div><h1>Interactive Room</h1><p>Hang out, play Ludo, ride the coaster — together.</p></div></div>
          <label for="nm">Your name</label>
          <input id="nm" maxlength="16" autocomplete="nickname" placeholder="What should friends call you?" enterkeyhint="go">
          ${invited ? `<div class="invite"><span>You're invited to</span><b>${invited}</b></div>` : `
          <div class="seg" role="tablist"><button type="button" data-m="create" class="on">Create a room</button><button type="button" data-m="join">Join with a code</button></div>
          <div class="mode create"><div class="code"><span>Your room code</span><b id="newCode"></b><button type="button" class="ghostbtn" id="copyCode" aria-label="Copy room code" title="Copy">⧉</button><button type="button" class="ghostbtn" id="reroll" aria-label="New code" title="New code">↻</button></div></div>
          <div class="mode join" hidden><input id="cd" maxlength="16" autocapitalize="characters" autocomplete="off" placeholder="e.g. TIGER-4821" enterkeyhint="go"></div>`}
          <div class="records"></div>
          <div class="err" role="alert"></div>
          <button type="button" class="go" id="go">${invited ? "Join the room" : "Create room"}</button>
          <div id="fsTip">For full screen: tap <b>Share</b> → <b>Add to Home Screen</b>, then open the room from its icon.</div>
        </section>
      </div>`
    const nm = el.querySelector("#nm"); nm.value = localStorage.ir_name || ""
    // my records, from this device (coaster best, Ludo + card wins)
    { const R = JSON.parse(localStorage.ir_records || "{}"), lw = JSON.parse(localStorage.ir_ludoWins || "{}"), name = localStorage.ir_name || ""
      const items = [["Coaster best", localStorage.ir_coinBest ? "रु " + (+localStorage.ir_coinBest).toLocaleString() : "—"], ["Ludo wins", name && lw[name] ? lw[name] : "—"],
        ["Call Break", R.callbreak ? `${R.callbreak.won}/${R.callbreak.played}` : "—"], ["Jhatpat", R.jhatpat ? `${R.jhatpat.won}/${R.jhatpat.played}` : "—"]]
      if (items.some(([, v]) => v !== "—")) el.querySelector(".records").innerHTML = items.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join("") }
    const picker = characterPicker(el.querySelector(".pick"), { kind: localStorage.ir_kind, colour: localStorage.ir_colour, name: () => nm.value.trim() })
    nm.addEventListener("input", () => picker.refresh())
    let mode = "create", code = newCode()
    const setCode = () => { const b = el.querySelector("#newCode"); if (b) b.textContent = code }
    setCode(); el.querySelector("#reroll")?.addEventListener("click", () => { code = newCode(); setCode() })
    el.querySelector("#copyCode")?.addEventListener("click", async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(code); b.textContent = "✓"; setTimeout(() => b.textContent = "⧉", 1400) } catch { err("Copy didn't work — the code is " + code) } })
    el.querySelectorAll(".seg button").forEach((b) => b.onclick = () => {
      mode = b.dataset.m; el.querySelectorAll(".seg button").forEach((x) => x.className = x === b ? "on" : "")
      el.querySelector(".mode.create").hidden = mode !== "create"; el.querySelector(".mode.join").hidden = mode !== "join"
      el.querySelector("#go").textContent = mode === "create" ? "Create room" : "Join room"; if (mode === "join") el.querySelector("#cd").focus()
    })
    const cd = el.querySelector("#cd"); if (cd) { cd.value = localStorage.ir_room || ""; cd.addEventListener("input", () => cd.value = cleanCode(cd.value)); cd.addEventListener("blur", () => cd.value = canonCode(cd.value)) }
    const err = (m) => { el.querySelector(".err").textContent = m || "" }
    const submit = () => {
      const name = nm.value.trim(); if (!name) { err("Type your name first"); nm.focus(); return }
      const room = invited || (mode === "create" ? code : canonCode(cd.value)); if (cd) cd.value = room; if (room.length < 4) { err("Room codes are at least 4 letters"); cd?.focus(); return }
      localStorage.ir_name = name; localStorage.ir_kind = picker.kind; localStorage.ir_colour = picker.colour; localStorage.ir_room = room
      picker.dispose(); resolve({ name, colour: picker.colour, kind: picker.kind, room, created: !invited && mode === "create" })
    }
    el.querySelector("#go").onclick = submit
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") submit() })
  })
}
