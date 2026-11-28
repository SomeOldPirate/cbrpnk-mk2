/**
 * The action roll and what hangs off it: assists, group actions, calls for a roll, ticking tracks.
 * @module cbrpnk/dice/action
 */

import CBR, { SYSTEM_ID } from "../config.mjs";
import * as R from "./rules.mjs";
import { rollPool, resultLabel, glitchFields, levelPips } from "./roller.mjs";
import { promptForm, liveSummary } from "./dialogs.mjs";
import { postCard, t, esc, onCardButton, myCharacter, spendButton } from "../helpers/chat.mjs";

/* -------------------------------------------- */
/*  Shared helpers                              */
/* -------------------------------------------- */

/** Whether the +Weird plugin's ATTUNE skill is in play. */
export const weird = () => game.settings.get(SYSTEM_ID, "weird");

/** A valid key from a form value, which may arrive as a string, an array or nothing at all. */
export function pick(value, valid, fallback) {
  const options = Array.isArray(value) ? value : [value];
  const found = options.find(v => (typeof v === "string") && (v in valid));
  return found ?? ((fallback in valid) ? fallback : Object.keys(valid)[0]);
}

/** Checkboxes named prefix_suffix that are ticked: their suffixes. */
export const flagged = (d, prefix) => Object.entries(d ?? {}).filter(([k, v]) => k.startsWith(`${prefix}_`) && v).map(([k]) => k.slice(prefix.length + 1));

/** Form values that may come back as one string or several. */
export const list = v => (Array.isArray(v) ? v : (v ? [v] : [])).filter(x => (x !== "") && (x !== null) && (x !== false));

/** Approach choices for a Runner. */
export function approachChoices(actor, selected) {
  return Object.entries(CBR.approaches).map(([key, a]) => ({
    key, label: t(a.label), hint: t(a.hint), flaw: t(a.flaw),
    dice: actor.system.approach[key].dice, glitched: actor.system.approach[key].glitched,
    checked: key === selected, pips: Array.from({ length: CBR.maxApproach }, (_, i) => i < actor.system.approach[key].dice)
  }));
}

/** Skill choices for a Runner. */
export function skillChoices(actor, selected) {
  const sys = actor.system;
  const out = Object.entries(CBR.skills).filter(([, s]) => !s.weird || weird() || (sys.skills.ATTUNE.dice > 0))
    .map(([key, s]) => ({ key, label: t(s.label), dice: sys.skills[key].dice, expertise: sys.skills[key].expertise, selected: key === selected }));
  if ( sys.customSkill.label ) out.push({ key: "custom", label: sys.customSkill.label, dice: sys.customSkill.dice,
    expertise: sys.customSkill.expertise, selected: selected === "custom" });
  return out;
}

/** The display name of a skill. */
export function skillLabel(actor, key) {
  if ( key === "custom" ) return actor.system.customSkill.label || t("CBR.Skill.custom");
  return CBR.skills[key] ? t(CBR.skills[key].label) : "";
}

/** Runners other than this one. */
export function teammates(actor) {
  return game.actors.filter(a => (a.type === "runner") && (a.id !== actor?.id) && !a.system.dead)
    .map(a => ({ id: a.id, name: a.name, overloaded: a.system.stress.overloaded }));
}

/** Level pips and labels for the card. */
export function stakes(threat, effect) {
  return {
    stakes: true, threat, effect,
    threatPips: levelPips(threat), effectPips: levelPips(effect),
    threatLabel: t(CBR.levels[threat]), effectLabel: t(CBR.levels[effect])
  };
}

/** Buttons for a roll that brings consequences. */
export function consequenceButtons() {
  return [
    { action: "resist", who: "owner", label: t("CBR.Card.resist"), icon: "fa-solid fa-shield-halved" },
    { action: "protect", who: "others", label: t("CBR.Card.protect"), icon: "fa-solid fa-people-arrows" },
    { action: "harm", who: "gm", label: t("CBR.Card.harm"), icon: "fa-solid fa-heart-crack" }
  ];
}

/** Which Runner answers a button: the card's actor if the user owns it, else their own. */
export function respondent(actor) {
  if ( actor?.isOwner && (actor.type === "runner") ) return actor;
  return myCharacter();
}

