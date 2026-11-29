// The in-room interface (29 Nov 2026 pro pass): a clean top bar — room chip (tap: people) + Invite · Play · Photos ·
// Menu — and one sheet component for every panel: a centred card on a computer, a bottom sheet on a phone held upright,
// a side panel on a phone held sideways. Everything is ≥ 44 px to touch, closes with ✕, Esc or a tap outside.
import { characterPicker } from "./lobby.js?v=20261130093910"
import { CAST } from "./crew.js?v=20261130093910"
import { icon } from "./icons.js?v=20261130093910"

const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild }
const ICON = {
  invite: '<svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-8 0M12 15c-4.4 0-8 2-8 4.5V21h16v-1.5c0-2.5-3.6-4.5-8-4.5Z"/><path d="M19 3v6M16 6h6"/></svg>',
  play: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 10.5v4M6 12.5h4"/><circle cx="16" cy="11.5" r="1"/><circle cx="17.5" cy="14" r="1"/></svg>',
  photos: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.4c2 .7 3.5 2.6 3.5 5.6"/></svg>',
}
const STATUS = (p) => p.riding ? "riding the coaster" : p.ludo ? "playing Ludo" : p.aarti ? "at the shrine" : p.fan === false ? "landed" : "flying"

export class Shell {
  constructor(api) {
    this.api = api
    const top = h(`<div id="topbar">
      <button class="chip" id="roomChip" aria-label="People in the room">${ICON.people}<span class="rc"></span><span class="count"></span></button>
      <div class="spacer"></div>
      <button class="ib ludo" data-s="ludo" aria-label="Ludo options" hidden>${icon("dice", 20)}<span>Ludo</span></button>
      <button class="ib cards" data-s="cards" aria-label="Card game options" hidden>${icon("cards", 20)}<span>Cards</span></button>
      <button class="ib" data-s="invite" aria-label="Invite friends">${ICON.invite}<span>Invite</span></button>
      <button class="ib" data-s="play" aria-label="Play a game">${ICON.play}<span>Play</span></button>
      <button class="ib" data-s="photos" aria-label="Photos and wallpapers">${ICON.photos}<span>Photos</span></button>
      <button class="ib" data-s="menu" aria-label="Menu">${ICON.menu}<span>Menu</span></button></div>`)
    document.body.appendChild(top); this.top = top
    top.querySelector("#roomChip").onclick = () => this.open("people")
    top.querySelectorAll(".ib").forEach((b) => b.onclick = () => this.open(b.dataset.s))
    addEventListener("keydown", (e) => { if (e.key === "Escape" && this.sheet) { e.stopImmediatePropagation(); this.close() } }, true)
    setInterval(() => this.refreshChip(), 700); this.refreshChip()
    if (api.created) setTimeout(() => this.open("invite", { fresh: true }), 1200)
    else if (!localStorage.ir_coached && !api.noHelp) setTimeout(() => this.open("help", { first: true }), 1500)
  }
  hide(on) { this.top.style.visibility = on ? "hidden" : "" }
  refreshChip() { const lb = this.top.querySelector(".ludo"); lb.hidden = !this.api.ludoState().open; const cs = this.api.cardsState(); const cb = this.top.querySelector(".cards"); cb.hidden = !cs.open; if (cs.open) cb.querySelector("span").textContent = cs.title; const n = this.api.players().length; this.top.querySelector(".rc").textContent = this.api.code; this.top.querySelector(".count").textContent = n === 1 ? "just you" : `${n} here` }

