// A game of Kalaha: whose turn it is, what a click means, when a level is done. Everything that happens is reported
// to the director, who lets the figures and the board show it.

import { ANSWER, Director, MOVE, TALK, readSteps } from '../director.js';
import { Figure, Habits, animationsOf } from '../figure.js';
import { Noises } from '../noises.js';
import { KalahaPanel, SavePanel } from '../panels.js';
import { Toolbar } from '../toolbar.js';
import { byWeight } from '../chance.js';
import { Board } from './board.js';
import { COUNTER_ANIMATIONS, Counter } from './counter.js';
import { HOLES, isStore, newGame, opposite, ownerOf, play, playable, totals } from './rules.js';
import { BOARD_TABLES, FIGURES, sceneOf } from './scenes.js';
import { Teacher } from './teacher.js';

const CHILD = 0, OPPONENT = 1, LEVELS = 10;

// The events that the tables in the game's data know: their numbers, and how they are treated (see director.js).
const EVENTS = {
  noGame: [1, TALK], childsTurn: [2, TALK], opponentsTurn: [3, ANSWER], greetTwo: [4, TALK],
  setUp: [11, MOVE], greeting: [12, TALK], opponentStarts: [43, MOVE],
  childMoves: [300009, MOVE], opponentMoves: [20, MOVE], player1Moves: [31, MOVE], player2Moves: [32, MOVE],
  firstCapture: [300010, MOVE], childCaptures: [300011, MOVE], opponentCaptures: [300015, MOVE],
  playerCaptures: [300050, MOVE],
  firstBonus: [300012, TALK], childsBonus: [300013, TALK], opponentsBonus: [300016, TALK],
  playersBonus: [300051, TALK],
  childsRun: [300014, TALK], opponentsRun: [300017, TALK],
  player1Next: [46, MOVE], player2Next: [47, MOVE],
  childOut: [300019, MOVE], opponentOut: [300018, MOVE], player1Out: [300052, MOVE], player2Out: [300053, MOVE],
  childWins: [33, TALK], opponentWins: [34, TALK], draw: [35, TALK], levelDone: [36, TALK],
  player1Wins: [37, TALK], player2Wins: [38, TALK], drawOfTwo: [39, TALK],
  leaveGame: [40, TALK], leave: [41, TALK],
};

// Clicks that don't make a move: beside the holes, on the other's side, on the own store, on an empty hole. The
// second number is for a click of the same kind as the one before.
const CLICKS = {
  before: { beside: [9, 10], across: [9, 10], store: [9, 10], empty: [9, 10] },
  start: { beside: [16, 17], across: [300001, 300002], store: [300003, 300004], empty: [300005, 300006] },
  child: { beside: [21, 22], across: [23, 24], store: [300007, 300008], empty: [300005, 300006] },
  opponent: { beside: [18, 19], across: [18, 19], store: [18, 19], empty: [18, 19] },
  two: { beside: [30, 30], across: [300048, 300048], store: [300047, 300047], empty: [300049, 300049] },
};
const CLICKS_ON_FIGURES = { opponent: 48, teacher: 49 };       // before a game

// When nothing happens for some time: [ms, event].
const WAITS = {
  before: [[20000, 6], [40000, 7], [60000, 8]],
  start: [[20000, 13], [40000, 14], [60000, 15]],
  child: [[30000, 27], [60000, 28]],
};

// What the game needs from the data file: all tables, the animations of its figures with their pictures and sounds,
// and its other pictures and sounds, from one number to another.
const TABLES = ['PAL ', 'TER ', 'TLP ', 'TTR ', 'TRR ', 'TRC ', 'TCR ', 'teb '];
const OTHERS = [['IMG ', 22000, 23999], ['IMA ', 22000, 22099]];

const PANEL_SOUND = 22031;
const THINKING = { beginner: 900, expert: 400 };      // ms that the computer thinks at least, so that one can follow
const NEAR = 10;                                      // how far beside a hole a click still counts

// Whether the data file belongs to this game. (Other ones from Edmark have a file of the same kind.)
export function hasKalaha(data) {
  return Object.values(FIGURES).every(({ animations }) => data.has('TLP ', animations))
    && OTHERS.every(([type, first]) => data.has(type, first));
}

