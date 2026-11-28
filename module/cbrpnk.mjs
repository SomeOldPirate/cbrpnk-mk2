/**
 * CBR+PNK for Foundry Virtual Tabletop (V14).
 * One last run through the Sprawl: Runners, glitch dice, progress tracks and the Angle Roll.
 *
 * CBR+PNK is by Emanoel Melo, published by Mythopoeia. It is based on Blades in the Dark by
 * John Harper / One Seven Design, licensed under Creative Commons Attribution 3.0 Unported.
 * @module cbrpnk
 */

import CBR, { SYSTEM_ID, TEMPLATES } from "./config.mjs";

import RunnerData from "./data/runner.mjs";
import { HunterData, TrackData, ItemData } from "./data/others.mjs";
import CPActor from "./documents/actor.mjs";

import RunnerSheet from "./apps/runner-sheet.mjs";
import { HunterSheet, TrackSheet, CPItemSheet } from "./apps/other-sheets.mjs";
import { RunBoard, Toolbar } from "./apps/panels.mjs";

import * as Rules from "./dice/rules.mjs";
import * as Action from "./dice/action.mjs";
import * as Moves from "./dice/moves.mjs";
import * as GM from "./dice/gm.mjs";
import * as Chat from "./helpers/chat.mjs";

/* -------------------------------------------- */
/*  Init                                        */
/* -------------------------------------------- */

Hooks.once("init", () => {
  console.log("CBR+PNK | Jacking in. One last run.");

  CONFIG.CBR = CBR;
  game.cbrpnk = {
    CBR,
    rules: Rules,
    roll: {
      action: (actor, preset) => Action.actionRoll(actor ?? Chat.myCharacter(), preset),
      resist: (actor, preset) => Moves.resistRoll(actor ?? Chat.myCharacter(), preset),
      flashback: actor => Moves.flashback(actor ?? Chat.myCharacter()),
      breather: actor => Moves.breather(actor ?? Chat.myCharacter()),
      angle: actor => Moves.angleRoll(actor ?? Chat.myCharacter()),
      callForRoll: preset => Action.callForRoll(preset)
    },
    run: { get: GM.getRun, set: GM.setRun, edit: GM.editRun, phase: GM.setPhase, newRun: GM.newRun, generate: GM.generateRun },
    board: () => RunBoard.toggle(),
    apps: { RunBoard, Toolbar }
  };

  /* ---------- Documents ---------- */
  CONFIG.Actor.documentClass = CPActor;
  CONFIG.Actor.dataModels = { runner: RunnerData, hunter: HunterData, track: TrackData };
  CONFIG.Item.dataModels = { item: ItemData };
  CONFIG.Actor.trackableAttributes = {
    runner: { bar: ["stress"], value: [] },
    hunter: { bar: [], value: ["threat"] },
    track: { bar: [], value: ["value", "opposedValue"] }
  };
  CONFIG.Combat.initiative = { formula: "1d6", decimals: 0 };

  /* ---------- Fonts ---------- */
  const fonts = `systems/${SYSTEM_ID}/assets/fonts`;
  CONFIG.fontDefinitions.Orbitron = {
    editor: true,
    fonts: [
      { urls: [`${fonts}/Orbitron-Regular.woff2`], weight: 400 },
      { urls: [`${fonts}/Orbitron-SemiBold.woff2`], weight: 600 }
    ]
  };
  CONFIG.fontDefinitions["Barlow Condensed"] = {
    editor: true,
    fonts: [
      { urls: [`${fonts}/BarlowCondensed-Regular.woff2`], weight: 400 },
      { urls: [`${fonts}/BarlowCondensed-Medium.woff2`], weight: 500 },
      { urls: [`${fonts}/BarlowCondensed-SemiBold.woff2`], weight: 600 }
    ]
  };

  /* ---------- Sheets ---------- */
  const { DocumentSheetConfig } = foundry.applications.apps;
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, RunnerSheet, { types: ["runner"], makeDefault: true, label: "CBR.SheetLabel.runner" });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, HunterSheet, { types: ["hunter"], makeDefault: true, label: "CBR.SheetLabel.hunter" });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, TrackSheet, { types: ["track"], makeDefault: true, label: "CBR.SheetLabel.track" });
  DocumentSheetConfig.registerSheet(Item, SYSTEM_ID, CPItemSheet, { types: ["item"], makeDefault: true, label: "CBR.SheetLabel.item" });

  /* ---------- Templates ---------- */
  foundry.applications.handlebars.loadTemplates([`${TEMPLATES}/chat/card.hbs`]);

  registerSettings();
  Action.registerActionButtons();
  Moves.registerMoveButtons();
  GM.registerGMButtons();
});

