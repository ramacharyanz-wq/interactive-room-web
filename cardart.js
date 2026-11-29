// Card + mat art from the owner's Claude Design "3D Game Coins" (Card / CardBack / Mat / JCard / JBack), as SVG.
// svg strings → <img> for the on-screen hand (crisp, vector) and → canvas textures for the 3D cards on the bed.
import * as THREE from "three"
import { FACE_HALF, CB_MAT_SVG } from "./cardart_src.js"

const SERIF = "Georgia, 'Times New Roman', serif", DEVA = "'Kohinoor Devanagari','Noto Sans Devanagari','Noto Serif Devanagari','Nirmala UI','Mangal',sans-serif", SANS = "-apple-system,'Segoe UI',Inter,Roboto,Arial,sans-serif"
const wrap = (inner, w = 250, h = 350) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`

// ---------------------------------------------------------------- Call Break
export const SUITS = ["spades", "hearts", "diamonds", "clubs"], RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
export const SUIT_SYM = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" }
const SUIT = {
  spades: "M50 6 C40 24 8 40 8 62 C8 76 19 84 31 84 C39 84 45 80 47 76 C46 84 42 90 34 95 H66 C58 90 54 84 53 76 C55 80 61 84 69 84 C81 84 92 76 92 62 C92 40 60 24 50 6 Z",
  hearts: "M50 90 C22 66 6 50 6 31 C6 17 17 7 30 7 C40 7 46 13 50 21 C54 13 60 7 70 7 C83 7 94 17 94 31 C94 50 78 66 50 90 Z",
  diamonds: "M50 4 L86 50 L50 96 L14 50 Z",
  clubs: "M31 28 a19 19 0 1 0 38 0 a19 19 0 1 0 -38 0 Z M9 60 a19 19 0 1 0 38 0 a19 19 0 1 0 -38 0 Z M53 60 a19 19 0 1 0 38 0 a19 19 0 1 0 -38 0 Z M46 50 C46 74 42 86 32 95 H68 C58 86 54 74 54 50 Z",
}
const PIPS = { 2: [[50, 0], [50, 100]], 3: [[50, 0], [50, 50], [50, 100]], 4: [[20, 0], [80, 0], [20, 100], [80, 100]], 5: [[20, 0], [80, 0], [50, 50], [20, 100], [80, 100]],
  6: [[20, 0], [80, 0], [20, 50], [80, 50], [20, 100], [80, 100]], 7: [[20, 0], [80, 0], [50, 25], [20, 50], [80, 50], [20, 100], [80, 100]],
  8: [[20, 0], [80, 0], [50, 25], [20, 50], [80, 50], [50, 75], [20, 100], [80, 100]], 9: [[20, 0], [80, 0], [20, 33], [80, 33], [50, 50], [20, 67], [80, 67], [20, 100], [80, 100]],
  10: [[20, 0], [80, 0], [50, 17], [20, 33], [80, 33], [20, 67], [80, 67], [50, 83], [20, 100], [80, 100]] }
const pip = (suit, ink, cx, cy, size, rot = 0) => `<g transform="translate(${cx - size / 2} ${cy - size / 2}) rotate(${rot} ${size / 2} ${size / 2}) scale(${size / 100})"><path d="${SUIT[suit]}" fill="${ink}"/></g>`
export function cbCardSVG(rank, suit) {
  const red = suit === "hearts" || suit === "diamonds", ink = red ? "#C8102E" : "#1E2A5A", uid = rank + suit
  const corner = (rot) => `<g transform="rotate(${rot} 125 175)"><text x="29" y="38" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="25" fill="${ink}" letter-spacing="-0.5">${rank}</text>${pip(suit, ink, 29, 51, 20)}</g>`
  let body = ""
  if (PIPS[rank]) body = PIPS[rank].map(([x, y]) => pip(suit, ink, 52 + x / 100 * 146, 50 + (6 + y * 0.88) / 100 * 250, 40, y > 50 ? 180 : 0)).join("")
  else if (rank === "A") {
    const trump = suit === "spades", sz = trump ? 150 : 110
    body = `<g transform="translate(${125 - sz / 2} ${trump ? 70 : 120}) scale(${sz / 100})"><path d="${SUIT[suit]}" fill="${ink}"/>${trump ? `<path d="M22 66 L36 46 L42 54 L52 36 L64 54 L70 48 L80 66 Z" fill="#FBF7EE"/><path d="M52 36 L47 45 L52 42 L57 46 Z" fill="#1E2A5A"/><circle cx="34" cy="34" r="5" fill="#DC143C"/>` : ""}</g>`
    if (trump) body += `<text x="125" y="252" text-anchor="middle" font-family="${DEVA}" font-weight="700" font-size="18" fill="#DC143C">कल ब्रेक</text><text x="125" y="270" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="11" letter-spacing="2.2" fill="#1E2A5A">TRUMP</text>`
  } else {
    const robe = red ? "#B0122A" : "#1E2A5A", sash = red ? "#1E2A5A" : "#DC143C", veil = red ? "#D8455A" : "#3A4C8C", wash = red ? "rgba(200,16,46,0.07)" : "rgba(30,42,90,0.07)"
    const half = FACE_HALF[rank].replaceAll("{{robe}}", robe).replaceAll("{{sash}}", sash).replaceAll("{{veil}}", veil)
    body = `<defs><pattern id="w${uid}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.5" height="12" fill="${wash}"/></pattern>
      <pattern id="v${uid}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="1.5" height="12" fill="${wash}"/></pattern><clipPath id="c${uid}"><rect x="50" y="52" width="150" height="246" rx="8"/></clipPath></defs>
      <rect x="50" y="52" width="150" height="246" rx="8" fill="#FBF7EE"/><rect x="50" y="52" width="150" height="246" fill="url(#w${uid})"/><rect x="50" y="52" width="150" height="246" fill="url(#v${uid})"/>
      <g clip-path="url(#c${uid})" transform="translate(50 52)"><g id="h${uid}">${half}</g><use href="#h${uid}" transform="rotate(180 75 123)"/><path d="M14 123 H136" stroke="#C9A24A" stroke-width="1.5"/></g>
      <rect x="51" y="53" width="148" height="244" rx="7" fill="none" stroke="#C9A24A" stroke-width="2"/>`
  }
  return wrap(`<rect x="0.5" y="0.5" width="249" height="349" rx="16" fill="#FBF7EE" stroke="#D9CFBF"/><rect x="8" y="8" width="234" height="334" rx="10" fill="none" stroke="#C9A24A" stroke-width="1.5"/>${body}${corner(0)}${corner(180)}`)
}
export function cbBackSVG() {
  return wrap(`<defs><pattern id="d1" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="16" fill="rgba(255,255,255,0.14)"/><rect x="7" width="2" height="16" fill="rgba(220,20,60,0.35)"/></pattern>
    <pattern id="d2" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="2" height="16" fill="rgba(255,255,255,0.14)"/><rect x="7" width="2" height="16" fill="rgba(220,20,60,0.35)"/></pattern></defs>
    <rect x="0.5" y="0.5" width="249" height="349" rx="16" fill="#FBF7EE" stroke="#D9CFBF"/>
    <rect x="11.5" y="11.5" width="227" height="327" rx="10" fill="#003893" stroke="#DC143C" stroke-width="5"/><rect x="14" y="14" width="222" height="322" rx="8" fill="url(#d1)"/><rect x="14" y="14" width="222" height="322" rx="8" fill="url(#d2)"/>
    <rect x="20" y="20" width="210" height="310" rx="6" fill="none" stroke="#C9A24A" stroke-width="1.5"/>
    <circle cx="125" cy="158" r="69" fill="#C9A24A"/><circle cx="125" cy="158" r="66" fill="#DC143C"/><circle cx="125" cy="158" r="62" fill="#FBF7EE"/>
    <g transform="translate(77 110) scale(0.96)"><circle cx="30" cy="30" r="8" fill="#DC143C"/><path d="M6 72 L28 42 L38 54 L56 26 L72 50 L80 42 L94 72 Z" fill="#003893"/><path d="M56 26 L49 37 L55 34 L60 40 L63 37 Z M28 42 L24 48 L28 46 L32 49 Z" fill="#FBF7EE"/><path d="M14 80 H86" stroke="#C9A24A" stroke-width="3" stroke-linecap="round"/></g>
    <rect x="86" y="238" width="78" height="30" rx="15" fill="#FBF7EE" stroke="#C9A24A" stroke-width="2"/><text x="125" y="259" text-anchor="middle" font-family="${DEVA}" font-weight="700" font-size="17" fill="#DC143C">जुवाडे</text>`)
}
export const cbMatSVG = () => CB_MAT_SVG

// ---------------------------------------------------------------- Jhatpat
export const JCOLORS = ["red", "blue", "green", "yellow"]
const JBG = { red: "#C8323F", blue: "#2F5FA8", green: "#2E8A5C", yellow: "#D9A21B", wild: "#1C1B20" }, JDEEP = { red: "#7E1822", blue: "#1A3766", green: "#17543A", yellow: "#8A6206", wild: "#000000" }
export const JHEX = JBG
const EMB = { red: "M12 3 C15 3 17 5.5 17 8 C19.5 8 21 10 21 12.5 C21 15.5 18.5 17 16 16.5 C15.5 19.5 14 21 12 21 C10 21 8.5 19.5 8 16.5 C5.5 17 3 15.5 3 12.5 C3 10 4.5 8 7 8 C7 5.5 9 3 12 3 Z",
  blue: "M1 21 L8.5 7 L12.5 13 L15.5 9 L23 21 Z", green: "M12 2 C19 6 21 13 12 20 C3 13 5 6 12 2 Z", yellow: "M7 12 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z", wild: "M12 2 a10 10 0 1 0 0.01 0 Z" }
const EMBL = { green: "M12 20 V23", yellow: "M12 1.5 V4 M12 20 V22.5 M1.5 12 H4 M20 12 H22.5" }
const ICON = { skip: ["M50 16 a34 34 0 1 0 0.01 0 M26 74 L74 26", ""], reverse: ["M24 58 A27 27 0 0 1 62 27 M76 42 A27 27 0 0 1 38 73", "M56 13 L78 27 L56 41 Z M44 87 L22 73 L44 59 Z"],
  draw2: ["M30 20 h26 a5 5 0 0 1 5 5 v38 a5 5 0 0 1 -5 5 h-26 a5 5 0 0 1 -5 -5 v-38 a5 5 0 0 1 5 -5 Z", "M48 34 h22 a5 5 0 0 1 5 5 v38 a5 5 0 0 1 -5 5 h-22 a5 5 0 0 1 -5 -5 v-38 a5 5 0 0 1 5 -5 Z"] }
const LABEL = { skip: "SKIP", reverse: "REVERSE", draw2: "DRAW TWO", wild: "WILD", wild4: "WILD +4" }, CORNER = { skip: "⊘", reverse: "⇅", draw2: "+2", wild: "W", wild4: "+4" }
export function jpCardSVG(color, value) {
  const wild = value === "wild" || value === "wild4", c = wild ? "wild" : color, bg = JBG[c], deep = JDEEP[c], num = /^[0-9]$/.test(value), cor = num ? value : CORNER[value]
  const emb = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot} 7 7) scale(0.583)"><path d="${EMB[c]}" fill="#fff"/>${EMBL[c] ? `<path d="${EMBL[c]}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : ""}</g>`
  let mid = ""
  if (num) mid = [6, 5, 4, 3, 2, 1].map((k) => `<text x="${122 + k}" y="${206 + k}" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="118" fill="${deep}">${value}</text>`).join("") +
    `<text x="122" y="206" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="118" fill="${bg}">${value}</text><text x="125" y="250" text-anchor="middle" font-family="${DEVA}" font-weight="500" font-size="22" fill="${deep}">${"०१२३४५६७८९"[+value]}</text>`
  else if (!wild) { const [l, f] = ICON[value]
    mid = `<g transform="translate(77 115) scale(0.96)"><g transform="translate(4 4)"><path d="${l}" fill="none" stroke="${deep}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>${f ? `<path d="${f}" fill="${deep}"/>` : ""}</g>
      <path d="${l}" fill="none" stroke="${bg}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>${f ? `<path d="${f}" fill="${bg}"/>` : ""}</g><text x="125" y="238" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="13" letter-spacing="2.3" fill="${deep}">${LABEL[value]}</text>` }
  else mid = `<g transform="translate(73 112) scale(1.04)"><g transform="translate(3 4)" opacity="0.3"><circle cx="50" cy="50" r="44"/></g><path d="M50 50 L50 6 A44 44 0 0 1 94 50 Z" fill="#C8323F"/><path d="M50 50 L94 50 A44 44 0 0 1 50 94 Z" fill="#2F5FA8"/><path d="M50 50 L50 94 A44 44 0 0 1 6 50 Z" fill="#D9A21B"/><path d="M50 50 L6 50 A44 44 0 0 1 50 6 Z" fill="#2E8A5C"/><circle cx="50" cy="50" r="16" fill="#fff"/></g>
    <text x="125" y="238" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="13" letter-spacing="2.3" fill="${deep}">${LABEL[value]}</text>`
  return wrap(`<defs><pattern id="j${c}" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="18" fill="rgba(255,255,255,0.12)"/><rect x="8" width="2" height="18" fill="rgba(0,0,0,0.07)"/></pattern>
      <pattern id="k${c}" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="2" height="18" fill="rgba(255,255,255,0.12)"/></pattern></defs>
    <rect x="0.5" y="0.5" width="249" height="349" rx="16" fill="#fff" stroke="rgba(0,0,0,0.12)"/><rect x="7" y="7" width="236" height="336" rx="10" fill="${bg}"/><rect x="7" y="7" width="236" height="336" rx="10" fill="url(#j${c})"/><rect x="7" y="7" width="236" height="336" rx="10" fill="url(#k${c})"/>
    <ellipse cx="128" cy="179" rx="84" ry="131" fill="rgba(0,0,0,0.22)"/><ellipse cx="125" cy="175" rx="84" ry="131" fill="#fff" stroke="rgba(255,255,255,0.35)" stroke-width="3"/>
    ${mid}
    <text x="28" y="41" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="24" fill="#fff">${cor}</text>${emb(21, 47, 0)}
    <g transform="rotate(180 125 175)"><text x="28" y="41" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="24" fill="#fff">${cor}</text>${emb(21, 47, 0)}</g>`)
}
export function jpBackSVG() {
  return wrap(`<rect x="0.5" y="0.5" width="249" height="349" rx="16" fill="#fff" stroke="rgba(0,0,0,0.12)"/><rect x="7" y="7" width="236" height="336" rx="10" fill="#1C1B20"/>
    <text x="125" y="176" text-anchor="middle" font-family="${DEVA}" font-weight="700" font-size="40" fill="#fff">झटपट</text>
    ${["#C8323F", "#2F5FA8", "#D9A21B", "#2E8A5C"].map((c, i) => `<rect x="${72 + i * 28}" y="196" width="22" height="4" rx="2" fill="${c}"/>`).join("")}
    <text x="127" y="226" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="11" letter-spacing="3.5" fill="rgba(255,255,255,0.6)">JHATPAT</text>`)
}
// a Jhatpat mat to match its back (the design has none): charcoal felt, four colour arcs, centre ring, pile spots, places
export function jpMatSVG() {
  const arc = (a0, a1, r, col, w) => { const p = (a) => [600 + r * Math.cos(a), 600 + r * Math.sin(a)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `<path d="M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>` }
  const cols = ["#C8323F", "#2F5FA8", "#2E8A5C", "#D9A21B"], places = [0, 90, 180, 270]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
    <defs><radialGradient id="g" cx="0.45" cy="0.4" r="0.8"><stop offset="0" stop-color="#2C2B33"/><stop offset="1" stop-color="#17161B"/></radialGradient>
      <pattern id="f" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="none"/><circle cx="1" cy="1" r="0.6" fill="rgba(255,255,255,0.05)"/></pattern></defs>
    <rect width="1200" height="1200" rx="34" fill="url(#g)"/><rect width="1200" height="1200" rx="34" fill="url(#f)"/>
    <rect x="22" y="22" width="1156" height="1156" rx="22" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2" stroke-dasharray="10 8"/>
    ${cols.map((c, i) => arc(i * Math.PI / 2 + 0.12, (i + 1) * Math.PI / 2 - 0.12, 470, c, 18)).join("")}
    ${cols.map((c, i) => arc(i * Math.PI / 2 + 0.25, (i + 1) * Math.PI / 2 - 0.25, 430, c, 4)).join("")}
    <circle cx="600" cy="600" r="250" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="3"/>
    <path d="M600 330 a270 270 0 0 1 240 150" fill="none" stroke="rgba(255,255,255,0.3)" stroke-width="5"/><path d="M842 470 l-6 32 -28 -14 Z" fill="rgba(255,255,255,0.3)"/>
    <path d="M600 870 a270 270 0 0 1 -240 -150" fill="none" stroke="rgba(255,255,255,0.3)" stroke-width="5"/><path d="M358 730 l6 -32 28 14 Z" fill="rgba(255,255,255,0.3)"/>
    <rect x="410" y="510" width="128" height="180" rx="14" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="3" stroke-dasharray="9 7"/>
    <rect x="662" y="510" width="128" height="180" rx="14" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="3" stroke-dasharray="9 7"/>
    <text x="600" y="430" text-anchor="middle" font-family="${DEVA}" font-weight="700" font-size="54" fill="#fff" opacity="0.9">झटपट</text>
    <g>${cols.map((c, i) => `<rect x="${528 + i * 38}" y="452" width="30" height="6" rx="3" fill="${c}"/>`).join("")}</g>
    ${places.map((r, i) => `<g transform="rotate(${r} 600 600)"><rect x="520" y="905" width="160" height="96" rx="14" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.25)" stroke-width="2" stroke-dasharray="8 6"/>
      <text x="600" y="1062" text-anchor="middle" font-family="${DEVA}" font-weight="700" font-size="30" fill="rgba(255,255,255,0.55)">खेलाडी ${"१२३४"[i]}</text></g>`).join("")}
  </svg>`
}

// ---------------------------------------------------------------- SVG → image / canvas / texture (cached)
const imgCache = new Map(), texCache = new Map()
export const svgURL = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
export function svgImage(key, svg) {
  if (imgCache.has(key)) return imgCache.get(key)
  const p = new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = svgURL(svg) }); imgCache.set(key, p); return p
}
/** a texture that fills in as soon as its image is ready (the mesh shows immediately) */
export function svgTexture(key, svg, w = 256, h = 358, aniso = 4) {
  if (texCache.has(key)) return texCache.get(key)
  const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso
  svgImage(key, svg).then((im) => { const g = c.getContext("2d"); g.drawImage(im, 0, 0, w, h); t.needsUpdate = true }).catch(() => {})
  texCache.set(key, t); return t
}
