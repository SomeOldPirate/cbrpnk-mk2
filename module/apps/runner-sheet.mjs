/**
 * The Runner File: approaches and skills, stress and harm, augmentations, and a loadout picked on the fly.
 * @module cbrpnk/apps/runner-sheet
 */

import CBR, { SYSTEM_ID, TEMPLATES } from "../config.mjs";
import * as Action from "../dice/action.mjs";
import * as Moves from "../dice/moves.mjs";
import { postCard, t, esc } from "../helpers/chat.mjs";
import { activateListInputs, addListEntry, removeListEntry } from "./list-editing.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const { TextEditor } = foundry.applications.ux;

export default class RunnerSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  /** @inheritdoc */
  static DEFAULT_OPTIONS = {
    classes: ["cbrpnk", "cp-sheet", "cp-runner"],
    position: { width: 980, height: 800 },
    window: { resizable: true, icon: "fa-solid fa-user-astronaut" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      roll: this.#onRoll,
      resist: this.#onResist,
      flashback: this.#onFlashback,
      breather: this.#onBreather,
      angleRoll: this.#onAngleRoll,
      downtime: this.#onDowntime,
      setApproach: this.#onSetApproach,
      setSkill: this.#onSetSkill,
      toggleGlitch: this.#onToggleGlitch,
      setStress: this.#onSetStress,
      toggleOverload: this.#onToggleOverload,
      setPermanent: this.#onSetPermanent,
      setDebt: this.#onSetDebt,
      setCred: this.#onSetCred,
      setAngle: this.#onSetAngle,
      toggleSpecial: this.#onToggleSpecial,
      clearHarm: this.#onClearHarm,
      takeHarm: this.#onTakeHarm,
      toggleIgnore: this.#onToggleIgnore,
      toggleDead: this.#onToggleDead,
      activateAug: this.#onActivateAug,
      setLoad: this.#onSetLoad,
      markGear: this.#onMarkGear,
      crossGear: this.#onCrossGear,
      setUses: this.#onSetUses,
      setExtraLoad: this.#onSetExtraLoad,
      markCustom: this.#onMarkCustom,
      crossCustom: this.#onCrossCustom,
      listAdd: this.#onListAdd,
      listRemove: this.#onListRemove,
      toggleBeat: this.#onToggleBeat,
      newRun: this.#onNewRun
    }
  };

  /** @inheritdoc */
  static PARTS = {
    header: { template: `${TEMPLATES}/actor/runner-header.hbs` },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    run: { template: `${TEMPLATES}/actor/runner-run.hbs`, scrollable: [""] },
    loadout: { template: `${TEMPLATES}/actor/runner-loadout.hbs`, scrollable: [""] },
    file: { template: `${TEMPLATES}/actor/runner-file.hbs`, scrollable: [""] }
  };

  /** @inheritdoc */
  static TABS = {
    primary: {
      tabs: [
        { id: "run", icon: "fa-solid fa-bolt" },
        { id: "loadout", icon: "fa-solid fa-briefcase" },
        { id: "file", icon: "fa-solid fa-id-card" }
      ],
      initial: "run",
      labelPrefix: "CBR.Tab"
    }
  };

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  /** @inheritdoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    const weird = Action.weird();
    const dots = (value, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, on: i < value }));
    const marked = new Set(sys.gear.marked);
    const crossed = new Set(sys.gear.crossed);
    const campaign = game.settings.get(SYSTEM_ID, "campaign");

    Object.assign(context, {
      actor, system: sys, fields: sys.schema.fields, editable: this.isEditable, isGM: game.user.isGM, campaign,
      approaches: Object.entries(CBR.approaches).map(([key, a]) => ({
        key, label: t(a.label), hint: t(a.hint), flaw: t(a.flaw),
        dice: dots(sys.approach[key].dice, CBR.maxApproach), glitched: sys.approach[key].glitched
      })),
      skills: Object.entries(CBR.skills).filter(([k, s]) => !s.weird || weird || (sys.skills[k].dice > 0)).map(([key, s]) => ({
        key, label: t(s.label), weird: !!s.weird, dice: dots(sys.skills[key].dice, CBR.maxSkill),
        expertise: sys.skills[key].expertise, suggestions: s.expertises.join(", ")
      })),
      customSkill: { ...sys.customSkill, dice: dots(sys.customSkill.dice, CBR.maxSkill) },
      creation: this.#creation(sys),
      stress: Array.from({ length: sys.stress.max }, (_, i) => ({
        n: i + 1, on: i < sys.stress.value, last: i === sys.stress.max - 1,
        permanent: i >= (sys.stress.max - sys.stress.permanent)
      })),
      debt: dots(sys.angle.debt.value, CBR.debtMax).reverse(),
      cred: dots(sys.angle.cred.value, CBR.credMax),
      angles: Object.entries(CBR.angles).map(([key, label]) => ({ key, label: t(label), on: sys.angle.type === key })),
      angleLabel: sys.angle.type ? t(CBR.angles[sys.angle.type]) : "",
      harm: [1, 2, 3].map(l => ({
        level: l, label: t(CBR.harm[l].label), examples: t(CBR.harm[l].examples), penalty: CBR.harm[l].penalty,
        penaltyLabel: t(`CBR.Harm.penalty.${CBR.harm[l].penalty}`),
        slots: sys.harmLevels[l].map((text, index) => ({ index, text })),
        ignorable: l < 3, ignored: (l < 3) && sys.harm[`ignore${l}`],
        active: sys.harmLevels[l].some(Boolean)
      })),
      penalties: sys.penalties,
      augmentations: sys.augmentations.map((a, index) => ({ ...a, index })),
      assets: sys.assets.map((a, index) => ({ ...a, index })),
      upgrades: sys.upgrades.map((u, index) => ({ ...u, index })),
      loads: Object.entries(CBR.loads).map(([key, l]) => ({ key, label: t(l.label), hint: t(l.hint), limit: l.limit, on: sys.gear.load === key })),
      loadBar: this.#loadBar(sys),
      gear: Object.entries(CBR.gear).map(([key, g]) => ({
        key, label: t(g.label), tag: g.tag ? t(g.tag) : "", slots: Array.from({ length: g.slots }),
        marked: marked.has(key), crossed: crossed.has(key), armor: !!g.armor,
        uses: g.uses ? dots(sys.gear.uses[key] ?? 0, g.uses) : null
      })),
      extraLoad: dots(sys.gear.extraLoad, CBR.maxExtraLoad),
      customGear: sys.gear.custom.map((g, index) => ({ ...g, index, slotList: Array.from({ length: g.slots }) })),
      slotOptions: [0, 1, 2, 3],
      grades: Object.entries(CBR.grades).map(([k, v]) => ({ key: k, label: t(v) })),
      resist: { special: sys.specialResistance, armor: sys.hasArmor, heavy: sys.hasHeavyArmor,
        armorCrossed: crossed.has("armor"), heavyCrossed: crossed.has("armorHeavy") },
      beats: CBR.rookieBeats.map(key => ({ key, label: t(`CBR.Rookie.beat.${key}`), on: sys.rookie.beats.includes(key) })),
      downtime: Object.entries(CBR.downtime).map(([key, d]) => ({ key, label: t(d.label), hint: t(d.hint), icon: d.icon })),
      downtimeLeft: Math.max(0, CBR.downtimeActivities - sys.downtime.used),
      enrichedNotes: await TextEditor.implementation.enrichHTML(sys.notes, { relativeTo: actor, secrets: actor.isOwner })
    });
    return context;
  }

  /** @inheritdoc */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    context.tabs ??= this._prepareTabs("primary");
    if ( partId in context.tabs ) context.tab = context.tabs[partId];
    return context;
  }

  /** How the dice spent at creation compare with what the Runner File allows. */
  #creation(sys) {
    const rookie = sys.rookie.enabled;
    const approachMax = rookie ? CBR.creation.rookieApproachDice : CBR.creation.approachDice;
    const skillMax = rookie ? CBR.creation.rookieSkillDice : CBR.creation.skillDice;
    const expertises = Object.values(sys.skills).filter(s => s.expertise).length + (sys.customSkill.expertise ? 1 : 0);
    const skillSpent = sys.skillTotal + expertises;
    return {
      approach: sys.approachTotal, approachMax, approachOff: sys.approachTotal !== approachMax,
      skill: skillSpent, skillMax, skillOff: skillSpent !== skillMax
    };
  }

  #loadBar(sys) {
    const limit = sys.load.limit ?? CBR.loads.heavy.limit;
    return {
      used: sys.load.used, limit, chosen: sys.load.chosen, over: sys.load.over,
      boxes: Array.from({ length: Math.max(limit, sys.load.used) }, (_, i) => ({ on: i < sys.load.used, over: i >= limit }))
    };
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritdoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    const sys = this.document.system;
    this.element.classList.toggle("is-overloaded", sys.stress.overloaded);
    this.element.classList.toggle("is-out", sys.out);
    this.element.classList.toggle("is-dead", sys.dead);
    this.element.classList.toggle("is-hunted", sys.angle.hunted);
    activateListInputs(this);
    // Harm rows are arrays of plain strings.
    for ( const input of this.element.querySelectorAll("input[data-harm-level]") ) {
      if ( input.dataset.cpBound ) continue;
      input.dataset.cpBound = "1";
      input.addEventListener("change", event => {
        event.stopPropagation();
        const level = input.dataset.harmLevel;
        const row = [...this.document.system.harm[`level${level}`]];
        row[Number(input.dataset.index)] = input.value.trim();
        return this.document.update({ [`system.harm.level${level}`]: row });
      });
    }
  }

  /* -------------------------------------------- */
  /*  Rolls                                       */
  /* -------------------------------------------- */

  static async #onRoll(event, target) {
    const { approach, skill } = target.dataset;
    return Action.actionRoll(this.document, { approach: approach || undefined, skill: skill || undefined });
  }

  static async #onResist() { return Moves.resistRoll(this.document); }
  static async #onFlashback() { return Moves.flashback(this.document); }
  static async #onBreather() { return Moves.breather(this.document); }
  static async #onAngleRoll() { return Moves.angleRoll(this.document); }
  static async #onDowntime(event, target) { return Moves.downtime(this.document, target.dataset.key); }

  /* -------------------------------------------- */
  /*  Ratings                                     */
  /* -------------------------------------------- */

  /** Click a die to set the rating; click the last lit one to clear it. */
  static async #onSetApproach(event, target) {
    const { key } = target.dataset;
    const n = Number(target.dataset.n);
    const current = this.document.system.approach[key].dice;
    return this.document.update({ [`system.approach.${key}.dice`]: (n === current) ? n - 1 : n });
  }

  static async #onSetSkill(event, target) {
    const { key } = target.dataset;
    const n = Number(target.dataset.n);
    const path = (key === "custom") ? "customSkill.dice" : `skills.${key}.dice`;
    const current = foundry.utils.getProperty(this.document.system, path);
    return this.document.update({ [`system.${path}`]: (n === current) ? n - 1 : n });
  }

  static async #onToggleGlitch(event, target) {
    const { key } = target.dataset;
    return this.document.update({ [`system.approach.${key}.glitched`]: !this.document.system.approach[key].glitched });
  }

  /* -------------------------------------------- */
  /*  Stress, angle                               */
  /* -------------------------------------------- */

  static async #onSetStress(event, target) {
    const n = Number(target.dataset.n);
    const sys = this.document.system;
    if ( n > sys.stress.available ) return;
    const next = (n === sys.stress.value) ? n - 1 : n;
    if ( next > sys.stress.value ) return this.document.addStress(next - sys.stress.value, { quiet: true });
    return this.document.update({ "system.stress.value": next });
  }

  static async #onToggleOverload() {
    return this.document.update({ "system.stress.overloaded": !this.document.system.stress.overloaded });
  }

  static async #onSetPermanent(event, target) {
    const n = Number(target.dataset.n);
    const current = this.document.system.stress.permanent;
    return this.document.update({ "system.stress.permanent": (n === current) ? n - 1 : n });
  }

  static async #onSetDebt(event, target) {
    const n = Number(target.dataset.n);
    const current = this.document.system.angle.debt.value;
    return this.document.update({ "system.angle.debt.value": (n === current) ? n - 1 : n });
  }

  static async #onSetCred(event, target) {
    const n = Number(target.dataset.n);
    const current = this.document.system.angle.cred.value;
    return this.document.update({ "system.angle.cred.value": (n === current) ? n - 1 : n });
  }

  static async #onSetAngle(event, target) {
    const key = target.dataset.key;
    return this.document.update({ "system.angle.type": (this.document.system.angle.type === key) ? "" : key });
  }

  /* -------------------------------------------- */
  /*  Harm and resistance                         */
  /* -------------------------------------------- */

  static async #onToggleSpecial() {
    return this.document.update({ "system.specialResistance": !this.document.system.specialResistance });
  }

  static async #onClearHarm(event, target) {
    const level = target.dataset.level;
    const row = [...this.document.system.harm[`level${level}`]];
    row[Number(target.dataset.index)] = "";
    return this.document.update({ [`system.harm.level${level}`]: row });
  }

  static async #onTakeHarm() {
    return Action.harmPrompt(this.document);
  }

  static async #onToggleIgnore(event, target) {
    const l = target.dataset.level;
    return this.document.update({ [`system.harm.ignore${l}`]: !this.document.system.harm[`ignore${l}`] });
  }

  static async #onToggleDead() {
    return this.document.update({ "system.harm.dead": !this.document.system.harm.dead });
  }

  /** Mark stress to bring an augmentation's enhanced capability into play outside a roll. */
  static async #onActivateAug(event, target) {
    const actor = this.document;
    const aug = actor.system.augmentations[Number(target.dataset.index)];
    if ( !aug ) return;
    const sys = actor.system;
    if ( sys.stress.overloaded ) return ui.notifications.warn(t("CBR.Stress.overloadedWarn"));
    if ( (sys.stress.value + 1) > sys.stress.available ) return ui.notifications.warn(t("CBR.Stress.cantPay"));
    await postCard({
      kind: "aug", kicker: t("CBR.Aug.activated"), title: esc(aug.name || t("CBR.Aug.unnamed")),
      body: aug.desc ? `<p>${esc(aug.desc)}</p>` : "",
      lines: aug.glitched ? [t("CBR.Aug.glitchedNote")] : []
    }, { actor });
    return actor.addStress(1, { reason: t("CBR.Aug.activated"), quiet: true });
  }

  /* -------------------------------------------- */
  /*  Loadout                                     */
  /* -------------------------------------------- */

  static async #onSetLoad(event, target) {
    const k = target.dataset.key;
    return this.document.update({ "system.gear.load": (this.document.system.gear.load === k) ? "" : k });
  }

  /** Declare an item on hand, or take it back off the list. */
  static async #onMarkGear(event, target) {
    const key = target.dataset.key;
    const sys = this.document.system;
    const marked = new Set(sys.gear.marked);
    if ( marked.has(key) ) {
      marked.delete(key);
      const crossed = sys.gear.crossed.filter(k => k !== key);
      return this.document.update({ "system.gear.marked": [...marked], "system.gear.crossed": crossed });
    }
    const g = CBR.gear[key];
    if ( g.requires && !marked.has(g.requires) ) return ui.notifications.warn(t("CBR.Gear.requires", { name: t(CBR.gear[g.requires].label) }));
    if ( !sys.load.chosen ) ui.notifications.info(t("CBR.Load.chooseFirst"));
    else if ( (sys.load.used + g.slots) > sys.load.limit ) return ui.notifications.warn(t("CBR.Load.full"));
    marked.add(key);
    return this.document.update({ "system.gear.marked": [...marked] });
  }

  static async #onCrossGear(event, target) {
    const key = target.dataset.key;
    const crossed = new Set(this.document.system.gear.crossed);
    if ( crossed.has(key) ) crossed.delete(key);
    else crossed.add(key);
    return this.document.update({ "system.gear.crossed": [...crossed] });
  }

  static async #onSetUses(event, target) {
    const { key } = target.dataset;
    const n = Number(target.dataset.n);
    const current = this.document.system.gear.uses[key] ?? 0;
    return this.document.update({ [`system.gear.uses.${key}`]: (n === current) ? n - 1 : n });
  }

  static async #onSetExtraLoad(event, target) {
    const n = Number(target.dataset.n);
    const current = this.document.system.gear.extraLoad;
    return this.document.update({ "system.gear.extraLoad": (n === current) ? n - 1 : n });
  }

  static async #onMarkCustom(event, target) {
    const index = Number(target.dataset.index);
    const sys = this.document.system;
    const list = sys.toObject().gear.custom;
    const g = list[index];
    if ( !g ) return;
    if ( !g.marked && sys.load.chosen && ((sys.load.used + g.slots) > sys.load.limit) ) return ui.notifications.warn(t("CBR.Load.full"));
    g.marked = !g.marked;
    if ( !g.marked ) g.crossed = false;
    return this.document.update({ "system.gear.custom": list });
  }

  static async #onCrossCustom(event, target) {
    const index = Number(target.dataset.index);
    const list = this.document.system.toObject().gear.custom;
    if ( !list[index] ) return;
    list[index].crossed = !list[index].crossed;
    return this.document.update({ "system.gear.custom": list });
  }

  /* -------------------------------------------- */
  /*  Lists                                       */
  /* -------------------------------------------- */

  static async #onListAdd(event, target) {
    const list = target.dataset.list;
    const defaults = { augmentations: { name: "" }, assets: { name: "" }, upgrades: { name: "" }, "gear.custom": { name: "", slots: 1 } };
    if ( !(list in defaults) ) return;
    return addListEntry(this.document, list, defaults[list]);
  }

  static async #onListRemove(event, target) {
    return removeListEntry(this.document, target.dataset.list, Number(target.dataset.index));
  }

  /* -------------------------------------------- */
  /*  Rookie                                      */
  /* -------------------------------------------- */

  static async #onToggleBeat(event, target) {
    const key = target.dataset.key;
    const beats = new Set(this.document.system.rookie.beats);
    const on = !beats.has(key);
    if ( on ) beats.add(key);
    else beats.delete(key);
    await this.document.update({ "system.rookie.beats": [...beats] });
    if ( on ) {
      const done = beats.size >= CBR.rookieBeats.length;
      return postCard({ kind: "beat", kicker: t("CBR.Rookie.beatKicker"), title: t(`CBR.Rookie.beat.${key}`),
        outcome: done ? t("CBR.Rookie.graduating") : "" }, { actor: this.document });
    }
  }

  static async #onNewRun() {
    return this.document.newRun({ fresh: false });
  }
}
