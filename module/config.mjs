/**
 * Constants for CBR+PNK: approaches, skills, gear, levels, and the tables the rolls read.
 * Labels are i18n keys under CBR.*.
 * @module cbrpnk/config
 */

export const SYSTEM_ID = "cbrpnk-mk2";
export const TEMPLATES = `systems/${SYSTEM_ID}/templates`;

const CBR = {};

/** Approaches, in Runner File order. Keys are kept from the v2 data. */
CBR.approaches = {
  AGGRESSIVE: { label: "CBR.Approach.AGGRESSIVE", hint: "CBR.Approach.AGGRESSIVEHint", flaw: "CBR.Approach.AGGRESSIVEFlaw" },
  SMART: { label: "CBR.Approach.SMART", hint: "CBR.Approach.SMARTHint", flaw: "CBR.Approach.SMARTFlaw" },
  EMPATHIC: { label: "CBR.Approach.EMPATHIC", hint: "CBR.Approach.EMPATHICHint", flaw: "CBR.Approach.EMPATHICFlaw" },
  STEALTHY: { label: "CBR.Approach.STEALTHY", hint: "CBR.Approach.STEALTHYHint", flaw: "CBR.Approach.STEALTHYFlaw" }
};

/** Skills, with the expertises the Runner File suggests. ATTUNE belongs to the +Weird plugin. */
CBR.skills = {
  ANALYZE: { label: "CBR.Skill.ANALYZE", expertises: ["People", "Situation", "Information"] },
  ATHLETICS: { label: "CBR.Skill.ATHLETICS", expertises: ["Sprint", "Parkour", "Swim", "Climb"] },
  CLOSE: { label: "CBR.Skill.CLOSE", expertises: ["Brawling", "Weapon"] },
  CODING: { label: "CBR.Skill.CODING", expertises: ["Hack", "Compile", "Mine", "Scramble"] },
  INFLUENCE: { label: "CBR.Skill.INFLUENCE", expertises: ["Perform", "Negotiate", "Intimidate"] },
  PILOTING: { label: "CBR.Skill.PILOTING", expertises: ["Cars", "Bikes", "Choppers", "Drones"] },
  RANGED: { label: "CBR.Skill.RANGED", expertises: ["Pistol", "Rifle", "SMG", "Throwing"] },
  RIGGING: { label: "CBR.Skill.RIGGING", expertises: ["Electronics", "Robotics", "Heavy Machinery"] },
  SCIENCES: { label: "CBR.Skill.SCIENCES", expertises: ["Biotech", "Physics", "Chemistry"] },
  STREETWISE: { label: "CBR.Skill.STREETWISE", expertises: ["Politics", "Market", "Navigation"] },
  ATTUNE: { label: "CBR.Skill.ATTUNE", expertises: ["Spirits", "Artifacts", "Places"], weird: true }
};

/** Rating limits. */
CBR.maxApproach = 2;
CBR.maxSkill = 2;
CBR.creation = { approachDice: 4, skillDice: 8, expertiseCost: 1, rookieApproachDice: 2, rookieSkillDice: 6 };

/** Angles: what each Runner risks it all for. Legacy v2 values map onto these keys. */
CBR.angles = {
  getOut: "CBR.Angle.getOut",
  upgradeLife: "CBR.Angle.upgradeLife",
  makeThemPay: "CBR.Angle.makeThemPay",
  learnTruth: "CBR.Angle.learnTruth",
  lookAfterThem: "CBR.Angle.lookAfterThem",
  takeAStand: "CBR.Angle.takeAStand"
};
CBR.legacyAngles = {
  "GET OUT": "getOut", "UPGRADE LIFE": "upgradeLife", "MAKE THEM PAY": "makeThemPay",
  "LEARN THE TRUTH": "learnTruth", "LOOK AFTER THEM": "lookAfterThem", "TAKE A STAND": "takeAStand"
};

/** The shared angles of a Long-Shot campaign against an Oppressor. */
CBR.campaignAngles = {
  takeDown: "CBR.Campaign.angle.takeDown",
  resist: "CBR.Campaign.angle.resist",
  liberate: "CBR.Campaign.angle.liberate"
};

CBR.stressMax = 7;
CBR.debtMax = 3;
CBR.credMax = 3;

/** Threat and Effect run from 1 to 4; 2 is standard. */
CBR.levels = { 1: "CBR.Level.1", 2: "CBR.Level.2", 3: "CBR.Level.3", 4: "CBR.Level.4" };
CBR.standardLevel = 2;

