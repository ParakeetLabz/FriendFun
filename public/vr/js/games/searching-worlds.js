// Searching — world registry + crew roster. Worlds not listed yet show as "coming soon" on the star map.
import { W1 } from './searching-w1.js?v=2';
import { W2 } from './searching-w2.js?v=2';
import { W3 } from './searching-w3.js?v=2';
import { W4 } from './searching-w4.js?v=2';
import { W5 } from './searching-w5.js?v=2';
import { W6 } from './searching-w6.js?v=2';
W1.color = '#8a4a2a'; W1.pedestal = [0, 3.6, -36]; W1.tinkBench = [-6, 1.35, -6.6]; W1.titleAt = [2, 0, -2];
export const WORLDS = [W1, W2, W3, W4, W5, W6];
export const CREW_INFO = {
  tink: { name: 'Tink', gift: 'Scan shows the way.' },
  mira: { name: 'Mira', gift: 'Double jump unlocked!' },
  kodo: { name: 'Kodo', gift: 'Heavy crates can be lifted!' },
  nova: { name: 'Nova', gift: 'Terminals can be hacked!' },
  juno: { name: 'Juno', gift: 'Dash unlocked!' },
};
