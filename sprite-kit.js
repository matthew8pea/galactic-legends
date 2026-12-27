/* ──────────────────────────────────────────────────────────────────────────
   GALACTIC LEGENDS — CHARACTER SPRITE KIT

   A drop-in replacement for the plain circle/hex in Character.draw().
   See HANDOFF.md for the exact patch (line numbers, old and new code).

   Load it before game.js:
     <script src="sprite-kit.js"></script>

   Then in Character.draw(), where the circle/hex is drawn:

       SpriteKit.drawFighter(ctx, {
         x: this.x, y: this.y,
         angle: this.lastAimAngle || 0,
         color: this.color,
         kit: SpriteKit.kitFor(this),
         weapon: this.weapon,
         weaponConfig: this.weaponConfig,
         weaponColor: this.weaponConfig.melee ? this.saberColor
                                              : this.weaponConfig.color,
         reach: this.weaponConfig.reach || 0,
         bladeless: true,          // game.js draws the beam + its trail
         state: SpriteKit.stateFor(this, frameNow),
         t: frameNow
       });

   What it guarantees:
   • CHARACTER_SIZE (18) is still the silhouette — no hitbox, collision or
     arena-spacing change anywhere.
   • One roster `color` tints everything; no new per-character colour data.
   • Three tiers, front-weighted in value (dark rear yoke → light forward
     collar → lightest head at the leading edge), which is what makes facing
     legible at 36px.
   • Gear is four slots (body/helmet/shoulder/back). KIT_PRESETS names 29
     fighters; kitFor() falls back to isClone/isDroid/isWookiee/weapon, so
     the whole cast upgrades with zero data entry. A `kit` field on a roster
     entry beats both.
   • EVERY WEAPON_LIBRARY key has its own silhouette. 15 hold poses decide how
     a weapon is carried; WEAPON_SPECS decides what the hands are holding —
     barrel, bore, magazine, scope, muzzle, blade length, guard. An unknown key
     falls back on its config (melee → blade, else rifle) with a default spec. Fists and claws are their own
     poses because neither detaches — no hilt, no grip, both hands forward.
   • Procedural canvas only: no images, no atlas, no loader, no async.

   Leaves untouched: saber beams and trails, the Sith aura, Guardian skin
   aura, burn tongues, stun/choke rings, the commander pip, the hit flash and
   the nameplate. They all still draw around the sprite as they do now.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const R0 = 18;                      // CHARACTER_SIZE — the contract
  const TAU = Math.PI * 2;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── colour ramp from one roster hex ───────────────────────────────────
     Roster colours run from #111111 (Dark Trooper) to #ffff00 (327th), so
     the ramp clamps lightness before deriving: without the floor a
     near-black fighter loses every layer into one flat silhouette, and
     without the ceiling a yellow one loses its highlights. */
  function parseHex(hex) {
    let h = String(hex || '#888888').replace('#', '').trim();
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) h = '888888';
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0, s = 0; const l = (mx + mn) / 2;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, s, l];
  }
  const rampCache = new Map();
  // `top` lifts the lightness cap for a fighter who is meant to read white
  // (Stay Puft), and softens the shadow steps so he stays white in the shade;
  // everyone else keeps 0.78 so the highlights still show.
  function C(hex, top) {
    const key = (hex || '#888888') + (top ? '|' + top : '');
    const hit = rampCache.get(key);
    if (hit) return hit;
    const [r, g, b] = parseHex(hex || '#888888');
    const hsl = rgb2hsl(r, g, b);
    const h = Math.round(hsl[0]);
    const s = hsl[1];
    const l = cl(hsl[2], 0.24, top || 0.78);
    const f = (dl, ds, a) =>
      'hsla(' + h + ',' + Math.round(cl(s * (ds === undefined ? 1 : ds), 0, 1) * 100) + '%,' +
      Math.round(cl(l + (top && dl < 0 ? dl * 0.5 : dl), 0.05, 0.97) * 100) + '%,' + (a === undefined ? 1 : a) + ')';
    const out = {
      h: h, s: s, l: l,
      hi:   f(+0.26, 0.70),
      lit:  f(+0.13, 0.88),
      base: f(0, 1),
      mid:  f(-0.07, 1.02),
      dark: f(-0.17, 1.06),
      deep: f(-0.27, 1.10),
      ink:  f(-0.40, 0.85),
      glow: f(+0.28, 1.15)
    };
    rampCache.set(key, out);
    return out;
  }

  /* ── weapon families ──────────────────────────────────────────────────
     Every WEAPON_LIBRARY key in the game today, sorted by how it is HELD
     rather than by what it does. A key that is missing here falls back on
     its shape: melee → blade, otherwise → rifle. */
  const FAMILY_MEMBERS = {
    rifle:  ['blaster', 'bowcaster', 'minigun', 'sniper', 'beam', 'assaultrifle',
             'submachine', 'warforgedar', 'enhancedar', 'deadeyear', 'excaliber',
             'boomsniper', 'burstrifle', 'iocannon', 'voidlance', 'guards',
             'lasercannon', 'destroyergun', 'zeroenergy', 'halloweenblaster',
             'pumpkinlauncher',
             // The Season 3 End Event's. A HYDRA trooper's rifle, and the
             // Ghostbusters' proton wand, which is held like a short carbine
             // with the pack on the back doing the rest.
             'hydrarifle', 'protonstream'],
    pistol: ['lancehead', 'zap', 'computer', 'cubebolt', 'glock', 'sonictaser', 'hydrapistol'],
    blade:  ['lightsaber', 'darksaber', 'vibroblade', 'seekerssword', 'minersword', 'wrench',
             'laevateinn', 'scimitar', 'icedagger', 'katanas', 'skeletonsword',
             // Gamora's Godslayer and Drax's pair of knives (2026-11-01).
             'godslayer', 'draxdaggers',
             // Nebula's shock batons (2026-11-13): a rod in each hand.
             'shockbatons'],
    // Neither of these is an object the fighter holds — they are on the ends
    // of the arms and cannot be thrown (both are noThrow in WEAPON_LIBRARY),
    // so they get hands-forward poses with no hilt and no grip.
    fists:  ['gammafists', 'thingfists', 'grootfists', 'mongerfists', 'abomfists',
             'gauntletfists', 'antmanfists', 'antbite', 'puftfists',
             // Mr. Fantastic's and Red Hulk's (2026-11-10).
             'stretchfists', 'redhulkfists'],
    claws:  ['claws', 'pantherclaws'],
    // Marvel-specific holds. Each is here because the generic rifle pose was
    // actively wrong for it, not merely unflattering.
    // War Machine's gauntlets, Ultron's and his sentries' palms and the
    // Wasp's stingers are the same hold (2026-11-13).
    repulsor: ['repulsor', 'iceblast',   // palm-mounted; iceblast throws off the ring hand
               'warcannon', 'ultronblast', 'sentryblast', 'waspsting'],
    webshooter: ['webshooter'],   // wrist unit, two fingers curled in
    shield: ['shield', 'redshield'],   // a disc on the forearm, not a held object
    bow:    ['bow'],              // drawn stave across the aim line
    hammer: ['mjolnir', 'stormbreaker'],  // hafted, returnable, draw: 'wrench'
    dual:   ['dualglocks', 'quadblaster', 'twindc15', 'falconguns'],   // one pistol per hand
    // Long two-handed hafts with a head on the end: Namor's trident and the
    // Wakandan spear. Neither is a blade (the host draws no beam for them) and
    // neither is the Electrostaff's pose, which holds the middle of the haft;
    // these are held at the back and point at the target.
    polearm: ['trident', 'vibraniumspear'],
    // Doom's Ultimate Nullifier. A short rod in one hand, the emitter end
    // forward, glowing harder as a shot charges (o.charge).
    nullifier: ['nullifier'],
    spit:   ['poisonspit', 'slimeglob'],   // no object at all
    // The weapon is the mouth (Muncher, the terror dogs): jaws over the front
    // of the head, and nothing in the hands.
    bite:   ['muncherbite', 'terrorbite'],
    // The Reality Staff fires rather than swings, but it is held the same
    // way; without this it falls back to the rifle pose and reads as a gun.
    staff:  ['staff', 'realitystaff'],
    spread: ['focusshotgun', 'flamethrower'],
    // Melody's ghost fire, Gozer's lightning and Garraka's cold all come off
    // the open hands.
    // So do the Invisible Woman's force bolts and the Human Torch's fireballs.
    // And the Mind Stone's beam and Scarlet Witch's hex bolts (2026-11-13).
    // The Green Goblin's pumpkin bombs are thrown from an open hand (with one
    // in it: `bomb` in WEAPON_SPECS) and Magneto's shards never touch his.
    caster: ['lightning', 'spindash', 'ghostfire', 'gozerbolt', 'deathchill',
             'forcebolt', 'fireball', 'photonblast', 'mindbeam', 'hexbolt',
             'pumpkinbombs', 'metalshards'],
    none:   ['unarmed']
  };
  const FAMILY_OF = {};
  Object.keys(FAMILY_MEMBERS).forEach(fam => {
    FAMILY_MEMBERS[fam].forEach(k => { FAMILY_OF[k] = fam; });
  });
  // Blades that are metal rather than plasma — a solid edge, not a beam.
  const SOLID_BLADES = { wrench: 1, vibroblade: 1, seekerssword: 1, minersword: 1, scimitar: 1,
                       icedagger: 1, katanas: 1, skeletonsword: 1, godslayer: 1, draxdaggers: 1,
                       shockbatons: 1 };
  // Poses whose painter places its own hands, so the generic hand pass is skipped.
  const SELF_HANDED = { fists: 1, claws: 1, repulsor: 1, webshooter: 1,
                        shield: 1, dual: 1, spit: 1, nullifier: 1, bite: 1 };

  /* ── per-weapon hardware specs ─────────────────────────────────────────
     The FAMILY decides how a weapon is HELD. This table decides what the
     hands are actually holding, so every WEAPON_LIBRARY key reads differently
     at a glance without 50-odd hand-written painters.

     Rifle-ish:  st stock · rc receiver · bl barrel · bw bore · bar barrels
                 mg magazine (0 none · 1 box · 2 long · 3 drum · 4 twin)
                 sc scope (0 none · 1 low · 2 tall)
                 mz muzzle (0 none · 1 brake · 2 flare · 3 cone · 4 prongs)
                 lm crossbow limbs · tank fuel bottle
     Blade-ish:  bl length · bw width · gd guard (0 emitter · 1 bar · 2 cross)
                 cv curve · sol solid metal rather than plasma · fork jaws
     Pistol-ish: sl slide · bl barrel · mg magazine · emit rings · slab datapad
     Numbers track each weapon's real role — damage, cooldown and the
     WEAPON_LIBRARY `length` — so the biggest gun on screen is the biggest
     gun in the table. */
  const WEAPON_SPECS = {
    // rifles — the workhorses
    blaster:      { st: 12, rc: 14, bl: 8,  bw: 3.8, mg: 1, sc: 0, mz: 1 },
    submachine:   { st: 8,  rc: 12, bl: 5,  bw: 3.4, mg: 2, sc: 0, mz: 0 },
    assaultrifle: { st: 13, rc: 15, bl: 9,  bw: 4,   mg: 1, sc: 1, mz: 1 },
    warforgedar:  { st: 13, rc: 17, bl: 9,  bw: 4.4, mg: 2, sc: 1, mz: 1 },
    enhancedar:   { st: 13, rc: 16, bl: 10, bw: 4,   mg: 1, sc: 2, mz: 1 },
    deadeyear:    { st: 12, rc: 15, bl: 12, bw: 3.4, mg: 1, sc: 2, mz: 1 },
    burstrifle:   { st: 11, rc: 14, bl: 9,  bw: 3.6, mg: 1, sc: 1, mz: 4, bar: 3 },
    minigun:      { st: 10, rc: 18, bl: 11, bw: 6.5, mg: 3, sc: 0, mz: 0, bar: 4 },
    // rifles — the long shots
    sniper:       { st: 14, rc: 16, bl: 15, bw: 3.4, mg: 1, sc: 2, mz: 1 },
    boomsniper:   { st: 14, rc: 17, bl: 14, bw: 4.6, mg: 1, sc: 2, mz: 2 },
    excaliber:    { st: 15, rc: 19, bl: 19, bw: 4.2, mg: 1, sc: 2, mz: 1 },
    // rifles — the energy weapons
    beam:         { st: 10, rc: 16, bl: 7,  bw: 5,   mg: 0, sc: 0, mz: 3 },
    lasercannon:  { st: 11, rc: 18, bl: 9,  bw: 6.5, mg: 0, sc: 1, mz: 3 },
    destroyergun: { st: 12, rc: 20, bl: 10, bw: 7.5, mg: 0, sc: 1, mz: 3 },
    iocannon:     { st: 11, rc: 18, bl: 9,  bw: 6,   mg: 0, sc: 1, mz: 3 },
    voidlance:    { st: 12, rc: 16, bl: 14, bw: 4,   mg: 0, sc: 2, mz: 3 },
    guards:       { st: 10, rc: 13, bl: 7,  bw: 3.2, mg: 4, sc: 0, mz: 0, bar: 2 },
    // The Halloween generals'. Short and fat with a drum and a flared mouth —
    // a blunderbuss that fires something which goes off, so it should look
    // like it throws a lump rather than a bolt.
    halloweenblaster: { st: 10, rc: 15, bl: 7, bw: 6, mg: 3, sc: 0, mz: 2 },
    // The Giants'. A fat short tube with a flared mouth, and `pumpkin` puts the
    // round in that mouth until it is fired (game.js passes `loaded`), so an
    // empty tube is the reload. Drawn at the Giant's 2x, so the numbers are a
    // normal gun's.
    pumpkinlauncher: { st: 9, rc: 14, bl: 16, bw: 9, mg: 0, sc: 0, mz: 2, pumpkin: 1 },
    // HYDRA's issue rifle: a blaster's frame with a scope and a flared muzzle,
    // the Tesseract-blue of the Hydra Pistol in its bolts rather than its body.
    hydrarifle:   { st: 12, rc: 15, bl: 10, bw: 4,   mg: 1, sc: 1, mz: 2 },
    // The proton wand. Short, fat and stockless — the pack is the gun — with a
    // cone at the mouth for the stream.
    protonstream: { st: 6,  rc: 13, bl: 8,  bw: 4.6, mg: 0, sc: 0, mz: 3 },
    bowcaster:    { st: 12, rc: 14, bl: 7,  bw: 4,   mg: 0, sc: 0, mz: 0, lm: 14 },
    // pistols
    lancehead:    { sl: 13, bl: 7, mg: 1 },
    glock:        { sl: 12, bl: 5, mg: 1 },
    zap:          { sl: 11, bl: 8, mg: 0, emit: 1 },
    sonictaser:   { sl: 12, bl: 6, mg: 0, emit: 2 },
    hydrapistol:  { sl: 13, bl: 6, mg: 0, emit: 1 },   // Tesseract coil where the muzzle would be
    zeroenergy:   { sl: 12, bl: 7, mg: 0, emit: 3 },
    computer:     { sl: 14, bl: 3, mg: 0, slab: 1 },
    cubebolt:     { sl: 11, bl: 6, mg: 0, cube: 1 },
    // blades
    lightsaber:   { bl: 38, bw: 7,   gd: 0 },
    darksaber:    { bl: 36, bw: 8.5, gd: 1, cv: 1 },
    laevateinn:   { bl: 32, bw: 6,   gd: 1 },
    // Short and broad — a shard held in the fist, not a duellist's blade.
    icedagger:    { bl: 20, bw: 7,   gd: 0, sol: 1 },
    vibroblade:   { bl: 30, bw: 6,   gd: 0, sol: 1 },
    seekerssword: { bl: 34, bw: 7,   gd: 2, sol: 1 },
    minersword:   { bl: 28, bw: 7.5, gd: 1, sol: 1 },
    scimitar:     { bl: 38, bw: 8,   gd: 1, sol: 1, cv: 2 },
    // Deadpool's pair. `twin` paints a second hilt in the off hand and
    // moves the grips apart; game.js draws the two beams to match.
    katanas:      { bl: 34, bw: 5.5, gd: 1, sol: 1, cv: 1, twin: 1 },
    // The Skeleton Warriors'. A plain crossguard sword, a hand's length shorter
    // than a lightsaber: footsoldier's steel.
    skeletonsword: { bl: 30, bw: 6.5, gd: 2, sol: 1 },
    // Gamora's Godslayer: a long, narrow sword with a heavy guard and a slight
    // curve, the longest steel on the roster.
    godslayer:    { bl: 40, bw: 6,   gd: 2, sol: 1, cv: 1 },
    // Drax's knives, one in each hand like the katanas, a hand's length each.
    draxdaggers:  { bl: 18, bw: 6,   gd: 1, sol: 1, twin: 1 },
    // Nebula's batons: a pair again, narrow rods with no guard.
    shockbatons:  { bl: 20, bw: 4.5, gd: 0, sol: 1, twin: 1 },
    wrench:       { bl: 18, bw: 9,   gd: 0, sol: 1, fork: 1 },
    // spread
    focusshotgun: { st: 12, rc: 13, bl: 9, bw: 3.2, bar: 3 },
    flamethrower: { st: 11, rc: 15, bl: 7, bw: 5.5, bar: 1, tank: 1 },
    // poses with their own painter — the spec only tunes their scale
    repulsor:     { pad: 1 },
    iceblast:     { pad: 1, frost: 1 },
    webshooter:   { pad: 1 },
    shield:       { r: 12.5 },
    // Red Guardian's: `rings` are the four bands from the rim in, `star` the
    // star's colour. Red, white, red, and a red star on a white boss.
    redshield:    { r: 12.5, rings: ['#c8242c', '#f2f2f2', '#c8242c', '#f2f2f2'], star: '#c8242c' },
    bow:          { r: 15 },
    mjolnir:      { haft: 22, head: 15 },
    stormbreaker: { haft: 26, head: 18, axe: 1 },
    dualglocks:   { sl: 12, bl: 5 },
    // Star-Lord's pair. Longer slide and barrel than the Glocks they share the
    // two-handed pose with, so the silhouette reads as element guns rather than
    // as sidearms — they are the loudest thing he owns and should look it.
    quadblaster:  { sl: 14, bl: 8 },
    // Twisted Fox's pair of DC-15s, a rifle's length in each hand.
    twindc15:     { sl: 16, bl: 10 },
    // The two polearms: `len` is the haft forward of the lead hand, `head` what
    // sits on the end of it.
    trident:        { len: 34, head: 'trident' },
    vibraniumspear: { len: 36, head: 'spear' },
    nullifier:    { len: 15 },
    poisonspit:   { pad: 1 },
    staff:        { len: 27 },
    lightning:    { pad: 1 },
    spindash:     { pad: 1 },
    gammafists:   { fist: 13 },
    thingfists:   { fist: 14, rock: 1 },
    abomfists:    { fist: 13.5 },
    mongerfists:  { fist: 14, plate: 1 },
    grootfists:   { fist: 11, bark: 1 },
    // Thanos. One bare fist and one gold glove with the stones set across
    // the knuckles, the silhouette anyone would draw him by.
    gauntletfists: { fist: 14, gauntlet: 1 },
    // Stay Puft's: soft white mitts with a crease, not steel (`puft`).
    puftfists:    { fist: 14, puft: 1 },
    // `col` is a fist that is not steel: a glove or bare skin in that colour.
    // Mr. Fantastic's are small dark gloves (the reach is the arm's, not the
    // hand's); Red Hulk's are his own red hide with the knuckles glowing (`hot`).
    stretchfists: { fist: 10.5, col: '#22397a' },
    redhulkfists: { fist: 13.5, col: '#a8241b', hot: 1 },
    // The jaws: `jaw` is how far forward the bite reaches, `at` where the hinge
    // sits (a terror dog's is out on the end of its snout).
    muncherbite:  { jaw: 9, at: 12.5 },
    terrorbite:   { jaw: 7, at: 22 },
    slimeglob:    { pad: 1 },
    ghostfire:    { pad: 1 },
    gozerbolt:    { pad: 1 },
    deathchill:   { pad: 1 },
    forcebolt:    { pad: 1 },
    photonblast:  { pad: 1 },
    // The arrivals of 2026-11-13 that fire from the hands.
    warcannon:    { pad: 1 },
    ultronblast:  { pad: 1 },
    sentryblast:  { pad: 1 },
    waspsting:    { pad: 1 },
    mindbeam:     { pad: 1 },
    hexbolt:      { pad: 1 },
    pumpkinbombs: { pad: 1, bomb: 1 },
    metalshards:  { pad: 1 },
    falconguns:   { sl: 11, bl: 5 },
    fireball:     { pad: 1 },
    claws:        { cl: 17 },
    pantherclaws: { cl: 14, count: 4 },
    unarmed:      {}
  };
  const RIFLE_FALLBACK = { st: 12, rc: 15, bl: 9, bw: 4, mg: 1, sc: 1, mz: 1 };
  /** Hardware spec for a weapon key, resolving forged keys via baseKey. */
  function specFor(key, cfg) {
    return WEAPON_SPECS[(cfg && cfg.baseKey) || key] || RIFLE_FALLBACK;
  }

  /** Resolve a weapon key (including a forged 'forged:<id>' key via baseKey)
   *  to its pose family. */
  function familyOf(key, cfg) {
    const base = (cfg && cfg.baseKey) || key;
    if (FAMILY_OF[base]) return FAMILY_OF[base];
    if (cfg && cfg.melee) return 'blade';
    if (cfg && cfg.draw === 'none') return 'none';
    return 'rifle';
  }

  /* ── kit slots ─────────────────────────────────────────────────────────
     body:     organic | armor | robe | fur | droid | mech | ghost | dog
     helmet:   none | trooper | hood | dome | horned | mask | antenna | skull | pumpkin
               | slimer | muncher | melody | gozer | sailor | dog
     shoulder: none | pauldron | heavy | spike
     back:     none | cape | pack | jetpack | wings | bugwings
     `ghost` floats: a see-through glowing ball with a wisp of tail where the
     feet would be. `dog` is on all fours: a long body, four legs, a tail, and
     the head out front on a snout; it has no arms, so it carries a `bite`.
     `pale` lifts the ramp's lightness cap (0.78) for a fighter who has to
     read white, like Stay Puft.  */
  const DEFAULT_KIT = { body: 'organic', helmet: 'none', shoulder: 'none', back: 'none' };

  /* Per-character kits for fighters whose silhouette should not be the
     generic one their flags produce. Structural gear only — helmet type,
     shoulder weight, what is on their back — so each is an original shape
     built from the same four slots, not a traced likeness. Ids are the
     roster ids in game.js; anything not listed falls through to kitFor()'s
     flag rules below, and a `kit` field on the entry beats both. */
  const KIT_PRESETS = {
    // Grand Army — commanders read heavier than line troopers
    rex:        { body: 'armor', helmet: 'trooper', shoulder: 'heavy',    back: 'pack' },
    cody:       { body: 'armor', helmet: 'trooper', shoulder: 'heavy',    back: 'pack' },
    wolffe:     { body: 'armor', helmet: 'trooper', shoulder: 'heavy',    back: 'pack' },
    fives:      { body: 'armor', helmet: 'trooper', shoulder: 'pauldron', back: 'jetpack' },
    hardcase:   { body: 'armor', helmet: 'mask',    shoulder: 'heavy',    back: 'pack' },
    thorn:      { body: 'armor', helmet: 'mask',    shoulder: 'heavy',    back: 'pack' },
    fox_elite:  { body: 'armor', helmet: 'trooper', shoulder: 'heavy',    back: 'jetpack' },
    // Machines — the droid body, told apart by what is on top of it
    r2d2:       { body: 'droid', helmet: 'dome',    shoulder: 'none',     back: 'none' },
    c3po:       { body: 'mech',  helmet: 'dome',    shoulder: 'none',     back: 'none' },
    bb8:        { body: 'droid', helmet: 'dome',    shoulder: 'none',     back: 'none' },
    k2so:       { body: 'mech',  helmet: 'mask',    shoulder: 'pauldron', back: 'none' },
    ig11:       { body: 'droid', helmet: 'antenna', shoulder: 'none',     back: 'none' },
    ig88:       { body: 'droid', helmet: 'antenna', shoulder: 'pauldron', back: 'pack' },
    b1droid:    { body: 'droid', helmet: 'antenna', shoulder: 'none',     back: 'none' },
    superdroid: { body: 'mech',  helmet: 'mask',    shoulder: 'heavy',    back: 'none' },
    droideka:   { body: 'droid', helmet: 'dome',    shoulder: 'spike',    back: 'none' },
    magnaguard: { body: 'mech',  helmet: 'mask',    shoulder: 'spike',    back: 'cape' },
    bxcommando: { body: 'droid', helmet: 'mask',    shoulder: 'none',     back: 'pack' },
    darktrooper:{ body: 'mech',  helmet: 'horned',  shoulder: 'heavy',    back: 'jetpack' },
    hk47:       { body: 'droid', helmet: 'mask',    shoulder: 'pauldron', back: 'none' },
    '4lom':     { body: 'mech',  helmet: 'dome',    shoulder: 'none',     back: 'none' },
    sith_c3po:  { body: 'mech',  helmet: 'horned',  shoulder: 'spike',    back: 'cape' },
    // Wookiees
    chewie:     { body: 'fur',   helmet: 'none',    shoulder: 'none',     back: 'pack' },
    tarfful:    { body: 'fur',   helmet: 'none',    shoulder: 'heavy',    back: 'pack' },
    // Robed and hooded
    charred_anakin:    { body: 'robe', helmet: 'mask',   shoulder: 'heavy', back: 'cape' },
    senator_palpatine: { body: 'robe', helmet: 'none',   shoulder: 'none',  back: 'cape' },
    ultimate_palp:     { body: 'robe', helmet: 'hood',   shoulder: 'none',  back: 'cape' },
    // Marvel — ids confirmed against the roster in game.js
    ironman:    { body: 'mech',    helmet: 'mask',   shoulder: 'pauldron', back: 'jetpack' },
    spiderman:  { body: 'organic', helmet: 'mask',   shoulder: 'none',  back: 'none' },
    thor:       { body: 'armor',   helmet: 'none',   shoulder: 'heavy', back: 'cape' },
    loki:       { body: 'robe',    helmet: 'horned', shoulder: 'none',  back: 'cape' },
    cap:        { body: 'armor',   helmet: 'mask',   shoulder: 'pauldron', back: 'none' },
    hawkeye:    { body: 'organic', helmet: 'none',   shoulder: 'pauldron', back: 'pack' },
    groot:      { body: 'fur',     helmet: 'none',   shoulder: 'heavy', back: 'none' },
    // Brawlers — the weapon is the arms, so the shoulders carry the read
    venom:      { body: 'organic', helmet: 'none',   shoulder: 'spike', back: 'none' },
    hulk:       { body: 'organic', helmet: 'none',   shoulder: 'heavy', back: 'none' },
    thanos:     { body: 'armor',   helmet: 'none',   shoulder: 'heavy', back: 'none' },
    eternity:   { body: 'robe',    helmet: 'none',   shoulder: 'none',  back: 'cape' },
    antman:     { body: 'armor',   helmet: 'mask',   shoulder: 'none',  back: 'pack' },
    // Full mask, and the pack is where the two scabbards ride. A preset rather
    // than the flag rules because those key off the weapon, and his changes.
    deadpool:   { body: 'organic', helmet: 'mask',   shoulder: 'none',  back: 'pack' },
    // Gamora's dark hair going magenta at the ends (`hair`, `hairTip`), over a
    // jade face, with a pauldron for the Guardians' leathers. Drax is bald
    // (`bald`) and bare-chested, his slate skin cut with the red markings
    // (`marks`) across the shoulders, chest and scalp.
    gamora:     { body: 'organic', helmet: 'none',   shoulder: 'pauldron', back: 'none', hair: '#2a1424', hairTip: '#c2367a' },
    drax:       { body: 'organic', helmet: 'none',   shoulder: 'none',  back: 'none', bald: 1, marks: '#b3262e' },
    // Halloween. The skeletons are bare — a skull, no shoulders, nothing on
    // the back, because the shield rides there (game.js paints it) and the
    // body colour is the bone. The blade family's fallback would have hooded
    // and robed them like Jedi. `eyes` is read by the skull alone: the burnt
    // ones have a coal in each socket. The generals and lords are dressed for
    // rank: horns and a cape on the Bone Guard's side, the hood on the Burnt
    // Legion's, and the lords one step heavier at the shoulder than their
    // general.
    skeleton:      { body: 'organic', helmet: 'skull',  shoulder: 'none',  back: 'none' },
    burntskeleton: { body: 'organic', helmet: 'skull',  shoulder: 'none',  back: 'none', eyes: '#ff3b2f' },
    hawlo:         { body: 'armor',   helmet: 'horned', shoulder: 'pauldron', back: 'cape' },
    lordtreat:     { body: 'armor',   helmet: 'horned', shoulder: 'spike', back: 'cape' },
    wheen:         { body: 'robe',    helmet: 'hood',   shoulder: 'pauldron', back: 'cape' },
    lordtrick:     { body: 'robe',    helmet: 'hood',   shoulder: 'spike', back: 'cape' },
    // The Giants: a jack-o'-lantern for a head, carved and lit (`eyes` is the
    // candle). The Halloween Giant is a burlap brute with the spare pumpkins in a
    // pack; the Twisted Giant's pumpkin is rotten (`twisted`), cracked and
    // grinning crooked with a green light in it, over spikes and a ragged cape.
    halloweengiant: { body: 'organic', helmet: 'pumpkin', shoulder: 'heavy', back: 'pack', eyes: '#ffd23a' },
    twistedgiant:   { body: 'organic', helmet: 'pumpkin', shoulder: 'spike', back: 'cape', eyes: '#8dff3a', twisted: 1 },
    // The Season 3 End Event's cast. Doctor Doom is steel plate under a green
    // hooded cloak with a steel mask in the hood: his roster colour is the
    // armour, `cloak` cuts the hood and cape from a second colour and `face`
    // is the mask. The Winter Soldier is Bucky in black with the silver arm
    // (`arm`, a red star at the shoulder); Namor has the ears and the ankle
    // wings; the HYDRA trooper wears the red badge (`emblem`). The three twisted
    // fighters take the Twisted Giant's `twisted` rot on their guns, over the
    // silhouettes of the fighters they were twisted from. The Ghostbusters are
    // bare-headed in flight suits with a proton pack (`pack: 'proton'`).
    drdoom:          { body: 'armor',   helmet: 'hood',    shoulder: 'pauldron', back: 'cape', cloak: '#2f6b3a', face: '#b9c1c8' },
    wintersoldier:   { body: 'organic', helmet: 'mask',    shoulder: 'none',     back: 'pack', arm: '#c3cad2' },
    namor:           { body: 'organic', helmet: 'none',    shoulder: 'none',     back: 'none', ears: 1, wings: 1 },
    hydrasoldier:    { body: 'armor',   helmet: 'mask',    shoulder: 'pauldron', back: 'pack', emblem: '#c8102e' },
    wakandansoldier: { body: 'armor',   helmet: 'none',    shoulder: 'pauldron', back: 'none' },
    twistedfox:      { body: 'armor',   helmet: 'trooper', shoulder: 'heavy',    back: 'pack', twisted: 1 },
    twistedjonesy:   { body: 'organic', helmet: 'none',    shoulder: 'pauldron', back: 'pack', twisted: 1 },
    twistedposeidon: { body: 'organic', helmet: 'none',    shoulder: 'heavy',    back: 'none', twisted: 1 },
    winston:         { body: 'organic', helmet: 'none',    shoulder: 'none',     back: 'pack', pack: 'proton' },
    egon:            { body: 'organic', helmet: 'none',    shoulder: 'none',     back: 'pack', pack: 'proton' },
    ray:             { body: 'organic', helmet: 'none',    shoulder: 'none',     back: 'pack', pack: 'proton' },
    peter:           { body: 'organic', helmet: 'none',    shoulder: 'none',     back: 'pack', pack: 'proton' },
    // The rest of the Ghostbusters season. The three ghosts float (`ghost`):
    // Slimer is mostly mouth, Muncher's mouth is his weapon (the bite family
    // paints the jaws) under two yellow eyes, and Melody has her dark hair down
    // her back. Stay Puft wears the sailor's cap with the red bow at his neck
    // (`scarf`); Gozer the white flat-top and the red eyes; Garraka the horns,
    // the cold eyes and a cloak darker than his robe. The terror dogs are on
    // all fours with ram's horns and red eyes.
    melody:          { body: 'ghost',   helmet: 'melody',  shoulder: 'none',     back: 'none', hair: '#1d2740' },
    slimer:          { body: 'ghost',   helmet: 'slimer',  shoulder: 'none',     back: 'none' },
    muncher:         { body: 'ghost',   helmet: 'muncher', shoulder: 'none',     back: 'none', eyes: '#ffd23a' },
    staypuft:        { body: 'organic', helmet: 'sailor',  shoulder: 'none',     back: 'none', scarf: '#c8102e', pale: 0.9 },
    gozer:           { body: 'organic', helmet: 'gozer',   shoulder: 'none',     back: 'none', eyes: '#ff3a3a' },
    garraka:         { body: 'robe',    helmet: 'horned',  shoulder: 'spike',    back: 'cape', eyes: '#bfefff', cloak: '#1c2733' },
    keymaster:       { body: 'dog',     helmet: 'dog',     shoulder: 'none',     back: 'none', eyes: '#ff3a2a' },
    gatekeeper:      { body: 'dog',     helmet: 'dog',     shoulder: 'none',     back: 'none', eyes: '#ff3a2a' },
    // The arrivals of 2026-11-10. The Fantastic Four's other three wear the
    // suit's blue with the badge on the chest (`four`): Mr. Fantastic's brown
    // hair is grey at the temples (`temples`), the Invisible Woman's is blonde
    // and down her back (`longHair`, Melody's hair on a walking body), and the
    // Human Torch is alight from head to foot (`aflame`, and no hair to burn).
    // Red Guardian is Cap's silhouette a size heavier, with a white star
    // (`star`) on his back as well as the one on his shield. Red Hulk is the Hulk's build
    // with black hair and lit eyes (`eyes`, read on a bare head too now).
    mrfantastic:    { body: 'organic', helmet: 'none', shoulder: 'none',  back: 'none', hair: '#4a382a', temples: '#d9dde2', four: '#ffffff' },
    invisiblewoman: { body: 'organic', helmet: 'none', shoulder: 'none',  back: 'none', hair: '#f0d27a', longHair: 1, four: '#ffffff' },
    humantorch:     { body: 'organic', helmet: 'none', shoulder: 'none',  back: 'none', bald: 1, aflame: 1 },
    redguardian:    { body: 'armor',   helmet: 'mask', shoulder: 'heavy', back: 'none', star: '#f2f2f2' },
    redhulk:        { body: 'organic', helmet: 'none', shoulder: 'heavy', back: 'none', hair: '#16100e', eyes: '#ffd23a' },
    // Captain Marvel (2026-11-11): the suit's navy, red over both shoulders
    // (`caps`), the gold star on her back where it can be seen, fair hair.
    captainmarvel:  { body: 'armor',   helmet: 'none', shoulder: 'none',  back: 'none', hair: '#e6c15a', caps: '#c8242c', star: '#ffd24a' },
    // The arrivals of 2026-11-13. War Machine is Iron Man's silhouette a size
    // heavier in gunmetal, with the cannon on his left shoulder (`gun`).
    // Falcon has the wings (`back: 'wings'`, folded to walk and open in a
    // roll, which is his flight) and red goggles. Vision is green with a
    // yellow cape (`cloak`, kept bright by `brightCloak`), a crimson head
    // (`headCol`) and the Mind Stone in his brow (`gem`). Nebula is bald and
    // blue with her dark plating lines (`marks`) and a metal left arm with no
    // star on it (`plainArm`). Ultron is bare silver plate with the swept
    // horns, red eyes and red light in the seams down his back (`seams`); a
    // sentry is the same shape, duller, in blue, with no spikes. Scarlet
    // Witch wears red with her auburn hair down her back and the headdress
    // (`crown`). The Wasp is gold with navy at the shoulders, masked, on four
    // clear wings that never stop (`back: 'bugwings'`).
    warmachine:     { body: 'mech',    helmet: 'mask',   shoulder: 'heavy', back: 'jetpack', gun: 1 },
    falcon:         { body: 'organic', helmet: 'none',   shoulder: 'none',  back: 'wings', wingCol: '#b3262e', hair: '#1a1410', goggles: '#ff4a3a' },
    vision:         { body: 'organic', helmet: 'none',   shoulder: 'none',  back: 'cape', cloak: '#e8c53a', brightCloak: 1, headCol: '#c2334d', bald: 1, gem: '#ffe14a' },
    nebula:         { body: 'organic', helmet: 'none',   shoulder: 'none',  back: 'none', bald: 1, marks: '#1c2f5c', arm: '#aab3bd', plainArm: 1 },
    ultron:         { body: 'mech',    helmet: 'horned', shoulder: 'spike', back: 'none', eyes: '#ff2a2a', seams: '#ff3a2a' },
    ultronsentry:   { body: 'mech',    helmet: 'horned', shoulder: 'none',  back: 'none', eyes: '#6ac8ff', seams: '#6ac8ff' },
    scarletwitch:   { body: 'robe',    helmet: 'none',   shoulder: 'none',  back: 'cape', hair: '#8a3a22', longHair: 1, crown: '#e0263a' },
    wasp:           { body: 'armor',   helmet: 'mask',   shoulder: 'none',  back: 'bugwings', caps: '#1b2a4a' },
    // The Green Goblin and Magneto, the same day. The Goblin is green plate
    // under a purple hood (`cloak` is the hood's colour) with a green face in
    // it, yellow eyes that are lit (`eyes`) and a long ear swept back each
    // side (`ears`), and he stands on his glider (`back: 'glider'`, drawn
    // under him, so he has no stride). Magneto is crimson with a purple cape
    // and the helmet: its face opening, the purple trim over the crown and
    // the swept point either side of the brow (`helmet: 'magneto'`). `headCol`
    // keeps the helmet red: a bare head is lit paler than its body, which on
    // crimson is pink.
    greengoblin:    { body: 'armor',   helmet: 'hood',   shoulder: 'spike', back: 'glider', cloak: '#6a2f9e', face: '#58b84f', faceDark: '#1f5a24', eyes: '#ffe14a', ears: '#8fe07a' },
    magneto:        { body: 'armor',   helmet: 'magneto', shoulder: 'pauldron', back: 'cape', cloak: '#7a3fb0', brightCloak: 1, headCol: '#b3262e', trim: '#9a5cd6' },
    // Not a roster id: the ants Ant-Man calls (characterId 'ant'). The
    // antenna helmet the droids wear is the nearest thing to feelers.
    ant:        { body: 'organic', helmet: 'antenna', shoulder: 'none', back: 'none' },
    // The Star Wars villains added 2026-11-06. Baylan's long grey hair over a
    // traveller's robe and cloak; Shin's dark hair tied back and one pauldron;
    // the Seventh Sister in the Inquisitors' plate and mask; Mother Talzin's
    // tall crown (the horns), with a cloak darker than her robe and green light
    // in her eyes; Pre Vizsla's T-visor (the trooper helmet) and jetpack.
    baylan:        { body: 'robe',    helmet: 'none',    shoulder: 'pauldron', back: 'cape', hair: '#b9b2a6' },
    shinhati:      { body: 'organic', helmet: 'none',    shoulder: 'pauldron', back: 'none', hair: '#1a1410' },
    seventhsister: { body: 'armor',   helmet: 'mask',    shoulder: 'pauldron', back: 'cape' },
    talzin:        { body: 'robe',    helmet: 'horned',  shoulder: 'spike',    back: 'cape', eyes: '#3dff7a', cloak: '#2a0f16' },
    previzsla:     { body: 'armor',   helmet: 'trooper', shoulder: 'pauldron', back: 'jetpack' },
    // Oddities
    jabba:       { body: 'organic', helmet: 'none', shoulder: 'heavy', back: 'none' },
    cousin_crew: { body: 'mech',    helmet: 'dome', shoulder: 'heavy', back: 'jetpack' }
  };

  /** Derive a kit from the flags a roster entry already carries, so the
   *  whole cast upgrades with no new data. Refine individuals by adding a
   *  `kit` field to their roster entry — kitFor() prefers it. */
  function kitFor(e) {
    if (!e) return DEFAULT_KIT;
    if (e.kit) return Object.assign({}, DEFAULT_KIT, e.kit);
    const preset = KIT_PRESETS[e.characterId || e.id];
    if (preset) return preset;
    const fam = familyOf(e.weapon || 'blaster', e.weaponConfig);
    if (e.isDroid) return { body: 'droid', helmet: 'dome', shoulder: 'none', back: 'none' };
    if (e.isWookiee) return { body: 'fur', helmet: 'none', shoulder: 'none', back: 'pack' };
    if (e.isClone) return { body: 'armor', helmet: 'trooper', shoulder: 'pauldron', back: 'pack' };
    if (fam === 'fists' || fam === 'claws' || fam === 'spit') {
      return { body: 'organic', helmet: 'none', shoulder: 'heavy', back: 'none' };
    }
    if (fam === 'repulsor') return { body: 'mech', helmet: 'mask', shoulder: 'pauldron', back: 'jetpack' };
    if (fam === 'webshooter') return { body: 'organic', helmet: 'mask', shoulder: 'none', back: 'none' };
    if (fam === 'shield') return { body: 'armor', helmet: 'mask', shoulder: 'pauldron', back: 'none' };
    if (fam === 'bow') return { body: 'organic', helmet: 'none', shoulder: 'pauldron', back: 'pack' };
    if (fam === 'hammer') return { body: 'armor', helmet: 'none', shoulder: 'heavy', back: 'cape' };
    if (fam === 'dual') return { body: 'organic', helmet: 'none', shoulder: 'none', back: 'none' };
    if (fam === 'blade' || fam === 'caster') {
      return { body: 'robe', helmet: 'hood', shoulder: 'none', back: 'cape' };
    }
    if (fam === 'staff') return { body: 'armor', helmet: 'mask', shoulder: 'spike', back: 'none' };
    return { body: 'armor', helmet: 'mask', shoulder: 'pauldron', back: 'jetpack' };
  }

  /* ── primitives ───────────────────────────────────────────────────────── */
  const ST = { d: '#161b21', m: '#39424d', l: '#586371', hi: '#7c8896' };

  function rr(ctx, x, y, w, h, r, fill, stroke, lw) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function dot(ctx, x, y, r, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill();
  }
  function seg(ctx, x1, y1, x2, y2) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function glowDot(ctx, x, y, r, col) {
    ctx.save();
    ctx.shadowBlur = 12; ctx.shadowColor = col;
    dot(ctx, x, y, r, col);
    dot(ctx, x, y, r * 0.45, '#ffffff');
    ctx.restore();
  }
  function polyPath(ctx, n, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (TAU / n) * i + rot;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /* ── pumpkins (the Halloween Giants) ──────────────────────────────────── */
  const PUMPKIN_RIPE = { hi: '#ffd58a', base: '#ff8a1c', deep: '#a8400a', ink: '#4a1a04',
                         rib: 'rgba(110,35,0,0.6)', stem: '#3f5a1e', glow: '#ffd23a' };
  const PUMPKIN_ROT  = { hi: '#c49a5a', base: '#8a4a16', deep: '#2a1206', ink: '#140802',
                         rib: 'rgba(20,10,0,0.7)', stem: '#1a1f10', glow: '#8dff3a' };

  /** A plain pumpkin: ribbed ball and a stem. The launcher's round. */
  function paintPumpkin(ctx, px, py, r, rot) {
    const P = rot ? PUMPKIN_ROT : PUMPKIN_RIPE;
    const g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.1, px, py, r * 1.15);
    g.addColorStop(0, P.hi); g.addColorStop(0.5, P.base); g.addColorStop(1, P.deep);
    ctx.beginPath(); ctx.arc(px, py, r, 0, TAU);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = P.ink; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.strokeStyle = P.rib; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(px, py, r * 0.45, r, 0, 0, TAU); ctx.stroke();
    dot(ctx, px - r * 0.2, py, r * 0.22, P.stem);
  }

  /** The Giants' head. Seen from above a pumpkin is ribs running out from the
   *  stem, which is what stops it reading as an orange ball; the face is cut
   *  into the leading edge, eyes nearer the crown and the grin on the rim, and
   *  lit from inside with the kit's `eyes`. `twisted` rots it: darker skin,
   *  blotches and a crack, a curled thorny stem, slanted eyes of two sizes and
   *  a jagged grin. */
  function paintPumpkinHead(ctx, hx, hr, kit, lx, ly) {
    const rot = !!kit.twisted;
    const P = rot ? PUMPKIN_ROT : PUMPKIN_RIPE;
    const glow = kit.eyes || P.glow;
    const R = hr + 2.2;
    const g = ctx.createRadialGradient(hx + lx * 4, ly * 4, 0.8, hx, 0, R * 1.25);
    g.addColorStop(0, P.hi); g.addColorStop(0.45, P.base); g.addColorStop(1, P.deep);
    ctx.beginPath(); ctx.ellipse(hx, 0, R * 0.92, R, 0, 0, TAU);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = P.ink; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.save();
    ctx.beginPath(); ctx.ellipse(hx, 0, R * 0.92, R, 0, 0, TAU); ctx.clip();
    ctx.strokeStyle = P.rib; ctx.lineWidth = 1.1;
    for (let i = 0; i < 6; i++) {
      const a = (TAU / 6) * i + 0.3;
      ctx.beginPath(); ctx.moveTo(hx - 1.5, 0);
      ctx.quadraticCurveTo(hx - 1.5 + Math.cos(a + 0.4) * R * 0.55, Math.sin(a + 0.4) * R * 0.55,
                           hx - 1.5 + Math.cos(a) * R * 1.1, Math.sin(a) * R * 1.1);
      ctx.stroke();
    }
    if (rot) {
      dot(ctx, hx - 5, -4.5, 2.4, 'rgba(25,12,4,0.6)');
      dot(ctx, hx - 2.5, 5.5, 1.7, 'rgba(25,12,4,0.55)');
      dot(ctx, hx + 2, -7, 1.3, 'rgba(25,12,4,0.5)');
      ctx.strokeStyle = 'rgba(10,4,0,0.85)'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(hx - 8, 3); ctx.lineTo(hx - 5, 1.2); ctx.lineTo(hx - 4, 4); ctx.lineTo(hx - 1, 2.6);
      ctx.stroke();
    }
    ctx.restore();

    if (rot) {
      ctx.strokeStyle = P.stem; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx - 1.5, 0);
      ctx.quadraticCurveTo(hx - 8, -1, hx - 7, -6); ctx.quadraticCurveTo(hx - 6.5, -8.5, hx - 4, -8);
      ctx.stroke();
      ctx.lineWidth = 1; ctx.lineCap = 'butt';
      seg(ctx, hx - 6.2, -2.5, hx - 8.6, -3.4);
      seg(ctx, hx - 7.4, -5.6, hx - 9.4, -5);
    } else {
      rr(ctx, hx - 3.4, -1.7, 3.8, 3.4, 1.2, P.stem, P.ink, 0.8);
    }

    ctx.save();
    ctx.shadowBlur = 9; ctx.shadowColor = glow; ctx.fillStyle = glow;
    if (rot) {
      [[-1, 1], [1, 1.3]].forEach(([sg, k]) => {
        ctx.beginPath();
        ctx.moveTo(hx + 2.0, sg * 1.3);
        ctx.lineTo(hx + 3.0, sg * (1.6 + 3.4 * k));
        ctx.lineTo(hx + 5.2, sg * 2.1);
        ctx.closePath(); ctx.fill();
      });
      ctx.beginPath();
      ctx.moveTo(hx + 5.4, -5);
      ctx.lineTo(hx + 7.8, -3.6); ctx.lineTo(hx + 6.6, -2.2); ctx.lineTo(hx + 8.6, -0.6);
      ctx.lineTo(hx + 7.0, 0.9); ctx.lineTo(hx + 8.4, 2.6); ctx.lineTo(hx + 6.8, 3.6);
      ctx.lineTo(hx + 7.4, 5.2); ctx.lineTo(hx + 5.6, 4.4);
      ctx.quadraticCurveTo(hx + 6.4, 0, hx + 5.4, -5);
      ctx.fill();
    } else {
      [-1, 1].forEach(sg => {
        ctx.beginPath();
        ctx.moveTo(hx + 2.0, sg * 3.3);
        ctx.lineTo(hx + 4.9, sg * 1.4);
        ctx.lineTo(hx + 4.9, sg * 5.2);
        ctx.closePath(); ctx.fill();
      });
      ctx.beginPath();
      ctx.moveTo(hx + 5.8, -4.8);
      ctx.quadraticCurveTo(hx + 9.4, 0, hx + 5.8, 4.8);
      ctx.lineTo(hx + 6.4, 2.2); ctx.lineTo(hx + 7.2, 1.2); ctx.lineTo(hx + 6.8, -0.2);
      ctx.lineTo(hx + 7.2, -1.4); ctx.lineTo(hx + 6.4, -2.4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* Melee arc: wind up back, fast cut through, slow recover. Matches the
     commitment the hitbox already has (pendingSwingAt in game.js). */
  function swingCurve(p) {
    if (p < 0.30) return -0.55 * (p / 0.30);
    if (p < 0.48) return -0.55 + ((p - 0.30) / 0.18) * 1.80;
    if (p < 0.72) return 1.25 - ((p - 0.48) / 0.24) * 1.25;
    return 0;
  }

  function muzzleFlash(ctx, x, y, col, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowBlur = 18; ctx.shadowColor = col;
    ctx.fillStyle = col; ctx.globalAlpha = 0.92;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (TAU / 8) * i;
      const r = i % 2 ? size * 0.34 : size;
      const px = Math.cos(a) * r * (i % 4 === 0 ? 1.3 : 1);
      const py = Math.sin(a) * r * 0.72;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    dot(ctx, 0, 0, size * 0.36, '#ffffff');
    ctx.globalAlpha = 0.32; ctx.lineWidth = 1.4; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(0, 0, size * 1.35, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  /* ── weapon painters ───────────────────────────────────────────────────
     Local space: +X is forward, origin is the body centre. Each returns the
     two grip points the hands take, so the arms are posed by the weapon
     rather than by a table that has to be kept in step with it. */
  function paintRifle(ctx, wcol, flash, p, load) {
    const y = -8.5;
    const recEnd = -6 + p.st + p.rc * 0.42;
    if (p.lm) {                                                    // crossbow limbs
      ctx.save();
      ctx.strokeStyle = ST.m; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(recEnd - 2, y, p.lm, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
      seg(ctx, recEnd + 3, y - p.lm * 0.93, recEnd - 5, y);
      seg(ctx, recEnd + 3, y + p.lm * 0.93, recEnd - 5, y);
      ctx.restore();
    }
    rr(ctx, -6, y - 3.2, p.st, 6.4, 2.2, ST.m, ST.d, 1.2);                // stock
    rr(ctx, -6 + p.st * 0.9, y - 4.2, p.rc, 8.4, 2.6, ST.l, ST.d, 1.2);   // receiver
    if (p.sc) {                                                           // sight
      const sh = p.sc === 2 ? 3.6 : 2.6, sl = p.sc === 2 ? 9 : 5.5;
      rr(ctx, -2 + p.st * 0.9, y - 4.2 - sh, sl, sh + 0.6, 1.3, ST.d);
      if (p.sc === 2) dot(ctx, -2 + p.st * 0.9 + sl, y - 4.2 - sh * 0.5, 1.5, wcol);
    }
    if (p.mg === 1) rr(ctx, -1 + p.st, y + 3.4, 5.5, 8, 1.8, ST.m, ST.d, 1);
    if (p.mg === 2) rr(ctx, -1 + p.st, y + 3.4, 5.5, 12, 1.8, ST.m, ST.d, 1);
    if (p.mg === 3) {                                                     // drum
      dot(ctx, 2 + p.st, y + 7, 6.5, ST.m);
      ctx.strokeStyle = ST.d; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(2 + p.st, y + 7, 6.5, 0, TAU); ctx.stroke();
    }
    if (p.mg === 4) {                                                     // twin cells
      rr(ctx, -1 + p.st, y + 3.2, 4, 7, 1.6, ST.m, ST.d, 1);
      rr(ctx, 4 + p.st, y + 3.2, 4, 7, 1.6, ST.m, ST.d, 1);
    }
    const bars = p.bar || 1;
    for (let i = 0; i < bars; i++) {
      const off = bars === 1 ? 0 : (i - (bars - 1) / 2) * (p.bw * 0.62);
      rr(ctx, recEnd, y + off - p.bw / 2, p.bl, p.bw, p.bw / 2, ST.m, ST.d, 1);
    }
    const mx = recEnd + p.bl;
    if (p.mz === 1) rr(ctx, mx, y - p.bw * 0.72, 3.2, p.bw * 1.44, 1.5, ST.hi, ST.d, 1);
    if (p.mz === 2) rr(ctx, mx, y - p.bw, 4, p.bw * 2, 1.8, ST.hi, ST.d, 1);
    if (p.mz === 3) {                                                     // energy cone
      ctx.beginPath();
      ctx.moveTo(mx, y - p.bw * 0.55); ctx.lineTo(mx + 6, y - p.bw * 1.15);
      ctx.lineTo(mx + 6, y + p.bw * 1.15); ctx.lineTo(mx, y + p.bw * 0.55);
      ctx.closePath(); ctx.fillStyle = ST.hi; ctx.fill();
      ctx.strokeStyle = ST.d; ctx.lineWidth = 1; ctx.stroke();
    }
    if (p.mz === 4) [-1, 1].forEach(sg =>                                 // prongs
      rr(ctx, mx, y + sg * p.bw * 0.7 - 1, 5, 2, 1, ST.hi));
    const tip = mx + (p.mz === 3 ? 7 : p.mz ? 4 : 1);
    if (p.pumpkin) {
      // The round sits in the flared mouth until it goes; nothing glows in an
      // empty tube.
      // Clear of the front hand (GRIPS.rifle, x 23), so it reads as held.
      if (!load || load.loaded) paintPumpkin(ctx, mx + p.bw * 0.56, y, p.bw * 0.62, load && load.rot);
      if (flash) muzzleFlash(ctx, tip + 1.5, y, wcol, 6 + p.bw);
      return;
    }
    glowDot(ctx, tip, y, 1.3 + p.bw * 0.14, wcol);
    if (flash) muzzleFlash(ctx, tip + 1.5, y, wcol, 6 + p.bw);
  }
  function paintPistol(ctx, wcol, flash, p) {
    const y = -9;
    rr(ctx, 5, y + 2, 5.5, p.mg ? 7.2 : 6, 1.8, ST.m, ST.d, 1);           // grip
    if (p.slab) {                                                         // datapad
      rr(ctx, 1, y - 5, p.sl, 10, 2, ST.l, ST.d, 1.3);
      rr(ctx, 3.5, y - 3, p.sl - 5, 6, 1, wcol);
    } else {
      rr(ctx, 3, y - 3.4, p.sl, 6.8, 2.2, ST.l, ST.d, 1.2);               // slide
    }
    const bx = 3 + p.sl;
    if (p.cube) {
      rr(ctx, bx - 1, y - 3.4, 6.8, 6.8, 1.4, ST.hi, ST.d, 1);
    } else if (p.emit) {                                                  // emitter rings
      ctx.save();
      ctx.strokeStyle = wcol; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.shadowBlur = 9; ctx.shadowColor = wcol;
      for (let i = 0; i < p.emit; i++) {
        ctx.beginPath(); ctx.arc(bx - 1, y, 3 + i * 2.4, -0.95, 0.95); ctx.stroke();
      }
      ctx.restore();
    } else {
      rr(ctx, bx, y - 1.9, p.bl, 3.8, 1.9, ST.m, ST.d, 1);                // barrel
    }
    const tip = bx + (p.emit ? 3 + p.emit * 2.4 : p.cube ? 7 : p.bl + 1);
    glowDot(ctx, tip, y, 1.5, wcol);
    if (flash) muzzleFlash(ctx, tip + 1, y, wcol, 6.5);
  }
  function paintSpread(ctx, wcol, flash, p) {
    const y = -8.5;
    rr(ctx, -6, y - 3.4, p.st, 6.8, 2.4, ST.m, ST.d, 1.2);                // stock
    rr(ctx, -6 + p.st * 0.9, y - 5.8, p.rc, 11.6, 3, ST.l, ST.d, 1.2);    // body
    if (p.tank) {                                                         // fuel bottle
      dot(ctx, -9, y + 3, 5.5, ST.m);
      ctx.strokeStyle = ST.d; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(-9, y + 3, 5.5, 0, TAU); ctx.stroke();
    }
    const bx = -6 + p.st + p.rc * 0.5, n = p.bar || 3;
    for (let i = 0; i < n; i++) {
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 4.2;
      rr(ctx, bx, y + off - p.bw / 2, p.bl, p.bw, p.bw / 2, ST.m, ST.d, 1);
    }
    const tip = bx + p.bl + 1;
    glowDot(ctx, tip, y, 2, wcol);
    if (flash) for (let i = 0; i < n; i++) {
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 4.2;
      muzzleFlash(ctx, tip, y + off, wcol, 6.5);
    }
  }
  function paintStaff(ctx, wcol) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = ST.d; ctx.lineWidth = 7.5; seg(ctx, -22, 7, 27, -7);
    ctx.strokeStyle = ST.m; ctx.lineWidth = 5; seg(ctx, -22, 7, 27, -7);
    ctx.strokeStyle = ST.l; ctx.lineWidth = 2; seg(ctx, -22, 7, 27, -7);
    ctx.restore();
    ctx.save(); ctx.translate(4, -1.2); ctx.rotate(-0.29);
    rr(ctx, -5, -3.5, 11, 7, 2.5, ST.hi, ST.d, 1);
    ctx.restore();
    glowDot(ctx, 27, -7, 2.8, wcol);
    glowDot(ctx, -22, 7, 2.2, wcol);
    return [[15, -3], [1, 0.5]];
  }
  function paintBlade(ctx, wcol, reach, solid, bladeless, p) {
    rr(ctx, 2, -3.6, 5, 7.2, 1.8, ST.d);                                  // pommel
    rr(ctx, 6, -3.2, 14, 6.4, 2.2, ST.l, ST.d, 1.2);                      // hilt
    if (p.gd === 2) {                                                     // crossguard
      rr(ctx, 19, -7.5, 3.6, 15, 1.6, ST.hi, ST.d, 1);
      rr(ctx, 17, -2, 6, 4, 1.4, ST.l, ST.d, 1);
    } else if (p.gd === 1) {
      rr(ctx, 19, -4.6, 4, 9.2, 1.6, ST.hi, ST.d, 1);                     // bar guard
    } else {
      rr(ctx, 19, -4, 3.4, 8, 1.5, ST.hi, ST.d, 1);                       // emitter
    }
    // The host already draws the beam (and its trail) from the body centre.
    if (bladeless) return;
    const bx = 23, len = Math.max(18, p.bl || reach || 30), bw = (p.bw || 7) / 2;
    if (p.fork) {                                                         // wrench jaws
      rr(ctx, bx, -bw - 1, len * 0.62, bw * 2 + 2, 2, wcol, ST.d, 1);
      [-1, 1].forEach(sg =>
        rr(ctx, bx + len * 0.55, sg * bw - 1.4, len * 0.45, 2.8, 1.2, wcol, ST.d, 1));
      return;
    }
    if (solid || p.sol) {
      const cv = (p.cv || 0) * 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, -bw);
      ctx.quadraticCurveTo(bx + len * 0.6, -bw - cv, bx + len, -cv * 0.4);
      ctx.lineTo(bx + len - 1, cv * 0.4);
      ctx.quadraticCurveTo(bx + len * 0.6, bw - cv, bx, bw);
      ctx.closePath();
      ctx.fillStyle = wcol; ctx.fill();
      ctx.strokeStyle = ST.d; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
      seg(ctx, bx + 2, -1 - cv * 0.3, bx + len * 0.88, -0.6 - cv * 0.3);
      ctx.lineCap = 'butt';
    } else {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = wcol; ctx.lineWidth = bw * 2;
      ctx.shadowBlur = 24; ctx.shadowColor = wcol; ctx.globalAlpha = 0.62;
      seg(ctx, bx, 0, bx + len, 0);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = bw * 0.7;
      ctx.shadowBlur = 8; ctx.shadowColor = '#ffffff'; ctx.globalAlpha = 0.95;
      seg(ctx, bx, 0, bx + len, 0);
      ctx.restore();
    }
  }
  function paintFists(ctx, wcol, p) {
    const R = (p && p.fist) || 13;
    [-1, 1].forEach(sgn => {
      ctx.save();
      ctx.translate(19, sgn * 9.5);
      ctx.rotate(sgn * 0.12);
      const g = ctx.createRadialGradient(-2, -2, 0.5, 0, 0, R * 0.7);
      if (p && p.puft) {
        // Marshmallow: soft white, rounder, one crease where the knuckles would be.
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#f3ece0'); g.addColorStop(1, '#d9cdb8');
        rr(ctx, -R / 2, -R * 0.5, R, R, R * 0.48, g, '#a8987c', 1.3);
        ctx.strokeStyle = 'rgba(150,130,100,0.6)'; ctx.lineWidth = 1;
        seg(ctx, R * 0.18, -R * 0.3, R * 0.18, R * 0.3);
        ctx.restore();
        return;
      }
      // Steel, unless the spec names a colour (`col`: a glove, or bare hide).
      const fc = p && p.col ? C(p.col) : null;
      if (fc) { g.addColorStop(0, fc.hi); g.addColorStop(0.6, fc.base); g.addColorStop(1, fc.dark); }
      else { g.addColorStop(0, ST.hi); g.addColorStop(0.6, ST.l); g.addColorStop(1, ST.m); }
      rr(ctx, -R / 2, -R * 0.46, R, R * 0.92, R * 0.34, g, fc ? fc.ink : ST.d, 1.5);   // the fist
      ctx.strokeStyle = fc ? fc.ink : ST.d; ctx.lineWidth = 1.1;          // knuckles
      [-2.4, 0.6, 3.6].forEach(kx => seg(ctx, kx, -R * 0.31, kx, R * 0.31));
      if (p && p.hot) {                                                   // glowing through
        ctx.save();
        ctx.shadowBlur = 7; ctx.shadowColor = wcol;
        ctx.strokeStyle = wcol; ctx.lineWidth = 1.1; ctx.globalAlpha = 0.9;
        [-0.9, 2.1].forEach(kx => seg(ctx, kx, -R * 0.26, kx, R * 0.26));
        ctx.restore();
      }
      if (p && p.rock) {                                                  // craggy
        ctx.strokeStyle = ST.d; ctx.lineWidth = 1;
        [[-4, -4], [1, -1], [-2, 3]].forEach(c => {
          ctx.beginPath(); ctx.arc(c[0], c[1], 2.2, 0, TAU); ctx.stroke();
        });
      }
      if (p && p.plate) rr(ctx, -R / 2 + 1, -R * 0.46 + 1, R - 2, 3, 1, ST.hi);
      if (p && p.bark) {                                                  // grain
        ctx.strokeStyle = ST.d; ctx.lineWidth = 1.1;
        [-3, 0, 3].forEach(gy => seg(ctx, -R / 2 + 1, gy, R / 2 - 1, gy));
      }
      if (p && p.gauntlet && sgn > 0) {                                   // the Gauntlet
        // One hand only, so the pair reads as a glove and a fist rather
        // than as two gold lumps. Gold over the steel shading, then the six
        // stones: five across the knuckles and the Soul Stone on the back.
        const gg = ctx.createRadialGradient(-2, -2, 0.5, 0, 0, R * 0.7);
        gg.addColorStop(0, '#fff1b8'); gg.addColorStop(0.55, '#e3b341'); gg.addColorStop(1, '#8a6414');
        rr(ctx, -R / 2, -R * 0.46, R, R * 0.92, R * 0.34, gg, '#5a3f0a', 1.5);
        ['#3b6cff', '#ff3b3b', '#b04dff', '#3bd16f', '#ffd23b'].forEach((c, i) => {
          dot(ctx, R * 0.28, -R * 0.36 + i * R * 0.18, 1.3, c);
        });
        dot(ctx, -R * 0.1, 0, 1.9, '#ff8a1f');
      }
      rr(ctx, -R * 0.73, -R * 0.35, 4, R * 0.7, 2, fc ? fc.dark : ST.m, fc ? fc.ink : ST.d, 1.2);   // wrist
      ctx.restore();
    });
    if (wcol) {
      ctx.save(); ctx.globalAlpha = 0.5; ctx.shadowBlur = 12; ctx.shadowColor = wcol;
      [-9.5, 9.5].forEach(fy => dot(ctx, 19 + R * 0.42, fy, 2.4, wcol));
      ctx.restore();
    }
  }
  function paintClaws(ctx, wcol, p) {
    const CL = (p && p.cl) || 17, CN = (p && p.count) || 3;
    [-1, 1].forEach(sgn => {
      ctx.save();
      ctx.translate(15, sgn * 9);
      ctx.rotate(sgn * 0.1);
      rr(ctx, -5, -5, 10, 10, 3.5, ST.l, ST.d, 1.4);                      // housing
      rr(ctx, -8.5, -4, 4, 8, 1.8, ST.m, ST.d, 1.2);                      // wrist
      for (let i = 0; i < CN; i++) {
        const cy = (i - (CN - 1) / 2) * 3.4;
        const len = (i === Math.floor(CN / 2) && CN % 2) ? CL : CL * 0.84;
        ctx.beginPath();
        ctx.moveTo(4, cy - 1.7);
        ctx.lineTo(4 + len * 0.78, cy - 1.2);
        ctx.lineTo(4 + len, cy + sgn * 0.4);
        ctx.lineTo(4 + len * 0.78, cy + 1.2);
        ctx.lineTo(4, cy + 1.7);
        ctx.closePath();
        ctx.fillStyle = wcol; ctx.fill();
        ctx.strokeStyle = ST.d; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.9;
        seg(ctx, 5.5, cy - 0.5, 4 + len * 0.8, cy - 0.3);
      }
      ctx.restore();
    });
  }

  /* Iron Man. Palm discs in both gauntlets — the weapon is the suit, so the
     hands stay open and the glow does the talking. Fires in pairs, which is
     why both palms are live rather than one. */
  function paintRepulsor(ctx, wcol, hot, p) {
    [-1, 1].forEach(sgn => {
      ctx.save();
      ctx.translate(16, sgn * 9);
      ctx.rotate(sgn * 0.14);
      rr(ctx, -9, -4.6, 9, 9.2, 2.6, ST.m, ST.d, 1.3);       // forearm plate
      rr(ctx, -1, -5.4, 9, 10.8, 3.2, ST.l, ST.d, 1.4);      // gauntlet
      ctx.save();
      ctx.shadowBlur = hot ? 16 : 9; ctx.shadowColor = wcol;
      dot(ctx, 4.5, 0, 3.4, wcol);
      dot(ctx, 4.5, 0, hot ? 2.2 : 1.4, '#ffffff');
      if (p && p.frost) {                                    // frost spurs
        ctx.strokeStyle = wcol; ctx.lineWidth = 1.2;
        [-1, 0, 1].forEach(i =>
          seg(ctx, 4.5, 0, 4.5 + Math.cos(i * 0.8) * 8, Math.sin(i * 0.8) * 8));
      }
      ctx.restore();
      ctx.restore();
    });
  }

  /* Spider-Man. A wrist unit and two curled fingers — the pose has to read as
     a gesture, because the thing that fires is smaller than a knuckle. */
  function paintWebShooter(ctx, wcol, flash) {
    ctx.save();
    ctx.translate(13, -7.5);
    rr(ctx, -8, -4, 8, 8, 2.4, ST.m, ST.d, 1.3);             // wrist cuff
    dot(ctx, 3, 0, 4.4, ST.l);                               // hand
    ctx.strokeStyle = ST.d; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(3, 0, 4.4, 0, TAU); ctx.stroke();
    dot(ctx, 2, -3.2, 1.5, ST.d);                            // curled fingers
    dot(ctx, 2, 3.2, 1.5, ST.d);
    glowDot(ctx, 6.5, 0, 1.6, wcol);
    if (flash) {
      ctx.save();
      ctx.strokeStyle = wcol; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.85;
      ctx.lineCap = 'round';
      [-0.16, 0, 0.16].forEach(a => {
        ctx.beginPath(); ctx.moveTo(8, 0);
        ctx.lineTo(8 + Math.cos(a) * 20, Math.sin(a) * 20);
        ctx.stroke();
      });
      ctx.restore();
    }
    ctx.restore();
    dot(ctx, 11, 8, 3.4, ST.d);                              // off-hand, low
  }

  /* Captain America. From above a raised shield is a foreshortened disc, so it
     is an ellipse rather than a circle — the rings are what make it read as a
     shield and not a plate. It deflects, so it sits proud of the silhouette. */
  function paintShield(ctx, wcol, p) {
    // Cap's bands are his weapon colour and steel. A spec can name its own
    // four, rim to boss, and the star's colour (Red Guardian's `rings`, `star`).
    const band = (p && p.rings) || [wcol, ST.d, wcol, ST.d];
    ctx.save();
    ctx.translate(15, -4);
    ctx.rotate(-0.16);
    [[12.5, 14.5, band[0]], [9, 10.6, band[1]], [6, 7, band[2]], [3, 3.5, band[3]]].forEach((r, i) => {
      ctx.beginPath(); ctx.ellipse(0, 0, r[0], r[1], 0, 0, TAU);
      ctx.fillStyle = r[2]; ctx.fill();
      if (i === 0) { ctx.strokeStyle = ST.d; ctx.lineWidth = 1.5; ctx.stroke(); }
    });
    ctx.beginPath();                                         // five-point star
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (TAU / 10) * i;
      const rad = i % 2 ? 1.5 : 3.4;
      const px = Math.cos(a) * rad * 0.85, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fillStyle = (p && p.star) || '#ffffff'; ctx.fill();
    ctx.restore();
    dot(ctx, 9, 9, 3.6, ST.d);                               // bracing hand
  }

  /* Hawkeye. The stave crosses the aim line and the arrow runs along it — the
     draw depth is the read, so the string pulls back past the body. */
  function paintBow(ctx, wcol, drawn) {
    const pull = drawn ? -7 : -2;
    ctx.save();
    ctx.translate(14, -6);
    ctx.strokeStyle = ST.m; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-2, 0, 15, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = wcol; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(-2, 0, 15, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;  // string
    ctx.beginPath();
    ctx.moveTo(4, -13.8); ctx.lineTo(pull, 0); ctx.lineTo(4, 13.8); ctx.stroke();
    ctx.strokeStyle = ST.hi; ctx.lineWidth = 1.8;                  // arrow
    seg(ctx, pull, 0, 22, 0);
    ctx.fillStyle = ST.hi;
    ctx.beginPath();
    ctx.moveTo(26, 0); ctx.lineTo(21, -2.4); ctx.lineTo(21, 2.4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* Mjølnir and Stormbreaker. Hafted and returnable, so the head is at the far
     end and the grip at the near one — the mass has to be visibly out front or
     the throw makes no sense. The axe flag swaps the head for a bit. */
  function paintHammer(ctx, wcol, axe) {
    ctx.save();
    ctx.translate(0, -6);
    ctx.rotate(-0.1);
    ctx.strokeStyle = ST.d; ctx.lineWidth = 6; ctx.lineCap = 'round';
    seg(ctx, -4, 6, 22, -3);
    ctx.strokeStyle = ST.m; ctx.lineWidth = 3.6;
    seg(ctx, -4, 6, 22, -3);
    rr(ctx, 1, 0.5, 10, 5.5, 2, ST.hi, ST.d, 1);              // leather grip
    ctx.save();
    ctx.translate(23, -3.5);
    ctx.rotate(-0.34);
    if (axe) {
      ctx.beginPath();                                        // axe bit
      ctx.moveTo(-3, -11); ctx.lineTo(7, -7);
      ctx.lineTo(8, 7); ctx.lineTo(-3, 11);
      ctx.closePath();
      ctx.fillStyle = ST.l; ctx.fill();
      ctx.strokeStyle = ST.d; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = wcol; ctx.lineWidth = 2;
      seg(ctx, 6.5, -6.5, 7.5, 6.5);
    } else {
      rr(ctx, -7, -9.5, 15, 19, 2.5, ST.l, ST.d, 1.6);        // hammer head
      ctx.strokeStyle = ST.d; ctx.lineWidth = 1.2;
      seg(ctx, -7, -3.5, 8, -3.5); seg(ctx, -7, 3.5, 8, 3.5);
      rr(ctx, 4.5, -8, 3.5, 16, 1.4, ST.hi);                  // struck face
    }
    ctx.save(); ctx.globalAlpha = 0.6; ctx.shadowBlur = 14; ctx.shadowColor = wcol;
    ctx.strokeStyle = wcol; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 11, -1.3, 1.3); ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.restore();
  }

  /* One pistol per hand, asymmetric on purpose — the whole point of the weapon
     is that there are two, so they cannot fire in lockstep. */
  function paintDual(ctx, wcol, flash) {
    [[-1, 0], [1, 0.9]].forEach(pair => {
      const sgn = pair[0], lag = pair[1];
      ctx.save();
      ctx.translate(9, sgn * 9);
      ctx.rotate(sgn * 0.2 - lag * 0.06);
      rr(ctx, 1, 1.8, 5, 6.6, 1.8, ST.m, ST.d, 1);            // grip
      rr(ctx, -1, -3.2, 12, 6.4, 2.2, ST.l, ST.d, 1.2);       // slide
      rr(ctx, 10, -1.8, 6, 3.6, 1.8, ST.m, ST.d, 1);          // barrel
      dot(ctx, 2, 0.5, 3.4, ST.d);                            // the hand on it
      glowDot(ctx, 17, 0, 1.5, wcol);
      if (flash && !lag) muzzleFlash(ctx, 18, 0, wcol, 6.5);
      ctx.restore();
    });
  }

  /* Abomination. No object at all — clenched hands, the jaw does the work. */
  function paintSpit(ctx, wcol, hot) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.shadowBlur = hot ? 16 : 8; ctx.shadowColor = wcol;
    [[24, 0, 3.4], [19, -5, 2.2], [19, 5, 2.2], [29, -2.6, 1.8], [29, 2.6, 1.8]].forEach(d => {
      if (hot || d[2] > 2) dot(ctx, d[0], d[1], d[2] * (hot ? 1 : 0.6), wcol);
    });
    ctx.restore();
    [-1, 1].forEach(sgn => dot(ctx, 12, sgn * 10, 4, ST.d));  // clenched hands
  }

  function paintCaster(ctx, wcol, hot) {
    ctx.save();
    ctx.shadowBlur = 14; ctx.shadowColor = wcol;
    ctx.strokeStyle = wcol; ctx.lineCap = 'round'; ctx.globalAlpha = 0.9;
    [-8, 8].forEach((dy, i) => {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(17, dy, 6 + i * 1.2, -1.1, 1.1);
      ctx.stroke();
    });
    ctx.restore();
    if (hot) glowDot(ctx, 24, 0, 3.6, wcol);
    return [[14, -8], [14, 8]];
  }

  // The Green Goblin's hands: a pumpkin bomb held in the leading one, gone
  // for the moment he has just thrown it.
  function paintBombHand(ctx, thrown) {
    if (!thrown) {
      ctx.save();
      ctx.shadowBlur = 8; ctx.shadowColor = '#ff8a1c';
      dot(ctx, 20, -9, 4.4, '#ff8a1c');
      ctx.restore();
      ctx.strokeStyle = '#8a4a10'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(20, -9, 1.8, 4.4, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(20, -9, 4.4, 0, TAU); ctx.stroke();
      dot(ctx, 20, -9, 1.1, '#3f7a2a');
    }
    return [[14, -8], [14, 8]];
  }

  /* ── the Ghostbusters season's bodies and heads ─────────────────────────
     Ghosts float on a wisp of tail instead of feet; terror dogs are on all
     fours. Both are painted in the body's own frame (aim along +x), the same
     as the feet they stand in for. */
  function paintGhostTail(ctx, c, t) {
    const w = Math.sin(t * 0.006), w2 = Math.sin(t * 0.0047 + 1.3);
    ctx.save();
    ctx.globalAlpha *= 0.8;
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.quadraticCurveTo(-20, -12 + w * 3, -35, w * 7);
    ctx.quadraticCurveTo(-20, 12 + w * 3, -4, 14);
    ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill();
    ctx.globalAlpha *= 0.7;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.quadraticCurveTo(-22, -6 + w2 * 4, -29, -3 + w2 * 7);
    ctx.quadraticCurveTo(-20, 2 + w2 * 3, -8, 6);
    ctx.closePath();
    ctx.fillStyle = c.lit; ctx.fill();
    ctx.restore();
  }

  function paintDogLegs(ctx, c, gait) {
    // Diagonal pairs move together, the way a trot does.
    [[9, -1, 1], [9, 1, -1], [-13, -1, -1], [-13, 1, 1]].forEach(([lx, sgn, ph]) => {
      const g = gait * ph;
      ctx.save();
      ctx.translate(lx + g * 5, sgn * 11);
      rr(ctx, -4.5, -2.8, 9, 5.6, 2.8, c.ink, c.deep, 1.1);
      ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 0.9;               // claws
      seg(ctx, 4, -1.6, 6, -1.8); seg(ctx, 4.4, 0, 6.4, 0); seg(ctx, 4, 1.6, 6, 1.8);
      ctx.restore();
    });
    // The tail, swinging with the trot.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = c.ink; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-19, 0); ctx.quadraticCurveTo(-27, gait * 5, -31, gait * 2 - 3); ctx.stroke();
    ctx.restore();
  }

  /* The Human Torch (`aflame`): tongues of flame off a round part of him,
     longer on the side he is not facing, so the fire streams off his back as
     he turns. Time-seeded like every other motion here, no state kept. */
  function paintFlames(ctx, cx, cy, r, n, t, seed) {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n + Math.sin(t * 0.006 + i * 1.7 + seed) * 0.22;
      const back = (1 - Math.cos(a)) / 2;                    // 0 ahead, 1 behind
      const len = (4 + back * 9) * (0.7 + 0.55 * Math.abs(Math.sin(t * 0.011 + i * 2.3 + seed)));
      const w = 2.6 + back * 1.6;
      const bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r;
      const tx = bx + Math.cos(a) * len * 0.6 - len * 0.6, ty = by + Math.sin(a) * len * 0.6;
      const dx = tx - bx, dy = ty - by, dl = Math.hypot(dx, dy) || 1;
      const px = -dy / dl * w, py = dx / dl * w;
      const g = ctx.createLinearGradient(bx, by, tx, ty);
      g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#ffb02a'); g.addColorStop(1, 'rgba(255,70,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx + px, by + py);
      ctx.quadraticCurveTo(bx + dx * 0.5 + px * 0.6, by + dy * 0.5 + py * 0.6, tx, ty);
      ctx.quadraticCurveTo(bx + dx * 0.5 - px * 0.6, by + dy * 0.5 - py * 0.6, bx - px, by - py);
      ctx.closePath(); ctx.fill();
    }
  }

  /* Melody's hair, down her back and drifting, under the head. */
  function paintLongHair(ctx, hx, hr, col, t, gait) {
    const sway = Math.sin(t * 0.004) * 2 + gait * 1.5;
    ctx.beginPath();
    ctx.moveTo(hx - 1, -hr * 0.95);
    ctx.quadraticCurveTo(-4, -11 + sway, -17, -6 + sway * 1.6);
    ctx.lineTo(-15, 5 + sway * 1.6);
    ctx.quadraticCurveTo(-4, 11 + sway, hx - 1, hr * 0.95);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  }

  /* The faces over the plain head (drawn by the caller), one per helmet. */
  function paintGhostbustersHead(ctx, hx, hr, kit, c, t) {
    const h = kit.helmet;
    if (h === 'slimer') {
      // Eyes set wide and back, and a mouth that is most of the front of him,
      // with the tongue out of it.
      [-1, 1].forEach(sg => {
        dot(ctx, hx + 1.2, sg * 4.4, 2.6, '#ffffff');
        dot(ctx, hx + 2.2, sg * 4.2, 1.2, '#141a22');
      });
      ctx.beginPath(); ctx.ellipse(hx + 5, 0, 2.8, 5.6, 0, 0, TAU);
      ctx.fillStyle = '#3a0d14'; ctx.fill();
      [-3.8, -1.3, 1.3, 3.8].forEach(ty => dot(ctx, hx + 3.2, ty, 0.95, '#f4f1e2'));
      const lick = Math.sin(t * 0.008) * 0.25;
      ctx.beginPath(); ctx.ellipse(hx + 8.4, 1.4, 3.6, 2.2, 0.3 + lick, 0, TAU);
      ctx.fillStyle = '#ff6fa0'; ctx.fill();
      ctx.strokeStyle = 'rgba(120,20,50,0.6)'; ctx.lineWidth = 0.8; ctx.stroke();
    } else if (h === 'muncher') {
      // Two angry eyes over the mouth; the mouth is the bite's (paintBite).
      ctx.save(); ctx.shadowBlur = 8; ctx.shadowColor = kit.eyes || '#ffd23a';
      [-1, 1].forEach(sg => {
        ctx.beginPath(); ctx.ellipse(hx + 1, sg * 4.2, 2, 1.3, sg * -0.5, 0, TAU);
        ctx.fillStyle = kit.eyes || '#ffd23a'; ctx.fill();
      });
      ctx.restore();
    } else if (h === 'melody') {
      // The hair is under the head (paintLongHair); a fringe over the crown,
      // and two small eyes with a cold light in them.
      ctx.beginPath(); ctx.arc(hx - 1.6, 0, hr * 0.98, 1.65, -1.65);
      ctx.closePath(); ctx.fillStyle = kit.hair || '#1d2740'; ctx.fill();
      ctx.save(); ctx.shadowBlur = 7; ctx.shadowColor = '#bfe8ff';
      dot(ctx, hx + 3.8, -2.4, 1.1, '#1a2230');
      dot(ctx, hx + 3.8, 2.4, 1.1, '#1a2230');
      ctx.restore();
    } else if (h === 'gozer') {
      // The white flat-top over the back of the head, and red eyes in front.
      rr(ctx, hx - hr - 0.6, -hr + 0.4, hr * 1.55, hr * 2 - 0.8, 2.4, '#f6f6fa', '#b4b4c4', 1);
      ctx.strokeStyle = 'rgba(160,160,180,0.6)'; ctx.lineWidth = 0.8;
      seg(ctx, hx - hr + 1.5, -hr + 2, hx - hr + 1.5, hr - 2);
      ctx.save(); ctx.shadowBlur = 9; ctx.shadowColor = kit.eyes || '#ff3a3a';
      dot(ctx, hx + 4.4, -2.5, 1.2, kit.eyes || '#ff3a3a');
      dot(ctx, hx + 4.4, 2.5, 1.2, kit.eyes || '#ff3a3a');
      ctx.restore();
    } else if (h === 'sailor') {
      // The sailor's cap on the back of the head, blue band round it, a face
      // in front: two dot eyes and the grin.
      ctx.beginPath(); ctx.arc(hx - 2.6, 0, hr * 0.86, 0, TAU);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#2c4a8a'; ctx.lineWidth = 1.6; ctx.stroke();
      dot(ctx, hx - 2.6, 0, 1.2, '#e6e0d6');
      dot(ctx, hx + 4.4, -2.8, 1, '#141a22');
      dot(ctx, hx + 4.4, 2.8, 1, '#141a22');
      ctx.strokeStyle = '#141a22'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(hx + 3.6, 0, 3.6, -0.9, 0.9); ctx.stroke();
      // The red bow, its two loops out either side of the neck.
      if (kit.scarf) {
        [-1, 1].forEach(sg => {
          ctx.beginPath();
          ctx.moveTo(hx - 2.5, sg * (hr - 1));
          ctx.lineTo(hx - 5.5, sg * (hr + 3.5));
          ctx.lineTo(hx + 0.5, sg * (hr + 2.6));
          ctx.closePath();
          ctx.fillStyle = kit.scarf; ctx.fill();
        });
      }
    } else if (h === 'dog') {
      // A snout out front, ram's horns curling back off the brow, red eyes.
      ctx.beginPath(); ctx.ellipse(hx + 6, 0, 6.5, 4.2, 0, 0, TAU);
      ctx.fillStyle = c.mid; ctx.fill();
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1.1; ctx.stroke();
      dot(ctx, hx + 11.6, 0, 1.6, '#141a22');
      ctx.save();
      ctx.lineCap = 'round';
      [-1, 1].forEach(sg => {
        ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(hx - 0.5, sg * 4.2);
        ctx.quadraticCurveTo(hx - 9, sg * 12.5, hx - 3.6, sg * 9.6); ctx.stroke();
        ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(hx - 0.5, sg * 4.2);
        ctx.quadraticCurveTo(hx - 9, sg * 12.5, hx - 3.6, sg * 9.6); ctx.stroke();
      });
      ctx.restore();
      ctx.save(); ctx.shadowBlur = 9; ctx.shadowColor = kit.eyes || '#ff3a2a';
      dot(ctx, hx + 2.6, -3.1, 1.2, kit.eyes || '#ff3a2a');
      dot(ctx, hx + 2.6, 3.1, 1.2, kit.eyes || '#ff3a2a');
      ctx.restore();
    }
  }

  /* The bite (Muncher, the terror dogs): a mouth ringed with teeth over the
     front of the face, `at` the hinge and `jaw` its size. It gapes through a
     swing's wind-up and snaps shut on the cut (`open`, 0 to 1). */
  function paintBite(ctx, wcol, p, open) {
    const at = (p && p.at) || 12, J = (p && p.jaw) || 9;
    const rx = J * 0.55, ry = J * (0.3 + open * 0.32);
    const cx = at + J * 0.45;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, 0, rx, ry, 0, 0, TAU);
    ctx.fillStyle = '#2a0b12'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#f2efe6';
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const ex = cx + Math.cos(a) * rx, ey = Math.sin(a) * ry;
      const ix = cx + Math.cos(a) * rx * 0.5, iy = Math.sin(a) * ry * 0.5;
      const px = -Math.sin(a) * 1.3, py = Math.cos(a) * 1.3;
      ctx.beginPath(); ctx.moveTo(ex + px, ey + py); ctx.lineTo(ix, iy); ctx.lineTo(ex - px, ey - py);
      ctx.closePath(); ctx.fill();
    }
    if (open > 0.6) {
      ctx.globalAlpha *= 0.5; ctx.shadowBlur = 10; ctx.shadowColor = wcol;
      dot(ctx, cx, 0, 1.6, wcol);
    }
    ctx.restore();
  }

  /* Namor's trident and the Wakandan spear. One haft along the aim line on the
     lead side, held at the back and the middle like a pike, so the head is the
     furthest thing from the body — the whole read of a polearm at 36px is that
     it reaches past everything else on the field. */
  function paintPolearm(ctx, wcol, p) {
    const len = p.len || 34, y0 = -6;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = ST.d; ctx.lineWidth = 5; seg(ctx, -16, y0 + 1.5, len, y0);
    ctx.strokeStyle = p.head === 'trident' ? '#a8873a' : ST.m; ctx.lineWidth = 3;
    seg(ctx, -16, y0 + 1.5, len, y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    seg(ctx, -14, y0 + 0.6, len - 2, y0 - 0.8);
    ctx.restore();
    if (p.head === 'trident') {
      // Three tines off a crossbar, the middle one longest.
      ctx.save();
      ctx.lineCap = 'round';
      rr(ctx, len - 1, y0 - 6.5, 3, 13, 1.2, wcol, ST.d, 1);
      [[-5, 9], [0, 13], [5, 9]].forEach(t => {
        ctx.strokeStyle = ST.d; ctx.lineWidth = 3.4; seg(ctx, len + 1, y0 + t[0], len + t[1], y0 + t[0]);
        ctx.strokeStyle = wcol; ctx.lineWidth = 1.8; seg(ctx, len + 1, y0 + t[0], len + t[1], y0 + t[0]);
        ctx.beginPath();
        ctx.moveTo(len + t[1] + 3, y0 + t[0]);
        ctx.lineTo(len + t[1] - 1, y0 + t[0] - 2);
        ctx.lineTo(len + t[1] - 1, y0 + t[0] + 2);
        ctx.closePath(); ctx.fillStyle = wcol; ctx.fill();
      });
      ctx.restore();
    } else {
      // A leaf blade with a bound collar; the vibranium shows as a violet edge.
      ctx.beginPath();
      ctx.moveTo(len - 1, y0 - 3.4);
      ctx.quadraticCurveTo(len + 8, y0 - 4.6, len + 15, y0);
      ctx.quadraticCurveTo(len + 8, y0 + 4.6, len - 1, y0 + 3.4);
      ctx.closePath();
      ctx.fillStyle = '#d9dde6'; ctx.fill();
      ctx.strokeStyle = wcol; ctx.lineWidth = 1.2; ctx.stroke();
      rr(ctx, len - 3, y0 - 2.4, 3.4, 4.8, 1, ST.l, ST.d, 1);
    }
  }

  /* The Ultimate Nullifier: a rod in the lead hand with rings round it and an
     emitter at the front. `charge` (0..1) is how far into the wind-up before a
     shot it is — the glow at the tip is the tell a player dodges on, so it
     grows from an ember to a flare that lights the hand holding it. */
  function paintNullifier(ctx, wcol, p, charge) {
    const len = p.len || 15, y0 = -8;
    rr(ctx, 4, y0 - 2.6, len, 5.2, 2.4, ST.l, ST.d, 1.2);
    [8, 12, 16].forEach(rx => rr(ctx, rx, y0 - 3.4, 1.8, 6.8, 0.8, ST.hi, ST.d, 0.8));
    const tip = 4 + len + 1.5;
    const k = cl(charge || 0, 0, 1);
    ctx.save();
    ctx.shadowBlur = 8 + k * 26; ctx.shadowColor = wcol;
    dot(ctx, tip, y0, 2.2 + k * 3.4, wcol);
    if (k > 0) {
      ctx.globalAlpha = 0.35 + k * 0.45;
      dot(ctx, tip, y0, 4 + k * 9, wcol);
      ctx.globalAlpha = 1;
      dot(ctx, tip, y0, 1.4 + k * 1.6, '#ffffff');
    }
    ctx.restore();
    dot(ctx, 10, y0 + 0.4, 3.6, ST.d);           // the hand on the rod
    dot(ctx, 10, 12, 3.6, ST.d);                 // the other, empty
  }

  /* ── the sprite ───────────────────────────────────────────────────────
     Layer order is the whole trick. Back to front:
       shadow · back gear · feet · the ball · dark rear yoke ·
       light forward collar · shoulder pads · arms · weapon · hands · head
     The value goes darkest at the back and lightest at the leading edge, so
     which way a fighter is facing is legible at 36px without any outline
     work beyond the hairlines. */
  function drawFighter(ctx, o) {
    const x = o.x, y = o.y;
    const ang = o.angle || 0;
    const kit = o.kit ? Object.assign({}, DEFAULT_KIT, o.kit) : DEFAULT_KIT;
    const c = C(o.color, kit.pale);
    // A second ramp for the cape and the hood, for the one fighter whose cloak
    // is not the colour of his armour (Doctor Doom: steel plate, green cloak).
    // Everyone else's cloak is cut from their own colour, as it always was.
    const cc = kit.cloak ? C(kit.cloak) : c;
    const wKey = o.weapon || 'blaster';
    const fam = o.family || familyOf(wKey, o.weaponConfig);
    const wcol = o.weaponColor || '#ffffff';
    const t = o.t || 0;
    const state = o.state || 'idle';
    const death = cl(o.death || 0, 0, 1);
    const alpha = (o.alpha === undefined ? 1 : o.alpha) * (1 - death * 0.85);
    if (alpha <= 0.01) return;

    const bulk = (kit.body === 'fur' || kit.body === 'mech') ? 1.1 : 1;
    const k = (o.scale || 1) * bulk;

    /* motion drivers — all time-seeded, no stored state per entity */
    let gait = 0, bob = 0, recoil = 0, swing = 0, roll = 0, stretch = 1;
    let lean = 0, armSwing = 0, kick = 0;
    if (state === 'walk' || state === 'dash') {
      const sp = state === 'dash' ? 0.026 : 0.0135;
      const ph = t * sp;
      gait = Math.sin(ph);
      // Two footfalls per stride, so the body drops on each contact rather
      // than once a cycle — this is what stops a walk reading as a float.
      bob = Math.abs(Math.sin(ph)) * 1.35 - 0.6;
      roll = gait * 0.055;
      armSwing = -gait * 2.1;            // arms counter the legs
      lean = state === 'dash' ? 0.1 : 0.03;
      if (state === 'dash') { stretch = 1.1; armSwing *= 0.4; }
    } else {
      bob = Math.sin(t * 0.0028) * 0.5;
      roll = Math.sin(t * 0.0021) * 0.018;
    }
    if (state === 'fire') {
      // Never below 0: a shot that has not happened yet has no kick. Below 0
      // the kick below grows without limit (half a second early threw the
      // gun, the hands and a muzzle flash a few hundred pixels behind the
      // fighter, which is what the Doom Event's countdown showed, 8 Nov 2026).
      const p = cl(o.phase === undefined ? (t % 240) / 240 : o.phase, 0, 1);
      // Sharp kick, exponential settle — a linear ramp reads as a slide.
      const e = Math.max(0, 1 - p * 3.2);
      recoil = e * e * 6.5;
      kick = -e * 0.13;                  // muzzle climbs, then settles back
      lean = -e * 0.045;
    }
    // How far open a bite is: a little, breathing, until a swing opens it
    // through the wind-up and snaps it shut on the cut.
    let biteOpen = 0.12 + Math.sin(t * 0.004) * 0.05;
    if (state === 'swing') {
      const p = o.phase === undefined ? (t % 560) / 560 : o.phase;
      swing = swingCurve(p);
      lean = swing * 0.055;              // shoulders follow the arc
      biteOpen = p < 0.30 ? p / 0.30 : p < 0.45 ? 1 - (p - 0.30) / 0.15 : 0.05;
    }
    // A ghost floats: no footfalls, a slow rise and fall well off the ground.
    const ghost = kit.body === 'ghost', dog = kit.body === 'dog';
    if (ghost) { bob = 1.6 + Math.sin(t * 0.0032) * 1.4; roll *= 0.5; }

    /* ground shadow — screen space, so the light never spins with the aim */
    ctx.save();
    const lift = cl(bob, -1, 2);
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    if (ghost) {
      // Faint and well below: it is not standing on anything.
      ctx.globalAlpha = alpha * 0.2;
      ctx.ellipse(x + 2, y + 12 * k, 12 * k, 7 * k, 0, 0, TAU);
    } else {
      ctx.globalAlpha = alpha * (0.44 - lift * 0.045);
      ctx.ellipse(x + 2, y + 5.5 * k, (16.8 - lift * 0.5) * k, (10.6 - lift * 0.4) * k, 0, 0, TAU);
    }
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha * (ghost ? 0.86 : 1);
    ctx.translate(x, y - bob * k);
    // The tip accelerates — a body going down picks up speed.
    ctx.rotate(ang + roll + lean + death * death * 1.7);
    ctx.scale(k * stretch * (1 - death * 0.3), k * (1 - death * 0.3) * (1 + lean * 0.22));

    // world light sits up-left; counter-rotate it into local space
    const la = -(ang + roll) - 2.36;
    const lx = Math.cos(la), ly = Math.sin(la);

    /* ── back gear ── */
    if (kit.back === 'cape') {
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(-20 - gait * 2, -14, -27 + gait * 3, -3.5);
      ctx.lineTo(-27 - gait * 3, 3.5);
      ctx.quadraticCurveTo(-20 + gait * 2, 14, 0, 14);
      ctx.closePath();
      // `brightCloak` keeps a cloak its own colour instead of the shaded
      // step: Vision's is yellow, and the shaded step of yellow is brown.
      ctx.fillStyle = kit.cloak ? (kit.brightCloak ? cc.mid : cc.deep) : c.ink; ctx.fill();
      ctx.strokeStyle = kit.cloak ? cc.ink : c.deep; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.strokeStyle = kit.cloak ? (kit.brightCloak ? cc.deep : cc.mid) : c.dark; ctx.lineWidth = 1;
      seg(ctx, -8, -8, -22, -6); seg(ctx, -8, 8, -22, 6);
    } else if (kit.back === 'pack') {
      // A proton pack plated in the Shop (o.brass) is brass, not steel.
      const brass = kit.pack === 'proton' && o.brass;
      rr(ctx, -25, -9.5, 13, 19, 3.5, brass ? '#b8862f' : ST.m, brass ? '#5a3e12' : ST.d, 1.4);
      rr(ctx, -23, -6.5, 4.5, 5, 1.4, brass ? '#f0cf78' : c.base);
      rr(ctx, -23, 1.5, 4.5, 5, 1.4, brass ? '#f0cf78' : c.base);
      if (brass) {
        ctx.strokeStyle = 'rgba(255,240,190,0.6)'; ctx.lineWidth = 1;
        seg(ctx, -24, -8.2, -13.5, -8.2);
      }
      // A proton pack: the cyclotron glowing through the casing and the
      // hose running forward to the wand.
      if (kit.pack === 'proton') {
        ctx.save();
        ctx.shadowBlur = 10; ctx.shadowColor = '#ff6a2a';
        dot(ctx, -19, 0, 3.2, '#ff9a4a');
        ctx.restore();
        ctx.strokeStyle = ST.d; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-14, 7); ctx.quadraticCurveTo(-4, 15, 8, 8); ctx.stroke();
        ctx.lineCap = 'butt';
      }
    } else if (kit.back === 'wings') {
      // Falcon's: a swept wing off each side of a small pack. Folded back
      // along him to walk, and wide open in a roll, which for him is a flight
      // (game.js passes `flying` for as long as he is in the air). The
      // leading edge is steel and the feathers his own red (`wingCol`).
      const open = (state === 'dash' || o.flying) ? 1 : 0.25 + Math.abs(gait) * 0.06;
      const wc = C(kit.wingCol || o.color);
      const tipX = -26 + 14 * open, tipY = 15 + 21 * open;
      [-1, 1].forEach(sgn => {
        ctx.beginPath();
        ctx.moveTo(-2, sgn * 9);
        ctx.lineTo(tipX, sgn * tipY);
        // The trailing edge, back to the pack in three feathers.
        for (let i = 1; i <= 3; i++) {
          const u = i / 3.4, v = (i - 0.5) / 3.4;
          ctx.lineTo(tipX + (-15 - tipX) * v - 5, sgn * (tipY + (6 - tipY) * v));
          ctx.lineTo(tipX + (-15 - tipX) * u, sgn * (tipY + (6 - tipY) * u));
        }
        ctx.lineTo(-15, sgn * 6);
        ctx.closePath();
        ctx.fillStyle = wc.base; ctx.fill();
        ctx.strokeStyle = wc.ink; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.strokeStyle = ST.hi; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        seg(ctx, -2, sgn * 9, tipX, sgn * tipY);
        ctx.lineCap = 'butt';
      });
      rr(ctx, -19, -6, 9, 12, 3, ST.m, ST.d, 1.2);
    } else if (kit.back === 'bugwings') {
      // The Wasp's: two clear wings a side, always beating. Long enough to
      // show past the body, which is drawn over where they join.
      const beat = Math.sin(t * 0.055) * 0.2;
      [-1, 1].forEach(sgn => {
        [[0.95, 27, 5.6, 1], [0.38, 20, 4.4, -0.6]].forEach(w => {
          ctx.save();
          ctx.translate(-6, sgn * 5);
          ctx.rotate(sgn * (Math.PI - w[0] + beat * w[3]));
          ctx.beginPath(); ctx.ellipse(w[1] * 0.55, 0, w[1] * 0.55, w[2], 0, 0, TAU);
          ctx.fillStyle = 'rgba(214,240,255,0.42)'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.9; ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.7;
          seg(ctx, 2, 0, w[1], 0);
          ctx.restore();
        });
      });
    } else if (kit.back === 'glider') {
      // The Green Goblin's glider, under him: a bat's wing each side with a
      // scalloped trailing edge, a pointed nose, and a turbine each side of
      // the tail that burns brighter in the air (`flying`, as Falcon's wings).
      const gc = C(kit.cloak || '#5b2a86');
      [-1, 1].forEach(sgn => {
        ctx.beginPath();
        ctx.moveTo(24, sgn * 2);
        ctx.lineTo(12, sgn * 17);
        ctx.lineTo(-7, sgn * 38);
        ctx.lineTo(-15, sgn * 29);
        ctx.lineTo(-12, sgn * 22);
        ctx.lineTo(-23, sgn * 17);
        ctx.lineTo(-20, sgn * 9);
        ctx.lineTo(-30, sgn * 4);
        ctx.lineTo(-30, 0);
        ctx.lineTo(24, 0);
        ctx.closePath();
        ctx.fillStyle = gc.base; ctx.fill();
        ctx.strokeStyle = gc.ink; ctx.lineWidth = 1.2; ctx.stroke();
        // The spar along the leading edge catches the light.
        ctx.strokeStyle = gc.hi; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
        seg(ctx, 22, sgn * 3, 12, sgn * 17); seg(ctx, 12, sgn * 17, -6, sgn * 36);
        ctx.lineCap = 'butt';
      });
      ctx.beginPath(); ctx.moveTo(31, 0); ctx.lineTo(22, -3.6); ctx.lineTo(22, 3.6); ctx.closePath();
      ctx.fillStyle = gc.lit; ctx.fill(); ctx.strokeStyle = gc.ink; ctx.lineWidth = 1; ctx.stroke();
      const burn = (state === 'dash' || o.flying) ? 1 : 0.55;
      ctx.save(); ctx.shadowBlur = 8 + 8 * burn; ctx.shadowColor = '#ff8a3c';
      dot(ctx, -30, -5.5, 2 + burn * 1.4, '#ffcf7a');
      dot(ctx, -30, 5.5, 2 + burn * 1.4, '#ffcf7a');
      ctx.restore();
    } else if (kit.back === 'jetpack') {
      rr(ctx, -26, -10.5, 14, 21, 4, c.dark, c.ink, 1.4);
      rr(ctx, -23, -7, 7, 14, 2.5, c.mid);
      dot(ctx, -27, -6.5, 2.8, ST.d);
      dot(ctx, -27, 6.5, 2.8, ST.d);
      if (state === 'dash') {
        ctx.save(); ctx.shadowBlur = 16; ctx.shadowColor = '#ff8a3c';
        dot(ctx, -33, -6.5, 3, '#ffcf7a');
        dot(ctx, -33, 6.5, 3, '#ffcf7a');
        ctx.restore();
      }
    }

    /* ── feet: only ever a hint, and only really visible mid-stride ── */
    if (ghost) paintGhostTail(ctx, c, t);
    else if (dog) paintDogLegs(ctx, c, gait);
    else if (kit.back === 'glider') { /* he rides: no stride to show */ }
    else [1, -1].forEach(sgn => {
      const g = gait * sgn;
      ctx.save();
      // Feet travel on an arc around the hip and the trailing foot lifts —
      // cues the old straight-line X slide had no way to give.
      ctx.translate(-17 + g * 7, sgn > 0 ? -9 : 9);
      ctx.rotate(g * 0.2);
      const lifted = Math.max(0, -g) * 1.1;
      rr(ctx, -6 - lifted, -3.4 - lifted * 0.5, 12 + lifted * 2, 6.8 + lifted, 3.4, c.ink, c.deep, 1.1);
      // Namor's: a small white wing off the outside of each ankle.
      if (kit.wings) {
        ctx.beginPath();
        ctx.moveTo(-4, sgn * 2.6);
        ctx.lineTo(-11, sgn * 8.5);
        ctx.lineTo(-2, sgn * 5.2);
        ctx.closePath();
        ctx.fillStyle = '#eef3f6'; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();
      }
      ctx.restore();
    });

    /* ── the ball ── */
    const bodyR = kit.body === 'droid' ? 20 : kit.body === 'mech' ? 19 : R0;
    // Alight (the Human Torch): the flames go on first, so the body sits in
    // them and only the tongues past its edge show.
    if (kit.aflame) {
      ctx.save();
      ctx.shadowBlur = 10; ctx.shadowColor = '#ff7a1a';
      paintFlames(ctx, 0, 0, bodyR - 3, 11, t, 0);
      ctx.restore();
    }
    const bg = ctx.createRadialGradient(lx * 10, ly * 10, 1.5, 0, 0, bodyR * 1.15);
    bg.addColorStop(0, ghost ? c.lit : c.base);
    bg.addColorStop(0.55, ghost ? c.base : c.mid);
    bg.addColorStop(1, c.deep);
    if (kit.body === 'droid') polyPath(ctx, 6, bodyR, -Math.PI / 2);
    else if (kit.body === 'mech') polyPath(ctx, 8, bodyR, Math.PI / 8);
    // On all fours: long and low, the head out front on its own.
    else if (dog) { ctx.beginPath(); ctx.ellipse(-2, 0, 19, 11.5, 0, 0, TAU); }
    else { ctx.beginPath(); ctx.arc(0, 0, bodyR, 0, TAU); }
    // A ghost gives off its own light.
    if (ghost) { ctx.shadowBlur = 16; ctx.shadowColor = c.glow; }
    ctx.fillStyle = bg; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ghost ? c.dark : c.ink; ctx.lineWidth = ghost ? 1.2 : 1.8; ctx.stroke();
    ctx.save(); ctx.clip();

    /* dark rear yoke — the single strongest facing cue */
    ctx.beginPath();
    ctx.arc(-9, 0, bodyR + 2, 0, TAU);
    ctx.fillStyle = c.ink; ctx.globalAlpha = ghost ? 0.22 : 0.55; ctx.fill();
    ctx.globalAlpha = 1;
    if (dog) {
      // The ridge down its back, a row of dark chevrons.
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) {
        const sx = -16 + i * 5;
        seg(ctx, sx, -3.4, sx + 2.6, 0); seg(ctx, sx, 3.4, sx + 2.6, 0);
      }
    }

    if (kit.body === 'fur') {
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.arc(-6, 0, 6 + i * 3.2, -1.0, 1.0); ctx.stroke();
      }
    } else if (kit.body === 'droid') {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.4;
      seg(ctx, -6, -18, -6, 18);
      seg(ctx, -14, -18, -14, 18);
    } else if (kit.body === 'mech') {
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5;
      seg(ctx, -8, -18, -8, 18);
      [-9, 0, 9].forEach(dy => rr(ctx, -19, dy - 1.4, 8, 2.8, 1.4, c.deep));
    } else if (kit.body === 'robe') {
      ctx.strokeStyle = c.deep; ctx.lineWidth = 1.6;
      seg(ctx, 4, -12, -14, -17); seg(ctx, 4, 12, -14, 17);
      seg(ctx, -2, -6, -18, -8); seg(ctx, -2, 6, -18, 8);
    } else if (kit.body === 'armor') {
      ctx.strokeStyle = c.deep; ctx.lineWidth = 1.4;
      seg(ctx, -4, -18, -4, 18);
      seg(ctx, -11, -18, -11, 18);
    }
    ctx.restore();

    if (kit.body === 'fur') {
      ctx.save();
      ctx.strokeStyle = c.ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const a = (TAU * i) / 16 + (i % 2 ? 0.1 : -0.1);
        seg(ctx, Math.cos(a) * (bodyR - 2), Math.sin(a) * (bodyR - 2),
                 Math.cos(a) * (bodyR + 4), Math.sin(a) * (bodyR + 4));
      }
      ctx.restore();
    }

    /* ── light forward collar: the torso you can actually see from above ── */
    const cg = ctx.createRadialGradient(6 + lx * 5, ly * 5, 1, 6, 0, 15);
    cg.addColorStop(0, c.hi);
    cg.addColorStop(0.55, c.lit);
    cg.addColorStop(1, c.base);
    ctx.save();
    if (dog) {
      // No collar on all fours: the neck, carrying the head out front.
      ctx.beginPath(); ctx.ellipse(14, 0, 7, 7.5, 0, 0, TAU);
      ctx.fillStyle = c.mid;
    }
    else if (kit.body === 'droid') { ctx.translate(6, 0); polyPath(ctx, 6, 11.5, -Math.PI / 2); ctx.translate(-6, 0); }
    else if (kit.body === 'mech') {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-5, -12, 22, 24, 6); else ctx.rect(-5, -12, 22, 24);
    } else { ctx.beginPath(); ctx.ellipse(6, 0, 11.5, 12.2, 0, 0, TAU); }
    if (!dog) ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = ghost ? c.dark : c.ink; ctx.lineWidth = ghost ? 1.1 : 1.6; ctx.stroke();
    ctx.restore();
    // Stay Puft's sailor collar: the square blue flap down his back, striped.
    if (kit.helmet === 'sailor') {
      rr(ctx, -12, -10, 11, 20, 2.5, '#2c4a8a', '#16264a', 1.1);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      seg(ctx, -10.5, -8, -10.5, 8);
    }

    if (kit.emblem) {
      // A badge on the chest, off to the near side of the head: HYDRA's red.
      dot(ctx, 3, -7.2, 3, kit.emblem);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.8;
      [-1, 0, 1].forEach(i => seg(ctx, 3, -7.2, 3 + i * 1.8, -4.6));
    }
    if (kit.four) {
      // The Fantastic Four's badge: a white disc with the 4 in the suit's
      // colour, its top toward the way they face. On the shoulder and not on
      // the chest where the emblem goes, because from above the chest is
      // under the head and the arms, and a badge nobody can see is no badge.
      const bx = -0.5, by = -12.6;
      dot(ctx, bx, by, 3.5, kit.four);
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.arc(bx, by, 3.5, 0, TAU); ctx.stroke();
      ctx.strokeStyle = c.deep; ctx.lineWidth = 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 1.9, by + 0.6); ctx.lineTo(bx + 1.9, by + 0.6);
      ctx.lineTo(bx - 0.4, by - 1.6); ctx.lineTo(bx - 0.4, by + 1.6);
      ctx.stroke();
      ctx.restore();
    }
    if (kit.caps) {
      // A colour over both shoulders (Captain Marvel's red), the two places
      // on a torso nothing covers from above.
      [-1, 1].forEach(sg => {
        dot(ctx, -1, sg * 12.4, 3.5, kit.caps);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(-1, sg * 12.4, 3.5, 0, TAU); ctx.stroke();
      });
    }
    if (kit.star) {
      // A five-point star between the shoulder blades (Red Guardian's): his
      // chest is behind the shield, so it rides on his back.
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (TAU / 10) * i, rad = i % 2 ? 2 : 4.8;
        const px = -9 + Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fillStyle = kit.star; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.7; ctx.stroke();
    }
    if (kit.marks) {
      // Drax's red markings: over each shoulder and across the back, the
      // parts of the torso the head does not cover from above.
      ctx.save();
      ctx.strokeStyle = kit.marks; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      [-1, 1].forEach(sgn => {
        ctx.beginPath();
        ctx.moveTo(-4, sgn * 7.5);
        ctx.quadraticCurveTo(0, sgn * 12.5, 6, sgn * 10.8);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(-3.2, -4.5); ctx.quadraticCurveTo(-5.6, 0, -3.2, 4.5);
      ctx.stroke();
      ctx.restore();
    }
    if (kit.seams) {
      // Light in the seams of the plating (Ultron's red, a sentry's blue):
      // down the spine and out to each shoulder blade, the part of a torso
      // nothing covers from above.
      ctx.save();
      ctx.strokeStyle = kit.seams; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.shadowBlur = 7; ctx.shadowColor = kit.seams;
      seg(ctx, -16, 0, -7, 0);
      seg(ctx, -7, 0, -11, -7.5); seg(ctx, -7, 0, -11, 7.5);
      ctx.restore();
    }
    if (kit.body === 'armor' || kit.body === 'mech') {
      ctx.strokeStyle = c.deep; ctx.lineWidth = 1.3;
      seg(ctx, 2, -9.5, 2, 9.5);
    } else if (kit.body === 'robe') {
      rr(ctx, 0, -4, 7, 8, 2, c.dark, c.ink, 1);       // belt buckle
    } else if (kit.body === 'fur') {
      rr(ctx, 1, -12, 5.5, 24, 2.5, c.ink);            // bandolier
      ctx.strokeStyle = c.dark; ctx.lineWidth = 1;
      seg(ctx, 3.7, -10.5, 3.7, 10.5);
    }

    /* ── shoulder pads ── */
    if (kit.shoulder !== 'none') {
      const sw = kit.shoulder === 'heavy' ? 14 : 11.5;
      const sh = kit.shoulder === 'heavy' ? 11 : 9;
      [-1, 1].forEach(sgn => {
        ctx.save();
        ctx.translate(2, sgn * 12.5);
        ctx.rotate(sgn * 0.22);
        rr(ctx, -sw / 2, -sh / 2, sw, sh, 4, c.mid, c.ink, 1.5);
        if (kit.shoulder === 'heavy') dot(ctx, 0, 0, 2, c.deep);
        if (kit.shoulder === 'spike') {
          ctx.beginPath();
          ctx.moveTo(-3.5, sgn * (sh / 2 - 0.5)); ctx.lineTo(3.5, sgn * (sh / 2 - 0.5));
          ctx.lineTo(0, sgn * (sh / 2 + 7)); ctx.closePath();
          ctx.fillStyle = c.lit; ctx.fill();
          ctx.strokeStyle = c.ink; ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.restore();
      });
    }

    /* ── arms, weapon, hands ───────────────────────────────────────────
       GRIPS is where each pose puts the hands; the painters above are laid
       out around these same points. */
    const GRIPS = {
      rifle:  [[23, -8], [7, -6]],
      pistol: [[9, -7.5], null],
      spread: [[20, -8], [6, -6]],
      staff:  [[15, -4.5], [1, 0]],
      blade:  [[18, -11], [11, -4]],
      caster: [[16, -9], [16, 9]],
      fists:  [[13, -9.5], [13, 9.5]],
      claws:  [[10, -9], [10, 9]],
      repulsor: [[11, -9], [11, 9]],
      webshooter: [[9, -7.5], null],
      shield: [[10, -6], [8, 8]],
      bow:    [[13, -6], [2, -1]],
      hammer: [[8, -4], [1, 0.5]],
      dual:   [[8, -9], [8, 9]],
      spit:   [[11, -10], [11, 10]],
      bite:   [[9, -9.5], [9, 9.5]],
      polearm: [[13, -6.2], [-1, -4.6]],
      nullifier: [[10, -7.6], null],
      none:   [[14, -9], [14, 9]]
    };
    // One hilt in each hand instead of two hands on one hilt.
    // `twinBlade` on the config also counts: Ahsoka's two lightsabers are a
    // plain lightsaber spec held one in each hand.
    const twin = fam === 'blade' && (!!specFor(wKey, o.weaponConfig).twin
                                     || !!(o.weaponConfig && o.weaponConfig.twinBlade));
    const grips = twin ? [[14, -9.5], [14, 9.5]] : (GRIPS[fam] || GRIPS.rifle);
    const g1 = grips[0], g2 = grips[1];
    const solid = !!SOLID_BLADES[(o.weaponConfig && o.weaponConfig.baseKey) || wKey];
    const firing = state === 'fire' && recoil > 2;

    // `kit.arm` is a metal arm on the lead side (the Winter Soldier's), with a
    // red star on the shoulder end of it.
    const metal = kit.arm ? C(kit.arm) : null;
    function arm(sy, ex, ey) {
      const m = metal && sy < 0 ? metal : null;
      ctx.lineCap = 'round';
      ctx.strokeStyle = m ? m.deep : c.ink; ctx.lineWidth = 5.8;
      seg(ctx, 6, sy, ex, ey);
      ctx.strokeStyle = m ? m.hi : c.dark; ctx.lineWidth = 2.8;
      seg(ctx, 6, sy, ex, ey);
      ctx.lineCap = 'butt';
      // The Winter Soldier's has the red star at the shoulder. Nebula's
      // (`plainArm`) is only an arm.
      if (m && !kit.plainArm) dot(ctx, 7.5, sy - 0.6, 1.5, '#d8232a');
    }
    function hand(px, py) {
      dot(ctx, px, py, 3.6, c.ink);
      dot(ctx, px - 0.6, py - 0.8, 2.3, c.dark);
    }

    if (!dog) {
      ctx.save();
      if (swing && fam !== 'bite') ctx.rotate(swing);
      ctx.translate(-recoil, 0);
      if (g2) { arm(8.5, g2[0], g2[1] + armSwing * 0.5); arm(-8.5, g1[0], g1[1] - armSwing * 0.5); }
      else { arm(8.5, 10 - armSwing, 12 + armSwing * 0.6); arm(-8.5, g1[0], g1[1]); }
      ctx.restore();
    }

    /* ── head: smallest, lightest, at the leading edge ── */
    ctx.save(); ctx.translate(0, 1.6);
    // A dog's head is out on the end of its neck, and a little smaller.
    const hx = dog ? 19 : 9.5, hr = dog ? 7 : 8.2;
    // Occlusion under the head, or it floats off the collar.
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.beginPath(); ctx.ellipse(hx - 1.5, 1.8, hr + 0.5, hr + 0.1, 0, 0, TAU);
    ctx.fillStyle = '#000000'; ctx.fill();
    ctx.restore();
    if (kit.helmet === 'hood') {
      // The Green Goblin's ears: long, pointed and swept back, out through
      // the hood each side. Under the hood, so only the points show.
      if (kit.ears) {
        [-1, 1].forEach(sgn => {
          ctx.beginPath();
          ctx.moveTo(hx + 2.5, sgn * (hr + 1));
          ctx.lineTo(hx - 8, sgn * (hr + 11.5));
          ctx.lineTo(hx - 4.5, sgn * (hr + 1.5));
          ctx.closePath();
          ctx.fillStyle = kit.ears; ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
        });
      }
      ctx.beginPath(); ctx.arc(hx - 2.5, 0, hr + 3.6, 0, TAU);
      ctx.fillStyle = cc.deep; ctx.fill();
      ctx.strokeStyle = cc.ink; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(hx + 1, 0, hr - 1.6, 0, TAU);
      if (kit.face) {
        // A metal face in the hood (Doom's mask): lit steel, two eye slits.
        // `faceDark` shades it in its own colour instead of steel's, and
        // `eyes` lights the slits (the Green Goblin's mask).
        const fg = ctx.createRadialGradient(hx + 1 + lx * 3, ly * 3, 0.5, hx + 1, 0, hr);
        fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.35, kit.face); fg.addColorStop(1, kit.faceDark || '#4a525a');
        ctx.fillStyle = fg; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
        rr(ctx, hx + 2.6, -3.6, 2.6, 2.2, 0.8, '#10141a');
        rr(ctx, hx + 2.6, 1.4, 2.6, 2.2, 0.8, '#10141a');
        if (kit.eyes) {
          ctx.save(); ctx.shadowBlur = 7; ctx.shadowColor = kit.eyes;
          rr(ctx, hx + 3, -3.3, 1.9, 1.6, 0.6, kit.eyes);
          rr(ctx, hx + 3, 1.7, 1.9, 1.6, 0.6, kit.eyes);
          ctx.restore();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8;
        seg(ctx, hx + 5.6, -2, hx + 5.6, 2);
      } else {
        ctx.fillStyle = 'rgba(4,6,10,0.94)'; ctx.fill();
        ctx.save(); ctx.shadowBlur = 10; ctx.shadowColor = c.glow;
        dot(ctx, hx + 3.4, -2.2, 1.5, c.glow);
        dot(ctx, hx + 3.4, 2.2, 1.5, c.glow);
        ctx.restore();
      }
    } else if (kit.helmet === 'pumpkin') {
      paintPumpkinHead(ctx, hx, hr, kit, lx, ly);
    } else {
      if (kit.helmet === 'melody' || kit.longHair) paintLongHair(ctx, hx, hr, kit.hair || '#1d2740', t, gait);
      // `headCol` is a head that is not the colour of the body (Vision's
      // crimson face over a green suit). Everyone else's is their own.
      const hc = kit.headCol ? C(kit.headCol) : c;
      const hg = ctx.createRadialGradient(hx + lx * 4, ly * 4, 0.8, hx, 0, hr * 1.35);
      hg.addColorStop(0, kit.headCol ? hc.hi : '#ffffff'); hg.addColorStop(0.28, kit.headCol ? hc.lit : c.hi);
      hg.addColorStop(0.75, kit.headCol ? hc.base : c.lit); hg.addColorStop(1, kit.headCol ? hc.dark : c.base);
      ctx.beginPath(); ctx.arc(hx, 0, hr, 0, TAU);
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = hc.ink; ctx.lineWidth = 1.6; ctx.stroke();

      if (kit.helmet === 'trooper') {
        rr(ctx, hx + 1.4, -5.6, 3.6, 11.2, 1.6, '#141a22');     // brow bar
        rr(ctx, hx + 3, -1.9, 4.4, 3.8, 1.3, '#141a22');        // nose bar
        ctx.strokeStyle = 'rgba(190,225,255,0.55)'; ctx.lineWidth = 1.1;
        seg(ctx, hx + 2.2, -4.6, hx + 2.2, 4.6);
        ctx.strokeStyle = c.deep; ctx.lineWidth = 1.2;
        seg(ctx, hx - 5.2, -3.2, hx + 0.6, -6);
        seg(ctx, hx - 5.2, 3.2, hx + 0.6, 6);
      } else if (kit.helmet === 'mask') {
        rr(ctx, hx + 0.8, -6.2, 4.8, 12.4, 1.8, '#141a22');
        ctx.strokeStyle = c.dark; ctx.lineWidth = 1;
        [-3.4, 0, 3.4].forEach(dy => seg(ctx, hx + 1.2, dy, hx + 5.4, dy));
        ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1;
        seg(ctx, hx + 1.3, -5, hx + 1.3, 5);
      } else if (kit.helmet === 'magneto') {
        // Magneto's helmet from above: the dark opening over the face, the
        // trim that frames it carried back over the crown as a ridge, and
        // the point swept back from each side of the brow.
        const tc = C(kit.trim || '#8a4cc4');
        [-1, 1].forEach(sgn => {
          ctx.beginPath();
          ctx.moveTo(hx + 5.2, sgn * 3.2);
          ctx.lineTo(hx + 3.2, sgn * 6.6);
          ctx.lineTo(hx - 5.5, sgn * (hr + 3.4));
          ctx.lineTo(hx - 0.5, sgn * 5);
          ctx.closePath();
          ctx.fillStyle = tc.base; ctx.fill();
          ctx.strokeStyle = tc.ink; ctx.lineWidth = 0.9; ctx.stroke();
        });
        rr(ctx, hx + 1.8, -3.6, 4.2, 7.2, 1.6, '#141a22');
        ctx.strokeStyle = tc.base; ctx.lineWidth = 2; ctx.lineCap = 'round';
        seg(ctx, hx - hr + 1.5, 0, hx + 1.6, 0);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 0.8;
        seg(ctx, hx - hr + 2.5, -0.9, hx + 0.6, -0.9);
      } else if (kit.helmet === 'dome') {
        ctx.beginPath(); ctx.arc(hx - 2.4, -2.2, 3.2, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill();
        dot(ctx, hx + 3.2, 0, 2.9, '#141a22');
        ctx.save(); ctx.shadowBlur = 11; ctx.shadowColor = c.glow;
        dot(ctx, hx + 3.2, 0, 1.5, c.glow); ctx.restore();
      } else if (kit.helmet === 'horned') {
        [-1, 1].forEach(sgn => {
          ctx.beginPath();
          ctx.moveTo(hx - 1.5, sgn * 5.6);
          ctx.lineTo(hx + 2.2, sgn * 6.4);
          ctx.lineTo(hx - 7, sgn * 13);
          ctx.closePath();
          ctx.fillStyle = c.deep; ctx.fill();
          ctx.strokeStyle = c.ink; ctx.lineWidth = 1; ctx.stroke();
        });
        rr(ctx, hx + 1.6, -4.8, 4, 9.6, 1.5, '#141a22');
        // Lit eyes in the face bar (Garraka's cold ones).
        if (kit.eyes) {
          ctx.save(); ctx.shadowBlur = 9; ctx.shadowColor = kit.eyes;
          dot(ctx, hx + 3.6, -2.3, 1.2, kit.eyes);
          dot(ctx, hx + 3.6, 2.3, 1.2, kit.eyes);
          ctx.restore();
        }
      } else if (kit.helmet === 'slimer' || kit.helmet === 'muncher' || kit.helmet === 'melody'
                 || kit.helmet === 'gozer' || kit.helmet === 'sailor' || kit.helmet === 'dog') {
        paintGhostbustersHead(ctx, hx, hr, kit, c, t);
      } else if (kit.helmet === 'skull') {
        // Bare bone: two sockets and a nose on the face side and a seam over
        // the crown, which is what makes it read as a skull at fighter size
        // rather than as a bald head the colour of bone.
        [-2.7, 2.7].forEach(dy => {
          ctx.beginPath(); ctx.ellipse(hx + 3.2, dy, 2.2, 1.8, 0, 0, TAU);
          ctx.fillStyle = '#141a22'; ctx.fill();
        });
        ctx.beginPath();
        ctx.moveTo(hx + 6.6, 0); ctx.lineTo(hx + 4.9, -1.1); ctx.lineTo(hx + 4.9, 1.1);
        ctx.closePath(); ctx.fillStyle = '#141a22'; ctx.fill();
        ctx.strokeStyle = c.deep; ctx.lineWidth = 0.9;
        seg(ctx, hx - 6.2, 0, hx - 0.8, 0);
        if (kit.eyes) {
          ctx.save(); ctx.shadowBlur = 8; ctx.shadowColor = kit.eyes;
          dot(ctx, hx + 3.5, -2.7, 1, kit.eyes);
          dot(ctx, hx + 3.5, 2.7, 1, kit.eyes);
          ctx.restore();
        }
      } else if (kit.helmet === 'antenna') {
        ctx.strokeStyle = c.dark; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
        seg(ctx, hx - 4, -3.4, hx - 11, -11.5);
        ctx.save(); ctx.shadowBlur = 9; ctx.shadowColor = c.glow;
        dot(ctx, hx - 11.6, -12.1, 1.9, c.glow); ctx.restore();
        ctx.lineCap = 'butt';
        dot(ctx, hx + 3.2, 0, 2.4, '#141a22');
      } else if (kit.bald) {
        // A bare scalp (Drax): no hair cap. His markings cross it, below.
        if (kit.marks) {
          ctx.save();
          ctx.strokeStyle = kit.marks; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
          [-1, 1].forEach(sgn => {
            ctx.beginPath();
            ctx.moveTo(hx - 6.5, sgn * 1.2);
            ctx.quadraticCurveTo(hx - 2, sgn * 2.4, hx + 1.5, sgn * 5.6);
            ctx.stroke();
          });
          ctx.restore();
        }
      } else {
        ctx.beginPath();
        ctx.arc(hx - 1.8, 0, hr * 0.98, 1.4, -1.4);
        ctx.closePath();
        // `hair` colours the cap (Gamora's), and `hairTip` runs it to another
        // colour at the back, where the ends are.
        if (kit.hair && kit.hairTip) {
          const hgr = ctx.createLinearGradient(hx, 0, hx - hr * 1.9, 0);
          hgr.addColorStop(0, kit.hair); hgr.addColorStop(0.55, kit.hair); hgr.addColorStop(1, kit.hairTip);
          ctx.fillStyle = hgr;
        } else ctx.fillStyle = kit.hair || c.deep;
        ctx.fill();
        ctx.strokeStyle = c.ink; ctx.lineWidth = 1; ctx.stroke();
        // Grey at the temples (Mr. Fantastic's): a streak each side, where the
        // cap meets the face.
        if (kit.temples) {
          ctx.save();
          ctx.strokeStyle = kit.temples; ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(hx - 1.8, 0, hr * 0.72, 1.55, 2.15); ctx.stroke();
          ctx.beginPath(); ctx.arc(hx - 1.8, 0, hr * 0.72, -2.15, -1.55); ctx.stroke();
          ctx.restore();
        }
      }
      // Pointed ears out of the sides of the head (Namor's).
      if (kit.ears) {
        [-1, 1].forEach(sgn => {
          ctx.beginPath();
          ctx.moveTo(hx + 1.5, sgn * (hr - 1.2));
          ctx.lineTo(hx - 3.5, sgn * (hr + 3.6));
          ctx.lineTo(hx - 1.5, sgn * (hr - 2));
          ctx.closePath();
          ctx.fillStyle = c.lit; ctx.fill();
          ctx.strokeStyle = c.ink; ctx.lineWidth = 0.9; ctx.stroke();
        });
      }
      // Lit eyes on a bare head (Red Hulk's). The helmets that have eyes
      // paint their own, above.
      if (kit.eyes && kit.helmet === 'none') {
        ctx.save(); ctx.shadowBlur = 8; ctx.shadowColor = kit.eyes;
        dot(ctx, hx + 4.3, -2.7, 1.4, kit.eyes);
        dot(ctx, hx + 4.3, 2.7, 1.4, kit.eyes);
        ctx.restore();
      }
      // Falcon's goggles: a dark band across the eyes with a red lens each side.
      if (kit.goggles) {
        rr(ctx, hx + 2.2, -5.6, 3.4, 11.2, 1.5, '#141a22');
        ctx.save(); ctx.shadowBlur = 6; ctx.shadowColor = kit.goggles;
        rr(ctx, hx + 3, -4.6, 1.7, 3.6, 0.8, kit.goggles);
        rr(ctx, hx + 3, 1, 1.7, 3.6, 0.8, kit.goggles);
        ctx.restore();
      }
      // Scarlet Witch's headdress: a peak over the brow and a point swept
      // back past each temple, which is the shape of it from above.
      if (kit.crown) {
        ctx.beginPath();
        ctx.moveTo(hx + hr * 0.92, 0);
        ctx.lineTo(hx + hr * 0.5, -hr * 0.78);
        ctx.lineTo(hx - 4.5, -hr - 5);
        ctx.lineTo(hx + 0.4, -hr * 0.42);
        ctx.lineTo(hx + 3.4, 0);
        ctx.lineTo(hx + 0.4, hr * 0.42);
        ctx.lineTo(hx - 4.5, hr + 5);
        ctx.lineTo(hx + hr * 0.5, hr * 0.78);
        ctx.closePath();
        ctx.fillStyle = kit.crown; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
      }
      // The Mind Stone, in the middle of Vision's brow.
      if (kit.gem) glowDot(ctx, hx + 4.8, 0, 1.8, kit.gem);
      // The Torch's head burns too, where the hair would be.
      if (kit.aflame) paintFlames(ctx, hx - 1, 0, hr * 0.7, 5, t, 2.4);
    }

    ctx.restore();

    ctx.save();
    if (swing && fam !== 'bite') ctx.rotate(swing);
    ctx.translate(-recoil, 0);
    if (kick) { ctx.translate(6, 0); ctx.rotate(kick); ctx.translate(-6, 0); }

    const spec = specFor(wKey, o.weaponConfig);
    if (fam === 'rifle') paintRifle(ctx, wcol, firing, spec, { loaded: o.loaded !== false, rot: !!kit.twisted });
    else if (fam === 'pistol') paintPistol(ctx, wcol, firing, spec);
    else if (fam === 'blade' && twin) {
      [-9.5, 9.5].forEach(dy => { ctx.save(); ctx.translate(0, dy); paintBlade(ctx, wcol, o.reach, solid, o.bladeless, spec); ctx.restore(); });
    }
    else if (fam === 'blade') { ctx.save(); ctx.translate(0, -7.5); paintBlade(ctx, wcol, o.reach, solid, o.bladeless, spec); ctx.restore(); }
    else if (fam === 'staff') paintStaff(ctx, wcol);
    else if (fam === 'spread') paintSpread(ctx, wcol, firing, spec);
    else if (fam === 'caster' && spec.bomb) paintBombHand(ctx, state === 'fire');
    else if (fam === 'caster') paintCaster(ctx, wcol, state === 'fire');
    else if (fam === 'fists') paintFists(ctx, wcol, spec);
    else if (fam === 'claws') paintClaws(ctx, wcol, spec);
    else if (fam === 'repulsor') paintRepulsor(ctx, wcol, state === 'fire', spec);
    else if (fam === 'webshooter') paintWebShooter(ctx, wcol, firing);
    else if (fam === 'shield') paintShield(ctx, wcol, spec);
    else if (fam === 'bow') paintBow(ctx, wcol, state === 'fire');
    else if (fam === 'hammer') paintHammer(ctx, wcol, wKey === 'stormbreaker');
    else if (fam === 'dual') paintDual(ctx, wcol, firing);
    else if (fam === 'spit') paintSpit(ctx, wcol, state === 'fire');
    else if (fam === 'polearm') paintPolearm(ctx, wcol, spec);
    else if (fam === 'nullifier') paintNullifier(ctx, wcol, spec, o.charge);
    else if (fam === 'bite') { ctx.translate(0, 1.6); paintBite(ctx, wcol, spec, biteOpen); }

    if (!SELF_HANDED[fam]) {
      if (g2) { hand(g2[0], g2[1]); hand(g1[0], g1[1]); }
      else { hand(10, 12); hand(g1[0], g1[1]); }
    }
    ctx.restore();

    // War Machine's cannon: on its mount over his left shoulder, above the
    // arm, so it goes on last. It is what fires, so the flash is at its
    // mouth and it kicks back a little on each round.
    if (kit.gun) {
      ctx.save();
      ctx.translate(-recoil * 0.35, 0);
      rr(ctx, -8, -20.5, 11, 9, 2.2, ST.m, ST.d, 1.2);          // the mount
      rr(ctx, 2, -19.2, 14, 6.4, 1.6, ST.l, ST.d, 1.1);         // the barrels' shroud
      ctx.strokeStyle = ST.d; ctx.lineWidth = 0.9;
      seg(ctx, 3.5, -17, 15, -17); seg(ctx, 3.5, -15, 15, -15);
      rr(ctx, 15, -19.8, 3, 7.6, 1.2, ST.d);                    // the muzzle ring
      dot(ctx, -3, -16, 1.6, ST.hi);
      if (firing) muzzleFlash(ctx, 21, -16, wcol, 5.5);
      ctx.restore();
    }

    /* ── rim light along the lit edge of the ball ── */
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = c.hi; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, bodyR - 1, la - 0.7, la + 0.7); ctx.stroke();
    ctx.restore();

    if (o.hitFlash) {
      ctx.save();
      ctx.globalAlpha = 0.5 * o.hitFlash;
      ctx.beginPath(); ctx.arc(0, 0, bodyR + 1, 0, TAU);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    }
    if (death > 0) {
      ctx.save();
      ctx.globalAlpha = death * 0.55;
      ctx.beginPath(); ctx.arc(0, 0, bodyR, 0, TAU);
      ctx.fillStyle = '#000000'; ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  /* Dash smear — call before drawFighter with the same options. */
  function drawDashTrail(ctx, o) {
    for (let i = 4; i >= 1; i--) {
      drawFighter(ctx, Object.assign({}, o, {
        x: o.x - Math.cos(o.angle || 0) * i * 6.5,
        y: o.y - Math.sin(o.angle || 0) * i * 6.5,
        alpha: (o.alpha === undefined ? 1 : o.alpha) * 0.1 * (5 - i),
        scale: (o.scale || 1) * (1 - i * 0.045),
        state: 'idle'
      }));
    }
  }

  /** Derive the sprite state from fields Character already carries.
   *  Priority is deliberate: a committed swing outranks a dash, which
   *  outranks recoil, which outranks walking. Pass the same frameNow the
   *  game loop uses. */
  function stateFor(e, frameNow) {
    const now = frameNow || Date.now();
    if (e.pendingSwingAt || (e.swingRecoverUntil && now < e.swingRecoverUntil)) return 'swing';
    if (e.isDodging || (e.spinDashUntil && now < e.spinDashUntil)) return 'dash';
    // A first shot can be booked ahead (the Doom Event's heroes and the
    // Halloween skeletons stagger theirs over half a second so the whole line
    // does not fire as one), and through the 3-2-1 the clock stands still, so
    // "since" is below 0 there. That is not a shot, so it is not 'fire'.
    const since = now - (e.lastShotTime || 0);
    if (e.lastShotTime && since >= 0 && since < 150 && !e.weaponConfig.melee) return 'fire';
    const vx = e.vx || 0, vy = e.vy || 0;
    if (vx * vx + vy * vy > 0.04) return 'walk';
    return 'idle';
  }

  /** Log preset ids that match no roster entry, and named fighters with no
   *  preset. Run once from the console after loading:
   *    SpriteKit.auditPresets([...characters.heroes, ...characters.villains]) */
  function auditPresets(roster) {
    const ids = new Set((roster || []).map(c => c.id));
    const unmatched = Object.keys(KIT_PRESETS).filter(k => !ids.has(k));
    const uncovered = (roster || []).filter(c => !KIT_PRESETS[c.id] && !c.created).map(c => c.id);
    if (unmatched.length) console.warn('[SpriteKit] preset ids not in roster:', unmatched);
    console.info('[SpriteKit] presets matched:',
      Object.keys(KIT_PRESETS).length - unmatched.length, '/', Object.keys(KIT_PRESETS).length,
      '· falling back to flag rules:', uncovered.length);
    return { unmatched: unmatched, uncovered: uncovered };
  }

  /* ── SIDEKICKS ─────────────────────────────────────────────────────────
     Not fighters: small companions the game stands beside one (SIDEKICKS in
     game.js) and the Doom Event's last cutscene shows by themselves
     (end-event.js). Painted here so both draw the same animal.

     Goose is a ginger tabby seen from above, nose along +x like every
     sprite: a tail that swishes, four paws that step when he walks, a
     striped back, a head with two ears. `mouth` (0..1) opens it on the
     pocket inside him, which is where the tentacles come out of
     (drawGooseTentacles). About 30px nose to tail at scale 1, against a
     fighter's 36 across.

       SpriteKit.drawGoose(ctx, { x, y, angle, scale, t, moving, run, mouth, alpha })
       SpriteKit.gooseMouth({ x, y, angle, scale })      -> { x, y } of the mouth
       SpriteKit.drawGooseTentacles(ctx, { x, y, tx, ty, t, k, r, scale, alpha }) */
  const GOOSE = {
    fur: '#e8923a', dark: '#b4601c', light: '#f3b467', cream: '#fbe9cf', ink: '#4a260a',
    ear: '#f2a6a0', eye: '#7bd65a', nose: '#d9707a', maw: '#2a0a36', glow: '#c05ad8'
  };
  const GOOSE_MOUTH_AT = 13.4;        // px from his middle to his mouth, at scale 1
  function gooseMouth(o) {
    const k = (o.scale || 1) * GOOSE_MOUTH_AT, a = o.angle || 0;
    return { x: o.x + Math.cos(a) * k, y: o.y + Math.sin(a) * k };
  }
  function drawGoose(ctx, o) {
    const k = o.scale || 1, t = o.t || 0, ang = o.angle || 0;
    const alpha = o.alpha === undefined ? 1 : o.alpha;
    if (alpha <= 0.01) return;
    const moving = !!o.moving;
    const gait = moving ? Math.sin(t * (o.run ? 0.034 : 0.019)) : 0;
    const mouth = cl(o.mouth || 0, 0, 1);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(o.x, o.y);
    if (o.shadow !== false) {
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath(); ctx.ellipse(1.5 * k, 2.5 * k, 12.5 * k, 7 * k, ang, 0, TAU); ctx.fill();
    }
    ctx.rotate(ang);
    ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // The tail: a slow swish sitting still, a small one on the move.
    const sw = Math.sin(t * 0.0042) * (moving ? 2.4 : 5.5);
    const tail = (w, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-14.5, sw * 0.35, -19.5, sw); ctx.stroke();
    };
    tail(4.4, GOOSE.ink); tail(2.7, GOOSE.fur);
    ctx.strokeStyle = GOOSE.dark; ctx.lineWidth = 2.7;
    [0.45, 0.7, 0.93].forEach(u => {
      // Three darker rings along it, as a tabby's has.
      const q = 1 - u;
      const px = q * q * -8 + 2 * q * u * -14.5 + u * u * -19.5;
      const py = 2 * q * u * sw * 0.35 + u * u * sw;
      ctx.beginPath(); ctx.moveTo(px - 0.5, py); ctx.lineTo(px + 0.5, py); ctx.stroke();
    });

    // Four paws, stepping in diagonal pairs.
    [[5.6, -4.5, 1], [5.6, 4.5, -1], [-5.4, -4.5, -1], [-5.4, 4.5, 1]].forEach(pw => {
      ctx.beginPath(); ctx.ellipse(pw[0] + gait * 2.3 * pw[2], pw[1], 2.7, 2, 0, 0, TAU);
      ctx.fillStyle = GOOSE.cream; ctx.fill();
      ctx.strokeStyle = GOOSE.ink; ctx.lineWidth = 0.8; ctx.stroke();
    });

    // The body, lighter down the middle of the back, with the stripes across it.
    const bg = ctx.createLinearGradient(0, -5.6, 0, 5.6);
    bg.addColorStop(0, GOOSE.dark); bg.addColorStop(0.28, GOOSE.fur);
    bg.addColorStop(0.5, GOOSE.light); bg.addColorStop(0.72, GOOSE.fur); bg.addColorStop(1, GOOSE.dark);
    ctx.beginPath(); ctx.ellipse(-1, 0, 9.2, 5.7, 0, 0, TAU);
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = GOOSE.ink; ctx.lineWidth = 1; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(-1, 0, 8.6, 5.1, 0, 0, TAU); ctx.clip();
    ctx.strokeStyle = GOOSE.dark; ctx.lineWidth = 1.5;
    [-6.5, -3.5, -0.5, 2.5].forEach(sx => {
      ctx.beginPath(); ctx.moveTo(sx, -6); ctx.quadraticCurveTo(sx - 1.8, 0, sx, 6); ctx.stroke();
    });
    ctx.restore();

    // Ears, then the head over their roots.
    const hx = 8.6;
    [-1, 1].forEach(sg => {
      ctx.beginPath();
      ctx.moveTo(hx - 3.4, sg * 2.4); ctx.lineTo(hx - 1.4, sg * 7.4); ctx.lineTo(hx + 1.8, sg * 3.4);
      ctx.closePath();
      ctx.fillStyle = GOOSE.fur; ctx.fill();
      ctx.strokeStyle = GOOSE.ink; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx - 2.2, sg * 3.4); ctx.lineTo(hx - 1.2, sg * 5.9); ctx.lineTo(hx + 0.5, sg * 3.8);
      ctx.closePath();
      ctx.fillStyle = GOOSE.ear; ctx.fill();
    });
    ctx.beginPath(); ctx.arc(hx, 0, 5, 0, TAU);
    ctx.fillStyle = GOOSE.light; ctx.fill();
    ctx.strokeStyle = GOOSE.ink; ctx.lineWidth = 1; ctx.stroke();
    // The tabby's mark on the brow.
    ctx.strokeStyle = GOOSE.dark; ctx.lineWidth = 0.9;
    [-1.7, 0, 1.7].forEach(sy => seg(ctx, hx - 3.4, sy, hx - 0.6, sy * 0.7));
    // Pale muzzle, pink nose, green eyes at the front of the head.
    ctx.beginPath(); ctx.ellipse(hx + 3.2, 0, 2.3, 2.8, 0, 0, TAU);
    ctx.fillStyle = GOOSE.cream; ctx.fill();
    [-1, 1].forEach(sg => {
      dot(ctx, hx + 1.6, sg * 2.9, 1.15, GOOSE.ink);
      dot(ctx, hx + 1.7, sg * 2.9, 0.8, GOOSE.eye);
    });
    if (mouth > 0) {
      // Open: it is dark in there, and lit the tentacles' colour.
      ctx.save();
      ctx.shadowBlur = 8 * mouth; ctx.shadowColor = GOOSE.glow;
      ctx.beginPath(); ctx.ellipse(hx + 4.4, 0, 1 + 2.2 * mouth, 0.8 + 3.6 * mouth, 0, 0, TAU);
      ctx.fillStyle = GOOSE.maw; ctx.fill();
      ctx.strokeStyle = GOOSE.glow; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.restore();
    } else {
      dot(ctx, hx + 5.1, 0, 0.85, GOOSE.nose);
    }
    ctx.restore();
  }
  /** What comes out of him: a fan of tentacles from (x, y) that close round
   *  whatever is at (tx, ty), `r` across. `k` is how far out they are, 0 to 1,
   *  so the same call draws them shooting out, holding and drawing back. */
  function drawGooseTentacles(ctx, o) {
    const n = o.n || 5, k = cl(o.k == null ? 1 : o.k, 0, 1), t = o.t || 0;
    if (k <= 0) return;
    const dx = o.tx - o.x, dy = o.ty - o.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
    const R = o.r || 16, sc = o.scale || 1, STEPS = 16;
    // Shorter than the fan is wide and they tangle, so the fan narrows up close.
    const fan = Math.min(1, d / 160);
    ctx.save();
    ctx.globalAlpha *= (o.alpha == null ? 1 : o.alpha);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const all = [];
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0 : i / (n - 1) - 0.5;          // -0.5..0.5 across the fan
      const phase = t * 0.007 + i * 1.7;
      // Each ends a little further round the far side of what they hold.
      const wrap = f * 2.6;
      const ex = o.tx - ux * R * Math.cos(wrap) + nx * R * Math.sin(wrap);
      const ey = o.ty - uy * R * Math.cos(wrap) + ny * R * Math.sin(wrap);
      const pts = [];
      for (let st = 0; st <= STEPS; st++) {
        const u = (st / STEPS) * k;
        const env = Math.sin(Math.PI * u);                // still at both ends
        const wob = (Math.sin(u * 9 + phase) * (5 + 14 * Math.abs(f)) + f * 54) * env * fan;
        pts.push([o.x + (ex - o.x) * u + nx * wob, o.y + (ey - o.y) * u + ny * wob]);
      }
      all.push(pts);
    }
    // Every outline first, then every tentacle, so one never cuts across
    // another's edge.
    for (let pass = 0; pass < 2; pass++) {
      all.forEach(pts => {
        for (let st = 0; st < STEPS; st++) {
          const taper = 1 - 0.7 * st / STEPS;
          ctx.lineWidth = (pass ? 3.3 : 5.3) * taper * sc;
          ctx.strokeStyle = pass ? (st % 4 === 2 ? '#e58ae6' : '#b14fcf') : '#3d1050';
          ctx.beginPath(); ctx.moveTo(pts[st][0], pts[st][1]); ctx.lineTo(pts[st + 1][0], pts[st + 1][1]); ctx.stroke();
        }
      });
    }
    ctx.restore();
  }

  window.SpriteKit = {
    CHARACTER_SIZE: R0,
    drawFighter: drawFighter,
    drawDashTrail: drawDashTrail,
    drawGoose: drawGoose,
    drawGooseTentacles: drawGooseTentacles,
    gooseMouth: gooseMouth,
    stateFor: stateFor,
    auditPresets: auditPresets,
    kitFor: kitFor,
    familyOf: familyOf,
    // The swing arc, exported under the name the host calls it by. Character.draw()
    // beams a blade along `angle + SpriteKit.swingOffset(phase)` so the lit blade
    // sweeps with the hand that is holding it — and the hand is rotated by this
    // exact function (see the two ctx.rotate(swing) sites), so sharing the one
    // curve is what stops the beam and the hilt drifting apart mid-cut.
    //
    // It was missing from this object while the call site already existed, which
    // threw a TypeError out of Character.draw on the first frame of any swing by a
    // 'blade'-family weapon. That exception escapes gameLoop(), so the next frame is
    // never scheduled and the whole game stops dead — every saber, the Wrench, the
    // Vibroblade, Lævateinn and the Wakandan Scimitar, all of them.
    swingOffset: swingCurve,
    ramp: C,
    specFor: specFor,
    WEAPON_SPECS: WEAPON_SPECS,
    FAMILIES: Object.keys(FAMILY_MEMBERS),
    FAMILY_MEMBERS: FAMILY_MEMBERS,
    BODIES: ['organic', 'armor', 'robe', 'fur', 'droid', 'mech'],
    HELMETS: ['none', 'trooper', 'hood', 'dome', 'horned', 'mask', 'antenna', 'skull', 'pumpkin'],
    KIT_PRESETS: KIT_PRESETS,
    SHOULDERS: ['none', 'pauldron', 'heavy', 'spike'],
    BACKS: ['none', 'cape', 'pack', 'jetpack']
  };
})();
