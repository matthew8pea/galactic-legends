/*  STARFIGHT — ship-versus-ship dogfights
 *  ======================================
 *  Opened from the splash menu's Starfight tile (#btnStarfight in index.html,
 *  full width above the Halloween Event tile). It opens on a hangar: pick an
 *  owned ship and an opponent off that ship's ladder, then fly a 1v1 dogfight
 *  for credits. The Shop gains a Starfight section selling ships and upgrades
 *  (renderShopSection, called from the end of renderShopItems in game.js).
 *
 *  Two ladders (LADDERS). The Star Wars ships and the Milano fly the galaxy's
 *  five aces, Vulture Droid to Slave I. The Helicarrier 62 flies only in the
 *  atmosphere of Earth-616, against Loki's Hover Ship, Doom's Base and
 *  Galactus. Picking a ship in the hangar switches the opponent list to the
 *  ladder that ship flies.
 *
 *  The Doom Event reaches in here too (THE DOOM EVENT IN STARFIGHT): once it
 *  is finished, Loki's ship is off the Earth-616 ladder and the Green
 *  Goblin's glider flies in its place, and the Helicarrier's jets call in
 *  War Machine and Captain Marvel instead of Iron Man.
 *
 *  Why a file of its own. game.js is one 24,000-line closure that other work
 *  edits all the time, and this mode needs none of the fighter code: no
 *  roster, no weapons table, no Character. So it lives apart the way the Snap
 *  intro does, and reaches into the game only through the bridge game.js hands
 *  to init() — credits, the save envelope, sounds, music, announcements, key
 *  bindings and the Shop. The overlay, both canvases, the loop and the input
 *  are its own, mounted into .game-container the first time it opens.
 *
 *  Save: one key, galacticDuelStarfight (SAVE below), written through the
 *  game's saveVersioned/loadVersioned so a Save File export and Load Save
 *  carry it with everything else.
 *
 *  Load order: index.html loads this after game.js. game.js runs inside
 *  DOMContentLoaded, which fires only after every script has run, so
 *  window.Starfight already exists when game.js calls Starfight.init().
 */
