# Galactic Legends

A browser fighting game. Plain HTML/CSS/JS, no build step, no dependencies, no
package manager. It ships as a folder of static files uploaded to itch.io.

To run it: open `index.html`, or serve the folder over HTTP. There is nothing to
install and nothing to compile.

---

## The files

| file | what it is |
|---|---|
| `game.js` | **~35,400 lines.** Everything: data tables, combat, AI, menus, shop, save system. Its last section, THE SNAP INTRO (`window.SnapIntro`, outside the `DOMContentLoaded` handler), is the Thanos Snap cutscene on the splash screen, which was `snap-intro.js` until v141. Vaulted (`SNAP_INTRO_VAULTED`): it no longer plays by itself, and the `THANOS` redeem code plays it. |
| `index.html` | All markup — menus, overlays, HUD, dev menu. |
| `styles.css` | All styling. |
| `sprite-kit.js` | Draws fighters. Weapon "families" decide how a weapon is held. |
| `starfight.js` | Starfight, the ship-versus-ship mode behind the splash's Starfight tile (see **Starfight** under Systems). Loaded after `game.js`, which hands it what it needs through one `Starfight.init` bridge. |
| `end-event.js` | The Season 3 End Event's cutscenes, its Nullifier QTE and the blast arrow ending's detonation (see **The Season 3 End Event** under Systems, and the blast arrows section near the end). Loaded after `starfight.js`; reaches the game only through THE END EVENT BRIDGE bootStep's `EndEvent.init`. |
| `validate.js` | Data-integrity checker. Run it after any data change. |
| `smoke.js` | Runtime smoke test: boots the page headless and plays a first match. `--duo` plays it as a 2v2. |
| `devlog.md` | An old file of release notes that stops at Update 3.3. Devlogs are written in the project chat now (one post each, under 2000 characters) and kept in the project's devlogs folder. Not zipped. |
| `make-zip.bat` / `make-zip.ps1` | Builds `GalacticLegends.zip` in Downloads for the itch.io upload. Allow-list of shipped files: **a new file the game loads must be added to it.** Fonts are the one exception: it reads `styles.css` and packs exactly the font files named there in a `url('./fonts/...')`, plus the licence `.txt` beside each family, and stops if one is missing. `$skipInZip` names files inside the packed folders that stay out of the zip: the trailer's `.webm` and, since Update 4.0, its `.mp4` (the trailer is vaulted). |
| `cursors/` | The custom cursor images, five states at 1x and @2x, referenced only from `styles.css` (see CUSTOM CURSORS at its top). |
| `fonts/` | Every font, one folder a family, the owner's layout since 10 Nov 2026: `orbitron/` (6 weights), `inter/` (54 static files in three cuts, plus the unused `inter-digits.woff2`, which sat in `creepster/` until 12 Nov 2026), `creepster/` (`Creepster-Regular.ttf` for the Halloween cards' titles) and `aurebesh/` (8 files; it used to be a folder of its own beside `index.html`). Each has its licence text. **The game loads nine of these files and no others** (see the fonts rule below); the rest stay in the folder, unloaded and unzipped, and are not to be deleted. |
| `icons/` | The owner's Google Material Symbols SVGs (settings, fullscreen, volume, controller, credits, search, graphics presets, menu and touch controls...). **Source only, not loaded and not zipped**: the game draws them from the `#uiIconSprite` copy at the top of `index.html` (see UI icons below). `icons/drawn/` (14 Nov 2026) holds the 144 icons drawn for the game, one `.svg` each, named like its `<symbol>`; they are copies for looking at, and the drawings themselves live in the project's `icon-plan/` folder (see **Every emoji is an SVG icon** near the end). The 25 files named `<name>_1000dp_E3E3E3_FILL0_wght400_GRAD0_opsz48.svg` (some end in ` - Copy`) are the Material Symbols he downloaded on 14 Nov 2026 to use in place of 25 of those drawings; the drawings they replaced are still in `icons/drawn/`, kept on purpose. |
| `playtest-reports/` | Where the owner's playtest Chrome extension saves (through Chrome's downloads, so only if Chrome's download folder is `Downloads`). The extension itself is not in this folder: see **Playtest reports**. One folder per day. Read `playtest-reports/README.md` when the owner says "check my playtest". Not zipped. |

`sounds/`, `music/`, `videos/`, `fonts/`, `cursors/` are assets. `node` is **not on PATH** — use
`"/c/Program Files/nodejs/node.exe"`.

---

## Rules that bite if you miss them

**Bump the cache-bust.** Editing `game.js`, `styles.css`, `sprite-kit.js`, `starfight.js` or `end-event.js`
means bumping its `?v=N` in `index.html`, or browsers serve the old file.

**New characters arrive after the Doom Event.** The owner, 2026-11-13, after five were put on the roster from the
start: "no, all the new characters come after the doom event". Give a new fighter's record
`arrivesWith: 'seasonThreeEnded'` unless he says otherwise for that fighter. Arenas are not characters.

**Fonts load from `fonts/`, and only the faces the game uses.** The FONTS block at
the top of `styles.css` has one `@font-face` per weight the game asks for:
Orbitron 400, 500, 600, 700 and 900, Inter 400 and 700 (`Inter_18pt-*`), plus
Creepster and the regular Aurebesh. Nothing comes from Google any more (the old
`@import` is gone, since 10 Nov 2026). The owner's rule that day: "make sure to
not load or delete any unused font files". So a weight the game starts using
gets its own `@font-face` there (and a line in the Credits screen if it is a
new family), a weight it does not use gets none, and no file in `fonts/` is
deleted. `make-zip.ps1` follows `styles.css` by itself. The canvas faces are
asked for once at boot (`document.fonts.load`, after `getCanvasFontFamily`),
because a canvas draws in the fallback font until a face has loaded.

**Vault, don't delete. (unless stated otherwise)** Content that leaves the game is flagged out of
rotation, never deleted. `vaulted: true` on a record, or a `*_VAULTED` const for
a feature, filtered at one point of use. The ledger is `THE VAULT — INDEX` near
the top of `game.js`. Add a row there when you vault something.

**Cursors go through the `--cur-*` variables.** Never write `cursor: pointer`
(or `not-allowed`, `help`, `text`, `default`) as a keyword, in `styles.css`, inline
in `index.html` or from `game.js`: write `cursor: var(--cur-hand)` (`--cur-no`,
`--cur-help`, `--cur-text`, `--cur-arrow`). A keyword shows the OS cursor in the
middle of the custom set. The variables and the images are explained under
CUSTOM CURSORS at the top of `styles.css`. Two places the browser itself puts
the OS pointer back: Chromium's stylesheet gives `<label>` `cursor: default`
(so `label` is named in the cursor rules there), and Chromium draws the OS
pointer over any **native** scrollbar. Chrome and Edge get the styled
`::-webkit-scrollbar` bars, which take the custom cursor, only while nothing
sets `scrollbar-width` or `scrollbar-color` on the element: those two are
Firefox-only now, inside `@supports not selector(::-webkit-scrollbar)` (THEMED
SCROLLBARS). Don't set either on a scrolling element unless its bar is hidden.
**Sound effects play through Web Audio** (SOUND EFFECTS block in `game.js`, since
v94): `sfxSources` is the name -> URL table, `SfxVoice` decodes each file once and
plays a BufferSourceNode per shot through `sfxMaster` (the SFX slider), and
`sfxSounds` holds those voices. They mimic the few `<audio>` members the SFX code
uses, so `playSound`/`stopSound`/the fades read as before. Opened from disk
(`file://`) Chromium refuses `fetch()`, so `SFX_WEB_AUDIO` is false there and
`sfxSounds` holds real `<audio>` elements again; test sound changes over http
(smoke.js serves one) AND from disk. Music stays on `<audio>`. Add a sound by
adding a row to `sfxSources` and `sfxBaseVolumes` (and `SFX_LOOP_NAMES` if it loops).

**Letter and digit keys are physical.** `normalizeKey()` reads `e.code` for
`KeyA`-`KeyZ` and `Digit0`-`Digit9` and names them `'w'`, `'4'`, so the W A S D
defaults sit under the same fingers on AZERTY/QWERTZ/Cyrillic layouts. Labels come
from `keyFaces` (navigator.keyboard layout map, else learnt from key events), so a
French player's controls list reads Z Q S D. Everything else still goes by `e.key`.

The five shapes are traces of the Windows Aero cursors (aero_arrow, aero_link,
aero_unavail, aero_helpsel, beam_r) recoloured navy/cyan and scaled 1.2x around
the Windows hotspot, so the tip sits where the OS tip sits; the hotspot numbers
in `styles.css` belong to those images. Regenerate with
`/mnt/project-files/tools/cursor-trace/trace.py` (`python3 -I trace.py 1.2 out 1.0 1`,
Windows frames in its `win/` folder) rather than redrawing by hand.

**Icons, not emoji.** Since 14 Nov 2026 (game.js v167) nothing the player sees is
an emoji: the owner asked for every one to be replaced by an SVG icon, weapons,
arenas, contracts and seasons included (this replaced his earlier rule that
weapon emoji are never swapped). Every icon is a `<symbol id="ico-NAME">` in
`#uiIconSprite` at the top of `index.html`, of two kinds. The first 62 are his
Google Material Symbols (filled shapes, viewBox `0 -960 960 960`, sources in
`icons/`). The 144 between the `ICON-PLAN:START` and `ICON-PLAN:END` comments were
drawn for the game (outlines on a 24 grid, each wrapped in a `<g>` that carries
its stroke): `ico-wpn_<weapon key>` for a weapon, `ico-arena_<arena>`,
`ico-season_*`, and plain names for the rest (`burst`, `crown`, `goose`...).
Twenty-five of them carry `data-google="NAME"`: the owner downloaded that Material
Symbol to use instead of the drawing, so the symbol keeps the name the game asks
for and holds Google's filled shape (viewBox `0 0 48 48`, no `<g>`).
**That block is generated: never edit it in `index.html`.** The drawings are in
the project's `icon-plan/samples.json`; `node fit.js` centres and sizes them and
`python3 -I make_sprite.py <index.html>` writes the block.

Markup writes `<svg class="ui-icon"><use href="#ico-NAME"></use></svg>`;
`game.js` writes `uiIcon('NAME')` / `setIconLabel(el, 'NAME', text)` (never
`textContent` on a button with an icon, which would wipe it). `.ui-icon` takes
`currentColor`, so `color` recolours either kind. They are inline because the
game is also opened from disk, where Chromium refuses `fetch()`, CSS masks and
`<use>` of another file. A new Material icon: drop the SVG in `icons/` and paste
its path into a new `<symbol>` above the generated block. The one exception to
all this is the roster search boxes: an `<input>` cannot hold an icon, so their
magnifier is a data-URL background image in `.search-input` (`styles.css`),
colour baked in. Text symbols (→ ▸ ★ ✗ ■ □ ● ○ ▲ ▼) are type, not emoji, and
stay.

What stands where an emoji stood goes through `glyphHtml(glyph, color)`: an
icon's name draws the icon, anything else (a content pack's emoji) is put in as
text. `weaponEmoji` kept its name (validate.js and packs read it) but holds icon
names; `weaponEmojiFor()`, `rosterWeaponEmoji()` and `weaponIcon(key, tinted)`
read it. **A new weapon needs a drawing and a `weaponEmoji` row**, or
`validate.js` fails (check 6b: every icon named in `weaponEmoji`, an `icon:`
field, `uiIcon('...')`, a `<use>` or a banner must have a symbol; a missing one
draws as an empty space with no error). Contract, Featured, sprite and sidekick
rows carry an icon name in `icon:`. `starfight.js` has its own `uiIcon(name,
tint)`; the touch lists in the Controls card give an icon key as an array
(`key: ['cyclone', 'wpn_blaster']`).