// Loads all that Kalaha needs, so that nothing has to wait for it later.
export async function loadKalaha(data) {
  await data.loadEntries(TABLES.flatMap((type) => data.numbers(type).map((number) => type + number)));
  const animations = [...COUNTER_ANIMATIONS, ...Object.values(FIGURES).flatMap((kind) => animationsOf(data, kind))];
  await data.loadEntries(animations.map((number) => 'ANIM' + number));
  const others = OTHERS.flatMap(([type, first, last]) => data.numbers(type)
    .filter((number) => number >= first && number <= last).map((number) => type + number));
  await data.loadEntries([...others, ...animations.flatMap((number) => data.usedBy(number))]);
}

export class Kalaha {
  // think(position, level, each): promises the computer's hole. memory: { load(), save(value) }. leave(): goes back
  // to the start page. showRules(): opens the page with the rules.
  constructor({ data, clock, sound, think, memory, leave, showRules }) {
    Object.assign(this, { data, clock, sound, think, memory, goBack: leave, showRules });
    const { choice, results, match } = memory.load() || {};
    this.choice = choice || { level: 1, each: 3, expert: false };
    this.results = results || { level: 1, games: 0 };
    this.match = match && !match.over ? match : null;
    this.counter = new Counter(this);
    this.toolbar = new Toolbar(this, (button) => this.may(button));
    this.panel = null;
    this.held = null;            // what is being pressed: { target, on }
    this.leaving = false;
    this.forget();
    this.enter(this.match ? this.match.level : this.choice.level);
    if (this.match) this.board.show(this.match.position.stones, this.match.each);
    else this.board.gather(this.choice.each);
  }

  // Goes on with the game that was saved, or offers the choices for a new one.
  begin() {
    const { match } = this;
    if (!match) {
      this.tell('noGame');
      this.open(new KalahaPanel(this.data, { ...this.choice }));
    } else if (match.two) {
      this.tell('greetTwo');
      this.tellWhoIsNext();
    } else {
      this.tell(match.position.player === CHILD ? 'childsTurn' : 'opponentsTurn');
    }
  }

  // Prepares the scene of a level. The figures go on with what they do if it is the same as before.
  enter(level) {
    const { data, clock, sound } = this, scene = sceneOf(level);
    if (this.director) this.director.hush();
    if (scene !== this.scene) {
      this.stop();
      this.scene = scene;
      this.figures = new Map(scene.figures
        .map((place) => [place.kind, new Figure(this, place, FIGURES[place.kind])]));
      this.board = new Board(this, scene, {
        counter: this.counter,
        expert: () => this.isExpert,
        playable: () => (this.isGoing ? playable(this.match.position) : []),
        pointTo: (button, ms) => this.toolbar.pointTo(button, ms),
      });
      const may = (loud) => this.director.allows(loud);
      this.others = [...this.figures.values()].map((figure) => new Habits(clock, figure, may));
      this.others.push(new Noises(clock, sound, scene.noises));
    }
    const actors = { 1205: this.board }, tables = [BOARD_TABLES + level - 1];
    for (const [kind, figure] of this.figures) {
      actors[FIGURES[kind].behaviours] = figure;
      tables.push(FIGURES[kind].tables + level - 1);
    }
    this.director = new Director(clock, readSteps(data, tables), actors, () => this.isExpert);
    this.teacher = new Teacher(data, level, FIGURES[scene.teacher].tables);
  }

  // Ends what goes on by itself.
  stop() {
    if (this.director) this.director.hush();
    for (const other of this.others || []) other.stop();
    this.others = [];
  }

  get isGoing() { return this.match !== null && !this.match.over; }

  get isExpert() { return this.match ? this.match.expert : this.choice.expert; }

  // before: no game goes on. start: nobody has made a move. child, opponent: whose turn it is. two: two players.
  get stage() {
    const { match } = this;
    if (!this.isGoing) return 'before';
    if (match.two) return 'two';
    if (match.position.player === OPPONENT) return 'opponent';
    return match.moved ? 'child' : 'start';
  }

