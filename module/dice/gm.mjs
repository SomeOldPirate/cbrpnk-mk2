/**
 * The GM's side of the run: the run itself, adversaries acting, and wrapping up.
 * @module cbrpnk/dice/gm
 */

import CBR, { SYSTEM_ID } from "../config.mjs";
import * as R from "./rules.mjs";
import { promptForm } from "./dialogs.mjs";
import { postCard, t, esc, onCardButton, myCharacter, spendButton } from "../helpers/chat.mjs";
import { actionRoll, stakes, list, flagged } from "./action.mjs";

/* -------------------------------------------- */
/*  The run                                     */
/* -------------------------------------------- */

/** The current run, as kept in a world setting. */
export function getRun() {
  return foundry.utils.mergeObject(blankRun(), game.settings.get(SYSTEM_ID, "run") ?? {}, { inplace: false });
}

export function blankRun() {
  return { title: "", objective: "", target: "", payload: "", location: "", plan: "", planDetail: "", twist: "",
    phase: "setup", operator: "", notes: "" };
}

/** Change the run (GM only). Everyone's board re-renders through the setting's onChange. */
export async function setRun(changes) {
  if ( !game.user.isGM ) return;
  return game.settings.set(SYSTEM_ID, "run", { ...getRun(), ...changes });
}

/** Edit the run's outline. */
export async function editRun() {
  if ( !game.user.isGM ) return;
  const run = getRun();
  const form = await promptForm({
    title: t("CBR.Run.edit"), template: "run", icon: "fa-solid fa-satellite-dish", ok: t("CBR.Run.save"), okIcon: "fa-solid fa-floppy-disk",
    width: 560,
    data: { run, plans: Object.entries(CBR.plans).map(([k, p]) => ({ key: k, label: t(p.label), detail: t(p.detail), selected: k === run.plan })) }
  });
  if ( !form ) return null;
  return setRun(form);
}

/** Move the run to a phase, and say so. */
export async function setPhase(phase) {
  if ( !game.user.isGM || !(phase in CBR.phases) ) return;
  const run = getRun();
  await setRun({ phase });
  const lines = [];
  if ( phase === "hot" && run.plan ) lines.push(`<strong>${t(CBR.plans[run.plan].label)}:</strong> ${esc(run.planDetail || "—")}`);
  const buttons = [];
  if ( phase === "logoff" ) buttons.push({ action: "angleRoll", who: "any", label: t("CBR.AngleRoll.make"), icon: "fa-solid fa-dice-d6" });
  return postCard({
    kind: "phase", kicker: run.title ? esc(run.title) : t("CBR.Run.lastRun"),
    title: t(CBR.phases[phase].label), outcome: t(CBR.phases[phase].hint), lines, buttons
  });
}

/**
 * Start a new run: reset per-run gear and resistances on every Runner.
 * Optionally a fresh one-shot: stress and harm too, tracks cleared.
 */
export async function newRun() {
  if ( !game.user.isGM ) return;
  const form = await promptForm({
    title: t("CBR.Run.new"), template: "new-run", icon: "fa-solid fa-rotate", ok: t("CBR.Run.start"), okIcon: "fa-solid fa-rotate",
    data: { campaign: game.settings.get(SYSTEM_ID, "campaign") }
  });
  if ( !form ) return null;
  for ( const a of game.actors.filter(x => x.type === "runner") ) await a.newRun({ fresh: !!form.fresh });
  if ( form.tracks ) {
    const tracks = game.actors.filter(a => a.type === "track" && a.system.pinned);
    for ( const tr of tracks ) await tr.update({ "system.pinned": false });
  }
  await setRun({ ...blankRun(), phase: "setup" });
  return postCard({ kind: "phase", kicker: t("CBR.Run.lastRun"), title: t("CBR.Run.newStarted"),
    outcome: t(form.fresh ? "CBR.Run.freshHint" : "CBR.Run.resetHint") });
}

/** Roll a run outline on the Framework's tables, for the GM's eyes. */
export async function generateRun() {
  if ( !game.user.isGM ) return;
  const roll = await new Roll(`${Object.keys(CBR.generator).length + 1}d6`).evaluate();
  const values = roll.dice[0].results.map(r => r.result);
  const pickFrom = (key, i) => CBR.generator[key][values[i] - 1];
  const keys = Object.keys(CBR.generator);
  const out = Object.fromEntries(keys.map((k, i) => [k, pickFrom(k, i)]));
  const twist = t(CBR.twists[(values[keys.length] - 1) % CBR.twists.length]);
  const lines = keys.map(k => `<strong>${t(`CBR.Generator.${k}`)}:</strong> ${esc(out[k])}`);
  lines.push(`<strong>${t("CBR.Generator.twist")}:</strong> ${twist}`);
  return postCard({
    kind: "generator", kicker: t("CBR.Generator.kicker"), title: `${esc(out.objective)}: ${esc(out.target)}`,
    subtitle: esc(out.payload), lines,
    buttons: [{ action: "useRun", who: "gm", key: "useRun", label: t("CBR.Generator.use"), icon: "fa-solid fa-check",
      data: { objective: `${out.objective}: ${out.target}`, target: out.target, payload: out.payload,
        location: `${out.exterior} / ${out.interior} (${out.environment}; ${out.streets})`, twist } }]
  }, { whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id) });
}