  // ---------------------------------------------------------------- sheets
  open(kind, opt = {}) {
    this.close()
    const el = h(`<div class="sheetwrap"><div class="sheet" role="dialog" aria-modal="true"><button class="x" aria-label="Close">${icon("close", 18)}</button><div class="body"></div></div></div>`)
    el.onclick = (e) => { if (e.target === el) this.close() }; el.querySelector(".x").onclick = () => this.close()
    document.body.appendChild(el); this.sheet = el; this.kind = kind
    requestAnimationFrame(() => el.classList.add("in"))
    this["s_" + kind](el.querySelector(".body"), opt)
  }
  close() { const el = this.sheet; if (!el) return; this.sheet = null; this.onClose?.(); this.onClose = null; el.classList.remove("in"); setTimeout(() => el.remove(), 220) }
  inviteLink() { return `${location.origin}${location.pathname}?room=${encodeURIComponent(this.api.code)}` }

  s_invite(b, { fresh }) {
    const link = this.inviteLink(), text = `Come hang out in my Interactive Room — room ${this.api.code}`
    b.innerHTML = `<h2>${fresh ? "Your room is ready" : "Invite friends"}</h2><p class="sub">Anyone with this link joins your room — on a phone, tablet or computer.</p>
      <div class="bigcode">${this.api.code}<button class="btn sm" id="cpc" style="margin-left:12px;vertical-align:middle;font:600 13px system-ui;letter-spacing:0">Copy code</button></div>
      <div class="linkrow"><input readonly value="${link}"><button class="btn" id="cp">Copy</button></div>
      <div class="row"><button class="btn primary" id="sh">Share invite…</button><a class="btn" id="wa" href="https://wa.me/?text=${encodeURIComponent(text + " " + link)}" target="_blank" rel="noopener">WhatsApp</a></div>
      ${fresh ? `<button class="btn ghost wide" id="ok">Start exploring</button>` : ""}`
    const copy = async () => { try { await navigator.clipboard.writeText(link); this.api.toast("Invite link copied") } catch { b.querySelector("input").select() } }
    b.querySelector("#cp").onclick = copy
    b.querySelector("#cpc").onclick = async (e) => { try { await navigator.clipboard.writeText(this.api.code); e.target.textContent = "Copied ✓"; setTimeout(() => e.target.textContent = "Copy code", 1500) } catch {} }
    b.querySelector("#sh").onclick = async () => { if (navigator.share) { try { await navigator.share({ title: "Interactive Room", text, url: link }) } catch {} } else copy() }
    b.querySelector("#ok")?.addEventListener("click", () => { this.close(); if (!localStorage.ir_coached) setTimeout(() => this.open("help", { first: true }), 250) })
  }
  s_ludo(b) {
    const L = this.api.ludoState()
    b.innerHTML = `<h2>Ludo</h2><p class="sub">${L.started ? "A game is in progress." : "Players are choosing colours."}${L.seated ? ` You're playing <b>${L.colour}</b>.` : ""}</p>
      <div class="menu">
        ${L.canEnd ? `<button class="mi danger" data-a="end"><span><b>End the game for everyone</b><span>${L.host ? "the board packs away" : "asks the player who started it"}</span></span></button>` : ""}
        ${L.seated && L.started ? `<button class="mi" data-a="quit"><span><b>Leave my seat</b><span>the computer plays your colour</span></span></button>` : ""}
        <button class="mi" data-a="go"><span><b>Go to the board</b></span><span class="chev">›</span></button>
      </div><button class="btn wide" id="keep">Keep playing</button>`
    b.querySelector("#keep").onclick = () => this.close()
    b.querySelectorAll("[data-a]").forEach((x) => x.onclick = () => {
      const a = x.dataset.a
      if (a === "end" && (L.host || confirm("End the Ludo game for everyone?"))) this.api.ludoEnd()
      if (a === "quit") this.api.ludoQuit(); if (a === "go") this.api.play("ludo"); this.close()
    })
  }
  s_cards(b) {
    const C = this.api.cardsState(); if (!C.open) return this.close()
    b.innerHTML = `<h2>${C.title}</h2><p class="sub">${C.started ? "A game is in progress on the bed." : "Players are choosing places."}</p>
      <div class="menu">
        ${C.seated || !C.started ? `<button class="mi" data-a="seat"><span><b>${C.seated ? "Back to my seat" : "Choose a place"}</b><span>${C.seated ? "glide back to your place at the mat" : "sit at the mat"}</span></span><span class="chev">›</span></button>` : ""}
        <button class="mi" data-a="rules"><span><b>How to play</b></span><span class="chev">›</span></button>
        ${C.seated && C.started ? `<button class="mi" data-a="quit"><span><b>Leave my seat</b><span>the computer plays your place</span></span></button>` : ""}
        ${C.canEnd ? `<button class="mi danger" data-a="end"><span><b>End the game for everyone</b><span>${C.host ? "the cards and the mat pack away" : "asks the player who started it"}</span></span></button>` : ""}
      </div><button class="btn wide" id="keep">Keep playing</button>`
    b.querySelector("#keep").onclick = () => this.close()
    b.querySelectorAll("[data-a]").forEach((x) => x.onclick = () => { const a = x.dataset.a; this.close()
      if (a === "seat") this.api.cardsSeat(); if (a === "rules") this.api.cardsRules(); if (a === "quit") this.api.cardsQuit()
      if (a === "end" && (C.host || confirm("End the card game for everyone?"))) this.api.cardsEnd() })
  }
  s_people(b) {
    const draw = () => {
      const ps = this.api.players()
      b.innerHTML = `<h2>In the room · ${ps.length}</h2><div class="list">${ps.map((p) => `
        <div class="person"><i style="background:${p.colour}"></i><div class="pn"><b>${esc(p.name)}${p.me ? " <span class='you'>you</span>" : ""}</b><span>${CAST.find((c) => c.kind === p.kind)?.animal || ""} · ${STATUS(p)}</span></div>
        ${p.me ? "" : `<button class="btn sm" data-go="${p.id}">Go to</button>`}</div>`).join("")}</div>
        <button class="btn primary wide" id="inv">Invite more friends</button>`
      b.querySelectorAll("[data-go]").forEach((x) => x.onclick = () => { this.api.goTo(x.dataset.go); this.close() })
      b.querySelector("#inv").onclick = () => this.open("invite")
    }
    draw(); const t = setInterval(() => this.kind === "people" && this.sheet ? draw() : clearInterval(t), 1500)
  }
  s_play(b) {
    const g = this.api.games()
    const card = (id, emoji, title, sub, state) => `<button class="game" data-g="${id}" ${state ? "" : ""}><span class="ge">${emoji}</span><span class="gt"><b>${title}</b><span>${sub}</span></span><span class="gs">${state || ""}</span></button>`
    b.innerHTML = `<h2>Play</h2><div class="games">
      ${card("callbreak", icon("spade", 30), "Call Break", "4 players on the bed · spades are trumps", g.callbreak)}
      ${card("jhatpat", icon("cards", 30), "Jhatpat", "Match colour or number · shout झटपट!", g.jhatpat)}
      ${card("ludo", icon("dice", 30), "Ludo", "Up to 4 players · computer fills empty seats", g.ludo)}
      ${card("coaster", icon("coaster", 30), "Roller coaster", "Ride the room · catch the रु coins", g.coaster)}
      ${card("aarti", icon("diya", 30), "Do aarati", "Light the diya · play the aarati", g.aarti)}</div>
      <p class="hint">Tip: the brass PLAY lever on the desk opens games too.</p>`
    b.querySelectorAll(".game").forEach((x) => x.onclick = () => { if (x.dataset.g === "ludo" && this.api.ludoState().open) return this.open("ludo"); const cs = this.api.cardsState(); if ((x.dataset.g === "callbreak" || x.dataset.g === "jhatpat") && cs.open && cs.game === x.dataset.g) return this.open("cards"); this.close(); this.api.play(x.dataset.g) })
  }
  s_photos(b) {
    const slots = this.api.mediaSlots()
    b.innerHTML = `<h2>Photos & wallpapers</h2><p class="sub">Put your own pictures in the room. Only people with your room code see them.</p>
      <button class="btn primary wide" id="hang" style="margin:0 0 14px">＋ Hang a picture on a wall</button>
      <div class="media">${slots.map((s) => `<div class="mslot"><div class="thumb" data-s="${s.slot}"></div><b>${s.label}</b>
        <div class="row"><button class="btn sm primary" data-ch="${s.slot}">Change</button>${s.custom ? `<button class="btn sm" data-rs="${s.slot}">Reset</button>` : ""}</div></div>`).join("")}</div>`
    const walls = this.api.wallPictures()
    if (walls.length) { const m = b.querySelector(".media"); m.insertAdjacentHTML("beforeend", walls.map((w) => `<div class="mslot"><div class="thumb" data-s="${w.slot}"></div><b>${w.label}</b>
      <div class="row"><button class="btn sm primary" data-ch="${w.slot}">Change</button><button class="btn sm" data-td="${w.slot}">Take down</button></div></div>`).join("")); slots.push(...walls) }
    b.querySelector("#hang").onclick = () => { this.close(); this.api.addWallPicture() }
    b.querySelectorAll("[data-td]").forEach((x) => x.onclick = () => { this.api.takeDownWall(x.dataset.td); this.open("photos") })
    for (const s of slots) { const th = b.querySelector(`.thumb[data-s="${s.slot}"]`), c = this.api.thumb(s.slot); if (c) th.appendChild(c); else th.classList.add("empty") }
    b.querySelectorAll("[data-ch]").forEach((x) => x.onclick = () => { this.close(); this.api.changeMedia(x.dataset.ch) })
    b.querySelectorAll("[data-rs]").forEach((x) => x.onclick = async () => { x.disabled = true; await this.api.resetMedia(x.dataset.rs); this.open("photos") })
  }
  s_menu(b) {
    const st = this.api.settings()
    const tog = (id, label, on, sub = "") => `<button class="mi" data-t="${id}"><span><b>${label}</b>${sub ? `<span>${sub}</span>` : ""}</span><i class="sw ${on ? "on" : ""}"></i></button>`
    b.innerHTML = `<h2>Menu</h2><div class="menu">
      <button class="mi" data-a="char"><span><b>Change character</b><span>${CAST.find((c) => c.kind === this.api.me().kind)?.animal}</span></span><span class="chev">›</span></button>
      <button class="mi" data-a="help"><span><b>How to play</b><span>controls for ${this.api.touch ? "touch" : "mouse & keyboard"}</span></span><span class="chev">›</span></button>
      ${tog("sound", "Sound", st.sound)}
      <div class="mi static"><span><b>Graphics</b><span>Ultra looks best · Battery lasts longest</span></span></div>
      <div class="seg four" data-gfx>${this.api.graphics().list.map((g) => `<button data-g="${g.k}" class="${this.api.graphics().preset === g.k ? "on" : ""}">${g.label}</button>`).join("")}</div>
      <div class="mi static"><span><b>Accent colour</b></span><span class="accs">${["saffron", "ocean", "jade", "violet", "rose"].map((a) => `<button class="acc ${this.api.accent() === a ? "on" : ""}" data-acc="${a}" aria-label="${a}"></button>`).join("")}</span></div>
      <div class="mi static"><span><b>Field of view</b><span>how much of the room you see</span></span></div>
      <div class="seg four" data-fovs>${[[52, "Narrow"], [60, "Normal"], [70, "Wide"], [80, "Extra wide"]].map(([v, l]) => `<button data-fov="${v}" class="${this.api.fov() === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="mi static"><span><b>Cards in your hand</b><span>large print is easier to read on a phone</span></span></div>
      <div class="seg" data-csz>${[["normal", "Normal"], ["large", "Large print"]].map(([v, l]) => `<button data-cs="${v}" class="${this.api.cardSize() === v ? "on" : ""}">${l}</button>`).join("")}</div>
      ${this.api.touch ? "" : tog("scroll", "Reverse scroll", st.scrollRev, "if the wheel moves you the wrong way")}
      ${this.api.canFullscreen ? `<button class="mi" data-a="fs"><span><b>Full screen</b></span><span class="chev">›</span></button>` : ""}
      <button class="mi" data-a="prank"><span><b>Closet prank ${st.armed ? "· armed 🤫" : ""}</b><span>${st.armed ? "tap to disarm" : "arm the ghost in the closet — shh"}</span></span><span class="chev">›</span></button>
      <button class="mi danger" data-a="leave"><span><b>Leave room</b></span></button></div>`
    b.querySelectorAll("[data-g]").forEach((x) => x.onclick = () => { this.api.setGraphics(x.dataset.g); b.querySelectorAll("[data-g]").forEach((y) => y.classList.toggle("on", y === x)) })
    b.querySelectorAll("[data-acc]").forEach((x) => x.onclick = () => { this.api.setAccent(x.dataset.acc); b.querySelectorAll("[data-acc]").forEach((y) => y.classList.toggle("on", y === x)) })
    b.querySelectorAll("[data-cs]").forEach((x) => x.onclick = () => { this.api.setCardSize(x.dataset.cs); b.querySelectorAll("[data-cs]").forEach((y) => y.classList.toggle("on", y === x)) })
    b.querySelectorAll("[data-fov]").forEach((x) => x.onclick = () => { this.api.setFov(+x.dataset.fov); b.querySelectorAll("[data-fov]").forEach((y) => y.classList.toggle("on", y === x)) })
    b.querySelectorAll("[data-t]").forEach((x) => x.onclick = () => { const on = this.api.toggle(x.dataset.t); x.querySelector(".sw").classList.toggle("on", on) })
    b.querySelectorAll("[data-a]").forEach((x) => x.onclick = () => {
      const a = x.dataset.a
      if (a === "char") this.open("char"); if (a === "help") this.open("help"); if (a === "fs") { this.api.fullscreen(); this.close() }
      if (a === "prank") { this.api.prank(); this.close() }
      if (a === "leave") { if (confirm("Leave this room?")) this.api.leave() }
    })
  }
  s_char(b) {
    const me = this.api.me()
    b.innerHTML = `<h2>Your character</h2><div class="charpick pick"></div><button class="btn primary wide" id="save">Use this character</button>`
    const p = characterPicker(b.querySelector(".charpick"), { kind: me.kind, colour: me.colour, name: () => me.name })
    this.onClose = () => p.dispose()
    b.querySelector("#save").onclick = () => { this.api.setCharacter(p.kind, p.colour); this.close() }
  }
  s_help(b, { first }) {
    const t = this.api.touch
    const rows = t ? [["👈", "Left thumb", "anywhere on the left side moves you"], ["👉", "Right thumb", "drag to look around"], ["🤏", "Two fingers", "twist to turn · pinch to glide"], ["👆", "Tap", "anything to use it · any spot to go there"], ["🪁", "▲ ▼ and Land", "fly up and down · land on any surface"]]
      : [["⌨️", "W A S D", "move (Shift = faster)"], ["🖱️", "Drag", "look around · scroll to glide"], ["👆", "Click", "anything to use it · any spot to go there"], ["🪁", "Space / Q", "fly up / down · F lands on any surface"], ["🎲", "Games", "the Play button or the lever on the desk"]]
    b.innerHTML = `<h2>${first ? "Welcome in!" : "How to play"}</h2><p class="sub">You're a tiny paper character floating round a real room.</p>
      <div class="help">${rows.map(([e, k, d]) => `<div><span class="he">${e}</span><b>${k}</b><span>${d}</span></div>`).join("")}</div>
      <button class="btn primary wide" id="got">Got it</button>`
    b.querySelector("#got").onclick = () => { localStorage.ir_coached = "1"; this.close() }
  }
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])) }
