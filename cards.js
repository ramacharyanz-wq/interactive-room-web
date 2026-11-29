// Card games on the bed (owner 30 Nov 2026): Call Break and Jhatpat (his UNO-style game), his designs (cardart.js).
// The folded blanket slides to the foot of the bed, the game's mat unrolls on the duvet, four places round it. Whoever
// starts the game is the referee: deals, applies every move, plays the computer seats, and broadcasts the table; players
// send requests (bid / play / draw / colour / call). Your hand is on screen (big, tappable); everyone else's cards, the
// tricks, the piles are 3D cards on the mat. Plan: CARDS_PLAN.md.
import * as THREE from "three"
import { cbCardSVG, cbBackSVG, cbMatSVG, jpCardSVG, jpBackSVG, jpMatSVG, svgTexture, svgURL, JHEX, SUIT_SYM } from "./cardart.js?v=20261129235305"
import { play as sfx, preload as sfxPreload } from "./sfx.js?v=20261129235305"

const C0 = new THREE.Vector3(0.73, 0.70, 2.26), MAT = 0.62, CW = 0.063, CH = 0.088
const SEAT_DIR = [[0, -1], [-1, 0], [0, 1], [1, 0]]                         // foot · window-wall side · pillows · room side
const GAMES = { callbreak: { title: "Call Break", nep: "कल ब्रेक" }, jhatpat: { title: "Jhatpat", nep: "झटपट" } }
const rnd = (n) => Math.floor(Math.random() * n)
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))

// =============================================================== Call Break rules
const CB_R = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"], CB_S = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" }
const cbRank = (c) => CB_R.indexOf(c.slice(0, -1)), cbSuit = (c) => c.slice(-1)
const cbSort = (h) => h.sort((a, b) => "SHCD".indexOf(cbSuit(a)) - "SHCD".indexOf(cbSuit(b)) || cbRank(b) - cbRank(a))
function cbWinning(trick) {                                       // index in trick of the card currently winning
  const led = cbSuit(trick[0].card); let best = 0
  for (let i = 1; i < trick.length; i++) { const a = trick[best].card, b = trick[i].card
    if (cbSuit(b) === "S" && cbSuit(a) !== "S") best = i
    else if (cbSuit(b) === cbSuit(a) && cbRank(b) > cbRank(a) && (cbSuit(b) === led || cbSuit(b) === "S")) best = i }
  return best
}
export function cbLegal(hand, trick) {
  if (!trick.length) return hand.slice()
  const led = cbSuit(trick[0].card), win = trick[cbWinning(trick)].card, trumped = cbSuit(win) === "S" && led !== "S"
  const ofLed = hand.filter((c) => cbSuit(c) === led)
  if (ofLed.length) { if (trumped) return ofLed; const over = ofLed.filter((c) => cbRank(c) > cbRank(win)); return over.length ? over : ofLed }
  const sp = hand.filter((c) => cbSuit(c) === "S")
  if (sp.length) { if (!trumped) return sp; const over = sp.filter((c) => cbRank(c) > cbRank(win)); return over.length ? over : hand.slice() }
  return hand.slice()
}
function cbNew(settings) {
  return { game: "callbreak", rounds: settings.rounds || 5, round: 0, dealer: rnd(4), scores: [[], [], [], []], phase: "deal" }
}
function cbDeal(st) {
  const deck = shuffle(CB_R.flatMap((r) => "SHDC".split("").map((s) => r + s))); st.round++; st.dealer = (st.dealer + 1) % 4
  st.hands = [0, 1, 2, 3].map((i) => cbSort(deck.slice(i * 13, i * 13 + 13))); st.bids = [null, null, null, null]; st.tricks = [0, 0, 0, 0]
  st.trick = []; st.turn = (st.dealer + 1) % 4; st.phase = "bid"; st.last = null; st.won = []
}
function cbAIBid(hand) {
  let t = 0; const by = (s) => hand.filter((c) => cbSuit(c) === s)
  for (const s of "HDC") { const h = by(s), r = h.map(cbRank); if (r.includes(12)) t += 1; if (r.includes(11) && h.length >= 2 && h.length <= 5) t += 0.7; if (r.includes(10) && h.length >= 3 && h.length <= 4) t += 0.3; if (h.length <= 1) t += by("S").length >= 3 ? 0.6 : 0 }
  const sp = by("S").map(cbRank); t += sp.filter((r) => r >= 10).length * 0.85 + Math.max(0, sp.length - 3) * 0.6
  return Math.max(1, Math.min(8, Math.round(t)))
}
function cbAIPlay(st, s) {
  const hand = st.hands[s], legal = cbLegal(hand, st.trick), need = st.bids[s] - st.tricks[s], low = (a) => a.slice().sort((x, y) => cbRank(x) - cbRank(y) || (cbSuit(x) === "S") - (cbSuit(y) === "S"))
  if (!st.trick.length) {
    if (need > 0) { const ace = legal.find((c) => cbRank(c) === 12 && cbSuit(c) !== "S"); if (ace) return ace }
    const ns = legal.filter((c) => cbSuit(c) !== "S"); return low(ns.length ? ns : legal)[0]
  }
  const wins = legal.filter((c) => cbWinning([...st.trick, { card: c }]) === st.trick.length)
  if (need > 0 && wins.length) return low(wins)[0]
  const loses = legal.filter((c) => !wins.includes(c)); return low(loses.length ? loses : legal)[0]
}
function cbScore(bid, got) { return got >= bid ? +(bid + 0.1 * (got - bid)).toFixed(1) : -bid }

