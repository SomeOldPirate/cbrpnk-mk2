/**
 * Sheets for hunters and adversaries, progress tracks, and plain items.
 * @module cbrpnk/apps/other-sheets
 */

import CBR, { TEMPLATES } from "../config.mjs";
import { t, postCard, esc } from "../helpers/chat.mjs";
import * as GM from "../dice/gm.mjs";
import { activateListInputs, addListEntry, removeListEntry } from "./list-editing.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const { TextEditor } = foundry.applications.ux;

/** Segments for a track bar. */
export function segments(value, size) {
  return Array.from({ length: size }, (_, i) => ({ n: i + 1, on: i < value }));
}

/* -------------------------------------------- */
/*  Hunters and adversaries                     */
/* -------------------------------------------- */

export class HunterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["cbrpnk", "cp-sheet", "cp-hunter"],
    position: { width: 640, height: 760 },
    window: { resizable: true, icon: "fa-solid fa-crosshairs" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      setTier: this.#onSetTier,
      setThreat: this.#onSetThreat,
      act: this.#onAct,
      listAdd: this.#onListAdd,
      listRemove: this.#onListRemove,
      tick: this.#onTick,
      post: this.#onPost
    }
  };

  static PARTS = { body: { template: `${TEMPLATES}/actor/hunter.hbs`, scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    Object.assign(context, {
      actor, system: sys, fields: sys.schema.fields, editable: this.isEditable, isGM: game.user.isGM,
      kinds: Object.entries(CBR.adversaryKinds).map(([k, v]) => ({ key: k, label: t(v), selected: k === sys.kind })),
      tiers: Object.entries(CBR.adversaryTiers).map(([k, v]) => ({ key: k, label: t(v.label), hint: t(v.hint), on: k === sys.tier })),
      threat: [1, 2, 3, 4].map(n => ({ n, on: n <= sys.threat })),
      threatLabel: t(CBR.levels[sys.threat]),
      tierHint: t(CBR.adversaryTiers[sys.tier].hint),
      edges: sys.edges.map((text, index) => ({ text, index })),
      tracks: sys.tracks.map((tr, index) => ({ ...tr, index, segments: segments(tr.value, tr.size) })),
      countermeasures: sys.countermeasures.map((c, index) => ({ ...c, index })),
      isOppressor: sys.kind === "oppressor",
      sizes: CBR.trackSizes,
      enrichedDescription: await TextEditor.implementation.enrichHTML(sys.description, { relativeTo: actor, secrets: actor.isOwner }),
      enrichedNotes: await TextEditor.implementation.enrichHTML(sys.notes, { relativeTo: actor, secrets: actor.isOwner })
    });
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.dataset.tier = this.document.system.tier;
    activateListInputs(this);
    // Edges are a list of plain strings.
    for ( const input of this.element.querySelectorAll("input[data-edge]") ) {
      if ( input.dataset.cpBound ) continue;
      input.dataset.cpBound = "1";
      input.addEventListener("change", event => {
        event.stopPropagation();
        const edges = [...this.document.system.edges];
        edges[Number(input.dataset.edge)] = input.value;
        return this.document.update({ "system.edges": edges });
      });
    }
  }

  static async #onSetTier(event, target) { return this.document.update({ "system.tier": target.dataset.key }); }
  static async #onSetThreat(event, target) { return this.document.update({ "system.threat": Number(target.dataset.n) }); }
  static async #onAct() { return GM.adversaryActs(this.document); }

  static async #onListAdd(event, target) {
    const list = target.dataset.list;
    if ( list === "edges" ) return this.document.update({ "system.edges": [...this.document.system.edges, ""] });
    const defaults = { tracks: { name: t("CBR.Track.new"), size: 4, value: 0 }, countermeasures: { name: "" } };
    if ( list in defaults ) return addListEntry(this.document, list, defaults[list]);
  }

  static async #onListRemove(event, target) {
    const list = target.dataset.list;
    const index = Number(target.dataset.index);
    if ( list === "edges" ) {
      const edges = [...this.document.system.edges];
      edges.splice(index, 1);
      return this.document.update({ "system.edges": edges });
    }
    return removeListEntry(this.document, list, index);
  }

  static async #onTick(event, target) {
    const index = Number(target.dataset.index);
    const n = Number(target.dataset.n);
    const list = this.document.system.toObject().tracks;
    if ( !list[index] ) return;
    list[index].value = (n === list[index].value) ? n - 1 : n;
    return this.document.update({ "system.tracks": list });
  }

  /** Show the adversary to the table. */
  static async #onPost() {
    const a = this.document;
    const sys = a.system;
    return postCard({
      kind: "adversary", kicker: `${t(CBR.adversaryKinds[sys.kind])} · ${t(CBR.adversaryTiers[sys.tier].label)}`,
      title: esc(a.name), subtitle: sys.goal ? esc(sys.goal) : "",
      lines: sys.edges.filter(Boolean).map(e => `<i class="fa-solid fa-angles-up"></i> ${esc(e)}`)
    }, { actor: a });
  }
}

/* -------------------------------------------- */
/*  Progress tracks                             */
/* -------------------------------------------- */

export class TrackSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["cbrpnk", "cp-sheet", "cp-track-sheet"],
    position: { width: 460, height: "auto" },
    window: { resizable: true, icon: "fa-solid fa-bars-progress" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: { tick: this.#onTick, step: this.#onStep }
  };

  static PARTS = { body: { template: `${TEMPLATES}/actor/track.hbs` } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    Object.assign(context, {
      actor, system: sys, editable: this.isEditable,
      segments: segments(sys.value, sys.size),
      opposedSegments: segments(sys.opposedValue, sys.opposedSize),
      sizes: CBR.trackSizes.map(s => ({ s, selected: s === sys.size, oppSelected: s === sys.opposedSize })),
      kinds: Object.entries(CBR.trackKinds).map(([k, v]) => ({ key: k, label: t(v), selected: sys.kind === k }))
    });
    return context;
  }

  static async #onTick(event, target) {
    const n = Number(target.dataset.n);
    const path = target.dataset.side === "opposition" ? "opposedValue" : "value";
    const current = this.document.system[path];
    return this.document.update({ [`system.${path}`]: (n === current) ? n - 1 : n });
  }

  static async #onStep(event, target) {
    const path = target.dataset.side === "opposition" ? "opposedValue" : "value";
    const size = target.dataset.side === "opposition" ? this.document.system.opposedSize : this.document.system.size;
    const v = this.document.system[path] + Number(target.dataset.step);
    return this.document.update({ [`system.${path}`]: Math.max(0, Math.min(size, v)) });
  }
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export class CPItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["cbrpnk", "cp-sheet", "cp-item"],
    position: { width: 420, height: "auto" },
    window: { resizable: true, icon: "fa-solid fa-box" },
    form: { submitOnChange: true, closeOnSubmit: false }
  };

  static PARTS = { body: { template: `${TEMPLATES}/item/item.hbs` } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    Object.assign(context, { item: this.document, system: this.document.system, editable: this.isEditable });
    return context;
  }
}