/** Harm: slots per level and the penalty each brings. Level 4 is fatal. */
CBR.harm = {
  1: { slots: 2, penalty: "lessEffect", label: "CBR.Harm.level1", examples: "CBR.Harm.examples1" },
  2: { slots: 2, penalty: "minusDie", label: "CBR.Harm.level2", examples: "CBR.Harm.examples2" },
  3: { slots: 1, penalty: "out", label: "CBR.Harm.level3", examples: "CBR.Harm.examples3" }
};

/** Load levels: how many gear marks each allows. */
CBR.loads = {
  light: { limit: 3, label: "CBR.Load.light", hint: "CBR.Load.lightHint" },
  medium: { limit: 5, label: "CBR.Load.medium", hint: "CBR.Load.mediumHint" },
  heavy: { limit: 7, label: "CBR.Load.heavy", hint: "CBR.Load.heavyHint" }
};

/**
 * The standard gear list. Keys are kept from the v2 data so old marks carry over.
 * slots: load marks it takes; uses: small boxes for consumables; tag: options to note.
 */
CBR.gear = {
  blade: { label: "CBR.Gear.blade", slots: 1 },
  sidearm: { label: "CBR.Gear.sidearm", slots: 1 },
  smg: { label: "CBR.Gear.smg", slots: 1 },
  heavy: { label: "CBR.Gear.heavy", slots: 2 },
  tracker: { label: "CBR.Gear.tracker", slots: 1 },
  cyberdeck: { label: "CBR.Gear.cyberdeck", slots: 1 },
  sdrone: { label: "CBR.Gear.sdrone", slots: 1, tag: "CBR.Gear.sdroneTag" },
  mdrone: { label: "CBR.Gear.mdrone", slots: 2, tag: "CBR.Gear.mdroneTag" },
  battery: { label: "CBR.Gear.battery", slots: 1 },
  medkit: { label: "CBR.Gear.medkit", slots: 1 },
  disguise: { label: "CBR.Gear.disguise", slots: 1 },
  armor: { label: "CBR.Gear.armor", slots: 1, armor: true },
  armorHeavy: { label: "CBR.Gear.armorHeavy", slots: 2, armor: true, requires: "armor" },
  infiltrate: { label: "CBR.Gear.infiltrate", slots: 1 },
  ammo: { label: "CBR.Gear.ammo", slots: 1, tag: "CBR.Gear.ammoTag" },
  survival: { label: "CBR.Gear.survival", slots: 1, uses: 3, tag: "CBR.Gear.survivalTag" },
  grenades: { label: "CBR.Gear.grenades", slots: 1, uses: 2, tag: "CBR.Gear.grenadesTag" },
  demo: { label: "CBR.Gear.demo", slots: 2 },
  microtools: { label: "CBR.Gear.microtools", slots: 1 },
  spareparts: { label: "CBR.Gear.spareparts", slots: 1 }
};
CBR.maxExtraLoad = 3;

/** Gear grades. Mid-grade is the default; the higher grade has an Edge. */
CBR.grades = { low: "CBR.Grade.low", mid: "CBR.Grade.mid", high: "CBR.Grade.high" };

/** Results of a d6 pool. */
CBR.results = {
  critical: { label: "CBR.Result.critical" },
  success: { label: "CBR.Result.success" },
  partial: { label: "CBR.Result.partial" },
  failure: { label: "CBR.Result.failure" }
};

/** Push: one benefit, paid with stress or a glitch die. */
CBR.pushBenefits = { die: "CBR.Push.die", effect: "CBR.Push.effect", out: "CBR.Push.out" };
CBR.pushCosts = { stress: "CBR.Push.stress", glitch: "CBR.Push.glitch" };
CBR.costs = { push: 2, assist: 1, augment: 1, flashback: 1, flashbackElaborate: 2 };

/** Resistance: stress marked for each result when rolling. */
CBR.resistStress = { critical: 0, success: 1, partial: 2, failure: 3 };

/** Take a Breather: stress cleared, and the harm penalties that may be ignored instead. */
CBR.breather = {
  critical: { clear: "all", ignore: [1, 2] },
  success: { clear: 3, ignore: [1, 2], either: true },
  partial: { clear: 2, ignore: [1] },
  failure: { clear: 1, ignore: [] }
};

/** Kinds of consequence the GM may declare. */
CBR.consequences = {
  reducedEffect: "CBR.Consequence.reducedEffect",
  harm: "CBR.Consequence.harm",
  complication: "CBR.Consequence.complication",
  escalation: "CBR.Consequence.escalation",
  lostOpportunity: "CBR.Consequence.lostOpportunity"
};

