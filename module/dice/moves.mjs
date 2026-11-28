/**
 * Everything a Runner does besides the action roll: resisting, flashbacks, taking a breather,
 * the Angle Roll, and Long-Shot downtime.
 * @module cbrpnk/dice/moves
 */

import CBR, { SYSTEM_ID } from "../config.mjs";
import * as R from "./rules.mjs";
import { rollPool, resultLabel } from "./roller.mjs";
import { promptForm, liveSummary } from "./dialogs.mjs";
import { postCard, updateCard, t, esc, onCardButton, myCharacter, spendButton } from "../helpers/chat.mjs";
import { actionRoll, approachChoices, respondent, pick } from "./action.mjs";

/** Gear a Runner has marked and not yet crossed off, which could be depleted for a die. */
function depletable(actor) {
  const sys = actor.system;
  const std = sys.gear.marked.filter(k => (k in CBR.gear) && !sys.gear.crossed.includes(k))
    .map(k => ({ key: k, label: t(CBR.gear[k].label) }));
  const custom = sys.gear.custom.map((g, i) => ({ g, i })).filter(({ g }) => g.marked && !g.crossed)
    .map(({ g, i }) => ({ key: `custom:${i}`, label: g.name || t("CBR.Gear.custom") }));
  return [...std, ...custom];
}

/** Cross off a gear key, standard or custom. */
async function deplete(actor, key) {
  if ( !key ) return;
  if ( key.startsWith("custom:") ) {
    const i = Number(key.split(":")[1]);
    const list = actor.system.toObject().gear.custom;
    if ( !list[i] ) return;
    list[i].crossed = true;
    return actor.update({ "system.gear.custom": list });
  }
  return actor.crossGear(key);
}

/** The label of a gear key. */
function gearLabel(actor, key) {
  if ( key?.startsWith("custom:") ) return actor.system.gear.custom[Number(key.split(":")[1])]?.name ?? "";
  return CBR.gear[key] ? t(CBR.gear[key].label) : "";
}

/* -------------------------------------------- */
/*  Resistance                                  */
/* -------------------------------------------- */

/**
 * Resist a consequence: deplete special resistance or armour, or roll an approach for stress.
 * @param {Actor} actor
 * @param {object} [preset]
 * @param {string} [preset.consequence]
 * @param {string} [preset.protecting]   Taking it for someone else.
 */
