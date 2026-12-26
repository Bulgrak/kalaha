// The stone slab with buttons in the upper right corner.

const SLAB = { picture: 23000, x: 577, y: -20 };
const HIGH = 37;
// A button's picture shows it three times side by side: as usual, pressed, and grey.
const BUTTONS = {
  leave: { picture: 23006, x: 587, y: 7, width: 39 },
  rules: { picture: 23001, x: 587, y: 48, width: 39 },
  video: { picture: 23002, x: 587, y: 89, width: 39 },
  back: { picture: 23003, x: 587, y: 130, width: 20 },
  forward: { picture: 23004, x: 607, y: 130, width: 20 },
  play: { picture: 23005, x: 587, y: 171, width: 39 },
};
const USUAL = 0, PRESSED = 1, GREY = 2;
const LIGHT = 22190;                 // is drawn on a button that somebody points to
const NEAR = 6;                      // how far beside a button a click still counts; fingers aren't exact

export class Toolbar {
  // may(button): whether it can be used now.
  constructor({ clock }, may) { Object.assign(this, { clock, may, pressed: null, light: null }); }

  // Lets a button light up for a while.
  pointTo(button, ms) { this.light = { button, until: this.clock.now + ms }; }

  // The button at a point of the picture, or null. Grey ones don't count.
  at(x, y) {
    let found = null, least = NEAR;
    for (const [name, button] of Object.entries(BUTTONS)) {
      const away = Math.max(button.x - x, x - button.x - button.width, button.y - y, y - button.y - HIGH);
      if (away <= least) { least = away; found = name; }
    }
    return found && this.may(found) ? found : null;
  }

  // Whether a click there is meant for the toolbar, even if it hits no button.
  covers(x, y) { return x >= SLAB.x && y < BUTTONS.play.y + HIGH + NEAR; }

  parts() {
    const parts = [SLAB];
    for (const [name, { picture, x, y, width }] of Object.entries(BUTTONS)) {
      const look = !this.may(name) ? GREY : this.pressed === name ? PRESSED : USUAL;
      parts.push({ picture, x, y, from: look * width, width });
    }
    if (this.light && this.clock.now < this.light.until) {
      const { x, y } = BUTTONS[this.light.button];
      parts.push({ picture: LIGHT, x: x + 1, y: y + 1 });
    }
    return parts;
  }
}
