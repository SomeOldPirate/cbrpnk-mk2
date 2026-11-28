# CBR+PNK for Foundry VTT

Cinematic cyberpunk one-shots forged in the dark, for Foundry VTT V14.

## Install

Copy this folder to `Data/systems/cbrpnk-mk2` (replacing the 2.x version), or install the zip. Worlds made with 2.x migrate their Runners, hunters and tracks the first time a GM loads them.

## At the table

- **Runner File**: click an approach or skill name to roll with it. Click dice boxes to set ratings. The strip under the header has Action roll, Resist, Flashback, Take a Breather and Angle Roll.
- **Run Board** (toolbar, satellite dish): the run's outline, its beats (Setup → Coming in hot → Error 417 → Logoff) and pinned progress tracks. The GM clicks a beat to move the run on; Logoff asks everyone for their Angle Roll.
- **Chat cards** carry the follow-ups: Resist, Protect, Inflict harm, tick a track by Effect or Threat, join or settle a group action, Take-a-Breather choices, step up an Angle Roll or offer a hand.
- **GM toolbar**: call for a roll (sets Threat, Effect and the consequence), generate a run, start a new run.
- **Hunters and adversaries**: set regular, skilled or elite; "Act" posts a strike (elite) or a move (skilled) for the Runners to answer.

## Dice So Nice

With Dice So Nice active, the system adds its own dice. Hazard (yellow, black pips) is the default; each player can switch in Dice So Nice's settings: under Dice Presets pick *CBR+PNK — Hazard*, *Night City* or *Glitch* faces, and under Theme any of the CBR+PNK colour sets (Hazard, Night City, Synthwave, Corpo Chrome, Glitch). Glitch dice in a roll always come up as magenta Glitch dice, whatever you've picked, so you can tell them apart.

## Settings

+Weird plugin (ATTUNE), Long-Shot campaign mode, sheet theme (Hazard or Night), toolbar, open the Run Board on load.

## API

`game.cbrpnk.roll.action(actor, preset)`, `.resist`, `.flashback`, `.breather`, `.angle`, `.callForRoll`; `game.cbrpnk.run.get/set/edit/phase/newRun/generate`; `game.cbrpnk.board()`; `game.cbrpnk.rules` (pure dice arithmetic).

## Credits

CBR+PNK by Emanoel Melo, published by Mythopoeia. Based on Blades in the Dark by John Harper / One Seven Design (CC BY 3.0). Unofficial fan implementation — see LICENSE.md.
