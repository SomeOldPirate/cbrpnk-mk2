/**
 * A Runner: the player characters of CBR+PNK.
 * @module cbrpnk/data/runner
 */

import CBR from "../config.mjs";
import * as R from "../dice/rules.mjs";
import { int, str, bool, html, strings, clamp } from "./fields.mjs";

const fields = foundry.data.fields;

/** A row of harm slots for a level. */
const harmRow = n => new fields.ArrayField(new fields.StringField({ required: true, blank: true }), { initial: Array(n).fill("") });

export default class RunnerData extends foundry.abstract.TypeDataModel {

  /** @inheritdoc */
  static defineSchema() {
    const approach = () => new fields.SchemaField({ dice: int(0, 0, CBR.maxApproach), glitched: bool() });
    const skill = () => new fields.SchemaField({ dice: int(0, 0, CBR.maxSkill), expertise: str() });
    return {
      handle: str(),
      pronouns: str(),
      look: str(),
      angle: new fields.SchemaField({
        type: new fields.StringField({ required: true, blank: true, initial: "", choices: ["", ...Object.keys(CBR.angles)] }),
        details: str(),
        hunted: bool(),
        huntedBy: str(),
        patron: str(),
        debt: new fields.SchemaField({ value: int(0, 0, CBR.debtMax) }),
        cred: new fields.SchemaField({ value: int(0, 0, CBR.credMax) })
      }),
      stress: new fields.SchemaField({
        value: int(0, 0, CBR.stressMax),
        overloaded: bool(),
        // Long-Shot campaigns: boxes marked for good by flashback runs.
        permanent: int(0, 0, CBR.stressMax)
      }),
      approach: new fields.SchemaField(Object.fromEntries(Object.keys(CBR.approaches).map(k => [k, approach()]))),
      skills: new fields.SchemaField(Object.fromEntries(Object.keys(CBR.skills).map(k => [k, skill()]))),
      // The blank row at the foot of the skill list.
      customSkill: new fields.SchemaField({ label: str(), dice: int(0, 0, CBR.maxSkill), expertise: str() }),
      specialResistance: bool(),
      augmentations: new fields.ArrayField(new fields.SchemaField({
        name: str(), desc: str(), glitched: bool(), signature: bool(), grade: str("mid")
      })),
      assets: new fields.ArrayField(new fields.SchemaField({ name: str(), desc: str(), glitched: bool() })),
      upgrades: new fields.ArrayField(new fields.SchemaField({ name: str(), desc: str() })),
      gear: new fields.SchemaField({
        load: new fields.StringField({ required: true, blank: true, initial: "", choices: ["", ...Object.keys(CBR.loads)] }),
        marked: strings(),
        crossed: strings(),
        uses: new fields.SchemaField(Object.fromEntries(Object.entries(CBR.gear).filter(([, g]) => g.uses)
          .map(([k, g]) => [k, int(0, 0, g.uses)]))),
        extraLoad: int(0, 0, CBR.maxExtraLoad),
        custom: new fields.ArrayField(new fields.SchemaField({
          name: str(), slots: int(1, 0, 3), marked: bool(), crossed: bool(), glitched: bool(), grade: str("mid")
        }))
      }),
      harm: new fields.SchemaField({
        level1: harmRow(CBR.harm[1].slots),
        level2: harmRow(CBR.harm[2].slots),
        level3: harmRow(CBR.harm[3].slots),
        ignore1: bool(),
        ignore2: bool(),
        dead: bool()
      }),
      rookie: new fields.SchemaField({ enabled: bool(), beats: strings() }),
      downtime: new fields.SchemaField({ used: int(0, 0, CBR.downtimeActivities) }),
      notes: html()
    };
  }

  /* -------------------------------------------- */
  /*  Migration from the v2 template.json data    */
  /* -------------------------------------------- */