window.Starfight = (function () {
    'use strict';

    // ── THE COMBAT ZONE ─────────────────────────────────────────
    // Bigger than any screen on purpose: the camera follows your ship, so the
    // fight is chasing and being chased rather than a duel in a box. The edge
    // pushes ships back (physics) and is drawn as a dashed line.
    const WORLD_W = 3200;
    const WORLD_H = 2200;
    // How much of the world the camera tries to show. The zoom is whatever
    // fits this into the overlay, clamped so a phone does not shrink the ships
    // to specks or a 4K monitor blow them up.
    const VIEW_W = 1250;
    const VIEW_H = 820;
    const BOLT_SPEED = 1150;
    const BOLT_LIFE = 0.95;          // s — about 1100 units of reach
    const SHIELD_DELAY = 2.5;        // s without a hit before shields recharge
    const BOOST_TIME = 0.55;         // s
    const COUNTDOWN = 3;             // s
    const FIRST_WIN_BONUS = 50;      // credits, once per ace
    const TAU = Math.PI * 2;

    // ── SHIP SHAPES ─────────────────────────────────────────────
    // Every hull is drawn from `parts`, top-down with the nose along +x, in
    // world units (a fighter is ~45 long). A poly with `mirror` is drawn twice,
    // the second time flipped across the centreline, so a ship is written as
    // its left half. `fill` names a colour in the ship's palette.
    function P(fill, pts, mirror) { return { t: 'poly', fill, pts, mirror: !!mirror }; }
    function C(fill, x, y, r) { return { t: 'circle', fill, x, y, r }; }
    // A regular n-sided outline: Doom's Base is built from octagons.
    function ngon(n, R, rot) {
        const pts = [];
        for (let i = 0; i < n; i++) {
            const a = rot + i * Math.PI * 2 / n;
            pts.push([Math.cos(a) * R, Math.sin(a) * R]);
        }
        return pts;
    }
    function rotPts(pts, a) {
        const c = Math.cos(a), s = Math.sin(a);
        return pts.map(([x, y]) => [x * c - y * s, x * s + y * c]);
    }
    function expandParts(parts) {
        const out = [];
        for (const p of parts) {
            out.push(p);
            if (p.mirror) out.push({ t: 'poly', fill: p.fill, pts: p.pts.map(([x, y]) => [x, -y]) });
        }
        return out;
    }

    // ── PLAYER SHIPS ────────────────────────────────────────────
    // The Torrent is free and always owned; the rest are sold in the Shop.
    // Prices sit against the Shop's fighters (Fox Elite 1200, Thanos 2000):
    // the Falcon is dear because its guns aim on their own (a turret), and the
    // Helicarrier 62 dearest because it is a turreted carrier with its own
    // ladder. `group` is the hangar row and Shop heading a ship sits under;
    // `ladder` (default 'galaxy') is which opponents it flies against.
    //
    // guns.pattern:  alt    — hardpoints take turns, `cd` between shots
    //                pair   — every hardpoint at once, `cd` between volleys
    //                quad   — every hardpoint at once in a small fan
    //                turret — fires where you aim, whichever way the hull points
    // conv is where wing guns converge, so wingtip lasers still meet ahead.
    // Optional: fan/spread (several bolts per hardpoint), speed, life and size
    // (slow, fat bolts, drawn as orbs) — Galactus's are all three.
    const SHIPS = {
        torrent: {
            id: 'torrent', name: 'V-19 Torrent', cost: 0, group: 'starwars',
            blurb: 'The clone starfighter every pilot learns on. Balanced, forgiving, two torpedoes.',
            colors: { body: '#e8ecf2', accent: '#2f6fd8', dark: '#5a6372', glass: '#16273a', line: '#3d4552', glow: '#7fc4ff' },
            r: 18, hull: 100, shield: 40, regen: 8, speed: 440, accel: 1000, turn: 5.2, boostCd: 3.0,
            guns: { dmg: 8, cd: 0.15, pattern: 'alt', points: [[6, -12], [6, 12]], conv: 460 },
            torps: 2, torpDmg: 40,
            cockpit: [8, 0, 4, 2.6], engines: [[-18, 0, 5]],
            parts: expandParts([
                P('dark', [[4, -5], [-8, -22], [-15, -22], [-12, -5]], true),
                P('accent', [[-6, -17], [-8, -22], [-15, -22], [-13.5, -17]], true),
                P('body', [[24, 0], [10, -5], [-14, -6], [-18, 0], [-14, 6], [10, 5]]),
                P('accent', [[15, -2.2], [2, -3], [2, 3], [15, 2.2]])
            ])
        },
        eta2: {
            id: 'eta2', name: 'Eta-2 Interceptor', cost: 350, group: 'starwars',
            blurb: "Anakin's Jedi interceptor. The fastest and sharpest-turning hull here, and the thinnest.",
            colors: { body: '#f2c230', accent: '#c79512', dark: '#3a3f47', glass: '#1a2230', line: '#5a4a10', glow: '#ffd36b' },
            r: 16, hull: 80, shield: 35, regen: 9, speed: 520, accel: 1200, turn: 6.4, boostCd: 2.4,
            guns: { dmg: 8, cd: 0.12, pattern: 'alt', points: [[10, -6], [10, 6]], conv: 420 },
            torps: 1, torpDmg: 40,
            cockpit: [5, 0, 4.5, 3.5], engines: [[-12, -3, 3.5], [-12, 3, 3.5]],
            parts: expandParts([
                P('dark', [[4, -6], [2, -24], [-10, -24], [-12, -6]], true),
                P('accent', [[2, -21], [2, -24], [-10, -24], [-10.5, -21]], true),
                P('body', [[20, 0], [4, -6], [-10, -5], [-12, 0], [-10, 5], [4, 6]])
            ])
        },
        arc170: {
            id: 'arc170', name: 'ARC-170', cost: 600, group: 'starwars',
            blurb: 'A heavy clone fighter. Wingtip cannons fire as a pair, and it carries three torpedoes.',
            colors: { body: '#e7e4dc', accent: '#b8322a', dark: '#4b4f57', glass: '#1a2533', line: '#535860', glow: '#ff9a7a' },
            r: 22, hull: 150, shield: 60, regen: 9, speed: 380, accel: 900, turn: 4.2, boostCd: 3.4,
            guns: { dmg: 8, cd: 0.24, pattern: 'pair', points: [[22, -24], [22, 24]], conv: 520 },
            torps: 3, torpDmg: 45,
            cockpit: [10, 0, 5, 2.6], engines: [[-14, -15, 4], [-14, 15, 4]],
            parts: expandParts([
                P('dark', [[-14, -4], [-22, -12], [-26, -12], [-22, -4]], true),
                P('body', [[6, -4], [2, -26], [-8, -26], [-14, -4]], true),
                P('accent', [[2, -22], [2, -26], [-8, -26], [-8.6, -22]], true),
                P('dark', [[22, -23], [2, -23], [2, -25.5], [22, -25.5]], true),
                P('body', [[28, 0], [14, -4], [-20, -4], [-24, 0], [-20, 4], [14, 4]]),
                P('accent', [[21, -1.5], [6, -2], [6, 2], [21, 1.5]])
            ])
        },
        ywing: {
            id: 'ywing', name: 'Y-wing Bomber', cost: 750, group: 'starwars',
            blurb: 'Slow and tough, with six torpedoes that hit harder than anyone else’s.',
            colors: { body: '#d8d2c2', accent: '#e0b13a', dark: '#55585e', glass: '#1b2430', line: '#5e5a50', glow: '#8fd0ff' },
            r: 22, hull: 190, shield: 70, regen: 8, speed: 330, accel: 800, turn: 3.6, boostCd: 3.6,
            guns: { dmg: 7, cd: 0.17, pattern: 'alt', points: [[24, -2], [24, 2]], conv: 500 },
            torps: 6, torpDmg: 55,
            cockpit: [12, 0, 4.5, 3], engines: [[-36, -18, 4.5], [-36, 18, 4.5]],
            parts: expandParts([
                P('dark', [[-2, -6], [-2, -18], [-8, -18], [-8, -6]], true),
                P('body', [[2, -21], [-34, -21], [-36, -18], [-34, -15], [2, -15]], true),
                P('accent', [[2, -21], [-6, -21], [-6, -15], [2, -15]], true),
                P('body', [[24, 0], [14, -7], [-6, -7], [-10, 0], [-6, 7], [14, 7]]),
                P('accent', [[18, -3], [8, -4], [8, 4], [18, 3]])
            ])
        },
        milano: {
            id: 'milano', name: 'The Milano', cost: 1000, group: 'marvel',
            blurb: "Star-Lord's ship. Four blasters in a fan, so near misses still land.",
            colors: { body: '#2c4f8e', accent: '#e8742c', dark: '#3a3d44', glass: '#17222f', line: '#1a2f55', glow: '#ffb070' },
            r: 21, hull: 140, shield: 60, regen: 10, speed: 460, accel: 1050, turn: 5.0, boostCd: 2.8,
            guns: { dmg: 6, cd: 0.34, pattern: 'quad', spread: 0.05, points: [[18, -6], [18, 6], [14, -12], [14, 12]], sound: 'quadBlasterShot' },
            torps: 2, torpDmg: 45,
            cockpit: [12, 0, 5, 3.4], engines: [[-24, -9, 4], [-24, 9, 4]],
            parts: expandParts([
                P('accent', [[6, -7], [-10, -27], [-18, -26], [-14, -7]], true),
                P('dark', [[-12, -9], [-24, -12], [-24, -6], [-16, -5]], true),
                P('body', [[26, 0], [12, -8], [-16, -9], [-22, 0], [-16, 9], [12, 8]]),
                P('accent', [[18, -2], [0, -3], [0, 3], [18, 2]])
            ])
        },
        falcon: {
            id: 'falcon', name: 'Millennium Falcon', cost: 1800, group: 'starwars',
            blurb: 'The fastest hunk of junk in the galaxy. Its quad turret fires wherever you aim, whichever way the hull is pointing.',
            colors: { body: '#b9bcc1', accent: '#8c9096', dark: '#5d6168', glass: '#1c2733', line: '#6e7278', glow: '#8fd8ff' },
            r: 32, hull: 260, shield: 110, regen: 12, speed: 410, accel: 950, turn: 3.8, boostCd: 3.0,
            guns: { dmg: 7, cd: 0.1, pattern: 'turret', points: [[-4, 0]], sound: 'quadBlasterShot' },
            torps: 4, torpDmg: 50,
            engines: [[-33, -14, 4], [-34.5, -7, 4], [-35, 0, 4], [-34.5, 7, 4], [-33, 14, 4]],
            parts: expandParts([
                P('body', [[34, -11], [14, -14], [14, -3], [34, -3]], true),
                C('body', -4, 0, 30),
                P('body', [[12, 22], [4, 31], [-6, 28], [2, 18]]),
                C('glass', 9, 27, 4.5),
                C('dark', -4, 0, 9),
                C('accent', -6, -15, 6),
                P('dark', [[-20, -2], [-32, -2], [-32, 2], [-20, 2]])
            ])
        },
        helicarrier: {
            id: 'helicarrier', name: 'Helicarrier 62', cost: 2500, group: 'marvel', ladder: 'earth616',
            // A function, read through blurbOf(): who answers the jets depends
            // on who the Doom Event left alive (callInNames).
            blurb: () => "S.H.I.E.L.D.'s flying aircraft carrier, with two deck turrets that fire wherever you aim. Brought down to 100 hull it launches ten S.H.I.E.L.D. jets, and they call in " + callInNames() + '.',
            colors: { body: '#6b747e', accent: '#1f3554', dark: '#3d444c', glass: '#16222e', line: '#2b3138', glow: '#9fd8ff', deck: '#4a525b', mark: '#dfe4ea' },
            r: 44, hull: 420, shield: 160, regen: 12, speed: 300, accel: 720, turn: 2.6, boostCd: 3.8,
            guns: { dmg: 6, cd: 0.16, pattern: 'turret', points: [[34, 0], [-30, 0]], sound: 'quadBlasterShot' },
            torps: 6, torpDmg: 50,
            // Its last stand (THE SQUADRON): at `at` hull, once a fight.
            squadron: { at: 100, jets: 10, suitEvery: 60 },
            engines: [[-64, -8, 5], [-64, 8, 5]],
            // Four lift fans on outriggers, drawn turning (drawRotors).
            rotors: [[38, -34, 16], [-34, -34, 16], [38, 34, 16], [-34, 34, 16]],
            parts: expandParts([
                P('dark', [[44, -12], [32, -12], [34, -24], [42, -24]], true),
                P('dark', [[-28, -12], [-40, -12], [-38, -24], [-30, -24]], true),
                P('body', [[66, 0], [58, -11], [40, -15], [-52, -15], [-62, -10], [-64, 0], [-62, 10], [-52, 15], [40, 15], [58, 11]]),
                // The flight deck, its centreline, and the island on the starboard edge.
                P('deck', [[58, -9], [-54, -9], [-54, 7], [58, 7]]),
                ...[50, 34, 18, 2, -14, -30, -46].map(x => P('mark', [[x, -1.6], [x - 8, -1.6], [x - 8, -0.2], [x, -0.2]])),
                P('accent', [[20, 9], [-8, 9], [-8, 15], [20, 15]]),
                P('glass', [[18, 10.8], [10, 10.8], [10, 13.4], [18, 13.4]])
            ])
        }
    };
    const SHIP_ORDER = ['torrent', 'eta2', 'arc170', 'ywing', 'falcon', 'milano', 'helicarrier'];
    const SHIP_GROUPS = [
        { id: 'starwars', name: 'Star Wars', shopIcon: 'rocket_launch', shop: 'STARFIGHT · STAR WARS SHIPS' },
        { id: 'marvel', name: 'Marvel', shopIcon: 'wpn_shield', shop: 'STARFIGHT · MARVEL SHIPS' }
    ];

    // ── SPACE FIELDS ────────────────────────────────────────────
    // Where each ace is fought. Pure scenery plus the asteroid count: rocks
    // block lasers and hurt to fly into, so a belt plays differently from open
    // orbit. A `sky` field is inside a planet's air instead: looking down at
    // the ground through drifting cloud (drawClouds), and nothing to hit.
    const FIELDS = {
        earth616:  { name: 'The Atmosphere of Earth-616', sky: true, rocks: 0 },
        ryloth:    { name: 'Ryloth Orbit', top: '#0a1730', bottom: '#02050c', nebula: '#3a6fd8',
                     planet: { x: 0.8, y: 0.78, r: 0.34, c1: '#e0ad66', c2: '#6e3f1c' }, rocks: 5 },
        belt:      { name: 'The Outer Belt', top: '#130d1c', bottom: '#030206', nebula: '#7a4bb0', rocks: 15 },
        naboo:     { name: 'Naboo Orbit', top: '#07172e', bottom: '#01040a', nebula: '#2fb3a0',
                     planet: { x: 0.16, y: 0.84, r: 0.38, c1: '#68aee8', c2: '#1f4d36' }, rocks: 6 },
        coruscant: { name: 'Above Coruscant', top: '#170c08', bottom: '#040203', nebula: '#d07a2a',
                     planet: { x: 0.5, y: 1.32, r: 0.8, c1: '#e8a85a', c2: '#3a2010', lights: true }, rocks: 4 },
        geonosis:  { name: 'Geonosis Rings', top: '#1a0907', bottom: '#050202', nebula: '#c0452a',
                     planet: { x: 0.86, y: 0.2, r: 0.2, c1: '#d0803e', c2: '#5a2a14', ring: true }, rocks: 17 }
    };

    // ── THE ACES ────────────────────────────────────────────────
    // Two ladders (LADDERS below): each ace opens when the one before it on
    // its ladder has been beaten once. `ai` is the whole personality —
    //   aim      radians of aim error at full tilt (it wanders, see controlAI)
    //   lead     how much of the intercept it actually leads by (1 = perfect)
    //   burst    shots per burst, `pause` seconds between bursts
    //   pref     range it likes to fight at; strafe how hard it circles
    //   evade    chance a hit makes it jink
    //   heavy    too big to dodge torpedoes
    // `pay` is credits per win, on the Shop's scale: a won series pays 10-40.
    // `special` is one trick of its own: cloak, seismic, illusion, salvo, beam.
    // `fighter` ties an ace to its pilot on the game's roster: it flies only
    // while that fighter is on it, and `inPlaceOf` names the ace whose rung it
    // takes when it does (THE DOOM EVENT IN STARFIGHT).
    // `noArticle` names say "Galactus", never "the Galactus" (see the()).
    const ENEMIES = {
        vulture: {
            id: 'vulture', name: 'Vulture Droid', pilot: 'Separatist droid brain', field: 'ryloth', pay: 15,
            colors: { body: '#8b7a62', accent: '#c4652a', dark: '#4a4036', glass: '#1a1a1a', line: '#3e3428', glow: '#ff8a4a' },
            r: 18, hull: 60, shield: 0, regen: 0, speed: 450, accel: 1050, turn: 4.4, boostCd: 3.4,
            guns: { dmg: 5, cd: 0.2, pattern: 'alt', points: [[12, -24], [12, 24]], conv: 420 },
            torps: 0, torpDmg: 0,
            ai: { aim: 0.2, lead: 0.6, burst: 3, pause: 1.0, pref: 380, strafe: 0.9, evade: 0.35 },
            engines: [[-14, 0, 4]],
            parts: expandParts([
                P('body', [[4, -5], [12, -26], [6, -30], [-6, -6]], true),
                P('accent', [[10, -22], [12, -26], [6, -30], [4.5, -26]], true),
                P('body', [[16, 0], [2, -7], [-12, -4], [-14, 0], [-12, 4], [2, 7]]),
                C('accent', -3, 0, 3)
            ])
        },
        trifighter: {
            id: 'trifighter', name: 'Droid Tri-Fighter', pilot: 'Separatist droid brain', field: 'belt', pay: 25,
            colors: { body: '#b9b7a8', accent: '#e23b2e', dark: '#6d6b60', glass: '#1a1a1a', line: '#55534a', glow: '#ff6a5a' },
            r: 18, hull: 100, shield: 0, regen: 0, speed: 420, accel: 1000, turn: 4.2, boostCd: 3.2,
            guns: { dmg: 6, cd: 0.18, pattern: 'alt', points: [[24, 0], [-11, -19], [-11, 19]], conv: 420 },
            torps: 2, torpDmg: 30,
            ai: { aim: 0.15, lead: 0.75, burst: 4, pause: 0.8, pref: 340, strafe: 0.8, evade: 0.4 },
            engines: [[-9, 0, 4]],
            parts: [
                P('dark', [[26, 0], [8, -3.4], [8, 3.4]]),
                P('dark', rotPts([[24, 0], [8, -3.2], [8, 3.2]], 2.094)),
                P('dark', rotPts([[24, 0], [8, -3.2], [8, 3.2]], -2.094)),
                C('body', 0, 0, 10),
                C('accent', 5, 0, 3.5)
            ]
        },
        scimitar: {
            id: 'scimitar', name: 'The Scimitar', pilot: 'Darth Maul', field: 'naboo', pay: 40,
            special: 'cloak',
            colors: { body: '#3b3b46', accent: '#a8232b', dark: '#24242c', glass: '#5a1010', line: '#15151a', glow: '#ff3b3b' },
            r: 22, hull: 120, shield: 50, regen: 8, speed: 450, accel: 1050, turn: 4.5, boostCd: 3.0,
            guns: { dmg: 7, cd: 0.17, pattern: 'alt', points: [[22, -4], [22, 4]], conv: 480 },
            torps: 2, torpDmg: 35,
            ai: { aim: 0.12, lead: 0.85, burst: 5, pause: 0.65, pref: 420, strafe: 1.0, evade: 0.55 },
            cockpit: [16, 0, 4, 2.4], engines: [[-26, -3, 3.5], [-26, 3, 3.5]],
            parts: expandParts([
                P('dark', [[-4, -6], [-12, -26], [-24, -26], [-20, -6]], true),
                P('body', [[34, 0], [14, -5], [-22, -7], [-26, 0], [-22, 7], [14, 5]]),
                P('accent', [[31, 0], [20, -2.2], [20, 2.2]])
            ])
        },
        soulless: {
            id: 'soulless', name: 'Soulless One', pilot: 'General Grievous', field: 'coruscant', pay: 50,
            colors: { body: '#8d877e', accent: '#6b4a2f', dark: '#4c4740', glass: '#1a1a1a', line: '#3a3530', glow: '#ffb070' },
            r: 21, hull: 150, shield: 60, regen: 8, speed: 430, accel: 1000, turn: 4.1, boostCd: 3.2,
            guns: { dmg: 6, cd: 0.42, pattern: 'quad', spread: 0.06, points: [[6, -22], [6, 22], [10, -6], [10, 6]] },
            torps: 2, torpDmg: 35,
            ai: { aim: 0.1, lead: 0.85, burst: 3, pause: 0.7, pref: 360, strafe: 0.9, evade: 0.45 },
            cockpit: [12, 0, 4.5, 3], engines: [[-20, 0, 5]],
            parts: expandParts([
                P('dark', [[0, -6], [-4, -24], [-14, -26], [-14, -6]], true),
                P('accent', [[-4, -20], [-4, -24], [-14, -26], [-14, -20]], true),
                P('body', [[32, 0], [12, -5], [-16, -7], [-20, 0], [-16, 7], [12, 5]])
            ])
        },
        slave1: {
            id: 'slave1', name: 'Slave I', pilot: 'Jango Fett', field: 'geonosis', pay: 70,
            special: 'seismic',
            colors: { body: '#3f5e48', accent: '#9b3b2a', dark: '#2d3a30', glass: '#1a2a2a', line: '#1f2c22', glow: '#ffcf6a' },
            r: 24, hull: 200, shield: 80, regen: 9, speed: 400, accel: 950, turn: 3.8, boostCd: 3.2,
            guns: { dmg: 8, cd: 0.3, pattern: 'pair', points: [[20, -8], [20, 8]], conv: 480 },
            torps: 3, torpDmg: 40,
            ai: { aim: 0.11, lead: 0.85, burst: 4, pause: 0.75, pref: 400, strafe: 0.9, evade: 0.5 },
            engines: [[-26, -6, 4], [-26, 6, 4]],
            parts: expandParts([
                P('dark', [[-12, -18], [-16, -32], [-26, -30], [-22, -14]], true),
                P('body', [[22, 0], [16, -13], [-2, -20], [-20, -15], [-26, 0], [-20, 15], [-2, 20], [16, 13]]),
                P('accent', [[18, -6], [8, -12], [8, 12], [18, 6]]),
                C('glass', 10, 0, 4)
            ])
        },

        // ── EARTH-616 ── the Helicarrier 62's ladder.
        lokiship: {
            id: 'lokiship', name: "Loki's Hover Ship", pilot: 'Loki, God of Mischief', field: 'earth616', pay: 60,
            fighter: 'loki',
            noArticle: true, special: 'illusion', bolt: '#8affc0',
            winLine: 'The real Loki goes down with the last of his tricks.',
            colors: { body: '#1f7a4a', accent: '#d9aa3a', dark: '#163a28', glass: '#0c1f15', line: '#0d2a1b', glow: '#8affc0' },
            r: 24, hull: 220, shield: 90, regen: 9, speed: 470, accel: 1100, turn: 4.6, boostCd: 2.8,
            guns: { dmg: 7, cd: 0.16, pattern: 'alt', points: [[18, -9], [18, 9]], conv: 460 },
            torps: 2, torpDmg: 35,
            ai: { aim: 0.12, lead: 0.85, burst: 5, pause: 0.7, pref: 400, strafe: 1.0, evade: 0.55 },
            cockpit: [6, 0, 5, 3.4], engines: [[-22, -6, 4], [-22, 6, 4]],
            parts: expandParts([
                // His helmet's horns, as two gold prongs sweeping forward.
                P('accent', [[6, -10], [20, -20], [36, -18], [24, -14], [12, -6]], true),
                P('dark', [[0, -8], [-8, -20], [-20, -20], [-16, -8]], true),
                P('body', [[26, 0], [10, -9], [-18, -9], [-24, 0], [-18, 9], [10, 9]]),
                P('accent', [[20, -2], [4, -3], [4, 3], [20, 2]])
            ])
        },
        // Loki's rung once the Doom Event has killed him. Smaller and quicker
        // than his ship, with no copies to hide among: it trails pumpkin bombs
        // (`special: 'seismic'` with `mine`, see dropMine) for whoever chases it.
        goblinglider: {
            id: 'goblinglider', name: 'Goblin Glider', pilot: 'The Green Goblin', field: 'earth616', pay: 60,
            fighter: 'greengoblin', inPlaceOf: 'lokiship',
            special: 'seismic', bolt: '#c8ff5a',
            mine: { pumpkin: true, color: '#ff9a2e', flash: '#ffd27a', dmg: 26, radius: 140, every: [4.5, 6.5] },
            winLine: 'The Green Goblin spins away on a burning glider.',
            colors: { body: '#5b2a86', accent: '#3fa34d', dark: '#2a1640', glass: '#ffd23a', line: '#1c0f2c', glow: '#ff9a3a', hood: '#7a3fb0' },
            r: 20, hull: 200, shield: 70, regen: 8, speed: 500, accel: 1200, turn: 5.0, boostCd: 2.6,
            guns: { dmg: 6, cd: 0.18, pattern: 'alt', points: [[14, -7], [14, 7]], conv: 440 },
            torps: 0, torpDmg: 0,
            ai: { aim: 0.13, lead: 0.8, burst: 4, pause: 0.7, pref: 340, strafe: 1.1, evade: 0.6 },
            engines: [[-21, -5, 3.5], [-21, 5, 3.5]],
            parts: expandParts([
                // A bat's wing each side, scalloped along the trailing edge.
                P('body', [[16, -3], [8, -15], [-3, -28], [-9, -21], [-7, -15], [-15, -12], [-13, -6], [-20, -3]], true),
                P('dark', [[8, -15], [-3, -28], [-5, -24], [4, -14]], true),
                P('dark', [[27, 0], [14, -4], [-18, -4], [-22, 0], [-18, 4], [14, 4]]),
                P('body', [[27, 0], [19, -2.6], [19, 2.6]]),
                // The Goblin himself, standing on it: shoulders, then the hood.
                P('accent', [[2, -7.5], [-6, -6.5], [-8, 0], [-6, 6.5], [2, 7.5], [4, 0]]),
                C('hood', -1, 0, 4.2),
                C('glass', 1.6, -1.5, 0.9), C('glass', 1.6, 1.5, 0.9)
            ])
        },
        doombase: {
            id: 'doombase', name: "Doom's Base", pilot: 'Doctor Doom', field: 'earth616', pay: 90,
            noArticle: true, special: 'salvo', bolt: '#8dff6a',
            winLine: "Doom's fortress falls out of the sky.",
            colors: { body: '#66726b', accent: '#2f8a3a', dark: '#343c37', glass: '#b6ff8a', line: '#1f2621', glow: '#8dff6a', stone: '#525b55' },
            r: 66, hull: 820, shield: 240, regen: 10, speed: 170, accel: 380, turn: 1.1, boostCd: 5,
            // A battery on each front tower; turrets, so it shoots past its own heading.
            guns: { dmg: 8, cd: 0.3, pattern: 'turret', points: [[42, -42], [42, 42]] },
            torps: 0, torpDmg: 0,
            ai: { aim: 0.08, lead: 0.85, burst: 5, pause: 0.8, pref: 560, strafe: 0.45, evade: 0.1, heavy: true },
            engines: [[-60, -42, 7], [-60, 42, 7], [-66, 0, 8]],
            parts: [
                P('dark', ngon(8, 60, Math.PI / 8)),
                P('stone', ngon(8, 52, Math.PI / 8)),
                P('dark', [[66, -16], [52, -20], [52, 20], [66, 16]]),
                C('dark', 42, -42, 16), C('dark', 42, 42, 16), C('dark', -42, -42, 16), C('dark', -42, 42, 16),
                C('accent', 42, -42, 9), C('accent', 42, 42, 9), C('accent', -42, -42, 9), C('accent', -42, 42, 9),
                // The keep: a steel octagon crossed in Latverian green round a lit core.
                P('body', ngon(8, 30, Math.PI / 8)),
                P('accent', [[24, -5], [-24, -5], [-24, 5], [24, 5]]),
                P('accent', [[5, -24], [-5, -24], [-5, 24], [5, 24]]),
                C('dark', 0, 0, 12),
                C('glass', 0, 0, 6)
            ]
        },
        galactus: {
            id: 'galactus', name: 'Galactus', pilot: 'Devourer of Worlds', field: 'earth616', pay: 150,
            noArticle: true, special: 'beam', bolt: '#d6a8ff', aura: '#b36bff',
            winLine: 'Galactus turns away from Earth-616. The planet is safe.',
            colors: { body: '#3550c8', accent: '#7b3fc4', dark: '#1f2b78', glass: '#e8d6ff', line: '#151d52', glow: '#d6a8ff', trim: '#e04fd0' },
            r: 92, hull: 1400, shield: 300, regen: 14, speed: 150, accel: 320, turn: 0.9, boostCd: 6,
            // Slow orbs of the Power Cosmic, three at a time.
            guns: { dmg: 15, cd: 0.75, pattern: 'turret', fan: 3, spread: 0.18, speed: 640, life: 1.9, size: 8, range: 1150, points: [[70, 0]] },
            torps: 0, torpDmg: 0,
            ai: { aim: 0.07, lead: 0.9, burst: 3, pause: 1.0, pref: 620, strafe: 0.5, evade: 0, heavy: true },
            engines: [[-120, -18, 7], [-120, 18, 7]],
            // Flying head first, seen from above: legs trailing, arms reaching
            // ahead, and the helmet's two great fins.
            parts: expandParts([
                P('dark', [[-48, -8], [-118, -24], [-126, -12], [-58, 2]], true),
                P('accent', [[-112, -26], [-128, -22], [-128, -8], [-118, -10]], true),
                P('body', [[34, 0], [26, -34], [0, -44], [-30, -42], [-56, -22], [-62, 0], [-56, 22], [-30, 42], [0, 44], [26, 34]]),
                P('dark', [[-36, -40], [-44, -38], [-44, 38], [-36, 40]]),
                P('accent', [[28, -30], [14, -58], [-12, -58], [-8, -36]], true),
                P('body', [[62, -40], [24, -58], [16, -46], [56, -30]], true),
                C('accent', 66, -36, 9), C('accent', 66, 36, 9),
                P('trim', [[20, 0], [4, -12], [-12, 0], [4, 12]]),
                P('accent', [[60, -12], [76, -40], [48, -30], [40, -14]], true),
                C('accent', 46, 0, 19),
                P('trim', [[64, 0], [52, -4], [52, 4]])
            ])
        }
    };
    // The ladders, in the order they are flown. A ship flies `ladder` if it
    // names one, else the galaxy. `order` is every ace that can ever stand on
    // the ladder: ladderOrder() is the ones standing on it right now, which
    // is what the hangar lists and what opens the next rung.
    const LADDERS = {
        galaxy:   { name: 'The galaxy', order: ['vulture', 'trifighter', 'scimitar', 'soulless', 'slave1'] },
        earth616: { name: 'Earth-616', order: ['lokiship', 'goblinglider', 'doombase', 'galactus'],
                    note: 'The Helicarrier 62 fights in the atmosphere of Earth-616.' }
    };
    const ENEMY_IDS = Object.values(LADDERS).flatMap(L => L.order);
    const NO_ARTICLE = new Set(Object.values(ENEMIES).filter(d => d.noArticle).map(d => d.name));
    const ILLUSION_TIME = 5.5;       // s — how long Loki's copies last

    // ── THE SQUADRON ────────────────────────────────────────────
    // The Helicarrier 62's last stand. Brought down to `squadron.at` hull it
    // launches its jets off the deck, once a fight. The jets call in a random
    // Iron Man mark as they launch, then another every `suitEvery` seconds
    // while any jet is still flying (after the Doom Event it is War Machine
    // and Captain Marvel who come: callInPool). Allies fly on your side with the aces'
    // own AI (controlAI), and the enemy splits its fire between you and them
    // (enemyTarget). Losing them costs nothing; losing the Helicarrier still
    // loses the fight.
    const SHIELD_JET = {
        id: 'shieldjet', name: 'S.H.I.E.L.D. Jet', ally: true, bolt: '#7fd0ff',
        colors: { body: '#3a4656', accent: '#c9d3de', dark: '#232b35', glass: '#16222e', line: '#1b222b', glow: '#7fd0ff' },
        r: 12, hull: 30, shield: 10, regen: 4, speed: 470, accel: 1100, turn: 5, boostCd: 3,
        guns: { dmg: 2, cd: 0.25, pattern: 'alt', points: [[8, -6], [8, 6]], conv: 380 },
        torps: 0, torpDmg: 0,
        ai: { aim: 0.15, lead: 0.75, burst: 3, pause: 1.3, pref: 340, strafe: 0.9, evade: 0.4 },
        cockpit: [8, 0, 3, 1.8], engines: [[-12, 0, 3]],
        parts: expandParts([
            P('body', [[4, -3], [-6, -13], [-11, -13], [-8, -3]], true),
            P('accent', [[-7.5, -11], [-6, -13], [-11, -13], [-10.4, -11]], true),
            P('dark', [[-6, -3], [-12, -7], [-13.5, -6], [-10, -2]], true),
            P('body', [[16, 0], [6, -3.5], [-10, -3.5], [-12, 0], [-10, 3.5], [6, 3.5]]),
            P('accent', [[11, -0.9], [-4, -1.1], [-4, 1.1], [11, 0.9]])
        ])
    };
    // Iron Man seen from above, flying head first: arms reaching ahead, legs
    // trailing on the boot jets. `k` scales him and `w` widens him (the
    // Hulkbuster is all shoulders).
    function ironParts(k, w) {
        const sc = pts => pts.map(([x, y]) => [x * k, y * k]);
        return expandParts([
            P('body', sc([[-5, -1.5 * w], [-19, -3.2 * w], [-21, -1], [-6, 0.5]]), true),
            P('accent', sc([[-16, -3 * w], [-21, -3.4 * w], [-22, -0.8], [-17, -0.6]]), true),
            P('body', sc([[13, -6.5 * w], [4, -8 * w], [3, -5.5 * w], [12, -4.5 * w]]), true),
            P('accent', sc([[16, -6.6 * w], [13, -7 * w], [12.5, -4.4 * w], [15.5, -4.6 * w]]), true),
            P('body', sc([[8, -5.5 * w], [-2, -6 * w], [-7, -3], [-7, 3], [-2, 6 * w], [8, 5.5 * w]])),
            P('chest', sc([[6.5, -3.6 * w], [-1, -4 * w], [-4, -1.6], [-4, 1.6], [-1, 4 * w], [6.5, 3.6 * w]])),
            P('accent', sc([[6, -6.2 * w], [2, -7.4 * w], [0, -5.2 * w], [4, -4.6 * w]]), true),
            C('body', 10.5 * k, 0, 3.4 * k * (w > 1 ? 1.15 : 1)),
            P('accent', sc([[13.6, 0], [10.6, -2.2], [9.2, 0], [10.6, 2.2]])),
            C('glass', 2 * k, 0, 1.9 * k)
        ]);
    }
    // Repulsors from both palms, and every few seconds the Unibeam: one
    // heavy bolt from the chest (allyTricks).
    // `who` is the name the callout and the HUD use, and `fighter` their id on
    // the game's roster: someone the roster has lost is not called (callInPool).
    // The two who are not Iron Man are built on the same body, with a gun,
    // a heavy shot and a sound of their own (`o.points`, `o.cd`, `o.sound`,
    // `o.bolt`, `o.heavy`, and `o.extra` for parts drawn over the suit).
    function ironMark(id, name, colors, o) {
        o = o || {};
        const k = o.k || 1.15, w = k > 1.4 ? 1.35 : 1;
        return {
            id, name, ally: true, bolt: o.bolt || '#cdf6ff',
            who: o.who || 'Iron Man', fighter: o.fighter || 'ironman', afterDoom: !!o.afterDoom, mark: !o.who,
            aura: o.aura || null,
            colors: Object.assign({ dark: '#2a2c33', glass: '#e6fbff', line: '#2a0f0d', glow: '#bff4ff' }, colors),
            r: Math.round(13 * k), hull: o.hull || 110, shield: o.shield || 40, regen: 8,
            speed: o.speed || 520, accel: 1200, turn: o.turn || 6, boostCd: 2.6,
            guns: { dmg: o.dmg || 4, cd: o.cd || 0.3, pattern: 'pair', points: o.points || [[16 * k, -6 * k * w], [16 * k, 6 * k * w]], conv: 380, sound: o.sound || 'repulsorShoot' },
            torps: 0, torpDmg: 0,
            unibeam: o.unibeam || 24,
            heavy: o.heavy || null,
            ai: { aim: 0.1, lead: 0.85, burst: o.burst || 3, pause: 0.9, pref: k > 1.4 ? 360 : 300, strafe: 1.0, evade: 0.5 },
            engines: [[-21 * k, -2.2 * k * w, 2.4 * k], [-21 * k, 2.2 * k * w, 2.4 * k]],
            parts: ironParts(k, w).concat(o.extra ? expandParts(o.extra(k, w)) : [])
        };
    }
    const IRON_MARKS = [
        ironMark('mk2', 'Mk 2', { body: '#c3c9d1', accent: '#8d949e', line: '#4a5059' }, { hull: 90, dmg: 3 }),
        ironMark('mk3', 'Mk 3', { body: '#b3201c', accent: '#e2b23a' }),
        ironMark('mk7', 'Mk 7', { body: '#c2261f', accent: '#f0c451', chest: '#8f1a16' }, { speed: 560 }),
        ironMark('mk42', 'Mk 42', { body: '#d6a42a', accent: '#a8261d' }, { speed: 560, turn: 6.6 }),
        ironMark('mk44', 'Mk 44 Hulkbuster', { body: '#b4231d', accent: '#d9a93a' }, { k: 1.75, hull: 260, shield: 60, speed: 400, turn: 4, dmg: 6, unibeam: 40 }),
        ironMark('mk50', 'Mk 50', { body: '#9c1416', accent: '#d8a523', chest: '#3a0b0e' }, { dmg: 5 }),
        ironMark('mk85', 'Mk 85', { body: '#a5181b', accent: '#e7b43c', chest: '#e7b43c' }, { hull: 140, dmg: 5 })
    ];

    // ── THE DOOM EVENT IN STARFIGHT ─────────────────────────────
    // The Doom Event (end-event.js) kills Iron Man and Loki and brings Captain
    // Marvel and the Green Goblin, and this mode follows the game's roster
    // rather than keeping a list of its own:
    //   · an ace with `fighter` flies only while that fighter is on the
    //     roster. Loki's ship goes when he does, and the Goblin Glider comes
    //     with the Green Goblin and takes that rung (`inPlaceOf`), so the
    //     ladder is three aces either way;
    //   · a win over either of two aces that share a rung opens the next one
    //     (rungBeaten), so nobody climbs the ladder twice;
    //   · the jets call whoever of CALL_INS is on the roster. `afterDoom`
    //     holds a call-in back until the event is finished whatever the
    //     roster says, because nothing here changes before it. War Machine
    //     and Captain Marvel both arrive with the event now, so for them it
    //     is a second lock on the same door. In the ending where Iron Man
    //     lives he keeps coming, and the two join him.
    // Both questions go to the game through the bridge (fighterOut,
    // doomEventOver), so Undo Doom Event in the dev menu puts everything back
    // by itself. Wins are kept under every ace's own id whatever is flying.
    const CALL_INS = IRON_MARKS.concat([
        // War Machine: Iron Man's body a size up in gunmetal, with the
        // cannon over his left shoulder. He fires it in long fast bursts, and
        // his heavy shot is a missile.
        ironMark('warmachine', 'War Machine', { body: '#5d646e', accent: '#2f343b', chest: '#444a53', line: '#1c1f24', glow: '#ffb070' }, {
            who: 'War Machine', fighter: 'warmachine', afterDoom: true,
            k: 1.3, hull: 180, shield: 50, speed: 480, turn: 5.4, dmg: 4, cd: 0.14, burst: 7, points: [[17, -7.2]], sound: 'minigun', bolt: '#ffb070',
            unibeam: 34, heavy: { color: '#ff9a4a', size: 6, speed: 1100, sound: 'dash', rate: 1.2 },
            extra: (k) => [
                P('dark', [[11 * k, -8.6], [-2 * k, -8.6], [-2 * k, -5.2], [11 * k, -5.8]]),
                P('accent', [[13 * k, -8], [11 * k, -8.4], [11 * k, -6], [13 * k, -6.4]])
            ]
        }),
        // Captain Marvel: no suit, so she is quick and glows, and her heavy
        // shot is a photon blast. Her blasts use the sound they have in the
        // main game (quadBlasterShot).
        ironMark('captainmarvel', 'Captain Marvel', { body: '#27408f', accent: '#c4302b', chest: '#b3262e', glass: '#ffe9a8', line: '#141f4a', glow: '#ffd76a', hair: '#e6c15a' }, {
            who: 'Captain Marvel', fighter: 'captainmarvel', afterDoom: true,
            k: 1.1, hull: 150, shield: 70, speed: 600, turn: 6.6, dmg: 6, sound: 'quadBlasterShot', bolt: '#ffe08a', aura: '#ffd76a',
            unibeam: 36, heavy: { color: '#fff0b8', size: 7, speed: 1300, sound: 'quadBlasterShot', rate: 0.7 },
            // Her own head, not a faceplate: fair hair, blown back.
            extra: (k) => [
                C('hair', 10.4 * k, 0, 3.5 * k),
                P('hair', [[9 * k, -3.2 * k], [3.5 * k, -2 * k], [2.5 * k, 0], [3.5 * k, 2 * k], [9 * k, 3.2 * k]])
            ]
        })
    ]);
    function fighterOut(id) {
        try { return !!(S.api && S.api.fighterOut && S.api.fighterOut(id)); } catch (e) { return false; }
    }
    function doomEventOver() {
        try { return !!(S.api && S.api.doomEventOver && S.api.doomEventOver()); } catch (e) { return false; }
    }
    // Who the jets can call right now. Never empty: with nobody left to ask
    // (which no save should reach) it is Iron Man, as it always was.
    function callInPool() {
        const pool = CALL_INS.filter(d => (!d.afterDoom || doomEventOver()) && !fighterOut(d.fighter));
        return pool.length ? pool : IRON_MARKS;
    }
    // "Iron Man", "War Machine and Captain Marvel", "Iron Man, War Machine and
    // Captain Marvel": for the Helicarrier's blurb.
    function callInNames() {
        const names = [...new Set(callInPool().map(d => d.who))];
        return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    }
    function blurbOf(def) { return typeof def.blurb === 'function' ? def.blurb() : def.blurb; }
    function aceFlies(id) {
        const d = ENEMIES[id];
        return !!d && !(d.fighter && fighterOut(d.fighter));
    }
    function ladderOrder(k) { return LADDERS[k] ? LADDERS[k].order.filter(aceFlies) : []; }
    // Beaten, or the ace it shares a rung with was.
    function rungBeaten(id) {
        if (save.beaten[id]) return true;
        const d = ENEMIES[id];
        if (d && d.inPlaceOf && save.beaten[d.inPlaceOf]) return true;
        return ENEMY_IDS.some(o => ENEMIES[o].inPlaceOf === id && !!save.beaten[o]);
    }
    // A pick can be left pointing at an ace that has stopped flying, or at a
    // rung that is shut again: the first rung is always a fair answer.
    function settlePicks() {
        for (const k of Object.keys(LADDERS)) {
            if (!aceOpen(save.picks[k])) save.picks[k] = ladderOrder(k)[0] || LADDERS[k].order[0];
        }
    }

    // ── UPGRADES ────────────────────────────────────────────────
    // Bought once per tier and fitted to whichever ship you fly, so buying a
    // new ship never strands what you have already paid for. Three tiers
    // each; the numbers are what each tier adds (see shipStats).
    const UPGRADES = [
        { id: 'lasers',    name: 'Laser Cannons',     icon: 'sf_cannons', tint: '#ff5a5a', desc: '+15% laser damage a tier.',                         costs: [150, 300, 600] },
        { id: 'shields',   name: 'Deflector Shields', icon: 'sf_shield', tint: '#7fd8ff', desc: '+25% shield strength and recharge a tier.',          costs: [150, 300, 600] },
        { id: 'engines',   name: 'Ion Engines',       icon: 'sf_engine', tint: '#ff9a3a', desc: '+8% top speed, +12% turning and a quicker boost a tier.', costs: [150, 300, 600] },
        { id: 'hull',      name: 'Reinforced Hull',   icon: 'sf_hull', tint: '#c9d4e6', desc: '+15% hull a tier.',                                 costs: [150, 300, 600] },
        { id: 'torpedoes', name: 'Torpedo Rack',      icon: 'sf_torpedo', tint: '#ffd23a', desc: '+1 proton torpedo and +10% blast a tier.',          costs: [120, 250, 500] }
    ];

    function shipStats(def, up) {
        const u = up || {};
        const L = u.lasers | 0, Sh = u.shields | 0, E = u.engines | 0, H = u.hull | 0, T = u.torpedoes | 0;
        return {
            hull: Math.round(def.hull * (1 + 0.15 * H)),
            shield: Math.round(def.shield * (1 + 0.25 * Sh)),
            regen: def.regen * (1 + 0.25 * Sh),
            speed: def.speed * (1 + 0.08 * E),
            accel: def.accel * (1 + 0.08 * E),
            turn: def.turn * (1 + 0.12 * E),
            boostCd: def.boostCd * (1 - 0.12 * E),
            dmg: def.guns.dmg * (1 + 0.15 * L),
            torps: (def.torps | 0) + T,
            torpDmg: (def.torpDmg || 40) * (1 + 0.1 * T)
        };
    }
    // What a gun line puts out per second if every bolt lands — the hangar's
    // Firepower bar, so a slow volley and a fast single gun compare fairly.
    function gunDps(def, st) {
        const g = def.guns;
        const perVolley = (g.pattern === 'alt' ? 1 : g.points.length) * (g.fan || 1);
        return st.dmg * perVolley / g.cd;
    }

    // ── SAVE ────────────────────────────────────────────────────
    // galacticDuelStarfight: { ships{id:true}, ship, upgrades{id:tier},
    //   beaten{aceId:wins}, wins, losses, picks{ladder:aceId} }.
    // Read defensively: a save is a file players edit by hand. Saves from the
    // Flight Test days carry flightTestPassed and a single `pick`; the first
    // is ignored, the second becomes the galaxy's pick.
    const SAVE_KEY = 'galacticDuelStarfight';
    function defaultSave() {
        const picks = {};
        for (const k of Object.keys(LADDERS)) picks[k] = LADDERS[k].order[0];
        return {
            ships: { torrent: true },
            ship: 'torrent',
            upgrades: { lasers: 0, shields: 0, engines: 0, hull: 0, torpedoes: 0 },
            beaten: {},
            wins: 0,
            losses: 0,
            picks
        };
    }
    let save = defaultSave();
    function loadSave() {
        const s = defaultSave();
        let raw = null;
        try { raw = S.api.load(SAVE_KEY); } catch (e) { raw = null; }
        if (raw && typeof raw === 'object') {
            if (raw.ships && typeof raw.ships === 'object') {
                for (const id of SHIP_ORDER) if (raw.ships[id] === true) s.ships[id] = true;
            }
            s.ships.torrent = true;
            if (typeof raw.ship === 'string' && s.ships[raw.ship]) s.ship = raw.ship;
            if (raw.upgrades && typeof raw.upgrades === 'object') {
                for (const u of UPGRADES) {
                    const v = raw.upgrades[u.id];
                    if (Number.isInteger(v)) s.upgrades[u.id] = Math.max(0, Math.min(u.costs.length, v));
                }
            }
            if (raw.beaten && typeof raw.beaten === 'object') {
                for (const id of ENEMY_IDS) {
                    const v = raw.beaten[id];
                    if (Number.isInteger(v) && v > 0) s.beaten[id] = Math.min(v, 1e6);
                }
            }
            if (Number.isInteger(raw.wins) && raw.wins >= 0) s.wins = Math.min(raw.wins, 1e7);
            if (Number.isInteger(raw.losses) && raw.losses >= 0) s.losses = Math.min(raw.losses, 1e7);
            if (typeof raw.pick === 'string' && ladderOf(raw.pick) === 'galaxy') s.picks.galaxy = raw.pick;
            if (raw.picks && typeof raw.picks === 'object') {
                for (const k of Object.keys(LADDERS)) {
                    const v = raw.picks[k];
                    if (typeof v === 'string' && ladderOf(v) === k) s.picks[k] = v;
                }
            }
        }
        save = s;
        settlePicks();
    }
    function persist() {
        try { S.api.save(SAVE_KEY, save); } catch (e) {}
    }
    function ladderOf(id) {
        for (const k of Object.keys(LADDERS)) if (LADDERS[k].order.includes(id)) return k;
        return null;
    }
    function shipLadder(def) { return (def && def.ladder) || 'galaxy'; }
    function currentLadder() { return shipLadder(SHIPS[save.ship]); }
    function currentPick() { return save.picks[currentLadder()]; }
    // Both read the ladder as it stands (ladderOrder), so an ace that is not
    // flying is never open and never "next".
    function aceOpen(id) {
        const order = ladderOrder(ladderOf(id));
        const i = order.indexOf(id);
        return i === 0 || (i > 0 && rungBeaten(order[i - 1]));
    }
    function nextAce(id) {
        const order = ladderOrder(ladderOf(id));
        const i = order.indexOf(id);
        return i >= 0 && i + 1 < order.length ? order[i + 1] : null;
    }

    // ── STATE ───────────────────────────────────────────────────
    const S = {
        api: null,
        mounted: false,
        open: false,
        screen: 'none',        // hangar | flight | pause | result | transition
        fight: null,
        raf: 0,
        lastTs: 0,
        fx: null,
        w: 0, h: 0, dpr: 1, zoom: 1,
        cam: { x: 0, y: 0 },
        shake: 0,
        stars: null,
        clouds: null,
        streaks: null,
        bg: null, bgKey: '',
        el: {},
        hud: {},
        touchMode: false
    };
    const input = {
        keys: {},
        mouseX: 0, mouseY: 0, mouseIn: false, mouseFire: false, mouseTorp: false,
        stick: null, aimTouch: null, touchBoost: false, touchTorp: false,
        aimSource: 'mouse', aim: 0,
        prevTorp: false, prevBoost: false, prevStart: false
    };

    // ── SMALL MATHS ─────────────────────────────────────────────
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const rand = (a, b) => a + Math.random() * (b - a);
    const easeOut = t => 1 - Math.pow(1 - t, 3);
    function angDiff(a, b) {
        let d = (a - b) % TAU;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        return d;
    }
    // Where to aim a bolt of speed s at something at relative position (px,py)
    // moving at relative velocity (vx,vy). Null when it cannot be caught.
    function intercept(px, py, vx, vy, s) {
        const a = vx * vx + vy * vy - s * s;
        const b = 2 * (px * vx + py * vy);
        const c = px * px + py * py;
        let t;
        if (Math.abs(a) < 1e-6) {
            if (Math.abs(b) < 1e-6) return null;
            t = -c / b;
        } else {
            const d = b * b - 4 * a * c;
            if (d < 0) return null;
            const r = Math.sqrt(d);
            const t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a);
            t = Math.min(t1, t2);
            if (t < 0) t = Math.max(t1, t2);
        }
        if (!(t > 0)) return null;
        return { x: px + vx * t, y: py + vy * t, t };
    }
    // Does the segment a->b pass within r of point c? Bolts move ~20 units a
    // frame, so a point test alone would let one skip clean through a fighter.
    function segHits(ax, ay, bx, by, cx, cy, r) {
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        let t = l2 > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / l2 : 0;
        t = clamp(t, 0, 1);
        const x = ax + dx * t - cx, y = ay + dy * t - cy;
        return x * x + y * y <= r * r;
    }
    function reducedMotion() { return document.body.classList.contains('reduced-motion'); }
    function perf() { try { return S.api.perf() || 'high'; } catch (e) { return 'high'; } }
    function sfx(name, gap, rate) { try { S.api.playSound(name, gap, rate); } catch (e) {} }
    function canvasFont() { try { return S.api.canvasFont() || 'Orbitron'; } catch (e) { return 'Orbitron'; } }
    function fmt(n) { return Math.round(n).toLocaleString(); }
    // "the Vulture Droid", but "The Scimitar" — never "the The Scimitar" —
    // and plain "Galactus" or "Doom's Base".
    function the(name) { return /^the /i.test(name) || NO_ARTICLE.has(name) ? name : 'the ' + name; }
    // Cloaked (the Scimitar) or hiding among copies (Loki): no lead pip, no
    // edge arrow, no torpedo lock, no pad lock-on.
    function hidden(F, s) {
        return !!(s && s.ai && (F.t < s.ai.cloakUntil || F.t < s.ai.illusionUntil));
    }

    // ── MOUNT ───────────────────────────────────────────────────
    // One overlay inside .game-container, above the Shop and every menu but
    // under the confirm dialog. Buttons only appear on the menu screens: the
    // HUD's pause chip and touch pads are divs, so the gamepad UI navigation
    // in game.js finds nothing to press while you are flying.
    function mount() {
        if (S.mounted) return true;
        const host = document.querySelector('.game-container') || document.body;
        const o = document.createElement('div');
        o.id = 'starfightOverlay';
        o.className = 'sf-overlay';
        o.setAttribute('aria-hidden', 'true');
        o.innerHTML = `
            <canvas class="sf-canvas"></canvas>
            <div class="sf-hud">
                <div class="sf-panel sf-panel-you">
                    <div class="sf-panel-name"><span class="sf-you-name"></span></div>
                    <div class="sf-bar sf-bar-shield" title="Shields"><i></i></div>
                    <div class="sf-bar sf-bar-hull" title="Hull"><i></i></div>
                    <div class="sf-panel-sub"><span class="sf-torps"></span><span class="sf-boost" title="Boost"><i></i></span></div>
                    <div class="sf-panel-squad" style="display: none; margin-top: 4px; font-size: 0.6rem; letter-spacing: 1px; color: #7fd0ff;"></div>
                </div>
                <div class="sf-centre">
                    <div class="sf-pause-chip" role="button" aria-label="Pause">${uiIcon('pause')}</div>
                </div>
                <div class="sf-panel sf-panel-foe">
                    <div class="sf-panel-name"><span class="sf-foe-name"></span></div>
                    <div class="sf-bar sf-bar-shield" title="Shields"><i></i></div>
                    <div class="sf-bar sf-bar-hull" title="Hull"><i></i></div>
                    <div class="sf-panel-sub"><span class="sf-foe-pilot"></span></div>
                </div>
            </div>
            <div class="sf-touch">
                <div class="sf-touch-btn sf-touch-boost" role="button" aria-label="Boost">BOOST</div>
                <div class="sf-touch-btn sf-touch-torp" role="button" aria-label="Torpedo">TORP</div>
            </div>
            <div class="sf-screen sf-hangar"></div>
            <div class="sf-screen sf-pause"></div>
            <div class="sf-screen sf-result"></div>
            <canvas class="sf-fx"></canvas>`;
        host.appendChild(o);
        const q = sel => o.querySelector(sel);
        S.el = {
            overlay: o,
            canvas: q('.sf-canvas'),
            fx: q('.sf-fx'),
            hangar: q('.sf-hangar'),
            pause: q('.sf-pause'),
            result: q('.sf-result'),
            pauseChip: q('.sf-pause-chip'),
            touchBoost: q('.sf-touch-boost'),
            touchTorp: q('.sf-touch-torp')
        };
        S.ctx = S.el.canvas.getContext('2d');
        S.fxCtx = S.el.fx.getContext('2d');
        const you = q('.sf-panel-you'), foe = q('.sf-panel-foe');
        S.hud = {
            youName: you.querySelector('.sf-you-name'),
            youShield: you.querySelector('.sf-bar-shield i'),
            youHull: you.querySelector('.sf-bar-hull i'),
            torps: you.querySelector('.sf-torps'),
            boost: you.querySelector('.sf-boost i'),
            squad: you.querySelector('.sf-panel-squad'),
            foeName: foe.querySelector('.sf-foe-name'),
            foePilot: foe.querySelector('.sf-foe-pilot'),
            foeShield: foe.querySelector('.sf-bar-shield i'),
            foeHull: foe.querySelector('.sf-bar-hull i'),
            cache: {}
        };
        wireInput();
        o.addEventListener('click', onOverlayClick);
        window.addEventListener('resize', () => { if (S.open) resize(); });
        S.mounted = true;
        return true;
    }

    function resize() {
        const o = S.el.overlay;
        const w = Math.max(1, o.clientWidth), h = Math.max(1, o.clientHeight);
        const cap = perf() === 'low' ? 1 : perf() === 'balanced' ? 1.5 : 2;
        const dpr = Math.min(cap, window.devicePixelRatio || 1);
        S.w = w; S.h = h; S.dpr = dpr;
        for (const c of [S.el.canvas, S.el.fx]) {
            c.width = Math.round(w * dpr);
            c.height = Math.round(h * dpr);
        }
        S.zoom = clamp(Math.min(w / VIEW_W, h / VIEW_H), 0.42, 1.3);
        S.bgKey = '';
    }

    function keepTabInside(e) {
        const o = S.el.overlay;
        const list = [...o.querySelectorAll('button, a[href], input, select, [tabindex]:not([tabindex="-1"])')]
            .filter(el => !el.disabled && el.getClientRects().length > 0);
        if (!list.length) { e.preventDefault(); return; }
        const first = list[0], last = list[list.length - 1];
        const a = document.activeElement;
        const inside = a && o.contains(a);
        if (e.shiftKey && (!inside || a === first)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (!inside || a === last)) { e.preventDefault(); first.focus(); }
    }

    function setScreen(name) {
        S.screen = name;
        S.el.overlay.dataset.screen = name;
        if (name === 'flight' || name === 'transition') {
            const a = document.activeElement;
            if (a && a !== document.body && S.el.overlay.contains(a)) a.blur();
        }
    }

    function openOverlay() {
        mount();
        if (!S.open) {
            S.open = true;
            const o = S.el.overlay;
            o.classList.remove('is-closing', 'show-world');
            o.classList.add('is-open');
            o.setAttribute('aria-hidden', 'false');
            resize();
            clearInput();
            S.lastTs = 0;
            if (!S.raf) S.raf = requestAnimationFrame(frame);
        }
    }

    function closeOverlay(after) {
        if (!S.open) { if (after) after(); return; }
        S.open = false;
        S.fx = null;
        S.fight = null;
        if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
        const o = S.el.overlay;
        o.classList.remove('is-open', 'show-world', 'is-closing');
        o.setAttribute('aria-hidden', 'true');
        o.dataset.screen = 'none';
        S.screen = 'none';
        clearInput();
        try { S.api.menuMusic(); } catch (e) {}
        if (after) after();
    }

    // The overlay fades rather than vanishing when you walk out of the hangar.
    function leaveToBase() {
        if (!S.open) return;
        const o = S.el.overlay;
        o.classList.add('is-closing');
        setTimeout(() => closeOverlay(), 230);
    }

    // ── THE SPLASH TILE ─────────────────────────────────────────
    // #btnStarfight on the splash menu opens the hangar (init wires it).
    function open() {
        if (!S.api || S.open) return;
        openHangar();
    }

    // ── FLOWS ───────────────────────────────────────────────────
    function openHangar() {
        openOverlay();
        S.fight = null;
        S.el.overlay.classList.remove('show-world');
        // The Doom Event may have been finished (or undone) since the save
        // was read: the ladder is asked again every time the hangar opens.
        settlePicks();
        renderHangar();
        setScreen('hangar');
        try { S.api.menuMusic(); } catch (e) {}
        focusFirst(S.el.hangar);
    }

    function launch(enemyId) {
        if (!ENEMIES[enemyId] || !aceOpen(enemyId)) return;
        const ladder = ladderOf(enemyId);
        if (ladder !== currentLadder()) return;
        save.picks[ladder] = enemyId;
        persist();
        S.el.overlay.classList.remove('show-world');
        const F = newFight(enemyId);
        setScreen('transition');
        // Into space by hyperspace; into a planet's sky by dropping through cloud.
        if (F.field.sky) {
            sfx('dash', 0, 0.55);
            runFx('skyDrop', 900, () => beginCountdown());
        } else {
            sfx('dash', 0, 0.7);
            runFx('jumpIn', 900, () => beginCountdown());
        }
    }

    function beginCountdown() {
        const F = S.fight;
        if (!F) return;
        S.el.overlay.classList.add('show-world');
        F.phase = 'countdown';
        F.countdownEnd = F.t + COUNTDOWN;
        setScreen('flight');
        try { S.api.playMusic(); } catch (e) {}
    }

    function pause() {
        if (S.screen !== 'flight' || !S.fight || S.fight.phase === 'over') return;
        clearInput();
        renderPause();
        setScreen('pause');
        focusFirst(S.el.pause);
    }
    function resume() {
        if (S.screen !== 'pause') return;
        clearInput();
        // B resumes from the pad and is also boost: count it (and the torpedo
        // buttons) as already down, so the press that resumed does not boost.
        input.prevBoost = true;
        input.prevTorp = true;
        setScreen('flight');
    }

    function back(source) {
        if (!S.open) return;
        switch (S.screen) {
            case 'hangar': leaveToBase(); break;
            case 'pause': resume(); break;
            case 'result': openHangar(); break;
            case 'flight':
                // Esc pauses; the pad's B is boost while flying, so its "back"
                // (game.js navBack) must not.
                if (source !== 'pad') pause();
                break;
            default: break;
        }
    }

    function onOverlayClick(e) {
        const t = e.target.closest('[data-act]');
        if (t && S.el.overlay.contains(t)) {
            const act = t.dataset.act;
            const arg = t.dataset.arg;
            switch (act) {
                case 'resume': resume(); break;
                case 'abort': openHangar(); break;
                case 'ship':
                    if (save.ships[arg]) { save.ship = arg; persist(); renderHangar(); focusAct(S.el.hangar, 'ship', arg); }
                    break;
                case 'foe':
                    if (aceOpen(arg)) { save.picks[ladderOf(arg)] = arg; persist(); renderHangar(); focusAct(S.el.hangar, 'foe', arg); }
                    break;
                case 'launch': launch(currentPick()); break;
                case 'again': launch(S.fight ? S.fight.enemy.def.id : currentPick()); break;
                case 'next': if (arg && aceOpen(arg)) launch(arg); break;
                case 'hangar': openHangar(); break;
                case 'base': leaveToBase(); break;
                case 'shop':
                    // Closing the Shop brings you back here.
                    closeOverlay(() => { try { S.api.openShop(() => open()); } catch (err) {} });
                    break;
                default: break;
            }
            return;
        }
        if (e.target === S.el.pauseChip) pause();
    }

    function focusFirst(root) {
        setTimeout(() => {
            const b = root.querySelector('button:not(:disabled)');
            if (b && S.open) { try { b.focus({ preventScroll: true }); } catch (e) {} }
        }, 0);
    }
    function focusAct(root, act, arg) {
        const b = root.querySelector(`[data-act="${act}"][data-arg="${arg}"]`);
        if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} }
    }

    // ── A FIGHT ─────────────────────────────────────────────────
    function makeShip(def, side, st, x, y, angle) {
        return {
            def, side, x, y, vx: 0, vy: 0, angle, aim: angle,
            r: def.r,
            hull: st.hull, hullMax: st.hull,
            shield: st.shield, shieldMax: st.shield, regen: st.regen,
            speed: st.speed, accel: st.accel, turn: st.turn, boostCd: st.boostCd,
            dmg: st.dmg, torps: st.torps, torpsMax: st.torps, torpDmg: st.torpDmg,
            inX: 0, inY: 0,
            gunReadyAt: 0, gunIdx: 0, torpReadyAt: 0,
            boostUntil: -1, boostReadyAt: 0,
            lastHitAt: -99, hitFlash: 0, shieldFlash: 0,
            trailAt: 0,
            alive: true,
            ai: def.ai ? {
                strafeDir: Math.random() < 0.5 ? -1 : 1, strafeSwitchAt: 0,
                aimErr: 0, aimErrAt: 0,
                burstLeft: def.ai.burst, burstReadyAt: 0,
                torpReadyAt: 5 + Math.random() * 3,
                jinkUntil: -1, jinkDir: 1, evadeReadyAt: 0,
                cloakUntil: -1, cloakReadyAt: 6,
                mineReadyAt: 5,
                illusionUntil: -1, illusionReadyAt: 6,
                salvoReadyAt: 4,
                beamReadyAt: 5
            } : null
        };
    }

    function newFight(enemyId) {
        const pDef = SHIPS[save.ship] || SHIPS.torrent;
        const pStats = shipStats(pDef, save.upgrades);
        const eDef = ENEMIES[enemyId];
        const eStats = shipStats(eDef, null);
        const field = FIELDS[eDef.field] || FIELDS.ryloth;
        const F = {
            field,
            t: 0, phase: 'countdown', countdownEnd: COUNTDOWN, fightStart: 0,
            overAt: 0, result: null, resultShown: false, slowUntil: -1,
            bolts: [], torps: [], mines: [], parts: [], rocks: [],
            decoys: [], beams: [], allies: [], squad: null, callout: null,
            shots: 0, hits: 0,
            gained: 0, firstWin: false, unlockedNext: null
        };
        F.player = makeShip(pDef, 'player', pStats, WORLD_W * 0.35, WORLD_H * 0.5, 0);
        F.enemy = makeShip(eDef, 'enemy', eStats, WORLD_W * 0.65, WORLD_H * 0.5, Math.PI);
        F.ships = [F.player, F.enemy];
        F.rocks = makeRocks(field.rocks, F.ships);
        S.fight = F;
        S.cam.x = F.player.x + 120;
        S.cam.y = F.player.y;
        S.shake = 0;
        input.aim = 0;
        clearInput();
        return F;
    }

    function makeRocks(n, ships) {
        const rocks = [];
        for (let i = 0; i < n; i++) {
            for (let tries = 0; tries < 40; tries++) {
                const r = rand(28, 88);
                const x = rand(160, WORLD_W - 160), y = rand(160, WORLD_H - 160);
                if (ships.some(s => Math.hypot(s.x - x, s.y - y) < r + 280)) continue;
                if (rocks.some(o => Math.hypot(o.x - x, o.y - y) < r + o.r + 60)) continue;
                const pts = [];
                const k = 9 + (Math.random() * 4 | 0);
                for (let j = 0; j < k; j++) pts.push(rand(0.78, 1.06));
                rocks.push({
                    x, y, r, pts,
                    vx: rand(-12, 12), vy: rand(-12, 12),
                    ang: rand(0, TAU), spin: rand(-0.25, 0.25),
                    shade: rand(0.8, 1.15)
                });
                break;
            }
        }
        return rocks;
    }

    // Recording happens the moment a ship dies, not when the result screen is
    // dismissed, so closing the tab on the result screen keeps the win.
    function recordResult(F) {
        const id = F.enemy.def.id;
        if (F.result === 'win') {
            const first = !save.beaten[id];
            // Asked before the win is written: the Goblin Glider's first win
            // opens nothing for someone who had already beaten Loki.
            const next = nextAce(id);
            const opens = !!next && !aceOpen(next);
            save.beaten[id] = (save.beaten[id] || 0) + 1;
            save.wins += 1;
            F.firstWin = first;
            F.unlockedNext = opens ? next : null;
            const pay = (F.enemy.def.pay || 0) + (first ? FIRST_WIN_BONUS : 0);
            try { F.gained = S.api.award(pay); } catch (e) { F.gained = 0; }
            // Tells the game who went down, for its achievements (World Saver).
            try { if (S.api.won) S.api.won(id); } catch (e) {}
            if (F.unlockedNext) save.picks[ladderOf(id)] = F.unlockedNext;
        } else {
            save.losses += 1;
        }
        persist();
    }

    // ── INPUT ───────────────────────────────────────────────────
    function clearInput() {
        input.keys = {};
        input.mouseFire = false;
        input.mouseTorp = false;
        input.stick = null;
        input.aimTouch = null;
        input.touchBoost = false;
        input.touchTorp = false;
    }

    function binding(action) {
        try { return S.api.keyBindings()[action]; } catch (e) { return null; }
    }
    function held(action) {
        const k = binding(action);
        return !!(k && input.keys[k]);
    }
    function keyName(e) {
        try { return S.api.normalizeKey(e); } catch (err) { return e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key; }
    }

    function wireInput() {
        // Capture on window runs before every key handler game.js has (they sit
        // on document and on window's bubble), so while a sortie is in the air
        // nothing behind the overlay hears the keys. Menus leave keys alone
        // apart from Esc, so Enter and Space still press buttons there.
        window.addEventListener('keydown', e => {
            if (!S.open) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) back('key');
                return;
            }
            // Tab stays inside the overlay: the splash menu is still on the page
            // underneath, and Shift+Tab used to walk focus onto its tiles.
            if (e.key === 'Tab' && S.screen !== 'flight' && S.screen !== 'transition') { keepTabInside(e); return; }
            if (S.screen !== 'flight' && S.screen !== 'transition') return;
            e.stopPropagation();
            const k = keyName(e);
            if (!k) return;
            const flightKeys = ['up', 'down', 'left', 'right', 'fire', 'interact', 'dodge', 'throw'].map(binding);
            if (flightKeys.includes(k) || k.startsWith('Arrow') || k === ' ') e.preventDefault();
            input.keys[k] = true;
        }, true);
        window.addEventListener('keyup', e => {
            if (!S.open) return;
            const k = keyName(e);
            if (k) input.keys[k] = false;
            if (S.screen === 'flight' || S.screen === 'transition') e.stopPropagation();
        }, true);
        window.addEventListener('blur', () => { if (S.open) clearInput(); });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && S.open && S.screen === 'flight') pause();
        });

        const cv = S.el.canvas;
        const local = e => {
            const r = cv.getBoundingClientRect();
            return { x: e.clientX - r.left, y: e.clientY - r.top };
        };
        cv.addEventListener('mousemove', e => {
            const p = local(e);
            input.mouseX = p.x; input.mouseY = p.y; input.mouseIn = true;
            input.aimSource = 'mouse';
        });
        cv.addEventListener('mouseleave', () => { input.mouseIn = false; });
        cv.addEventListener('mousedown', e => {
            const p = local(e);
            input.mouseX = p.x; input.mouseY = p.y; input.mouseIn = true;
            input.aimSource = 'mouse';
            if (e.button === 0) input.mouseFire = true;
            if (e.button === 2) input.mouseTorp = true;
            e.preventDefault();
        });
        window.addEventListener('mouseup', e => {
            if (e.button === 0) input.mouseFire = false;
            if (e.button === 2) input.mouseTorp = false;
        });
        cv.addEventListener('contextmenu', e => e.preventDefault());

        // Touch: the left part of the screen is a floating stick wherever the
        // thumb lands; anywhere else aims at the finger and fires while held.
        const touchOpts = { passive: false };
        cv.addEventListener('touchstart', e => {
            e.preventDefault();
            setTouchMode(true);
            const r = cv.getBoundingClientRect();
            for (const t of e.changedTouches) {
                const x = t.clientX - r.left, y = t.clientY - r.top;
                if (x < S.w * 0.42 && !input.stick) {
                    input.stick = { id: t.identifier, sx: x, sy: y, x, y, dx: 0, dy: 0 };
                } else if (!input.aimTouch) {
                    input.aimTouch = { id: t.identifier, x, y };
                    input.aimSource = 'touch';
                }
            }
        }, touchOpts);
        cv.addEventListener('touchmove', e => {
            e.preventDefault();
            const r = cv.getBoundingClientRect();
            for (const t of e.changedTouches) {
                const x = t.clientX - r.left, y = t.clientY - r.top;
                if (input.stick && t.identifier === input.stick.id) {
                    const s = input.stick;
                    s.x = x; s.y = y;
                    let dx = (x - s.sx) / 55, dy = (y - s.sy) / 55;
                    const m = Math.hypot(dx, dy);
                    if (m > 1) { dx /= m; dy /= m; }
                    s.dx = dx; s.dy = dy;
                } else if (input.aimTouch && t.identifier === input.aimTouch.id) {
                    input.aimTouch.x = x; input.aimTouch.y = y;
                }
            }
        }, touchOpts);
        const endTouch = e => {
            for (const t of e.changedTouches) {
                if (input.stick && t.identifier === input.stick.id) input.stick = null;
                if (input.aimTouch && t.identifier === input.aimTouch.id) input.aimTouch = null;
            }
        };
        cv.addEventListener('touchend', endTouch);
        cv.addEventListener('touchcancel', endTouch);
        const pad = (el, key) => {
            el.addEventListener('pointerdown', e => { e.preventDefault(); input[key] = true; });
            el.addEventListener('pointerup', () => { input[key] = false; });
            el.addEventListener('pointerleave', () => { input[key] = false; });
            el.addEventListener('pointercancel', () => { input[key] = false; });
        };
        pad(S.el.touchBoost, 'touchBoost');
        pad(S.el.touchTorp, 'touchTorp');
    }

    function setTouchMode(on) {
        if (S.touchMode === on) return;
        S.touchMode = on;
        S.el.overlay.classList.toggle('touch', on);
    }

    function readPad() {
        let pads = [];
        try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return null; }
        let pad = null;
        for (const p of pads) {
            if (p && p.connected) { pad = p; if (p.mapping === 'standard') break; }
        }
        if (!pad) return null;
        const ax = i => { const v = pad.axes[i] || 0; return Math.abs(v) < 0.22 ? 0 : v; };
        const b = i => !!(pad.buttons[i] && pad.buttons[i].pressed);
        let mx = ax(0), my = ax(1);
        if (b(14)) mx -= 1;
        if (b(15)) mx += 1;
        if (b(12)) my -= 1;
        if (b(13)) my += 1;
        return {
            mx, my, ax: ax(2), ay: ax(3),
            fire: b(0) || b(7),
            torp: b(2) || b(3) || b(6),
            boost: b(1) || b(4) || b(5),
            start: b(9),
            any: mx !== 0 || my !== 0 || pad.buttons.some(x => x && x.pressed)
        };
    }

    // ── THE LOOP ────────────────────────────────────────────────
    function frame(ts) {
        S.raf = requestAnimationFrame(frame);
        const dt = S.lastTs ? Math.min(0.05, (ts - S.lastTs) / 1000) : 0;
        S.lastTs = ts;
        const pad = readPad();
        if (pad) {
            if (pad.start && !input.prevStart) {
                if (S.screen === 'flight') pause();
                else if (S.screen === 'pause') resume();
            }
            input.prevStart = pad.start;
            if (pad.any && S.screen === 'flight') setTouchMode(false);
        }
        S.pad = pad;
        const F = S.fight;
        if (F) {
            if (S.screen === 'flight' || S.screen === 'transition') {
                const scale = F.t < F.slowUntil ? 0.35 : 1;
                update(F, dt * scale, S.screen === 'flight');
            }
            draw(F);
            syncHud(F);
        }
        drawFx(ts);
    }

    function update(F, dt, live) {
        if (dt <= 0) return;
        F.t += dt;
        if (F.phase === 'countdown' && live && F.t >= F.countdownEnd) {
            F.phase = 'fight';
            F.fightStart = F.t;
            sfx('dash', 0, 1.2);
        }
        const fighting = F.phase === 'fight';
        controlPlayer(F, dt, fighting && live);
        if (fighting && live) {
            controlAI(F, F.enemy, enemyTarget(F), dt);
            for (const a of F.allies) {
                if (!a.alive) continue;
                controlAI(F, a, F.enemy, dt);
                allyTricks(F, a);
            }
            updateSquadron(F);
        } else {
            for (const s of F.ships) if (s !== F.player) { s.inX = 0; s.inY = 0; }
        }
        for (const s of F.ships) if (s.alive) physics(F, s, dt);
        updateDecoys(F, dt, fighting && live);
        updateBeams(F, dt, fighting);
        collide(F, dt);
        updateBolts(F, dt);
        updateTorps(F, dt);
        updateMines(F, dt);
        for (const s of F.ships) {
            if (!s.alive) continue;
            if (s.shieldMax > 0 && F.t - s.lastHitAt > SHIELD_DELAY) s.shield = Math.min(s.shieldMax, s.shield + s.regen * dt);
            s.hitFlash = Math.max(0, s.hitFlash - dt);
            s.shieldFlash = Math.max(0, s.shieldFlash - dt);
        }
        for (const r of F.rocks) {
            r.x += r.vx * dt; r.y += r.vy * dt; r.ang += r.spin * dt;
            if (r.x < r.r || r.x > WORLD_W - r.r) r.vx = -r.vx;
            if (r.y < r.r || r.y > WORLD_H - r.r) r.vy = -r.vy;
        }
        updateParticles(F, dt);
        S.shake = Math.max(0, S.shake - dt * 30);
        updateCamera(F, dt);
        if (F.phase === 'over' && !F.resultShown && F.t >= F.overAt) {
            F.resultShown = true;
            showResult(F);
        }
    }

    // ── THE PLAYER ──────────────────────────────────────────────
    function controlPlayer(F, dt, live) {
        const p = F.player;
        if (!p.alive) return;
        let ix = 0, iy = 0;
        const k = input.keys;
        if (held('up') || k.ArrowUp) iy -= 1;
        if (held('down') || k.ArrowDown) iy += 1;
        if (held('left') || k.ArrowLeft) ix -= 1;
        if (held('right') || k.ArrowRight) ix += 1;
        const pad = S.pad;
        if (pad) { ix += pad.mx; iy += pad.my; }
        if (input.stick) { ix += input.stick.dx; iy += input.stick.dy; }
        const m = Math.hypot(ix, iy);
        if (m > 1) { ix /= m; iy /= m; }

        // Aim: the mouse, the right stick, or the finger, whichever spoke last.
        if (pad && (pad.ax || pad.ay) && Math.hypot(pad.ax, pad.ay) > 0.3) {
            input.aimSource = 'pad';
            input.aim = Math.atan2(pad.ay, pad.ax);
        } else if (input.aimSource === 'pad' && (ix || iy)) {
            input.aim = Math.atan2(iy, ix);
        } else if (input.aimSource === 'touch' && input.aimTouch) {
            const sp = worldToScreen(p.x, p.y);
            input.aim = Math.atan2(input.aimTouch.y - sp.y, input.aimTouch.x - sp.x);
        } else if (input.aimSource === 'mouse' && input.mouseIn) {
            const wp = screenToWorld(input.mouseX, input.mouseY);
            input.aim = Math.atan2(wp.y - p.y, wp.x - p.x);
        }
        // A pad cannot aim as finely as a mouse, so it gets the nudge the main
        // game's auto-aim gives: within ~10 degrees of the target, it locks on.
        let aim = input.aim;
        if (input.aimSource === 'pad' && F.enemy.alive && !hidden(F, F.enemy)) {
            const to = Math.atan2(F.enemy.y - p.y, F.enemy.x - p.x);
            if (Math.abs(angDiff(to, aim)) < 0.18) aim = to;
        }
        p.aim = aim;

        if (!live) {
            p.inX = 0; p.inY = 0;
            turnToward(p, aim, p.turn * dt);
            input.prevTorp = true;   // a press held through the countdown does not fire on GO
            input.prevBoost = true;
            return;
        }
        p.inX = ix; p.inY = iy;
        turnToward(p, aim, p.turn * dt);

        const fire = held('fire') || input.mouseFire || (pad && pad.fire) || !!input.aimTouch;
        const torp = held('interact') || held('throw') || input.mouseTorp || (pad && pad.torp) || input.touchTorp;
        const boost = held('dodge') || (pad && pad.boost) || input.touchBoost;
        if (fire) tryFire(F, p, aim, leadPoint(F));
        if (torp && !input.prevTorp) tryTorpedo(F, p, F.enemy);
        if (boost && !input.prevBoost) tryBoost(F, p);
        input.prevTorp = !!torp;
        input.prevBoost = !!boost;
    }

    // Where the player's bolts would meet the enemy if it holds its course:
    // the lead pip, and the point the gun assist bends bolts towards.
    function leadPoint(F) {
        const p = F.player, e = F.enemy;
        if (!p.alive || !e.alive || hidden(F, e)) return null;
        const g = p.def.guns;
        const ip = intercept(e.x - p.x, e.y - p.y, e.vx - p.vx, e.vy - p.vy, g.speed || BOLT_SPEED);
        if (!ip || ip.t > (g.life || BOLT_LIFE)) return null;
        return { x: p.x + ip.x, y: p.y + ip.y };
    }

    function turnToward(s, target, step) {
        const d = angDiff(target, s.angle);
        s.angle += clamp(d, -step, step);
    }

    function physics(F, s, dt) {
        const boosting = F.t < s.boostUntil;
        const maxV = s.speed * (boosting ? 1.85 : 1);
        const acc = s.accel * (boosting ? 2.4 : 1);
        let ix = s.inX, iy = s.inY;
        // A boost with no direction held goes where the nose points.
        if (boosting && Math.hypot(ix, iy) < 0.1) { ix = Math.cos(s.angle); iy = Math.sin(s.angle); }
        s.vx += ix * acc * dt;
        s.vy += iy * acc * dt;
        const drag = (ix || iy) ? 0.55 : 1.5;
        const k = Math.max(0, 1 - drag * dt);
        s.vx *= k; s.vy *= k;
        const v = Math.hypot(s.vx, s.vy);
        if (v > maxV) {
            const nv = v + (maxV - v) * Math.min(1, dt * 5);
            s.vx *= nv / v; s.vy *= nv / v;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        // The edge of the combat zone pushes back, softly and then not softly.
        const m = 60;
        if (s.x < m) s.vx += (m - s.x) * 5 * dt;
        if (s.x > WORLD_W - m) s.vx -= (s.x - (WORLD_W - m)) * 5 * dt;
        if (s.y < m) s.vy += (m - s.y) * 5 * dt;
        if (s.y > WORLD_H - m) s.vy -= (s.y - (WORLD_H - m)) * 5 * dt;
        s.x = clamp(s.x, -160, WORLD_W + 160);
        s.y = clamp(s.y, -160, WORLD_H + 160);
        // Engine trail
        const thrust = Math.min(1, Math.hypot(ix, iy)) + (boosting ? 1 : 0);
        if (thrust > 0.1 && F.t >= s.trailAt && s.def.engines) {
            s.trailAt = F.t + (s.ally ? 0.07 : perf() === 'low' ? 0.05 : 0.025);
            const c = Math.cos(s.angle), si = Math.sin(s.angle);
            const cloaked = s.ai && F.t < s.ai.cloakUntil;
            if (!cloaked) {
                for (const e of s.def.engines) {
                    const ex = s.x + e[0] * c - e[1] * si, ey = s.y + e[0] * si + e[1] * c;
                    addPart(F, {
                        type: 'dot', x: ex, y: ey,
                        vx: s.vx * 0.3 - c * rand(60, 120) + rand(-15, 15), vy: s.vy * 0.3 - si * rand(60, 120) + rand(-15, 15),
                        life: rand(0.18, 0.32) * (boosting ? 1.5 : 1), size: e[2] * (boosting ? 1.1 : 0.8),
                        color: s.def.colors.glow, below: true
                    });
                }
            }
        }
    }

    function tryBoost(F, s) {
        if (F.t < s.boostReadyAt) return;
        s.boostUntil = F.t + BOOST_TIME;
        s.boostReadyAt = F.t + s.boostCd;
        if (s === F.player) sfx('dash', 120, 1);
    }

    // ── GUNS ────────────────────────────────────────────────────
    function boltColor(s) {
        return s.def.bolt || (s.side === 'player' ? '#ff3b30' : '#3dff6e');
    }

    // `lead` (player only) is the lead pip. Aim within ~5 degrees of it, with
    // the nose roughly there too, and the bolts bend onto it: a dogfight is
    // all leading, and a mouse cannot lead a target that jinks on its own.
    // The AI gets no such help; its numbers already decide how well it leads.
    function tryFire(F, s, aimAngle, lead) {
        if (F.t < s.gunReadyAt) return false;
        const g = s.def.guns;
        s.gunReadyAt = F.t + g.cd;
        const c = Math.cos(s.angle), si = Math.sin(s.angle);
        let assist = null;
        if (lead) {
            const la = Math.atan2(lead.y - s.y, lead.x - s.x);
            const facing = g.pattern === 'turret' ? aimAngle : s.angle;
            if (Math.abs(angDiff(la, aimAngle)) < 0.08 && Math.abs(angDiff(la, facing)) < 0.3) assist = lead;
        }
        const pts = g.pattern === 'alt' ? [g.points[s.gunIdx++ % g.points.length]] : g.points;
        const color = boltColor(s);
        const speed = g.speed || BOLT_SPEED;
        const n = g.fan || 1;
        pts.forEach((hp, i) => {
            const mx = s.x + hp[0] * c - hp[1] * si;
            const my = s.y + hp[0] * si + hp[1] * c;
            let dir;
            const fan = g.pattern === 'quad' ? (i % 2 === 0 ? -1 : 1) * (i < 2 ? 0.5 : 1.5) * (g.spread || 0.05) : 0;
            if (assist) {
                dir = Math.atan2(assist.y - my, assist.x - mx) + fan;
            } else if (g.pattern === 'turret') {
                dir = aimAngle + rand(-0.025, 0.025);
            } else if (g.pattern === 'quad') {
                dir = s.angle + fan;
            } else {
                const conv = g.conv || 480;
                dir = Math.atan2(s.y + si * conv - my, s.x + c * conv - mx);
            }
            for (let k = 0; k < n; k++) {
                const d = dir + (k - (n - 1) / 2) * (n > 1 ? g.spread || 0.15 : 0);
                F.bolts.push({
                    x: mx, y: my,
                    vx: Math.cos(d) * speed + s.vx, vy: Math.sin(d) * speed + s.vy,
                    life: g.life || BOLT_LIFE, dmg: s.dmg, side: s.side, color,
                    size: g.size || 0, fake: !!s.decoy, mine: s === F.player
                });
            }
            addPart(F, { type: 'flash', x: mx, y: my, vx: s.vx, vy: s.vy, life: g.size ? 0.12 : 0.06, size: g.size ? 22 : 9, color });
        });
        if (s === F.player) {
            F.shots += pts.length * n;
            sfx(g.sound || 'blasterShot', 55, 1);
        } else if (s.ally) {
            sfx(g.sound || 'blasterShot', 140, s.def.unibeam ? 1.25 : 1.15);
        } else {
            sfx(g.sound || 'blasterShot', 80, g.size ? 0.6 : 0.82);
        }
        return true;
    }

    function tryTorpedo(F, s, target) {
        if (s.torps <= 0 || F.t < s.torpReadyAt) return false;
        s.torps -= 1;
        s.torpReadyAt = F.t + 0.9;
        const c = Math.cos(s.angle), si = Math.sin(s.angle);
        const lock = target && target.alive && !hidden(F, target) ? target : null;
        F.torps.push({
            x: s.x + c * (s.r + 6), y: s.y + si * (s.r + 6),
            angle: s.angle, speed: 380 + Math.max(0, s.vx * c + s.vy * si) * 0.6,
            vx: 0, vy: 0,
            side: s.side, target: lock, life: 3.6,
            dmg: s.torpDmg, splash: 70,
            turn: s.side === 'player' ? 2.8 : 2.1,
            trailAt: 0, dead: false
        });
        sfx('repulsorShoot', 100, s.side === 'player' ? 1 : 0.8);
        return true;
    }

    // Doom's Base: four missiles fanned out of the keep, slower than a
    // torpedo and dumber, and each one can be shot down.
    function fireSalvo(F, s, foe) {
        const base = Math.atan2(foe.y - s.y, foe.x - s.x);
        for (const off of [-0.7, -0.25, 0.25, 0.7]) {
            const a = base + off;
            F.torps.push({
                x: s.x + Math.cos(a) * s.r * 0.8, y: s.y + Math.sin(a) * s.r * 0.8,
                angle: a, speed: 240, maxSpeed: 560,
                vx: 0, vy: 0,
                side: s.side, target: foe, life: 4.4,
                dmg: 18, splash: 60, turn: 1.7, small: true,
                color: s.def.bolt || '#8dff6a',
                trailAt: 0, dead: false
            });
        }
        addPart(F, { type: 'flash', x: s.x, y: s.y, vx: s.vx, vy: s.vy, life: 0.2, size: 50, color: s.def.colors.glow });
        sfx('repulsorShoot', 0, 0.7);
    }

    // Loki: two copies peel off him, identical down to the engine glow. They
    // fly and fire like him, but their bolts pass straight through you and
    // one hit breaks them. Until they fade there is no lead pip and no edge
    // arrow to tell you which is real.
    function castIllusion(F, s) {
        const ai = s.ai;
        ai.illusionUntil = F.t + ILLUSION_TIME;
        ai.illusionReadyAt = F.t + 14;
        for (const t of F.torps) if (t.target === s) t.target = null;
        shimmer(F, s.x, s.y, s.def.colors.glow, 26);
        sfx('repulsorCharge', 0, 1.35);
        startJink(F, s, 1.0);
        for (let i = 0; i < 2; i++) {
            const a = rand(0, TAU);
            F.decoys.push({
                def: s.def, side: s.side, decoy: true, alive: true,
                x: s.x, y: s.y, vx: s.vx + Math.cos(a) * 380, vy: s.vy + Math.sin(a) * 380,
                angle: s.angle, aim: s.angle, r: s.r,
                hull: 1, hullMax: 1, shield: 0, shieldMax: 0,
                speed: s.speed, accel: s.accel, turn: s.turn, boostCd: s.boostCd,
                dmg: 0, inX: 0, inY: 0, boostUntil: -1, boostReadyAt: 0,
                gunReadyAt: F.t + rand(0.3, 0.8), gunIdx: 0,
                hitFlash: 0, shieldFlash: 0, trailAt: 0,
                ai: null, strafeDir: Math.random() < 0.5 ? -1 : 1,
                until: ai.illusionUntil
            });
        }
    }

    // Galactus: a beam of the Power Cosmic. It charges for 1.3s while a thin
    // line follows you, locks for the last 0.25s (the line goes white), then
    // burns for 0.9s, still swinging after you but slower than you can fly.
    // Move when it locks, and keep moving.
    function startBeam(F, s, foe) {
        F.beams.push({
            owner: s, target: foe, angle: Math.atan2(foe.y - s.y, foe.x - s.x),
            start: F.t, fireAt: F.t + 1.3, endAt: F.t + 2.2,
            dps: 130, width: 56, lock: 0.25, sweep: 0.5, len: 2600, fired: false, done: false
        });
        sfx('repulsorCharge', 0, 0.55);
    }
    function beamOrigin(b) {
        const s = b.owner;
        return { x: s.x + Math.cos(b.angle) * s.r * 0.75, y: s.y + Math.sin(b.angle) * s.r * 0.75 };
    }

    // `def.mine` restyles the charge for an ace that drops something else
    // (the Goblin Glider's pumpkin bombs): colours, damage, reach.
    function dropMine(F, s) {
        const c = Math.cos(s.angle), si = Math.sin(s.angle);
        const mn = s.def.mine || {};
        F.mines.push({
            x: s.x - c * (s.r + 16), y: s.y - si * (s.r + 16),
            side: s.side, armAt: F.t + 0.7, boomAt: F.t + 3.2,
            dmg: mn.dmg || 30, radius: mn.radius || 165, dead: false,
            pumpkin: !!mn.pumpkin, color: mn.color || '#7fd8ff', flash: mn.flash || '#bfefff'
        });
        sfx(mn.pumpkin ? 'dash' : 'zap', 200, mn.pumpkin ? 1.4 : 0.6);
    }

    // ── DAMAGE ──────────────────────────────────────────────────
    // `steady` damage arrives a frame at a time (Galactus's beam): it skips
    // the per-hit shake, which would otherwise pile up into a blur.
    function damage(F, s, amount, steady) {
        if (!s.alive || amount <= 0) return;
        // Nothing lands outside the fight itself: not during the countdown, and
        // not after the first ship is down — a torpedo already in the air must
        // not turn a win into a draw.
        if (F.phase !== 'fight') return;
        s.lastHitAt = F.t;
        if (s.shield > 0) {
            const a = Math.min(s.shield, amount);
            s.shield -= a;
            amount -= a;
            s.shieldFlash = 0.3;
            sfx('zap', 110, s.side === 'player' ? 1.25 : 1.5);
        }
        if (amount > 0) {
            s.hull -= amount;
            s.hitFlash = 0.12;
            sfx('bluntHit', 110, s.side === 'player' ? 0.9 : 1.15);
        }
        if (s === F.player) {
            if (!steady) addShake(3 + amount * 0.25);
        } else if (s.ai) {
            aiOnHit(F, s);
        }
        if (s.hull <= 0) killShip(F, s);
        else if (s === F.player && s.def.squadron && !F.squad && s.hull <= s.def.squadron.at) launchSquadron(F, s);
    }

    function killShip(F, s) {
        s.alive = false;
        s.hull = 0;
        // An ally going down is a loss, not the end of the fight.
        if (s.ally) {
            explode(F, s.x, s.y, s.r * 1.8, s.def.colors.glow, s.vx, s.vy, false);
            return;
        }
        explode(F, s.x, s.y, s.r * 2.2, s.side === 'player' ? '#ffb347' : s.def.colors.glow, s.vx, s.vy, true);
        // Something the size of a fortress goes up in more than one place.
        if (s.r > 40) {
            for (let i = 0; i < 5; i++) {
                const a = rand(0, TAU), d = rand(0.3, 0.9) * s.r;
                explode(F, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, s.r * 0.6, s.def.colors.glow, s.vx, s.vy, false);
            }
        }
        for (const d of F.decoys) if (d.alive) popDecoy(F, d);
        F.phase = 'over';
        F.result = s.side === 'enemy' ? 'win' : 'loss';
        F.overAt = F.t + 1.6;
        if (!reducedMotion()) F.slowUntil = F.t + 0.45;
        addShake(14);
        recordResult(F);
    }

    function addShake(n) {
        if (reducedMotion()) return;
        S.shake = Math.min(18, S.shake + n);
    }

    function explode(F, x, y, size, color, vx, vy, big) {
        const n = (perf() === 'low' ? 0.45 : 1) * (big ? 60 : 18);
        for (let i = 0; i < n; i++) {
            const a = rand(0, TAU), sp = rand(40, big ? 420 : 220);
            addPart(F, {
                type: Math.random() < 0.35 ? 'spark' : 'dot',
                x, y, vx: (vx || 0) * 0.4 + Math.cos(a) * sp, vy: (vy || 0) * 0.4 + Math.sin(a) * sp,
                life: rand(0.35, big ? 1.1 : 0.6), size: rand(2, big ? 6 : 4),
                color: Math.random() < 0.5 ? color : '#ffe9a8'
            });
        }
        if (big) {
            for (let i = 0; i < 10; i++) {
                const a = rand(0, TAU), sp = rand(30, 160);
                addPart(F, { type: 'smoke', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.8, 1.6), size: rand(10, 24), color: '#59524a', below: true });
            }
            for (let i = 0; i < 8; i++) {
                const a = rand(0, TAU), sp = rand(80, 260);
                addPart(F, { type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.8, 1.5), size: rand(4, 9), color: '#8d8a84', rot: rand(0, TAU), vr: rand(-8, 8) });
            }
        }
        addPart(F, { type: 'flash', x, y, vx: 0, vy: 0, life: big ? 0.35 : 0.18, size: size * (big ? 3 : 1.6), color });
        addPart(F, { type: 'ring', x, y, vx: 0, vy: 0, life: big ? 0.6 : 0.35, size: size * (big ? 4 : 2), color });
        sfx('bluntHit', 0, big ? 0.55 : 0.75);
        if (big) sfx('sniper', 0, 0.6);
    }

    // ── THE AI PILOT ────────────────────────────────────────────
    // Every ace flies the same way and differs only in its numbers (THE ACES):
    // hold a preferred range, circle while holding it, lead the target with
    // an error that wanders, fire in bursts, jink when hit or when a torpedo
    // is coming, and steer around rocks and the edge of the zone.
    function controlAI(F, s, foe, dt) {
        if (!s.alive) return;
        const ai = s.ai, A = s.def.ai;
        const dx = foe.x - s.x, dy = foe.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist, uy = dy / dist;

        const g = s.def.guns;
        let ax = dx, ay = dy;
        if (foe.alive) {
            const ip = intercept(dx, dy, foe.vx - s.vx, foe.vy - s.vy, g.speed || BOLT_SPEED);
            if (ip) { ax = dx + (ip.x - dx) * A.lead; ay = dy + (ip.y - dy) * A.lead; }
        }
        // The error is re-rolled every half second or so, and is larger against
        // a target that is moving fast — flying hard is how you dodge.
        if (F.t >= ai.aimErrAt) {
            const fv = Math.hypot(foe.vx, foe.vy) / Math.max(1, foe.speed);
            ai.aimErr = rand(-1, 1) * A.aim * (0.6 + 0.8 * Math.min(1.5, fv));
            ai.aimErrAt = F.t + rand(0.45, 1.1);
        }
        const aimAng = Math.atan2(ay, ax) + ai.aimErr;
        const cloaked = F.t < ai.cloakUntil;
        const beam = F.beams.find(b => b.owner === s);

        let mx = 0, my = 0;
        if (F.t < ai.jinkUntil) {
            mx = -uy * ai.jinkDir - ux * 0.3;
            my = ux * ai.jinkDir - uy * 0.3;
        } else {
            const band = 90;
            const radial = dist > A.pref + band ? 1 : dist < A.pref - band ? -0.8 : 0;
            mx += ux * radial; my += uy * radial;
            if (F.t >= ai.strafeSwitchAt) {
                ai.strafeDir = Math.random() < 0.5 ? -1 : 1;
                ai.strafeSwitchAt = F.t + rand(1.6, 4);
            }
            mx += -uy * ai.strafeDir * A.strafe;
            my += ux * ai.strafeDir * A.strafe;
        }
        for (const r of F.rocks) {
            const rx = s.x - r.x, ry = s.y - r.y;
            const n = Math.hypot(rx, ry) || 1;
            const d = n - r.r - s.r;
            if (d < 150) {
                const w = (150 - Math.max(0, d)) / 150 * 2.4;
                mx += rx / n * w; my += ry / n * w;
            }
        }
        const E = 320;
        if (s.x < E) mx += (E - s.x) / E * 2;
        if (s.x > WORLD_W - E) mx -= (s.x - (WORLD_W - E)) / E * 2;
        if (s.y < E) my += (E - s.y) / E * 2;
        if (s.y > WORLD_H - E) my -= (s.y - (WORLD_H - E)) / E * 2;
        const m = Math.hypot(mx, my);
        if (m > 1) { mx /= m; my /= m; }
        // Galactus stands still to aim the beam.
        if (beam) { mx *= 0.15; my *= 0.15; }
        s.inX = mx; s.inY = my;
        turnToward(s, beam ? beam.angle : aimAng, s.turn * dt);

        // Incoming torpedo: break hard. A fortress cannot.
        if (!A.heavy) {
            for (const t of F.torps) {
                if (t.target === s && !t.dead && (t.x - s.x) ** 2 + (t.y - s.y) ** 2 < 380 * 380 && F.t >= ai.evadeReadyAt) {
                    startJink(F, s, 0.8);
                    tryBoost(F, s);
                }
            }
        }
        if ((dist > 1100 || F.t < ai.jinkUntil) && Math.random() < dt * 2) tryBoost(F, s);

        if (s.def.special === 'cloak' && !cloaked && F.t >= ai.cloakReadyAt && s.hull < s.hullMax * 0.8) {
            ai.cloakUntil = F.t + 2.6;
            ai.cloakReadyAt = F.t + 11;
            startJink(F, s, 1.2);
            sfx('repulsorCharge', 0, 0.6);
            for (const t of F.torps) if (t.target === s) t.target = null;
        }
        if (s.def.special === 'seismic' && F.t >= ai.mineReadyAt && dist < 460) {
            const every = (s.def.mine && s.def.mine.every) || [6.5, 9.5];
            ai.mineReadyAt = F.t + rand(every[0], every[1]);
            dropMine(F, s);
        }

        if (s.def.special === 'illusion' && F.t >= ai.illusionReadyAt && F.t >= ai.illusionUntil &&
            s.hull + s.shield < (s.hullMax + s.shieldMax) * 0.85) {
            castIllusion(F, s);
        }
        if (s.def.special === 'salvo' && F.t >= ai.salvoReadyAt && dist < 1000 && clearShot(F, s, foe)) {
            ai.salvoReadyAt = F.t + rand(7, 9.5);
            fireSalvo(F, s, foe);
        }
        if (s.def.special === 'beam' && !beam && F.t >= ai.beamReadyAt && dist < 1300) {
            ai.beamReadyAt = F.t + 2.2 + rand(4.5, 6.5);
            startBeam(F, s, foe);
        }

        if (cloaked || beam || !foe.alive) return;
        // Wing guns fire along the nose; turrets wherever it is aiming.
        const turret = g.pattern === 'turret';
        const off = Math.abs(angDiff(aimAng, s.angle));
        if ((turret || off < 0.14) && dist < (g.range || 950) && clearShot(F, s, foe)) {
            if (ai.burstLeft > 0) {
                if (F.t >= s.gunReadyAt && tryFire(F, s, turret ? aimAng : s.angle)) {
                    ai.burstLeft -= 1;
                    if (ai.burstLeft <= 0) ai.burstReadyAt = F.t + A.pause * rand(0.8, 1.2);
                }
            } else if (F.t >= ai.burstReadyAt) {
                ai.burstLeft = A.burst;
            }
        }
        if (s.torps > 0 && F.t >= ai.torpReadyAt && dist > 320 && dist < 1000 && off < 0.35 && clearShot(F, s, foe)) {
            tryTorpedo(F, s, foe);
            ai.torpReadyAt = F.t + rand(7, 11);
        }
    }

    function startJink(F, s, dur) {
        const ai = s.ai;
        ai.jinkUntil = F.t + dur;
        ai.jinkDir = Math.random() < 0.5 ? -1 : 1;
        ai.evadeReadyAt = F.t + dur + 1.6;
    }

    function aiOnHit(F, s) {
        if (F.t >= s.ai.evadeReadyAt && Math.random() < s.def.ai.evade) startJink(F, s, rand(0.5, 1));
    }

    // Once the squadron is up, the enemy splits its fire: you most of the
    // time, but now and then the nearest jet or call-in. Re-picked every
    // few seconds, and at once when its target goes down.
    function enemyTarget(F) {
        const e = F.enemy, ai = e.ai;
        if (!F.allies.length) return F.player;
        if (ai.target && ai.target.alive && F.t < ai.retargetAt) return ai.target;
        ai.retargetAt = F.t + rand(2.5, 4);
        ai.target = F.player;
        if (Math.random() < 0.35) {
            let best = null, bd = 1000;
            for (const a of F.allies) {
                const d = a.alive ? Math.hypot(a.x - e.x, a.y - e.y) : Infinity;
                if (d < bd) { bd = d; best = a; }
            }
            if (best) ai.target = best;
        }
        return ai.target;
    }

    function launchSquadron(F, p) {
        const sq = p.def.squadron;
        F.squad = { nextSuitAt: F.t + sq.suitEvery, every: sq.suitEvery, lastMark: null, next: null, suits: 0 };
        const c = Math.cos(p.angle), si = Math.sin(p.angle);
        for (let i = 0; i < sq.jets; i++) {
            // Off both edges of the deck, bow to stern, fanning out.
            const side = i % 2 ? 1 : -1;
            const along = 50 - Math.floor(i / 2) * 22;
            const x = p.x + along * c - side * 20 * si, y = p.y + along * si + side * 20 * c;
            const a = p.angle + side * rand(0.6, 1.3);
            const j = makeShip(SHIELD_JET, 'player', shipStats(SHIELD_JET, null), x, y, a);
            j.ally = true;
            j.vx = p.vx + Math.cos(a) * 420;
            j.vy = p.vy + Math.sin(a) * 420;
            j.boostUntil = F.t + 0.4;
            j.ai.burstLeft = 0;
            j.ai.burstReadyAt = F.t + rand(0.6, 1.4);
            F.allies.push(j);
            F.ships.push(j);
        }
        addPart(F, { type: 'ring', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.6, size: p.r * 3, color: SHIELD_JET.colors.glow });
        sfx('dash', 0, 0.9);
        sfx('repulsorCharge', 0, 1.1);
        callout(F, 'S.H.I.E.L.D. SQUADRON LAUNCHED', sq.jets + ' jets off the deck', SHIELD_JET.colors.glow);
        spawnSuit(F);
    }

    // Who comes next: someone off callInPool(), never the same suit twice
    // running. Picked ahead of time so the HUD can say who is on the way.
    // The person is picked first and then which of their suits, so in the
    // ending where Iron Man lives his seven marks do not crowd the other
    // two out: the three take turns.
    function pickCallIn(F) {
        const all = callInPool();
        const last = F.squad.lastMark;
        const pickOf = list => list[Math.floor(Math.random() * list.length)];
        const names = [...new Set(all.map(d => d.who))];
        const others = names.filter(w => !last || w !== last.who);
        const who = pickOf(others.length ? others : names);
        const theirs = all.filter(d => d.who === who);
        const fresh = theirs.filter(d => d !== last);
        return pickOf(fresh.length ? fresh : theirs);
    }
    // The call-in picked for this slot, out of a random jet that is still flying.
    function spawnSuit(F) {
        const jets = F.allies.filter(a => a.alive && a.def === SHIELD_JET);
        if (!jets.length) return false;
        const from = jets[Math.floor(Math.random() * jets.length)];
        const def = F.squad.next || pickCallIn(F);
        F.squad.lastMark = def;
        F.squad.next = pickCallIn(F);
        F.squad.suits += 1;
        const m = makeShip(def, 'player', shipStats(def, null), from.x, from.y, from.angle);
        m.ally = true;
        m.vx = from.vx + Math.cos(from.angle) * 300;
        m.vy = from.vy + Math.sin(from.angle) * 300;
        m.ai.burstLeft = 0;
        m.ai.burstReadyAt = F.t + 0.5;
        m.ai.unibeamAt = F.t + rand(2, 3.5);
        F.allies.push(m);
        F.ships.push(m);
        addPart(F, { type: 'flash', x: m.x, y: m.y, vx: m.vx, vy: m.vy, life: 0.3, size: 60, color: def.colors.glow });
        addPart(F, { type: 'ring', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.5, size: 90, color: def.colors.accent });
        sfx('repulsorCharge', 0, 1.3);
        callout(F, def.mark ? def.who.toUpperCase() + ' · ' + def.name.toUpperCase() : def.who.toUpperCase(), 'joins the fight', def.mark ? def.colors.accent : def.colors.glow);
        return true;
    }

    // Every `every` seconds while a jet still flies, another suit.
    function updateSquadron(F) {
        const q = F.squad;
        if (!q || F.t < q.nextSuitAt) return;
        q.nextSuitAt = F.t + q.every;
        spawnSuit(F);
    }

    // The Unibeam: when Iron Man is facing the enemy, one heavy bolt from the
    // chest every six to eight seconds. `def.heavy` makes it somebody else's
    // heavy shot (War Machine's missile, Captain Marvel's photon blast).
    function allyTricks(F, s) {
        const ub = s.def.unibeam;
        const e = F.enemy;
        if (!ub || !e.alive || F.t < s.ai.unibeamAt) return;
        const dx = e.x - s.x, dy = e.y - s.y;
        const to = Math.atan2(dy, dx);
        if (Math.hypot(dx, dy) > 800 || Math.abs(angDiff(to, s.angle)) > 0.25) return;
        s.ai.unibeamAt = F.t + rand(6, 8);
        const c = Math.cos(to), si = Math.sin(to);
        const x = s.x + c * s.r * 0.3, y = s.y + si * s.r * 0.3;
        const hv = s.def.heavy || {};
        const col = hv.color || '#e8fbff', sp = hv.speed || 1500;
        F.bolts.push({ x, y, vx: c * sp + s.vx, vy: si * sp + s.vy, life: 0.7 * 1500 / sp, dmg: ub, side: s.side, color: col, size: hv.size || 5, fake: false, mine: false });
        addPart(F, { type: 'flash', x, y, vx: s.vx, vy: s.vy, life: 0.15, size: 30, color: col });
        sfx(hv.sound || 'repulsorShoot', 0, hv.rate || 0.9);
    }

    // A line of text under the HUD for a couple of seconds.
    function callout(F, text, sub, color) {
        F.callout = { text, sub, color, at: F.t, until: F.t + 2.6 };
    }

    function clearShot(F, a, b) {
        for (const r of F.rocks) {
            if (segHits(a.x, a.y, b.x, b.y, r.x, r.y, r.r * 0.9)) return false;
        }
        return true;
    }

    // ── COLLISIONS, BOLTS, TORPEDOES, MINES ─────────────────────
    function collide(F) {
        for (const s of F.ships) {
            if (!s.alive) continue;
            for (const r of F.rocks) {
                const dx = s.x - r.x, dy = s.y - r.y;
                const d = Math.hypot(dx, dy) || 1;
                const overlap = s.r * 0.8 + r.r - d;
                if (overlap > 0) {
                    const nx = dx / d, ny = dy / d;
                    s.x += nx * overlap; s.y += ny * overlap;
                    const vn = (s.vx - r.vx) * nx + (s.vy - r.vy) * ny;
                    if (vn < 0) {
                        s.vx -= 1.6 * vn * nx; s.vy -= 1.6 * vn * ny;
                        if (-vn > 140) {
                            damage(F, s, (-vn - 140) * 0.1);
                            sparks(F, s.x - nx * s.r * 0.8, s.y - ny * s.r * 0.8, '#d8c8a8', 6);
                        }
                    }
                }
            }
        }
        const [a, b] = F.ships;
        if (a.alive && b.alive) {
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1;
            const overlap = (a.r + b.r) * 0.8 - d;
            if (overlap > 0) {
                const nx = dx / d, ny = dy / d;
                a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
                b.x += nx * overlap / 2; b.y += ny * overlap / 2;
                const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                if (vn < 0) {
                    a.vx += vn * nx; a.vy += vn * ny;
                    b.vx -= vn * nx; b.vy -= vn * ny;
                    if (-vn > 120) {
                        const hurt = (-vn - 120) * 0.06;
                        damage(F, a, hurt);
                        damage(F, b, hurt);
                        sparks(F, a.x + nx * a.r, a.y + ny * a.r, '#ffd9a0', 10);
                    }
                }
            }
        }
    }

    function sparks(F, x, y, color, n) {
        for (let i = 0; i < n; i++) {
            const a = rand(0, TAU), sp = rand(60, 260);
            addPart(F, { type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.35), size: rand(1.5, 3), color });
        }
    }
    // Loki's magic: green and gold motes that drift up and fade.
    function shimmer(F, x, y, color, n) {
        for (let i = 0; i < n; i++) {
            const a = rand(0, TAU), sp = rand(30, 200);
            addPart(F, { type: 'dot', x: x + rand(-10, 10), y: y + rand(-10, 10), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.4, 0.9), size: rand(1.5, 3.5), color: i % 3 === 0 ? '#ffd76a' : color });
        }
    }

    function updateBolts(F, dt) {
        const out = [];
        for (const b of F.bolts) {
            const px = b.x, py = b.y;
            b.x += b.vx * dt; b.y += b.vy * dt;
            b.life -= dt;
            let dead = b.life <= 0;
            if (!dead) {
                for (const r of F.rocks) {
                    if (segHits(px, py, b.x, b.y, r.x, r.y, r.r * 0.92)) {
                        dead = true;
                        sparks(F, b.x, b.y, '#e6d2b0', 4);
                        break;
                    }
                }
            }
            // A copy's bolts are part of the trick: they pass through.
            if (!dead && !b.fake) {
                for (const s of F.ships) {
                    if (s.side === b.side || !s.alive) continue;
                    if (segHits(px, py, b.x, b.y, s.x, s.y, s.r + b.size)) {
                        dead = true;
                        if (b.mine && F.phase === 'fight') F.hits += 1;
                        sparks(F, b.x, b.y, s.shield > 0 ? '#9fe8ff' : b.color, 5);
                        damage(F, s, b.dmg);
                        break;
                    }
                }
            }
            if (!dead && b.side === 'player') {
                for (const d of F.decoys) {
                    if (d.alive && segHits(px, py, b.x, b.y, d.x, d.y, d.r)) {
                        dead = true;
                        popDecoy(F, d);
                        break;
                    }
                }
            }
            if (!dead) {
                for (const t of F.torps) {
                    if (t.side === b.side || t.dead) continue;
                    if (segHits(px, py, b.x, b.y, t.x, t.y, 9)) {
                        dead = true;
                        t.life = 0;
                        break;
                    }
                }
            }
            if (!dead) out.push(b);
        }
        F.bolts = out;
    }

    function updateTorps(F, dt) {
        for (const t of F.torps) {
            if (t.dead) continue;
            if (t.target && (!t.target.alive || hidden(F, t.target))) t.target = null;
            if (t.target) {
                const want = Math.atan2(t.target.y - t.y, t.target.x - t.x);
                t.angle += clamp(angDiff(want, t.angle), -t.turn * dt, t.turn * dt);
            }
            t.speed = Math.min(t.maxSpeed || 780, t.speed + 520 * dt);
            t.vx = Math.cos(t.angle) * t.speed;
            t.vy = Math.sin(t.angle) * t.speed;
            t.x += t.vx * dt; t.y += t.vy * dt;
            t.life -= dt;
            if (F.t >= t.trailAt) {
                t.trailAt = F.t + 0.02;
                addPart(F, { type: 'dot', x: t.x, y: t.y, vx: -t.vx * 0.1 + rand(-20, 20), vy: -t.vy * 0.1 + rand(-20, 20), life: 0.35, size: t.small ? 2.4 : 3.2, color: t.color || '#ffb347', below: true });
            }
            let boom = t.life <= 0;
            if (!boom) {
                for (const s of F.ships) {
                    if (s.side === t.side || !s.alive) continue;
                    if ((s.x - t.x) ** 2 + (s.y - t.y) ** 2 < (s.r + 8) ** 2) { boom = true; break; }
                }
            }
            if (!boom) {
                for (const r of F.rocks) {
                    if ((r.x - t.x) ** 2 + (r.y - t.y) ** 2 < (r.r * 0.92) ** 2) { boom = true; break; }
                }
            }
            if (!boom && t.side === 'player') {
                for (const d of F.decoys) {
                    if (d.alive && (d.x - t.x) ** 2 + (d.y - t.y) ** 2 < (d.r + 8) ** 2) { boom = true; popDecoy(F, d); break; }
                }
            }
            if (boom) {
                t.dead = true;
                explode(F, t.x, t.y, t.small ? 16 : 22, t.color || '#ffb347', 0, 0, false);
                for (const s of F.ships) {
                    if (s.side === t.side || !s.alive) continue;
                    const d = Math.hypot(s.x - t.x, s.y - t.y);
                    const reach = t.splash + s.r;
                    if (d < reach) damage(F, s, t.dmg * (1 - 0.5 * d / reach));
                }
            }
        }
        F.torps = F.torps.filter(t => !t.dead);
    }

    // Slave I's seismic charge: dropped behind, arms, and goes off when you
    // come near or when its fuse runs out. Fly through the wake and it bites.
    function updateMines(F, dt) {
        for (const m of F.mines) {
            if (m.dead) continue;
            if (F.t < m.armAt) continue;
            let go = F.t >= m.boomAt;
            if (!go) {
                for (const s of F.ships) {
                    if (s.side !== m.side && s.alive && Math.hypot(s.x - m.x, s.y - m.y) < 95) { go = true; break; }
                }
            }
            if (go) {
                m.dead = true;
                addPart(F, { type: 'seismic', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.55, size: m.radius, color: m.color });
                addPart(F, { type: 'flash', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.25, size: 60, color: m.flash });
                if (!m.pumpkin) sfx('zap', 0, 0.45);
                sfx('bluntHit', 0, 0.5);
                addShake(6);
                for (const s of F.ships) {
                    if (s.side === m.side || !s.alive) continue;
                    const d = Math.hypot(s.x - m.x, s.y - m.y);
                    if (d < m.radius + s.r) damage(F, s, m.dmg * (1 - 0.6 * d / (m.radius + s.r)));
                }
            }
        }
        F.mines = F.mines.filter(m => !m.dead);
    }

    // Loki's copies (castIllusion). They steer like the AI at its simplest:
    // hold his range, circle, face you and fire now and then.
    function updateDecoys(F, dt, live) {
        if (!F.decoys.length) return;
        const p = F.player;
        for (const d of F.decoys) {
            if (!d.alive) continue;
            if (!live || F.t >= d.until || !F.enemy.alive || !p.alive) { popDecoy(F, d); continue; }
            const dx = p.x - d.x, dy = p.y - d.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist, uy = dy / dist;
            const pref = F.enemy.def.ai.pref;
            const radial = dist > pref + 90 ? 1 : dist < pref - 90 ? -0.8 : 0;
            let mx = ux * radial - uy * d.strafeDir, my = uy * radial + ux * d.strafeDir;
            const m = Math.hypot(mx, my);
            if (m > 1) { mx /= m; my /= m; }
            d.inX = mx; d.inY = my;
            const to = Math.atan2(dy, dx);
            turnToward(d, to, d.turn * dt);
            physics(F, d, dt);
            if (dist < 900 && Math.abs(angDiff(to, d.angle)) < 0.2 && Math.random() < dt * 2.5) tryFire(F, d, d.angle);
        }
        F.decoys = F.decoys.filter(d => d.alive);
    }
    function popDecoy(F, d) {
        d.alive = false;
        shimmer(F, d.x, d.y, d.def.colors.glow, 16);
        sfx('zap', 60, 1.6);
    }

    function updateBeams(F, dt, fighting) {
        if (!F.beams.length) return;
        const p = F.player;
        for (const b of F.beams) {
            const s = b.owner;
            if (!fighting || !s.alive || F.t >= b.endAt) { b.done = true; continue; }
            // Follows you while it charges, holds still while locked, then
            // swings after you during the burn, slower than you can fly.
            const turn = F.t < b.fireAt - b.lock ? 1.0 : F.t >= b.fireAt ? b.sweep : 0;
            const tg = b.target && b.target.alive ? b.target : p;
            if (turn && tg.alive) {
                const want = Math.atan2(tg.y - s.y, tg.x - s.x);
                b.angle += clamp(angDiff(want, b.angle), -turn * dt, turn * dt);
            }
            if (F.t >= b.fireAt) {
                if (!b.fired) {
                    b.fired = true;
                    sfx('repulsorShoot', 0, 0.45);
                    sfx('sniper', 0, 0.5);
                    addShake(8);
                }
                const o = beamOrigin(b);
                const ex = o.x + Math.cos(b.angle) * b.len, ey = o.y + Math.sin(b.angle) * b.len;
                // Anything on your side that the beam crosses burns.
                for (const v of F.ships) {
                    if (!v.alive || v.side === s.side || !segHits(o.x, o.y, ex, ey, v.x, v.y, b.width / 2 + v.r * 0.6)) continue;
                    damage(F, v, b.dps * dt, true);
                    if (v === p && !reducedMotion()) S.shake = Math.max(S.shake, 4);
                    if (Math.random() < 0.5) sparks(F, v.x, v.y, '#e8d0ff', 2);
                }
            }
        }
        F.beams = F.beams.filter(b => !b.done);
    }

    // ── PARTICLES ───────────────────────────────────────────────
    function addPart(F, p) {
        const cap = perf() === 'low' ? 160 : perf() === 'balanced' ? 320 : 520;
        if (F.parts.length >= cap) F.parts.shift();
        p.max = p.life;
        F.parts.push(p);
    }
    function updateParticles(F, dt) {
        for (const p of F.parts) {
            p.x += p.vx * dt; p.y += p.vy * dt;
            p.vx *= 1 - 1.5 * dt; p.vy *= 1 - 1.5 * dt;
            if (p.rot !== undefined) p.rot += (p.vr || 0) * dt;
            p.life -= dt;
        }
        F.parts = F.parts.filter(p => p.life > 0);
    }

    // ── CAMERA ──────────────────────────────────────────────────
    function updateCamera(F, dt) {
        const p = F.player;
        const lead = 110;
        const tx = p.x + Math.cos(p.aim) * lead + p.vx * 0.2;
        const ty = p.y + Math.sin(p.aim) * lead + p.vy * 0.2;
        const k = Math.min(1, dt * 4.5);
        S.cam.x += (tx - S.cam.x) * k;
        S.cam.y += (ty - S.cam.y) * k;
    }
    function worldToScreen(x, y) {
        return { x: (x - S.cam.x) * S.zoom + S.w / 2, y: (y - S.cam.y) * S.zoom + S.h / 2 };
    }
    function screenToWorld(x, y) {
        return { x: (x - S.w / 2) / S.zoom + S.cam.x, y: (y - S.h / 2) / S.zoom + S.cam.y };
    }

    // ── DRAWING ─────────────────────────────────────────────────
    function ensureStars() {
        if (S.stars) return;
        const layers = [];
        const T = 2048;
        const spec = [[0.15, 140, 0.8], [0.35, 90, 1.3], [0.6, 45, 1.9]];
        for (const [p, n, size] of spec) {
            const stars = [];
            for (let i = 0; i < n; i++) stars.push({ x: Math.random() * T, y: Math.random() * T, s: rand(0.5, 1) * size, a: rand(0.35, 1) });
            layers.push({ p, stars, T });
        }
        S.stars = layers;
    }

    function backgroundFor(F) {
        const key = F.field.name + S.w + 'x' + S.h;
        if (S.bg && S.bgKey === key) return S.bg;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(S.w));
        c.height = Math.max(1, Math.round(S.h));
        const g = c.getContext('2d');
        const w = c.width, h = c.height;
        if (F.field.sky) {
            paintSky(g, w, h);
        } else {
            const f = F.field;
            const lg = g.createLinearGradient(0, 0, 0, h);
            lg.addColorStop(0, f.top);
            lg.addColorStop(1, f.bottom);
            g.fillStyle = lg;
            g.fillRect(0, 0, w, h);
            // Two soft nebula clouds in the field's colour.
            for (const [nx, ny, nr, na] of [[0.28, 0.3, 0.55, 0.22], [0.72, 0.62, 0.45, 0.14]]) {
                const ng = g.createRadialGradient(nx * w, ny * h, 0, nx * w, ny * h, nr * Math.max(w, h));
                ng.addColorStop(0, hexA(f.nebula, na));
                ng.addColorStop(1, hexA(f.nebula, 0));
                g.fillStyle = ng;
                g.fillRect(0, 0, w, h);
            }
            const pl = f.planet;
            if (pl) {
                const m = Math.min(w, h);
                const px = pl.x * w, py = pl.y * h, pr = pl.r * m;
                const pg = g.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr);
                pg.addColorStop(0, pl.c1);
                pg.addColorStop(1, pl.c2);
                g.fillStyle = pg;
                g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
                // night side
                const sg = g.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
                sg.addColorStop(0.35, 'rgba(0,0,0,0)');
                sg.addColorStop(1, 'rgba(0,0,0,0.7)');
                g.fillStyle = sg;
                g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
                if (pl.lights) {
                    g.fillStyle = 'rgba(255,214,140,0.55)';
                    for (let i = 0; i < 260; i++) {
                        const a = rand(0, TAU), d = Math.sqrt(Math.random()) * pr * 0.97;
                        const x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
                        if ((x - px) + (y - py) > pr * 0.15) g.fillRect(x, y, 1.4, 1.4);
                    }
                }
                if (pl.ring) {
                    g.strokeStyle = 'rgba(230,170,110,0.35)';
                    g.lineWidth = pr * 0.08;
                    g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * 0.45, -0.35, 0, TAU); g.stroke();
                }
                g.strokeStyle = hexA(pl.c1, 0.35);
                g.lineWidth = 2;
                g.beginPath(); g.arc(px, py, pr, 0, TAU); g.stroke();
                // Pushed back into the distance so a brown Vulture over a brown
                // planet still reads.
                g.fillStyle = 'rgba(2,5,12,0.38)';
                g.beginPath(); g.arc(px, py, pr + 2, 0, TAU); g.fill();
            }
        }
        S.bg = c;
        S.bgKey = key;
        return c;
    }

    // Earth-616 from high up: ocean and land far below under a blue haze,
    // with the sun off one corner. Seeded, so the coastline holds still when
    // the window is resized. The moving cloud is drawClouds' job.
    function paintSky(g, w, h) {
        const lg = g.createLinearGradient(0, 0, w, h);
        lg.addColorStop(0, '#13507f');
        lg.addColorStop(1, '#0a2c52');
        g.fillStyle = lg;
        g.fillRect(0, 0, w, h);
        let seed = 616;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const m = Math.max(w, h);
        for (let i = 0; i < 4; i++) {
            const cx = rnd() * w, cy = rnd() * h, R = (0.1 + rnd() * 0.16) * m;
            for (const [fill, k] of [['#3f6b3a', 1], ['#5d8048', 0.62], ['#8a8a5c', 0.28]]) {
                g.fillStyle = fill;
                const sub = rnd;
                for (let j = 0; j < 9; j++) {
                    const a = sub() * Math.PI * 2, d = sub() * R * 0.6 * k;
                    g.beginPath();
                    g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * k * (0.35 + sub() * 0.35), 0, Math.PI * 2);
                    g.fill();
                }
            }
        }
        g.fillStyle = 'rgba(140,190,240,0.32)';
        g.fillRect(0, 0, w, h);
        const sun = g.createRadialGradient(w * 0.88, h * 0.08, 0, w * 0.88, h * 0.08, m * 0.55);
        sun.addColorStop(0, 'rgba(255,250,230,0.35)');
        sun.addColorStop(1, 'rgba(255,250,230,0)');
        g.fillStyle = sun;
        g.fillRect(0, 0, w, h);
    }

    // Cloud for a sky field, in place of stars: three layers under the ships
    // at different depths, and one thin layer over them that the camera
    // passes under. Each cloud is a few soft puffs from one cached sprite.
    function ensureClouds() {
        if (S.clouds) return;
        const sp = document.createElement('canvas');
        sp.width = sp.height = 128;
        const g = sp.getContext('2d');
        const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        rg.addColorStop(0, 'rgba(255,255,255,1)');
        rg.addColorStop(0.55, 'rgba(255,255,255,0.75)');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = rg;
        g.fillRect(0, 0, 128, 128);
        const T = 2400;
        const make = (p, n, size, alpha, top) => {
            const clouds = [];
            for (let i = 0; i < n; i++) {
                const puffs = [];
                const k = 3 + (Math.random() * 3 | 0);
                for (let j = 0; j < k; j++) puffs.push({ dx: rand(-0.9, 0.9) * size, dy: rand(-0.35, 0.35) * size, r: rand(0.45, 0.8) * size });
                clouds.push({ x: Math.random() * T, y: Math.random() * T, puffs });
            }
            return { p, clouds, T, alpha, top };
        };
        S.clouds = {
            sprite: sp,
            layers: [make(0.25, 13, 70, 0.35), make(0.5, 9, 105, 0.45), make(0.8, 6, 140, 0.55), make(1.25, 4, 190, 0.14, true)]
        };
    }
    function drawClouds(ctx, F, top) {
        ensureClouds();
        const w = S.w, h = S.h, sp = S.clouds.sprite;
        const low = perf() === 'low';
        for (const L of S.clouds.layers) {
            if (!!L.top !== top) continue;
            const T = L.T;
            // A slow wind, so the sky moves even when you hold still.
            const ox = -S.cam.x * L.p * S.zoom - F.t * 14 * L.p, oy = -S.cam.y * L.p * S.zoom;
            ctx.globalAlpha = L.alpha;
            L.clouds.forEach((c, i) => {
                if (low && i % 2) return;
                let x = (c.x + ox) % T; if (x < -300) x += T;
                let y = (c.y + oy) % T; if (y < -300) y += T;
                for (let xx = x; xx < w + 300; xx += T) {
                    for (let yy = y; yy < h + 300; yy += T) {
                        for (const pf of c.puffs) {
                            const r = pf.r * S.zoom * 1.6;
                            ctx.drawImage(sp, xx + pf.dx * S.zoom - r, yy + pf.dy * S.zoom - r, r * 2, r * 2);
                        }
                    }
                }
            });
        }
        ctx.globalAlpha = 1;
    }

    function hexA(hex, a) {
        const h = hex.replace('#', '');
        const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16);
        return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }

    function draw(F) {
        const ctx = S.ctx;
        const w = S.w, h = S.h, z = S.zoom;
        ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(backgroundFor(F), 0, 0, w, h);
        if (F.field.sky) drawClouds(ctx, F, false);
        else drawStars(ctx, F);

        let sx = 0, sy = 0;
        if (S.shake > 0) { sx = rand(-1, 1) * S.shake; sy = rand(-1, 1) * S.shake; }
        ctx.save();
        ctx.translate(w / 2 + sx, h / 2 + sy);
        ctx.scale(z, z);
        ctx.translate(-S.cam.x, -S.cam.y);
        drawBounds(ctx, F);
        drawParts(ctx, F, true);
        for (const r of F.rocks) drawRock(ctx, F, r);
        for (const m of F.mines) drawMine(ctx, F, m);
        for (const s of F.ships) drawShip(ctx, F, s);
        for (const d of F.decoys) drawShip(ctx, F, d);
        drawBolts(ctx, F);
        for (const t of F.torps) drawTorp(ctx, F, t);
        drawBeams(ctx, F);
        drawParts(ctx, F, false);
        ctx.restore();
        if (F.field.sky) drawClouds(ctx, F, true);

        drawLeadPip(ctx, F);
        drawIndicator(ctx, F);
        drawReticle(ctx, F);
        drawTouchStick(ctx);
        drawBanner(ctx, F);
    }

    function drawStars(ctx, F) {
        ensureStars();
        const w = S.w, h = S.h;
        ctx.fillStyle = '#ffffff';
        for (const L of S.stars) {
            const T = L.T;
            const ox = -S.cam.x * L.p * S.zoom, oy = -S.cam.y * L.p * S.zoom;
            for (const st of L.stars) {
                let x = (st.x + ox) % T; if (x < 0) x += T;
                let y = (st.y + oy) % T; if (y < 0) y += T;
                ctx.globalAlpha = st.a * 0.9;
                for (let xx = x; xx < w; xx += T) {
                    for (let yy = y; yy < h; yy += T) ctx.fillRect(xx, yy, st.s, st.s);
                }
            }
        }
        ctx.globalAlpha = 1;
    }

    function viewRect() {
        const hw = S.w / 2 / S.zoom, hh = S.h / 2 / S.zoom;
        return { x0: S.cam.x - hw, y0: S.cam.y - hh, x1: S.cam.x + hw, y1: S.cam.y + hh };
    }

    function drawBounds(ctx, F) {
        const p = F.player;
        const near = Math.min(p.x, p.y, WORLD_W - p.x, WORLD_H - p.y);
        const a = near < 260 ? 0.65 : 0.25;
        ctx.save();
        ctx.strokeStyle = `rgba(255,90,70,${a})`;
        ctx.lineWidth = 3 / S.zoom;
        ctx.setLineDash([24, 18]);
        ctx.strokeRect(0, 0, WORLD_W, WORLD_H);
        ctx.restore();
    }

    function drawRock(ctx, F, r) {
        const v = viewRect();
        if (r.x + r.r < v.x0 || r.x - r.r > v.x1 || r.y + r.r < v.y0 || r.y - r.r > v.y1) return;
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.ang);
        ctx.beginPath();
        const n = r.pts.length;
        for (let i = 0; i < n; i++) {
            const a = i / n * TAU, d = r.r * r.pts[i];
            if (i === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
            else ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        ctx.closePath();
        const g = ctx.createRadialGradient(-r.r * 0.3, -r.r * 0.3, r.r * 0.1, 0, 0, r.r);
        const s = r.shade;
        g.addColorStop(0, `rgb(${Math.round(128 * s)},${Math.round(118 * s)},${Math.round(108 * s)})`);
        g.addColorStop(1, `rgb(${Math.round(48 * s)},${Math.round(42 * s)},${Math.round(38 * s)})`);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.arc(r.r * 0.25, r.r * 0.1, r.r * 0.18, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(-r.r * 0.3, r.r * 0.35, r.r * 0.12, 0, TAU); ctx.fill();
        ctx.restore();
    }

    function drawMine(ctx, F, m) {
        const armed = F.t >= m.armAt;
        const blink = armed && Math.floor(F.t * 8) % 2 === 0;
        ctx.save();
        if (m.pumpkin) {
            // A pumpkin bomb: orange and ribbed, with a face that lights as it arms.
            ctx.fillStyle = m.color;
            ctx.beginPath(); ctx.arc(m.x, m.y, 7, 0, TAU); ctx.fill();
            ctx.strokeStyle = '#8a4a10';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.ellipse(m.x, m.y, 3, 7, 0, 0, TAU); ctx.stroke();
            ctx.beginPath(); ctx.arc(m.x, m.y, 7, 0, TAU); ctx.stroke();
            ctx.fillStyle = blink ? '#fff2a8' : '#3a1c06';
            ctx.beginPath(); ctx.arc(m.x - 2.6, m.y - 1.5, 1.5, 0, TAU); ctx.arc(m.x + 2.6, m.y - 1.5, 1.5, 0, TAU); ctx.fill();
            ctx.fillRect(m.x - 3, m.y + 2, 6, 1.6);
        } else {
            ctx.fillStyle = '#9a9a9a';
            ctx.beginPath(); ctx.arc(m.x, m.y, 6, 0, TAU); ctx.fill();
            ctx.fillStyle = blink ? m.color : hexA(m.color, 0.3);
            ctx.beginPath(); ctx.arc(m.x, m.y, 3, 0, TAU); ctx.fill();
        }
        if (armed) {
            ctx.strokeStyle = hexA(m.color, 0.18);
            ctx.lineWidth = 1.5 / S.zoom;
            ctx.beginPath(); ctx.arc(m.x, m.y, 95, 0, TAU); ctx.stroke();
        }
        ctx.restore();
    }

    // The hull itself. Shared with the hangar preview, which is why it takes a
    // bare context and options rather than reading the fight. o.flat paints
    // the whole shape one colour (the hit flash); o.spin turns the rotors.
    function drawHull(ctx, def, o) {
        const pal = def.colors;
        for (const p of def.parts) {
            ctx.beginPath();
            if (p.t === 'circle') {
                ctx.arc(p.x, p.y, p.r, 0, TAU);
            } else {
                ctx.moveTo(p.pts[0][0], p.pts[0][1]);
                for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
                ctx.closePath();
            }
            if (o.flat) {
                ctx.fillStyle = o.flat;
                ctx.fill();
            } else {
                ctx.fillStyle = pal[p.fill] || pal.body;
                ctx.fill();
                ctx.strokeStyle = pal.line;
                ctx.lineWidth = 0.9;
                ctx.stroke();
            }
        }
        if (def.cockpit && !o.flat) {
            const [cx, cy, rx, ry] = def.cockpit;
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
            ctx.fillStyle = pal.glass;
            ctx.fill();
            ctx.fillStyle = 'rgba(160,220,255,0.45)';
            ctx.beginPath();
            ctx.ellipse(cx + rx * 0.3, cy - ry * 0.3, rx * 0.4, ry * 0.3, 0, 0, TAU);
            ctx.fill();
        }
        drawRotors(ctx, def, o.spin || 0, o.flat);
    }

    // The Helicarrier's lift fans: a housing, a blur of blade and three blades.
    function drawRotors(ctx, def, spin, flat) {
        if (!def.rotors) return;
        const pal = def.colors;
        for (const [x, y, R] of def.rotors) {
            ctx.beginPath();
            ctx.arc(x, y, R + 2.5, 0, TAU);
            if (flat) { ctx.fillStyle = flat; ctx.fill(); continue; }
            ctx.fillStyle = pal.dark;
            ctx.fill();
            ctx.strokeStyle = pal.line;
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x, y, R, 0, TAU);
            ctx.fillStyle = 'rgba(190,215,235,0.18)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(225,238,250,0.6)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            for (let i = 0; i < 3; i++) {
                const a = spin + i * TAU / 3;
                ctx.moveTo(x, y);
                ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
            }
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
        }
    }

    function drawEngines(ctx, def, thrust, color) {
        if (!def.engines) return;
        for (const e of def.engines) {
            const [x, y, r] = e;
            const len = r * (1.4 + thrust * 2.2);
            const g = ctx.createRadialGradient(x, y, 0, x, y, len);
            g.addColorStop(0, 'rgba(255,255,255,0.95)');
            g.addColorStop(0.3, hexA(color, 0.8));
            g.addColorStop(1, hexA(color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(x - len * 0.45, y, len, r * 1.2, 0, 0, TAU);
            ctx.fill();
        }
    }

    function drawShip(ctx, F, s) {
        if (!s.alive) return;
        const v = viewRect();
        const reach = s.r * 1.8 + 40;
        if (s.x + reach < v.x0 || s.x - reach > v.x1 || s.y + reach < v.y0 || s.y - reach > v.y1) return;
        const cloaked = s.ai && F.t < s.ai.cloakUntil;
        const boosting = F.t < s.boostUntil;
        const thrust = Math.min(1, Math.hypot(s.inX, s.inY)) * 0.6 + (boosting ? 1 : 0);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.globalAlpha = cloaked ? 0.13 : 1;
        // Galactus glows with the Power Cosmic.
        if (s.def.aura) {
            const pulse = 0.22 + 0.06 * Math.sin(F.t * 3);
            const ag = ctx.createRadialGradient(0, 0, s.r * 0.4, 0, 0, s.r * 1.7);
            ag.addColorStop(0, hexA(s.def.aura, pulse));
            ag.addColorStop(1, hexA(s.def.aura, 0));
            ctx.fillStyle = ag;
            ctx.beginPath(); ctx.arc(0, 0, s.r * 1.7, 0, TAU); ctx.fill();
        }
        // Shield shimmer: only for a moment after a hit lands on it.
        if (s.shieldFlash > 0 && s.shield > 0) {
            const a = s.shieldFlash / 0.3;
            ctx.strokeStyle = `rgba(140,220,255,${0.7 * a})`;
            ctx.fillStyle = `rgba(120,200,255,${0.12 * a})`;
            ctx.lineWidth = 2 / S.zoom;
            ctx.beginPath();
            ctx.arc(0, 0, s.r * 1.45, 0, TAU);
            ctx.fill();
            ctx.stroke();
        }
        ctx.rotate(s.angle);
        drawEngines(ctx, s.def, thrust, s.def.colors.glow);
        drawHull(ctx, s.def, { spin: F.t * 16 });
        if (s.hitFlash > 0) {
            ctx.globalAlpha = (cloaked ? 0.13 : 1) * (s.hitFlash / 0.12) * 0.7;
            drawHull(ctx, s.def, { flat: '#ffffff' });
        }
        ctx.restore();
        // A damaged hull smokes.
        if (S.screen === 'flight' && s.hull < s.hullMax * 0.35 && Math.random() < 0.3 && !cloaked) {
            addPart(F, { type: 'smoke', x: s.x, y: s.y, vx: rand(-20, 20), vy: rand(-20, 20), life: rand(0.5, 0.9), size: rand(5, 9) * (s.r > 40 ? 2 : 1), color: '#4a4540', below: true });
        }
    }

    function drawBolts(ctx, F) {
        ctx.save();
        ctx.lineCap = 'round';
        for (const b of F.bolts) {
            if (b.size) {
                // An orb, not a streak: Galactus fires slow balls of light.
                const r = b.size * 1.9;
                const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
                g.addColorStop(0, 'rgba(255,255,255,1)');
                g.addColorStop(0.35, hexA(b.color, 0.9));
                g.addColorStop(1, hexA(b.color, 0));
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
                continue;
            }
            const sp = Math.hypot(b.vx, b.vy) || 1;
            const len = 22;
            const tx = b.x - b.vx / sp * len, ty = b.y - b.vy / sp * len;
            ctx.strokeStyle = b.color;
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = 4;
            ctx.shadowColor = b.color;
            ctx.shadowBlur = 8;
            ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y); ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(tx + (b.x - tx) * 0.3, ty + (b.y - ty) * 0.3); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        ctx.restore();
    }

    function drawTorp(ctx, F, t) {
        const color = t.color || '#ffb347';
        const R = t.small ? 10 : 14;
        ctx.save();
        ctx.translate(t.x, t.y);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, hexA(color, 0.9));
        g.addColorStop(1, hexA(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.restore();
    }

    // Galactus's beam: a dashed line while it charges, solid white once it
    // has locked, then the burn itself.
    function drawBeams(ctx, F) {
        for (const b of F.beams) {
            const o = beamOrigin(b);
            const ex = o.x + Math.cos(b.angle) * b.len, ey = o.y + Math.sin(b.angle) * b.len;
            ctx.save();
            ctx.lineCap = 'round';
            if (F.t < b.fireAt) {
                const k = clamp((F.t - b.start) / (b.fireAt - b.start), 0, 1);
                const locked = F.t >= b.fireAt - b.lock;
                ctx.strokeStyle = locked ? 'rgba(255,245,255,0.9)' : `rgba(214,168,255,${0.3 + 0.4 * k})`;
                ctx.lineWidth = locked ? 4 : 2;
                ctx.setLineDash(locked ? [] : [18, 12]);
                ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(ex, ey); ctx.stroke();
                ctx.setLineDash([]);
                const r = 14 + 34 * k;
                const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
                g.addColorStop(0, 'rgba(255,255,255,0.95)');
                g.addColorStop(0.4, 'rgba(214,168,255,0.7)');
                g.addColorStop(1, 'rgba(179,107,255,0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill();
            } else {
                const fl = 0.85 + Math.random() * 0.15;
                const fade = clamp((b.endAt - F.t) / 0.25, 0, 1);
                ctx.globalAlpha = fade;
                for (const [col, wk] of [['rgba(179,107,255,0.35)', 1.9], ['#d6a8ff', 1], ['#ffffff', 0.35]]) {
                    ctx.strokeStyle = col;
                    ctx.lineWidth = b.width * wk * fl;
                    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(ex, ey); ctx.stroke();
                }
            }
            ctx.restore();
        }
    }

    function drawParts(ctx, F, below) {
        for (const p of F.parts) {
            if (!!p.below !== below) continue;
            const k = clamp(p.life / p.max, 0, 1);
            ctx.globalAlpha = k;
            switch (p.type) {
                case 'dot':
                    ctx.fillStyle = p.color;
                    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.3, p.size * k), 0, TAU); ctx.fill();
                    break;
                case 'spark':
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = p.size * 0.6;
                    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
                    break;
                case 'smoke':
                    ctx.globalAlpha = k * 0.45;
                    ctx.fillStyle = p.color;
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.8 - k), 0, TAU); ctx.fill();
                    break;
                case 'debris':
                    ctx.save();
                    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
                    ctx.fillStyle = p.color;
                    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                    ctx.restore();
                    break;
                case 'flash': {
                    const r = p.size * (1.2 - k * 0.4);
                    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
                    g.addColorStop(0, 'rgba(255,255,255,0.95)');
                    g.addColorStop(0.4, hexA(p.color, 0.7));
                    g.addColorStop(1, hexA(p.color, 0));
                    ctx.fillStyle = g;
                    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
                    break;
                }
                case 'ring':
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 3 * k + 0.5;
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k), 0, TAU); ctx.stroke();
                    break;
                case 'seismic': {
                    // The charge's ring sweeps out flat and bright with a gap
                    // behind it — the shape it is known by.
                    const r = p.size * easeOut(1 - k);
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 10 * k + 1;
                    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
                    ctx.lineWidth = 2;
                    ctx.globalAlpha = k * 0.5;
                    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.8, 0, TAU); ctx.stroke();
                    break;
                }
                default: break;
            }
        }
        ctx.globalAlpha = 1;
    }

    // The enemy is usually off the screen: an arrow on the edge points at it.
    function drawIndicator(ctx, F) {
        const e = F.enemy;
        if (!e.alive || hidden(F, e)) return;
        const sp = worldToScreen(e.x, e.y);
        const m = 34;
        if (sp.x > m && sp.x < S.w - m && sp.y > m + 60 && sp.y < S.h - m) return;
        const cx = S.w / 2, cy = S.h / 2;
        const a = Math.atan2(sp.y - cy, sp.x - cx);
        const hw = S.w / 2 - m, hh = S.h / 2 - m - 30;
        const k = Math.min(Math.abs(hw / (Math.cos(a) || 1e-6)), Math.abs(hh / (Math.sin(a) || 1e-6)));
        const x = cx + Math.cos(a) * k, y = cy + 15 + Math.sin(a) * k;
        const col = '#ff6a5a';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
        ctx.restore();
        const d = Math.hypot(e.x - F.player.x, e.y - F.player.y);
        ctx.save();
        ctx.font = `600 11px ${canvasFont()}, sans-serif`;
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.fillText(Math.round(d / 10) + ' m', x - Math.cos(a) * 26, y - Math.sin(a) * 26 + 4);
        ctx.restore();
    }

    // A small diamond ahead of the enemy: aim there, not at the ship.
    function drawLeadPip(ctx, F) {
        if (F.phase !== 'fight' || S.screen !== 'flight') return;
        const lp = leadPoint(F);
        if (!lp) return;
        const s = worldToScreen(lp.x, lp.y);
        const e = worldToScreen(F.enemy.x, F.enemy.y);
        const col = '#ffd36b';
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.35;
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 7, s.y); ctx.lineTo(s.x, s.y + 7); ctx.lineTo(s.x - 7, s.y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
    }

    function drawReticle(ctx, F) {
        if (S.screen !== 'flight' || !F.player.alive) return;
        const col = '#ffd36b';
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.9;
        if (input.aimSource === 'mouse' && input.mouseIn) {
            const x = input.mouseX, y = input.mouseY;
            ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - 16, y); ctx.lineTo(x - 6, y);
            ctx.moveTo(x + 6, y); ctx.lineTo(x + 16, y);
            ctx.moveTo(x, y - 16); ctx.lineTo(x, y - 6);
            ctx.moveTo(x, y + 6); ctx.lineTo(x, y + 16);
            ctx.stroke();
        } else {
            const p = F.player;
            const ax = p.x + Math.cos(p.aim) * 150, ay = p.y + Math.sin(p.aim) * 150;
            const s = worldToScreen(ax, ay);
            ctx.translate(s.x, s.y);
            ctx.rotate(p.aim);
            ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(4, 0); ctx.lineTo(-6, 8); ctx.stroke();
        }
        ctx.restore();
    }

    function drawTouchStick(ctx) {
        const s = input.stick;
        if (!s) return;
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.sx, s.sy, 55, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(s.sx + s.dx * 55, s.sy + s.dy * 55, 20, 0, TAU); ctx.fill();
        ctx.restore();
    }

    function drawBanner(ctx, F) {
        const font = canvasFont();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const cx = S.w / 2, cy = S.h * 0.42;
        const col = '#ffd36b';
        if (S.screen !== 'flight') { ctx.restore(); return; }
        if (F.phase === 'countdown') {
            const left = F.countdownEnd - F.t;
            const n = Math.ceil(left);
            const frac = left - Math.floor(left);
            const size = Math.min(S.w, S.h) * 0.16 * (1 + frac * 0.25);
            ctx.globalAlpha = 0.35 + 0.65 * frac;
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = 24;
            ctx.font = `700 ${Math.round(size)}px ${font}, sans-serif`;
            ctx.fillText(String(Math.max(1, n)), cx, cy);
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1;
            ctx.font = `600 ${Math.round(clamp(S.w * 0.018, 11, 16))}px ${font}, sans-serif`;
            ctx.fillStyle = '#ffffff';
            const title = `${F.enemy.def.name.toUpperCase()} · ${F.field.name.toUpperCase()}`;
            ctx.fillText(title, cx, cy + size * 0.75);
        } else if (F.phase === 'fight' && F.t - F.fightStart < 0.9) {
            const k = (F.t - F.fightStart) / 0.9;
            ctx.globalAlpha = 1 - k;
            ctx.fillStyle = col;
            ctx.font = `700 ${Math.round(Math.min(S.w, S.h) * 0.11 * (1 + k * 0.3))}px ${font}, sans-serif`;
            ctx.fillText('ENGAGE', cx, cy);
        } else if (F.phase === 'over') {
            const k = clamp((F.t - (F.overAt - 1.6)) / 0.6, 0, 1);
            ctx.globalAlpha = k;
            const win = F.result === 'win';
            const c = win ? col : '#ff5a5a';
            ctx.fillStyle = c;
            ctx.shadowColor = c;
            ctx.shadowBlur = 20;
            ctx.font = `700 ${Math.round(Math.min(S.w * 0.06, S.h * 0.09))}px ${font}, sans-serif`;
            const text = win ? 'TARGET DESTROYED' : 'SHIP DESTROYED';
            ctx.fillText(text, cx, cy);
        }
        // The squadron's callouts, just under the HUD.
        const co = F.callout;
        if (co && F.phase === 'fight' && F.t < co.until) {
            const k = F.t - co.at, fade = clamp(Math.min(k / 0.2, (co.until - F.t) / 0.5), 0, 1);
            const y = Math.max(110, S.h * 0.2);
            ctx.globalAlpha = fade;
            ctx.fillStyle = co.color;
            ctx.shadowColor = co.color;
            ctx.shadowBlur = 14;
            ctx.font = `700 ${Math.round(clamp(S.w * 0.024, 13, 24))}px ${font}, sans-serif`;
            ctx.fillText(co.text, cx, y);
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#ffffff';
            ctx.font = `500 ${Math.round(clamp(S.w * 0.013, 10, 13))}px ${font}, sans-serif`;
            ctx.fillText(co.sub, cx, y + clamp(S.w * 0.024, 13, 24));
            ctx.globalAlpha = 1;
        }
        // Controls line under the countdown and for the first seconds of a fight.
        const showKeys = F.phase === 'countdown' || (F.phase === 'fight' && F.t - F.fightStart < 5);
        if (showKeys) {
            ctx.shadowBlur = 0;
            ctx.globalAlpha = F.phase === 'fight' ? clamp(1 - (F.t - F.fightStart - 4), 0, 1) * 0.85 : 0.85;
            ctx.fillStyle = '#ffffff';
            ctx.font = `500 ${Math.round(clamp(S.w * 0.013, 10, 13))}px ${font}, sans-serif`;
            // On touch the BOOST and TORP pads sit bottom right, so the line
            // goes above them.
            ctx.fillText(controlsLine(), cx, S.touchMode ? S.h - 112 : S.h - 28);
        }
        ctx.restore();
    }

    function keyLabel(action) {
        try { return S.api.keyLabel(binding(action)); } catch (e) { return '?'; }
    }
    function controlsLine() {
        if (S.touchMode) return 'Left thumb: fly · Right thumb: aim and fire · BOOST and TORP buttons';
        if (input.aimSource === 'pad') return 'Left stick: fly · Right stick: aim · A / RT: fire · X / LT: torpedo · B / bumpers: boost · Start: pause';
        const move = ['up', 'left', 'down', 'right'].map(keyLabel).join(' ');
        return `${move} fly · Mouse aim · Click or ${keyLabel('fire')} fire · ${keyLabel('interact')} or right-click torpedo · ${keyLabel('dodge')} boost · Esc pause`;
    }

    // ── HUD ─────────────────────────────────────────────────────
    function setBar(el, frac, key) {
        const v = Math.round(clamp(frac, 0, 1) * 1000) / 10;
        if (S.hud.cache[key] === v) return;
        S.hud.cache[key] = v;
        el.style.width = v + '%';
    }
    function setText(el, text, key) {
        if (S.hud.cache[key] === text) return;
        S.hud.cache[key] = text;
        el.textContent = text;
    }
    function syncHud(F) {
        const p = F.player, e = F.enemy;
        setText(S.hud.youName, p.def.name.toUpperCase(), 'yn');
        setText(S.hud.foeName, e.def.name.toUpperCase(), 'fn');
        setText(S.hud.foePilot, e.def.pilot, 'fp');
        setBar(S.hud.youHull, p.hull / p.hullMax, 'yh');
        setBar(S.hud.youShield, p.shieldMax ? p.shield / p.shieldMax : 0, 'ys');
        setBar(S.hud.foeHull, e.hull / e.hullMax, 'fh');
        setBar(S.hud.foeShield, e.shieldMax ? e.shield / e.shieldMax : 0, 'fs');
        const boostFrac = p.boostCd ? clamp(1 - (p.boostReadyAt - F.t) / p.boostCd, 0, 1) : 1;
        setBar(S.hud.boost, boostFrac, 'yb');
        setText(S.hud.torps, p.torpsMax ? `TORPEDOES ${'●'.repeat(p.torps)}${'○'.repeat(Math.max(0, p.torpsMax - p.torps))}` : 'NO TORPEDOES', 'yt');
        // The squadron, once it is up: jets left and the next suit.
        const q = F.squad;
        let line = '';
        if (q) {
            const jets = F.allies.filter(a => a.alive && a.def === SHIELD_JET).length;
            const left = Math.max(0, Math.ceil(q.nextSuitAt - F.t));
            const who = ((q.next && q.next.who) || 'Iron Man').toUpperCase();
            line = jets ? `S.H.I.E.L.D. ×${jets} · ${who} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'S.H.I.E.L.D. JETS DOWN';
        }
        setText(S.hud.squad, line, 'sq');
        if (S.hud.cache.sqOn !== !!q) { S.hud.cache.sqOn = !!q; S.hud.squad.style.display = q ? 'block' : 'none'; }
    }

    // ── SCREENS ─────────────────────────────────────────────────
    function esc(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    // One of the game's UI icons: a <symbol> in index.html's #uiIconSprite,
    // drawn the way game.js's uiIcon() draws it (.ui-icon takes the text colour).
    // `tint` colours it (an upgrade's own colour); without one it is the text's.
    function uiIcon(name, tint) {
        return `<svg class="ui-icon"${tint ? ` style="color:${tint}"` : ''} aria-hidden="true" focusable="false"><use href="#ico-${name}"></use></svg>`;
    }

    function renderHangar() {
        const credits = (() => { try { return S.api.getCredits(); } catch (e) { return 0; } })();
        const ship = SHIPS[save.ship] || SHIPS.torrent;
        const st = shipStats(ship, save.upgrades);
        // Bars are scaled against the best any ship reaches with the same
        // upgrades, so a full bar means "the best there is", not "maxed out".
        const all = SHIP_ORDER.map(id => {
            const s = shipStats(SHIPS[id], save.upgrades);
            return { hull: s.hull, shield: s.shield, speed: s.speed, dps: gunDps(SHIPS[id], s), torps: s.torps };
        });
        const best = k => Math.max(...all.map(a => a[k]));
        const bars = [
            ['Hull', st.hull, best('hull'), fmt(st.hull)],
            ['Shields', st.shield, best('shield'), fmt(st.shield)],
            ['Speed', st.speed, best('speed'), fmt(st.speed)],
            ['Firepower', gunDps(ship, st), best('dps'), fmt(gunDps(ship, st)) + '/s'],
            ['Torpedoes', st.torps, best('torps'), String(st.torps)]
        ];
        const shipBtn = id => {
            const d = SHIPS[id];
            const owned = !!save.ships[id];
            const on = id === save.ship;
            if (owned) {
                return `<button type="button" class="sf-pick${on ? ' is-on' : ''}" data-act="ship" data-arg="${id}">${esc(d.name)}</button>`;
            }
            return `<button type="button" class="sf-pick is-locked" disabled title="Sold in the Shop">${esc(d.name)} <span>${fmt(d.cost)} CR</span></button>`;
        };
        const shipRows = SHIP_GROUPS.map(g => `
            <div class="sf-pick-group">
                <div class="sf-pick-label">${esc(g.name)}</div>
                <div class="sf-picks">${SHIP_ORDER.filter(id => SHIPS[id].group === g.id).map(shipBtn).join('')}</div>
            </div>`).join('');
        const ladder = LADDERS[currentLadder()];
        const pick = currentPick();
        const order = ladderOrder(currentLadder());
        const foes = order.map((id, i) => {
            const d = ENEMIES[id];
            const open = aceOpen(id);
            const won = save.beaten[id] || 0;
            const on = id === pick;
            const stateLine = !open
                ? `${uiIcon('lock')} Beat ${esc(the(ENEMIES[order[i - 1]].name))} first`
                : won ? `Beaten ${won}× · ${d.pay} CR a win` : `${d.pay} CR a win · +${FIRST_WIN_BONUS} the first time`;
            return `<button type="button" class="sf-foe${on ? ' is-on' : ''}${open ? '' : ' is-locked'}" data-act="foe" data-arg="${id}"${open ? '' : ' disabled'}>
                <span class="sf-foe-rank">${i + 1}</span>
                <span class="sf-foe-text"><b>${esc(d.name)}</b><small>${esc(d.pilot)} · ${esc(FIELDS[d.field].name)}</small><em>${stateLine}</em></span>
            </button>`;
        }).join('');
        const upgradeLine = UPGRADES.map(u => {
            const t = save.upgrades[u.id] || 0;
            return `<span title="${esc(u.name)}">${uiIcon(u.icon, u.tint)} ${'■'.repeat(t)}${'□'.repeat(u.costs.length - t)}</span>`;
        }).join('');
        S.el.hangar.innerHTML = `
            <div class="sf-hangar-box">
                <div class="sf-hangar-top">
                    <div>
                        <div class="sf-kicker">Hangar</div>
                        <div class="sf-title">STARFIGHT</div>
                    </div>
                    <div class="sf-credits">${fmt(credits)} CR</div>
                </div>
                <div class="sf-cols">
                    <section class="sf-col">
                        <div class="sf-col-head">Your ship</div>
                        <canvas class="sf-preview"></canvas>
                        <div class="sf-ship-name">${esc(ship.name)}</div>
                        <div class="sf-ship-blurb">${esc(blurbOf(ship))}</div>
                        <div class="sf-stats">${bars.map(([label, v, max, txt]) => `
                            <div class="sf-stat"><span>${label}</span><div class="sf-stat-bar"><i style="width:${Math.round(clamp(v / max, 0.04, 1) * 100)}%"></i></div><b>${txt}</b></div>`).join('')}
                        </div>
                        <div class="sf-upgrades">${upgradeLine}</div>
                        ${shipRows}
                    </section>
                    <section class="sf-col">
                        <div class="sf-col-head">Opponent</div>
                        ${ladder.note ? `<div class="sf-ladder-note">${esc(ladder.note)}</div>` : ''}
                        <div class="sf-ladder">${foes}</div>
                        <div class="sf-record">Record ${save.wins} won · ${save.losses} lost</div>
                    </section>
                </div>
                <div class="sf-keys">${esc(controlsLine())}</div>
                <div class="sf-actions">
                    <button type="button" class="pause-btn pause-btn-resume sf-launch" data-act="launch">${uiIcon('rocket_launch')} Launch</button>
                    <button type="button" class="pause-btn sf-btn-soft" data-act="shop">${uiIcon('shopping_cart')} Ships &amp; upgrades</button>
                    <button type="button" class="pause-btn pause-btn-quit" data-act="base">${uiIcon('close')} Back to base</button>
                </div>
            </div>`;
        drawPreview(S.el.hangar.querySelector('.sf-preview'), ship);
    }

    function drawPreview(cv, def) {
        if (!cv) return;
        const r = cv.getBoundingClientRect();
        const w = Math.max(120, r.width || 220), h = Math.max(80, r.height || 120);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
        const c = cv.getContext('2d');
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, w, h);
        // A hangar floor: a pad under the ship and a few deck lines.
        c.strokeStyle = 'rgba(0,164,255,0.18)';
        c.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
            c.beginPath(); c.moveTo(0, h * i / 6); c.lineTo(w, h * i / 6); c.stroke();
        }
        const pad = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.5);
        pad.addColorStop(0, 'rgba(0,164,255,0.22)');
        pad.addColorStop(1, 'rgba(0,164,255,0)');
        c.fillStyle = pad;
        c.fillRect(0, 0, w, h);
        let ext = 0;
        for (const p of def.parts) {
            if (p.t === 'circle') ext = Math.max(ext, Math.abs(p.x) + p.r, Math.abs(p.y) + p.r);
            else for (const [x, y] of p.pts) ext = Math.max(ext, Math.abs(x), Math.abs(y));
        }
        const k = Math.min(w, h) * 0.44 / Math.max(10, ext);
        c.save();
        c.translate(w / 2, h / 2);
        c.scale(k, k);
        c.rotate(-Math.PI / 2);
        drawEngines(c, def, 0.5, def.colors.glow);
        drawHull(c, def, { spin: 0.4 });
        c.restore();
    }

    function renderPause() {
        S.el.pause.innerHTML = `
            <div class="pause-box">
                <div class="pause-title">PAUSED</div>
                <div class="pause-divider"></div>
                <button type="button" class="pause-btn pause-btn-resume" data-act="resume">${uiIcon('play_arrow')} Resume</button>
                <button type="button" class="pause-btn pause-btn-quit" data-act="abort">${uiIcon('close')} Abort to hangar</button>
                <div class="pause-hint">ESC to resume</div>
            </div>`;
    }

    function showResult(F) {
        const win = F.result === 'win';
        const lines = [];
        let title, buttons;
        const secs = Math.max(0, Math.round(F.t - F.fightStart));
        const acc = F.shots ? Math.round(F.hits / F.shots * 100) : 0;
        if (win) {
            title = 'TARGET DESTROYED';
            lines.push(`You shot down ${the(F.enemy.def.name)}.`);
            if (F.enemy.def.winLine) lines.push(F.enemy.def.winLine);
            lines.push(F.gained > 0
                ? `+${fmt(F.gained)} credits${F.firstWin ? ` (includes the +${FIRST_WIN_BONUS} first-win bonus)` : ''}`
                : 'Your credits are full, so nothing was added.');
            if (F.unlockedNext) lines.push(`Next on the ladder: ${ENEMIES[F.unlockedNext].name}.`);
            buttons = (F.unlockedNext
                ? `<button type="button" class="pause-btn pause-btn-resume" data-act="next" data-arg="${F.unlockedNext}">${uiIcon('rocket_launch')} Fly against ${esc(the(ENEMIES[F.unlockedNext].name))}</button>
                   <button type="button" class="pause-btn sf-btn-soft" data-act="again">${uiIcon('replay')} Fly again</button>`
                : `<button type="button" class="pause-btn pause-btn-resume" data-act="again">${uiIcon('replay')} Fly again</button>`) +
                `<button type="button" class="pause-btn sf-btn-soft" data-act="hangar">${uiIcon('home')} Hangar</button>
                 <button type="button" class="pause-btn pause-btn-quit" data-act="base">${uiIcon('close')} Back to base</button>`;
        } else {
            title = 'SHIP DESTROYED';
            const foe = the(F.enemy.def.name);
            lines.push(`${foe[0].toUpperCase() + foe.slice(1)} brought down your ${F.player.def.name.replace(/^The /, '')}.`);
            lines.push('Shield and hull upgrades in the Shop make the next try easier.');
            buttons = `<button type="button" class="pause-btn pause-btn-resume" data-act="again">${uiIcon('replay')} Try again</button>
                       <button type="button" class="pause-btn sf-btn-soft" data-act="hangar">${uiIcon('home')} Hangar</button>
                       <button type="button" class="pause-btn pause-btn-quit" data-act="base">${uiIcon('close')} Back to base</button>`;
        }
        S.el.result.innerHTML = `
            <div class="pause-box sf-result-box ${win ? 'is-win' : 'is-loss'}">
                <div class="pause-title">${title}</div>
                <div class="pause-divider"></div>
                ${lines.map(l => `<p>${esc(l)}</p>`).join('')}
                <div class="sf-result-stats">${secs}s · ${acc}% accuracy</div>
                ${buttons}
            </div>`;
        setScreen('result');
        focusFirst(S.el.result);
        if (!win) { try { S.api.menuMusic(); } catch (e) {} }
    }

    // ── TRANSITIONS ─────────────────────────────────────────────
    // Drawn on their own canvas above everything in the overlay. They are
    // timed in real milliseconds rather than fight time, so a slow frame does
    // not stretch the jump.
    function runFx(kind, dur, done) {
        S.fx = { kind, start: performance.now(), dur, done };
    }

    function drawFx(now) {
        const c = S.fxCtx;
        if (!c) return;
        c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
        c.clearRect(0, 0, S.w, S.h);
        const fx = S.fx;
        if (!fx) return;
        const ms = Math.max(0, now - fx.start);
        FX[fx.kind](c, ms, Math.min(1, ms / fx.dur));
        if (ms >= fx.dur) {
            S.fx = null;
            c.clearRect(0, 0, S.w, S.h);
            if (fx.done) fx.done();
        }
    }

    const FX = {
        // Into the field from the hangar: a hyperspace jump.
        jumpIn(c, ms) {
            const w = S.w, h = S.h, k = ms / 900;
            if (!S.streaks) {
                S.streaks = [];
                for (let i = 0; i < 140; i++) S.streaks.push({ a: rand(0, TAU), d: rand(0.05, 0.6) });
            }
            if (k > 0.55) S.el.overlay.classList.add('show-world');
            const fade = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
            c.fillStyle = `rgba(2,4,10,${fade})`;
            c.fillRect(0, 0, w, h);
            const R = Math.hypot(w, h) / 2;
            c.strokeStyle = `rgba(200,230,255,${0.85 * fade})`;
            c.lineWidth = 1.5;
            c.beginPath();
            for (const s of S.streaks) {
                const r0 = s.d * R * (0.3 + k * 2.2);
                const r1 = r0 + 20 + k * k * R * 0.9;
                c.moveTo(w / 2 + Math.cos(s.a) * r0, h / 2 + Math.sin(s.a) * r0);
                c.lineTo(w / 2 + Math.cos(s.a) * r1, h / 2 + Math.sin(s.a) * r1);
            }
            c.stroke();
        },
        // Into a planet's sky: a drop through cloud that thins out into the fight.
        skyDrop(c, ms) {
            const w = S.w, h = S.h, k = ms / 900;
            if (!S.puffs) {
                S.puffs = [];
                for (let i = 0; i < 26; i++) S.puffs.push({ a: rand(0, TAU), d: rand(0.05, 0.5), r: rand(0.12, 0.3) });
            }
            if (k > 0.5) S.el.overlay.classList.add('show-world');
            const fade = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
            c.fillStyle = `rgba(214,232,250,${fade})`;
            c.fillRect(0, 0, w, h);
            const R = Math.hypot(w, h) / 2;
            for (const p of S.puffs) {
                const d = p.d * R * (0.4 + k * 2.4);
                const x = w / 2 + Math.cos(p.a) * d, y = h / 2 + Math.sin(p.a) * d, r = p.r * R * (0.6 + k);
                const g = c.createRadialGradient(x, y, 0, x, y, r);
                g.addColorStop(0, `rgba(255,255,255,${0.9 * fade})`);
                g.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = g;
                c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
            }
        }
    };

    // ── THE SHOP SECTION ────────────────────────────────────────
    // Drawn into the game's own Shop list after its other blocks. Rows reuse
    // the Shop's look (sf-shop-row in
    // styles.css mirrors the inline styles renderShopItems writes).
    function renderShopSection(container) {
        if (!S.api || !container) return;
        let credits = 0;
        try { credits = S.api.getCredits(); } catch (e) {}
        const font = (() => { try { return S.api.uiFont(); } catch (e) { return "'Inter', sans-serif"; } })();
        const heading = (icon, text) => {
            const el = document.createElement('div');
            el.className = 'sf-shop-heading';
            el.style.fontFamily = font;
            // The icon, then the words as plain text.
            el.innerHTML = uiIcon(icon) + ' ';
            el.append(text);
            container.appendChild(el);
        };
        const row = (cls, html, btnText, btnCls, onClick, disabled) => {
            const el = document.createElement('div');
            el.className = 'sf-shop-row ' + cls;
            el.innerHTML = `<div class="sf-shop-text" style="font-family:${font}">${html}</div>
                <button type="button" class="sf-shop-btn ${btnCls}" style="font-family:${font}"${disabled ? ' disabled' : ''}>${btnText}</button>`;
            if (!disabled && onClick) el.querySelector('button').addEventListener('click', onClick);
            container.appendChild(el);
        };

        for (const grp of SHIP_GROUPS) {
            heading(grp.shopIcon, grp.shop);
            for (const id of SHIP_ORDER.filter(x => SHIPS[x].group === grp.id)) shipRow(id);
        }
        function shipRow(id) {
            const d = SHIPS[id];
            const owned = !!save.ships[id];
            const flying = save.ship === id;
            const st = shipStats(d, null);
            const spec = `Hull ${st.hull} · Shields ${st.shield} · Speed ${st.speed} · ${st.torps} torpedo${st.torps === 1 ? '' : 'es'}`;
            const html = `<div class="sf-shop-name">${esc(d.name)} ${owned ? uiIcon('check') : ''}${id === 'torrent' ? ' <span>— STARTER</span>' : ''}</div>
                <div class="sf-shop-desc">${esc(blurbOf(d))}</div><div class="sf-shop-spec">${spec}</div>`;
            if (owned) {
                row('is-owned', html, flying ? 'FLYING' : 'FLY THIS', flying ? 'is-owned' : 'is-fly',
                    () => { save.ship = id; persist(); try { S.api.refreshShop(); } catch (e) {} }, flying);
            } else {
                const afford = credits >= d.cost;
                row(afford ? 'is-afford' : '', html, `${fmt(d.cost)} CR`, afford ? 'is-afford' : '', () => buyShip(id), !afford);
            }
        }
        heading('build', 'STARFIGHT · SHIP UPGRADES');
        for (const u of UPGRADES) {
            const tier = save.upgrades[u.id] || 0;
            const maxed = tier >= u.costs.length;
            const cost = maxed ? 0 : u.costs[tier];
            const afford = !maxed && credits >= cost;
            const pips = '■'.repeat(tier) + '□'.repeat(u.costs.length - tier);
            const html = `<div class="sf-shop-name">${uiIcon(u.icon, u.tint)} ${esc(u.name)} <span class="sf-pips">${pips}</span></div>
                <div class="sf-shop-desc">${esc(u.desc)} Fitted to every ship you fly.${maxed ? '' : ` Tier ${tier + 1} of ${u.costs.length} next.`}</div>`;
            if (maxed) row('is-owned', html, 'MAXED', 'is-owned', null, true);
            else row(afford ? 'is-afford' : '', html, `${fmt(cost)} CR`, afford ? 'is-afford' : '', () => buyUpgrade(u.id), !afford);
        }
    }

    function buyShip(id) {
        const d = SHIPS[id];
        if (!d || save.ships[id]) return;
        let ok = false;
        try { ok = S.api.spend(d.cost); } catch (e) { ok = false; }
        if (!ok) return;
        save.ships[id] = true;
        save.ship = id;
        persist();
        try { S.api.refreshShop(); } catch (e) {}
        const named = the(d.name);
        try { S.api.announce(`${named[0].toUpperCase() + named.slice(1)} is in your hangar and set to fly.`, d.colors.glow, 4000, '🚀 SHIP ACQUIRED'); } catch (e) {}
    }

    function buyUpgrade(uid) {
        const u = UPGRADES.find(x => x.id === uid);
        if (!u) return;
        const tier = save.upgrades[uid] || 0;
        if (tier >= u.costs.length) return;
        let ok = false;
        try { ok = S.api.spend(u.costs[tier]); } catch (e) { ok = false; }
        if (!ok) return;
        save.upgrades[uid] = tier + 1;
        persist();
        try { S.api.refreshShop(); } catch (e) {}
        try { S.api.announce(`${u.name} tier ${tier + 1} fitted.`, '#38e1ff', 3500, '🔧 UPGRADE INSTALLED'); } catch (e) {}
    }

    // ── PUBLIC ──────────────────────────────────────────────────
    function init(api) {
        if (S.api || !api) return;
        S.api = api;
        loadSave();
        const tile = document.getElementById('btnStarfight');
        if (tile) tile.addEventListener('click', open);
    }

    return {
        init,
        open,
        renderShopSection,
        back,
        isOpen: () => S.open,
        // For headless probes on a local copy only: the live fight and save.
        _test: () => (S.api && S.api.isLocalBuild() ? { S, input, save: () => save, lead: () => (S.fight ? leadPoint(S.fight) : null), SHIPS, ENEMIES, LADDERS, CALL_INS, ladderOrder, callInPool, launchSquadron, spawnSuit } : null)
    };
})();