/** Engagement plans and the question each asks. */
CBR.plans = {
  assault: { label: "CBR.Plan.assault", detail: "CBR.Plan.assaultDetail" },
  deception: { label: "CBR.Plan.deception", detail: "CBR.Plan.deceptionDetail" },
  stealth: { label: "CBR.Plan.stealth", detail: "CBR.Plan.stealthDetail" },
  social: { label: "CBR.Plan.social", detail: "CBR.Plan.socialDetail" },
  transport: { label: "CBR.Plan.transport", detail: "CBR.Plan.transportDetail" }
};

/** The beats of the Last Run. */
CBR.phases = {
  setup: { label: "CBR.Phase.setup", hint: "CBR.Phase.setupHint", icon: "fa-solid fa-terminal" },
  hot: { label: "CBR.Phase.hot", hint: "CBR.Phase.hotHint", icon: "fa-solid fa-fire" },
  error: { label: "CBR.Phase.error", hint: "CBR.Phase.errorHint", icon: "fa-solid fa-triangle-exclamation" },
  logoff: { label: "CBR.Phase.logoff", hint: "CBR.Phase.logoffHint", icon: "fa-solid fa-power-off" }
};

/** How dangerous an adversary is. */
CBR.adversaryTiers = {
  regular: { label: "CBR.Adversary.regular", hint: "CBR.Adversary.regularHint" },
  skilled: { label: "CBR.Adversary.skilled", hint: "CBR.Adversary.skilledHint" },
  elite: { label: "CBR.Adversary.elite", hint: "CBR.Adversary.eliteHint" }
};
CBR.adversaryKinds = { hunter: "CBR.Adversary.hunter", adversary: "CBR.Adversary.adversary", oppressor: "CBR.Adversary.oppressor" };

/** Progress tracks. */
CBR.trackSizes = [4, 6, 8, 10, 12];
CBR.trackKinds = { task: "CBR.Track.task", countdown: "CBR.Track.countdown", race: "CBR.Track.race" };

/** Flashbacks: what is being established, and the drawbacks that make it cheaper. */
CBR.flashbackKinds = {
  action: "CBR.Flashback.action",
  asset: "CBR.Flashback.asset",
  augmentation: "CBR.Flashback.augmentation",
  upgrade: "CBR.Flashback.upgrade"
};
CBR.drawbacks = {
  extraLoad: { label: "CBR.Drawback.extraLoad", hint: "CBR.Drawback.extraLoadHint" },
  glitched: { label: "CBR.Drawback.glitched", hint: "CBR.Drawback.glitchedHint" },
  hunted: { label: "CBR.Drawback.hunted", hint: "CBR.Drawback.huntedHint" },
  debt: { label: "CBR.Drawback.debt", hint: "CBR.Drawback.debtHint" }
};

/** Long-Shot downtime. Side projects tick by result. */
CBR.downtime = {
  recover: { label: "CBR.Downtime.recover", hint: "CBR.Downtime.recoverHint", icon: "fa-solid fa-kit-medical" },
  repair: { label: "CBR.Downtime.repair", hint: "CBR.Downtime.repairHint", icon: "fa-solid fa-screwdriver-wrench" },
  project: { label: "CBR.Downtime.project", hint: "CBR.Downtime.projectHint", icon: "fa-solid fa-diagram-project" }
};
CBR.downtimeActivities = 2;
CBR.projectTicks = { failure: 1, partial: 2, success: 3, critical: 5 };

/** Rookie plugin. */
CBR.rookieBeats = ["mistake", "luck", "shield", "takeHarm", "overload", "truth", "aboveLevel"];

/** Run generator: d6 tables from the Framework brochure. */
CBR.generator = {
  objective: ["Assassinate / Tag", "Escort / Protect", "Steal / Extract", "Smuggle / Courier", "Raid / Defend", "Plant / Sabotage"],
  target: ["Political leader", "Celebrity", "White hat hacker", "Scientist", "Corporate officer", "AI"],
  payload: ["Biological matter", "Critical data", "Essential resources", "Rare artifact", "Unique prototype", "Energy source"],
  exterior: ["Highway", "Street markets", "Docks", "Entertainment zone", "Slums", "Luxury gardens"],
  interior: ["Corporate tower", "Underground facility", "Nightclub", "Apartment complex", "Powerplant", "Monorail train"],
  status: ["Undercover", "Missing", "Hostage", "Secluded", "Imprisoned", "Refugee"],
  origin: ["Offworld", "Crowdsourced", "Corporate", "Paramilitary", "Syndicate", "Governmental"],
  environment: ["Permanight", "Toxic smog", "Flooding", "Epidemic breakout", "Power outage", "Network breakdown"],
  streets: ["Riot", "Construction", "Festival", "Street race", "Gang war", "Corporate parade"]
};
CBR.twists = ["CBR.Twist.ai", "CBR.Twist.empathy", "CBR.Twist.client", "CBR.Twist.rival"];

export default CBR;
