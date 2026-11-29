// On-screen interface for the bed card games (cards.js): seats + settings, your hand (big, tappable, playable cards lift
// and glow), player chips by their places, bidding, colour picker, झटपट! button, round scores, back-to-my-seat, guides.
import { icon } from "./icons.js?v=20261130093910"
import * as THREE from "three"
import { cardImg, legalFor, GAMES, jpCol, jpVal, cbSuit } from "./cards.js?v=20261130093910"
import { JHEX } from "./cardart.js?v=20261130093910"

const $ = (s) => document.querySelector(s)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
const el = (id, cls, parent = document.body) => { let e = document.getElementById(id); if (!e) { e = document.createElement("div"); e.id = id; if (cls) e.className = cls; parent.appendChild(e) } return e }
const COLNAME = { R: "Red", B: "Blue", G: "Green", Y: "Yellow" }, COLHEX = { R: JHEX.red, B: JHEX.blue, G: JHEX.green, Y: JHEX.yellow }

export function cardsUI({ camera, toast, touch, goToSeat, eyeNow, me }) {
  const v = new THREE.Vector3()
  const ui = {
    // ---------------- seats + settings (before the game)
    cardsPanel(t) {
      const p0 = $("#cardsPanel"); if (!t) { p0?.remove(); return }
      const p = el("cardsPanel", "cpanel"), g = GAMES[t.game], host = t.isHost(), mine = t.mySeat
      const seatRow = (s) => { const o = t.seats[s]
        return `<div class="cseat"><span class="cdot">${s + 1}</span><span class="cname">${o ? esc(o.name) + (o.id === me().id ? " <i>you</i>" : "") : `<span class="mut">${t.game === "jhatpat" && !t.settings.fill ? "empty" : "Computer"}</span>`}</span>
          ${!o && mine < 0 ? `<button class="btn sm primary" data-sit="${s}">Sit here</button>` : ""}${o?.id === me().id ? `<button class="btn sm" data-sit="-1">Leave</button>` : ""}</div>` }
      const set = t.game === "callbreak"
        ? `<div class="cset"><span>Rounds</span><div class="seg small">${[1, 3, 5].map((n) => `<button data-k="rounds" data-v="${n}" class="${t.settings.rounds === n ? "on" : ""}" ${host ? "" : "disabled"}>${n}</button>`).join("")}</div></div>`
        : `<div class="cset"><span>Play to</span><div class="seg small">${[[0, "1 round"], [300, "300 pts"]].map(([n, l]) => `<button data-k="target" data-v="${n}" class="${t.settings.target === n ? "on" : ""}" ${host ? "" : "disabled"}>${l}</button>`).join("")}</div></div>
           <div class="cset"><span>Computer players</span><div class="seg small">${[[true, "On"], [false, "Off"]].map(([n, l]) => `<button data-k="fill" data-v="${n}" class="${t.settings.fill === n ? "on" : ""}" ${host ? "" : "disabled"}>${l}</button>`).join("")}</div></div>`
      p.innerHTML = `<div class="chead"><b>${g.title}</b> <span class="nep">${g.nep}</span><button class="x" data-x="1" aria-label="Close">${icon("close", 18)}</button></div>
        <p class="mut">${host ? "Pick your place. Empty places are played by the computer." : `Pick your place — ${esc(t.nameOf(t.host))} starts the game.`}</p>
        ${[0, 1, 2, 3].map(seatRow).join("")}${set}
        <div class="row"><button class="btn" data-rules="1">How to play</button>${host ? `<button class="btn primary" data-go="1">Deal the cards</button>` : ""}</div>`
      p.onclick = (e) => { const d = e.target.closest("button")?.dataset; if (!d) return
        if (d.sit !== undefined) t.sit(+d.sit); if (d.go) t.begin(); if (d.rules) ui.cardsGuide(t.game); if (d.x) p.remove()
        if (d.k) t.setSetting(d.k, d.k === "fill" ? d.v === "true" : +d.v) }
    },
    // ---------------- everything during play
    cardsHUD(t, ev) {
      const st = t.st, my = t.mySeat, hand = el("cardHand", "chand"), ctl = el("cardCtl", "cctl"), ban = el("cardBanner", "cbanner")
      document.body.classList.toggle("cardplay", !!(t.open && st && st.hands && t.mySeat >= 0))
      if (!t.open || !st || !st.hands) { hand.innerHTML = ""; ctl.innerHTML = ""; ban.style.display = "none"; $("#cardChips")?.replaceChildren(); $("#cardScores")?.remove(); $("#cardSeatBtn")?.remove(); return }
      // banner: whose turn, what to do
      const turnName = t.who(st.turn), myTurn = st.turn === my && my >= 0
      let msg = ""
      if (t.game === "callbreak") msg = st.phase === "bid" ? (myTurn ? "Your call — how many tricks will you win?" : `${turnName} is calling…`)
        : st.phase === "play" || st.phase === "sweep" ? (myTurn && st.phase === "play" ? (st.trick.length ? "Your turn — follow suit, beat it if you can" : "Your lead — play any card") : `${turnName} to play`) : ""
      else msg = st.phase === "color" ? (myTurn ? "Choose a colour" : `${turnName} is choosing a colour`) : st.phase === "play" ? (myTurn ? (st.drew ? "Play the card you drew, or keep it" : "Your turn — match the colour or the symbol") : `${turnName} to play`) : ""
      const colourChip = t.game === "jhatpat" && st.color ? `<span class="ccol" style="background:${COLHEX[st.color] || "#888"}"></span>` : ""
      ban.innerHTML = msg ? `${colourChip}${esc(msg)}${t.game === "callbreak" ? `<span class="mut"> · round ${st.round}/${st.rounds}</span>` : st.target ? `<span class="mut"> · to ${st.target}</span>` : ""}` : ""
      ban.style.display = msg ? "flex" : "none"; ban.classList.toggle("mine", myTurn)
      // my hand
      const legal = new Set(legalFor(t))
      if (my >= 0) {
        const big = localStorage.ir_cardsize === "large", ov = big ? 0.5 : 0.62     // large print: bigger cards, overlapped a bit more
        const cards = st.hands[my], n = cards.length, w = Math.min(touch ? (big ? 100 : 74) : (big ? 128 : 96), (innerWidth - 40) / Math.max(4, n * ov + 1), big ? innerHeight * 0.3 / 1.4 : 999)
        hand.style.setProperty("--cw", w + "px"); hand.style.setProperty("--mo", big ? -0.25 : -0.19); document.documentElement.style.setProperty("--handh", Math.round(w * 1.4 + 44) + "px")
        hand.innerHTML = cards.map((c, i) => { const ang = (i - (n - 1) / 2) * Math.min(4, 40 / n)
          return `<button class="hc ${legal.has(c) ? "ok" : myTurn && (st.phase === "play") ? "no" : ""}" data-c="${c}" style="--a:${ang}deg;--dy:${(Math.abs(ang) * 0.5).toFixed(1)}px;z-index:${i + 1}" aria-label="${c}"><img src="${cardImg(t.game, c)}" alt="" draggable="false"></button>` }).join("")
        hand.onclick = (e) => { const b = e.target.closest(".hc"); if (!b) return; const c = b.dataset.c
          if (!legal.has(c)) { if (myTurn && st.phase === "play") { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); toast(t.game === "callbreak" ? "Follow the led suit (and beat it if you can)" : "That card doesn't match") } return }
          b.classList.add("fly"); t.act("play", c) }
      } else hand.innerHTML = ""
      // controls: bid / colour / draw / keep / झटपट!
      let c = ""
      if (myTurn && t.game === "callbreak" && st.phase === "bid") {
        c = `<div class="cbox"><b>Your call</b><span class="mut">How many tricks will you win this round?</span><div class="bids">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<button class="bid" data-bid="${n}">${n}</button>`).join("")}</div></div>` }
      if (myTurn && t.game === "jhatpat" && st.phase === "color") {
        c = `<div class="cbox"><b>Choose a colour</b><div class="cols">${"RBGY".split("").map((k) => `<button class="colb" data-col="${k}" style="background:${COLHEX[k]}" aria-label="${COLNAME[k]}"></button>`).join("")}</div></div>` }
      if (myTurn && t.game === "jhatpat" && st.phase === "play") {
        if (!st.drew && !legal.size) c = `<button class="btn primary big" data-draw="1">Draw a card</button>`
        else if (st.drew) c = `<button class="btn big" data-pass="1">Keep it · pass</button>` }
      if (t.game === "jhatpat" && st.call && st.call.seat === my && !st.call.done) c += `<button class="jcall" data-call="1">झटपट!</button>`
      ctl.innerHTML = c
      ctl.onclick = (e) => { const d = e.target.closest("button")?.dataset; if (!d) return
        if (d.bid) t.act("bid", +d.bid); if (d.col) t.act("color", d.col); if (d.draw) t.act("draw"); if (d.pass) t.act("pass"); if (d.call) t.act("call") }
      // chips content
      const chips = el("cardChips", "")
      chips.innerHTML = [0, 1, 2, 3].map((s) => { if (s === my || (t.game === "jhatpat" && !st.active?.[s])) return ""
        const info = t.game === "callbreak" ? (st.bids?.[s] != null ? `call ${st.bids[s]} · won ${st.tricks[s]}` : "calling…") : `${st.hands[s].length} card${st.hands[s].length === 1 ? "" : "s"}`
        return `<div class="cchip ${st.turn === s ? "turn" : ""}" data-s="${s}"><b>${esc(t.who(s))}</b><span>${info}</span></div>` }).join("")
      if (my >= 0 && t.game === "callbreak" && st.bids?.[my] != null) chips.insertAdjacentHTML("beforeend", `<div class="cchip me" data-s="me"><b>You</b><span>call ${st.bids[my]} · won ${st.tricks[my]}</span></div>`)
      // scores at the end of a round / game
      if (st.phase === "roundEnd" || st.phase === "over") ui.cardsScores(t); else $("#cardScores")?.remove()
    },
    cardsScores(t) {
      const st0 = t.st
      if (st0.phase === "over" && !st0._recorded && t.mySeat >= 0) { st0._recorded = true                  // my record (start screen)
        const tot = (i) => t.game === "callbreak" ? st0.scores[i].reduce((a, b) => a + b, 0) : st0.scores[i], best = [0, 1, 2, 3].sort((a, b) => tot(b) - tot(a))[0]
        const R = JSON.parse(localStorage.ir_records || "{}"); R[t.game] = R[t.game] || { played: 0, won: 0 }; R[t.game].played++; if (best === t.mySeat) R[t.game].won++
        localStorage.ir_records = JSON.stringify(R) }
      const st = t.st, s = el("cardScores", "cscores"), over = st.phase === "over", seats = [0, 1, 2, 3].filter((i) => t.game === "callbreak" || st.active[i])
      let body = ""
      if (t.game === "callbreak") { const tot = (i) => +st.scores[i].reduce((a, b) => a + b, 0).toFixed(1), rank = seats.slice().sort((a, b) => tot(b) - tot(a))
        body = `<table><tr><th></th>${st.scores[0].map((_, r) => `<th>R${r + 1}</th>`).join("")}<th>Total</th></tr>${rank.map((i, k) => `<tr class="${k === 0 && over ? "win" : ""}"><td>${k === 0 && over ? icon("trophy", 16) + " " : ""}${esc(t.who(i))}</td>${st.scores[i].map((x) => `<td class="${x < 0 ? "neg" : ""}">${x}</td>`).join("")}<td><b>${tot(i)}</b></td></tr>`).join("")}</table>` }
      else { const rank = seats.slice().sort((a, b) => st.scores[b] - st.scores[a])
        body = `<p><b>${esc(t.who(st.winner))}</b> is out first — +${st.roundPts} points</p><table><tr><th></th><th>Cards left</th><th>Total</th></tr>${rank.map((i, k) => `<tr class="${k === 0 && over ? "win" : ""}"><td>${k === 0 && over ? icon("trophy", 16) + " " : ""}${esc(t.who(i))}</td><td>${st.hands[i].length}</td><td><b>${st.scores[i]}</b></td></tr>`).join("")}</table>` }
      s.innerHTML = `<h3>${over ? "Final scores" : `Round ${st.round} done`}</h3>${body}<div class="row">${over ? (t.isHost() ? `<button class="btn primary" data-again="1">Play again</button>` : `<span class="mut">Waiting for ${esc(t.nameOf(t.host))}…</span>`) : `<span class="mut">Next round in a moment…</span>`}<button class="btn" data-hide="1">Hide</button></div>`
      s.onclick = (e) => { const d = e.target.closest("button")?.dataset; if (!d) return; if (d.again) t.again(); if (d.hide) s.remove() }
    },
    // ---------------- every frame: chips follow their places, back-to-seat pill
    cardsChips(t) {
      const chips = $("#cardChips"), banEl = $("#cardBanner"), banB = banEl && banEl.style.display !== "none" && banEl.offsetHeight ? banEl.getBoundingClientRect().bottom : 0
      if (chips && t.open) for (const ch of chips.children) {
        const s = ch.dataset.s; if (s === "me") { ch.style.transform = "none"; ch.style.left = "calc(12px + env(safe-area-inset-left))"; ch.style.top = "auto"; ch.style.bottom = `calc(var(--handh, ${touch ? 148 : 178}px) + 4px + env(safe-area-inset-bottom))`; continue }   // corner: never over the thrown cards
        v.copy(t.C).addScaledVector(t.seatDir(+s), 0.31); v.y += 0.03; v.project(camera)
        const off = v.z > 1 || Math.abs(v.x) > 1.8 || Math.abs(v.y) > 1.8;   // a little off screen: pinned to the edge, still shown
        ch.style.display = off ? "none" : "grid"
        // kept fully on screen; a chip pushed against the top becomes a slim one-line tag under the banner (off the cards)
        const y = (1 - v.y) / 2 * innerHeight, edge = y < (banB || 52) + 52; ch.classList.toggle("edge", edge)
        const w = ch.offsetWidth / 2 + 8, h = ch.offsetHeight
        ch.style.left = Math.max(w, Math.min(innerWidth - w, (v.x + 1) / 2 * innerWidth)) + "px"
        ch.style.top = (edge ? (banB || 52) + 4 : Math.max((banB || 52) + h + 6, Math.min(innerHeight - 8, y))) + "px" }
      const my = t.mySeat, pill = $("#cardSeatBtn")
      if (t.open && my >= 0) { const far = eyeNow().distanceTo(t.seatPose(my).p) > 0.3
        if (far && !pill) { const b = document.createElement("button"); b.id = "cardSeatBtn"; b.className = "btn primary seatpill"; b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V6a5 5 0 0 1 10 0v5"/><rect x="4" y="11" width="16" height="5" rx="2"/><path d="M7 16v4M17 16v4"/></svg> Back to my seat'; b.onclick = (e) => { e.stopPropagation(); goToSeat(t.seatPose(t.mySeat)) }; document.body.appendChild(b) }
        if (!far && pill) pill.remove() } else pill?.remove()
    },
    cardsToSeat(pose, auto) { const far = eyeNow().distanceTo(pose.p) > 0.3; if (far || !auto) goToSeat(pose) },
    cardsGuide(game) {
      const rows = game === "callbreak"
        ? [["🃏", "13 cards each", "spades ♠ are trumps — they beat every other suit"], ["🎯", "Call", "say how many tricks you'll win (1–8)"], ["↪️", "Follow suit", "play the led suit and beat it if you can; if you have none, you must trump with a spade"],
           ["🏆", "Trick", "highest spade wins, otherwise the highest card of the led suit"], ["➕", "Score", "made your call: call + 0.1 for each extra · missed it: minus your call"]]
        : [["🎨", "Match", "play a card of the same colour or the same number / symbol"], ["⏭️", "Actions", "Skip · Reverse · +2 makes the next player draw two and miss a turn"], ["🌈", "Wild", "choose the colour · Wild +4: next player draws four"],
           ["🂠", "Stuck?", "draw a card — if it plays, you may play it"], ["📣", "झटपट!", "tap it as soon as you're down to one card, or draw two"], ["🏁", "Win", "first to empty their hand scores the cards left in everyone's hands"]]
      const s = el("cardGuide", "cguide")
      s.innerHTML = `<div class="sheet" style="opacity:1;transform:none"><button class="x" aria-label="Close">${icon("close", 18)}</button><h2>How to play ${GAMES[game].title} <span class="nep">${GAMES[game].nep}</span></h2>
        <div class="help">${rows.map(([e, k, d]) => `<div><span class="he">${e}</span><b>${k}</b><span>${d}</span></div>`).join("")}</div><button class="btn primary wide">Got it</button></div>`
      s.onclick = (e) => { if (e.target === s || e.target.closest("button")) { localStorage["ir_guide_" + game] = "1"; s.remove() } }
    },
  }
  return ui
}
