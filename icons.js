// One icon set for the whole interface (HIGHEND_PLAN §2): 24×24 line icons, 1.8 px rounded stroke, currentColor.
const P = {
  spade: '<path d="M12 3c-2.2 3.6-7 6.2-7 10a3.6 3.6 0 0 0 6.2 2.5L10 20h4l-1.2-4.5A3.6 3.6 0 0 0 19 13c0-3.8-4.8-6.4-7-10Z"/>',
  cards: '<rect x="3.5" y="6" width="11" height="15" rx="2" transform="rotate(-8 9 13.5)"/><rect x="9.5" y="3" width="11" height="15" rx="2" transform="rotate(8 15 10.5)"/><path d="M15 8.5v4M13 10.5h4"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  coaster: '<path d="M2 18c3 0 3-9 7-9s4 7 7 7 3-6 6-6"/><path d="M5 21v-5M10 21v-9M15 21v-4M20 21v-8"/>',
  diya: '<path d="M4 14c0 3 3.6 5 8 5s8-2 8-5H4Z"/><path d="M12 3c-1.6 2.2-2.2 3.6-2.2 5a2.2 2.2 0 0 0 4.4 0c0-1.4-.6-2.8-2.2-5Z"/><path d="M12 13v-2"/>',
  seat: '<path d="M7 11V6a5 5 0 0 1 10 0v5"/><rect x="4" y="11" width="16" height="5" rx="2"/><path d="M7 16v4M17 16v4"/>',
  rules: '<path d="M5 4h10l4 4v12H5Z"/><path d="M15 4v4h4M8 12h8M8 16h6"/>',
  exit: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 20h8M9.5 17h5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z"/>',
}
export const icon = (name, size = 22) => `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`
