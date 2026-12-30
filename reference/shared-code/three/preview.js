// Where the large preview of a card goes: right beside the card it belongs to, as large as the window allows; above it for cards at the
// bottom of the window (your hand). Shared by every game app: it knows no game. Fix it here too when you fix it in an app.
const GAP = 14, EDGE = 12;
// r: the card on the screen { left, top, right, bottom }; ratio: width / height of the preview. Returns the style of a position:fixed box.
export function besideCard(r, ratio, W = window.innerWidth, H = window.innerHeight){
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
  let h = Math.min(H * .84, 900), w = Math.min(h * ratio, W * .46); const above = r.top - GAP - EDGE;
  let left, top, side;
  if(cy > H * .68 && above > H * .5){ w = Math.min(w, above * ratio); h = w / ratio; left = clamp(cx - w / 2, EDGE, W - EDGE - w); top = r.top - GAP - h; side = 'above'; }
  else {
    const roomR = W - r.right - GAP - EDGE, roomL = r.left - GAP - EDGE, right = roomR >= w || roomR >= roomL;
    w = Math.min(w, Math.max(roomR, roomL, 240)); h = w / ratio; left = clamp(right ? r.right + GAP : r.left - GAP - w, EDGE, W - EDGE - w); top = clamp(cy - h / 2, EDGE, H - EDGE - h); side = right ? 'right' : 'left';
  }
  return { side, style: { left: left + 'px', top: top + 'px', width: w + 'px', transformOrigin: `${cx - left}px ${cy - top}px` } };
}
