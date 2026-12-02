import { P } from './data.js';
// The water and power modes of Japan, Korea and the PRC: the country's administrative divisions as they are now,
// taken from its regional mode (modes.js latestAdmin), drawn like Taiwan's counties in its water mode
// (reservoir.js): white-edged dashed boundaries and the divisions' names, the large ones first.
export function drawAdmin(ctx, project, { adm, k, font, col, names = true }) {
  if (!adm?.lines) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const path = () => {
    ctx.beginPath();
    for (const line of adm.lines.coordinates) { let pen = false; for (const pt of line) { const q = project(pt); if (!q) { pen = false; continue; } if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; } } }
  };
  path(); ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke();
  ctx.lineWidth = 1.1; ctx.strokeStyle = '#334155'; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
  // names, largest first, none over another (a phone: fewer); off with their own switch
  if (!names) { ctx.restore(); return; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const boxes = [], max = W < 600 ? 12 : 60, size = k >= 6 ? 12 : 11;
  ctx.font = `700 ${size}px ${font}`;
  for (const n of adm.names) {
    if (boxes.length >= max) break;
    const q = project(n.lp); if (!q || q[0] < 0 || q[1] < 0 || q[0] > W || q[1] > H) continue;
    const t = P.name(n.p, col); if (!t || /^\(|^Soviet Union/.test(P.name(n.p, 0))) continue;   // not "(outside Korea)" or a neighbour
    const w = ctx.measureText(t).width + 4, b = [q[0] - w / 2, q[1] - size / 2 - 2, q[0] + w / 2, q[1] + size / 2 + 2];
    if (boxes.some(o => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3])) continue;
    boxes.push(b);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.strokeText(t, q[0], q[1]);
    ctx.fillStyle = 'rgba(30,41,59,0.8)'; ctx.fillText(t, q[0], q[1]);
  }
  ctx.restore();
}
