// Stage geometry, in logical pixels of the fixed 960x540 stage. Read by the canvas (src/render.js) and the DOM.
export const STAGE = { w: 960, h: 540 };
export const TABLE = { x: 150, y: 86, w: 660, h: 260, r: 56 };
export const CENTER = { x: 480, y: 220 };
export const SELF_PLATE = { x: 96, y: 404 };

// Where the others sit, by how many there are: the seat after the anchor is on its left, and play goes on clockwise.
// (x, y) is the centre of the name plate; (fx, fy) the fist on the table and `a` its turn in degrees (0 points up the
// stage, away from the bottom edge); (cx, cy) the bottle cap that carries the seat's call.
const left = (y, py = y) => ({ x: 92, y: py, fx: 214, fy: y, a: 90, cx: 290, cy: y });
const right = (y, py = y) => ({ x: 868, y: py, fx: 746, fy: y, a: -90, cx: 670, cy: y });
const top = (x) => ({ x, y: 62, fx: x, fy: 140, a: 180, cx: x + 60, cy: 138 });
const SPOTS = {
  1: [top(480)],
  2: [left(206), right(206)],
  3: [left(216), top(480), right(216)],
  4: [left(230), top(352), top(608), right(230)],
  5: [left(276, 282), left(160, 150), top(480), right(160, 150), right(276, 282)],
};
const SELF = { ...SELF_PLATE, fx: 480, fy: 300, a: 0, cx: 540, cy: 304, self: true };
// `anchor` is the seat drawn at the bottom of the stage: yours, or the first seat when several people share the phone.
export function seatSpots(count, anchor) {
  const you = anchor >= 0 ? anchor : 0;
  return Array.from({ length: count }, (_, i) => {
    const k = (i - you + count) % count;
    return k === 0 ? SELF : SPOTS[count - 1][k - 1];
  });
}
