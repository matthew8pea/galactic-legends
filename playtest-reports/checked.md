# Checked playtest reports

One line per report a thread has gone through, so the next one can skip it.
Newest at the bottom.

## 2026-11-08

- `07-47-09 playtest.md` (+ `.json`, video parts 1 and 2): read, and the whole video skimmed at one frame every 10 s. Matthew played a Duo series, then the whole Doom Event from the dev menu (Burnt Castle, fights 1 to 7, the QTE, the ending). Said "it was good". Nothing else looked wrong.
- `07-53-54 bug - there is random guns and stuff there.json` (+ `.png`, `closeup.png`, `save.json`): fixed (sprite-kit.js v25). Guns, hands and a muzzle flash floated a long way behind the heroes during the 3-2-1 before each Doom Event fight. Each hero's first shot is booked up to half a second ahead, the clock stands still in the countdown, and the sprite drew that future shot as a "just fired" kick that grows without limit. stateFor now ignores a shot that hasn't happened yet, and the kick is clamped. Checked headless on fight 3: no stray pieces in the countdown, the guns still kick mid-fight.
- Console warning in that log, `Doom Event QTE TypeError: Cannot read properties of null (reading 't')`: fixed (end-event.js v11). Winning the QTE ended it inside updateQte, and the frame then drew a QTE that was gone. Harmless (one skipped frame), but it fired on every win. Checked by winning the QTE headless: 1 warning before, 0 after.
