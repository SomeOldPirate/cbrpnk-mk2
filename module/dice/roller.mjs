/**
 * Rolling pools of d6 with glitch dice, and describing them for chat.
 * @module cbrpnk/dice/roller
 */

import CBR from "../config.mjs";
import { splitPool, readDice, readGlitch } from "./rules.mjs";
import { t } from "../helpers/chat.mjs";

/** Pip layouts for d6 faces (3x3 grid positions). */
const PIPS = { 1: ["c"], 2: ["tl", "br"], 3: ["tl", "c", "br"], 4: ["tl", "tr", "bl", "br"],
  5: ["tl", "tr", "c", "bl", "br"], 6: ["tl", "tr", "ml", "mr", "bl", "br"] };

/**
 * Roll a pool, with some of its dice as glitch dice.
 * @param {number} pool        Dice in the pool; zero or less rolls two and keeps the lowest.
 * @param {number} [glitches]  Glitched factors: each replaces a normal die with a glitch die.
 */
export async function rollPool(pool, glitches = 0) {
  const { dice, zero, normal, glitch } = splitPool(pool, glitches);
  const terms = [];
  if ( normal ) terms.push(`${normal}d6`);
  if ( glitch ) terms.push(`${glitch}d6`);
  const roll = await new Roll(terms.join(" + ")).evaluate();
  const normalValues = normal ? roll.dice[0].results.map(r => r.result) : [];
  const glitchTerm = glitch ? roll.dice[normal ? 1 : 0] : null;
  const glitchValues = glitchTerm ? glitchTerm.results.map(r => r.result) : [];
  // Glitch dice show in their own colour with Dice So Nice.
  if ( glitchTerm ) glitchTerm.options.appearance = { colorset: "cp-glitch", system: "cbrpnk-glitch" };
  const values = [...normalValues, ...glitchValues];
  const read = readDice(values, zero);
  const g = readGlitch(glitchValues);
  return {
    roll, values, zero, pool: Math.max(0, pool), ...read, glitch: g,
    dice: values.map((value, i) => ({ value, kept: i === read.kept, glitch: i >= normal, pips: PIPS[value] }))
  };
}

/** The localised label for a result. */
export function resultLabel(result) {
  return t(CBR.results[result]?.label ?? "");
}

/** Card fields describing a glitch reading. */
export function glitchFields(g) {
  if ( !g ) return {};
  return {
    glitchKind: g.glitch,
    glitchLabel: t(`CBR.Glitch.${g.glitch}`),
    glitchText: t(`CBR.Glitch.${g.glitch}Text`)
  };
}

/** Show 3D dice if Dice So Nice is active, and wait for them. */
export async function showDice(roll) {
  if ( game.dice3d && roll ) {
    try { await game.dice3d.showForRoll(roll, game.user, true); } catch ( err ) { /* cosmetic */ }
  }
}

/** A Threat or Effect level as pips: ▮▮▯▯. */
export function levelPips(n) {
  return Array.from({ length: 4 }, (_, i) => i < n);
}