// =============================================================== Jhatpat rules
const JP_COL = { R: "red", B: "blue", G: "green", Y: "yellow", W: "wild" }
const jpCol = (c) => c[0], jpVal = (c) => c.slice(1).split("#")[0]
function jpDeck() {
  const d = []; let n = 0
  for (const c of "RBGY") { d.push(c + "0#" + n++); for (const v of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "reverse", "draw2"]) { d.push(c + v + "#" + n++); d.push(c + v + "#" + n++) } }
  for (let i = 0; i < 4; i++) { d.push("Wwild#" + n++); d.push("Wwild4#" + n++) }
  return shuffle(d)
}
export const jpPlayable = (st, c) => jpCol(c) === "W" || jpCol(c) === st.color || jpVal(c) === jpVal(st.discard[st.discard.length - 1])
const jpPoints = (c) => /^\d$/.test(jpVal(c)) ? +jpVal(c) : jpCol(c) === "W" ? 50 : 20
const jpSort = (h) => h.sort((a, b) => "RBGYW".indexOf(jpCol(a)) - "RBGYW".indexOf(jpCol(b)) || jpVal(a).localeCompare(jpVal(b), "en", { numeric: true }))
function jpNew(settings, seated) {
  return { game: "jhatpat", target: settings.target || 0, round: 0, scores: [0, 0, 0, 0], active: seated, phase: "deal" }
}
function jpDeal(st) {
  st.deck = jpDeck(); st.round++; st.hands = [0, 1, 2, 3].map((i) => (st.active[i] ? jpSort(st.deck.splice(0, 7)) : []))
  let top; do { top = st.deck.pop(); if (!/^\d$/.test(jpVal(top))) st.deck.unshift(top) } while (!/^\d$/.test(jpVal(top)))
  st.discard = [top]; st.color = jpCol(top); st.dir = 1; st.turn = st.active.indexOf(true); st.phase = "play"; st.drew = null; st.call = null; st.last = null; st.winner = null
}
function jpNext(st, from = st.turn, steps = 1) { let s = from; for (let k = 0; k < steps; k++) { do { s = (s + st.dir + 4) % 4 } while (!st.active[s]) } return s }
function jpDraw(st, s, n) {
  const got = []
  for (let i = 0; i < n; i++) { if (!st.deck.length) { const top = st.discard.pop(); st.deck = shuffle(st.discard); st.discard = [top] } if (st.deck.length) got.push(st.deck.pop()) }
  st.hands[s].push(...got); jpSort(st.hands[s]); return got
}
function jpAIColor(hand) { const n = { R: 0, B: 0, G: 0, Y: 0 }; for (const c of hand) if (n[jpCol(c)] !== undefined) n[jpCol(c)]++; return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0] }
function jpAIPick(st, s) {
  const hand = st.hands[s], ok = hand.filter((c) => jpPlayable(st, c)); if (!ok.length) return null
  const nxt = jpNext(st, s), danger = st.hands[nxt].length <= 2
  const score = (c) => { const v = jpVal(c), w = jpCol(c) === "W"
    if (danger && (v === "draw2" || v === "wild4" || v === "skip")) return 100
    if (w) return hand.length <= 2 ? 50 : -10
    return (jpCol(c) === st.color ? 10 : 0) + (/^\d$/.test(v) ? +v : 12) }
  return ok.sort((a, b) => score(b) - score(a))[0]
}