  /** @inheritdoc */
  static migrateData(source) {
    const angle = source.angle;
    if ( angle && (typeof angle.type === "string") && (angle.type in CBR.legacyAngles) ) angle.type = CBR.legacyAngles[angle.type];
    if ( angle && ("specialResistance" in angle) && !("specialResistance" in source) ) source.specialResistance = !!angle.specialResistance;

    // Skills: expertises were a set of fixed checkboxes; now a word or two.
    for ( const s of Object.values(source.skills ?? {}) ) {
      if ( s && (typeof s.expertises === "object") && (s.expertise === undefined) ) {
        s.expertise = Object.entries(s.expertises).filter(([, on]) => on)
          .map(([k]) => k.charAt(0) + k.slice(1).toLowerCase()).join(", ");
      }
    }

    // Augmentations: three fixed slots became a list.
    const augs = source.augmentations;
    if ( augs && !Array.isArray(augs) && (typeof augs === "object") ) {
      source.augmentations = ["sig", "aug2", "aug3"].map(k => augs[k]).filter(a => a && (a.name || a.desc || a.signature))
        .map(a => ({ name: a.name ?? "", desc: a.desc ?? "", glitched: !!a.glitched, signature: !!a.signature, grade: "mid" }));
    }

    // Harm: slot objects became rows of text.
    const harm = source.harm;
    if ( harm && harm.level1 && !Array.isArray(harm.level1) && (typeof harm.level1 === "object") ) {
      const row = (lvl, n) => Array.from({ length: n }, (_, i) => {
        const s = lvl?.[`slot${i}`];
        return s ? (s.desc || (s.filled ? "Harm" : "")) : "";
      });
      source.harm = { ...harm, level1: row(harm.level1, 2), level2: row(harm.level2, 2), level3: row(harm.level3, 1) };
    }

    // Gear: a fixed object of toggles became a list of marked keys.
    const gear = source.gear;
    if ( gear?.items && (typeof gear.items === "object") && !Array.isArray(gear.marked) ) {
      const items = gear.items;
      gear.marked = Object.keys(CBR.gear).filter(k => items[k]?.active);
      gear.extraLoad = ["xload1", "xload2", "xload3"].filter(k => items[k]?.active).length;
      gear.uses = { survival: items.survival?.stack ?? 0, grenades: items.grenades?.stack ?? 0 };
      if ( !(gear.load in CBR.loads) ) gear.load = "";
    }
    return super.migrateData(source);
  }

  /* -------------------------------------------- */
  /*  Derived data                                */
  /* -------------------------------------------- */

  /** @inheritdoc */
  prepareDerivedData() {
    this.stress.max = CBR.stressMax;
    this.stress.available = Math.max(0, CBR.stressMax - this.stress.permanent);
    this.stress.value = clamp(this.stress.value, 0, this.stress.available);

    // Harm, and what it costs.
    this.harmLevels = { 1: this.harm.level1, 2: this.harm.level2, 3: this.harm.level3 };
    this.penalties = R.harmPenalties(this.harmLevels, { 1: this.harm.ignore1, 2: this.harm.ignore2 });
    this.out = this.penalties.out;
    this.dead = this.harm.dead;

    // Load.
    const marked = new Set(this.gear.marked);
    let used = 0;
    for ( const [key, g] of Object.entries(CBR.gear) ) if ( marked.has(key) ) used += g.slots;
    for ( const c of this.gear.custom ) if ( c.marked ) used += c.slots;
    this.load = {
      limit: CBR.loads[this.gear.load]?.limit ?? null,
      used: R.loadUsed(used, this.gear.extraLoad),
      chosen: !!this.gear.load
    };
    this.load.over = (this.load.limit !== null) && (this.load.used > this.load.limit);
    this.hasArmor = marked.has("armor") && !this.gear.crossed.includes("armor");
    this.hasHeavyArmor = marked.has("armorHeavy") && !this.gear.crossed.includes("armorHeavy");

    // Ratings.
    this.approachTotal = Object.values(this.approach).reduce((n, a) => n + a.dice, 0);
    this.skillTotal = Object.values(this.skills).reduce((n, s) => n + s.dice, 0) + this.customSkill.dice;
    this.glitchedApproaches = Object.entries(this.approach).filter(([, a]) => a.glitched).map(([k]) => k);
  }

  /** A skill by key, including the custom row. */
  skill(key) {
    if ( key === "custom" ) return this.customSkill;
    return this.skills[key] ?? null;
  }
}
