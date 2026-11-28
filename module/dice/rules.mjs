/**
 * The arithmetic of CBR+PNK, free of Foundry so it can be tested on its own.
 * @module cbrpnk/dice/rules
 */

/** Result bands, worst to best. */
export const RESULT_ORDER = ["failure", "partial", "success", "critical"];

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0));

/**
 * How many dice to roll for a pool, and whether it is the zero-dice case.
 * @param {number} pool
 * @returns {{dice: number, zero: boolean}}
 */
export function dicePool(pool) {
  const n = Math.max(0, Math.floor(Number(pool) || 0));
  return n > 0 ? { dice: n, zero: false } : { dice: 2, zero: true };
}

/**
 * Split a pool into normal and glitch dice. Each glitched factor replaces a normal die,
 * so glitch dice never add to the pool, and there can be no more of them than dice rolled.
 * @param {number} pool
 * @param {number} glitches     Glitched factors in play.
 * @returns {{dice: number, zero: boolean, normal: number, glitch: number}}
 */
export function splitPool(pool, glitches = 0) {
  const { dice, zero } = dicePool(pool);
  const glitch = clamp(Math.floor(glitches), 0, dice);
  return { dice, zero, normal: dice - glitch, glitch };
}

/**
 * Read a set of d6 results: the single highest die (the lowest for a zero pool).
 * Two or more sixes are a critical, except on a zero pool.
 * @param {number[]} values
 * @param {boolean} [zero=false]
 * @returns {{top: number, sixes: number, result: string, kept: number}}   kept: index of the die read.
 */
export function readDice(values, zero = false) {
  if ( !values.length ) return { top: 0, sixes: 0, result: "failure", kept: -1 };
  const top = zero ? Math.min(...values) : Math.max(...values);
  const kept = values.indexOf(top);
  const sixes = values.filter(v => v === 6).length;
  let result;
  if ( !zero && (sixes >= 2) ) result = "critical";
  else if ( top === 6 ) result = "success";
  else if ( top >= 4 ) result = "partial";
  else result = "failure";
  return { top, sixes, result, kept };
}

/**
 * Read the glitch dice, separately from the outcome: the lowest glitch die counts.
 * On 1-3 a further Level 2 consequence that can't be resisted; on 4/5 one that can.
 * @param {number[]} glitchValues
 * @returns {{die: number, glitch: "none"|"resistable"|"unresistable"}|null}   null if no glitch dice.
 */
export function readGlitch(glitchValues) {
  if ( !glitchValues?.length ) return null;
  const die = Math.min(...glitchValues);
  const glitch = (die <= 3) ? "unresistable" : (die <= 5) ? "resistable" : "none";
  return { die, glitch };
}

/**
 * Move a result up or down by a number of steps.
 * @param {string} result
 * @param {number} steps
 */
export function bumpResult(result, steps = 0) {
  const i = RESULT_ORDER.indexOf(result);
  return RESULT_ORDER[clamp(i + steps, 0, RESULT_ORDER.length - 1)];
}

/** The better of two results. */
export const bestResult = (a, b) => (RESULT_ORDER.indexOf(a) >= RESULT_ORDER.indexOf(b) ? a : b);

/** Keep a Threat or Effect level within 1–4. */
export const clampLevel = n => {
  const v = Number(n);
  return clamp(Number.isFinite(v) ? Math.round(v) : 2, 1, 4);
};

/**
 * Assemble an action roll.
 * @param {object} o
 * @param {number} o.approach           Approach rating.
 * @param {number} o.skill              Skill rating.
 * @param {number} [o.threat=2]
 * @param {number} [o.effect=2]
 * @param {boolean} [o.approachGlitched]
 * @param {number} [o.glitchedFactors]  Other glitched gear, augmentations or assets in use.
 * @param {string} [o.push]             "", "die", "effect" or "out": the benefit of a push.
 * @param {string} [o.pushCost]         "stress" or "glitch".
 * @param {boolean} [o.assist]
 * @param {string} [o.expertise]        "", "edgeThreat", "edgeEffect" (trade a die for an Edge) or "die" (an Edge for a die).
 * @param {number} [o.augments]         Augmentations activated (1 stress each).
 * @param {object} [o.harm]             Penalties in force: {lessEffect, minusDie, out}.
 * @param {number} [o.bonus]            Any other dice.
 * @returns {{pool: number, threat: number, effect: number, glitches: number, stress: number,
 *           parts: {n: number, key: string}[], notes: string[], blocked: string|null}}
 */
