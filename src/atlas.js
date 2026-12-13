// Curved paper contours. The geometry is generated once per isolate, without a canvas loop.
const lines = Array.from({ length: 41 }, (_, i) => {
  const t = i / 40;
  const lift = Math.sin(t * Math.PI) * 47;
  const y = Math.round(148 - t * 95);
  const x = Math.round(8 + 94 * t);
  const end = Math.round(62 + 140 * t);
  return `<path d="M${x} ${y} C${x+110} ${Math.round(y+42-lift)} 235 ${Math.round(-57+300*t)} ${420+Math.round(108*t)} ${end}"/>`;
}).join('');

export const ATLAS = `<svg class="ledger no-print" viewBox="0 0 540 232" aria-hidden="true" fill="none">
  <defs><pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="currentColor" opacity=".23"/></pattern></defs>
  <path fill="url(#dots)" d="M0 12h540v208H0z"/>
  <g stroke="currentColor" stroke-width="1.15" class="engraving">${lines}</g>
  <g stroke="currentColor" stroke-width="1.1"><path d="M4 39h12M10 33v12m480 4h12m-6-6v12M91 197h12m-6-6v12"/></g>
</svg>`;