/* -------------------------------------------- */
/*  Adversaries                                 */
/* -------------------------------------------- */

/**
 * An adversary acts. Elite adversaries strike first with a consequence that must be resisted;
 * skilled ones are about to do something, and the Runners' response decides how well.
 * @param {Actor} hunter
 */
export async function adversaryActs(hunter) {
  if ( !game.user.isGM ) return;
  const sys = hunter.system;
  const elite = sys.tier === "elite";
  const runners = game.actors.filter(a => (a.type === "runner") && !a.system.dead);
  const form = await promptForm({
    title: t("CBR.Adversary.actsTitle", { name: hunter.name }),
    template: "adversary",
    icon: elite ? "fa-solid fa-skull" : "fa-solid fa-crosshairs",
    ok: t("CBR.Adversary.act"), okIcon: "fa-solid fa-bolt",
    data: {
      elite, threat: sys.threat, goal: sys.goal,
      levels: [1, 2, 3, 4].map(n => ({ n, checked: n === sys.threat, label: t(CBR.levels[n]) })),
      consequences: Object.entries(CBR.consequences).map(([k, v]) => ({ key: k, label: t(v) })),
      runners: runners.map(a => ({ id: a.id, name: a.name }))
    }
  });
  if ( !form ) return null;
  const level = R.clampLevel(form.level ?? sys.threat);
  const targets = list(form.targets).map(id => game.actors.get(id)).filter(Boolean);
  const kinds = flagged(form, "kind").filter(k => k in CBR.consequences).map(k => t(CBR.consequences[k]));
  const consequence = [kinds.join(", "), form.consequence].filter(Boolean).join(" — ");
  const lines = [];
  if ( targets.length ) lines.push(`<strong>${t("CBR.Adversary.targets")}:</strong> ${targets.map(a => esc(a.name)).join(", ")}`);
  if ( consequence ) lines.push(`<strong>${t("CBR.Call.consequence")}:</strong> ${esc(consequence)}`);
  const card = elite ? {
    kind: "strike", kicker: `${t(CBR.adversaryTiers.elite.label)} · ${t("CBR.Adversary.strikes")}`,
    title: form.what ? esc(form.what) : t("CBR.Adversary.strikesFirst", { name: esc(hunter.name) }),
    outcome: t("CBR.Adversary.eliteOutcome"), lines,
    ...stakes(level, 2), effectPips: null, effectLabel: null,
    buttons: [
      { action: "resist", who: "any", label: t("CBR.Card.resist"), icon: "fa-solid fa-shield-halved" },
      { action: "harm", who: "gm", label: t("CBR.Card.harm"), icon: "fa-solid fa-heart-crack" }
    ]
  } : {
    kind: "move", kicker: `${t(CBR.adversaryTiers[sys.tier].label)} · ${t("CBR.Adversary.moves")}`,
    title: form.what ? esc(form.what) : t("CBR.Adversary.aboutTo", { name: esc(hunter.name) }),
    outcome: t("CBR.Adversary.skilledOutcome"), lines,
    ...stakes(level, 2),
    buttons: [{ action: "respond", who: "any", label: t("CBR.Adversary.respond"), icon: "fa-solid fa-dice-d6", data: { threat: level } }]
  };
  return postCard(card, { actor: hunter, flags: { consequence, roll: { threat: level }, targets: targets.map(a => a.id) } });
}

/* -------------------------------------------- */
/*  Card buttons                                */
/* -------------------------------------------- */

export function registerGMButtons() {
  onCardButton("useRun", async ({ message, data }) => {
    await setRun({ objective: data.objective, target: data.target, payload: data.payload, location: data.location, twist: data.twist });
    return spendButton(message, "useRun");
  });
  onCardButton("respond", async ({ message, data }) => {
    const me = myCharacter();
    if ( !me ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
    return actionRoll(me, { threat: Number(data.threat) || 2, effect: 2, consequence: message.getFlag(SYSTEM_ID, "consequence") ?? "" });
  });
}