export async function resistRoll(actor, preset = {}) {
  if ( !actor ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
  const sys = actor.system;
  const methods = [];
  if ( !sys.specialResistance ) methods.push({ key: "special", label: t("CBR.Resist.method.special"), hint: t("CBR.Resist.method.specialHint") });
  if ( sys.hasArmor ) methods.push({ key: "armor", label: t("CBR.Resist.method.armor"), hint: t("CBR.Resist.method.armorHint") });
  if ( sys.hasHeavyArmor ) methods.push({ key: "armorHeavy", label: t("CBR.Resist.method.armorHeavy"), hint: t("CBR.Resist.method.armorHint") });
  if ( !sys.stress.overloaded ) methods.unshift({ key: "roll", label: t("CBR.Resist.method.roll"), hint: t("CBR.Resist.method.rollHint") });
  if ( !methods.length ) return ui.notifications.warn(t("CBR.Resist.noMethod"));
  methods[0].checked = true;
  const best = Object.entries(sys.approach).sort((a, b) => b[1].dice - a[1].dice)[0][0];
  const form = await promptForm({
    title: t("CBR.Resist.title", { name: actor.name }),
    template: "resist",
    icon: "fa-solid fa-shield-halved",
    ok: t("CBR.Resist.ok"),
    okIcon: "fa-solid fa-shield-halved",
    data: {
      consequence: preset.consequence ?? "",
      protecting: preset.protecting ?? "",
      methods,
      approaches: approachChoices(actor, best),
      gear: depletable(actor),
      overloaded: sys.stress.overloaded
    },
    onRender: f => liveSummary(f, d => {
      if ( d.method !== "roll" ) return `<strong>${t(`CBR.Resist.with.${d.method}`)}</strong>`;
      const n = (sys.approach[d.approach]?.dice ?? 0) + (d.gear ? 1 : 0);
      return `<strong>${n > 0 ? t("CBR.Roll.poolN", { n }) : t("CBR.Roll.poolZero")}</strong> · ${t("CBR.Resist.costTable")}`;
    })
  });
  if ( !form ) return null;
  const method = form.method || methods[0].key;
  if ( method !== "roll" ) return actor.useDefence(method, form.consequence);

  const approach = pick(form.approach, CBR.approaches, best);
  const pool = sys.approach[approach].dice + (form.gear ? 1 : 0);
  const r = await rollPool(pool);
  const stress = R.resistStress(r.result);
  const lines = [];
  if ( form.gear ) lines.push(t("CBR.Resist.depleted", { name: esc(gearLabel(actor, form.gear)) }));
  const card = {
    kind: "resist",
    kicker: `${t("CBR.Resist.kicker")} · ${t(CBR.approaches[approach].label)}`,
    title: form.consequence ? esc(form.consequence) : t("CBR.Resist.generic"),
    subtitle: preset.protecting ? t("CBR.Resist.protecting", { name: esc(preset.protecting) }) : "",
    dice: r.dice, zero: r.zero, result: r.result,
    resultLabel: t(`CBR.Resist.verdict.${r.result}`, { n: stress }),
    outcome: t("CBR.Resist.outcome"),
    lines
  };
  const message = await postCard(card, { actor, rolls: [r.roll] });
  if ( form.gear ) await deplete(actor, form.gear);
  if ( stress ) await actor.addStress(stress, { reason: t("CBR.Resist.kicker"), quiet: true });
  return message;
}

/* -------------------------------------------- */
/*  Flashbacks                                  */
/* -------------------------------------------- */

/** Call a flashback: an action in the past, or an asset, augmentation or upgrade acquired then. */
export async function flashback(actor) {
  const sys = actor.system;
  const form = await promptForm({
    title: t("CBR.Flashback.title", { name: actor.name }),
    template: "flashback",
    icon: "fa-solid fa-clock-rotate-left",
    ok: t("CBR.Flashback.ok"),
    okIcon: "fa-solid fa-clock-rotate-left",
    data: {
      kinds: Object.entries(CBR.flashbackKinds).map(([k, v], i) => ({ key: k, label: t(v), checked: i === 0 })),
      drawbacks: Object.entries(CBR.drawbacks).map(([k, v]) => ({ key: k, label: t(v.label), hint: t(v.hint) })),
      rookie: sys.rookie.enabled,
      overloaded: sys.stress.overloaded,
      campaign: game.settings.get(SYSTEM_ID, "campaign")
    },
    onRender: f => liveSummary(f, d => `<strong>${t("CBR.Flashback.cost", { n: flashbackCost(actor, d) })}</strong>`)
  });
  if ( !form ) return null;
  const cost = flashbackCost(actor, form);
  if ( cost && !R.canPayStress(sys.stress.value, cost, sys.stress.overloaded, sys.stress.max, sys.stress.permanent) ) {
    return ui.notifications.warn(sys.stress.overloaded ? t("CBR.Stress.overloadedWarn") : t("CBR.Stress.cantPay"));
  }
  const kind = (form.kind in CBR.flashbackKinds) ? form.kind : "action";
  const drawback = (form.drawback in CBR.drawbacks) ? form.drawback : "";
  const name = (form.name || "").trim();
  const desc = (form.desc || "").trim();
  const src = sys.toObject();
  const changes = {};
  const lines = [];

  // What was established.
  if ( kind === "asset" ) {
    changes["system.assets"] = [...src.assets, { name, desc, glitched: drawback === "glitched" }];
  } else if ( kind === "augmentation" ) {
    changes["system.augmentations"] = [...src.augmentations, { name, desc, glitched: drawback === "glitched", signature: false, grade: "mid" }];
  } else if ( kind === "upgrade" ) {
    changes["system.upgrades"] = [...src.upgrades, { name, desc }];
  }
  if ( kind !== "action" ) lines.push(`<strong>${t(CBR.flashbackKinds[kind])}:</strong> ${esc(name || "—")}${desc ? ` — ${esc(desc)}` : ""}`);

  // The drawback that paid for it.
  if ( drawback === "extraLoad" ) {
    const n = Math.max(1, Math.min(2, Number(form.extraLoad) || 1));
    changes["system.gear.extraLoad"] = Math.min(CBR.maxExtraLoad, sys.gear.extraLoad + n);
    lines.push(t("CBR.Drawback.extraLoadNote", { n }));
  } else if ( drawback === "glitched" ) {
    lines.push(t("CBR.Drawback.glitchedNote"));
  } else if ( drawback === "hunted" ) {
    changes["system.angle.hunted"] = true;
    if ( form.hunter ) changes["system.angle.huntedBy"] = form.hunter;
    lines.push(t("CBR.Drawback.huntedNote", { who: esc(form.hunter || "?") }));
  } else if ( drawback === "debt" ) {
    changes["system.angle.debt.value"] = Math.min(CBR.debtMax, sys.angle.debt.value + 1);
    if ( form.patron ) changes["system.angle.patron"] = form.patron;
    lines.push(t("CBR.Drawback.debtNote", { who: esc(form.patron || "?") }));
  }
  if ( form.permanent && game.settings.get(SYSTEM_ID, "campaign") && cost ) {
    changes["system.stress.permanent"] = Math.min(CBR.stressMax, sys.stress.permanent + cost);
    lines.push(t("CBR.Flashback.permanentNote", { n: cost }));
  }

  await postCard({
    kind: "flashback",
    kicker: `${t("CBR.Flashback.kicker")} · ${t(CBR.flashbackKinds[kind])}`,
    title: form.what ? esc(form.what) : t("CBR.Flashback.kicker"),
    subtitle: t("CBR.Flashback.cost", { n: cost }),
    lines,
    buttons: (kind === "action") ? [{ action: "rollFrom", who: "owner", label: t("CBR.Card.rollAction"), icon: "fa-solid fa-dice-d6" }] : []
  }, { actor });
  if ( Object.keys(changes).length ) await actor.update(changes);
  if ( cost ) await actor.addStress(cost, { reason: t("CBR.Flashback.kicker"), quiet: true });
}

/** A flashback's stress: 1 likely, 2+ elaborate; a drawback takes one off; a Rookie pays 1 more for assets and upgrades. */
function flashbackCost(actor, d) {
  const base = Math.max(0, Number(d.cost) || 1);
  let cost = R.flashbackCost(base, !!d.drawback && (d.drawback in CBR.drawbacks));
  if ( actor.system.rookie.enabled && ["asset", "upgrade"].includes(d.kind) ) cost += 1;
  return cost;
}

/* -------------------------------------------- */
/*  Take a Breather                             */
/* -------------------------------------------- */

/** Unwind: roll an approach to clear stress or shrug off harm penalties, and end an overload. */
export async function breather(actor) {
  const sys = actor.system;
  const best = Object.entries(sys.approach).sort((a, b) => b[1].dice - a[1].dice)[0][0];
  const form = await promptForm({
    title: t("CBR.Breather.title", { name: actor.name }),
    template: "breather",
    icon: "fa-solid fa-mug-hot",
    data: {
      approaches: approachChoices(actor, best),
      angle: sys.angle.type ? t(CBR.angles[sys.angle.type]) : "",
      gear: depletable(actor)
    },
    onRender: f => liveSummary(f, d => {
      const n = (sys.approach[d.approach]?.dice ?? 0) + (d.angle ? 1 : 0) + (d.gear ? 1 : 0);
      return `<strong>${n > 0 ? t("CBR.Roll.poolN", { n }) : t("CBR.Roll.poolZero")}</strong>`;
    })
  });
  if ( !form ) return null;
  const approach = pick(form.approach, CBR.approaches, best);
  const pool = sys.approach[approach].dice + (form.angle ? 1 : 0) + (form.gear ? 1 : 0);
  const r = await rollPool(pool);
  const b = R.breather(r.result);
  const lines = [];
  if ( form.angle ) lines.push(t("CBR.Breather.angleNote"));
  if ( form.gear ) lines.push(t("CBR.Resist.depleted", { name: esc(gearLabel(actor, form.gear)) }));
  if ( form.how ) lines.push(`<em>${esc(form.how)}</em>`);
  const buttons = [];
  const clear = (b.clear === "all") ? sys.stress.value : b.clear;
  buttons.push({ action: "breather", who: "owner", key: "breather", label: (b.clear === "all") ? t("CBR.Breather.clearAll") : t("CBR.Breather.clearN", { n: b.clear }),
    icon: "fa-solid fa-wind", data: { clear } });
  if ( b.either ) {
    buttons.push({ action: "breather", who: "owner", key: "breather", label: t("CBR.Breather.ignore1"), icon: "fa-solid fa-bandage", data: { ignore: "1" } });
    buttons.push({ action: "breather", who: "owner", key: "breather", label: t("CBR.Breather.ignore2"), icon: "fa-solid fa-bandage", data: { ignore: "2" } });
  } else if ( b.ignore.length ) {
    buttons.push({ action: "breather", who: "owner", key: "breather", label: t(b.ignore.length === 2 ? "CBR.Breather.ignoreBoth" : "CBR.Breather.ignore1"),
      icon: "fa-solid fa-bandage", data: { ignore: b.ignore.join(",") } });
  }
  await postCard({
    kind: "breather",
    kicker: `${t("CBR.Breather.kicker")} · ${t(CBR.approaches[approach].label)}`,
    title: t(`CBR.Breather.${r.result}`),
    dice: r.dice, zero: r.zero, result: r.result, resultLabel: resultLabel(r.result),
    outcome: t(`CBR.Breather.${r.result}Text`),
    lines, buttons
  }, { actor, rolls: [r.roll] });
  const changes = { "system.stress.overloaded": false };
  if ( form.gear ) await deplete(actor, form.gear);
  return actor.update(changes);
}

/* -------------------------------------------- */
/*  The Angle Roll                              */
/* -------------------------------------------- */

/** The epilogue: does the Runner score their Angle? */
export async function angleRoll(actor) {
  const sys = actor.system;
  const best = Object.entries(sys.approach).sort((a, b) => b[1].dice - a[1].dice)[0][0];
  const form = await promptForm({
    title: t("CBR.AngleRoll.title", { name: actor.name }),
    template: "angle",
    icon: "fa-solid fa-sunrise",
    data: {
      angle: sys.angle.type ? t(CBR.angles[sys.angle.type]) : t("CBR.Angle.none"),
      details: sys.angle.details,
      approaches: approachChoices(actor, best),
      debt: sys.angle.debt.value, cred: sys.angle.cred.value
    },
    onRender: f => liveSummary(f, d => {
      const a = pick(d.approach, CBR.approaches, best);
      const { pool, parts } = anglePool(actor, a, d.run);
      const bits = parts.slice(1).map(p => `${p.n > 0 ? "+" : ""}${p.n}d ${t(`CBR.AngleRoll.part.${p.key}`)}`);
      return `<strong>${pool > 0 ? t("CBR.Roll.poolN", { n: pool }) : t("CBR.Roll.poolZero")}</strong>${bits.length ? ` · ${bits.join(" · ")}` : ""}`;
    })
  });
  if ( !form ) return null;
  const approach = pick(form.approach, CBR.approaches, best);
  const { pool, parts } = anglePool(actor, approach, form.run);
  const r = await rollPool(pool);
  const lines = parts.slice(1).map(p => `${p.n > 0 ? "+" : ""}${p.n}d ${t(`CBR.AngleRoll.part.${p.key}`)}`);
  const buttons = [];
  if ( r.result !== "critical" ) buttons.push({ action: "stepUp", who: "owner", key: "stepUp", label: t("CBR.AngleRoll.stepUp"), icon: "fa-solid fa-heart-crack" });
  else buttons.push({ action: "offerHand", who: "owner", key: "offerHand", label: t("CBR.AngleRoll.offerHand"), icon: "fa-solid fa-handshake-angle" });
  return postCard({
    kind: "angle",
    kicker: `${t("CBR.AngleRoll.kicker")} · ${t(CBR.approaches[approach].label)}`,
    title: sys.angle.type ? t(CBR.angles[sys.angle.type]) : t("CBR.AngleRoll.kicker"),
    subtitle: sys.angle.details ? esc(sys.angle.details) : "",
    dice: r.dice, zero: r.zero, result: r.result, resultLabel: resultLabel(r.result),
    outcome: t(`CBR.AngleRoll.${r.result}`),
    lines, buttons
  }, { actor, rolls: [r.roll], flags: { angle: { result: r.result } } });
}

function anglePool(actor, approach, run) {
  const sys = actor.system;
  return R.anglePool({
    approach: sys.approach[approach].dice, glitched: sys.approach[approach].glitched,
    debt: sys.angle.debt.value, cred: sys.angle.cred.value,
    run: ["failedRequirements", "abandoned"].includes(run) ? run : ""
  });
}

/** Improve an Angle Roll card's result by a step. */
async function improveAngle(message, line) {
  const f = message.getFlag(SYSTEM_ID, "angle") ?? {};
  const result = R.bumpResult(f.result ?? "failure", 1);
  const card = message.getFlag(SYSTEM_ID, "card") ?? {};
  return updateCard(message, {
    result, resultLabel: resultLabel(result), outcome: t(`CBR.AngleRoll.${result}`),
    lines: [...(card.lines ?? []), line]
  }, { angle: { result } });
}

/* -------------------------------------------- */
/*  Long-Shot downtime                          */
/* -------------------------------------------- */

/**
 * A downtime activity between runs.
 * @param {Actor} actor
 * @param {string} key   recover, repair or project.
 */
export async function downtime(actor, key) {
  const sys = actor.system;
  if ( sys.downtime.used >= CBR.downtimeActivities ) return ui.notifications.warn(t("CBR.Downtime.noneLeft"));
  if ( key === "recover" ) {
    const form = await promptForm({
      title: t("CBR.Downtime.recover"), template: "recover", icon: "fa-solid fa-kit-medical", ok: t("CBR.Downtime.ok"), okIcon: "fa-solid fa-check",
      data: { stress: sys.stress.value, harm: [1, 2, 3].some(l => sys.harmLevels[l].some(Boolean)) }
    });
    if ( !form ) return null;
    const changes = { "system.downtime.used": sys.downtime.used + 1 };
    let line;
    if ( form.what === "harm" ) {
      const h = R.reduceHarm(sys.harmLevels);
      Object.assign(changes, { "system.harm.level1": h[1], "system.harm.level2": h[2], "system.harm.level3": h[3] });
      line = t("CBR.Downtime.recoverHarm");
    } else {
      Object.assign(changes, { "system.stress.value": 0, "system.stress.overloaded": false });
      line = t("CBR.Downtime.recoverStress");
    }
    await actor.update(changes);
    return postCard({ kind: "downtime", kicker: t("CBR.Downtime.kicker"), title: t("CBR.Downtime.recover"),
      resultLabel: line, lines: form.how ? [`<em>${esc(form.how)}</em>`] : [] }, { actor });
  }
  if ( key === "repair" ) {
    const glitched = [
      ...sys.augmentations.map((a, i) => ({ key: `aug:${i}`, label: a.name || t("CBR.Aug.unnamed"), on: a.glitched })),
      ...sys.gear.custom.map((g, i) => ({ key: `gear:${i}`, label: g.name, on: g.glitched })),
      ...sys.assets.map((a, i) => ({ key: `asset:${i}`, label: a.name, on: a.glitched }))
    ].filter(x => x.on);
    if ( !glitched.length ) return ui.notifications.info(t("CBR.Downtime.nothingGlitched"));
    const form = await promptForm({
      title: t("CBR.Downtime.repair"), template: "repair", icon: "fa-solid fa-screwdriver-wrench", ok: t("CBR.Downtime.ok"), okIcon: "fa-solid fa-check",
      data: { glitched: glitched.map((g, i) => ({ ...g, checked: i === 0 })) }
    });
    if ( !form?.what ) return null;
    const [type, index] = form.what.split(":");
    const src = sys.toObject();
    const path = { aug: "augmentations", gear: "gear.custom", asset: "assets" }[type];
    const arr = foundry.utils.getProperty(src, path);
    if ( !arr?.[Number(index)] ) return null;
    arr[Number(index)].glitched = false;
    await actor.update({ [`system.${path}`]: arr, "system.downtime.used": sys.downtime.used + 1 });
    return postCard({ kind: "downtime", kicker: t("CBR.Downtime.kicker"), title: t("CBR.Downtime.repair"),
      resultLabel: t("CBR.Downtime.repaired", { name: esc(arr[Number(index)].name || "") }),
      lines: form.who ? [`<em>${esc(form.who)}</em>`] : [] }, { actor });
  }
  if ( key === "project" ) {
    const tracks = game.actors.filter(a => (a.type === "track") && a.testUserPermission(game.user, "OBSERVER"));
    const form = await promptForm({
      title: t("CBR.Downtime.project"), template: "project", icon: "fa-solid fa-diagram-project", ok: t("CBR.Downtime.workOn"), okIcon: "fa-solid fa-dice-d6",
      data: { tracks: tracks.map(a => ({ id: a.id, name: a.name, value: a.system.value, size: a.system.size })), sizes: CBR.trackSizes.slice(0, 3) }
    });
    if ( !form ) return null;
    let track = game.actors.get(form.track);
    if ( !track && form.name ) {
      track = await Actor.create({ name: form.name, type: "track", system: { size: Number(form.size) || 6, type: "task", pinned: false },
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER, [game.user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER } });
    }
    if ( !track ) return ui.notifications.warn(t("CBR.Downtime.pickProject"));
    const message = await actionRoll(actor, { project: track.id, goal: track.name });
    if ( message ) await actor.update({ "system.downtime.used": actor.system.downtime.used + 1 });
    return message;
  }
}

/* -------------------------------------------- */
/*  Card buttons                                */
/* -------------------------------------------- */

export function registerMoveButtons() {
  onCardButton("resist", async ({ message, actor }) => {
    const who = respondent(actor);
    const call = message.getFlag(SYSTEM_ID, "consequence") ?? "";
    if ( who ) return resistRoll(who, { consequence: call });
    ui.notifications.warn(t("CBR.Roll.noRunner"));
  });
  onCardButton("protect", async ({ message, actor }) => {
    const me = myCharacter();
    if ( !me ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
    return resistRoll(me, { protecting: actor?.name ?? message.speaker.alias ?? "", consequence: message.getFlag(SYSTEM_ID, "consequence") ?? "" });
  });
  onCardButton("breather", async ({ message, actor, data }) => {
    if ( !actor?.isOwner ) return;
    const changes = {};
    if ( data.clear ) {
      const n = Number(data.clear) || 0;
      changes["system.stress.value"] = Math.max(0, actor.system.stress.value - n);
      changes["system.stress.overloaded"] = false;
    }
    for ( const l of String(data.ignore ?? "").split(",").filter(Boolean) ) changes[`system.harm.ignore${l}`] = true;
    await actor.update(changes);
    const card = message.getFlag(SYSTEM_ID, "card") ?? {};
    await updateCard(message, { lines: [...(card.lines ?? []), `<strong>${esc(data.clear ? t("CBR.Breather.clearedN", { n: data.clear })
      : t("CBR.Breather.ignored", { levels: String(data.ignore).replace(",", " & ") }))}</strong>`] });
    return spendButton(message, "breather");
  });
  onCardButton("stepUp", async ({ message, actor }) => {
    if ( !actor?.isOwner ) return;
    const form = await promptForm({ title: t("CBR.AngleRoll.stepUp"), template: "step-up", icon: "fa-solid fa-heart-crack",
      ok: t("CBR.AngleRoll.pay"), okIcon: "fa-solid fa-heart-crack", data: {} });
    if ( !form?.cost ) return;
    await improveAngle(message, t("CBR.AngleRoll.steppedUp", { cost: esc(form.cost) }));
    return spendButton(message, "stepUp");
  });
  onCardButton("offerHand", async ({ message, actor }) => {
    if ( !actor?.isOwner ) return;
    const others = game.messages.contents.slice(-50).filter(m => m.getFlag(SYSTEM_ID, "angle") && (m.id !== message.id)
      && (m.getFlag(SYSTEM_ID, "angle").result !== "critical"));
    if ( !others.length ) return ui.notifications.info(t("CBR.AngleRoll.noOthers"));
    const form = await promptForm({ title: t("CBR.AngleRoll.offerHand"), template: "offer-hand", icon: "fa-solid fa-handshake-angle",
      ok: t("CBR.AngleRoll.offer"), okIcon: "fa-solid fa-handshake-angle",
      data: { others: others.map((m, i) => ({ id: m.id, name: m.speaker.alias, result: resultLabel(m.getFlag(SYSTEM_ID, "angle").result), checked: i === others.length - 1 })) } });
    const target = game.messages.get(form?.target);
    if ( !target ) return;
    const line = t("CBR.AngleRoll.handFrom", { name: esc(actor.name) });
    if ( target.canUserModify(game.user, "update") ) await improveAngle(target, line);
    else await postCard({ kind: "note", kicker: t("CBR.AngleRoll.kicker"), title: t("CBR.AngleRoll.offersHand", { name: esc(actor.name), to: esc(target.speaker.alias) }),
      buttons: [{ action: "applyHand", who: "gm", key: "applyHand", label: t("CBR.AngleRoll.applyHand"), icon: "fa-solid fa-check", data: { target: target.id, from: actor.name } }] }, { actor });
    return spendButton(message, "offerHand");
  });
  onCardButton("applyHand", async ({ message, data }) => {
    const target = game.messages.get(data.target);
    if ( !target ) return;
    await improveAngle(target, t("CBR.AngleRoll.handFrom", { name: esc(data.from) }));
    return spendButton(message, "applyHand");
  });
  onCardButton("angleRoll", async () => {
    const me = myCharacter();
    if ( !me ) return ui.notifications.warn(t("CBR.Roll.noRunner"));
    return angleRoll(me);
  });
}