export function actionRoll(o) {
  const parts = [{ n: o.approach ?? 0, key: "approach" }, { n: o.skill ?? 0, key: "skill" }];
  const notes = [];
  let threat = clampLevel(o.threat ?? 2);
  let effect = clampLevel(o.effect ?? 2);
  let glitches = (o.approachGlitched ? 1 : 0) + Math.max(0, o.glitchedFactors ?? 0);
  let stress = 0;
  const harm = o.harm ?? {};

  if ( o.push ) {
    if ( o.pushCost === "glitch" ) glitches += 1;
    else stress += 2;
    if ( o.push === "die" ) parts.push({ n: 1, key: "push" });
    else if ( o.push === "effect" ) { effect += 1; notes.push("pushEffect"); }
    else if ( o.push === "out" ) notes.push("pushOut");
  }
  if ( o.assist ) parts.push({ n: 1, key: "assist" });
  if ( o.expertise === "edgeThreat" ) { parts.push({ n: -1, key: "expertise" }); threat -= 1; notes.push("expertiseThreat"); }
  else if ( o.expertise === "edgeEffect" ) { parts.push({ n: -1, key: "expertise" }); effect += 1; notes.push("expertiseEffect"); }
  else if ( o.expertise === "die" ) parts.push({ n: 1, key: "expertiseDie" });
  if ( o.augments ) stress += o.augments;
  if ( harm.minusDie ) parts.push({ n: -1, key: "harm2" });
  if ( harm.lessEffect ) { effect -= 1; notes.push("harm1"); }
  if ( o.bonus ) parts.push({ n: o.bonus, key: "bonus" });

  // Out of action: only an assisted or pushed Runner may act.
  const blocked = (harm.out && !o.assist && (o.push !== "out")) ? "out" : null;
  const pool = parts.reduce((n, p) => n + p.n, 0);
  return { pool, threat: clampLevel(threat), effect: clampLevel(effect), glitches, stress, parts, notes, blocked };
}

/**
 * Stress marked for a resistance roll: none on a critical, then 1, 2 or 3.
 * @param {string} result
 */
export function resistStress(result) {
  return { critical: 0, success: 1, partial: 2, failure: 3 }[result] ?? 3;
}

/**
 * Mark stress. Marking the last box overloads the Runner. Permanently marked boxes are unavailable.
 * @param {number} value      Current stress.
 * @param {number} n          Stress to mark (negative clears).
 * @param {number} [max=7]
 * @param {number} [permanent=0]
 * @returns {{value: number, overload: boolean, wasted: number}}   overload: this marked the last box.
 */
export function markStress(value, n, max = 7, permanent = 0) {
  const cap = Math.max(0, max - permanent);
  const next = clamp(value + n, 0, cap);
  return { value: next, overload: (n > 0) && (next >= cap) && (value < cap), wasted: Math.max(0, value + n - cap) };
}

/**
 * Whether a Runner can pay a stress cost now.
 * @param {number} value
 * @param {number} cost
 * @param {boolean} overloaded
 * @param {number} [max=7]
 * @param {number} [permanent=0]
 */
export function canPayStress(value, cost, overloaded, max = 7, permanent = 0) {
  if ( cost <= 0 ) return true;
  if ( overloaded ) return false;
  return (value + cost) <= (max - permanent);
}

/**
 * Take harm at a level. A filled level moves the harm up; beyond level 3 it is time to die.
 * @param {{1: string[], 2: string[], 3: string[]}} harm   Slots per level; blank means empty.
 * @param {number} level        1–4.
 * @param {string} text
 * @param {object} [slots]      Slots per level.
 * @returns {{harm: object, level: number, dead: boolean}}
 */
export function takeHarm(harm, level, text, slots = { 1: 2, 2: 2, 3: 1 }) {
  const out = { 1: [...(harm[1] ?? [])], 2: [...(harm[2] ?? [])], 3: [...(harm[3] ?? [])] };
  for ( let l = clamp(level, 1, 4); l <= 3; l++ ) {
    const row = out[l];
    while ( row.length < slots[l] ) row.push("");
    const i = row.findIndex(s => !s);
    if ( i >= 0 ) {
      row[i] = text || "—";
      return { harm: out, level: l, dead: false };
    }
  }
  return { harm: out, level: 4, dead: true };
}

