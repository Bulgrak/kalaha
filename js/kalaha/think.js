// Lets the computer player think while the figures go on moving. It can take up to five seconds.

import { chooseHole } from './computer.js';

// Promises the hole to play.
export function think(position, level, each) {
  return new Promise((resolve) => {
    const thinkHere = () => resolve(chooseHole(position, level, each));       // everything stands still meanwhile
    let worker;
    try {
      worker = new Worker(new URL('./computer-worker.js', import.meta.url), { type: 'module' });
    } catch { thinkHere(); return; }
    worker.onmessage = ({ data }) => { worker.terminate(); resolve(data); };
    worker.onerror = () => { worker.terminate(); thinkHere(); };
    worker.postMessage({ position, level, each });
  });
}
