// Stage geometry, in logical pixels of the fixed 960x540 stage. Read by the canvas (src/render.js) and the DOM.
export const STAGE = { w: 960, h: 540 };
export const TABLE = { x: 150, y: 86, w: 660, h: 260, r: 56 };
export const CENTER = { x: 480, y: 220 };
export const SELF_PLATE = { x: 96, y: 404 };

// Where the others sit, by how many there are: the seat after the anchor is on its left, and play goes on clockwise.
// (x, y) is the centre of the name plate; (fx, fy) the fist on the table and `a` its turn in degrees (0 points up the
// stage, away from the bottom edge); (cx, cy) the bottle cap that carries the seat's call; (nx, ny) the tag that counts
// the sticks in the hand once it opens. `side` says where the seat is: a plate on the top edge speaks sideways, and
// the hands on the left are left hands, so that every thumb points away from its tag.
const left = (y, py = y) => ({ x: 92, y: py, fx: 214, fy: y, a: 90, cx: 290, cy: y, nx: 212, ny: y - 49, side: 'left' });
const right = (y, py = y) => ({ x: 868, y: py, fx: 746, fy: y, a: -90, cx: 670, cy: y, nx: 748, ny: y - 49, side: 'right' });
// The top plates start below y 44: the music dock and the sound button own the strip above.
const top = (x) => ({ x, y: 68, fx: x, fy: 142, a: 180, cx: x + 68, cy: 142, nx: x - 56, ny: 138, side: 'top' });
const SPOTS = {
  1: [top(480)],
  2: [left(206), right(206)],
  3: [left(216), top(480), right(216)],
  4: [left(230), top(344), top(616), right(230)],
  5: [left(270), left(156), top(480), right(156), right(270)],
};
const SELF = { ...SELF_PLATE, fx: 480, fy: 300, a: 0, cx: 540, cy: 304, nx: 416, ny: 298, side: 'self', self: true };
// `anchor` is the seat drawn at the bottom of the stage: yours, or the first seat when several people share the phone.
export function seatSpots(count, anchor) {
  const you = anchor >= 0 ? anchor : 0;
  return Array.from({ length: count }, (_, i) => {
    const k = (i - you + count) % count;
    return k === 0 ? SELF : SPOTS[count - 1][k - 1];
  });
}