/**
 * The penalties a Runner's harm brings.
 * @param {{1: string[], 2: string[], 3: string[]}} harm
 * @param {{1?: boolean, 2?: boolean}} [ignore]    Penalties waived by Taking a Breather.
 */
export function harmPenalties(harm, ignore = {}) {
  const filled = l => (harm[l] ?? []).some(s => !!s);
  return {
    lessEffect: filled(1) && !ignore[1],
    minusDie: filled(2) && !ignore[2],
    out: filled(3)
  };
}

/**
 * Bring all harm down one level (recovery in downtime). Level 1 harm heals.
 * @param {{1: string[], 2: string[], 3: string[]}} harm
 * @param {object} [slots]
 */
export function reduceHarm(harm, slots = { 1: 2, 2: 2, 3: 1 }) {
  const pad = (row, n) => { const r = row.filter(Boolean).slice(0, n); while ( r.length < n ) r.push(""); return r; };
  const moved1 = (harm[2] ?? []).filter(Boolean);
  const moved2 = (harm[3] ?? []).filter(Boolean);
  // Anything that will not fit a lower level stays where it is.
  const l1 = moved1.slice(0, slots[1]);
  const l2 = [...moved2, ...moved1.slice(slots[1])].slice(0, slots[2]);
  const l3 = [...moved2, ...moved1.slice(slots[1])].slice(slots[2]);
  return { 1: pad(l1, slots[1]), 2: pad(l2, slots[2]), 3: pad(l3, slots[3]) };
}

/**
 * The dice for an Angle Roll: the approach's rating, less for a glitched approach, each Debt and
 * a failed or abandoned run, more for each Cred.
 * @param {object} o
 * @param {number} o.approach
 * @param {boolean} [o.glitched]
 * @param {number} [o.debt]
 * @param {number} [o.cred]
 * @param {string} [o.run]   "", "failedRequirements" or "abandoned".
 */
export function anglePool(o) {
  const parts = [{ n: o.approach ?? 0, key: "approach" }];
  if ( o.glitched ) parts.push({ n: -1, key: "glitched" });
  if ( o.debt ) parts.push({ n: -o.debt, key: "debt" });
  if ( o.run === "abandoned" ) parts.push({ n: -2, key: "abandoned" });
  else if ( o.run === "failedRequirements" ) parts.push({ n: -1, key: "failedRequirements" });
  if ( o.cred ) parts.push({ n: o.cred, key: "cred" });
  return { pool: parts.reduce((n, p) => n + p.n, 0), parts };
}

/**
 * Take a Breather: what each result allows.
 * @param {string} result
 * @returns {{clear: number|"all", ignore: number[], either: boolean}}
 */
export function breather(result) {
  switch ( result ) {
    case "critical": return { clear: "all", ignore: [1, 2], either: false };
    case "success": return { clear: 3, ignore: [1, 2], either: true };
    case "partial": return { clear: 2, ignore: [1], either: false };
    default: return { clear: 1, ignore: [], either: false };
  }
}

/** Segments ticked on a side project by result. */
export function projectTicks(result) {
  return { failure: 1, partial: 2, success: 3, critical: 5 }[result] ?? 1;
}

/**
 * The stress a flashback costs: 1 for the likely, 2 or more for the elaborate, one less for a drawback.
 * @param {number} base
 * @param {boolean} drawback
 */
export function flashbackCost(base, drawback = false) {
  return Math.max(0, (Number(base) || 0) - (drawback ? 1 : 0));
}

/**
 * Settle a group action: the best result stands; the leader marks 1 stress per failure.
 * @param {string} leaderResult
 * @param {string[]} others
 */
export function groupOutcome(leaderResult, others = []) {
  const all = [leaderResult, ...others];
  const best = all.reduce((b, r) => bestResult(r, b), "failure");
  const failures = all.filter(r => r === "failure").length;
  return { best, failures };
}

/**
 * Tick a progress track.
 * @param {number} value
 * @param {number} n
 * @param {number} size
 */
export function tickTrack(value, n, size) {
  const next = clamp(value + n, 0, size);
  return { value: next, full: next >= size };
}

/** Load used: marks of gear plus extra load from drawbacks. */
export function loadUsed(marks, extra = 0) {
  return marks + Math.max(0, extra);
}