**Icon colours** (`ICON_TINTS`, `iconTint`, `litColor`, beside `uiIcon`; the
owner, same day: "it looks really bland with the white icons, maybe color
them"). A fighter's weapon icon wears the fighter's colour, lifted to 64%
lightness so a near-black fighter still shows (`litColor(char.color)`: roster
buttons, the event pick tiles; the HUD ring, stat card and Mastery row already
sit inside that colour and pass `null`). A weapon with no fighter beside it (the
Armory, Kamino) wears its `WEAPON_LIBRARY` colour. Everything else that was an
emoji takes its row in `ICON_TINTS`. The controls (Settings, pause, touch) are
not tinted. A new content icon wants a row in `ICON_TINTS` or it is white.

**Banner titles.** `showAnnouncement`'s title still opens with one word that
names its icon: an emoji that `announcementTitleIcon()` maps (every title emoji
in the game is in that switch, so none shows), or an icon's own name in lower
case (`'blast_arrow BLAST ARROWS'`, `` `${sprite.icon} SPRITE CLAIMED` ``). Do
not upper-case a whole title built that way (`zeroSpriteBannerTitle()` upper-cases
the name only). A banner's message can draw an icon with `{icon:NAME}`. On the
fight canvas an icon is `drawCanvasIcon(ctx, name, x, y, size, color)` (the
diamond a sprite drops as), which loads the symbol as an image once per name and
colour.

**Run `validate.js`.** It cross-checks characters, weapons, arenas, shop items,
unlock flags and seasons, and prints the vault ledger. It never opens the page,
so it cannot catch anything at runtime.

**`validate.js` passing is not the same as the game working.** All of `game.js`
runs inside one `DOMContentLoaded` handler, so any throw during it aborts
everything after that line and leaves a blank or empty-looking page. `node
--check` and `validate.js` both pass while that is true. Load the page before
reporting a change as working — `smoke.js` does that in about 15 seconds.

**A throw inside `update()`/`draw()` behaves differently by build.** Locally it
kills the loop and the game freezes; on itch.io the shipped build catches it per
frame, so it becomes console spam and something missing rather than a freeze.
`debugStrictErrors` near the top of `game.js` decides which; `?debug=0` forces
the shipped behaviour locally.

**Never use GitHub for this project.** The owner's standing rule, permanently:
no `git push`, no pull requests, no `gh` commands, no remotes, and never suggest
them. Changes are made to the files in this folder directly. A change is
finished once `validate.js` and `smoke.js` pass; then report what changed. If a
check fails, report that instead.

---

## Where things live in `game.js`

Line numbers drift — search for the declaration if one is off. Every number below was refreshed on 13 Nov 2026 (game.js v163). v164 moved nothing by more than two lines. v165 (14 Nov 2026) added lines in four places (9 in the vault index, 8 and 13 at the Doom Event tile, 3 at `ESC_CLOSES_LIKE_PAD_B`), and the numbers below were shifted by that much. v166 to v168 (14 Nov 2026, the icons) added about 105 lines beside `uiIcon` (so every number below from `MARVEL_SEASON` on is about 105 low), about 20 more from `showAnnouncement` on and about 10 more inside `draw`; only the weapon icons row was refreshed.

### Data tables
| what | declaration | line |
|---|---|---|
| Weapon icons (the table kept its old name) | `const weaponEmoji` | 1549 |
| Marvel season columns | `const MARVEL_SEASON` | 1474 |
| Halloween season columns | `const HALLOWEEN_SEASON` | 1542 |
| Arenas | `const ARENAS` | 1766 |
| Arena cover layouts | `const ARENA_LAYOUTS` | 2818 |
| Arena hazards | `const ARENA_HAZARDS` | 3648 |
| Achievements | `const achievements` | 4543 |
| Unlock flags | `let gameUnlocks` | 4593 |
| Halloween fallen fighters (save key `galacticDuelHalloween`) | `let halloweenFallen` / `HALLOWEEN_WORTH` | 4607 / 4638 |
| Halloween event rounds and reward | `const HALLOWEEN_EVENT` | 25174 |
| Sprites | `const SPRITE_CATALOG` | 5800 |
| Shop | `const shopItems` | 6170 |
| Contract boards | `CONTRACT_POOL` / `STARK_POOL` / `GROOT_POOL` | 7927 / 8026 / 8273 |
| Featured Fight rules and payout (save key `galacticDuelFeatured`) | `FEATURED_RULES` / `FEATURED_PAYOUT` / `FEATURED_DAILY_BONUS` | 8631 / 8673 / 8674 (state `featuredFight` at 1730) |
| **Weapons** | `const WEAPON_LIBRARY` | 12524 |
| Forge patterns | `const FORGE_PATTERNS` | 13503 |
| AI profiles | `const TACTICAL_PROFILES` | 15113 |
| **Characters** | `const characters` | 15356 |
| Transform forms | `const TRANSFORM_FORMS` | 23389 |

`characters` has four groups: `heroes`, `villains`, `secret`, `unplayable`.
Every season fighter lives in `secret` and is pulled into the two main columns
by the season toggle.

### Key functions
| what | function | line |
|---|---|---|
| Start a match | `setupGame` | 20979 |
| The frame loop | `gameLoop` | 34033 |
| Per-frame logic / paint | `update` / `draw` | 31490 / 32978 |
| **All damage and status** | `applyStatusAndDamage` | 22720 |
| Fire one / several shots | `fireProjectile` / `fireSpreadProjectiles` | 21381 / 21414 |
| Melee swing | `beginMeleeSwing` / `resolveMeleeSwing` | 22002 / 22036 |
| Deflect a bolt | `tryDeflect` | 22403 |
| Explosions | `detonateBoomBoom` | 23038 |
| Transform into another fighter | `ironMongerTransform` | 23507 |
| Loki's disguise | `startShapeshift` | 23896 |
| Weapon fire sounds | `playWeaponFireSfx` | 10364 |
| Banner messages | `showAnnouncement` | 5339 |
| Is this fighter out of rotation | `isCharacterRetired` | 4973 |
| Merge a content pack | `applyContentPack` | 4946 |
| Halloween shield / summons / lord unlocks | `HALLOWEEN_SHIELD_IDS` / `HALLOWEEN_SUMMONS` / `HALLOWEEN_LORD_UNLOCKS` | 24125 / 24984 / 25131 |
| Halloween event: start a run / build a round / end a round | `startHalloweenRun` / `setupHalloweenRound` / `endHalloweenRound` | 25531 / 25594 / 25798 |
| Halloween event: waves, deaths, take-over | `updateHalloweenWave` / `onHalloweenTeamDeath` / `halloweenTakeOver` | 25706 / 25746 / 25768 |
| Duo fights: the picks, the partners, the hand-overs | `THE DUO` block: `takeDuoPick` / `surpriseDuo` / `spawnDuoPartner` / `duoTakeOver` / `updateDuoEnemyLead` | 20207 / 20257 / 20291 / 20353 / 20390 (state `duoMode` at 1584) |
| Special moves: who has them (the leads and a duo's partners), and the AI's passes for everyone with no key | `usesSpecials` / `runAiSpecials` / `updateSpecialsAI` | 20336 / 20966 / 30782 |
| Shop: buy back a fallen fighter (Halloween's, and the End Event's Cody and Fox) | `renderHalloweenReviveItems` / `reviveHalloweenFighter` / `renderEndEventReviveItems` / `reviveEndEventFighter` | 6400 / 7017 / 6461 / 6514 |
| Sidekicks: the roster and what is saved (save key `galacticDuelSidekicks`), the Shop's buy-back row, Kamino's Sidekicks tab | `SIDEKICKS` / `sidekickState` / `sidekickFor` / `renderSidekickShopItems` / `renderSidekicksTab` | 6632 / 6638 / 6661 / 6714 / 6792 |
| Sidekicks in a fight (Goose): who brings one, following, being hurt, the grab on Throw, drawing | `SIDEKICKS IN A FIGHT` block: `spawnSidekick` / `updateSidekick` / `hurtSidekick` / `askSidekick` / `drawSidekick` | 30344 / 30449 / 30551 / 30595 / 30647 (state `activeSidekick` at 226) |
| Featured Fight: today's rule, what the fight reads, the tile and banners | `THE FEATURED FIGHT` block: `todaysFeaturedRule` / `featuredWeaponKey` / `featuredHazardConfig` / `applyFeaturedToEntity` / `renderFeaturedCard` / `startFeaturedFight` / `syncFeaturedBanners` | 8683 / 8717 / 8742 / 8729 / 8773 / 8820 / 8828 |
| Roster columns | `renderRosterColumn` / `rebuildAllRosters` | 16898 / 16951 |
| Roster order: the Sort switch (Favorite = starred first then A-Z, Name = A-Z only; `rosterSortMode`, saved with the settings) | `rosterOrder` / `toggleRosterSort` / `paintRosterSortToggles` | 16781 / 16811 / 16795 |
| HUD cards | `syncPlayerHudCard` / `refreshHudIdentity` / `setEnemyHud` | 20485 / 20522 / 33310 |
| HUD backup bars: one per living teammate who is not `isMainEntity` and not the fighter the panel's big bar shows (`mainPlayer` / `hudEnemyEntity`; a Halloween wave round's card is the count, so every skeleton keeps one). End Event villains are never `isMainEntity`, so before v117 the one on the card got a second bar | `updateHUD` → `renderSubBars` | 33370 / 33412 |
| Music: the track each screen plays, and the two soundtrack switches | `playMenuMusic` / `playBattleMusic` / `playStarfightMusic` / `replayScreenMusic` / `syncGhostbustersMusic`; `setMarvelSoundtrack` / `setGhostbustersSoundtrack` | 10534 / 10545 / 10634 / 10654 / 10668 / 11175 / 11205 |

---

## Systems worth knowing before you touch them

**Announcements defer during a battle.** `setupGame` sets
`deferAnnouncements = true` so end-of-match rewards do not pile up over the
fight. **Anything announced mid-fight must pass `forceShow: true`** (the last
argument) or the player sees it on the results screen instead. Every mid-battle
callout does this.

**Weapon sound is decided by two lists.** `playWeaponFireSfx` picks the firing
sound by weapon key. `BLUNT_WEAPON_KEYS` decides whether a melee weapon whistles
like a lightsaber (absent) or is silent through the air and speaks on impact
(present). **Every melee weapon that is not a lightsaber, darksaber or
electrostaff belongs in that list.**

**Knockback is capped and frame-matched.** Every hit adds its shove to `vx`/`vy`
(4 ranged, 10 melee, or a weapon's own `knockback`), and the step at the end of
`update()` caps the speed at `KNOCKBACK_MAX_SPEED` (18, the heaviest single
shove: the hardest arena hazard) before moving the fighter. Without the cap a
crowd hitting one fighter piled it up without limit; in the End Event a villain
reached 70+ a tick and a laggy frame threw him 200px ("teleporting"). The move
uses the decayed distance `(1 - d^tickScale) / (1 - d)`, not `vx * tickScale`,
so a shove covers the same ground at 20 fps as at 60. New code that moves a
fighter by `vx`/`vy` should go through that step, not around it. The step is
`settleFighter(e, tickScale)` (knockback, then cover, then the arena edge),
and since 10 Nov 2026 a stunned or knocked-down fighter goes through it too:
before, their early return in `update()` skipped it, so a shove was stored and
let go when the stun ended. Chewbacca's Grab and Throw relies on the shove
landing while the target is down. A choked fighter is the exception, held in
place (`vx`/`vy` zeroed) for as long as the choke lasts.

**A new melee weapon also needs a sprite-kit family.** `FAMILY_MEMBERS` in
`sprite-kit.js` decides how it is held. Miss it and the weapon renders and swings
as a lightsaber. `validate.js` does not check this.

**A thrown melee weapon goes through `throwMeleeBlade`.** Any `melee` weapon
with `returnable` (and no `noThrow`) can be thrown with Q / RMB, by the player
and the AI alike, and both sites call `throwMeleeBlade(e, target, now)`.
A thrown blade cuts the first enemy it reaches, turns for home there, and on
the way back cuts each fighter in its path once (`b.returnHits`, a Set, since
10 Nov 2026; without it a blade landed its damage on every frame it overlapped
a body). So the fighter it turned on takes two hits, never three.
`pairThrow` (Drax's Dual Daggers) sends a second blade `PAIR_THROW_GAP_MS`
later from `tickPairThrow`, which skips `hasBladeInFlight` on purpose, and
`alternate` (the flag Twisted Fox's DC-15s carry) moves each to the other hand.
Gamora's Godslayer is the long one (reach 40). Both are in `BLUNT_WEAPON_KEYS`
and sprite-kit's blade family; Gamora's hair (`kit.hair`/`hairTip`) and Drax's
bald head and red marks (`kit.bald`, `kit.marks`) are sprite-kit kit fields.

**Seasons are a view, not a state.** A season toggle swaps what the two faction
columns show. Fighters stay in the rosters they were declared in. `activeSeason()`
returns the current one or null; the secret row hides while one is active.
The base game has two, Marvel (`marvel: true`) and Halloween (`halloween: true`),
each with its own toggle beside the search field; turning one on turns the
other off.

**Content packs.** An optional file that adds a season's worth of characters,
weapons, arenas, shop entries and flags, merged by `applyContentPack()`. The
base game ships with none. `fortnite-pack.js` is one; since 7 Nov 2026 it is no
longer in the game folder (a copy is in the project's vault folder). Putting it
back beside `game.js` and adding one `<script>` tag above `game.js` loads it. The
pack file's own header documents what stayed behind in `game.js` and why.

**A duo is a duel with a partner on each side.** The Duo switch on the opponent
screen (`duoMode`, saved with the settings) turns the one pick into three through
the same two columns: your partner, the opponent, their partner. The title and
the VS banner say which step is live; Back takes back the last pick; Surprise Me
fills what is left. `setupGame` reads `matchOpts.duo`, stores it in `seriesDuo`
and stands a `spawnDuoPartner()` beside each principal; Next Round and Rematch
hand `seriesDuo` back so the pair lasts the series. The four picked fighters
carry `duoMember` (a backup trooper or a summon does not). When the player's
fighter dies `duoTakeOver()` hands them the partner, as the event does; when the
opponent dies `updateDuoEnemyLead()` makes their partner `mainEnemy`, with the
principal flag. The round is won when no enemy is alive, which is the existing
check, and on the clock the sides are compared as pairs (`duoSidePct`).
Everything else — series, history, mastery, achievements, credits — is a duel's.
Partners use their special moves too, since 10 Nov 2026: `usesSpecials(e)` (a lead
or a `duoMember`) is what every `canX()` gate and `signatureOf()` ask, and
`runAiSpecials(e)` presses them for each partner, on the player's side as well as
the opponent's. What stays the lead's alone is the help that comes by itself: the
clone, Jedi and droid backup calls and Ant-Man's ants.

**The Halloween event is a run, not a match.** `halloweenRun` is non-null from
`startHalloweenRun()` until the run ends or the player leaves; `setupGame` still
builds each round, then `setupHalloweenRound()` rebuilds `entities` (the team,
the boss, the first wave). `gameLoop`, `startTimer`, `spawnHazards`, `endGame`
and `Character.updateHealth` each have one `halloweenRun` guard; the round end
is `endHalloweenRound()`, which reuses the result screen and relabels its
buttons (`resetBorrowedButtonLabels()` puts them back). A named team fighter
killed by an enemy goes into `halloweenFallen` and is saved at once; from then
on `isCharacterRetired()` keeps them out of every pick until the Shop's revive
row is bought. They still show in every roster column, greyed under a skull
with the revive price (`makeFallenButton`, the one retired case
`renderRosterColumn` draws); clicking one opens the Shop at the revive rows. Skeleton Warriors (`HALLOWEEN_EXPENDABLE_IDS`) die for the run only.
Nothing about a run itself is saved. The splash tile opens only once
`hasWonSeries` is true. Event rounds play `music/ThisIsHalloween.mp3`
(`halloweenBattleMusic`, checked first in `playBattleMusic`) and nothing else does.

**A roster entry can be bigger and slower.** `sizeMult` and `speedMult` on a
character (the Halloween Giant and the Twisted Giant: 2 and 0.6) are read by the
`Character` constructor off its id, so every way onto the field gets them.
`bodyScale()`/`bodyRadius()` turn the size into the sprite, the bolt hit test,
melee reach, the name plate height and the arena-edge margin; cover and walls
stay on `CHARACTER_SIZE`. Their Pumpkin Launcher is a one-round magazine
(`magSize: 1`, `reloadMs`), so the HUD shows the reload; sprite-kit draws the
pumpkin in its mouth while `loaded` (passed from `Character.draw`).

**Pumpkins are unblockable.** The launcher carries `unblockable: true`
(`isUnblockable()`): a pumpkin goes through a raised Halloween shield and lands,
its splash ignores shields (`detonateBoomBoom`'s `throughShields`), and
`isDeflectable()` refuses it. The second pumpkin a shield takes breaks it for the
rest of the series (`PUMPKINS GO THROUGH SHIELDS`: `pumpkinShieldHits`, keyed by
`seriesKey` or Halloween team slot; cleared by setupGame on a new series and by
`startHalloweenRun`, so a run counts as one series). The AI does not raise its
shield at a pumpkin; it dodges instead.

**The Featured Fight is Freeplay under one rule a day.** `todaysFeaturedRule()`
picks from `FEATURED_RULES` by the local day number (the same rule for everyone
in a time zone, turning over at midnight like the contracts; nothing is rolled
or saved). It has no splash tile: the Dossier's Contracts tab opens with its
card (`renderFeaturedCard`, called first in `renderContracts`: the rule, the
pay line, a "new rule in Xh Ym" hint to local midnight) and the card's FIGHT
button (`startFeaturedFight`) sets `featuredFight`, closes the Dossier and opens
the normal pick screens; `showSplashMenu()` clears it, so Next Round, Rematch
and the Duo picks keep the rule for the whole series and Return to Base ends it. Every effect is
read live through one small accessor each — `featuredWeaponKey()` in `setupGame`
and `spawnDuoPartner` (Sabers Only: both sides and partners carry the saber, no
sidearm, no swap), `featuredDamageMult()` in `Character.updateHealth`,
`featuredFireMult()` in `ammoBoostedCooldown`, `featuredSpeedMult()` on the
player's and the AI's move speed, `featuredHpMult()` through
`applyFeaturedToEntity` on every entity after the duo partners are stood up, and
`featuredHazardConfig()` wrapping `baseHazardConfig()` (the Hazard Storm runs
even with hazards off in Settings) — and all of them answer "no change" while
`halloweenRun` is set. `endGame` multiplies the series credits by
`FEATURED_PAYOUT` and adds `FEATURED_DAILY_BONUS` once a day (`featuredState.bonusDay`,
save key `galacticDuelFeatured`, read by `loadFeaturedState` at boot). The HUD
chip `#hudFeatured` lives inside `#hud` so it comes and goes with it; the pick
screens carry `#featuredBannerMain` / `#featuredBannerOpp`. Adding a rule is one
row in `FEATURED_RULES`; a rule may combine any of `weapon`, `hp`, `damage`,
`speed`, `fireRate`, `hazards`.

**Starfight lives in its own file.** `starfight.js` (`window.Starfight`) is a
self-contained ship-versus-ship mode with its own overlay (`#starfightOverlay`,
built by the module, z-index 2400: over the Shop, under the confirm box),
canvas, loop, controls, ships, aces and save (`galacticDuelStarfight`, a
`saveVersioned` envelope, so save export carries it). It reaches the game only
through the `STARFIGHT BRIDGE` bootStep in `game.js` (credits, sounds, music,
announcements, key bindings, the Shop, and who the Doom Event has left on the
roster). The splash's `#btnStarfight` tile
(full width, above the Halloween Event) opens its hangar: pick a ship, pick an
opponent off that ship's ladder, fly for credits. Two ladders (`LADDERS`): the
Star Wars ships and the Milano fly five aces in space; the Helicarrier 62 flies
Loki's Hover Ship, Doom's Base and Galactus in the atmosphere of Earth-616 (a
`sky` field: clouds, no rocks). **Once the Doom Event is finished** the Goblin
Glider flies in Loki's place and the jets call War Machine and Captain Marvel
instead of Iron Man: see the 13 Nov section on the Doom Event in Starfight.
`renderShopItems` asks
`Starfight.renderShopSection` for the Starfight rows: ships by group, and five
upgrade lines of three tiers that every ship shares. Ships, aces, pay and
upgrades are the `SHIPS`, `ENEMIES`/`LADDERS` and `UPGRADES` tables at the top
of the file; an ace's `special` (cloak, seismic, illusion, salvo, beam) is its
one trick, handled in `controlAI`. The Helicarrier 62's `squadron` is its last
stand (THE SQUADRON): brought to 100 hull it launches ten S.H.I.E.L.D. jets, once a
fight, and they call in a random Iron Man mark (`IRON_MARKS`) at launch and every
60s while a jet flies. Allies live in `F.allies` and in `F.ships` (side `player`,
`ally: true`), fly with `controlAI`, and the enemy picks between you and them in
`enemyTarget`. While it is open a capture-phase key
listener keeps game keys from reaching the menus underneath, and the pad's
Back calls `Starfight.back('pad')`. Locally `Starfight._test()` exposes its
state for headless probes. `make-zip.ps1` ships it. (The VR Flight Test that
used to unlock it was deleted at the owner's request, not vaulted.)

**The Season 3 End Event is a run, and its result is one flag.** Since Update
4.0 (14 Nov 2026) the splash's Doom Event tile opens a warning card
(`#endEventWarning`) for players, and the dev menu's Execute End Event opens
the same one; Continue
calls `startEndEventRun()`, and the run walks `END_EVENT_STORY` (cutscene, pick
card, fight, QTE, finish) one step at a time (`runEndEventStep`). `endEventRun`
is declared beside `bootStep` because the arena scale, the featured rule, the
clock, hazards, drops, achievements and the music all ask it, the way they ask
`halloweenRun`. Each fight is `setupGame()` and then `setupEndEventFight(n)`
rebuilding `entities` from a row of `END_EVENT_FIGHTS` (enemies, `hpMult` and
`dmgMult` on top of the difficulty's, rank-and-file `wave`, and the special
rules: the siege's gate, Loki's escape, the transformed pair, the finale). A
fighter can carry `eventMinHp` (a floor; `onEndEventFloor` runs once on
reaching it), `eventFloorRole`, `eventNoWin` (not part of the win),
`eventPassive`, `eventPost` (fights on a leash) and `eventRetreatTo`. Deaths are
run state (`run.team[i].dead`), never `halloweenFallen`; a lost fight restarts
the whole run from the first cutscene, and quitting from the pause menu leaves
it (`leaveEndEvent`). Fight 7 is won only by `live.finaleWon`, set when Doom
snaps away from the Ghostbusters' beam (`END_EVENT_GB`, live inside the fight).
The save changes once, after the last card: `applyEndEventSave()` snapshots into
`galacticDuelEndEventSnapshot`, sets `gameUnlocks.seasonThreeEnded`, makes Lord
Trick free, clears `halloweenFallen` and pays `END_EVENT_REWARD`. Everything
that flag changes is in the vault index (VAULTED: SEASON 3): `retiredBy:
'seasonThreeEnded'` on the fallen, `arrivesWith` on Doom and the Ghostbusters,
`marvelSeason()` swapping to `MARVEL_SEASON_AFTER_END`, `GHOSTBUSTERS_SEASON` in
the Halloween toggle's place, and `applySeasonThreeState()` moving Lord Trick
and the Twisted Giant into Doom's column. Undo End Event (`undoEndEvent`)
restores the snapshot and takes the reward back. Complete End Event, beside
Execute, skips the run: after a confirm it calls `finishEndEvent()`, the same
call as the last card, so the save is identical to playing it through.

**The End Event's later story (2026-11-01, the owner's asks).** Thanos kills
Groot at the start of the 'snap' scene (`endEventPrepareSnap`, `killedBy:
'thanos'`), and the five snapped are drawn from the rest as before. A new
'aftermath' scene follows (`endEventPrepareAftermath`): Doom's Nullifier takes
Cody and Fox (`killedBy: 'nullifier'`), then Rocket takes a twig from Groot's
body and pockets it, and Gamora walks in. Fight 7 fields only the survivors
(`END_EVENT_SURVIVOR_IDS`: Iron Man, Spider-Man, Cap, Star-Lord, Hawkeye,
Rocket, Gamora), and `endEventRocketFury` gives Rocket `END_EVENT_AVENGER_FURY`
(more damage, faster shots, a little faster, the berserker profile, an ember
glow). After the last card a 'replant' scene shows Groot growing in a pot, and
after that 'goose' (11 Nov 2026) hands over the first sidekick.
Gamora and Drax are Marvel heroes (free with the toggle); Gamora survives, Drax
can fall and is retired by the flag. Groot, Rocket and Gamora stay on the roster.
`applyEndEventSave` also puts Cody and Fox in `endEventFallen` (key
`galacticDuelEndEventFallen`; greyed buttons and Shop rows like Halloween's
fallen, `renderEndEventReviveItems`, same prices) and resets Groot to level 1 on
a new order. The snapshot keeps `endEventFallen` and Groot's claims and order,
so Undo puts both back. A save that finished the event before this has none of
it; Undo and run it again.

`end-event.js` (`window.EndEvent`) draws every cutscene and the QTE on its own
stage (`#endEventStage`, z-index 2450) in a 1600x900 virtual frame: `play(id,
data, onDone)` for a scene in `SCENES`, `qte(onWin)` for the fight for the
controls. The cast are the game's own SpriteKit fighters drawn through
`cast()`, lit from `LIGHT` with a rim, a size up (`CAST_SCALE`), and taken from
a sprite cache when a frame draws a crowd. Scene time is frame time capped per
frame, so a slow frame slows a scene rather than skipping a line. Esc, the
pad's Back and the Skip button skip a cutscene; the QTE cannot be skipped. Its
prompts are the player's own bindings through `keyLabel`, the pad's face
buttons with a pad in use, or a big button on touch. `EndEvent.status()` and
`seek(sec, hold)` exist for headless tests; `status().run.live.nullifierOnYou`
is how far along a Nullifier charge aimed at the player is, so a test player
can roll on the tell the way a person would. Test Fight 7 with a player who
dodges: Doom aims at the player first, so one who never rolls is knocked out
every shot and the seven can go in about 8 seconds.

**The cutscene polish (2026-11-01, the owner's ask: "refine the cutscenes,
make sure players know what's going on").** Every scene, the QTE and the Snap
intro were reworked for clarity and pacing, the story unchanged: subtitles at
about 15 characters a second (long lines split in two), a few short narrator
captions and plain-voice lines where a beat was unclear (Thanos says why he
helps Doom, the landing names Asgard, the QTE says what to press), name
plates over the villains in `gearup`, the heroes' holograms in `signal`, Cody
and Fox in `aftermath` and the snapped in `snap`, and positions carried across
cuts (Groot's body: `GROOT_DOWN`; the cut-down: `SNAP_BODIES`). Scenes run
about 17% longer in all (176 s to 205 s), all skippable. The stage itself:
the view covers the stage only up to `VIEW_MAX_ZOOM` past fitting it and
always shows `VIEW_SIDE_SPARE` virtual px past each side on a wide stage, so a
narrow or short pane no longer crops the cast (anything parked out of shot
sits at least that far past the frame's edge); the bars slide in once per
stage opening (`S.openedAt`), not at every cut; a subtitle, banner or card
fades out fully before the next fades in (`showUi`); a line with no speaker is
narration (`.is-narration`, italic); a card sits at the top when the scene
has subtitles (`data-place`) and splits its title at sentence ends; under
reduced motion `fade()` caps a frame's coloured washes at `REDUCED_FLASH`.
Scene-specific helpers carry a scene prefix (`as*`, `gu*`, `snap*`,
`SIGNAL_*`, `PORTAL_*`, `ESCAPE_*`, `endShot*`) so they never collide. In
game.js, `playEndEventMusic` crossfades between the event's own tracks
(`END_EVENT_FADE_MS`) instead of cutting.
A second pass the same day: the survivors keep their Snap spots into
`aftermath` (`SNAP_STANDING`); a Snap with many cut down splits its caption
into groups of four (`snapTimes`, `T.caps`) and stretches to fit; the Snap's
and aftermath's banners sit on the left (`place: 'left'`, clear of the parked
Doomship); short-wide panes no longer show the castle wall or Asgard's pillars
ending; the openings of doomship and escape fade in from black; a wash meant as
colour (the portal's blue, the doomship haze) passes `fade(..., wash)` and is
not capped under reduced motion; Doom wears a solid gold Gauntlet in
`sacrifice`'s base shot; the QTE bar's end labels sit on dark pills and the bar
fades in with the picture. In game.js, fight 7's card says to dodge the
Nullifier when it glows; Rocket's FOR GROOT goes up with the card, or after a
TAKE OVER has gone (the banner holds two, and a third box pushes the oldest
off), and only while Rocket is up; the Ghostbusters' finish is slower
(`END_EVENT_GB` swingMs 2400, endAfter 2800) so the Gauntlet reaches Doom
before he snaps away and THE GAUNTLET and SNAP can be read, with no RETREAT
boxes once the Ghostbusters are on. In the Snap, Cody and Fox stand at the
right end of the back row, so they run out in front in `aftermath`.

**The Ultimate Nullifier** (`WEAPON_LIBRARY.nullifier`, Doctor Doom's) works
the same in every fight: a direct hit kills (`nullifierStrike`), the 120px
splash drops everyone else to 1 HP and never kills, and only the dodge's
i-frames beat it (`unblockable`). Each shot is preceded by a
`NULLIFIER_CHARGE_MS` glow inside the cooldown, which is the player's dodge
cooldown. An AI fighter it is aimed at reads that tell and rolls
`NULLIFIER_AI_READS_TELL` of the time.

### The Ghostbusters season

`GHOSTBUSTERS_SEASON` (after the End Event) is Winston, Egon, Ray, Peter and
Melody against Slimer, Muncher, Stay Puft, Gozer and Garraka, all in
`characters.secret` with `arrivesWith: 'seasonThreeEnded'`. Gozer's terror
dogs, the Keymaster and the Gatekeeper, are in `characters.unplayable`.

**The proton stream** (`WEAPON_LIBRARY.protonstream`, `stream: true`; THE
PROTON STREAM block before `getClosestEnemy`) is not a projectile.
`fireProjectile`, `fireSpreadProjectiles` and the AI's fire branch hand it to
`fireProtonStream`, which hits at once: there is no bullet, so there is no
travel time, no range limit and no hit sound (`quiet: true` on the damage, and
on the shield block). `protonAim` marches the line out to the arena edge, the
first cover or a barrier. Cover stops the stream and takes 60% of its damage
(`damageCover`, shared with bullets). `protonLockFor` decides who it catches.
A target within `PROTON_LOCK_PX` of the line (plus their body) is caught, and
stays caught out to `PROTON_HOLD_PX` while they try to slip out, as long as
there is a line of fire. Two Ghostbusters within `PROTON_TEAMUP_PX` of each
other cross streams (`protonTeamedUp`), which gives double damage and a stream
twice as wide. `drawProtonStreams` re-aims every live stream each frame and
draws eight `PROTON_STRANDS`. A pack fires for `PROTON_FIRE_MS` (5 s) and
then vents for `PROTON_VENT_MS` (2 s). `tickProtonHeat` keeps `protonHeat`,
which fills while the stream is on screen and cools at the vent's rate when
it is not, so tapping the trigger does not reset it. `canFireWeapon` refuses
a venting pack. The HUD shows `PACK: 3.2s` or `VENTING...`, and
`drawProtonHeat` draws the arc and the steam on the fighter. Its knockback is
`knockback: 0.3` on the config (applyStatusAndDamage reads a weapon's own
`knockback` before the usual 4 / 10); at eight ticks a second the usual 4
shoved a caught fighter across the arena. Each strand has its own amplitude, wavelength,
drift and colour, so they never move in unison; caught, the strands bend onto
the target. The sound is `ProtonPack.mp3` as a sustained loop:
`pulseProtonPack` keeps it alive for `PROTON_SUSTAIN_MS` after the last shot,
and `updateProtonPackLoop` fades it, the same as force lightning.

**Its numbers** (retuned 2026-10-28, the owner: "way too op"): 2.5 a tick every
120 ms, about 21 a second, was 7 (~58). The catch is `PROTON_LOCK_PX` 22 and
the hold `PROTON_HOLD_PX` 60 (were 46 / 120, wide enough that AI aim error never
mattered and a strafing target never got out). A live stream slows its holder to
`PROTON_MOVE_SCALE` (0.6; `protonMoveScale`, in both the player's and the AI's
walk). Infinite range, the lock-on, the 2x team-up and 5 s / 2 s are the
owner's own asks and stay. Measured with a strafing, auto-aiming player on
Normal: before, AI Winston killed Han in 2 s (~52 a second, AI Boba Fett does
5-14) and a player Winston beat Maul in 4 s untouched; after, AI Winston lands
7-13 a second on Han, and Maul and Vader beat a player Winston.

**Muncher** carries the `minigun` (the owner's ask, 2026-10-28) on the
`turret` profile like the other minigunners; his `muncherbite` stays in the
table, unused. **Garraka's Death Chill** (`deathchill`, `draw: 'chill'`, a big
frost cloud) lands for 12 and then chills: `chillMs` 2000 on the weapon makes
`applyChill` set `chilledUntil`, and `tickChill` (beside `tickBurn` and
`tickPoison`, ahead of the canAct gate) takes `CHILL_TICK_DAMAGE` 5 every
`CHILL_TICK_MS` 400, refreshed by each blast, never stacked. One blast in four
freezes (`freezeChance` 0.25, `freezeMs` 900, with the freeze's own immunity
window). `hitPad` 10 widens the bullet hit test for a blast that size (the one
line in the bullet loop that reads it). `drawChilled` puts a frost ring on a
chilled fighter.

**Brass plating** is a one-off Shop row ('GHOSTBUSTERS GEAR', shown once Season
3 has ended). It costs `PROTON_BRASS_COST` and multiplies the player's side's
streams by `PROTON_BRASS_MULT`. The flag is `protonPackBrass` in the *settings*
save, not `gameUnlocks`, because validate reads every `gameUnlocks` key as a
character flag. The sprite paints a brass pack (`o.brass`).

**Gozer's summon** (`GOZER_SUMMON`, `performGozerSummon`): Interact (E) calls
the two dogs once a round through `spawnSummonedUnit`, at `speedMult: 2`. The
AI Gozer calls them from `updateGozerSummonAI` on the Halloween summon clock.
**Slime** (`slimeMs` on Slimer's `slimeglob`) sets `slimedUntil`, which
`slimeMoveScale` turns into `SLIME_MOVE_SCALE` movement for player and AI;
`drawSlimed` draws it.

**The Ghostbusters Music switch** (Settings, under Marvel Music, after the End Event;
`ghostbustersSoundtrackEnabled`, saved with the settings) plays the theme
wherever the ordinary music would: the menus, every arena (Mustafar's, the
Death Star's and Mos Eisley's own tracks included) and Starfight. It is one
`<audio>`, `ghostbustersMusic`, shared with the End Event's portal scenes
(`endEventTracks.ghostbusters`), so the song runs on from the menu into a fight
instead of restarting at each screen. The Halloween event and the End Event
keep their own tracks (their branches come first in `playBattleMusic`). It and
Marvel Music are one or the other: either setter turns the other off.
`musicScreen` remembers which of the three play functions last ran, so a switch
flipped mid-screen re-asks that one (`replayScreenMusic`). The button shows
only once Season 3 has ended (the owner's ask), and the music reads
`ghostbustersMusicOn()` (the switch AND `gameUnlocks.seasonThreeEnded`), never
the flag alone, so Undo End Event hides the button and stops the theme while the
saved preference waits for the next clear. `syncGhostbustersMusic`, called from
`applySeasonThreeState` (boot and both flag changes), shows or hides the button
and swaps the track. At boot it runs after `tryStartMusic` has already tried the
menu track (the unlocks load later), so it gives the swapped-in track the same
blocked-autoplay handling; without that, a refused autoplay left the game
silent after the first click.

**In sprite-kit.js** the season adds two bodies. `ghost` floats: a see-through
glowing ball with a tail for feet. `dog` goes on all fours, with its head out
front and no arms. There are new helmets (slimer, muncher, melody, gozer,
sailor, dog; `paintGhostbustersHead`) and a `bite` family (`paintBite`, its jaw
opens on the swing). `kit.pale` lifts the colour ramp's lightness cap, so Stay
Puft reads white.

**The dev menu** is hidden on itch.io (`isDevMenuHost`). Its grants and switches
are one scrolling list (`#devScrollList`; Hawkeye's Blast Arrows joined it on 14 Nov
2026), the three sliders sit under it, and the three tools (Validate Roster Data, FPS
Meter, Strict Errors) are one row of three (`.dev-tool-grid`). It carries grant
buttons, a Groot level slider, a strict-errors toggle, a Snap replay, and
the End Event buttons: Execute and Complete side by side (`#devEndEventPair`)
until the event is over, then Undo alone (`refreshEndEventDevButtons`). The
Iron Man Mark slider hides once Season 3 has ended (Stark's board is vaulted);
the Groot Level slider stays, because Groot starts over after the event.

**The End Event has a dev menu of its own** (2026-11-01, the owner's ask): while
a run is on, wherever the dev menu shows, a DEV button top left (`#eeDevToggle`,
z-index 2700, over the cutscene stage and the event's cards) opens `#eeDevPanel`
(THE DEV SKIP PANEL in game.js). Skip ends the part on screen and starts the next
(a fight in progress counts as won, keeping its falls; the QTE counts as won;
skipping 'goose', the last scene since 11 Nov 2026, finishes the event and writes
the save). The list jumps to any
part of `END_EVENT_STORY`: forward, the parts between are passed
(`endEventDevPass`: fights logged as won with `skipped: true` and nobody falling,
the Snap and the aftermath run their prepare functions); back, the run is put back
from the copy `runEndEventStep` keeps as each part starts (`run.devAt`,
`endEventDevRecord`). `endEventDevStopCurrent` takes the part on screen down
without its ending running (cutscene `onDone`, QTE win, results card, pause menu,
first-fight card).

---

### The 2026-11-03 batch (the owner's picks from the "what it needs" list)

**The AI uses its specials** (THE AI'S SPECIALS, before `drawInfinitySnapCharge`).
`updateSpecialsAI(mainEnemy)` runs from `updateShapelessTransform()` beside the
other AI halves and calls the same start functions the player's keys call:
Unibeam, Web Grenade, Flame Blast, God Blast, Zero Shock, Shapeshift, Hulk Smash,
Clobberin', the Snap, Eternity's call and Ant-Man's forms. It rolls
`AI_SPECIAL_CHANCE[difficulty]` every `AI_SPECIAL_CHECK_MS`, waits
`AI_SPECIAL_OPENING_MS` into a round, and skips while stunned, choked or rolling.
The ranged ones aim through `specialAim(e)` (the player's aim for the player, the
nearest enemy with the difficulty's aim error for the AI); `fireSpecial` and Zero
Shock used to read `resolvePlayerAim` directly, which for an AI meant the mouse.
**The AI's Snap has a tell:** `beginSnapWindup` raises the Gauntlet for
`SNAP_AI_TELL_MS` (banner + gold ring, `drawSnapWindup`), anyone who rolls in that
window is passed to `performInfinitySnap(e, rolledClear)` and spared, and a stun
in the window breaks it (`SNAP_AI_BROKEN_MS`). The player's Snap is unchanged. An
AI Eternity's fighter comes up through `spawnSummonedUnit` on her side, carries
`eternityCaller`, and flees when she falls (`releaseEternityCalls`). Loki never
copies an ant or Carbonite Han (`findShapeshiftTarget`). A duo's partners press
Interact too since 10 Nov 2026 (`usesSpecials`, in the duo paragraph above). End
Event villains and allies, backup fighters and summons still never do.

**Series summary.** `seriesRoundLog` gets a row per duel round in `endGame`;
`renderSeriesSummary()` fills `#seriesSummary` on the results screen once the
series is decided; `setupGame` hides it every round (the box is shared with the
events). Emptied wherever `playerWins` is reset. `.message-box` now scrolls when
it is taller than the screen.

**Mastery rewards are real.** `MASTERY_REWARDS` is one look per level 2-8 with a
key; `masteryHas(e, key)` is what the draw sites ask. `setupGame` stamps
`mainPlayer.masteryLevel` (duels only). Shot glow / bigger glow: a halo at the top
of `Projectile.draw`. Longer / lingering blade trail: `addSaberTrailPoint` life.
Star and gold name: the name plate in `Character.draw`. Win confetti in their
colour: `endGame` (`spawnVictoryConfetti` takes a colour list now).
`recordMatchStats` announces a level-up with the new look.

**Quitting a duel is a loss.** Pause > Quit asks first (`showConfirm`), then
`quitDuelCountsAsLoss()` writes the L to the history (ending the streak), ends
Vader's run and takes the equipped sprite. No XP and no contract progress. The
events keep their own Quit (`leaveBattleFromPause` is the shared exit).
`showConfirm`'s Enter now presses the focused button and ignores auto-repeat, and
its Escape/Enter no longer reach the game's window key handler.

**Small ones.** Playable Jabba loses only once all six guards have come and gone
(his guards are no longer flagged as clones). The difficulty is saved with the
settings (`difficulty`). The pause menu has Music and SFX sliders
(`pauseMusicSlider` / `pauseSfxSlider`, kept in step by `syncVolumeSliders`).

### The 2026-11-03 full check (fixes from a read of everything that ships)

- Fullscreen button: `holdEscToLeaveFullscreen()` locks Esc with the Keyboard Lock API (Chrome/Edge, top-level page only, so not inside itch.io's frame). A tap pauses, a hold leaves, like F11. Where the lock is unavailable, leaving fullscreen other than by the button pauses a running fight. The battle Esc ignores auto-repeat.
- `isSnapBoss` reads the roster's health (Hard/Legend/Heavyweights scaled half the roster into "bosses").
- `featuredSpawnKit()` + `applyFeaturedToEntity()` in `spawnSummonedUnit` and `spawnBackupAlly`; `ironMongerTransform` keeps the saber under Sabers Only and takes `quiet` (End Event fight 4 starts transformed with no banners).
- Babu's Sith C-3PO intercept only on a fresh one-on-one. `carrySpriteCalls()` in all three take-overs; the Fury/Kamino sprites skip the End Event.
- Countdown waits while paused. Confirm boxes: key listener on window capture (Dossier's Esc no longer closes under it), danger boxes start on Cancel, Enter only answers from the box's own buttons, pad Start ignored while one is open.
- Phone: a tap's pretend mousedown no longer switches off auto-aim. Clock and Featured tag above the stacked HUD cards under 700 px.
- `isVillainSide()` for contracts and Villain Slayer (Jedi Hunter still uses VILLAIN_ID_SET on purpose). New-arena daily leaves the pool once every arena is played. Dossier pill skips vaulted boards and counts Groot.
- Smaller: lava roll no longer burns, electrostaff trails, staff/Mastery texts say which weapons show them, Next Round clears confetti, Ant-Man touch button, F+4 test switch dev-only, Shop says which season button shows a bought Marvel fighter, bios (Thing, Groot, Cousin Crew), Scavenger board vaulted until it has a bounty, Armory/Kamino backdrop refresh tiles, Controls checkbox hidden outside the coach card, Credits panel scrolls.
- Starfight: Tab stays in the hangar, resume doesn't boost, no smoke pile-up while paused. End Event: one skip per Esc press.

### Signature moves (2026-11-03, item 2 of the "what it needs" list)

Ten famous fighters who used to fight like the plain blaster/saber crowd each have a move. One block, `SIGNATURE MOVES`, just above THE AI'S SPECIALS: `SIGNATURE_MOVES` (id -> name, interact, cooldown, colour), `useSignatureMove()`, `aiSignatureMove()` (called at the end of `updateSpecialsAI`'s chain), `updateSignatureMoves()` (per frame, after `updateAntMan()`), the draws, and `resetSignatureMoves()` in `setupGame`. Leads and duo partners (`signatureOf()` asks `usesSpecials(e)` since v150), like every special. Five more fighters ride the same table since v154: see the Fantastic Four section near the end.

- On Interact: Luke's Crait Projection (an `Object.create(luke)` stand-in that `projectionTargetFor()` hands to the AI's target and to auto-aim; shots pass through it), Yoda's Absorb (`absorbSignatureShot()` in the bullet hit loop and in Unlimited Power; the store comes out on his next landed swing via `signatureSwingBonus()` in `applyStatusAndDamage`), the Emperor's Unlimited Power (lightning that stuns, then jumps once), Chewbacca's grab-throw (only while raging), Boba's Wrist Rocket (drawn as a rocket with a smoke trail, `draw: 'rocket'`; it explodes on a fighter, and `burstOnStop` makes it go off on cover, a barrier or at the end of its range too), Ahsoka's spinning dash (a held 10 px/tick dash, since a one-off shove dies inside KNOCKBACK_DECAY), Mace's Vaapad (`isVaapad()` in the deflector list and `tryDeflect()`: any bolt, any side). `tryDeflect()` reads its own `noDeflectUntil`, not `noCollideUntil`: a bolt that had just passed through another bolt (350 ms of noCollideUntil) used to fly through any guard (fixed 2026-11-06) and Kylo's Force Freeze (`holdsSignatureBolt()` at the top of the bullet filter; `Projectile.step` skips a `kyloHeld` bolt; holds the nearest enemy with `applyFreeze`).
- Passive: Han's first blaster shot after two seconds of not shooting is double damage and faster (`hanShootsFirst()` in the Projectile constructor, one bolt per pause), Chewbacca under 40% fires faster (`signatureFireScale()` on both `effectiveCooldown` lines), R2-D2's roll leaves oil that slows enemies through `slimeMoveScale()`, and Boba's roll is a jetpack flight (2026-11-06, the owner expected him to fly): `JETPACK`, i-frames for the airborne part, `updateSignatureMoves()` flies him, `checkEntityCoverCollision()` lets him over cover, and Character.draw lifts his sprite by `signatureLift()` with `drawJetpackUnder()` (shadow and jets) below. Both from `onSignatureDodge()` in `startDodge`. Ahsoka carries two blades (`twinBlade` set on her own weapon copy in the Character constructor; sprite-kit v23 also reads `weaponConfig.twinBlade` for the two hilts).
- Bios say what each does, and the controls card's Interact line mentions them.

### Namor and the Winter Soldier playable (2026-11-06, the owner's ask)

Both records moved from `characters.unplayable` to `characters.secret` with `marvel: true`, and both ids are in `MARVEL_SEASON.villains`. They keep `retiredBy: 'seasonThreeEnded'` (they still go with the season). Namor is free with the toggle. The Winter Soldier has `secretUnlock: 'winterSoldier'`, won by beating Bucky as Red Skull (`unlockWinterSoldier()`, called at the round win beside Charred Anakin, never inside the End Event). The same flag is in Bucky's `retiredBy` array, so he leaves the heroes' column as the Winter Soldier joins the villains'. Unlock All Secrets sets it too (like Geno, it retires someone).

The End Event reads the flag once per run (`endEventBuckyTurned()` into `run.buckyTurned`): Bucky is already the Winter Soldier, so 'gearup' gets `{ buckyTurned: true }` and has no turning. He walks through the portal at Red Skull's back, already turned, Red Skull presents him in one line of his own, and the scene runs 17.8 s instead of 18.6 (setup sets `SCENES.gearup.dur`, as the Snap does). The team and fight 1 are the same either way: he fights beside Red Skull at Asgard. (A first build, the same day, put Bucky on the heroes' team instead; the owner meant this.) Without the flag nothing changed.

### Knockout moment, hit-stop, more Featured rules and contracts (2026-11-06, items 8-10 of the "what it needs" list)

- **Knockout moment (#9):** THE KNOCKOUT MOMENT, where the unused kill camera was. `knockoutHolds(won, fallback)` is asked at both of the gameLoop's endings (the player down, every enemy down) and holds the ending back for `KO_MOMENT.ms` of real time: slow motion, `applyKillCamera()` (in draw, inside the shake) easing in on `lastKnockoutAt` (set in the Character death code for every enemy) and `drawKnockoutBanner()` ("K.O.", gold or red). The first knockout wins: a second ending waits for it. The winner gets `invulnUntil` for it and the round clock stands still. Skipped in the End Event and when `effectsEnabled()` is false. `resetKnockoutMoment()` in setupGame.
- **Hit-stop and rumble (#10):** HIT-STOP AND RUMBLE, after it. `hitImpactFeedback()` from applyStatusAndDamage (only hits the player deals or takes), plus the bolt-clash block (two blades, one the player's) and `tryDeflect()` (the player's parry). `triggerHitStop(ms)` sets `hitStopUntil` (wall clock, `HIT_STOP.gapMs` apart); the gameLoop scales dt by `HIT_STOP.scale` while it holds. `rumblePad()` only plays on a controller the player is using (`padLastUsedAt > lastKeyboardUseAt`).
- **Featured rules and contracts (#8):** five rules appended to FEATURED_RULES (Blasters Only, Giants, Marksmen, Vampires, Power-Up Rush) with three new knobs: `size` (applyFeaturedToEntity), `lifesteal` (featuredLifesteal after `updateHealth` in applyStatusAndDamage) and `pickups` (the pickup clock). Appended, so the old five keep their place in the day walk. Nine contracts appended to CONTRACT_POOL; the fields they read (`featured`, `duo`, `hpLeftPct`, `seconds`, `playerIsVillain`) are in `roundCtx`.

### Pay, Star Wars villains, outfits and new achievements (2026-11-06, items 16, 13, 18 and 17 of the "what it needs" list)

- **Pay (#16):** PAY, beside `awardCredits`. In a duel (endGame, so never the Halloween or End Event rounds) every round won pays `ROUND_PAY[currentDifficulty]` and a round lost with `mainEnemy` under `CLOSE_LOSS_HP` of their health pays `CLOSE_LOSS_PAY` (`roundPayFor()`), each with a small CREDITS line; the round that wins the series adds its pay to the series credits instead. Every achievement pays `achievementPay(a)`: its own `creditsReward` (Krk! keeps 250) or `ACHIEVEMENT_PAY`, said on the achievement's own banner (`showAchievementToast(a, immediate, gained)`), not a second box. The Achievements list shows the pay on locked rows.
- **Star Wars villains (#13, Star Wars only at the owner's word):** Baylan Skoll (`baylan`), Shin Hati (`shinhati`), Mother Talzin (`talzin`), the Seventh Sister (`seventhsister`) and Pre Vizsla (`previzsla`) in `characters.villains`, free. Their own `speedMult` and `tacticalProfile` where it matters, and a KIT_PRESETS entry each in sprite-kit.js. Talzin's lightning is green through `ROSTER_WEAPON_TWEAKS` (laid over the fighter's own weapon copy in the Character constructor).
- **Outfits (#18):** OUTFITS, after the Brass Pack in the Shop code: ten looks for big Star Wars names (colour, sometimes blade colour, sometimes a `kit` change laid over `SpriteKit.kitFor`). Bought in their own Shop section (`renderOutfitShopItems`, with a SpriteKit picture), then Wear / Take Off. Saved under `galacticDuelOutfits` ({ owned, worn }). `applyOutfit(mainPlayer, id)` in setupGame, beside the Mastery level: your fighter in a duel only. Not in `shopItems` (validate holds those to unlocking a fighter). Only on sale for fighters you have.
- **Achievements (#17, everything after Star Wars at the owner's pick):** marvelWins (5 round wins as a Marvel fighter, counter `_marvelWinCount`), snapDust (performInfinitySnap, the player's Thanos dusts someone), duoSeries and featuredSeries (the series-win branch), halloweenClear (the last Halloween round), crossStreams (fireProtonStream with a team-up and a lock), galactusDown (starfight.js `recordResult` calls the new `api.won(id)`), endEventDone (finishEndEvent, after leaveEndEvent, since `tryUnlockAchievement` does nothing while `endEventRun` is set; it is noted in the End Event snapshot as `achievement`, so Undo End Event takes it and its pay back). `tryUnlockAchievement` now returns the credits it paid, or null when it unlocked nothing.

### One Halloween run, the Doom Event tile, sound after the first click (2026-11-06, the owner's ask)

- **Sound:** Chrome logged "The AudioContext was not allowed to start" because the SFX context was made at load and `tryStartMusic()` resumed it at boot. Now `sfxCtx`/`sfxMaster` are made by `ensureSfxContext()` only once `navigator.userActivation.hasBeenActive` (`sfxGestureSeen()`), and `resumeSfxContext()` asks the same. Sounds still decode at load through an OfflineAudioContext (`sfxDecodeCtx`); a sound asked for before the first gesture is skipped. `applySfxVolume()` copes with no context yet.
- **One Halloween run:** `halloweenPlayed` (saved with the settings) is set when a run starts. From then on the Halloween tile is hidden, Try Again / Run It Again never show, and leaving a run part-way (the pause menu or Quit the Event between rounds) asks first (`confirmLeaveHalloweenRun`). The disclaimer card says so. Dev menu: "Halloween Event: allow another run" clears it. Saves from before this change have no record of a run, so they get one more.
- **Doom Event tile (as it was until Update 4.0: the tile starts the event now and the trailer is vaulted, see the 14 Nov 2026 section near the end):** `#btnDoomEvent` replaces the Halloween tile when `halloweenPlayed` and the End Event is not over (`refreshHalloweenTile`). It was greyed dark green and played the trailer in `#trailerOverlay`. There are two copies of the Season 3 End Event Trailer v2, added as `<source>`s on the first open only. Since 10 Nov 2026 (item 16 of that day's review) `videos/doom-event-trailer.mp4` (H.264, 1080p60, CRF 27) is first, which is what Chrome and every player's browser plays, and `videos/doom-event-trailer.webm` (VP9/Opus) is second, for VS Code's integrated browser, which has no H.264. The `.webm` stays in the game folder and out of the zip (`$skipInZip` in make-zip.ps1, 23.6 MB off the download): do not delete it. `#trailerError` shows if neither plays, which in an upload means a browser with no H.264. The music pauses while it plays and `tryStartMusic()` stays out while it is open (`doomTrailerIsOpen()`). Escape, Close, a click outside, or the end of the video closes it. make-zip.ps1 packs `videos/` without the `.webm`.
- **The trailer is a teaser (2026-11-06, the owner: "make sure it doesnt give away too much"):** the files in `videos/` are a 1:32 cut that stops before anything the event reveals. It has the setup, the hero/villain montage, NOT EVERYONE COMES BACK., and the Ghostbusters walking in to their theme. It ends on GALACTIC LEGENDS / SEASON 3 · THE DOOM EVENT / COMING SOON. It leaves out the Snap, who dies, the hold, the QTE, Iron Man's sacrifice and Groot. Its sources carry `?v=2`; bump that when the files are replaced. The tools that made it are in the project files (tools/trailer/, `EDL=edl_teaser`). The full spoiler cut stays out of the game.
- **Trailer window input:** `trailerOverlay` is in `UI_LAYER_IDS`, so a pad drives its Close button, not the splash behind it, and B closes it (`navBack`). In `trailerKeydown`, Space plays/pauses wherever focus is (Close has focus on open, and Space used to press it), and Tab stays between Close and the video.

### The event is called the Doom Event (2026-11-06, the owner: "change any "end event" to "doom event"")

Everything a player or the dev menu shows says Doom Event: the warning and pick cards, the dev buttons (Execute / Complete / Undo Doom Event) and the cutscene dev panel. It also covers the confirms and announcements, the fallen-fighter tooltip and roster tag, the achievement description, the cutscene cards in end-event.js and the Ghostbusters Music tooltip. Code names, element ids, CSS classes, save keys and file names stay `endEvent*` / `end-event.js`, so saves and the tests still work. Comments still say End Event, which is the same event. New text should say Doom Event.

### The 7 Nov fixes (2026-11-07, items 1-4, 6-17 and 32 of the 7 Nov "what it needs" list, game.js v142, styles v49)

- **Results card and held keys (#1):** RESULTS CARD IGNORES A HELD FIRE KEY, after the window key handlers. While `messageOverlay` is up, a key that went down before it opened does nothing on it (repeats and release both `preventDefault`), no key repeat presses anything, and for `RESULTS_GRACE_MS` (450) nothing presses its buttons (a capture-phase click guard on the overlay catches the pad's `navActivate` too). Only default actions are cancelled, so `keys[]` still sees every keyup. The open time comes from a MutationObserver on the overlay's style, so all three places that open it are covered.
- **Phone HUD (#2):** PHONE HUD in styles.css, after the 700px block (it must stay after it). Under 700px wide or 500px tall the cards are small see-through corner cards with the clock between them, and `#announcementBanner` drops to 90px so it lands under them.
- **Phone rows (#3):** under 460px `.diff-row` and `.creator-tabs` tighten and wrap.
- **Esc (#4):** `ESC_CLOSES_LIKE_PAD_B` (Shop, Armory, Kamino, Achievements & Credits, Sprites) closes the top layer through `navBack()`, the pad's B, in the main window keydown. Sprites opens over Settings and leaves it open, so the Settings Escape handler closes Sprites first when it is up.
- **Contracts at midnight (#6):** `payLeftoverContracts()` runs first in `rollContractsIfNewDay()`: finished, unclaimed contracts are paid (`awardCredits`) before the list is replaced, with a banner and a line under Daily for the rest of the day (`contractCarryLine`). `whenLoadingScreenGone(fn)` (beside `showAnnouncement`) holds a boot-time banner until the loading screen has gone.
- **Halloween (#7, #8):** the two "next run" lines are gone. Trick or Treat (`halloweenClear`) is for taking the one run, win or lose: unlocked on a clear, on a loss, on leaving a run (`leaveHalloweenEvent`), and at boot for an old save whose run is spent.
- **Achievements (#9):** Perfect Victory is a whole series won without a scratch (`seriesRoundLog[].hurt`), no longer Untouchable's twin. Saber Master II needs `SABER_MASTER_II_WINS` (25). Every description says rounds, which is what they all count.
- **AI rolls (#10):** `chancePerTick(p, tickScale)` before `update()`. The panic dodge and the blade throw use it, so a 144 Hz screen no longer rolls them 2.4 times as often. The flank roll is left alone on purpose: it picks one frame's step, and the step is already `tickScale` long.
- **Backup squad (#11):** `battalionSize(baseId, forPlayer)`. The player's Call for Backup is `PLAYER_BACKUP_SQUAD` (3, captains 2) at every difficulty; the computer's still grows with difficulty.
- **Rebinding (#12):** `BROWSER_KEYS` (Ctrl, Alt, AltGr, Caps Lock, F1-F24 and the rest) can't be bound, and a save that bound one goes back to the defaults (`sanitizeKeyBindings`). Shift stays bindable.
- **Scrap and Unmake (#13):** both ask through `showConfirm` (danger) before `scrapWeapon` / `deleteCreatedCharacter`.
- **Owned opponents (#14):** `isCharacterAvailableAsOpponent` lets an owned gated fighter be fought; the dev toggle (now "Allow locked gated opponents") lets a tester fight ones not yet unlocked. `renderRosterColumn`'s search skips entries that would draw as "???".
- **Graphics (#15):** `perfUserOverride` is declared beside `performanceMode` and saved. The watchdog's downgrade lasts one visit: `perfModeBeforeAuto` is what gets saved.
- **Saves (#16):** `saveVersioned` calls `warnSaveFailed()` once a visit when a write throws.
- **Bios (#17):** Ant-Man and the four Halloween generals and lords say Throw and Interact, not Q and E.
- **Fire sounds (#5, the owner's pick, v143):** in `playWeaponFireSfx`, Jabba's `guards` play `blasterShot`; `lasercannon` (Rocket), `destroyergun` (Coulson), `sonictaser` (Stane) and `zeroenergy` (Zero) play `quadBlasterShot`. The Mandarin's `iceblast` stays silent on purpose (he is on his way out). Melody's `ghostfire`, Slimer's `slimeglob` and Garraka's `deathchill` are still silent; nobody has picked a sound for them.
- **Loading (#18, v144):** the loading screen (LOADING SCREEN, `initLoadingScreen`) waits for the sound effects only. Music streams: `menuMusic` starts buffering at load untracked, `battleMusic` (preload 'none' where it is made) is warmed as the loading screen leaves, and the arena tracks, the Halloween track and Mos Eisley's `cantinaBandAudio` are preload 'none' and load when they first play. That last one used to be a second full download of Cantina Band at load, which on a server without Range support never finished and held the screen for the 15-second safety net.
- **Snap intro loop (#19, v144):** `loop()` in THE SNAP INTRO runs only while Thanos is on screen (plus one frame to clear him). `wake()` starts it, from `play()` and `reset()`; `mount()` runs one frame. It used to run forever from mount, clearing an empty canvas every frame.
- **Small files (#20):** `favicon.png` is 64x64 (5 KB; it was 1024x1024, 248 KB). The original is in the project files at game-backups/before-fire-sounds-2026-11-07/favicon-original-1024.png. `make-zip.ps1` leaves the seven unused Aurebesh weights out of the zip (through `$skipFiles` at first, and since 10 Nov 2026 by packing only the fonts `styles.css` names); styles.css only uses `aurebesh/Aurebesh.otf`, which @font-face loads only when Aurebesh mode is on. The seven files stay in the folder.
- **Look-alikes (#32):** LOOK-ALIKES, above `characters`. 64 big names got their own hp, `speedMult`, `tacticalProfile` (and Dooku `weaponDamage: 19`, 22 since #31). Counting the AI they actually get (roster profile, then TACTICAL_ID_OVERRIDES, then the weapon default), fighters with an exact twin went from 122 to 43; what is left is trooper lines, clone commanders, a few minor Jedi and the Halloween mirror pairs, alike on purpose.

### The 8 Nov batch (items 21-31 and the tidying list of the 7 Nov "what it needs" list, game.js v145, styles v50)

- **Phone roster (#21):** PHONE ROSTER in styles.css. Under 700px wide each column is 70dvh tall (sideways phones: 85dvh) and the page scrolls between them; the search field wraps onto its own line under the buttons. The secret row keeps its own rules (`:not(#secret-faction-wrapper)`).
- **Floating buttons (#22):** FLOATING BUTTONS ON A PHONE in styles.css and `tuckFloatingButtons` after the fullscreen button code. Each menu leaves 64px under its last row, and while one is scrolled down Settings and Fullscreen slide off (`body.float-btns-tucked`); they come back on a scroll up, near the top, at the end and after a tap that changes screen.
- **Phone first tap (#23):** `showStatCard(char, anchor, isLocked, tapAgain)`. The phone's first tap shows "Tap again to pick them" (`.sc-tap-again`), and the card is centred under (or over) the button when there is no room beside it. It used to sit 180px off the left edge of an upright phone.
- **Fire button (#24):** `updateTouchActionButtons` sets `#touchFireBtn` to `weaponEmojiFor(p.weapon)` (in its state key, so Deadpool's swap and forged weapons follow) and says Attack for melee.
- **Controller (#25):** CONTROLLER BUTTONS after `boundKeyLabel`: `padBindings` (saved as `padBindings`, `sanitizePadBindings`), `padLabel`, `PAD_BINDABLE` (not the D-pad, Start, Back or Home). Settings > Controls with a pad in use is `padControls()`, rebindable like the keyboard list (`startPadRebind` / `finishPadRebind`, capture in `pollGamepad`, Start cancels; a taken button moves, and an action left with none gets the old one). Menus keep A, B and X. Starfight keeps its own pad controls. `NAV_SELECTOR` now takes `select`, colour, checkbox and `textarea`: Left/Right (and A) step a dropdown (`stepSelect`, which refocuses the Armory dropdown after its rack redraws; the bumpers jump 10) and turn a colour 20 degrees (`stepColor`); A ticks a box; the bio box takes the caret like a text field.
- **Numbers (#26):** the Inter digits face (an `@font-face` for 'Orbitron' with `unicode-range: U+0030-0039`) was added on 8 Nov and taken back out the same day at Matthew's word ("go back to orbitron"): numbers like 44% and 0:07 came out in two fonts. Numbers are Orbitron again; don't swap the digits again. `fonts/inter/inter-digits.woff2` stays in the folder unused and make-zip.ps1 skips it. What stays from #26: on a phone `.splash-status` joins the column instead of sitting on "COUSIN CREW STUDIOS".
- **Loading tips (#27):** `LOADING_HINTS`, 13 tips with the player's own keys, starting on a random one, every 4 s. `.loading-tip` has room for three lines.
- **First-fight card (#28):** `fighterCoachRows(type)` adds a "Your fighter" line to the coach card, read off `mainPlayer` (melee or ranged, throw/sidearm/Giant-Man/skeletons, deflect, reload, `SIGNATURE_MOVES` name on Interact) in the input in use.
- **Pay (#29, #30):** PAY. `ROUND_PAY` 4/6/10/15 and `SERIES_PAY` 15/30/50/80 by difficulty; the old bonus for an opponent with more health is gone. `FEATURED_PAYOUT` 3 -> 2 to match. A 3-0 pays 27/48/80/125.
- **Weapons (#31):** `lightsaber` damage 18 -> 21; the six saber users with their own `weaponDamage` went up 3 too (Sith Anakin 20, Vader 31, Maul 23, Dooku 22, Baylan 25, Shin Hati 22); Grievous stays 72. `twindc15` 25 -> 17.
- **Tidying:** the shipped game loop catches `update` and `draw` apart and logs through `reportLoopError` (each fault once, then a count every 5 s), resetting the canvas after a failed draw. Trick or Treat shows MISSED once the Halloween season is vaulted without it. validate.js warns about ranged weapons with no firing sound (`KNOWN_SILENT` for the Mandarin's on purpose) and lists the content-pack hooks that lie dormant without a pack. devlog.md has a note that it stops at 3.3 (devlogs live in the project chat and devlogs folder). The contract comment names the 100,000 cap.


### Arenas of their own (item 12 of the 3 Nov list, 8 Nov 2026, game.js v147)
- **Layouts:** every arena on the picker has its own `ARENA_LAYOUTS` entry; Death Star, Mustafar, Hoth, Coruscant, Mos Eisley, Naboo, Kashyyyk and Mandalore used to fall back to Deep Space's. A piece can carry `dx`/`dy` (a pixel offset, so two pieces at the same x and y stay joined as an L or a T on any window) and `hp` (default 80; Hoth's snow 60, Mandalore's beskar statues 140). `spawnCover` gives each piece an `idx`.
- **Cover looks:** `COVER_PAINTERS` (before `drawCovers`) draws Hoth, Kashyyyk, Mandalore, Avengers Tower, Knowhere and Sakaar; the other arenas keep the old styling in `drawCovers`. The collision box is always the rectangle. `drawCoverHpBar` is shared.
- **Nobody starts in cover:** `clearFightersOfCover()` runs after `spawnCover()` and again at GO, stepping anyone inside a piece out to the nearest clear side (a duo's partners, anyone on a phone, Halloween teams).
- **Three Marvel arenas:** `avengerstower` (Iron Legion sweeper), `knowhere` (Celestial Ooze, the only zone that both stings and slows) and `sakaar` (a Wormhole: the `singularity` kind built for the Zero Point, with its own `colors`; the Hazard Storm widens it). Each has an ARENAS painter, a layout, a hazard, `ARENA_SCENERY_CACHES` entries and a button in index.html. Default battle music.
- **validate.js checks cover** on six window sizes: on the field, off barrier lines, out of damaging zones, clear of a wormhole, separate pieces not overlapping, off the two starts on desktop-sized windows, and not mostly hidden under the health panels or timer (246 by 184 px each corner on a desktop). Deep Space, Endor, Asgard and Wakanda each had two pieces moved for that last one.

### The 10 Nov fixes (2026-11-10, items 1-9 and 11-14 of that day's review and its tidy list, game.js v149, styles v53, end-event v12)

- **Glass Cannons numbers (1):** `updateHealth` doubles damage under the rule, after the floating number, Damage Dealt, contracts and Mastery XP had been taken from the undoubled figure, so they showed half. `featuredDealt(damage)` (beside `featuredDamageMult`) is what a hit will really take off, and every one of those reads it. It is for showing and counting only: never feed it back into `updateHealth`, which doubles for itself.
- **Thrown blades (2)** and **knockback on a stunned fighter (3):** see the two paragraphs under Systems.
- **Wind (4):** the four wind arenas push about five times harder (17 to 35 px a second, 1.8 times that under Hazard Storm; a fighter runs at 210), and the streaks are short dashes that fly the way the wind blows (`hazardWind.driftX/driftY`, `WIND_STREAK_SPEED`), with a dark line under the pale one so they show on Hoth's snow. Longer than about 35px they read as rain.
- **Kamino Sprite (5):** its fight banners said ZERO SPRITE and Zero Point; they use `zeroSpriteBannerTitle()` and `creatorPlaceName()` now. **Sprite loss wording (7)** says "a single round" and "leave a fight early" everywhere, which is the real rule.
- **Mastery (6, 9):** `loadMatchStats` rebuilds every fighter row number by number and drops anything that is not a row; `renderMastery` lists only ids still on the roster; deleting a created fighter deletes its stats row.
- **Saber and blaster contracts and achievements (8)** read `playerRoundWeaponKey()`, the weapon actually carried that round (a Featured rule's weapon, an Armory weapon), not the roster's.
- **Item 10 was not a bug:** `CREDIT_CAP` is a ceiling on earning, and the refund paths leave it alone on purpose (see the comment on the constant). Do not "fix" it.
- **Forge rounding (11):** a pattern that hits for under 10 (the Flamethrower, 3) keeps one decimal in `compileForgedWeapon`, so its modifiers do what they say. The HUD rounds health for display.
- **Leaving the Doom Event asks first (12):** `confirmLeaveEndEvent()` in the pause menu, on the card after a fight won, and on the pick cards. A run already lost does not ask.
- **Fonts (13):** see the fonts rule at the top. **Credits (14):** the Credits screen names the music, the fonts and the icons, and says the game is a fan game (`.credits-heading`, `.credits-line`, `.credits-note`). A new track or font gets a line there.
- **Tidy:** removed `factionEmoji`, `zeroPointTerrain`, `lastKillTime`, `clearAnnouncements`, the `confirmBox` constant, `controlsRebindable`, `unlockedCount`, `progressPercent`, `packFactionColumn`, `triggerSlowMotion`, `lineup` (end-event.js) and eight unused style classes. All were unused code, not vaulted content.
- **Roster names fit their buttons (the owner's screenshot, same day):** long names ran under the favourite star and wrapped with one word alone on the second line. `makeRosterButton` now measures each name (`rosterNameFit`, a canvas, cached) and sets `--name-em` and `--name-em2` on the button; `.game-button.has-star` and `.roster-name` in `styles.css` keep the star's room clear and size the name from those: one line if it fits at 0.8 of full size or more, otherwise two even lines, never three. Between 701 and 920px wide the faction boxes show one button across, not two. Checked at seven window sizes (`fonts/roster-check.js` in the project's review tools). A new long name needs nothing done.
- **Still open from that review:** questions B to E of "probably on purpose". Item 16 and question A (duo partners and special moves) were done later the same day: see the next section.

### Duo partners' special moves, and the trailer (2026-11-10, game.js v150)

The owner, after reading the review: "do 16, make it so duo partners do use special moves".

- **Partners use their special moves.** `usesSpecials(e)` is true for a lead (`isMainEntity`) or a duo fighter (`duoMember`). Every `canX()` gate and `signatureOf()` ask it where they used to ask `isMainEntity`. `updateShapelessTransform()` calls `runAiSpecials(e)` for `mainEnemy` and, in a duo, for each living partner who is not the body the player drives: the suit-ups, Deadpool's swap, the Halloween and Gozer summons, and `updateSpecialsAI`. A partner on the player's side uses theirs by AI, on the difficulty's roll, the same as the opponent's.
- **What a partner does not get:** the help that arrives for a lead by itself. Clone commanders' troopers, Jedi backup, a droid's Anzellans and Ant-Man's ants still read `isMainEntity`, and come when the partner takes the lead. The owner was told this and offered them. Backup fighters, summons and event allies are not `duoMember`, so they stay plain fighters.
- **The Snap on the player's side:** an AI partner's Thanos keeps the tell, with the banner "is about to snap for your side" where the opponent's says "Roll to get clear!" (`beginSnapWindup`). `duoTakeOver()` clears `snapWindup`: only `updateSpecialsAI()` finishes a wind-up, and it never runs for the player's body.
- **Rings:** a partner shows the choke, Snap and signature recharge arcs under their feet, as a lead does.
- **A new special** works for partners by itself if its gate asks `usesSpecials(e)` and its AI half is called from `runAiSpecials` or `updateSpecialsAI`. Read any banner it shows as if the fighter were on the player's side.
- **The trailer (item 16):** MP4 first, WebM second, and `$skipInZip` keeps the WebM out of the zip. See the Doom Event tile note.
- **Tests** (in the project's review tools, `tools/review-2026-11-10/`): `probe/p11-duo-specials.js` plays all 32 fighters with a special as a partner on each side and watches for the special; `probe/p13-duo-handover.js` covers the take-over, the hand-over, a duel being unchanged and summons staying plain; `probe/p12-trailer.js` the trailer's sources; `fuzz/fuzz-duo.js` every pickable fighter as a partner on each side.

### Hawkeye's blast arrows, and the Doom Event's second ending (2026-11-10, game.js v153, styles v54, end-event v14)

The owner's ask, in one message: The Thing does not fight in the Doom Event and survives it; a Dossier quest gives Hawkeye blast arrows; and with the arrows earned before the event, an 80% chance of a new ending in which Iron Man lives. The event itself was dev-menu only until Update 4.0 (14 Nov 2026).

- **The Thing sits the event out.** `END_EVENT_SITS_OUT_IDS` (`'thing'`) is filtered in `endEventTeamIds()`, so the team is 20 Avengers plus Cody and Fox, and his record no longer carries `retiredBy: 'seasonThreeEnded'`. He is on the roster before and after. Nothing in `end-event.js` names him: the scenes draw the team they are handed. **Since 11 Nov 2026 Nick Fury sits out too** (`'thing', 'fury'`), so the team is 19 Avengers plus Cody and Fox: see the Captain Marvel and sidekicks section. **Since 13 Nov 2026 War Machine, Falcon, Vision and Nebula sit out as well** (the team is unchanged): see that day's section.
- **Hawkeye's quest** (HAWKEYE'S QUEST, before `contractState`): `HAWKEYE_QUEST`, three steps, one at a time, each claimed in the Dossier's Contracts tab (a 'Hawkeye' section above Daily, in `renderContracts`): win two fights as Hawkeye, deal 600 damage as him, win one as him with at least half his health left. It is fed by the same `roundCtx` as the other boards (`advanceHawkeyeQuest`, so duels only) and counts in the Dossier pill (`contractsReadyCount`). The last claim sets `hawkeyeQuest.unlocked` (`blastArrowsUnlocked()`). Saved under `galacticDuelHawkeye`, not in `gameUnlocks`, because `validate.js` reads every key there as a fighter's flag.
- **Blast arrows** (BLAST ARROWS, before `drawThrownPolearm`): the player's own Hawkeye only (`canBlastArrow` asks `e === mainPlayer`; an AI Hawkeye never has them). Interact looses one (`fireBlastArrow`, a `Projectile` on `BLAST_ARROW_CONFIG`; `unblockable`, so no shield or deflect stops it, but a roll or cover does). `applyStatusAndDamage` hands a hit to `blastArrowStick`, which does no damage and marks the target (`target.blastArrowStuck`, drawn by `drawBlastArrowStuck` with the key to press). Interact again is `detonateBlastArrow`: `detonateBoomBoom` for every other enemy within `BLAST_ARROW_RADIUS` (120px; `BLAST_ARROW_SPLASH` 60 at the middle, 40% of that at the rim: real damage, not the Nullifier's drop to 1 HP), then the fighter it was in dies (`updateHealth(1e6)`). Two exceptions, in `blastArrowBossShare`: a Snap boss (`isSnapBoss`) loses a quarter of full health and a named Doom Event villain a tenth, because those fights are built to be long and the event's floors must hold; already under that share, they die. The clock: no arrow in the first `BLAST_ARROW_OPENING_MS` (4 s) of a round, `BLAST_ARROW_COOLDOWN` (10 s) from each loose, one arrow out at a time. `drawBlastArrowCharge` is the arc under his feet. The state lives on the fighter (`blastArrowOut`, `blastArrowReadyAt`) and lets go of itself when the shot is gone, or the target has died or left the field.
- **The second ending** (THE BLAST ARROW ENDING, after `END_EVENT_STORY`): `endEventRollEnding()` answers 'arrow' `END_EVENT_ARROW_CHANCE` (0.8) of the time once the arrows are unlocked, rolled once in `newEndEventRun()` and kept when a lost fight restarts the run. The story list and its indices did not change. `runEndEventStep` plays `holdarrow` in `hold`'s place, `EndEvent.detonate` in the QTE's and `arrowsaved` in `sacrifice`'s, and hands `{ ending: 'arrow' }` to `end`, whose first card is reworded. In `holdarrow` the Ghostbusters hold the ship, Hawkeye puts a blast arrow on the warhead, the ship warns Doom there is a bomb on it, and Doom snaps his four away as he does in the other ending.
- **The detonation** (`detonate(onWin)`, mode `'det'`, in `end-event.js` just before `seek`): the Ghostbusters let go after `DET_INTRO`, the ship flies off, and Interact sets the arrow off (the player's own key, Y on a pad, a button on touch). Before `DET_SAFE` (3.6 s of flight) the blast takes everyone: Mission Failed, and only that part starts again. Any time after that it works. There is no "too late", a press before the let-go is ignored, and it cannot be skipped. `EndEvent.status().det` reports it for tests. Its overlay is THE DETONATION in `styles.css`.
- **What the save keeps:** `applyEndEventSave(ending)` writes the same save either way, plus `endEventSpared.ironman` for 'arrow' (THE SPARED, key `galacticDuelEndEventSpared`). `isCharacterRetired` skips the `seasonThreeEnded` flag for a spared id, and `starkBoardVaulted()` is what everything that hid Stark's board asks now. The snapshot keeps `ending` and the earlier `endEventSpared`, so Undo puts both back. Complete Doom Event rolls the ending the same way.
- **Dev:** the dev menu's Hawkeye Blast Arrows button (`#devBlastArrows`, `devSetBlastArrows`) unlocks or locks the arrows without the quest. The in-event DEV panel has an Ending switch (`#eeDevEnding`) that flips the run's ending and starts the part on screen again when it is one the ending changes.
- **Tests** (the project's `tools/blast-arrows-tests/`): `h.js` serves the folder and adds `window.__g(src)`, an `eval` inside `game.js`'s own closure, so a test can read or call anything. `quest.js`, `arrows.js` and `hud.js` cover the quest, the arrows and what the player is shown; `event.js --shots` plays both endings, the save, Undo and Complete; `event2.js` the detonation on a pad and a phone, the restart, and arrows in fight 7. Three traps: stand test fighters on a clear lane (cover eats the arrow), the game only polls a pad after a `gamepadconnected` event, and a touch must be held a few frames (`page.tap` is too short for the held-button read).

### Mr. Fantastic, the Invisible Woman, the Human Torch, Red Guardian and Red Hulk (2026-11-10, game.js v155, sprite-kit v27)

The owner's ask: "add mr. fantastic, invisible woman, and human torch to the post doom event marvel roster, also add red guardian and red hulk". Five fighters who are not in the game at all until the Doom Event has been finished, and are free on the Marvel roster from then on. The event was dev-menu only until Update 4.0 (14 Nov 2026), when the Doom Event tile opened it to players.

- **How they arrive.** Each record (THE ARRIVALS OF 2026-11-10, after Doctor Doom's in `characters.secret`) carries `arrivesWith: 'seasonThreeEnded'`, as Doom's does, so `isCharacterRetired()` keeps them off every grid, pool and Surprise Me until the flag is set, and Undo Doom Event takes them away again by clearing it. They are listed in `MARVEL_SEASON` like everyone else (`validate.js` checks that list against the `marvel` flag). `endEventTeamIds()` drops anyone with `arrivesWith`, so none of them is on the Doom Event team. Nothing is saved for them: no unlock flag and no price. The three heroes and Red Guardian are in the Avengers' backup pool once they are in, because that pool reads the heroes column.
- **Sides are a reading, not the owner's words:** the three and Red Guardian are in the heroes column (the three after The Thing, Red Guardian after Black Widow) and Red Hulk is in the villains column after Doctor Doom. The owner was told. A swap is one id moved between the two `ids` lists.
- **Stats and weapons** (THE ARRIVALS OF 2026-11-10 in `WEAPON_LIBRARY`, whose comment has the sums). All numbers are a first pass the owner has not played:

| fighter | hp | weapon | Interact |
|---|---|---|---|
| Mr. Fantastic `mrfantastic` | 180 | `stretchfists` Elastic Fists: 27 every 480 ms at reach 78 (every other fist is 38), in a narrow cone | Elastic Grab, 11 s |
| Invisible Woman `invisiblewoman` | 155 | `forcebolt` Force Bolts: 17 every 340 ms, faint, `knockback` 7 where a shot is 4 | Vanish, 14 s |
| Human Torch `humantorch` | 160, `speedMult` 1.08 | `fireball` Fireballs: 14 every 400 ms, and each sets its target alight | Supernova, 14 s |
| Red Guardian `redguardian` | 215 | `redshield` Guardian Shield: Cap's shield made heavier (31 every 540 ms, thrown and caught, `deflects`) | Shield Charge, 10 s |
| Red Hulk `redhulk` | 235 | `redhulkfists` Molten Fists: 70 every 900 ms, and they burn | Crater Leap, 12 s |

- **The moves** (constants and functions with the others' in SIGNATURE MOVES; all five are rows of `SIGNATURE_MOVES`, so the key, the AI, duo partners, the coach card and the recharge arc needed nothing new):
  - **Elastic Grab** (`ELASTIC_GRAB`, `startElasticGrab`): the nearest enemy to his aim within 340px and in line of fire takes 14, is stunned 750 ms and is reeled in to 30px. A fighter of `bodyScale` 1.6 or more is too big to pull, so he pulls himself to them. A miss still shows the arm and still spends the move.
  - **Vanish** (`VANISH`, `startVanish`): 3.5 s. `vanishAlphaOf(e)` and `drawFaintFighter()` in `Character.draw` paint her through an offscreen canvas, so the whole sprite fades as one: the player's side sees its own Sue at 42%, an enemy's at 10%, and an enemy's name plate and recharge arc are not drawn. The AI and auto-aim lose her through Luke's projection proxy (`projectionTargetFor()`), here `unseen: true`: it stands where she vanished, is never drawn and ends silently. She can still be hit by anything that reaches her.
  - **Supernova** (`SUPERNOVA`, `unleashSupernova`): everyone within 160px takes 34 at the middle falling to 40% at the rim, is shoved and set alight. It always goes off, enemies near or not.
  - **The Torch's roll is a short flight** (`TORCH_FLIGHT`, in `onSignatureDodge`): 520 ms, untouchable for the 420 ms in the air, over cover, with a flame trail.
  - **Shield Charge** (`SHIELD_CHARGE`, `startShieldCharge`): 340 ms at 11px a tick behind the shield (his guard is up, so bolts from the front bounce). Each enemy in front is hit once for 24, thrown back, and knocked down 800 ms unless a droid.
  - **Crater Leap** (`CRATER_LEAP`, `startCraterLeap`, `craterLanding`): a 560 ms leap of up to 380px onto his target, untouchable in the air. The landing does 36 at the middle falling to 40% at 115px, knocks down anyone within 60px for 700 ms (not droids) and leaves a crater (`signatureCraters`, drawn in `drawSignatureGround` with a pale rim and cracks that glow at first, so it reads on a dark floor).
  - **The AI** (`aiSignatureMove`): he grabs at range when the lane is clear, she vanishes when someone is close or she is under 80% health, the Torch goes off when someone is well inside the ring, Red Guardian charges from 70 to 230px, Red Hulk leaps from 130px out.
- **What the engine gained, for anyone to reuse:**
  - `arc` on a melee weapon narrows the cone a swing cuts (`swingArcOf(e)`, read by `resolveMeleeSwing` and `drawSwingWindups`), and `stretch` draws the punch as the arm itself (`drawPunchStrike`). A punch landing 100px or more away misses the point-blank x1.4, so his long punch is 27 and his close one about 38. Left like that on purpose.
  - `burns: true` on any weapon lights the target (`igniteBurn`), on the flamethrower's line in `applyStatusAndDamage`.
  - `draw: 'force'` and `draw: 'disc'` in `Projectile.draw`.
  - A flight is no longer Boba's alone. `startSignatureFlight(e, angle, spec)` puts the spec on the fighter (`e.flight`) and `flightOf(e)` reads it (default `JETPACK`); the flight loop in `updateSignatureMoves`, `signatureLift()` and `drawJetpackUnder()` all ask it. `jets: false` drops the jets, and `leap: true` steers to `leapToX`/`leapToY` and calls `craterLanding` on touchdown.
  - `pushSignatureSmoke` takes a colour. `signatureGrabs`, `signatureRings` and `signatureCraters` are cleared in `resetSignatureMoves`.
- **Sprites** (`sprite-kit.js`): five rows in `KIT_PRESETS`, and five weapons in `FAMILY_MEMBERS` and `WEAPON_SPECS`. New kit flags: `four` (the "4" badge), `temples` (grey streaks), `longHair`, `aflame` (`paintFlames`, body and head), `star` and `eyes`. `paintFists` reads `col` and `hot`, and `paintShield` reads `rings` and `star`. **A badge on the chest cannot be seen:** the view is from above, and the arms, head and weapon cover it. The "4" is on the shoulder and Red Guardian's star is on his back for that reason.
- **Tests** (the project's `tools/fantastic-four-tests/`, each run with `GL_ROOT=<game folder>`): `harness.js` serves the folder and adds `window.__t.fx(src)`, an `eval` inside `game.js`'s closure. `ff.js` uses each move as the player (`SHOTS=1` saves pictures), `ffai.js` watches the computer use each, `roster.js` checks the rosters before the event, after Complete Doom Event and after Undo, `edge.js` covers the narrow punch, a missed grab, a grab on a giant, the thrown shield and a leap over cover, and `sprites.js` draws the five on one sheet. Two traps: the thrown shield turns back about 235px from the hand (Cap's does too), so stand a target nearer than that, and a test fighter given thousands of health never drops under the 80% that makes an AI Sue vanish.

### A finished Dossier board is its heading only (2026-11-10, game.js v156)

The owner: "in the dossier, once something is complete, remove the text "The Mk 85 is standing. There is nothing left to build." for example, for it takes up a lot of space". In `renderContracts`, a board with nothing left to claim (Iron Man at Mk 85, Groot at level 5, Hawkeye with the arrows) shows its section heading and nothing under it. The hint beside the name (`ironManMarkHint`, `grootLevelHint`, `hawkeyeQuestHint`) already says the work is done, and Hawkeye's also says how to use the arrows, because the line that used to say it is gone. With all three finished the Contracts tab is 189px shorter and the three dailies show without scrolling. A new board should do the same: no `dossierEmpty` closing line once it is finished. `dossierEmpty` stays for "No contracts today.", the day-turn pay line under Daily and Mastery's empty state.

### Captain Marvel, sidekicks and Goose the cat (2026-11-11, game.js v159, styles v55, sprite-kit v28, end-event v16)

The owner's asks, in his words: "add captain marvel, and i want to add a new system, remove the wrixel customization in kamino, remove the teb completely, and replace it with sidekicks, the first sidekick is goose the cat, at first, hes just a cat that follows you and can be killed by enemies, though not targeted, but if you press q, goose has a chance to use his mouth tentacles to instantly grab the enemy and bring it close to him and hurt the enemy, the enemy gets slower and does less damage, and gets 20% hp taken off". Then: "also make nick fury not fight in the end event, don't change anything in the event aside from him not fighting, and the only two people so far who can have goose as a sidekick are nick fury and captain marvel, and i forgot to mention, goose is automatically obtained after the end event, though if killed, he has to be bought back, and make a cutscene after the rocket scene in the event where goose uses his mouth to teleport himself in front of captain marvel and nick fury catching up, as soon as nick sees goose, he starts sprinting". Then "make her use the quad balster sound" and "also make it so goose can coome with a dou partner if theyre captain mavel or nick". Everything not in those words is a first pass he has not played, and he was told which calls were not his.

- **Captain Marvel** (`captainmarvel`, the last of THE ARRIVALS in `characters.secret`): 205 hp, a hero in the Avengers column, `arrivesWith: 'seasonThreeEnded'` like the five of 10 Nov, so she is nowhere until the Doom Event is finished and free after it. Weapon `photonblast` (21 every 380 ms, speed 11). **Her shots play `quadBlasterShot`** in `playWeaponFireSfx`, the owner's choice; do not change it. Interact is **Binary** (`BINARY`, `startBinary`, `isBinary`, a row of `SIGNATURE_MOVES`, 16 s): for 5 s her shots come at 0.75 of the cooldown and do 1.25 times the damage (`signatureDamageMult`). Her roll is a short flight on light (`PHOTON_FLIGHT`, through `startSignatureFlight`, as the Torch's is). The AI goes Binary with a clear lane inside 520px. Sprite: a `captainmarvel` row in `KIT_PRESETS` with the new `caps` flag (red shoulders and gloves) and the gold star, and a `photonblast` spec.
- **Kamino's Character Customization tab is gone**, with both its panels (Wrixel's colour and the Guardian's plating): the tab button, `#creatorCustomTab`, the `.creator-subtab*` styles and every function that painted or saved it. Both fighters left the game with the fortnite pack on 7 Nov, so the tab customised nobody. The removed code is kept outside this folder (the project's `vault/character-customization-removed-2026-11-11.js.txt`), and THE VAULT's NOT IN THE VAULT list names it.
- **The Sidekicks tab stands in its place** (`#creatorSidekicksTabBtn`, `#creatorSidekicksTab`, `#sidekickList`; `setCreatorTab('sidekicks')`; `renderSidekicksTab`). It is always there. With nobody owned it says "You have no sidekicks yet. One will find you when the time comes." Each owned sidekick is a `.sidekick-card`: a picture (`paintSidekickPicture`), who it goes with, what it does (`sidekickBlurb`), where it is right now, and one button: "Leave him at home" / "Bring him along" (`setSidekickHome`), or "Buy him back · 60 CR" when he has been killed. Under 560px the picture sits above the words.
- **The roster** is `SIDEKICKS` (before `OUTFITS`). One row so far: `{ id: 'goose', name: 'Goose', kind: 'the cat', owners: ['fury', 'captainmarvel'], arrivesWith: 'seasonThreeEnded', buyBack: 60, hp: 90, icon: 'goose' }`. **Owned is not saved:** `sidekickOwned()` reads the row's `arrivesWith` flag, so Goose is the player's from the moment the Doom Event is finished and Undo Doom Event takes him away again (`forgetSidekicksOf(flag)` in `undoEndEvent` also clears what is saved about him). What is saved, under `galacticDuelSidekicks`, is `sidekickState = { fallen, home, met }`: killed and not bought back, left at home, and whether the first-fight line has been said. `sidekickFor(fighterId)` answers "which sidekick walks in with this fighter": owned, an owner of it, not fallen, not at home. A second sidekick is a row here, a picture, and a branch for its key in `askSidekick()`.
- **Goose in a fight** (SIDEKICKS IN A FIGHT, before THE AI'S SPECIALS; state `activeSidekick`, declared early beside `endEventRun`):
  - **Who brings him** (`sidekickBringer`): the player's own fighter if they are Nick Fury or Captain Marvel, else the player's duo partner if they are. Never the other side, never a Halloween or Doom Event run. `spawnSidekick()` runs in `setupGame` after `resetSignatureMoves()`, so a living Goose starts every round at full health; only the mid-fight re-setup that carries the player's health (`matchOpts.carryHp`, the unstable Zero Point's banish) carries his too. The first fight says "Goose came with you. Press Q and he might grab whoever you are aiming at." (or "came with Nick Fury" for a partner), once per save.
  - **He is not an entity.** He is not in `entities`, so nothing targets, auto-aims at or counts him. He follows `sidekickLeader(s)`: whoever brought him while they live, then `mainPlayer` (so a fallen partner hands him to the player's fighter, and a fallen lead hands him to the partner the player takes over).
  - **Following** (`SIDEKICK_FOLLOW`, `updateSidekick`): he trots at 4 and runs at 6 beyond 150px, steps out from under his leader's feet, and gets round cover by its corners (`sidekickDetour`: the nearest corner he can reach, not one he is standing on, with a penalty for a corner the leader cannot be seen from). Beyond 430px, or 4.5 s without getting near, he blinks to them through his own mouth (`blinkSidekickTo`). **Two things that cost time to find:** re-choosing which way round a crate every frame made him pace one face of it, so the corner is kept in `s.via` until reached; and he must walk faster than a fighter (3.5), or he falls behind a leader who keeps moving and blinks for no reason.
  - **Being hurt** (`hurtSidekick`): only by accident. An enemy bolt that crosses him stops on him (`sidekickTakesBolt`, a swept test along the bolt's travel that tick, because a fast bolt can pass a cat-sized target between frames), an enemy swing that covers him (`sidekickInSwing`, in `resolveMeleeSwing`) and an enemy blast that reaches him (`sidekickInBlast`, in `detonateBoomBoom`). The player's side never hurts him, and the dev menu's invincibility covers him. At 0 he is gone: `markSidekickFallen`, and "They got Goose. You can buy him back in the Shop for 60 credits."
  - **The grab** (`GOOSE_GRAB`, `askSidekick`, `tickSidekickGrab`): on the **Throw input** (Q, right mouse, the pad's and the touch Throw button), read after `throwHeld` in the player's input with its own latch. The fighter's own Throw action still happens on the same press. The target is the enemy nearest the player's aim within 460px of Goose. Nobody in reach spends nothing. A roll of 50% decides: a no is a "MEOW" float and a 3 s wait; a yes takes **a fifth of the enemy's full health** at once (through `applyStatusAndDamage` with `fixedDamage`, divided by `featuredDamageMult()` so a Featured rule does not change the fifth), holds them about 0.9 s while the tentacles drag them to him (it stops 18px short so he is not hidden under them), and leaves them at 65% speed (`slimeMoveScale`) and 70% damage (`sidekickWeakenMult`, beside `signatureDamageMult`) for 6 s (`flerkenUntil`, drawn by `drawFlerkenWeak`). Then a 15 s cooldown. A target mid-roll is missed and the grab is still spent.
  - **What tells the player:** the touch Throw button shows Goose's icon and reads "Ask Goose" when the fighter has no Throw action of their own (`askOnly` in `updateTouchActionButtons`), the first-fight card's fighter line says "Q asks Goose to grab someone" (`fighterCoachRows`), and the full controls list gains one row while he is owned (`withSidekickRow` in `fullControlsFor`).
  - **Drawing:** `SpriteKit.drawGoose`, `drawGooseTentacles` and `gooseMouth` in `sprite-kit.js`; `drawSidekick()` after `drawSignatureGround()` and `drawSidekickFx()` after `drawSignatureFx()`. He is drawn at 1.25 so he reads beside a fighter.
- **The Shop** sells him back from a row of its own (`renderSidekickShopItems`, `reviveSidekick`), as it does Cody and Fox, and his Kamino card has the same button.
- **Nick Fury sits the Doom Event out:** `END_EVENT_SITS_OUT_IDS = new Set(['thing', 'fury'])`. Nothing else in the event changed, as the owner asked: he still speaks in the gathering scene, and the scenes draw whoever they are handed. His record carries no `retiredBy`, so he is on the roster before and after.
- **The Goose scene** (`SCENES.goose` in `end-event.js`, after `SCENES.replant`; `{ cs: 'goose' }` in `END_EVENT_STORY` after `{ cs: 'replant' }`, so it plays in both endings and is the last thing before the save is written). 23 s on the Helicarrier bridge: Fury and Captain Marvel catching up, Goose sitting off to the right, his tentacles opening on the floor in front of them (`GOOSE_OUT` 10.4), he is there (`GOOSE_JUMP` 11.0), Fury starts back and sprints off left (`GOOSE_RUN` 12.3), Goose walks round and sits beside Captain Marvel, and a card says "Goose is your first sidekick." and where to find him. The dev panel's list shows it with the other scenes. The camera sits low (y 716) so the wall screens leave the frame before the card comes up.
- **Tests** (the project's `tools/sidekick-tests/`, each run with `GL_ROOT=<game folder>`; `harness.js` and `fight.js` are the Fantastic Four ones with Captain Marvel added): `goose.js` (owning, following, every way he is hurt, the grab's rolls, cooldowns and sums, being killed and bought back), `follow.js [arena] [n]` (he reaches a player put down behind cover; one late arrival in a hundred is the 3.5 s window, not a stuck cat), `duo.js` (with a partner, the hand-overs, never the other side), `cm.js` (Captain Marvel's kit, Binary, her flight, her sound, the AI), `tab.js` (the Kamino tab before and after the event, killed, bought back, a phone-sized window, the controls rows) and `ending.js` (a real run: Fury not on the team, 'replant' then 'goose' then the save). The blast arrows' `event.js` now expects a team of 21. **A trap:** a fight's 3-2-1 lasts about 3.6 s and a death during it is not acted on until it ends, so a test that kills someone must wait it out first.

### The 12 Nov leftover fixes (2026-11-12, items 1, 4, 12 and 24-28 of that day's "leftover mistakes" list, game.js v161)

The owner asked for a sweep for "mistakes, not bugs, such as fortnite stuff still being in the main game files", then picked these from the list. He said items 2 (the `ZERO` code and the fighter Zero) and 3 (the Snap and its Zero Point tile) are **intentional**: leave both alone. Everything else on that list is untouched and waits for his word, including the pack's dormant code (see **Content packs**).

- **Kamino's opening line (1):** it read "The Zero Point is gone. Its work carried here intact..." to every player, on saves that never had a Zero Point. `applyCreatorBranding()` now says "Tell them who to make. Every fighter you have built is waiting under Your Creations." The Zero Point branch of that function stays, for the moment the Snap replay puts that door back.
- **The creator screen's markup (4):** `#creatorTitle` and `#creatorQuote` in `index.html` start as Kamino's (they started as "THE ZERO POINT" and were overwritten on open). `#btnCreator`, the Zero Point tile, stays: the Snap dusts it.
- **The Shapeless Sprite is back (12):** the owner: "add it back into the game, nobody except me can access it anyway". Its record is in `SPRITE_CATALOG` again, as the pack had it (`vaulted: true`, `eligible: () => false`), so it never drops and the Shop never sells it back, and the dev menu's Grant Shapeless Sprite button (local builds only) is the one way to hold it. That button had done nothing since the pack left on 7 Nov, because `grantSprite()` looks the id up in the catalog. The description says thirty-five percent, which is `SHAPELESS_THRESHOLD`. Losing it says so truthfully (`spriteLostWhereNext`: a vaulted sprite is not in the Shop). `applyContentPack()` skips a pack sprite whose id is already in the catalog. `validate.js` now prints 1 of 4 sprites vaulted. Found while testing it: both lost banners said "Kamino Sprite sprite" (and "Fury Sprite sprite"); `spriteNameInSentence` drops the doubled word.
- **Text (24-28):** `fonts/creepster/OFL.txt` no longer says the game draws numbers with the Inter digits, and says Creepster is on the two Halloween cards' titles (only its two describing paragraphs changed, not the licence lines; the file's mixed line endings were kept). `devlog.md`'s note names Update 3.9. This file's `devlog.md` row and its path for `inter-digits.woff2` are right. `index.html`'s trailer note says MP4 first. Three notes in `game.js` (ForceChoke.mp3, the count of free Marvel fighters, The Guardian's 750) match the game.

### The stray files (2026-11-12, items 20-23 of that day's "leftover mistakes" list, styles v56)

The owner's word was "20-23". No code changed; `styles.css` moved to v56 for one comment.

- **The full trailer (20):** `Galactic Legends - Season 3 End Event Trailer v2.mp4` (74 MB, the full-story trailer under the event's old name) is no longer at the top of this folder. It is in the owner's `Videos` folder, and the project library keeps the same file. The game never played it: the Doom Event tile plays `videos/doom-event-trailer.mp4`/`.webm`.
- **`icons/music_note_2.svg` (21)** is gone from `icons/` (62 files now). Nothing used it since the music button went to `music_note` and `music_off`. It went to the Recycle Bin, and a copy is in the project's `vault/removed-2026-11-12/`.
- **`inter-digits.woff2` (22)** moved from `fonts/creepster/` to `fonts/inter/`, where the rest of Inter is. It is still unused, unloaded and unzipped, and still not to be deleted. Its licence note moved with it, from `fonts/creepster/OFL.txt` to the end of `fonts/inter/OFL.txt`. Moving it was a reading of "20-23" (the list's own advice for 22 was to leave it), and the owner was told.
- **The `playtest-extension/` row (23)** is out of the file table above, because the folder is in the owner's `Downloads`, not here. **Playtest reports** below still says where it went.

### War Machine, Falcon, Vision, Nebula, Ultron, Scarlet Witch, the Wasp and Sokovia (2026-11-13, game.js v162, sprite-kit v29; all seven behind the Doom Event since v164)

The owner's ask, in one message: "add war machine, falcon, vision, nebula, Ultron, and also add a sokovia map, and add scarlet witch, who is available to buy in the shop, and the wasp to the post doom event roster". Everything not in those words is a first pass he has not played, and he was told which calls were not his.

- **When they arrive.** All seven carry `arrivesWith: 'seasonThreeEnded'`, so they are nowhere until the Doom Event is finished, as the Fantastic Four are: not on a grid, not an opponent, not in a pool. v162 and v163 had War Machine, Falcon, Vision, Nebula and Ultron on the roster from the start, which misread the ask, and the owner corrected it the same day ("no, all the new characters come after the doom event", v164). Six of them are free from then on. Scarlet Witch also has `secretUnlock: 'scarletwitch'`, a `gameUnlocks` flag and a `shopItems` row of the same id (1500 credits), so after the event she is a locked "???" on the heroes column until she is bought. `shopItemIsRetired()` keeps her row off the shelf before the event, because the one fighter it grants has not arrived. Undo Doom Event hides all seven again and keeps the purchase. Sokovia is an arena, not a character, and is there from the start.
- **Sides.** War Machine, Falcon, Vision and Nebula are heroes, each beside who they came with in `MARVEL_SEASON.heroes.ids` (War Machine after Iron Man, Vision after the Hulk, Nebula after Gamora, Falcon after Cap). Ultron is a villain, between Thanos and Doctor Doom in the list, so after the event the column is Ultron, Doom, Red Hulk, the Green Goblin, Magneto, Lord Trick and the Twisted Giant. He is **not** `isDroid`: droid leads call Anzellan repair crews when hurt, which is not him.
- **None of them is in the Doom Event.** `endEventTeamIds()` leaves out everyone with `arrivesWith`, so the team is the same 19 Avengers plus Cody and Fox as before and the event's balance and cutscenes did not change. (For v162 and v163 the four heroes were named in `END_EVENT_SITS_OUT_IDS` instead. That set is `['thing', 'fury']` again.) After the event the four are in the Avengers' backup pool, which reads the heroes column.
- **Stats and weapons** (THE ARRIVALS OF 2026-11-13 in `WEAPON_LIBRARY` and after Captain Marvel's record in `characters.secret`):

| fighter | hp | weapon | Interact |
|---|---|---|---|
| War Machine `warmachine` | 210 | `warcannon` Shoulder Cannon: 8 every 130 ms, the `minigun` sound | Missile Barrage, 13 s |
| Falcon `falcon` | 165, `speedMult` 1.08 | `falconguns` Wing Pistols: 11 every 180 ms from alternate hands, the `gunshot` sound | Redwing, 14 s |
| Vision `vision` | 195 | `mindbeam` Mind Stone: 23 every 400 ms | Phase, 14 s |
| Nebula `nebula` | 185 | `shockbatons` Shock Batons: melee, 22 every 360 ms at reach 30, two batons (`twinBlade`), not thrown | Rebuild, 18 s |
| Ultron `ultron` | 220 | `ultronblast` Concussion Blasts: 18 every 340 ms | Sentries, 20 s |
| Scarlet Witch `scarletwitch` | 175 | `hexbolt` Hex Bolts: 22 every 360 ms, drawn as a wisp | Chaos Magic, 13 s |
| The Wasp `wasp` | 150, `speedMult` 1.1 | `waspsting` Stings: 10 every 175 ms from alternate hands | Shrink, 12 s |
| Ultron Sentry `ultronsentry` (in `characters.unplayable`) | 55, size 0.8 | `sentryblast` Sentry Blasts: 6 every 400 ms | none |

- **The moves** (constants and functions with the others' in SIGNATURE MOVES; all seven are rows of `SIGNATURE_MOVES`, so the key, the AI, duo partners, the coach card and the recharge arc needed nothing new):
  - **Missile Barrage** (`WAR_MISSILE`, `WAR_BARRAGE`, `startMissileBarrage`, `fireBarrageMissile`): three missiles 140 ms apart, each aimed where he is aiming as it leaves (`barrageLeft`/`barrageNextAt` on the fighter, counted down in `updateSignatureMoves`). Each is Boba's rocket at half the size: 15 on a direct hit, and it goes off on cover, a barrier or at the end of its 520px range (`burstOnStop`) for up to half that within 70px. A stun, a knockdown or a fall loses whatever was left of the salvo.
  - **Redwing** (`REDWING`, `REDWING_RANGE`, `launchRedwing`, `drawRedwing`): a homing drone sent after the enemy nearest his aim within 620px. 24 damage and a 500 ms stun. It flies over cover and turns at most 0.09 radians a tick, so a roll at the right moment gets clear of it. Its range is 900px.
  - **Falcon's roll is a flight on wings** (`FALCON_FLIGHT`, through `ROLL_FLIGHTS` since v163): 560 ms, untouchable for the 460 ms in the air, over cover, with no jets and no smoke.
  - **Phase** (`PHASE`, `startPhase`, `isPhased`, `phaseAlphaOf`): 2.6 s. It sets `invulnUntil`, which shots, blades, blasts and the arenas already ask, and `checkEntityCoverCollision()` lets him through cover. He cannot fire while it lasts (`canFireWeapon`). He is drawn at 42% with a gold wash to both sides (`drawFaintFighter(opts, alpha, wash)`), and a hit that passes through says PHASED. Coming back inside a piece of cover is safe: the collision eases him out.
  - **Rebuild** (`REBUILD`, `startRebuild`, `isRebuilding`): 30% of her full health over 3 s in steps 250 ms apart, never past full. A stun does not stop it. At full health there is nothing to press and nothing is spent (`signatureReady`).
  - **Sentries** (`SENTRIES`, `callUltronSentries`, `ultronSentriesStanding`): tops him back up to two Ultron Sentries through `spawnSummonedUnit`. With both standing there is nothing to press. They carry `sentryOwner`, and when he falls they fall apart (`isAlive = false`, `hasFled = true` in `updateSignatureMoves`), so the round does not wait for them. Their size is set on the entity after it is made, because `findRosterChar()` does not look in `unplayable`, so the Character constructor never sees the record's `sizeMult`.
  - **Chaos Magic** (`CHAOS_MAGIC`, `startChaosMagic`, `signatureHexes`): the enemy nearest her aim within 380px and in line of fire takes 12, is lifted and held for 1.1 s (stunned, `hexLiftFrom`/`hexLiftUntil`, read by `signatureLift`), then is thrown down for 26 with a shove and 600 ms on the floor (not droids). Nobody in reach spends nothing. A roll or a shield as she reaches and the hold never starts, but the move is spent. Stun her or knock her down while she holds someone and she lets go without the throw.
  - **Shrink** (`WASP_SHRINK`, `startWaspShrink`, `isWaspSmall`, `endWaspShrink`): 5 s at half size (so half the body to hit), 1.3 times her speed and 1.25 times her damage (`signatureDamageMult`). Size and speed go back to what they were on the way in, not to 1, because a Featured rule can have changed either.
  - **The Wasp's roll is a short flight** (`WASP_FLIGHT`): 480 ms, untouchable for the 380 ms in the air.
  - **The AI** (`aiSignatureMove`): War Machine fires with a clear lane inside 85% of the missiles' range, Falcon sends Redwing at anyone within 620px who is not already stunned (no clear lane needed), Vision phases with a melee fighter inside 130px or once a gunfight has him under 70%, Nebula rebuilds at 60% health or less, Ultron calls whenever a sentry is missing, Scarlet Witch takes anyone in reach and in sight who is not already stunned, and the Wasp shrinks with a clear lane inside 460px.
- **What the engine gained, for anyone to reuse:**
  - On a weapon config: `homes` (radians a tick; the Projectile homes on `b.homeTarget` while that fighter is alive and on the other side, else on the nearest enemy), `overCover` (the bullet loop skips the cover test), `stunMs` (applied in `applyStatusAndDamage`, not to droids), and `rocketScale` for `draw: 'rocket'`. `draw: 'drone'` is Redwing.
  - `explodes` on a rocket is read by `burstSignatureRocket` (it used to be the Wrist Rocket's alone), and any `draw: 'rocket'` leaves rocket smoke.
  - A flight spec takes `trail: false` (no smoke at all) beside `jets: false`.
  - `drawFaintFighter()` takes an alpha and a colour wash.
  - **A new hazard kind, `strike`** (`ARENA_HAZARDS.sokovia`): a piece of masonry falls every `everyMs`, and `aimed` of the time it is aimed at where one of the two leads is standing. A shadow grows for `warnMs`, then it lands for `damage` within `radius` with a shove of `knockback` and leaves a heap for `STRIKE_HEAP_MS`. A roll as it lands takes nothing (`applyHazardDamage` returns false) and gets no shove. It comes from above, so cover does not shelter anyone and is not hurt. `drawHazardsOver()` (called after `drawSidekickFx()`) draws the falling piece over the fighters for the last `STRIKE_FALL_MS`. `standingInHarm()` returns a falling strike within 1.25 of its radius, so the AI on Hard and Legend walks out from under it. On Easy and Normal the AI does not watch for any hazard (`AI_REACTIONS[...].hazard`), and stands under about half of the pieces aimed at it. `featuredHazardConfig()` makes the Hazard Storm's pieces come faster and 1.2 times as wide. `validate.js` knows the kind and checks its numbers.
- **Sokovia** (`ARENAS.sokovia`, `ARENA_LAYOUTS.sokovia`, `COVER_PAINTERS.sokovia`, `ARENA_SCENERY_CACHES.sokovia`, and a button after Sakaar's in `index.html`): a daylight sky with drifting clouds, the broken city and the church along a skyline at 0.27, a cobbled square, and cracks running out from the Key, a flat ring in the middle that is only painted. Eight pieces of cover: two lengths of wall and two stubs turned about the middle, a wrecked car beside each start, and a heap of rubble above and below the Key. Its hazard is Falling Rubble: 16 damage within 48px, a 1.4 s shadow, a piece every 2.6 s after the last has landed (about one every four seconds), 60% of them aimed. Default battle music.
- **Sprites** (`sprite-kit.js`): eight rows in `KIT_PRESETS` (the seven and `ultronsentry`), and the eight weapons in `FAMILY_MEMBERS` and `WEAPON_SPECS` (`shockbatons` is in the blade family and `SOLID_BLADES`, and in `BLUNT_WEAPON_KEYS` in `game.js`). New kit flags: `gun` (War Machine's shoulder cannon, drawn last on his left shoulder, with a muzzle flash while firing), `back: 'wings'` with `wingCol` (Falcon's, open while `state === 'dash'` or `o.flying`, which `Character.draw` passes as `isJetpacking(this)`), `back: 'bugwings'` (the Wasp's four clear wings, which beat), `goggles`, `headCol` (a head ramp of its own: Vision's), `gem`, `brightCloak`, `plainArm` (Nebula's metal arm with no red star), `seams` (the lit Y down Ultron's back), `crown` (Scarlet Witch's).
- **A rough yardstick** (`balance.js`, the same strafing, auto-aiming Han against each on Normal for 25 s, both with deep health; not skilled play):

| fighter | hp | deals a second | takes a second |
|---|---|---|---|
| War Machine | 210 | 15.7 | 24.6 |
| Falcon | 165 | 11.1 | 2.0 |
| Vision | 195 | 26.8 | 21.7 |
| Nebula | 185 | 25.0 | 32.9 |
| Ultron | 220 | 16.4 | 15.2 |
| Scarlet Witch | 175 | 15.0 | 12.8 |
| The Wasp | 150 | 12.3 | 3.0 |
| *to compare:* Iron Man | 190 | 15.6 | 18.9 |
| Spider-Man | 165 | 23.3 | 19.5 |
| Captain Marvel | 205 | 12.5 | 2.0 |
| Human Torch | 160 | 17.4 | 3.6 |
| Boba Fett | 160 | 7.7 | 0.5 |
| Gamora | 180 | 44.6 | 30.5 |
| Thanos | 230 | 46.2 | 26.7 |

"Deals" is what the computer's fighter did to Han each second and "takes" what Han did to it. Two runs of the same fight differ by up to a third, so it is a band, not a ranking. Everyone whose roll is a flight is barely hit by this player at all, the new ones no more than the old (Boba, the Torch, Captain Marvel). Vision is the top of the ranged fighters and under every melee one. Nothing was retuned on these numbers.

- **Tests** (the project's `tools/avengers-sokovia-tests/`, each run with `GL_ROOT=<game folder>`; `harness.js` and `fight.js` are the sidekick ones with the seven added): `moves.js [id ...]` uses each fighter's weapon, move and flight as the player (pictures in `q/`), `ai.js` watches the computer use each move, `roster.js` checks the rosters, the opponent list, the backup pool and the Shop before the event (none of the nine anywhere), after Complete Doom Event, after buying Scarlet Witch and after Undo, `sokovia.js` covers the arena on four window sizes, the rubble's timing, damage, shove and roll, and the computer under it on Hard and Normal, `sprites.js` draws the eight on one sheet, and `balance.js` is the yardstick above. Every fight in them is seeded with `seasonThreeEnded`, since none of the seven exists before it. Three traps: a stunned fighter is still shoved by every hit, so a test target drifts out of a short-ranged move's reach unless it is put back; a strike still in its warning when a watch ends has been aimed but has not landed; and Maul's saber is in the air for the first moments of a round, so a sound log taken then has it.

### The Doom Event in Starfight, the Green Goblin and Magneto (2026-11-13, game.js v163, sprite-kit v30, starfight v9)

The owner's second ask that day: "make it so the doom event effects starfight too, and add green goblin and magneto to the post doom roster". How the event reaches Starfight was not in those words, so it is a first pass he has not played, and he was told which calls were not his.

- **The rule** (THE DOOM EVENT IN STARFIGHT, after `IRON_MARKS` in `starfight.js`): Starfight keeps no list of who died. It asks the game's roster through two new bridge functions, `fighterOut(id)` (`!findRosterChar(id) || isCharacterRetired(c)`) and `doomEventOver()` (`gameUnlocks.seasonThreeEnded`). So finishing the event, the ending where Iron Man lives and Undo Doom Event all reach it with nothing else to keep in step. Before the event nothing in Starfight is different.
- **The ladder.** An ace with `fighter` flies only while that fighter is on the roster. `lokiship` has `fighter: 'loki'`, so it leaves the Earth-616 ladder when the event kills him. `goblinglider` (new) has `fighter: 'greengoblin'` and `inPlaceOf: 'lokiship'`: it arrives with the Green Goblin and takes that rung, so the ladder is three aces either way (Goblin Glider, Doom's Base, Galactus). `LADDERS.earth616.order` lists all four. `ladderOrder(k)` is the ones flying now, and `aceOpen`, `nextAce`, the hangar list and `settlePicks()` read that. `ladderOf` and `ENEMY_IDS` still read the full list, so a win is kept under its own id whatever is flying.
- **Progress is not lost.** `rungBeaten(id)` is true if the ace or the one it shares a rung with was beaten, so someone who had beaten Loki finds Doom's Base still open after the event, and it works the other way after an Undo. The Goblin Glider's first win still pays the first-win bonus, and the result screen offers "next on the ladder" only if that win is what opened it. `settlePicks()` runs in `loadSave()` and every time the hangar opens, because the unlocks can change after the save was read.
- **The Goblin Glider** (`ENEMIES.goblinglider`): hull 200, shield 70, speed 500, turn 5.0, guns 6 every 0.18 s from alternate sides, no torpedoes, 60 credits a win (Loki's pay). Its trick is `special: 'seismic'` with a `mine` of its own: pumpkin bombs, 26 damage within 140, one every 4.5 to 6.5 s when you are within 460 (Slave I's charge is 30 within 165 every 6.5 to 9.5 s). `dropMine`, `updateMines` and `drawMine` read the mine's own `pumpkin`, `color` and `flash`.
- **The Helicarrier's call-ins** (`CALL_INS`, `callInPool`, `pickCallIn`, `spawnSuit`): each has `who`, `fighter` and `afterDoom`. The pool is whoever is on the roster, and `afterDoom` holds a call-in back until the event is over whatever the roster says (War Machine and Captain Marvel both arrive with the event since v164, so for them it is a second lock). So it is Iron Man's seven marks before the event, War Machine and Captain Marvel after it, and all three in the ending where he lives. The person is picked first and then which of their suits, never the same suit twice running, and picked ahead of time so the HUD line names who is next (`F.squad.next`). The callout is `WAR MACHINE` or `IRON MAN · MK 7`. The Helicarrier's `blurb` is a function now (`blurbOf(def)` in the hangar and the Shop) and ends with `callInNames()`.
  - War Machine: `ironMark` at 1.3 size in gunmetal with the cannon on his left shoulder (`extra`), hull 180, shield 50, one gun at 4 every 0.14 s in bursts of seven with the `minigun` sound, and a missile for his heavy shot (34).
  - Captain Marvel: hull 150, shield 70, the quickest of them (600), 6 a shot with `quadBlasterShot` (the owner's sound for her), a gold `aura`, fair hair, and a photon blast for her heavy shot (36).
  - `ironMark` takes `who`, `fighter`, `afterDoom`, `points`, `cd`, `burst`, `sound`, `bolt`, `aura`, `heavy` (colour, size, speed and sound of the heavy shot in `allyTricks`) and `extra`.
- **The Green Goblin** (`greengoblin`) and **Magneto** (`magneto`): villains, `arrivesWith: 'seasonThreeEnded'`, free from then on, at the end of `MARVEL_SEASON.villains.ids`. After the event the column is Ultron, Doom, Red Hulk, the Green Goblin, Magneto, Lord Trick and the Twisted Giant.

| fighter | hp | weapon | Interact |
|---|---|---|---|
| Green Goblin | 185, `speedMult` 1.05 | `pumpkinbombs` Pumpkin Bombs: 22 every 440 ms, slow in the air (8.5), and up to half of each hit to anyone within 90px of the one it lands on | Glider Rush, 11 s |
| Magneto | 200 | `metalshards` Metal Shards: 21 every 390 ms, `draw: 'shard'` | Magnetic Field, 15 s |

  - **Glider Rush** (`GLIDER_RUSH`, `startGliderRush`, the rush pass in `updateSignatureMoves`): a flight (`startSignatureFlight`) along his aim, about 300px in 460 ms, over cover and untouchable all the way. Everyone the glider passes within 26px of is hit once (`gliderRushHit`) for 22 before the point-blank bonus (about 28 lands), shoved, and down for 500 ms (not droids). A roll as he arrives takes nothing. The glider leans toward whoever is ahead of it inside 0.6 radians of its heading by at most 0.05 radians a tick, which keeps it on someone walking and not on someone who rolls. Aimed away from everyone it flies straight, so it is also a way out.
  - **Magnetic Field** (`MAGNETIC_FIELD`, `startMagneticField`, `isMagnetField`): throws back everyone within 150px for 14 and a shove of 18, always goes up (as the Supernova does), and then for 3 s any deflectable shot that comes within 58px of his body turns round and goes back at whoever fired it. That half is Mace Windu's Vaapad: `isMagnetField()` is asked beside `isVaapad()` in the deflector list and in `tryDeflect()`, with a wider reach, a `zap` for the sound and the move's colour for the sparks.
  - **The Goblin's roll is a flight too** (`GOBLIN_FLIGHT`, a hop on the glider), and `ROLL_FLIGHTS` is now the one table of whose roll is a flight with nothing burning under it (Falcon, the Wasp and him). Magneto rolls like anyone else: a flight for his roll was tried and taken out the same day, because with the field as well the computer's Magneto took nothing at all from the yardstick's player.
  - **The AI:** the Goblin rushes anyone between 70 and 280px away, cover or not. Magneto raises the field with someone inside 80% of its radius, or with a clear lane to a ranged fighter inside 480px.
  - **What the engine gained:** `pumpkinScale` on a weapon (the Giant's pumpkin, smaller), `draw: 'shard'` (always steel, glowing in the weapon's `color`), and in `sprite-kit.js`: `back: 'glider'` (the bat-winged glider under him, turbines brighter while `flying`, and no stride), a hood's `faceDark`, `eyes` and `ears` (his mask), `helmet: 'magneto'` with `trim`, and `bomb` in `WEAPON_SPECS` (`paintBombHand`: a pumpkin in the leading hand of a `caster`).
- **The yardstick** (the same Han as above, two runs each): the Green Goblin 185 hp, deals 14.2 a second and takes 1.6 (a flier, like Falcon and Captain Marvel). Magneto 200 hp, deals 12.5 and takes 9.1 (Scarlet Witch in the same sitting: 18.3 and 12.6).
- **Tests** (in `tools/avengers-sokovia-tests/` with the others): `starfight.js` walks the ladder and the call-ins before the event, after Complete Doom Event, through a fight with the Goblin Glider, in the ending where Iron Man lives, in the Shop, after Undo, for someone who only ever beat the Goblin and for a new player after the event. `goblin-magneto.js [greengoblin] [magneto] [ai]` is each as the player and then the computer using each move. The computer's rush lands on that strafing player in most fights and not all (5 of 7 on 13 Nov), so the test asks only that he uses it and says whether it landed. `sfhulls.js` draws the new hulls large, `sprites.js greengoblin magneto ...` draws any fighters on a sheet, and `roster.js` now checks the two are nowhere before the event and on the villains' column after it.

### Update 4.0: the Doom Event opens to players (2026-11-14, game.js v165, styles v57)

The owner, that day: "the game version right now is 3.9 on itch, and 4.0 will ship the doom event", "the only thign shipping today is 4.0", and then "build it". He also said "ive played through this event many times": do not write, or tell him, that the event is unplayed.

- **The tile is the way in.** A click on `#btnDoomEvent` calls `openEndEventWarning()`, the card the dev menu's Execute opens, and its Continue is `startEndEventRun()`. Nothing else about the run changed. The tile shows by the rule it always had (`refreshHalloweenTile`: the Halloween run spent, the event not over), and the click handler asks both again, because a pad or a script can press a button that is not on screen.
- **Who sees it** is the first of two choices the owner was given and took with "build it": a player whose Halloween run is not spent still sees the Halloween tile, so the order is win a series, play the one Halloween run, then the Doom Event. The other choice was the tile for everyone who has won a series.
- **Its words** are "Doom Event", the tag "Season 3 finale" and "Every hero, every villain, one last fight" (the 3.9 devlog's line). They are mine, shown to the owner in a picture before he said to build it. It is lit like the other tiles: the grey `filter` on `.splash-btn-doom` is gone.
- **The trailer is vaulted** (`DOOM_TRAILER_VAULTED` beside the tile's click handler, a row in THE VAULT's index, a line in `validate.js`'s ledger). `openDoomTrailer()`, `#trailerOverlay`, its styles and both video files are still there. `make-zip.ps1` leaves the `.mp4` out of the zip as well as the `.webm` (`$skipInZip`), which takes 17.7 MB off the download; turning the trailer back on means taking the `.mp4` off that list. The zip's `videos/` folder is empty, which is fine.
- **Esc cancels the warning card.** `endEventWarning` joined `ESC_CLOSES_LIKE_PAD_B`, so Escape presses its Cancel the way the pad's B does. It was a dev-menu card until now and had no Escape.
- **Still dev-menu only:** Complete and Undo Doom Event, and the DEV panel inside the event.
- **Not changed, and the owner was told each:** Sokovia is playable before the event; Hawkeye's quest ships in the same update as the event and nothing tells a player to finish it first; Melody's ghost fire, Slimer's slime and Garraka's Death Chill still fire without a sound; `sounds/DL-44.mp3` (his file for the canon blasters trial in the test copy) is in this folder, unused, and goes into the zip.
- **What was checked on v164 before the change and on v165 after it:** `validate.js` and `smoke.js` (duel, duo, `--shipped`). As a hosted build on a brand new save and on a save with every unlock but the event's: none of the 26 fighters with `arrivesWith` is on a grid, an opponent or in the backup pool, Scarlet Witch's Shop row is held back, Goose is not owned, the Ghostbusters toggle and music button are hidden, the dev menu's button is hidden, and nothing logs an error. The whole event, from the warning card to the save, by a scripted player on Normal who holds fire with auto-aim and rolls when the Nullifier glows: eight fights won with no loss, no error, and the save the same after a reload (headless numbers are a floor, as Testing says; the owner has played it by hand many times). The blast arrow ending from `holdarrow` to the save. `make-zip.ps1`, run from a copy that writes its zip somewhere else, and the unzipped game booted with no file missing.
- **How those probes ran**, since the owner's PC has no Playwright or Puppeteer: Node 24's own `WebSocket` talking the DevTools protocol to Chrome started with `--headless=new --remote-debugging-port=0` (the port is in the profile folder's `DevToolsActivePort`), a small static server that adds `window.__g = src => eval(src)` before `function newEndEventRun() {` in `game.js` as it is served (never on disk), and `--host-resolver-rules="MAP gl-probe.itch.zone 127.0.0.1"` with the page opened at that name, so the game takes itself for a hosted build. `requestAnimationFrame` runs normally that way, with no shim. The scripts were in the session's scratch folder and are not kept.

### Every emoji is an SVG icon (2026-11-14, game.js v166 to v168, styles v60, starfight v12)

The owner's ask: "i want to make svg icons for EVERY weapon in the game, unless the weapons share the same name and are the same weapon basically, in conclusion, i want to replace all emoji in the game with svg icons close to what icons there are today". Then "go ahead, but first, replace them, and then when youre done, replace those" (the drafts first, the improved drawings after), "skip the test" (the screen-by-screen check of v167 was not run), and "it looks really bland with the white icons, maybe color them". The rules are under **Icons, not emoji** at the top. What is not his words is a first pass he has not seen, and he was told which calls were mine.

- **The 144 drawings:** 82 weapons (every `WEAPON_LIBRARY` key but `wrench`, which wears the Material `build`; The Thing's and Ant-Man's weapons are both called Fists and share `wpn_fists`), 19 arenas and Kamino's title, the three seasons, the sprites and Goose, 20 contract icons, 5 Featured rules, 6 banner and heading icons and Starfight's 5 upgrades. **My choices, where the icon is a new shape and not the emoji redrawn:** the Lightsaber is one saber (crossed swords are Rematch), the Darksaber a blade, the Death Star the station (the skull is a fallen fighter), Mandalore a helmet, Wakanda a panther's head (the paw print went to the Vibranium Claws).
- **25 non-weapon rows wear a Google Material Symbol the owner downloaded himself** ("ill get all the ones that say google has them", then "the icons are in the folder from google, tell me if i missed anything"). Each keeps the symbol name the game already used, so no code changed, only the generated block in `index.html`: `arena_deepspace` is Google's planet, `arena_mustafar` volcano, `arena_hoth` landscape, `arena_coruscant` location_city, `arena_moseisley` sports_bar, `arena_naboo` account_balance, `arena_kashyyyk` park, `arena_endor` forest, `arena_petranaki` stadium, `arena_asgard` looks, `kamino` rainy, `burst` explosion, `glasses` eyeglasses_2 (the one he downloaded; the list said eyeglasses), `map` map, `heart_crack` heart_broken, `stopwatch` timer, `handshake` handshake, `crown` crown, `medal` military_tech, `sprout` psychiatry, `tornado` tornado, `heavy_shield` shield, `gift` redeem, `paw` pets, `heart` favorite. He missed `heart_broken` at first and added it a few minutes later ("heatr broken is there"), so every row that named a Google icon wears one. The table is the project's `icon-plan/material.json` (symbol name, Google's name, the path); `make_sprite.py` lets an entry there win over the drawing of the same name, and deleting the entry brings the drawing back, since `samples.json` keeps all 144. Google's outlines are lighter than some of the drawings they replaced: Fury's glasses are clear, not dark, and the HULK heart is an outline.
- **Where each kind is drawn:** roster buttons and the event pick tiles (`makeRosterButton`, `.roster-emoji`), the HUD portraits and the touch fire button (`innerHTML`, not `textContent`), the stat card, the Mastery row, the Armory and Kamino lists (`weaponIcon`), the arena buttons and season switches (markup in `index.html`; `arenaLabel()` reads the name beside the icon), contract and Featured rows (`icon:` fields through `glyphHtml`), the Featured banners and HUD chip (`setGlyphLabel`), the Shop's four headings, the Dossier's AXE and ARROWS rewards, the sprite lists and the sprite pickup on the canvas, Kamino's title, the dev menu, and Starfight's shop headings and upgrades (`shopIcon`, `tint`).
- **Sizes** are in `styles.css` beside `.ui-icon`: 1.5em in a roster button (the name's fit leaves 1.9em for the icon and its gap, so do not go past about 1.6em), 1.4em in a portrait ring, 40px on the touch fire button.
- **The dev menu** was tidied in the same change (his ask): see the dev menu paragraph.
- **Not run:** a screen-by-screen check of the contracts, the Shop's headings, the banners, the sprite pickup and Starfight's shop. `validate.js` and `smoke.js` passed on v167, and the roster, the opponent screen, the HUD and the dev menu were looked at. After the Google shapes went in (no script changed, so no cache-bust moved): `validate.js`, `smoke.js`, a sheet of the 25 beside the drawings they replaced, the arena row, the Dossier's contracts and Kamino's title.
- **Redrawing:** edit the drawing in the project's `icon-plan/samples.json` (inner SVG markup on the 24 grid, 1.5 stroke, round caps; a filled detail is `fill="currentColor" stroke="none"`), then `node fit.js`, then `python3 -I make_sprite.py <game folder>/index.html --svg-dir <game folder>/icons/drawn`. `names.json` there maps a drawing's key to its symbol name when it is not `wpn_<key>`. The plan page (`build_page.py`) reads the same file.

### The lightning pickup works for more weapons (2026-11-14, game.js v169)

The owner's ask: "also make the lightning pickup work for more weapons". It is the pickup drawn with a bolt, `'ammo'` in `PICKUP_TYPES`, four seconds of `ammoBoostUntil`. All it did was halve the gap between shots (`ammoBoostedCooldown`), which shows on a blaster and on nothing whose pace is set by something else. **Which weapons he meant is my reading**, and he was told: I took it as every weapon the boost did nothing visible for.

- **What runs at double speed now, beside the gap between shots** (`ammoBoostScale(e, now)`, 0.5 while boosted): a **reload** (all four places that set `reloadEndsAt`: `canFireWeapon`, `tickReload` for the one-round Pumpkin Launcher, `beginReloadIfNeeded`, the player's R), a **charged draw** (the Bow, Bowcaster, Computer and Repulsors; the player's block and `aiChargeReady`) and the **wait between blade throws** (`throwMeleeBlade`, 1400 ms to 700).
- **Taking the pickup mid-reload or mid-wait** halves the time left (`hastenForAmmoBoost`), once per boost: a second bolt taken while the first is running does not halve it again.
- **A draw is added up a frame at a time now** (`chargeShot.tickedAt`, `e.aiChargeTick`), not read off the clock since it began. That is what lets the boost double a draw already under way, and leaves what was drawn alone when the boost runs out.
- **Left alone on purpose:** the Nullifier (one shot per dodge cooldown is what makes it fair to face, and the AI goes looking for this pickup), the Beam (it already fires every frame, about 60 shots a second), a melee swing (the commitment already caps it at 260 ms) and the spread pickup.
- **Measured in a real fight, held fire for 4 s, plain against boosted:** blaster 10 and 19 shots, Submachine Gun 30 and 56 (it was about 35 before, the reload ate the boost), Minigun 35 and 61, Pumpkin Launcher 2 and 4, Warforged AR 27 and 35, the Beam 239 both ways. A Bow held for half a second is 42% drawn plain and 83% boosted; the Repulsors 48% and 95%. Reloads: Glock 2000 ms and 1000, Submachine Gun 2400 and 1200, Pumpkin Launcher 2600 and 1300, Warforged AR 3200 and 1600. A real bolt placed on a fighter who had just started a 2000 ms Glock reload cut it to 1000. `validate.js` and `smoke.js` pass. Not played by hand.

## Testing

`validate.js` covers the data. `smoke.js` covers the runtime, and both should
pass before an upload:

```
"/c/Program Files/nodejs/node.exe" validate.js
"/c/Program Files/nodejs/node.exe" smoke.js             # add --shipped for ?debug=0
"/c/Program Files/nodejs/node.exe" smoke.js --duo       # the same fight as a 2v2 (Rex and Dooku as partners)
```

`smoke.js` needs only Node and Edge or Chrome (`SMOKE_BROWSER` points it at one it
cannot find). On a fresh profile it plays the new-player path: checks the menu
opens already settled (the Snap is vaulted), enters the THANOS code to play the
Snap, checks no season card follows (also vaulted), then Freeplay, Anakin vs
Darth Maul on Mustafar, and 20 seconds of fighting.
It fails on any uncaught error or `console.error`, a menu button that never
shows up, or a clock that stops mid-round. It exits 0/1, prints the steps, and
saves the last arena frame as a PNG in the temp folder. **If a menu's buttons,
ids or `data-*` attributes change, update the probe in `smoke.js` to match.**
It is not loaded by `index.html`, so it needs no cache-bust.

For anything it does not cover, drive the real page the same way:
serve the folder over local HTTP, inject a probe script, and use headless Edge
with `--dump-dom`. `requestAnimationFrame` does **not** advance under
`--virtual-time-budget`, so shim it onto `setTimeout` or the game loop never
ticks.

The arena canvas is `#gameCanvas` — there is a second, blank canvas on the page
from the Snap intro. The canvas is not tainted, so a probe can export a real
frame with `toDataURL` and it can be viewed as an image.

The End Event cannot be played out by a scripted player holding the trigger
and expect the same numbers as a person: AI teammates do most of its work, so
headless timings are a floor and the deaths a ceiling. Its cutscenes can be
held on a frame with `EndEvent.seek(sec, true)` for screenshots.

Two traps worth repeating: seed a save to reach a feature and you may steer
around the branch that actual players hit, so also boot with no seed at all; and
a scripted player that holds the trigger is not skilled play, so damage readings
need a control fighter to compare against.

---

## Playtest reports

The owner playtests in Chrome with his playtest extension (`playtest-extension/`,
which had moved out of this folder to his `Downloads` by 10 Nov 2026; shortcuts Alt+Shift+1 pick an element, Alt+Shift+2 mark the screen,
Alt+Shift+3 note). Each bug or note becomes a `.json` plus a screenshot with a
pink box in `playtest-reports/<date>/`, and a playtest adds a readable
`playtest.md` log and, if recorded, 10-minute MP4 parts. When the owner says "check
my playtest", follow `playtest-reports/README.md`: read the newest logs and
reports, skip what `checked.md` lists, pull video frames with ffmpeg around each
bug's video time, then record what you handled in `checked.md`.

A report's `game` block is what the game showed when the screenshot was taken
(open screens by id, `inFight`, `paused`, file versions), its `target` is the
picked element (selector, rect, styles, outerHTML, `coveredBy`) or the boxed
area, and its `save.json` is the owner's save at that moment with the tester code
removed. The extension pauses a fight through `#touchPauseBtn`, reads
`#gameCanvas`, `#pauseOverlay` and `#messageOverlay`, and finds the game by
`#gameCanvas` or a `game.js` script tag, so renaming those ids needs a matching
change in `playtest-extension/content.js`.

---

## House style

The code is heavily commented, and the comments explain **why** — what was tried,
what broke, what the number is paying for. Match that. When you change a tuning
value or a design decision, update the comment that justifies it; a stale
rationale is worse than none.

The words the *player* reads are the opposite: plain and friendly, like a
person talking. No system or build talk ("3.0 ships the ladder", "key count
mismatch", "out of the commission pool", "Enabled/Disabled"), no internal
numbers in bios, and say "just for looks" rather than "cosmetic". The owner
asked for this on 2026-10-28, and a pass that day rewrote about 45 lines across
the Shop, Controls, Dossier, Settings, the Armory, Kamino and Starfight. The
dev menu's own text is exempt.