/* -------------------------------------------- */
/*  Action roll                                 */
/* -------------------------------------------- */

/**
 * Prompt for and make an action roll.
 * @param {Actor} actor
 * @param {object} [preset]
 * @param {string} [preset.approach]
 * @param {string} [preset.skill]
 * @param {number} [preset.threat]
 * @param {number} [preset.effect]
 * @param {boolean} [preset.locked]     Threat and Effect set by the GM; only trading them together is open.
 * @param {string} [preset.goal]
 * @param {string} [preset.groupOf]     Joining a group action led on this message.
 * @param {string} [preset.project]     Working a side project: the track's id.
 * @param {string} [preset.consequence] What's at stake, as the GM said.
 */
export async function actionRoll(actor, preset = {}) {
  if ( !actor ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
  const sys = actor.system;
  if ( sys.dead ) return ui.notifications.warn(t("CBR.Roll.dead", { name: actor.name }));
  const approach = preset.approach ?? Object.entries(sys.approach).sort((a, b) => b[1].dice - a[1].dice)[0][0];
  const threat = R.clampLevel(preset.threat ?? CBR.standardLevel);
  const effect = R.clampLevel(preset.effect ?? CBR.standardLevel);
  const data = {
    goal: preset.goal ?? "",
    consequence: preset.consequence ?? "",
    approaches: approachChoices(actor, approach),
    skills: skillChoices(actor, preset.skill ?? ""),
    threat, effect, locked: !!preset.locked,
    threatPips: levelPips(threat), effectPips: levelPips(effect),
    teammates: teammates(actor),
    overloaded: sys.stress.overloaded,
    stress: sys.stress.value, stressAvailable: sys.stress.available,
    augmentations: sys.augmentations.map((a, i) => ({ index: i, name: a.name || t("CBR.Aug.unnamed"), glitched: a.glitched })),
    glitchedGear: [
      ...sys.gear.custom.filter(g => g.glitched && g.marked && !g.crossed).map(g => ({ name: g.name })),
      ...sys.assets.filter(a => a.glitched).map(a => ({ name: a.name }))
    ],
    pushBenefits: Object.entries(CBR.pushBenefits).map(([k, v]) => ({ key: k, label: t(v) })),
    penalties: sys.penalties,
    canLead: !preset.groupOf && !preset.project,
    joining: !!preset.groupOf,
    project: !!preset.project,
    rookie: sys.rookie.enabled
  };
  const form = await promptForm({
    title: t("CBR.Roll.actionTitle", { name: actor.name }),
    template: "action",
    data,
    width: 560,
    onRender: f => {
      bindLevels(f, !!preset.locked);
      liveSummary(f, d => summarizeAction(actor, d));
    }
  });
  if ( !form ) return null;
  return resolveAction(actor, { ...form, groupOf: preset.groupOf ?? null, project: preset.project ?? null,
    baseThreat: threat, baseEffect: effect, locked: !!preset.locked });
}

/**
 * Wire the Threat and Effect steppers: each alone (unless locked), or both together.
 * @param {HTMLFormElement} form
 * @param {boolean} locked
 */
export function bindLevels(form, locked) {
  const input = name => form.querySelector(`input[name="${name}"]`);
  const paint = () => {
    for ( const name of ["threat", "effect"] ) {
      const v = Number(input(name)?.value) || 2;
      form.querySelectorAll(`[data-pips="${name}"] i`).forEach((el, i) => el.classList.toggle("is-on", i < v));
      const label = form.querySelector(`[data-level-label="${name}"]`);
      if ( label ) label.textContent = t(CBR.levels[v]);
    }
  };
  form.addEventListener("click", event => {
    const button = event.target.closest("[data-level]");
    if ( !button ) return;
    event.preventDefault();
    const names = (button.dataset.level === "both") ? ["threat", "effect"] : [button.dataset.level];
    if ( locked && (names.length === 1) ) return;
    const step = Number(button.dataset.step);
    // Trading moves both together, so only if both can move.
    if ( names.length === 2 && names.some(n => R.clampLevel(Number(input(n).value) + step) === Number(input(n).value)) ) return;
    for ( const n of names ) input(n).value = R.clampLevel(Number(input(n).value) + step);
    paint();
    form.dispatchEvent(new Event("change", { bubbles: true }));
  });
  paint();
}

/** Read an action form into the rules' terms. */
function termsFor(actor, d) {
  const sys = actor.system;
  const approach = pick(d.approach, CBR.approaches, "AGGRESSIVE");
  const skill = sys.skill(d.skill);
  const augs = flagged(d, "aug").map(Number).filter(i => sys.augmentations[i]);
  const glitchedAugs = augs.filter(i => sys.augmentations[i].glitched).length;
  const push = (d.push in CBR.pushBenefits) ? d.push : "";
  return {
    approach, skillKey: skill ? d.skill : "", augs,
    terms: {
      approach: sys.approach[approach].dice,
      skill: skill?.dice ?? 0,
      threat: Number(d.threat), effect: Number(d.effect),
      approachGlitched: sys.approach[approach].glitched,
      glitchedFactors: glitchedAugs + flagged(d, "gg").length + Math.max(0, Number(d.otherGlitches) || 0),
      push, pushCost: (d.pushCost === "glitch" || sys.stress.overloaded) ? "glitch" : "stress",
      assist: !!d.assist,
      expertise: (skill?.expertise ? d.expertise : "") ?? "",
      augments: augs.length,
      harm: sys.penalties,
      bonus: Number(d.bonus) || 0
    }
  };
}

function summarizeAction(actor, d) {
  const sys = actor.system;
  const { terms } = termsFor(actor, d);
  const r = R.actionRoll(terms);
  const bits = [r.pool > 0 ? t("CBR.Roll.poolN", { n: r.pool }) : t("CBR.Roll.poolZero")];
  if ( r.glitches ) bits.push(t("CBR.Roll.glitchN", { n: Math.min(r.glitches, R.dicePool(r.pool).dice) }));
  bits.push(`T${r.threat} · E${r.effect}`);
  if ( r.stress ) bits.push(t("CBR.Roll.costs", { n: r.stress }));
  if ( d.assist ) bits.push(t("CBR.Roll.assistCost"));
  const warn = [];
  if ( r.blocked === "out" ) warn.push(t("CBR.Harm.outWarn"));
  if ( r.stress && !R.canPayStress(sys.stress.value, r.stress, sys.stress.overloaded, sys.stress.max, sys.stress.permanent) ) {
    warn.push(sys.stress.overloaded ? t("CBR.Stress.overloadedWarn") : t("CBR.Stress.cantPay"));
  } else if ( r.stress && ((sys.stress.value + r.stress) >= sys.stress.available) ) warn.push(t("CBR.Stress.overloadWarn"));
  return `<strong>${bits.join(" · ")}</strong>${warn.map(w => `<span class="cp-warn">${w}</span>`).join("")}`;
}

/**
 * Roll an action from a completed form.
 * @param {Actor} actor
 * @param {object} d
 */
export async function resolveAction(actor, d) {
  const sys = actor.system;
  const { approach, skillKey, augs, terms } = termsFor(actor, d);
  // A GM's call fixes Threat and Effect; the player may only trade them together.
  if ( d.locked ) {
    const shift = Number(d.threat) - d.baseThreat;
    terms.threat = R.clampLevel(d.baseThreat + shift);
    terms.effect = R.clampLevel(d.baseEffect + shift);
  }
  const r = R.actionRoll(terms);
  if ( r.blocked === "out" ) return ui.notifications.warn(t("CBR.Harm.outWarn"));
  if ( r.stress && !R.canPayStress(sys.stress.value, r.stress, sys.stress.overloaded, sys.stress.max, sys.stress.permanent) ) {
    return ui.notifications.warn(sys.stress.overloaded ? t("CBR.Stress.overloadedWarn") : t("CBR.Stress.cantPay"));
  }
  let assister = null;
  if ( d.assist ) {
    assister = game.actors.get(d.assist);
    if ( assister?.system.stress.overloaded ) {
      return ui.notifications.warn(t("CBR.Roll.assistOverloaded", { name: assister.name }));
    }
  }

  const lines = [];
  for ( const p of r.parts.slice(2) ) lines.push(`${p.n > 0 ? "+" : ""}${p.n}d ${t(`CBR.Part.${p.key}`)}`);
  for ( const n of r.notes ) lines.push(t(`CBR.Note.${n}`));
  if ( augs.length ) lines.push(t("CBR.Roll.augmented", { names: augs.map(i => esc(sys.augmentations[i].name || t("CBR.Aug.unnamed"))).join(", ") }));
  if ( terms.approachGlitched ) lines.push(t("CBR.Roll.approachGlitched", { flaw: t(CBR.approaches[approach].flaw) }));
  if ( d.push && (terms.pushCost === "glitch") ) lines.push(t("CBR.Note.pushGlitch"));
  if ( d.setup ) lines.push(t("CBR.Roll.setupNote"));
  if ( d.consequence ) lines.push(`<strong>${t("CBR.Roll.atStake")}:</strong> ${esc(d.consequence)}`);

  const rolled = await rollPool(r.pool, r.glitches);
  const good = (rolled.result === "critical") || (rolled.result === "success");
  const buttons = [];
  if ( !good || (rolled.glitch && rolled.glitch.glitch !== "none") ) buttons.push(...consequenceButtons());
  if ( rolled.result !== "failure" ) buttons.push({ action: "tick", who: "gm", label: t("CBR.Card.tickEffect", { n: r.effect }),
    icon: "fa-solid fa-forward", data: { n: r.effect, side: "runners" } });
  if ( !good ) buttons.push({ action: "tick", who: "gm", label: t("CBR.Card.tickThreat", { n: r.threat }),
    icon: "fa-solid fa-backward", data: { n: r.threat, side: "opposition" } });

  if ( assister ) {
    if ( assister.isOwner ) lines.push(t("CBR.Roll.assistedBy", { name: esc(assister.name) }));
    else {
      lines.push(t("CBR.Roll.assistPending", { name: esc(assister.name) }));
      buttons.push({ action: "assistStress", who: "target", target: assister.uuid, key: "assistStress",
        label: t("CBR.Card.assistStress", { name: assister.name }), icon: "fa-solid fa-hand-holding-hand" });
    }
  }
  const leading = !!d.lead && !d.groupOf && !d.project;
  if ( leading ) {
    buttons.push({ action: "joinGroup", who: "others", label: t("CBR.Card.joinGroup"), icon: "fa-solid fa-people-group", key: "joinGroup" });
    buttons.push({ action: "closeGroup", who: "owner", label: t("CBR.Card.closeGroup"), icon: "fa-solid fa-flag-checkered", key: "closeGroup" });
  }

  // Side projects tick by result.
  let project = null;
  if ( d.project ) {
    project = game.actors.get(d.project);
    const n = R.projectTicks(rolled.result);
    if ( project?.isOwner ) {
      const tk = R.tickTrack(project.system.value, n, project.system.size);
      await project.update({ "system.value": tk.value });
      lines.push(t("CBR.Downtime.projectTicked", { n, name: esc(project.name), value: tk.value, size: project.system.size }));
    } else if ( project ) {
      buttons.push({ action: "tickTrack", who: "gm", key: "tickTrack", label: t("CBR.Downtime.projectTick", { n, name: project.name }),
        icon: "fa-solid fa-diagram-project", data: { track: project.id, n } });
    }
  }

  const skillName = skillKey ? skillLabel(actor, skillKey) : "";
  const card = {
    kind: leading ? "group" : (d.project ? "project" : "action"),
    kicker: [t(CBR.approaches[approach].label), esc(skillName)].filter(Boolean).join(" + ")
      + (leading ? ` · ${t("CBR.Roll.leading")}` : d.groupOf ? ` · ${t("CBR.Roll.joining")}` : "")
      + (d.setup ? ` · ${t("CBR.Roll.setup")}` : ""),
    title: d.goal ? esc(d.goal) : (project ? esc(project.name) : t("CBR.Roll.action")),
    ...stakes(r.threat, r.effect),
    dice: rolled.dice, zero: rolled.zero,
    result: rolled.result, resultLabel: resultLabel(rolled.result),
    outcome: t(`CBR.Outcome.${rolled.result}`),
    ...glitchFields(rolled.glitch),
    lines, buttons
  };
  const message = await postCard(card, {
    actor, rolls: [rolled.roll],
    flags: { roll: { approach, skill: skillKey, threat: r.threat, effect: r.effect, result: rolled.result,
      glitch: rolled.glitch?.glitch ?? null, groupOf: d.groupOf ?? null, leader: leading } }
  });

  // Costs, after the dice are seen.
  if ( r.stress ) await actor.addStress(r.stress, { reason: t("CBR.Roll.stressReason"), quiet: true });
  if ( assister?.isOwner ) await assister.addStress(1, { reason: t("CBR.Roll.assistReason", { name: actor.name }), quiet: true });
  return message;
}

/* -------------------------------------------- */
/*  The GM calls for a roll                     */
/* -------------------------------------------- */

/** Set the stakes and ask a Runner to roll. */
export async function callForRoll(preset = {}) {
  const runners = game.actors.filter(a => (a.type === "runner") && a.hasPlayerOwner && !a.system.dead);
  const form = await promptForm({
    title: t("CBR.Call.title"),
    template: "call",
    icon: "fa-solid fa-tower-broadcast",
    ok: t("CBR.Call.ok"),
    okIcon: "fa-solid fa-tower-broadcast",
    data: {
      actors: runners.map(a => ({ id: a.id, name: a.name })),
      approaches: Object.entries(CBR.approaches).map(([k, a]) => ({ key: k, label: t(a.label) })),
      skills: Object.entries(CBR.skills).filter(([, s]) => !s.weird || weird()).map(([k, s]) => ({ key: k, label: t(s.label) })),
      consequences: Object.entries(CBR.consequences).map(([k, v]) => ({ key: k, label: t(v) })),
      threat: preset.threat ?? 2, effect: preset.effect ?? 2,
      threatPips: levelPips(preset.threat ?? 2), effectPips: levelPips(preset.effect ?? 2),
      goal: preset.goal ?? ""
    },
    onRender: f => bindLevels(f, false)
  });
  if ( !form ) return null;
  const actors = list(form.actors).map(id => game.actors.get(id)).filter(Boolean);
  const threat = R.clampLevel(form.threat);
  const effect = R.clampLevel(form.effect);
  const lines = [];
  if ( form.approach ) lines.push(`<strong>${t("CBR.Approach.label")}:</strong> ${t(CBR.approaches[form.approach]?.label ?? "")}`);
  if ( form.skill ) lines.push(`<strong>${t("CBR.Skill.label")}:</strong> ${t(CBR.skills[form.skill]?.label ?? "")}`);
  const kinds = flagged(form, "kind").filter(k => k in CBR.consequences).map(k => t(CBR.consequences[k]));
  if ( kinds.length || form.consequence ) {
    lines.push(`<strong>${t("CBR.Call.consequence")}:</strong> ${[kinds.join(", "), esc(form.consequence)].filter(Boolean).join(" — ")}`);
  }
  const card = {
    kind: "call",
    kicker: t("CBR.Call.kicker"),
    title: form.goal ? esc(form.goal) : t("CBR.Call.anyAction"),
    subtitle: actors.length ? actors.map(a => esc(a.name)).join(", ") : t("CBR.Call.anyone"),
    ...stakes(threat, effect),
    lines,
    buttons: [{ action: "answerCall", who: "any", label: t("CBR.Card.rollAction"), icon: "fa-solid fa-dice-d6",
      data: { approach: form.approach ?? "", skill: form.skill ?? "", threat, effect } }]
  };
  return postCard(card, { flags: { call: { actors: actors.map(a => a.id), goal: form.goal ?? "",
    consequence: [kinds.join(", "), form.consequence].filter(Boolean).join(" — ") } } });
}

/* -------------------------------------------- */
/*  Progress tracks                             */
/* -------------------------------------------- */

/**
 * Tick a progress track by some segments: pick which one.
 * @param {number} n
 * @param {"runners"|"opposition"} side
 */
export async function tickPrompt(n, side = "runners") {
  const tracks = game.actors.filter(a => (a.type === "track") && a.isOwner);
  if ( !tracks.length ) return ui.notifications.warn(t("CBR.Track.none"));
  const form = await promptForm({
    title: t("CBR.Track.tickTitle", { n }),
    template: "tick",
    icon: "fa-solid fa-bars-progress",
    ok: t("CBR.Track.tick"),
    okIcon: "fa-solid fa-forward",
    data: {
      n, side,
      tracks: tracks.sort((a, b) => Number(b.system.pinned) - Number(a.system.pinned)).map((a, i) => ({
        id: a.id, name: a.name, checked: i === 0, opposed: a.system.opposed,
        value: a.system.value, size: a.system.size, opposedValue: a.system.opposedValue, opposedSize: a.system.opposedSize,
        label: a.system.label, opposedLabel: a.system.opposedLabel
      }))
    }
  });
  if ( !form?.track ) return null;
  const track = game.actors.get(form.track);
  return tickTrack(track, Number(form.n) || n, form.side ?? side);
}

/**
 * Tick a track and announce it if that fills it.
 * @param {Actor} track
 * @param {number} n
 * @param {"runners"|"opposition"} side
 */
export async function tickTrack(track, n, side = "runners") {
  if ( !track?.isOwner ) return null;
  const sys = track.system;
  const opp = (side === "opposition") && sys.opposed;
  const r = R.tickTrack(opp ? sys.opposedValue : sys.value, n, opp ? sys.opposedSize : sys.size);
  await track.update({ [opp ? "system.opposedValue" : "system.value"]: r.value });
  if ( r.full ) {
    await postCard({ kind: "track", kicker: t(CBR.trackKinds[sys.kind]), title: esc(track.name),
      resultLabel: t("CBR.Track.filled"),
      outcome: esc((opp ? sys.opposedLabel : sys.label) || "") }, {});
  }
  return r;
}

/* -------------------------------------------- */
/*  Harm from the GM                            */
/* -------------------------------------------- */

/**
 * Inflict harm on a Runner.
 * @param {Actor} [actor]
 * @param {object} [preset]
 */
export async function harmPrompt(actor, preset = {}) {
  const runners = game.actors.filter(a => (a.type === "runner") && a.isOwner);
  if ( !runners.length ) return null;
  const form = await promptForm({
    title: t("CBR.Harm.title"),
    template: "harm",
    icon: "fa-solid fa-heart-crack",
    ok: t("CBR.Harm.apply"),
    okIcon: "fa-solid fa-heart-crack",
    data: {
      actors: runners.map(a => ({ id: a.id, name: a.name, selected: a.id === actor?.id })),
      levels: [1, 2, 3, 4].map(n => ({ n, label: t(n === 4 ? "CBR.Harm.level4" : CBR.harm[n].label),
        examples: n === 4 ? t("CBR.Harm.examples4") : t(CBR.harm[n].examples), checked: n === R.clampLevel(preset.level ?? 2) })),
      text: preset.text ?? ""
    }
  });
  if ( !form ) return null;
  const target = game.actors.get(form.actor) ?? actor;
  return target?.takeHarm(Number(form.level) || 1, form.text);
}

/* -------------------------------------------- */
/*  Card buttons                                */
/* -------------------------------------------- */

export function registerActionButtons() {
  onCardButton("tick", async ({ data }) => tickPrompt(Number(data.n) || 1, data.side));
  onCardButton("tickTrack", async ({ message, data }) => {
    const track = game.actors.get(data.track);
    if ( !track ) return;
    await tickTrack(track, Number(data.n) || 1, "runners");
    return spendButton(message, "tickTrack");
  });
  onCardButton("harm", async ({ message, actor }) => {
    const f = message.getFlag(SYSTEM_ID, "roll") ?? {};
    return harmPrompt(actor, { level: f.threat ?? 2 });
  });
  onCardButton("assistStress", async ({ message, button }) => {
    const target = button.dataset.cpTarget ? await fromUuid(button.dataset.cpTarget) : null;
    if ( !target?.isOwner ) return;
    await target.addStress(1, { reason: t("CBR.Roll.assistReason", { name: message.speaker.alias }) });
    return spendButton(message, "assistStress");
  });
  onCardButton("joinGroup", async ({ message }) => {
    const me = myCharacter();
    if ( !me ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
    const f = message.getFlag(SYSTEM_ID, "roll") ?? {};
    if ( game.messages.some(m => (m.getFlag(SYSTEM_ID, "roll")?.groupOf === message.id) && (m.speaker.actor === me.id)) ) {
      return ui.notifications.warn(t("CBR.Group.already"));
    }
    return actionRoll(me, { approach: f.approach, skill: f.skill, threat: f.threat, effect: f.effect, locked: true, groupOf: message.id });
  });
  onCardButton("closeGroup", async ({ message, actor }) => closeGroup(message, actor));
  onCardButton("render:group", decorateGroup);
  onCardButton("rollFrom", async ({ actor }) => { if ( actor?.isOwner ) return actionRoll(actor); });
  onCardButton("answerCall", async ({ message, data }) => {
    const call = message.getFlag(SYSTEM_ID, "call") ?? {};
    let who = null;
    if ( game.user.isGM && call.actors?.length ) who = game.actors.get(call.actors[0]);
    else if ( call.actors?.length ) who = call.actors.map(id => game.actors.get(id)).find(a => a?.isOwner) ?? myCharacter();
    else who = myCharacter();
    if ( !who ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
    return actionRoll(who, { approach: data.approach || undefined, skill: data.skill || undefined,
      threat: Number(data.threat), effect: Number(data.effect), locked: true, goal: call.goal, consequence: call.consequence });
  });
}

/** Rolls that joined a group action. */
function groupRolls(message) {
  return game.messages.filter(m => m.getFlag(SYSTEM_ID, "roll")?.groupOf === message.id);
}

/** Everyone in a group action, leader first. */
function groupEntries(message) {
  const lead = message.getFlag(SYSTEM_ID, "roll") ?? {};
  return [{ name: message.speaker.alias, ...lead }, ...groupRolls(message).map(m => ({ name: m.speaker.alias, ...m.getFlag(SYSTEM_ID, "roll") }))];
}

/** Show who has joined a group action, and the best result so far. */
function decorateGroup(message, el) {
  const slot = el.querySelector(".cp-card__slot");
  if ( !slot ) return;
  const all = groupEntries(message);
  const { best, failures } = R.groupOutcome(all[0].result, all.slice(1).map(r => r.result));
  slot.innerHTML = `<div class="cp-group">
    <ul>${all.map(r => `<li class="cp-group__${r.result}"><span>${esc(r.name)}</span><span>${resultLabel(r.result)}</span></li>`).join("")}</ul>
    <p><strong>${t("CBR.Group.best")}:</strong> ${resultLabel(best)}${failures ? ` · ${t("CBR.Group.failures", { n: failures })}` : ""}</p>
  </div>`;
}

/** Re-render group cards when someone joins. */
export function onCreateChatMessage(message) {
  const groupOf = message.getFlag(SYSTEM_ID, "roll")?.groupOf;
  if ( !groupOf ) return;
  const lead = game.messages.get(groupOf);
  if ( lead ) ui.chat?.updateMessage?.(lead);
}

/** The leader settles a group action: the best result for all, 1 stress for each failure. */
async function closeGroup(message, leader) {
  if ( !leader?.isOwner ) return;
  const lead = message.getFlag(SYSTEM_ID, "roll") ?? {};
  const all = groupEntries(message);
  const { best, failures } = R.groupOutcome(all[0].result, all.slice(1).map(r => r.result));
  const good = (best === "success") || (best === "critical");
  await postCard({
    kind: "action",
    kicker: t("CBR.Group.kicker"),
    title: t("CBR.Group.result", { name: esc(leader.name) }),
    ...stakes(lead.threat ?? 2, lead.effect ?? 2),
    result: best, resultLabel: resultLabel(best),
    outcome: t(`CBR.Outcome.${best}`),
    lines: [t("CBR.Group.participants", { names: all.map(r => esc(r.name)).join(", ") }),
      failures ? t("CBR.Group.leaderStress", { n: failures }) : t("CBR.Group.noStress")],
    buttons: good ? [] : consequenceButtons()
  }, { actor: leader, flags: { roll: { ...lead, result: best, groupOf: null, leader: false } } });
  if ( failures ) await leader.addStress(failures, { reason: t("CBR.Group.kicker"), quiet: true });
  await spendButton(message, "closeGroup");
  return spendButton(message, "joinGroup");
}
