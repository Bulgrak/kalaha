// Runs the computer player beside the page: see think.js.

import { chooseHole } from './computer.js';

self.onmessage = ({ data: { position, level, each } }) => { self.postMessage(chooseHole(position, level, each)); };
