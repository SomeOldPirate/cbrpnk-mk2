/**
 * Hunters and adversaries, progress tracks, and the generic item.
 * @module cbrpnk/data/others
 */

import CBR from "../config.mjs";
import { int, str, bool, html, strings, clamp } from "./fields.mjs";

const fields = foundry.data.fields;

/** A small progress track kept on another document. */
const trackList = () => new fields.ArrayField(new fields.SchemaField({ name: str(), size: int(4, 2, 12), value: int(0, 0, 12) }));

/* -------------------------------------------- */
/*  Hunters, adversaries and Oppressors         */
/* -------------------------------------------- */

export class HunterData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      kind: new fields.StringField({ required: true, initial: "hunter", choices: Object.keys(CBR.adversaryKinds) }),
      tier: new fields.StringField({ required: true, initial: "skilled", choices: Object.keys(CBR.adversaryTiers) }),
      threat: int(2, 1, 4),
      goal: str(),
      approach: str(),
      hunts: str(),
      description: html(),
      edges: strings(),
      augmentation: new fields.SchemaField({ name: str(), desc: str(), glitched: bool() }),
      ability: new fields.SchemaField({ name: str(), desc: str() }),
      tracks: trackList(),
      countermeasures: new fields.ArrayField(new fields.SchemaField({ name: str(), desc: str(), overcome: bool() })),
      notes: html()
    };
  }

  /** v2 hunters had activation and counter tracks, three ranks of capabilities, and a plain description. */
  static migrateData(source) {
    if ( (typeof source.desc === "string") && !("description" in source) ) source.description = source.desc ? `<p>${source.desc}</p>` : "";
    if ( !("tracks" in source) && (source.activation || source.counter) ) {
      source.tracks = [];
      if ( source.activation ) source.tracks.push({ name: "Activation", size: source.activation.max ?? 6, value: source.activation.value ?? 0 });
      if ( source.counter ) source.tracks.push({ name: "Counter", size: source.counter.max ?? 6, value: source.counter.value ?? 0 });
    }
    if ( !("edges" in source) && (source.rank1 || source.rank2 || source.rank3) ) {
      const edges = [];
      for ( const [rank, label] of [["rank1", "Regular"], ["rank2", "Skilled"]] ) {
        for ( const row of source[rank]?.rows ?? [] ) if ( row?.name ) edges.push(`${label}: ${row.name}`);
      }
      if ( source.rank3?.desc ) edges.push(`Elite: ${source.rank3.desc}`);
      source.edges = edges;
    }
    return super.migrateData(source);
  }

  prepareDerivedData() {
    for ( const t of this.tracks ) t.value = clamp(t.value, 0, t.size);
    this.isElite = this.tier === "elite";
  }
}

/* -------------------------------------------- */
/*  Progress tracks                             */
/* -------------------------------------------- */

export class TrackData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      // The runners' side of the track (or the only side).
      label: str(),
      size: int(6, 2, 12),
      value: int(0, 0, 12),
      type: str("task"),
      desc: str(),
      // A race: a second track set against the first.
      opposed: bool(),
      opposedLabel: str(),
      opposedSize: int(6, 2, 12),
      opposedValue: int(0, 0, 12),
      pinned: bool(true)
    };
  }

  static migrateData(source) {
    // v2 opposed tracks shared one size.
    if ( source.opposed && !("opposedSize" in source) && source.size ) {
      source.opposedSize = source.size;
      if ( !source.type || (source.type === "task") ) source.type = "race";
    }
    return super.migrateData(source);
  }

  prepareDerivedData() {
    this.kind = (this.type in CBR.trackKinds) ? this.type : (this.opposed ? "race" : "task");
    this.value = clamp(this.value, 0, this.size);
    this.opposedValue = clamp(this.opposedValue, 0, this.opposedSize);
    this.full = this.value >= this.size;
    this.opposedFull = this.opposed && (this.opposedValue >= this.opposedSize);
  }
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

/** A plain item, kept for worlds that made them in v2. */
export class ItemData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { desc: str(), stack: int(0, 0), maxStack: int(0, 0) };
  }
}
