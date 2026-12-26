// The stone slabs with buttons that appear over the board: the choices before a game, and the question whether to
// save it.

const HIGH = 29, SLACK = 9;            // the height of a button, and how far beside it a click still counts

// A button's picture shows it three times side by side: as usual, pressed, and grey.
class Panel {
  constructor(data, { picture, x, y, buttons }) {
    Object.assign(this, { picture, x, y, pressed: null });
    this.buttons = buttons.map((button) => ({
      ...button, width: Math.floor(data.picture(button.picture).width / 3),
    }));
  }

  buttonAt(x, y) {
    const button = this.buttons.find((one) => x >= this.x + one.x - SLACK && x < this.x + one.x + one.width + SLACK
      && y >= this.y + one.y - SLACK && y < this.y + one.y + HIGH + SLACK);
    return button ? button.name : null;
  }

  press(x, y) { this.pressed = this.held = this.buttonAt(x, y); }

  // The button stays pressed only while the finger is on it.
  move(x, y) { if (this.held) this.pressed = this.buttonAt(x, y) === this.held ? this.held : null; }

  // Returns the name of the button that has been clicked, or null.
  release() {
    const { pressed } = this;
    this.pressed = this.held = null;
    return pressed;
  }

  // Whether a click there does something.
  invites(x, y) { return this.buttonAt(x, y) !== null; }

  parts() {
    const buttons = this.buttons.map(({ name, picture, x, y, width }) => ({
      picture, x: this.x + x, y: this.y + y, from: this.pressed === name ? width : 0, width,
    }));
    return [{ picture: this.picture, x: this.x, y: this.y }, ...buttons];
  }
}

const BALL = { picture: 22043, size: 20 };         // shown twice side by side: not chosen, chosen
const MARKER = { picture: 22044, y: 31, width: 12 };

// The three fields of the panel, with the places of what one can choose there. A finger needn't hit them: the
// nearest one counts.
const LEVEL = { left: 28, top: 13, right: 428, bottom: 123, x: [77, 97, 116, 135, 154, 190, 227, 265, 315, 363] };
const MODE = { left: 28, top: 132, right: 213, bottom: 223, x: 47, y: [161, 195], values: [true, false] };
const EACH = { left: 243, top: 132, right: 428, bottom: 223, x: [266, 301, 335, 369, 403], y: 180, least: 3 };

const isIn = ({ left, top, right, bottom }, x, y) => x >= left && x < right && y >= top && y < bottom;

function nearest(places, value) {
  const away = places.map((place) => Math.abs(place - value));
  return away.indexOf(Math.min(...away));
}

// The choices before a game of Kalaha. choice: { level, each, expert }; it is changed by clicks.
export class KalahaPanel extends Panel {
  constructor(data, choice) {
    super(data, {
      picture: 22039, x: 91, y: 105,
      buttons: [
        { name: 'cancel', picture: 22040, x: 16, y: 230 },
        { name: 'two', picture: 22041, x: 157, y: 230 },
        { name: 'computer', picture: 22042, x: 309, y: 230 },
      ],
    });
    this.choice = choice;
    this.sliding = false;            // whether a finger moves the marker of the level
  }

  press(x, y) {
    super.press(x, y);
    if (this.held) return;
    const left = x - this.x, top = y - this.y;
    if (isIn(MODE, left, top)) this.choice.expert = MODE.values[nearest(MODE.y, top)];
    if (isIn(EACH, left, top)) this.choice.each = EACH.least + nearest(EACH.x, left);
    this.sliding = isIn(LEVEL, left, top);
    this.slide(x);
  }

  move(x, y) { super.move(x, y); this.slide(x); }

  release() { this.sliding = false; return super.release(); }

  slide(x) { if (this.sliding) this.choice.level = nearest(LEVEL.x, x - this.x) + 1; }

  invites(x, y) {
    return super.invites(x, y) || [LEVEL, MODE, EACH].some((field) => isIn(field, x - this.x, y - this.y));
  }

  parts() {
    const { level, each, expert } = this.choice, half = BALL.size / 2;
    const ball = (x, y, chosen) => ({
      picture: BALL.picture, x: this.x + x - half, y: this.y + y - half,
      from: chosen ? BALL.size : 0, width: BALL.size,
    });
    return [
      ...super.parts(),
      ...MODE.values.map((value, i) => ball(MODE.x, MODE.y[i], value === expert)),
      ...EACH.x.map((x, i) => ball(x, EACH.y, EACH.least + i === each)),
      { picture: MARKER.picture, x: this.x + LEVEL.x[level - 1] - MARKER.width / 2, y: this.y + MARKER.y },
    ];
  }
}

export class SavePanel extends Panel {
  constructor(data) {
    super(data, {
      picture: 22045, x: 120, y: 184,
      buttons: [
        { name: 'cancel', picture: 22046, x: 15, y: 71 },
        { name: 'discard', picture: 22078, x: 160, y: 71 },
        { name: 'save', picture: 22047, x: 278, y: 71 },
      ],
    });
  }
}