  // --- as time goes by

  // Lets ms milliseconds pass.
  tick(ms) {
    this.clock.advance(ms);
    this.director.tick();
    if (!this.director.idle || this.panel) return;
    if (this.leaving) { this.leave(); return; }
    if (this.stage === 'opponent') this.letComputerPlay(); else this.lookForAdvice();
    this.wait(ms);
  }

  letComputerPlay() {
    const { match, clock } = this;
    if (!this.thought) {
      const thought = this.thought = { since: clock.now, hole: null };
      this.think(match.position, match.level, match.each).then((hole) => { thought.hole = hole; });
    }
    const { since, hole } = this.thought, least = match.expert ? THINKING.expert : THINKING.beginner;
    if (hole !== null && clock.now - since >= least) this.playHole(hole);
  }

  // Before each of the child's moves, the teacher has a look at the board. If she has something to say, she makes a
  // sign, and says it when she is clicked.
  lookForAdvice() {
    const { stage, match } = this;
    if (this.looked || (stage !== 'child' && stage !== 'start') || match.expert) return;
    this.looked = true;
    this.advice = this.teacher.before(match.position.stones);
    if (this.advice) this.director.say(this.advice.sign, TALK);
  }

  // If nothing happens for a while, somebody says something.
  wait(ms) {
    const waits = WAITS[this.stage] || [];
    this.quiet += ms;
    if (this.waited < waits.length && this.quiet >= waits[this.waited][0]) {
      this.director.post(waits[this.waited][1], TALK);
      this.waited++;
      if (this.waited === waits.length) { this.waited--; this.quiet = 0; }       // the last one comes again
    }
  }

  // Everything that belongs to the position on the board.
  forget() {
    this.thought = null;           // of the computer
    this.advice = null;
    this.looked = false;
    this.lastClick = null;
    this.quiet = 0;
    this.waited = 0;
  }

  // --- the game

  start(two) {
    const { level, each, expert } = this.choice;
    this.match = {
      level, each, expert, two, position: newGame(each, CHILD), moved: false, over: false,
      inARow: 0, again: false, captured: false, bonus: false, past: [], future: [],
    };
    if (this.results.level !== level) this.results = { level, games: 0 };
    this.forget();
    this.enter(level);
    this.tell('setUp', { each });
    if (two) this.tellWhoIsNext(); else this.tell('greeting');
    this.save();
  }

  playHole(hole) {
    const { match } = this, { position } = match, isChild = position.player === CHILD, move = play(position, hole);
    if (isChild || match.two) { match.past.push(stateOf(match)); match.future = []; }
    match.inARow = match.again ? match.inARow + 1 : 1;
    match.again = move.again;
    match.moved = true;
    match.position = move.after;
    match.over = move.empty !== null;
    this.forget();
    if (match.two) this.tellMoveOfTwo(move, isChild); else this.tellMove(move, isChild, position.stones);
    if (match.over) this.end(move);
    this.save();
  }

  tellMove(move, isChild, before) {
    const { match } = this, { inARow } = match;
    this.tell(isChild ? 'childMoves' : 'opponentMoves', { move, choice: opposite(move.hole) });
    if (move.capture) {
      this.tell(!isChild ? 'opponentCaptures' : match.captured ? 'childCaptures' : 'firstCapture', { move });
      if (isChild) match.captured = true;
    }
    if (match.over) return;
    if (move.again) {
      this.tell(!isChild ? 'opponentsBonus' : match.bonus ? 'childsBonus' : 'firstBonus', { move });
      if (isChild) match.bonus = true;
      if (inARow === 3) this.tell(isChild ? 'childsRun' : 'opponentsRun', { move });
    }
    if (isChild && !match.expert) {
      const comment = this.teacher.after({ before, now: move.after.stones, move, inARow });
      if (comment) this.director.post(comment.event, TALK, { ...comment, move });
    }
  }

  tellMoveOfTwo(move, isFirst) {
    this.tell(isFirst ? 'player1Moves' : 'player2Moves', { move });
    if (move.capture) this.tell('playerCaptures', { move });
    if (this.match.over) return;
    if (move.again) this.tell('playersBonus', { move }); else this.tellWhoIsNext();
  }

