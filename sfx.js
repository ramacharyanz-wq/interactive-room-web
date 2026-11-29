// Recorded sound effects: Kenney "Impact Sounds" (CC0, kenney.nl — free for commercial use, see sfx/License-Kenney-CC0.txt).
// play("metalLight") picks a random take of that family and varies its pitch a little, so repeats never sound copied.
const FAM = {
  metalLight: [0, 1, 2, 3, 4].map((i) => `impactMetal_light_00${i}`),
  metalMedium: [0, 1, 2, 3, 4].map((i) => `impactMetal_medium_00${i}`),
  metalHeavy: ["impactMetal_heavy_000", "impactMetal_heavy_001"],
  plate: [0, 1, 2].map((i) => `impactPlate_light_00${i}`),
  woodHeavy: ["impactWood_heavy_000"],
  plank: ["impactPlank_medium_000", "impactPlank_medium_001"],
}
let ctx = null, base = "sfx/"; const buf = {}, loading = {}
export function sfxBase(b) { base = b }
function ac() { return (ctx ||= new AudioContext()) }
async function load(name) {
  if (buf[name] || loading[name]) return loading[name]
  loading[name] = fetch(base + name + ".m4a").then((r) => r.arrayBuffer()).then((a) => ac().decodeAudioData(a)).then((b) => (buf[name] = b)).catch(() => null)
  return loading[name]
}
export function preload(...fams) { for (const f of fams) for (const n of FAM[f] || []) load(n) }
export function play(fam, { vol = 0.7, rate = 1, spread = 0.08, delay = 0 } = {}) {
  const list = FAM[fam]; if (!list) return
  const name = list[Math.floor(Math.random() * list.length)], b = buf[name]
  if (!b) { load(name); return }
  try {
    const a = ac(), src = a.createBufferSource(), g = a.createGain()
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * spread); g.gain.value = vol
    src.connect(g).connect(a.destination); src.start(a.currentTime + delay)
  } catch {}
}
