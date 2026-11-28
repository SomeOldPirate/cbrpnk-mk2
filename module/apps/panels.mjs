/**
 * Table-wide panels: the Run Board (the run and its progress tracks) and the toolbar.
 * @module cbrpnk/apps/panels
 */

import CBR, { TEMPLATES } from "../config.mjs";
import * as Action from "../dice/action.mjs";
import * as GM from "../dice/gm.mjs";
import { t, myCharacter } from "../helpers/chat.mjs";
import { segments } from "./other-sheets.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/* -------------------------------------------- */
/*  Run Board                                   */
/* -------------------------------------------- */

export class RunBoard extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "cp-board",
    classes: ["cbrpnk", "cp-panel", "cp-board"],
    position: { width: 340, height: "auto", top: 70, left: 110 },
    window: { title: "CBR.Run.board", icon: "fa-solid fa-satellite-dish", resizable: true, minimizable: true },
    actions: {
      tick: RunBoard.#onTick,
      open: RunBoard.#onOpen,
      create: RunBoard.#onCreate,
      unpin: RunBoard.#onUnpin,
      phase: RunBoard.#onPhase,
      edit: () => GM.editRun(),
      generate: () => GM.generateRun()
    }
  };

  static PARTS = { body: { template: `${TEMPLATES}/apps/board.hbs`, scrollable: [""] } };

  /** The one board. */
  static get instance() {
    return foundry.applications.instances.get("cp-board") ?? new RunBoard();
  }

  static toggle() {
    const app = RunBoard.instance;
    if ( app.rendered ) return app.close();
    return app.render({ force: true });
  }

  static refresh() {
    const app = foundry.applications.instances.get("cp-board");
    if ( app?.rendered ) app.render();
  }

  async _prepareContext() {
    const run = GM.getRun();
    const isGM = game.user.isGM;
    const tracks = game.actors.filter(a => (a.type === "track") && a.system.pinned && a.testUserPermission(game.user, "OBSERVER"))
      .sort((a, b) => a.sort - b.sort)
      .map(a => ({
        id: a.id, name: a.name, kind: a.system.kind, kindLabel: t(CBR.trackKinds[a.system.kind]), owner: a.isOwner,
        label: a.system.label, value: a.system.value, size: a.system.size, full: a.system.full,
        segments: segments(a.system.value, a.system.size),
        opposed: a.system.opposed, opposedLabel: a.system.opposedLabel, opposedValue: a.system.opposedValue,
        opposedSize: a.system.opposedSize, opposedFull: a.system.opposedFull,
        opposedSegments: segments(a.system.opposedValue, a.system.opposedSize)
      }));
    const order = Object.keys(CBR.phases);
    return {
      run, isGM, tracks, canCreate: game.user.can("ACTOR_CREATE"),
      phases: Object.entries(CBR.phases).map(([k, p], i) => ({
        key: k, label: t(p.label), icon: p.icon, hint: t(p.hint), on: k === run.phase, past: i < order.indexOf(run.phase)
      })),
      plan: run.plan ? { label: t(CBR.plans[run.plan].label), detail: t(CBR.plans[run.plan].detail), answer: run.planDetail } : null,
      hasOutline: !!(run.objective || run.target || run.payload || run.location || run.plan)
    };
  }

  static async #onTick(event, target) {
    const actor = game.actors.get(target.closest("[data-actor-id]")?.dataset.actorId);
    if ( !actor?.isOwner ) return;
    const n = Number(target.dataset.n);
    const path = (target.dataset.side === "opposition") ? "opposedValue" : "value";
    return actor.update({ [`system.${path}`]: (n === actor.system[path]) ? n - 1 : n });
  }

  static #onOpen(event, target) {
    return game.actors.get(target.closest("[data-actor-id]")?.dataset.actorId)?.sheet.render({ force: true });
  }

  static async #onUnpin(event, target) {
    const actor = game.actors.get(target.closest("[data-actor-id]")?.dataset.actorId);
    return actor?.update({ "system.pinned": false });
  }

  static async #onCreate() {
    const actor = await Actor.create({ name: t("CBR.Track.new"), type: "track", system: { size: 6, pinned: true } });
    return actor?.sheet.render({ force: true });
  }

  static async #onPhase(event, target) {
    if ( !game.user.isGM ) return;
    return GM.setPhase(target.dataset.key);
  }
}

/* -------------------------------------------- */
/*  Toolbar                                     */
/* -------------------------------------------- */

export class Toolbar extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "cp-toolbar",
    classes: ["cbrpnk", "cp-toolbar"],
    window: { frame: false, positioned: false },
    actions: {
      board: () => RunBoard.toggle(),
      roll: () => Action.actionRoll(myCharacter()),
      runner: Toolbar.#onRunner,
      call: () => Action.callForRoll(),
      generate: () => GM.generateRun(),
      newRun: () => GM.newRun(),
      collapse: Toolbar.#onCollapse
    }
  };

  static PARTS = { body: { template: `${TEMPLATES}/apps/toolbar.hbs` } };

  #collapsed = false;

  async _prepareContext() {
    return { isGM: game.user.isGM, collapsed: this.#collapsed, hasRunner: !!myCharacter() };
  }

  /** Mount the toolbar inside the UI's left column, under the scene controls. */
  _insertElement(element) {
    const host = document.getElementById("ui-left-column-1") ?? document.getElementById("ui-left") ?? document.body;
    const existing = document.getElementById(element.id);
    if ( existing ) existing.replaceWith(element);
    else host.append(element);
  }

  static #onCollapse() {
    this.#collapsed = !this.#collapsed;
    return this.render();
  }

  static #onRunner() {
    const me = myCharacter();
    if ( me ) return me.sheet.render({ force: true });
    ui.notifications.info(t("CBR.Roll.noRunner"));
  }
}