  tellWhoIsNext() { this.tell(this.match.position.player === CHILD ? 'player1Next' : 'player2Next'); }

  end({ after, empty }) {
    const { match, results } = this, [own, other] = totals(after);
    if (match.two) {
      this.tell(empty === CHILD ? 'player1Out' : 'player2Out');
      this.tell(own > other ? 'player1Wins' : own < other ? 'player2Wins' : 'drawOfTwo');
      return;
    }
    this.tell(empty === CHILD ? 'childOut' : 'opponentOut');
    // A level is done when the child has won two games in a row, or the last one and the one before the one before.
    results.games = (results.games << 1 | (own > other ? 1 : 0)) & 0b111;
    if ((results.games === 0b011 || results.games === 0b101) && match.level < LEVELS) {
      this.choice.level = match.level + 1;
      this.results = { level: match.level + 1, games: 0 };
      this.tell('levelDone');
    } else {
      this.tell(own > other ? 'childWins' : own < other ? 'opponentWins' : 'draw');
    }
  }

  // Takes the last move back, together with what the computer has done after it, or plays it again.
  stepTo(from, to) {
    const { match } = this;
    to.push(stateOf(match));
    Object.assign(match, from.pop());
    this.director.hush();
    this.forget();
    this.board.show(match.position.stones, match.each);
    if (match.two) this.tellWhoIsNext();
    this.save();
  }

  tell(name, details) { this.director.post(...EVENTS[name], details); }

  save() {
    const { choice, results, match } = this;
    this.memory.save({ choice, results, match });
  }

  leave() { this.stop(); this.goBack(); }

  // --- fingers, mouse and keys

  // A finger or the mouse button goes down at a point of the picture, moves, and goes up again. What counts is where
  // it goes down, and that it is still there when it goes up.
  press(x, y) {
    this.quiet = this.waited = 0;
    if (this.panel) { this.panel.press(x, y); return; }
    this.held = { target: this.targetAt(x, y), on: true };
    this.showPressed();
  }

  move(x, y) {
    if (this.panel) { this.panel.move(x, y); return; }
    if (!this.held) return;
    const { kind, name } = this.targetAt(x, y), { target } = this.held;
    this.held.on = kind === target.kind && name === target.name;
    this.showPressed();
  }

  release() {
    if (this.panel) { this.choose(this.panel.release()); return; }
    const { held } = this;
    this.cancel();
    if (held && held.on) this.click(held.target);
  }

  cancel() {
    if (this.panel) this.panel.release();
    this.held = null;
    this.showPressed();
  }

  showPressed() {
    const { kind, name } = this.held && this.held.on ? this.held.target : {};
    this.toolbar.pressed = kind === 'button' ? name : null;
    this.board.pressed = kind === 'place' && this.mayPlay(name) ? name : null;
  }

  // What is at a point of the picture: { kind, name }.
  targetAt(x, y) {
    const { toolbar, counter, board } = this, button = toolbar.at(x, y);
    if (button) return { kind: 'button', name: button };
    if (toolbar.covers(x, y)) return { kind: 'toolbar' };
    if (counter.covers(x, y)) return { kind: 'counter' };
    const place = board.at(x, y);
    if (place !== null) return { kind: 'place', name: place };
    const figure = [...this.figures].reverse().find(([, one]) => one.covers(x, y));
    if (figure) return { kind: 'figure', name: figure[0] };
    return { kind: 'place', name: board.at(x, y, NEAR) };       // null: beside all of them
  }

  // Whether the mouse pointer should show that a click does something.
  invites(x, y) {
    if (this.panel) return this.panel.invites(x, y);
    const { kind, name } = this.targetAt(x, y);
    return kind === 'button' || kind === 'counter' || kind === 'figure' || (kind === 'place' && this.mayPlay(name));
  }

  // Nobody can make a move before everything on the board is where it belongs.
  mayPlay(place) {
    return this.isGoing && this.stage !== 'opponent' && !this.director.moving
      && playable(this.match.position).includes(place);
  }

