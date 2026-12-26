// The ways the stones take through the air. A way is a list of pieces { ms, at }, where at(part) is the place
// [x, y] after that part of the piece, from 0 to 1. Player 0's stones start downwards from their holes and go
// round the board on the right, player 1's upwards and on the left, as in the game from 1996.

import { below } from '../chance.js';
import { STORES, ownerOf } from './rules.js';

const SPEED = 3;                       // ms per pixel
const LIFT = 50;                       // how far the stones leave the holes
const RIGHT = 550, LEFT = 140;         // where they start to turn
const HOLES = 6, ROUND = 13;           // holes on a side, and places on the way round (without the other's store)

function line([x1, y1], [x2, y2]) {
  return piece(Math.hypot(x2 - x1, y2 - y1), (part) => [x1 + (x2 - x1) * part, y1 + (y2 - y1) * part]);
}

// Part of a circle: 0 degrees is below its middle, 90 right of it, 180 above, 270 left.
function arc([x, y], radius, from, to) {
  return piece(radius * (to - from), (part) => {
    const angle = from + (to - from) * part;
    return [x + radius * Math.sin(angle), y + radius * Math.cos(angle)];
  });
}

// Every piece starts and ends gently.
function piece(length, at) { return { ms: SPEED * length, at: (part) => at(part * part * (3 - 2 * part)) }; }

class Way {
  constructor(start) { this.pieces = []; this.place = start; }

  to(x, y) { this.pieces.push(line(this.place, [x, y])); this.place = [x, y]; return this; }

  // Half a circle, or less, around the middle between here and there.
  around([x, y], end = null) {
    const [x1, y1] = this.place, middle = [(x1 + x) / 2, (y1 + y) / 2], radius = Math.hypot(x - x1, y - y1) / 2;
    const from = (Math.atan2(x1 - middle[0], y1 - middle[1]) + 2 * Math.PI) % (2 * Math.PI);
    const to = end === null ? from + Math.PI : end, last = arc(middle, radius, from, to);
    this.pieces.push(last);
    this.place = last.at(1);
    return this;
  }

  // Round the end of the board to the other side. right: whether round the right end.
  turn(right) {
    const [, y] = this.place, across = 170 + below(35);
    this.to(right ? RIGHT : LEFT, y);
    return this.around([(right ? RIGHT : LEFT) - 50, right ? y - across : y + across]);
  }
}

// The way of the k-th stone (from 1) of a hole. column: the hole's place on its side, from 0. target: where the
// stone is to lie. middle: the point in the target place that stones fly to. (Only the turn into a store needs it.)
export function sowing(player, column, k, start, target, middle) {
  const lift = player === 0 ? LIFT : -LIFT, right = player === 0, way = new Way(start);
  const distance = column + k, place = distance % ROUND;
  way.to(start[0], start[1] + lift);
  for (let round = Math.floor(distance / ROUND); round > 0; round--) way.turn(right).turn(!right);
  if (place === HOLES) return intoStore(way, player, target, middle);
  if (place > HOLES) way.turn(right).to(target[0], target[1] - lift);
  else way.to(target[0], target[1] + lift);
  return way.to(...target).pieces;
}

function intoStore(way, player, target, [, middle]) {
  const [, y] = way.place;
  if (player === 0) way.to(RIGHT, y).around([RIGHT - 50, middle - LIFT], Math.PI / 2);
  else way.to(LEFT, y).around([LEFT - 50, middle + LIFT], Math.PI * 3 / 2);
  return way.to(...target).pieces;
}

// From a hole to the player's store: stones that are captured or left over. own: from the player's own side.
export function toStore(player, own, start, target, middle) {
  const down = (player === 0) === own, way = new Way(start).to(start[0], start[1] + (down ? LIFT : -LIFT));
  return own ? intoStore(way, player, target, middle) : way.to(target[0], way.place[1]).to(...target).pieces;
}

// For experts: the stone appears a little way outside of its target, waits there and goes straight in.
export function slide([x, y], target, wait) {
  const [aside, down] = target === STORES[0] ? [10, -70] : target === STORES[1] ? [-10, -70]
    : [0, ownerOf(target) === 0 ? LIFT : -LIFT];
  const outside = [x + aside, y + down];
  return [pause(outside, wait), ...hop(outside, [x, y])];
}

// From place to place in straight lines.
export function hop(start, ...places) {
  const way = new Way(start);
  for (const [x, y] of places) way.to(x, y);
  return way.pieces;
}

export function pause(place, ms) { return { ms, at: () => place }; }

export function lengthOf(way) { return way.reduce((sum, { ms }) => sum + ms, 0); }

// The place on a way after so many milliseconds.
export function placeOn(way, ms) {
  let left = Math.max(0, ms);
  for (const { ms: whole, at } of way) {
    if (left < whole) return at(left / whole);
    left -= whole;
  }
  return way[way.length - 1].at(1);
}
