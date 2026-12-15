import { makeReadyPie, Pie } from './pie.js';
import './style.css';
import { Game } from './game.js';

const game = new Game(document.getElementById('app'));
// handy for debugging in the browser console and for the smoke test
window.__game = game;
window.__makeReadyPie = makeReadyPie; // for the smoke test
window.__Pie = Pie;
