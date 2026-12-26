// The sounds in the background of a scene: birds, insects and the like, every now and then.

import { below } from './chance.js';

export class Noises {
  // noises: [sound, seconds at least, seconds at most] each.
  constructor(clock, sound, noises) {
    this.offs = noises.map(() => () => {});
    noises.forEach(([number, least, most], i) => {
      const wait = () => {
        this.offs[i] = clock.after((least + below(most - least + 1)) * 1000, () => { sound.play(number); wait(); });
      };
      wait();
    });
  }

  stop() { this.offs.forEach((off) => off()); }
}
