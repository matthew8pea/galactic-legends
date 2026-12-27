# Playtest reports

Written by the Galactic Legends Playtest Chrome extension (`../playtest-extension`,
see its README). One folder per day, named `YYYY-MM-DD`. Times in file names
are Matthew's local time.

## What's in a day folder

- `HH-MM-SS bug - <first words>.json`: one bug report.
  - `note` is what Matthew wrote. `tag` is how bad (Broken, Looks wrong, Small thing) or empty.
  - `report` says how it was made: "picked an element" or "marked the screen".
  - `target` for a picked element: `selector`, `path`, `text`, `rect`, the
    main computed `styles`, `attributes`, `html` (outerHTML, cut at 2,500
    characters), `coveredBy` (what sits on top of its centre, if anything) and
    `textCutOff`. For a marked area: `rect` in tab pixels.
  - `game` is what the game showed when the screenshot was taken, before any
    pause: open screens by id (`#mainMenu`, `#shopOverlay`...), `inFight`,
    `paused`, the end-of-fight `message`, and the `?v=` of every file.
  - `errors.recent` are the last console errors and warnings in the page,
    with stacks. `page` has the viewport, zoom and fullscreen state.
  - `playtest.videoTime` points into the recording when one was running.
- `... .png`: the whole tab at that moment. A pink box marks what the report
  is about. `... closeup.png`: zoomed in on it (pixel-sharp when enlarged).
- `... save.json`: the player's `galacticDuel*` / `gl-*` localStorage at that moment,
  the same keys the game's Download save button bundles. The tester code is
  replaced with `[removed]`. Load the keys into localStorage to reproduce.
- `HH-MM-SS note - <first words>.json` (and `.png`): a note. `tag` is a feeling
  (Fun, Okay, Annoying, Confusing, Idea).
- `HH-MM-SS playtest.md`: the readable log of one playtest (how it went, bugs
  and notes, grouped console errors, a timeline of screens and fights).
  `HH-MM-SS playtest.json` has every event with ISO times, minutes in and
  video times.
- `HH-MM-SS playtest video part N.mp4`: the screen recording, 10-minute parts,
  1280x720 H.264, up to 30 fps (fewer on still menus), no sound.

## For Claude: "check my playtest"

1. List the newest day folders and read `checked.md` here, so you skip what an
   earlier thread already handled.
2. Read each new `playtest.md` first, then each bug and note `.json` with its
   `.png` and `closeup.png`.
3. Videos: stage a part (about 100 MB, under the 400 MB staging limit) and pull
   frames with ffmpeg, around each bug's video time
   (`ffmpeg -ss 03:05 -i "part 1.mp4" -t 15 -vf fps=2 f%03d.png`) or every few
   seconds for an overview (`-vf fps=1/5`). There is no sound to listen to.
4. Fix what you find, then add a line per report to `checked.md` (file name,
   what you did) so the next thread doesn't redo it.
