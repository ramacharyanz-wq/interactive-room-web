// High-end look (HIGHEND_PLAN.md §1), chosen by the graphics preset. The room's walls / bed / carpet carry their lighting
// baked from Blender, so a post-processing chain that re-tone-maps the image washes them out (tested 30 Nov) — instead:
// native MSAA at the preset's sharpness, a light colour grade on the finished frame (GPU-composited CSS filter, no cost
// in the 3D pipeline) and a soft vignette overlay.
//   Battery  1×  · no grade        Balanced 1.5× · grade (phones default)
//   High     2×  · grade + vignette (computers default)      Ultra  native up to 3× · grade + vignette
export const PRESETS = {
  battery: { label: "Battery", pr: 1, grade: false, vig: false },
  balanced: { label: "Balanced", pr: 1.5, grade: true, vig: false },
  high: { label: "High", pr: 2, grade: true, vig: true },
  ultra: { label: "Ultra", pr: 3, grade: true, vig: true },
}
export class PostFX {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera }); this.preset = null
    this.vig = document.createElement("div"); this.vig.id = "vignette"
    this.vig.style.cssText = "position:fixed;inset:0;z-index:2;pointer-events:none;background:radial-gradient(ellipse at 50% 46%, transparent 58%, rgba(10,8,6,.22) 100%);display:none"
    document.body.appendChild(this.vig)
  }
  set(name) {
    const P = PRESETS[name] || PRESETS.high; this.preset = name in PRESETS ? name : "high"
    const r = this.renderer; r.setPixelRatio(Math.min(devicePixelRatio, P.pr)); r.setSize(innerWidth, innerHeight)
    r.domElement.style.filter = P.grade ? "contrast(1.04) saturate(1.07)" : ""
    this.vig.style.display = P.vig ? "block" : "none"
  }
  resize() {}
  render() { this.renderer.render(this.scene, this.camera) }
}
export const defaultPreset = (phone) => localStorage.ir_gfx || (phone ? "balanced" : "high")
