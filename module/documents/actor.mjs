/**
 * The Actor document: Runners, hunters and progress tracks.
 * @module cbrpnk/documents/actor
 */

import CBR, { SYSTEM_ID } from "../config.mjs";
import * as R from "../dice/rules.mjs";
import { postCard, t, esc } from "../helpers/chat.mjs";
import { promptForm } from "../dice/dialogs.mjs";

const ICONS = `systems/${SYSTEM_ID}/assets/icons`;

export default class CPActor extends Actor {

  /* -------------------------------------------- */
  /*  Creation defaults                           */
  /* -------------------------------------------- */

  /** @inheritdoc */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    const changes = {};
    if ( !data.img || (data.img === Actor.DEFAULT_ICON) ) {
      changes.img = `${ICONS}/${this.type}.svg`;
      changes["prototypeToken.texture.src"] = changes.img;
    }
    switch ( this.type ) {
      case "runner":
        changes["prototypeToken.actorLink"] = true;
        changes["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
        break;
      case "hunter":
        changes["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.HOSTILE;
        break;
      case "track":
        changes["prototypeToken.actorLink"] = true;
        changes["prototypeToken.displayName"] = CONST.TOKEN_DISPLAY_MODES.ALWAYS;
        // Everyone can see the tracks on the board.
        if ( !data.ownership || (Object.keys(data.ownership).length <= 1) ) {
          changes["ownership.default"] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
        }
        break;
    }
    this.updateSource(changes);
  }

  /* -------------------------------------------- */
  /*  Stress                                      */
  /* -------------------------------------------- */

  /**
   * Mark (or clear, if negative) stress. Marking the last box overloads the Runner.
   * @param {number} n
   * @param {object} [options]
   * @param {string} [options.reason]
   * @param {boolean} [options.quiet]   Don't post a card for the stress itself.
   * @returns {Promise<{value: number, overload: boolean}>}
   */
  async addStress(n, { reason = "", quiet = false } = {}) {
    if ( (this.type !== "runner") || !n ) return null;
    const s = this.system.stress;
    const r = R.markStress(s.value, n, s.max, s.permanent);
    const changes = { "system.stress.value": r.value };
    if ( r.value < s.available ) changes["system.stress.overloaded"] = false;
    await this.update(changes);
    if ( !quiet && (n > 0) ) {
      await postCard({ kind: "note", kicker: t("CBR.Stress.label"), title: t("CBR.Stress.marked", { n, name: esc(this.name) }),
        subtitle: reason ? esc(reason) : "" }, { actor: this });
    }
    if ( r.overload ) await this.overload();
    return r;
  }

  /**
   * The last box of stress is marked: an approach glitches for good and a complication follows.
   * A Rookie who takes that beat gains a die instead.
   */
  async overload() {
    const sys = this.system;
    const options = Object.keys(CBR.approaches).filter(k => !sys.approach[k].glitched);
    const rookieBeat = sys.rookie.enabled && !sys.rookie.beats.includes("overload");
    let choice = options[0] ?? null;
    let gain = false;
    if ( options.length || rookieBeat ) {
      const form = await promptForm({
        title: t("CBR.Overload.title", { name: this.name }),
        template: "overload",
        icon: "fa-solid fa-bolt",
        ok: t("CBR.Overload.ok"),
        okIcon: "fa-solid fa-bolt",
        data: {
          approaches: Object.keys(CBR.approaches).map((k, i) => ({
            key: k, label: t(CBR.approaches[k].label), flaw: t(CBR.approaches[k].flaw),
            dice: sys.approach[k].dice, glitched: sys.approach[k].glitched, checked: k === choice
          })),
          rookieBeat
        }
      });
      if ( form?.approach && (form.approach in CBR.approaches) ) choice = form.approach;
      gain = rookieBeat && !!form?.rookie;
    }
    const changes = { "system.stress.overloaded": true };
    const lines = [];
    if ( choice && gain ) {
      changes[`system.approach.${choice}.dice`] = Math.min(CBR.maxApproach, sys.approach[choice].dice + 1);
      changes["system.rookie.beats"] = [...sys.rookie.beats, "overload"];
      lines.push(t("CBR.Overload.rookie", { approach: t(CBR.approaches[choice].label) }));
    } else if ( choice ) {
      changes[`system.approach.${choice}.glitched`] = true;
      lines.push(t("CBR.Overload.glitched", { approach: t(CBR.approaches[choice].label), flaw: t(CBR.approaches[choice].flaw) }));
    }
    await this.update(changes);
    return postCard({
      kind: "overload",
      kicker: t("CBR.Overload.kicker"),
      title: t("CBR.Overload.headline", { name: esc(this.name) }),
      lines,
      body: `<p>${t("CBR.Overload.complication")}</p><ul>${["out", "weakness", "advantage", "crucial"]
        .map(k => `<li>${t(`CBR.Overload.${k}`)}</li>`).join("")}</ul><p class="cp-hint">${t("CBR.Overload.whileOverloaded")}</p>`
    }, { actor: this });
  }

  /* -------------------------------------------- */
  /*  Harm                                        */
  /* -------------------------------------------- */

  /**
   * Take harm at a level, moving it up if that level is full.
   * @param {number} level
   * @param {string} text
   */
  async takeHarm(level, text) {
    if ( this.type !== "runner" ) return null;
    const r = R.takeHarm(this.system.harmLevels, level, text);
    await this.update({
      "system.harm.level1": r.harm[1], "system.harm.level2": r.harm[2], "system.harm.level3": r.harm[3],
      "system.harm.dead": r.dead || this.system.harm.dead
    });
    const lines = [];
    if ( !r.dead && (r.level !== Number(level)) ) lines.push(t("CBR.Harm.movedUp", { n: r.level }));
    if ( r.level === 3 ) lines.push(t("CBR.Harm.outNote"));
    await postCard({
      kind: r.dead ? "dead" : "harm",
      kicker: t("CBR.Harm.label"),
      title: r.dead ? t("CBR.Harm.timeToDie") : esc(text || t("CBR.Harm.label")),
      subtitle: r.dead ? "" : t("CBR.Harm.levelN", { n: r.level }),
      lines
    }, { actor: this });
    return r;
  }

  /* -------------------------------------------- */
  /*  Gear and resistance                         */
  /* -------------------------------------------- */

  /** Cross a marked item off the list (depleted, destroyed, lost). */
  async crossGear(key) {
    const crossed = new Set(this.system.gear.crossed);
    crossed.add(key);
    return this.update({ "system.gear.crossed": [...crossed] });
  }

  /**
   * Deplete a fitting defence to resist a consequence without rolling.
   * @param {"special"|"armor"|"armorHeavy"} kind
   */
  async useDefence(kind, consequence = "") {
    if ( kind === "special" ) {
      if ( this.system.specialResistance ) return ui.notifications.warn(t("CBR.Resist.specialUsed"));
      await this.update({ "system.specialResistance": true });
    } else {
      await this.crossGear(kind);
    }
    return postCard({
      kind: "resist",
      kicker: t("CBR.Resist.kicker"),
      title: consequence ? esc(consequence) : t("CBR.Resist.generic"),
      resultLabel: t(`CBR.Resist.with.${kind}`),
      outcome: t("CBR.Resist.outcome")
    }, { actor: this });
  }

  /* -------------------------------------------- */
  /*  Between runs                                */
  /* -------------------------------------------- */

  /**
   * Reset what lasts only for one run: declared gear, special resistance, waived penalties.
   * @param {object} [options]
   * @param {boolean} [options.fresh]   Also clear stress, harm and overload (a new one-shot).
   */
  async newRun({ fresh = false } = {}) {
    if ( this.type !== "runner" ) return;
    const changes = {
      "system.gear.marked": [], "system.gear.crossed": [], "system.gear.extraLoad": 0,
      "system.gear.uses": Object.fromEntries(Object.keys(this.system.gear.uses).map(k => [k, 0])),
      "system.gear.custom": this.system.toObject().gear.custom.map(c => ({ ...c, marked: false, crossed: false })),
      "system.specialResistance": false, "system.harm.ignore1": false, "system.harm.ignore2": false,
      "system.downtime.used": 0
    };
    if ( fresh ) Object.assign(changes, {
      "system.stress.value": this.system.rookie.enabled ? 2 : 0, "system.stress.overloaded": false,
      "system.harm.level1": ["", ""], "system.harm.level2": ["", ""], "system.harm.level3": [""], "system.harm.dead": false
    });
    return this.update(changes);
  }
}
