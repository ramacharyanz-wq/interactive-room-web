// Multiplayer transport for the web room (and the same message shapes the Mac app will speak).
// Two back-ends behind one tiny API:
//   * "local"    — BroadcastChannel: several tabs of one browser on this computer (testing, no server)
//   * "supabase" — Supabase Realtime broadcast over a websocket (real friends, any device, any network)
// Messages are small JSON objects: {t: type, from: id, ...}. Nothing is stored anywhere.
//   hello  {name, colour}            I'm here (answered by everyone with their own hello)
//   pose   {p:[x,y,z], yaw, pitch}   where I am / look (~10 per second)
//   act    {what, ...}               I changed something shared (door, switch, ...)
//   state  {to, room}                the host's full room state for a newcomer
//   bye    {}                        I'm leaving

export function makeId() { return Math.random().toString(36).slice(2, 10) }

export class Net {
  constructor({ mode = "local", room, me, url, key }) {
    this.room = room; this.me = me; this.handlers = {}; this.mode = mode
    if (mode === "local") {
      this.bc = new BroadcastChannel("interactive-room:" + room)
      this.bc.onmessage = (e) => this._in(e.data)
      queueMicrotask(() => this._open())
    } else {
      this._supabase(url, key)
    }
    addEventListener("beforeunload", () => this.send("bye", {}))
  }
  on(t, fn) { (this.handlers[t] ||= []).push(fn); return this }
  send(t, body = {}) {
    const m = { t, from: this.me.id, ...body }
    if (this.mode === "local") this.bc.postMessage(m)
    else if (this.ws?.readyState === 1)
      this.ws.send(JSON.stringify({ topic: this.topic, event: "broadcast", payload: { type: "broadcast", event: "m", payload: m }, ref: String(++this.ref) }))
  }
  _in(m) { if (m && m.from !== this.me.id) (this.handlers[m.t] || []).forEach((fn) => fn(m)) }
  _open() { (this.handlers.open || []).forEach((fn) => fn()) }

  // Supabase Realtime speaks the Phoenix channel protocol: join a topic, then broadcast / receive "broadcast" events.
  _supabase(url, key) {
    this.ref = 0; this.topic = "realtime:interactive-room-" + this.room
    const ws = new WebSocket(url.replace(/^http/, "ws") + "/realtime/v1/websocket?apikey=" + key + "&vsn=1.0.0")
    this.ws = ws
    ws.onopen = () => {
      ws.send(JSON.stringify({ topic: this.topic, event: "phx_join", ref: String(++this.ref),
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: "" }, private: false } } }))
      this.beat = setInterval(() => ws.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++this.ref) })), 25000)
    }
    ws.onmessage = (e) => {
      const f = JSON.parse(e.data)
      if (f.event === "phx_reply" && f.topic === this.topic && f.payload?.status === "ok" && !this.joined) { this.joined = true; this._open() }
      if (f.event === "broadcast" && f.payload?.event === "m") this._in(f.payload.payload)
    }
    ws.onclose = () => { clearInterval(this.beat); this.joined = false; setTimeout(() => this._supabase(url, key), 2000) }
  }
}