  may(button) {
    if (this.panel && this.panel instanceof KalahaPanel) return false;
    switch (button) {
      case 'video': return false;                    // the history videos aren't part of this version
      case 'back': return this.isGoing && this.match.past.length > 0;
      case 'forward': return this.isGoing && this.match.future.length > 0;
      default: return true;
    }
  }

  click({ kind, name }) {
    if (this.leaving) this.leave();
    else if (kind === 'button') this.use(name);
    else if (kind === 'counter') this.counter.toggle();
    else if (this.director.moving) return;
    else if (kind === 'place') this.clickPlace(name);
    else if (kind === 'figure') this.clickFigure(name);
  }

  // place: a hole, a store, or null.
  clickPlace(place) {
    const { stage } = this;
    if (this.mayPlay(place)) { this.playHole(place); return; }
    // While somebody talks and the computer waits for its turn, a click only ends the talk.
    if (stage === 'opponent' && !this.director.idle) { this.director.hush(); return; }
    const own = this.isGoing && place !== null && ownerOf(place) === this.match.position.player;
    const where = place === null ? 'beside' : !own ? 'across' : isStore(place) ? 'store' : 'empty';
    const [first, again] = CLICKS[stage][where];
    this.director.post(this.lastClick === first ? again : first, ANSWER);
    this.lastClick = first;
  }

  clickFigure(kind) {
    const { stage, scene, advice, director } = this, isTeacher = kind === scene.teacher;
    if (stage === 'before') {
      director.post(CLICKS_ON_FIGURES[isTeacher ? 'teacher' : 'opponent'], ANSWER);
    } else if (stage === 'start' && !isTeacher) {
      this.match.position = { ...this.match.position, player: OPPONENT };
      this.match.moved = true;
      this.forget();
      this.tell('opponentStarts');
      this.save();
    } else if (isTeacher && advice) {
      this.advice = null;
      director.post(advice.event, ANSWER, advice, advice.words);
    } else {
      const { answers } = this.figures.get(kind);
      director.say(byWeight(answers, ({ weight }) => weight).behaviour, ANSWER);
    }
  }

  // The keys 1 to 6 are the holes from left to right.
  playByKey(number) {
    if (this.panel || !this.isGoing) return;
    const { player } = this.match.position, holes = HOLES[player];
    const hole = holes[player === CHILD ? number - 1 : holes.length - number];
    if (this.mayPlay(hole)) this.playHole(hole);
  }

  // A button of the toolbar.
  use(button) {
    const { match, data } = this;
    switch (button) {
      case 'leave':
        if (this.isGoing && match.moved) { this.open(new SavePanel(data)); break; }
        this.match = null;               // nobody has made a move, so there is nothing to keep
        this.save();
        this.sayGoodbye('leave');
        break;
      case 'rules': this.showRules(); break;
      case 'back': this.stepTo(match.past, match.future); break;
      case 'forward': this.stepTo(match.future, match.past); break;
      case 'play': this.open(new KalahaPanel(data, { ...this.choice })); break;
    }
  }

  open(panel) {
    this.panel = panel;
    this.sound.play(PANEL_SOUND);
  }

  closePanel() { this.panel = null; }

  // A button of the panel.
  choose(button) {
    const { panel } = this;
    if (!button) return;
    this.panel = null;
    if (button === 'cancel') return;
    if (panel instanceof KalahaPanel) {
      this.choice = panel.choice;
      this.start(button === 'two');
    } else {
      if (button === 'discard') { this.match = null; this.save(); }
      this.sayGoodbye('leaveGame');
    }
  }

  sayGoodbye(event) {
    this.director.hush();
    this.tell(event);
    this.leaving = true;
  }

  // --- what it looks like

  get background() { return this.scene.background; }

  parts() {
    return [
      ...this.board.back(), ...[...this.figures.values()].flatMap((figure) => figure.parts()), ...this.board.front(),
      ...this.counter.parts(), ...this.toolbar.parts(), ...(this.panel ? this.panel.parts() : []),
    ];
  }
}

// What has to be put back when a move is taken back.
function stateOf({ position, moved, inARow, again, captured, bonus }) {
  return { position, moved, inARow, again, captured, bonus };
}