/* -------------------------------------------- */
/*  Settings                                    */
/* -------------------------------------------- */

function registerSettings() {
  game.settings.register(SYSTEM_ID, "weird", {
    name: "CBR.Settings.weird.name", hint: "CBR.Settings.weird.hint",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => rerenderRunners()
  });
  game.settings.register(SYSTEM_ID, "campaign", {
    name: "CBR.Settings.campaign.name", hint: "CBR.Settings.campaign.hint",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => rerenderRunners()
  });
  game.settings.register(SYSTEM_ID, "toolbar", {
    name: "CBR.Settings.toolbar.name", hint: "CBR.Settings.toolbar.hint",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: on => on ? new Toolbar().render({ force: true }) : foundry.applications.instances.get("cp-toolbar")?.close()
  });
  game.settings.register(SYSTEM_ID, "theme", {
    name: "CBR.Settings.theme.name", hint: "CBR.Settings.theme.hint",
    scope: "client", config: true, type: String, default: "hazard",
    choices: { hazard: "CBR.Settings.theme.hazard", night: "CBR.Settings.theme.night" },
    onChange: v => document.body.classList.toggle("cp-theme-night", v === "night")
  });
  game.settings.register(SYSTEM_ID, "boardOnLoad", {
    name: "CBR.Settings.boardOnLoad.name", hint: "CBR.Settings.boardOnLoad.hint",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(SYSTEM_ID, "run", {
    scope: "world", config: false, type: Object, default: GM.blankRun(),
    onChange: () => RunBoard.refresh()
  });
  // Kept so worlds from v2 don't complain; the dialog has replaced it.
  game.settings.register(SYSTEM_ID, "weirdModule", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(SYSTEM_ID, "resetBonusDice", { scope: "world", config: false, type: Boolean, default: true });
  game.settings.register(SYSTEM_ID, "migrated", { scope: "world", config: false, type: String, default: "" });
}

function rerenderRunners() {
  for ( const a of game.actors.filter(x => x.type === "runner") ) if ( a.sheet?.rendered ) a.sheet.render();
}

/* -------------------------------------------- */
/*  Ready                                       */
/* -------------------------------------------- */

Hooks.once("ready", async () => {
  document.body.classList.toggle("cp-theme-night", game.settings.get(SYSTEM_ID, "theme") === "night");
  if ( game.settings.get(SYSTEM_ID, "toolbar") ) new Toolbar().render({ force: true });
  const pinned = game.actors.some(a => (a.type === "track") && a.system.pinned && a.testUserPermission(game.user, "OBSERVER"));
  const run = GM.getRun();
  if ( (pinned || run.objective) && game.settings.get(SYSTEM_ID, "boardOnLoad") ) RunBoard.instance.render({ force: true });
  if ( game.user.isGM ) await migrateWorld();
});

/**
 * Bring a v2 world's data up to date. The data models read the old shapes as they load;
 * this writes the new shapes back, once, so the old keys stop mattering.
 */
async function migrateWorld() {
  const version = game.system.version;
  const done = game.settings.get(SYSTEM_ID, "migrated");
  if ( done && !foundry.utils.isNewerVersion("3.0.0", done) ) return;
  // The old weird setting carries over.
  if ( game.settings.get(SYSTEM_ID, "weirdModule") && !game.settings.get(SYSTEM_ID, "weird") ) await game.settings.set(SYSTEM_ID, "weird", true);
  let n = 0;
  for ( const actor of game.actors ) {
    if ( !(actor.type in CONFIG.Actor.dataModels) ) continue;
    const raw = actor._source.system ?? {};
    const legacy = (actor.type === "runner") && (raw.gear?.items || raw.roll || (raw.harm?.level1 && !Array.isArray(raw.harm.level1))
      || (raw.augmentations && !Array.isArray(raw.augmentations)));
    const legacyHunter = (actor.type === "hunter") && (("activation" in raw) || ("desc" in raw && !("description" in raw)));
    if ( !legacy && !legacyHunter ) continue;
    try {
      await actor.update({ system: actor.system.toObject() }, { diff: false, recursive: false, cbrMigration: true });
      n++;
    } catch ( err ) {
      console.error(`CBR+PNK | Could not migrate ${actor.name}`, err);
    }
  }
  await game.settings.set(SYSTEM_ID, "migrated", version);
  if ( n ) ui.notifications.info(game.i18n.format("CBR.Migration.done", { n }));
}

/* -------------------------------------------- */
/*  Dice So Nice                                */
/* -------------------------------------------- */

Hooks.once("diceSoNiceReady", async dice3d => {
  const D = `systems/${SYSTEM_ID}/assets/dice`;
  const faces = set => [1, 2, 3, 4, 5, 6].map(n => `${D}/${set}/d6-${n}.png`);
  const attempt = (what, fn) => { try { return fn(); } catch ( err ) { console.warn(`CBR+PNK | Dice So Nice: ${what}`, err); } };

  // Faces: one "system" per look, so players can pick any of them in their Dice So Nice settings.
  attempt("systems", () => {
    dice3d.addSystem({ id: SYSTEM_ID, name: "CBR+PNK — Hazard" }, "preferred");
    dice3d.addSystem({ id: "cbrpnk-neon", name: "CBR+PNK — Night City" });
    dice3d.addSystem({ id: "cbrpnk-glitch", name: "CBR+PNK — Glitch" });
  });
  attempt("presets", () => {
    dice3d.addDicePreset({ type: "d6", labels: faces("hazard"), system: SYSTEM_ID });
    dice3d.addDicePreset({ type: "d6", labels: faces("neon"), emissiveMaps: faces("neon"), emissive: 0x00e5ff, system: "cbrpnk-neon" });
    dice3d.addDicePreset({ type: "d6", labels: faces("glitch"), emissiveMaps: faces("glitch"), emissive: 0xffffff, system: "cbrpnk-glitch" });
  });

  // Textures, then the colour sets that use them.
  const textures = [["cp-hazard", "CBR+PNK — Hazard stripes", "hazard"], ["cp-circuit", "CBR+PNK — Circuitry", "circuit"], ["cp-scan", "CBR+PNK — Scanlines", "scan"]];
  for ( const [id, name, file] of textures ) {
    await attempt(`texture ${id}`, () => dice3d.addTexture?.(id, { name, composite: "source-over", source: `${D}/textures/${file}.png` }));
  }
  const sets = [
    { name: "cp-neon", description: "CBR+PNK — Hazard", foreground: "#0b0b0c", background: "#ffe600", outline: "none",
      edge: "#c9b400", texture: "cp-hazard", material: "plastic", mode: "default" },
    { name: "cp-night", description: "CBR+PNK — Night City", foreground: "#00e5ff", background: "#0b0b0c", outline: "#00e5ff",
      edge: "#00e5ff", texture: "cp-circuit", material: "metal" },
    { name: "cp-synth", description: "CBR+PNK — Synthwave", foreground: "#ff4fd8", background: "#2b0a4a", outline: "#ff4fd8",
      edge: "#ff4fd8", texture: "cp-circuit", material: "metal" },
    { name: "cp-corpo", description: "CBR+PNK — Corpo Chrome", foreground: "#0b0b0c", background: "#d9dce2", outline: "none",
      edge: "#8a919c", texture: "none", material: "chrome" },
    { name: "cp-glitch", description: "CBR+PNK — Glitch", foreground: "#ffffff", background: "#ff0080", outline: "#00e5ff",
      edge: "#00e5ff", texture: "cp-scan", material: "plastic" }
  ];
  for ( const { mode, ...set } of sets ) {
    attempt(`colorset ${set.name}`, () => dice3d.addColorset({ ...set, category: "CBR+PNK", font: "Orbitron", visibility: "visible" }, mode ?? "no"));
  }
});

/* -------------------------------------------- */
/*  Chat and keeping things in step             */
/* -------------------------------------------- */

Hooks.on("renderChatMessageHTML", Chat.onRenderChatMessage);
Hooks.on("createChatMessage", Action.onCreateChatMessage);

function onActorChange(actor, changes) {
  if ( actor.type === "track" ) RunBoard.refresh();
  // The toolbar shows "my Runner" buttons once there is one to show.
  if ( (actor.type === "runner") && (!changes || ("ownership" in changes)) ) foundry.applications.instances.get("cp-toolbar")?.render();
}
Hooks.on("createActor", actor => onActorChange(actor));
Hooks.on("updateActor", onActorChange);
Hooks.on("deleteActor", actor => onActorChange(actor));
Hooks.on("updateUser", (user, changes) => { if ( ("character" in changes) && user.isSelf ) foundry.applications.instances.get("cp-toolbar")?.render(); });