// =============================================================== the table
export class CardTable {
  constructor({ scene, room, camera, net, me, nameOf, toast, ui, isHere }) {
    Object.assign(this, { scene, room, camera, net, me, nameOf, toast, ui, isHere })
    this.open = false; this.game = null; this.host = null; this.seats = [null, null, null, null]; this.st = null; this.settings = { rounds: 5, target: 0, fill: true }
    this.k = 0; this.cards = new Map(); this.tweens = []; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root)
    this.prepBed(); sfxPreload("cardPlace", "cardSlide", "cardShove", "cardFan", "cardShuffle", "packOpen", "packTake")
    this.send("want")
  }
  // ---------------- the bed: where the mat sits, the blanket that moves aside
  prepBed() {
    this.room.updateMatrixWorld(true)
    const down = new THREE.Raycaster(); down.far = 1.5; let top = 0.69
    for (const [dx, dz] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
      down.set(new THREE.Vector3(C0.x + dx, 1.4, C0.z + dz), new THREE.Vector3(0, -1, 0))
      const h = down.intersectObject(this.room, true).find((x) => /Duvet|Mattress|RamBed/.test(pathOf(x.object)) && !/Blanket|Pillow|Cushion/.test(pathOf(x.object)))
      if (h) top = Math.max(top, h.point.y) }
    this.C = new THREE.Vector3(C0.x, top + 0.004, C0.z)
    const bl = this.room.getObjectByName("BlanketFolded") || this.room.getObjectByName("Blanket")
    if (bl) { const w0 = bl.matrixWorld.clone(), b = new THREE.Box3().setFromObject(bl); const dz = 1.30 - b.min.z
      this.blanket = { o: bl, w0, w1: new THREE.Matrix4().makeTranslation(0, 0.002, dz).multiply(w0) } }
    this.mat = new THREE.Mesh(new THREE.PlaneGeometry(MAT, MAT), new THREE.MeshStandardMaterial({ color: 0xd6d2cc, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }))
    this.mat.rotation.set(-Math.PI / 2, 0, Math.PI); this.mat.position.copy(this.C); this.root.add(this.mat)
  }
  seatDir(s) { const [x, z] = SEAT_DIR[s]; return new THREE.Vector3(x, 0, z) }
  seatYaw(s) { const d = this.seatDir(s); return Math.atan2(d.x, d.z) }                 // card "bottom" toward its player
  /** the view from a seat: behind the mat edge, looking down across it */
  seatPose(s) { const d = this.seatDir(s); return { p: this.C.clone().addScaledVector(d, 0.40).add(new THREE.Vector3(0, 0.36, 0)), target: this.C.clone().addScaledVector(d, -0.02) } }
  get mySeat() { return this.seats.findIndex((x) => x?.id === this.me.id) }
  isHost() { return this.host === this.me.id }
  send(op, body = {}) { this.net?.send("act", { what: "cards", op, ...body }) }

  // ---------------- open / close
  start(game) {
    this.game = game; this.host = this.me.id; this.seats = [null, null, null, null]; this.st = null
    this.setOpen(true); this.send("open", { host: this.host, game, settings: this.settings }); this.ui.cardsPanel(this)
    if (!localStorage["ir_guide_" + game] && !this.ui.noHelp) setTimeout(() => this.ui.cardsGuide(game), 900)
  }
  end(hostHere = true) { if (!this.open) return; if (this.isHost() || !hostHere) { this.send("close"); this.close(); this.toast(`${GAMES[this.game].title} packed away`) } else this.send("end") }
  quit() { const s = this.mySeat; if (s < 0) return; if (this.isHost()) this.onAct({ op: "quit", from: this.me.id }); else this.send("quit"); this.toast("You left the game — the computer plays your seat") }
  close() { this.setOpen(false); this.clearCards(); this.st = null; this.ui.cardsPanel(null); this.ui.cardsHUD(this) }
  setOpen(on) {
    if (on && !this.open) { sfx("packOpen", { vol: 0.6 }); const t = svgTexture("mat-" + this.game, this.game === "callbreak" ? cbMatSVG() : jpMatSVG(), 1024, 1024, 8)
      if (this.game === "callbreak") t.repeat.set(1200 / 1320, 1200 / 1320), t.offset.set(60 / 1320, 60 / 1320)
      this.mat.material.map = t; this.mat.material.needsUpdate = true }
    this.open = on; if (on) this.root.visible = true
  }
  snapshot() { return { host: this.host, game: this.game, seats: this.seats, st: this.st, settings: this.settings } }

  // ---------------- network
  onAct(m) {
    if (m.op === "open") { if (this.open && this.game !== m.game) this.clearCards(); this.game = m.game; this.host = m.host; this.settings = m.settings || this.settings; this.seats = [null, null, null, null]; this.st = null
      this.setOpen(true); this.ui.cardsPanel(this); this.toast(`${this.nameOf(m.from)} opened ${GAMES[m.game].title} on the bed`) }
    if (m.op === "close") { this.close(); this.toast("The cards are packed away") }
    if (m.op === "snap" && m.to === this.me.id) { Object.assign(this, { host: m.host, game: m.game, seats: m.seats, settings: m.settings }); this.setOpen(true); this.st = m.st; if (!m.st) this.ui.cardsPanel(this); this.render(); this.ui.cardsHUD(this) }
    if (m.op === "seats") { this.seats = m.seats; this.settings = m.settings || this.settings; if (!this.open && m.game) { this.game = m.game; this.host = m.from; this.setOpen(true) } if (!this.st) this.ui.cardsPanel(this) }
    if (m.op === "state") { if (!this.open) { this.game = m.st.game; this.host = m.from; this.setOpen(true) } this.receive(m) }
    if (!this.isHost()) return
    if (m.op === "want" && this.open) this.send("snap", { to: m.from, ...this.snapshot() })
    if (m.op === "end" && this.open) { this.toast(`${this.nameOf(m.from)} ended the game`); this.end() }
    if (m.op === "sit" && !this.st) { this.seats = this.seats.map((x) => (x?.id === m.from ? null : x)); if (m.seat >= 0 && !this.seats[m.seat]) this.seats[m.seat] = { id: m.from, name: this.nameOf(m.from) }
      this.send("seats", { seats: this.seats, settings: this.settings, game: this.game }); this.ui.cardsPanel(this) }
    if (m.op === "quit") { this.seats = this.seats.map((x) => (x?.id === m.from ? null : x)); this.send("seats", { seats: this.seats, settings: this.settings, game: this.game }); if (this.st) this.kick() }
    if (m.op === "req" && this.st) { const s = this.seats.findIndex((x) => x?.id === m.from); if (s >= 0) this.handle(s, m.a, m.v) }
  }
  sit(seat) { if (this.isHost()) this.onAct({ op: "sit", seat, from: this.me.id }); else this.send("sit", { seat }) }
  setSetting(k, v) { if (!this.isHost()) return; this.settings[k] = v; this.send("seats", { seats: this.seats, settings: this.settings, game: this.game }); this.ui.cardsPanel(this) }
  /** my move (bid / play / draw / pass / color / call) → referee */
  act(a, v) { const s = this.mySeat; if (s < 0 || !this.st) return; if (this.isHost()) this.handle(s, a, v); else this.send("req", { a, v }) }

  // ---------------- referee
  begin() {
    if (this.game === "callbreak") { this.st = cbNew(this.settings); cbDeal(this.st) }
    else { const seated = [0, 1, 2, 3].map((i) => !!this.seats[i] || this.settings.fill); if (seated.filter(Boolean).length < 2) { this.toast("Jhatpat needs at least 2 players — sit a friend or turn on computer players"); return } this.st = jpNew(this.settings, seated); jpDeal(this.st) }
    this.ui.cardsPanel(null); this.publish({ ev: "deal" }); this.kick()
  }
  publish(ev = {}) { this.lastAct = performance.now(); const m = { st: this.st, ...ev }; this.send("state", m); this.receive(m) }
  human(s) { return !!this.seats[s] }
  kick() {                                                        // schedule whatever the computer seats / timers need next
    clearTimeout(this.timer); const st = this.st; if (!st || st.phase === "over") return
    if (st.phase === "roundEnd") { this.timer = setTimeout(() => this.nextRound(), 6500); return }
    if (this.game === "jhatpat" && st.call && !st.call.done) { const left = st.call.until - Date.now()
      if (!this.human(st.call.seat)) { this.timer = setTimeout(() => this.handle(st.call.seat, "call"), 500 + rnd(900)); return }
      if (left > 0) { this.timer = setTimeout(() => this.kick(), left + 30); return }
      const got = jpDraw(st, st.call.seat, 2); st.call.done = true; this.publish({ ev: "penalty", seat: st.call.seat, n: got.length }); this.kick(); return }
    if (!this.human(st.turn)) this.timer = setTimeout(() => this.aiMove(), 650 + rnd(500))
  }
  aiMove() {
    const st = this.st, s = st.turn; if (!st || this.human(s)) return
    if (this.game === "callbreak") { if (st.phase === "bid") this.handle(s, "bid", cbAIBid(st.hands[s])); else if (st.phase === "play") this.handle(s, "play", cbAIPlay(st, s)) }
    else if (st.phase === "play") { const c = jpAIPick(st, s); if (c) this.handle(s, "play", c); else if (!st.drew) this.handle(s, "draw"); else this.handle(s, "pass") }
    else if (st.phase === "color") this.handle(s, "color", jpAIColor(st.hands[s]))
  }
  handle(s, a, v) {
    const st = this.st; if (!st) return
    if (this.game === "callbreak") {
      if (a === "bid" && st.phase === "bid" && st.turn === s) { st.bids[s] = Math.max(1, Math.min(8, +v || 1)); st.turn = (s + 1) % 4
        if (st.bids.every((b) => b != null)) { st.phase = "play"; st.turn = (st.dealer + 1) % 4 } this.publish({ ev: "bid", seat: s, v: st.bids[s] }); this.kick(); return }
      if (a === "play" && st.phase === "play" && st.turn === s && cbLegal(st.hands[s], st.trick).includes(v)) {
        st.hands[s] = st.hands[s].filter((c) => c !== v); st.trick.push({ seat: s, card: v })
        if (st.trick.length < 4) { st.turn = (s + 1) % 4; this.publish({ ev: "play", seat: s, card: v }); this.kick(); return }
        const w = st.trick[cbWinning(st.trick)].seat; st.tricks[w]++; st.last = { trick: st.trick, winner: w }; st.won.push(...st.trick.map((t) => ({ card: t.card, by: w })))
        this.publish({ ev: "play", seat: s, card: v }); st.trick = []; st.turn = w; st.phase = "sweep"
        clearTimeout(this.timer); this.timer = setTimeout(() => {
          if (st.hands.every((h) => !h.length)) { for (let i = 0; i < 4; i++) st.scores[i].push(cbScore(st.bids[i], st.tricks[i])); st.phase = st.round >= st.rounds ? "over" : "roundEnd" } else st.phase = "play"
          this.publish({ ev: "sweep", winner: w }); this.kick() }, 1300)
        return }
      return
    }
    // jhatpat
    if (a === "call" && st.call && st.call.seat === s && !st.call.done) { st.call.done = true; st.call.ok = true; this.publish({ ev: "call", seat: s }); this.kick(); return }
    if (st.turn !== s) return
    if (a === "color" && st.phase === "color") { st.color = "RBGY".includes(v) ? v : "R"; st.phase = "play"; this.finishPlay(s, st.pendingCard); return }
    if (st.phase !== "play") return
    if (a === "draw" && !st.drew) { const got = jpDraw(st, s, 1); st.drew = got[0] || null; const playable = st.drew && jpPlayable(st, st.drew)
      this.publish({ ev: "draw", seat: s, n: 1 }); if (!playable) { st.drew = null; st.turn = jpNext(st, s); this.publish({ ev: "turn" }) } this.kick(); return }
    if (a === "pass" && st.drew) { st.drew = null; st.turn = jpNext(st, s); this.publish({ ev: "turn" }); this.kick(); return }
    if (a === "play" && st.hands[s].includes(v) && jpPlayable(st, v) && (!st.drew || v === st.drew)) {
      st.hands[s] = st.hands[s].filter((c) => c !== v); st.discard.push(v); st.drew = null
      if (jpCol(v) === "W") { st.phase = "color"; st.pendingCard = v; this.publish({ ev: "play", seat: s, card: v }); this.kick(); return }
      st.color = jpCol(v); this.publish({ ev: "play", seat: s, card: v }); this.finishPlay(s, v)
    }
  }
  finishPlay(s, v) {
    const st = this.st, val = jpVal(v), others = () => st.active.filter(Boolean).length
    if (!st.hands[s].length) {                                      // out! round over
      const pts = st.hands.reduce((t, h) => t + h.reduce((a, c) => a + jpPoints(c), 0), 0); st.scores[s] += pts; st.winner = s; st.roundPts = pts
      st.phase = !st.target || st.scores[s] >= st.target ? "over" : "roundEnd"; this.publish({ ev: "out", seat: s, pts }); this.kick(); return }
    if (st.hands[s].length === 1) st.call = { seat: s, until: Date.now() + 3200, done: false }
    let skip = 0
    if (val === "skip") skip = 1
    if (val === "reverse") { if (others() === 2) skip = 1; else st.dir = -st.dir }
    if (val === "draw2" || val === "wild4") { const victim = jpNext(st, s); jpDraw(st, victim, val === "draw2" ? 2 : 4); skip = 1; st.last = { victim, n: val === "draw2" ? 2 : 4 } }
    st.turn = jpNext(st, s, 1 + skip); this.publish({ ev: "turn", fx: val, by: s }); this.kick()
  }
  nextRound() { const st = this.st; if (!st) return; if (this.game === "callbreak") cbDeal(st); else jpDeal(st); this.publish({ ev: "deal" }); this.kick() }
  again() { if (!this.isHost()) return; this.begin() }

  // ---------------- everyone: show the table
  receive(m) {
    const prev = this.st; this.st = m.st; const st = m.st
    if (m.ev === "deal") { sfx("cardShuffle", { vol: 0.6 }); for (let i = 0; i < 6; i++) sfx("cardSlide", { vol: 0.35, delay: 0.25 + i * 0.09 }); this.clearCards(); this.ui.cardsPanel(null) }
    if (m.ev === "play") sfx("cardPlace", { vol: 0.65 })
    if (m.ev === "sweep") { sfx("cardShove", { vol: 0.55 }); if (st.last) this.toast(`${this.who(st.last.winner)} takes the trick`) }
    if (m.ev === "draw" || m.ev === "penalty") { for (let i = 0; i < (m.n || 1); i++) sfx("cardSlide", { vol: 0.45, delay: i * 0.12 }); if (m.ev === "penalty") this.toast(`${this.who(m.seat)} forgot to call झटपट — draws 2`) }
    if (m.ev === "call") { this.toast(`${this.who(m.seat)}: झटपट!`); sfx("cardFan", { vol: 0.6 }) }
    if (m.ev === "turn" && m.fx === "draw2" && st.last) this.toast(`${this.who(st.last.victim)} draws 2 and misses a turn`)
    if (m.ev === "turn" && m.fx === "wild4" && st.last) this.toast(`${this.who(st.last.victim)} draws 4 and misses a turn`)
    if (m.ev === "turn" && m.fx === "skip") this.toast("Skipped!")
    if (m.ev === "turn" && m.fx === "reverse") this.toast("Reverse!")
    if (m.ev === "bid") this.toast(`${this.who(m.seat)} calls ${m.v}`)
    this.render(m.ev === "deal")
    this.ui.cardsHUD(this, m.ev)
    // my turn: bring me to my seat
    const mine = this.mySeat >= 0 && st && st.turn === this.mySeat && (st.phase === "play" || st.phase === "bid" || st.phase === "color")
    if (mine && !this.wasMine) this.ui.cardsToSeat(this.seatPose(this.mySeat), true)
    this.wasMine = mine
  }
  who(s) { const o = this.seats[s]; return o ? (o.id === this.me.id ? "You" : o.name) : `Computer ${s + 1}` }

  // ---------------- 3D cards: every visible card has an id → target transform; tween from where it was
  texFor(id, face) {
    if (!face) return this.game === "callbreak" ? svgTexture("cb-back", cbBackSVG()) : svgTexture("jp-back", jpBackSVG())
    if (this.game === "callbreak") { const r = id.slice(0, -1), s = CB_S[id.slice(-1)]; return svgTexture("cb-" + id, cbCardSVG(r, s)) }
    const col = JP_COL[jpCol(id)], v = jpVal(id); return svgTexture("jp-" + col + v, jpCardSVG(col === "wild" ? "red" : col, v))
  }
  card(id) {
    let c = this.cards.get(id)
    if (!c) { const g = new THREE.Group(), geo = new THREE.PlaneGeometry(CW, CH)
      const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6 })), b = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6, map: this.texFor(id, false) }))
      b.rotation.y = Math.PI; b.position.z = -0.0003; g.add(f, b); g.userData = { id, f }; this.root.add(g); c = { g, face: null }; this.cards.set(id, c) }
    return c
  }
  clearCards() { for (const c of this.cards.values()) c.g.removeFromParent(); this.cards.clear(); this.tweens = [] }
  place(id, pos, yaw, faceUp, from, lift = 0.03) {
    const c = this.card(id), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(faceUp ? -Math.PI / 2 : Math.PI / 2, 0, faceUp ? -yaw : yaw + Math.PI, "YXZ"))
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0))
    const fq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); const yq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    const target = yq.clone().multiply(faceUp ? fq : new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI)))
    if (faceUp && c.face !== true) { c.g.userData.f.material.map = this.texFor(id, true); c.g.userData.f.material.needsUpdate = true; c.face = true }
    if (!c.placed && from) { c.g.position.copy(from); c.g.quaternion.copy(target) }
    if (!c.placed && !from) { c.g.position.copy(pos); c.g.quaternion.copy(target) }
    c.placed = true; c.seen = this.frameNo
    const p0 = c.g.position.clone(), q0 = c.g.quaternion.clone()
    if (p0.distanceTo(pos) < 0.0005 && q0.angleTo(target) < 0.01) return
    this.tweens = this.tweens.filter((t) => t.c !== c); this.tweens.push({ c, p0, p1: pos.clone(), q0, q1: target, t: 0, len: 0.34 + Math.min(0.3, p0.distanceTo(pos) * 0.8), lift })
  }
  render(fresh) {
    const st = this.st; this.frameNo = (this.frameNo || 0) + 1; if (!st || !st.hands) return
    const C = this.C, my = this.mySeat, y0 = C.y + 0.001
    const at = (s, out, side = 0) => { const d = this.seatDir(s), r = new THREE.Vector3(d.z, 0, -d.x); return C.clone().addScaledVector(d, out).addScaledVector(r, side).setY(y0) }
    // other players' hands: a fan of backs at their edge of the mat (mine is on screen)
    for (let s = 0; s < 4; s++) { const n = st.hands[s].length; for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * Math.min(0.018, 0.22 / Math.max(1, n)), id = "h" + s + "_" + i
      if (s === my) continue
      this.place(id, at(s, 0.245, off).setY(y0 + i * 0.0004), this.seatYaw(s) + off * 2, false, fresh ? C.clone().setY(y0 + 0.05) : null) } }
    if (this.game === "callbreak") {
      st.trick?.forEach((t, i) => this.place(t.card, at(t.seat, 0.075, (i % 2 ? 0.006 : -0.006)).setY(y0 + 0.002 + i * 0.0006), this.seatYaw(t.seat) + (i - 1.5) * 0.12, true, at(t.seat, 0.26).setY(y0 + 0.06)))
      if (st.phase === "sweep" && st.last) st.last.trick.forEach((t, i) => this.place(t.card, at(t.seat, 0.075).setY(y0 + 0.002 + i * 0.0006), this.seatYaw(t.seat) + (i - 1.5) * 0.12, true, at(t.seat, 0.26).setY(y0 + 0.06)))
      const onTable = new Set([...(st.trick || []), ...(st.phase === "sweep" && st.last ? st.last.trick : [])].map((t) => t.card))
      st.won?.forEach((w, i) => { if (onTable.has(w.card)) return; const k = st.won.slice(0, i).filter((x) => x.by === w.by).length; this.place(w.card, at(w.by, 0.18, 0.15).setY(y0 + k * 0.0005), this.seatYaw(w.by) + 0.3, false, null) })
    } else {
      const dk = Math.min(st.deck?.length || 0, 14); for (let i = 0; i < dk; i++) this.place("deck_" + i, C.clone().add(new THREE.Vector3(-0.072, 0, 0)).setY(y0 + i * 0.0005), 0.05 * Math.sin(i * 7), false, null)
      const top = st.discard.slice(-6); top.forEach((c, i) => this.place(c, C.clone().add(new THREE.Vector3(0.072, 0, 0)).setY(y0 + 0.002 + i * 0.0005), (hashA(c) - 0.5) * 0.6, true, st.turn != null ? null : null))
    }
    for (const [id, c] of this.cards) if (c.seen !== this.frameNo) { c.g.removeFromParent(); this.cards.delete(id) }
  }
  // ---------------- per frame
  tick(dt) {
    // referee watchdog: a computer seat (or a timer) must never stall the table
    const st = this.st
    if (this.isHost() && st && st.phase !== "over" && st.phase !== "sweep" && performance.now() - (this.lastAct || 0) > 2600 && !this.human(st.turn) && (st.phase !== "roundEnd")) { this.lastAct = performance.now(); this.aiMove() }
    this.k += ((this.open ? 1 : 0) - this.k) * Math.min(1, dt * 3)
    if (!this.open && this.k < 0.01) this.root.visible = false
    const e = this.k * this.k * (3 - 2 * this.k)
    this.mat.scale.set(Math.max(0.001, e), 1, 1); this.mat.position.x = this.C.x - (1 - e) * MAT / 2
    if (this.blanket) { const w = new THREE.Matrix4(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q = new THREE.Quaternion(), s3 = new THREE.Vector3()
      this.blanket.w0.decompose(p0, q, s3); this.blanket.w1.decompose(p1, q, s3); const p = p0.clone().lerp(p1, e); p.y += Math.sin(Math.PI * e) * 0.04
      w.compose(p, q, s3); setWorld(this.blanket.o, w) }
    for (let i = this.tweens.length - 1; i >= 0; i--) { const t = this.tweens[i]; t.t += dt; const q = Math.min(1, t.t / t.len), ee = 1 - Math.pow(1 - q, 3)
      t.c.g.position.lerpVectors(t.p0, t.p1, ee); t.c.g.position.y += Math.sin(Math.PI * q) * t.lift; t.c.g.quaternion.slerpQuaternions(t.q0, t.q1, ee); if (q >= 1) this.tweens.splice(i, 1) }
    this.ui.cardsChips?.(this)
  }
}
function hashA(s) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000 }
function pathOf(o) { let p = ""; for (let x = o; x; x = x.parent) p = "/" + x.name + p; return p }
function setWorld(o, world) { o.parent.updateWorldMatrix(true, false); const l = o.parent.matrixWorld.clone().invert().multiply(world); l.decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true) }

// =============================================================== helpers the on-screen UI uses
export const cardImg = (game, id) => {
  if (game === "callbreak") return svgURL(cbCardSVG(id.slice(0, -1), CB_S[id.slice(-1)]))
  const col = JP_COL[jpCol(id)], v = jpVal(id); return svgURL(jpCardSVG(col === "wild" ? "red" : col, v))
}
export const legalFor = (table) => {
  const st = table.st, s = table.mySeat; if (!st || s < 0 || st.turn !== s) return []
  if (table.game === "callbreak") return st.phase === "play" ? cbLegal(st.hands[s], st.trick) : []
  if (st.phase !== "play") return []
  return st.hands[s].filter((c) => jpPlayable(st, c) && (!st.drew || c === st.drew))
}
export { GAMES, JP_COL, jpCol, jpVal, cbSuit }
