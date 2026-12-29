// Boxers without a page: the same skeleton, movement and rules the game uses, for the simulations beside this file.
import fs from 'node:fs';
import { Skeleton } from '../../src/rig.js';
import { Motion } from '../../src/anim.js';

const { meta } = JSON.parse(fs.readFileSync(new URL('../../assets/geo/fighter.json', import.meta.url)));
const heads = meta.heads.map(h => h.slice());
heads.push(heads[7].slice(), heads[15].slice()); // the two shoulder helpers
export const DT = 1 / 120;
export const motion = (seed, southpaw = false) => new Motion(new Skeleton(heads, 1.08), { seed, southpaw });
