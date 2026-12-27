#!/usr/bin/env node
/*
 * Galactic Legends — static data validation
 * =========================================
 *
 *   node validate.js          # human-readable report
 *   node validate.js --quiet  # errors only
 *
 * Exits 1 if any error is found, 0 otherwise, so it can be wired into a
 * pre-upload check or CI step.
 *
 * WHY THIS EXISTS
 * ---------------
 * The game's data tables (roster, weapons, arenas, shop, achievements, unlock
 * flags) are cross-referenced by string key in five or six different places.
 * Adding a character means registering it in several of them, and missing one
 * fails silently: the character simply never appears, or appears and can never
 * be unlocked. The in-game dev-menu validator catches some of this, but it only
 * runs if you open the dev menu and click the button, and it cannot see
 * index.html at all. This runs without a browser.
 *
 * HOW IT READS THE DATA
 * ---------------------
 * game.js is one ~7,700-line IIFE, so nothing can be imported from it. Instead
 * the data literals are located by their declaration text, sliced out by
 * matching delimiters, and evaluated in a throwaway `vm` context. Function
 * values inside those literals (the arena `bg` painters, for instance) are
 * never called, so their references to browser globals do not matter.
 *
 * The trade-off: this depends on the declarations keeping their current names
 * and staying plain literals. If one is renamed or becomes computed, the
 * extraction fails loudly with a clear message rather than silently skipping
 * checks — see EXTRACTION FAILED in the output.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
const QUIET = process.argv.includes('--quiet');

const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

// ── SOURCE SLICING ─────────────────────────────────────────────────────────

/**
 * Walks forward from `start` (the index of an opening { or [) and returns the
 * index just past its matching close. Skips over comments, all three string
 * forms, and regex literals so delimiters inside them are not counted.
 */
function matchDelimiter(src, start) {
    const open = src[start];
    const close = open === '{' ? '}' : ']';
    let depth = 0;

    for (let i = start; i < src.length; i++) {
        const c = src[i];
        const next = src[i + 1];

        // Comments
        if (c === '/' && next === '/') {
            i = src.indexOf('\n', i);
            if (i === -1) break;
            continue;
        }
        if (c === '/' && next === '*') {
            i = src.indexOf('*/', i + 2);
            if (i === -1) break;
            i++;
            continue;
        }

        // Strings and template literals
        if (c === '"' || c === "'" || c === '`') {
            const quote = c;
            i++;
            while (i < src.length) {
                if (src[i] === '\\') { i += 2; continue; }
                if (quote === '`' && src[i] === '$' && src[i + 1] === '{') {
                    // Template placeholder — recurse so nested braces balance.
                    i = matchDelimiter(src, i + 1);
                    continue;
                }
                if (src[i] === quote) break;
                i++;
            }
            continue;
        }

        // Regex literal. Distinguished from division by what precedes it: a
        // regex can only follow an operator or an opening delimiter.
        if (c === '/') {
            let k = i - 1;
            while (k >= 0 && /\s/.test(src[k])) k--;
            const prev = k >= 0 ? src[k] : '';
            if (prev === '' || '=(,:[!&|?{};+-*%<>~^'.includes(prev)) {
                i++;
                let inClass = false;
                while (i < src.length) {
                    if (src[i] === '\\') { i += 2; continue; }
                    if (src[i] === '[') inClass = true;
                    else if (src[i] === ']') inClass = false;
                    else if (src[i] === '/' && !inClass) break;
                    else if (src[i] === '\n') break;
                    i++;
                }
                continue;
            }
        }

        if (c === open) depth++;
        else if (c === close) {
            depth--;
            if (depth === 0) return i + 1;
        }
    }
    throw new Error(`unbalanced ${open} starting at index ${start}`);
}

/** Slices out `<declaration><literal>` and evaluates the literal. */
function extractLiteral(src, declaration, label) {
    const at = src.indexOf(declaration);
    if (at === -1) throw new Error(`could not find \`${declaration}\``);
    if (src.indexOf(declaration, at + 1) !== -1) {
        throw new Error(`\`${declaration}\` appears more than once — cannot tell which is the real ${label}`);
    }
    const open = at + declaration.length - 1; // declaration ends with { or [
    const end = matchDelimiter(src, open);
    const literal = src.slice(open, end);

    const sandbox = {};
    vm.createContext(sandbox);
    try {
        return vm.runInContext(`(${literal})`, sandbox, { timeout: 5000 });
    } catch (e) {
        throw new Error(`${label} did not evaluate as a plain literal: ${e.message}`);
    }
}

// ── LOAD ───────────────────────────────────────────────────────────────────

const gameJsPath = path.join(ROOT, 'game.js');
const indexPath = path.join(ROOT, 'index.html');

if (!fs.existsSync(gameJsPath)) {
    console.error(`Cannot find game.js next to this script (looked in ${ROOT}).`);
    process.exit(1);
}

const src = fs.readFileSync(gameJsPath, 'utf8');
const html = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : null;

const TABLES = [
    ['characters',     'const characters = {'],
    ['WEAPON_LIBRARY', 'const WEAPON_LIBRARY = {'],
    ['ARENAS',         'const ARENAS = {'],
    ['shopItems',      'const shopItems = ['],
    ['achievements',   'const achievements = {'],
    ['gameUnlocks',    'let gameUnlocks = {'],
    ['ELITE_BASE_IDS', 'const ELITE_BASE_IDS = {'],
    ['weaponEmoji',    'const weaponEmoji = {'],
    ['ARENA_HAZARDS',  'const ARENA_HAZARDS = {'],
    ['ARENA_LAYOUTS',  'const ARENA_LAYOUTS = {'],
    ['cloneBackupArmy',       'const cloneBackupArmy = {'],
    ['cloneTrooperBattalion', 'const cloneTrooperBattalion = {'],
    ['MARVEL_SEASON',         'const MARVEL_SEASON = {'],
    ['HALLOWEEN_SEASON',      'const HALLOWEEN_SEASON = {'],
    ['GHOSTBUSTERS_SEASON',   'const GHOSTBUSTERS_SEASON = {'],
    // Read for the vault report below — see THE VAULT — INDEX in game.js.
    ['SPRITE_CATALOG',        'const SPRITE_CATALOG = ['],
    ['FORGE_PATTERNS',        'const FORGE_PATTERNS = ['],
];

/*  The feature-level vault switches are plain consts rather than table rows, so
 *  they are read off the source text. A rename shows up as `?` in the report
 *  rather than as a silent `false`, which would claim the layer is live. */
function readVaultSwitch(src, name) {
    const m = new RegExp('const\\s+' + name + '\\s*=\\s*(true|false)\\s*;').exec(src);
    return m ? m[1] === 'true' : null;
}

const data = {};
for (const [name, decl] of TABLES) {
    try {
        data[name] = extractLiteral(src, decl, name);
    } catch (e) {
        err(`EXTRACTION FAILED — ${name}: ${e.message}`);
    }
}

if (errors.length) {
    console.error('\nCould not read the data tables out of game.js:\n');
    errors.forEach(e => console.error('  ✗ ' + e));
    console.error('\nThe declarations this script looks for may have been renamed or reshaped.');
    process.exit(1);
}

const { characters, WEAPON_LIBRARY, ARENAS, shopItems, achievements, gameUnlocks, ELITE_BASE_IDS,
        weaponEmoji, ARENA_HAZARDS, ARENA_LAYOUTS, cloneBackupArmy, cloneTrooperBattalion,
        MARVEL_SEASON, HALLOWEEN_SEASON, GHOSTBUSTERS_SEASON, SPRITE_CATALOG, FORGE_PATTERNS } = data;

// Every character across every faction, tagged with the faction it came from.
const allChars = [];
for (const faction of Object.keys(characters)) {
    const roster = characters[faction];
    if (!Array.isArray(roster)) continue;
    roster.forEach((char, idx) => allChars.push({ char, faction, idx }));
}
const label = ({ char, faction, idx }) =>
    `[${faction}] ${char && char.name ? `"${char.name}"` : `entry #${idx + 1}`} (${char && char.id ? char.id : 'no id'})`;

const charIds = new Set(allChars.map(e => e.char && e.char.id).filter(Boolean));

// ── CHECKS ─────────────────────────────────────────────────────────────────

// 1. Required fields, field types, unique ids.
const REQUIRED = ['id', 'name', 'color', 'hp', 'weapon'];
const seenIds = new Map();
for (const entry of allChars) {
    const { char } = entry;
    if (!char || typeof char !== 'object') {
        err(`${label(entry)} — not an object`);
        continue;
    }
    for (const field of REQUIRED) {
        const v = char[field];
        if (v === undefined || v === null || v === '') {
            err(`${label(entry)} — missing required field "${field}"`);
        }
    }
    if (char.hp !== undefined && (typeof char.hp !== 'number' || !(char.hp > 0))) {
        err(`${label(entry)} — "hp" must be a positive number, got ${JSON.stringify(char.hp)}`);
    }
    if (char.weaponDamage !== undefined && (typeof char.weaponDamage !== 'number' || !(char.weaponDamage > 0))) {
        err(`${label(entry)} — "weaponDamage" must be a positive number, got ${JSON.stringify(char.weaponDamage)}`);
    }
    if (char.id) {
        if (seenIds.has(char.id)) err(`Duplicate character id "${char.id}" — already used by ${seenIds.get(char.id)}`);
        else seenIds.set(char.id, label(entry));
    }
}

// 2. Weapons resolve, and every weapon has a HUD icon (weaponEmoji kept its name; since
//    14 Nov 2026 it holds icon names, not emoji).
for (const entry of allChars) {
    const w = entry.char && entry.char.weapon;
    if (w && !WEAPON_LIBRARY[w]) err(`${label(entry)} — unknown weapon "${w}" (not in WEAPON_LIBRARY)`);
}
for (const key of Object.keys(WEAPON_LIBRARY)) {
    if (!weaponEmoji[key]) warn(`Weapon "${key}" has no entry in weaponEmoji — the HUD will fall back to a default icon`);
    if (WEAPON_LIBRARY[key].key !== key) {
        err(`WEAPON_LIBRARY.${key} has key: "${WEAPON_LIBRARY[key].key}" — the self-reference must match its own table key`);
    }
}

// 2b. Every ranged weapon makes a sound when it fires (7 Nov list, tidying;
// item 5 of that list found nine that did not). playWeaponFireSfx names the
// weapons it has a sample for; a melee weapon swings rather than fires, and is
// left out. KNOWN_SILENT are silent on purpose.
const KNOWN_SILENT = new Set([
    'unarmed',
    'iceblast',   // the Mandarin's, left silent: he is on his way out (the owner, 2026-11-07)
]);
{
    const at = src.indexOf('function playWeaponFireSfx(');
    if (at < 0) {
        warn('Could not find playWeaponFireSfx — skipping the fire-sound check');
    } else {
        const open = src.indexOf('{', at);
        const close = matchDelimiter(src, open);
        const body = close > open ? src.slice(open, close) : '';
        const voiced = new Set();
        for (const m of body.matchAll(/wk === '([A-Za-z0-9_]+)'/g)) voiced.add(m[1]);
        const silent = Object.keys(WEAPON_LIBRARY).filter(k => {
            const w = WEAPON_LIBRARY[k];
            return w && !w.melee && !w.vaulted && !voiced.has(k) && !KNOWN_SILENT.has(k);
        });
        if (silent.length) warn(`ranged weapons with no firing sound (add them to playWeaponFireSfx, or to KNOWN_SILENT in validate.js if that is on purpose): ${silent.join(', ')}`);
    }
}

// 3. Achievement cross-references.
for (const entry of allChars) {
    const a = entry.char && entry.char.unlockAchievement;
    if (a && !achievements[a]) err(`${label(entry)} — unlockAchievement "${a}" matches no achievement id`);
}
for (const key of Object.keys(achievements)) {
    if (achievements[key].id !== key) {
        err(`achievements.${key} has id: "${achievements[key].id}" — the self-reference must match its own table key`);
    }
}

// 4. Elite aliases must point at characters that exist.
for (const [eliteId, baseId] of Object.entries(ELITE_BASE_IDS)) {
    if (!charIds.has(eliteId)) err(`ELITE_BASE_IDS maps "${eliteId}", which is not a character id`);
    if (!charIds.has(baseId)) err(`ELITE_BASE_IDS maps "${eliteId}" to base "${baseId}", which is not a character id`);
}

// 5. Secret-unlock registration. A secretUnlock key is only fully wired when it
//    appears at all four sites; missing any one fails silently in-game.
const unlockKeys = new Set(Object.keys(gameUnlocks));
const secretUnlockUsers = new Map(); // key -> [labels]
for (const entry of allChars) {
    const k = entry.char && entry.char.secretUnlock;
    if (!k) continue;
    if (!secretUnlockUsers.has(k)) secretUnlockUsers.set(k, []);
    secretUnlockUsers.get(k).push(label(entry));
}

// Site 1: declared on a character. Site 2: present in gameUnlocks.
for (const [key, users] of secretUnlockUsers) {
    if (!unlockKeys.has(key)) {
        err(`secretUnlock "${key}" (used by ${users.join(', ')}) is not a key in gameUnlocks — it can never be set or persisted`);
    }
}
// Every flag named by a `retiredBy`, flattened — the field takes one key or an
// array of them (The Visitor is ended by either 'geno' or the Zero Event, and
// whichever happens first is the one that retires him).
const retiredByKeys = (char) => {
    const v = char && char.retiredBy;
    if (!v) return [];
    return Array.isArray(v) ? v : [v];
};
const retirementFlags = new Set();
for (const entry of allChars) {
    for (const k of retiredByKeys(entry.char)) retirementFlags.add(k);
}

// Flags the game reads but no longer writes. A deleted feature can leave one
// behind: the save field stays so a player who earned something keeps it, and
// every reference to it is deliberately one-way from then on. Listed here rather
// than silenced case by case, so the list is the record of which ones those are.
//
// Declared up here rather than beside the retirement check that also reads it:
// the orphan-flag loop below needs it first, and a `const` read before its own
// declaration throws even through `typeof`.
const LEGACY_FLAGS = new Set([
    // Set only by the Zero Event, which was removed. A save that cleared the run
    // keeps what it earned — Wrixel, the Unstable Zero Point, and the pack
    // retirements below — and no new save can ever set it.
    'zeroEventCleared',
]);

// Orphan flags: a gameUnlocks key nothing actually gates on. Retiring a
// character is a real use of a flag, so a key that only ever appears in a
// `retiredBy` is doing its job and is not dead.
for (const key of unlockKeys) {
    if (!secretUnlockUsers.has(key) && !retirementFlags.has(key)) {
        if (LEGACY_FLAGS.has(key)) continue;
        warn(`gameUnlocks.${key} is never referenced by any character's secretUnlock or retiredBy — dead flag, or the character is missing`);
    }
}

// Site 3: something grants it. Either a shop item whose id is the key (bought
// through gameUnlocks[item.id] = true), or an explicit assignment in source.
const explicitGrants = new Set(
    [...src.matchAll(/gameUnlocks\.(\w+)\s*=\s*true/g)].map(m => m[1])
);
const shopIds = new Set(shopItems.map(i => i.id));
for (const [key, users] of secretUnlockUsers) {
    if (!explicitGrants.has(key) && !shopIds.has(key)) {
        err(`secretUnlock "${key}" (${users.join(', ')}) has no way to be granted — no shop item with that id and no \`gameUnlocks.${key} = true\` anywhere in game.js`);
    }
}

// Site 4: the dev menu's Unlock All Secrets. Shop-purchased unlocks are
// deliberately excluded from it, so only non-shop keys are required.
const devBlockMatch = src.match(/devUnlockAllSecrets\.addEventListener\([\s\S]*?\}\);/);
if (!devBlockMatch) {
    warn('Could not locate the devUnlockAllSecrets handler — skipping its coverage check');
} else {
    const devGrants = new Set([...devBlockMatch[0].matchAll(/gameUnlocks\.(\w+)\s*=\s*true/g)].map(m => m[1]));
    for (const key of secretUnlockUsers.keys()) {
        if (shopIds.has(key)) continue; // bought, not a secret to unlock
        if (!devGrants.has(key)) {
            warn(`"Unlock All Secrets" does not set gameUnlocks.${key} — that character stays hidden when testing`);
        }
    }
}

// 6. Shop items must name real, unlockable characters.
const shopSeen = new Set();
for (const item of shopItems) {
    if (!item || !item.id) { err('Shop item with no id'); continue; }
    if (shopSeen.has(item.id)) err(`Duplicate shop item id "${item.id}"`);
    shopSeen.add(item.id);

    if (typeof item.cost !== 'number' || !(item.cost > 0)) {
        err(`Shop item "${item.id}" — cost must be a positive number, got ${JSON.stringify(item.cost)}`);
    }
    if (!unlockKeys.has(item.id)) {
        err(`Shop item "${item.id}" is not a key in gameUnlocks — buying it sets a flag nothing reads`);
    }
    if (!secretUnlockUsers.has(item.id)) {
        err(`Shop item "${item.id}" unlocks nothing — no character has secretUnlock: "${item.id}"`);
    }
}

// 6b. Every icon the game names has a <symbol> in index.html's #uiIconSprite. Since
//     14 Nov 2026 the weapons, arenas, contracts, sprites, banners and Starfight's
//     upgrades wear SVG icons where they wore emoji, and a name with no symbol
//     draws nothing at all: no error anywhere, just an empty space where the icon
//     should be. Names built at runtime (a ternary inside uiIcon()) are not seen.
if (html) {
    const symbols = new Set([...html.matchAll(/<symbol id="ico-([a-z0-9_-]+)"/g)].map(m => m[1]));
    const wanted = new Map();   // icon name -> where it was first seen
    const want = (name, where) => { if (/^[a-z][a-z0-9_-]*$/.test(name) && !wanted.has(name)) wanted.set(name, where); };
    for (const [key, icon] of Object.entries(weaponEmoji)) want(icon, `weaponEmoji.${key}`);
    const texts = [['game.js', src], ['index.html', html]];
    const starfightPath = path.join(ROOT, 'starfight.js');
    if (fs.existsSync(starfightPath)) texts.push(['starfight.js', fs.readFileSync(starfightPath, 'utf8')]);
    for (const [file, text] of texts) {
        for (const m of text.matchAll(/\b(?:icon|shopIcon): '([a-z][a-z0-9_]*)'/g)) want(m[1], `an icon field in ${file}`);
        for (const m of text.matchAll(/\buiIcon\('([a-z][a-z0-9_-]*)'/g)) want(m[1], `uiIcon() in ${file}`);
        for (const m of text.matchAll(/\bset(?:Icon|Glyph)Label(?:Cached)?\([^,()]+,\s*'([a-z][a-z0-9_-]*)'/g)) want(m[1], `a label in ${file}`);
        for (const m of text.matchAll(/href="#ico-([a-z0-9_-]+)"/g)) want(m[1], `a <use> in ${file}`);
        for (const m of text.matchAll(/\{icon:([a-z][a-z0-9_]*)\}/g)) want(m[1], `a banner message in ${file}`);
    }
    for (const [name, where] of wanted) {
        if (!symbols.has(name)) err(`Icon "${name}" (${where}) has no <symbol id="ico-${name}"> in index.html — it would draw as an empty space`);
    }
}

// 7. Arenas: index.html and ARENAS must agree.
if (html) {
    const htmlArenas = new Set(
        [...html.matchAll(/data-arena="([^"]*)"/g)].map(m => m[1]).filter(Boolean)
    );
    for (const key of htmlArenas) {
        if (!ARENAS[key]) err(`index.html has an arena button for "${key}" but ARENAS has no such entry — picking it will break the match`);
    }
    for (const key of Object.keys(ARENAS)) {
        // An event-only arena (the End Event's Burnt Castle) is reached by its
        // event, never from the arena row, so having no button is the point.
        if (ARENAS[key] && ARENAS[key].eventOnly) {
            if (htmlArenas.has(key)) warn(`ARENAS.${key} is eventOnly but has an arena button in index.html — it will be hidden anyway`);
            continue;
        }
        if (!htmlArenas.has(key)) warn(`ARENAS.${key} has no button in index.html — the arena is unreachable`);
    }
} else {
    warn('index.html not found next to game.js — skipping the arena button cross-check');
}

// 8. Cosmetic completeness.
for (const entry of allChars) {
    const { char, faction } = entry;
    if (!char) continue;
    if (char.weapon === 'lightsaber' && !char.saberColor) warn(`${label(entry)} — lightsaber user with no saberColor`);
    if (!char.bio && faction !== 'unplayable') warn(`${label(entry)} — no bio`);
}

// 9. Clone backup coverage. Every clone calls in reinforcements on its own at
//    low health, and the unit that answers is resolved through cloneBackupArmy
//    (commanders and captains), cloneTrooperBattalion (named troopers), or the
//    clone's own id (rank-and-file). A clone matching none of the three calls
//    nobody at all — quiet, and impossible to notice without playing him down
//    to half health, which is exactly the kind of silent gap this file exists
//    to catch.
const backupUnitIds = new Set(Object.values(cloneBackupArmy).map(i => i.unitId));

for (const [unitId, info] of Object.entries(cloneBackupArmy)) {
    if (!charIds.has(unitId)) err(`cloneBackupArmy has an entry for "${unitId}", which is not a character id`);
    if (!charIds.has(info.unitId)) err(`cloneBackupArmy.${unitId} calls in "${info.unitId}", which is not a character id`);
}

for (const [named, unit] of Object.entries(cloneTrooperBattalion)) {
    if (!charIds.has(named)) err(`cloneTrooperBattalion maps "${named}", which is not a character id`);
    if (!backupUnitIds.has(unit)) err(`cloneTrooperBattalion maps "${named}" to battalion "${unit}", which no commander in cloneBackupArmy calls in`);
}

for (const entry of allChars) {
    const { char } = entry;
    if (!char || !char.isClone) continue;
    const baseId = ELITE_BASE_IDS[char.id] || char.id;
    if (cloneBackupArmy[baseId]) continue;                       // a commander or captain
    if (backupUnitIds.has(cloneTrooperBattalion[baseId] || baseId)) continue;  // named trooper, or a battalion himself
    err(`${label(entry)} — clone with no reinforcements: "${baseId}" is not a commander in cloneBackupArmy, is not mapped in cloneTrooperBattalion, and is not itself a battalion unit. He will call no one at low health.`);
}

// 10. The content pack, if one is present. It is not loaded by the game, so
//     nothing else here can see it — but a pack whose season lists an id it
//     does not ship is a column with a hole in it the moment it IS loaded.
//     fortnite-pack.js left the game folder on 7 Nov 2026 (a copy is in the
//     project's vault folder), so this is skipped unless it is put back.
const packPath = path.join(ROOT, 'fortnite-pack.js');
if (fs.existsSync(packPath)) {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    try {
        vm.runInContext(fs.readFileSync(packPath, 'utf8'), sandbox, { timeout: 5000 });
    } catch (e) {
        err(`fortnite-pack.js did not evaluate: ${e.message}`);
    }
    const pack = sandbox.window.GL_CONTENT_PACK;
    if (!pack) {
        err('fortnite-pack.js does not set window.GL_CONTENT_PACK');
    } else {
        const packIds = new Set((pack.characters || []).map(c => c.id));
        const placed = new Map();
        for (const side of ['heroes', 'villains']) {
            const col = pack.season && pack.season[side];
            if (!col || !col.title || !Array.isArray(col.ids)) {
                err(`pack season.${side} — needs a title and an ids array`);
                continue;
            }
            for (const id of col.ids) {
                if (!packIds.has(id)) err(`pack season.${side} lists "${id}", which the pack does not ship`);
                if (placed.has(id)) err(`pack season lists "${id}" on both sides`);
                else placed.set(id, side);
            }
        }
        for (const c of pack.characters || []) {
            if (!placed.has(c.id)) err(`pack character "${c.id}" is on neither side of the season — the toggle would hide them`);
            if (c.weapon && !(pack.weapons || {})[c.weapon] && !WEAPON_LIBRARY[c.weapon])
                err(`pack character "${c.id}" carries "${c.weapon}", which neither the pack nor the base game defines`);
            if (c.secretUnlock && !(c.secretUnlock in (pack.unlocks || {})))
                err(`pack character "${c.id}" needs unlock flag "${c.secretUnlock}", which the pack does not seed`);
        }
        for (const i of pack.shopItems || []) {
            if (!packIds.has(i.id) ) err(`pack shop item "${i.id}" unlocks nothing the pack ships`);
        }
        for (const k of Object.keys(pack.arenaHazards || {})) {
            if (!(pack.arenas || {})[k]) err(`pack hazard "${k}" has no matching arena in the pack`);
        }
    }
}

// 10b. The Marvel season, on exactly the same rule. It gets its own block because
//      it is a single object rather than a table of them, but the failure is
//      identical and it is not hypothetical: the Hulk was added to
//      characters.secret with `marvel: true` and every other field correct, and
//      was invisible on the grid until he was listed here too. A `marvel: true`
//      record is the fighter; MARVEL_SEASON is whether anyone can pick him.
if (!MARVEL_SEASON || typeof MARVEL_SEASON !== 'object') {
    err('MARVEL_SEASON is missing — the Marvel toggle has no columns to build');
} else {
    const marvelCharIds = new Set(allChars.filter(e => e.char && e.char.marvel).map(e => e.char.id));
    if (!MARVEL_SEASON.label) err('MARVEL_SEASON — no label, which the toggle names the season with');

    const placed = new Map();
    for (const side of ['heroes', 'villains']) {
        const col = MARVEL_SEASON[side];
        if (!col || !col.title || !Array.isArray(col.ids)) {
            err(`MARVEL_SEASON.${side} — needs a title and an ids array`);
            continue;
        }
        for (const id of col.ids) {
            if (!charIds.has(id)) err(`MARVEL_SEASON.${side} lists "${id}", which is not a character id`);
            else if (!marvelCharIds.has(id)) err(`MARVEL_SEASON.${side} lists "${id}", who has no \`marvel: true\` — the column only ever shows with the season on`);
            if (placed.has(id)) err(`MARVEL_SEASON lists "${id}" on both sides (${placed.get(id)} and ${side})`);
            else placed.set(id, side);
        }
    }

    for (const id of marvelCharIds) {
        if (!placed.has(id)) err(`MARVEL_SEASON does not place "${id}" on either side — the Marvel faction view will not show them at all`);
    }
}

// 10c. The Halloween season, on the same rule as 10b with `halloween: true` in
//      place of `marvel: true`. Written out again rather than folded into one
//      loop so each season's errors name the season, the way 10b's always have.
if (!HALLOWEEN_SEASON || typeof HALLOWEEN_SEASON !== 'object') {
    err('HALLOWEEN_SEASON is missing — the Halloween toggle has no columns to build');
} else {
    const halloweenCharIds = new Set(allChars.filter(e => e.char && e.char.halloween).map(e => e.char.id));
    if (!HALLOWEEN_SEASON.label) err('HALLOWEEN_SEASON — no label, which the toggle names the season with');

    const placed = new Map();
    for (const side of ['heroes', 'villains']) {
        const col = HALLOWEEN_SEASON[side];
        if (!col || !col.title || !Array.isArray(col.ids)) {
            err(`HALLOWEEN_SEASON.${side} — needs a title and an ids array`);
            continue;
        }
        for (const id of col.ids) {
            if (!charIds.has(id)) err(`HALLOWEEN_SEASON.${side} lists "${id}", which is not a character id`);
            else if (!halloweenCharIds.has(id)) err(`HALLOWEEN_SEASON.${side} lists "${id}", who has no \`halloween: true\` — the column only ever shows with the season on`);
            if (placed.has(id)) err(`HALLOWEEN_SEASON lists "${id}" on both sides (${placed.get(id)} and ${side})`);
            else placed.set(id, side);
        }
    }

    for (const id of halloweenCharIds) {
        if (!placed.has(id)) err(`HALLOWEEN_SEASON does not place "${id}" on either side — the Halloween faction view will not show them at all`);
    }
}

// 10d. The Ghostbusters season, on the same rule again with `ghostbusters: true`.
//      A column is still allowed to be empty: the villains column was until
//      the ghosts arrived, and the pick screens are written to cope with an
//      empty side (see GHOSTBUSTERS_SEASON in game.js).
if (!GHOSTBUSTERS_SEASON || typeof GHOSTBUSTERS_SEASON !== 'object') {
    err('GHOSTBUSTERS_SEASON is missing — the Ghostbusters toggle has no columns to build');
} else {
    const gbCharIds = new Set(allChars.filter(e => e.char && e.char.ghostbusters).map(e => e.char.id));
    if (!GHOSTBUSTERS_SEASON.label) err('GHOSTBUSTERS_SEASON — no label, which the toggle names the season with');
    const placed = new Map();
    for (const side of ['heroes', 'villains']) {
        const col = GHOSTBUSTERS_SEASON[side];
        if (!col || !col.title || !Array.isArray(col.ids)) {
            err(`GHOSTBUSTERS_SEASON.${side} — needs a title and an ids array (an empty one is fine)`);
            continue;
        }
        for (const id of col.ids) {
            if (!charIds.has(id)) err(`GHOSTBUSTERS_SEASON.${side} lists "${id}", which is not a character id`);
            else if (!gbCharIds.has(id)) err(`GHOSTBUSTERS_SEASON.${side} lists "${id}", who has no \`ghostbusters: true\``);
            if (placed.has(id)) err(`GHOSTBUSTERS_SEASON lists "${id}" on both sides (${placed.get(id)} and ${side})`);
            else placed.set(id, side);
        }
    }
    for (const id of gbCharIds) {
        if (!placed.has(id)) err(`GHOSTBUSTERS_SEASON does not place "${id}" on either side — the Ghostbusters view will not show them at all`);
    }
}

// 10e. Arrivals. `arrivesWith` is `retiredBy` the other way round: the fighter
//      is off every roster until that flag is set. A typo is a fighter who never
//      arrives, so the key has to exist and something has to set it.
for (const entry of allChars) {
    const key = entry.char && entry.char.arrivesWith;
    if (!key) continue;
    if (!unlockKeys.has(key)) err(`${label(entry)} — arrivesWith "${key}" is not a key in gameUnlocks, so they can never arrive`);
    else if (!explicitGrants.has(key) && !shopIds.has(key)) err(`${label(entry)} — arrivesWith "${key}" is a flag nothing ever sets`);
}

// 11. Retirement. A character with `retiredBy` leaves every roster the moment
//     that flag is set, so a typo in it is a character who never leaves — or,
//     worse, one who leaves on a flag that means something else.
for (const entry of allChars) {
    for (const key of retiredByKeys(entry.char)) {
        if (!unlockKeys.has(key)) {
            err(`${label(entry)} — retiredBy "${key}" is not a key in gameUnlocks, so they can never be retired`);
        } else if (LEGACY_FLAGS.has(key)) {
            // Not an error and not a warning: this is the documented end state.
        } else if (!explicitGrants.has(key) && !shopIds.has(key)) {
            err(`${label(entry)} — retiredBy "${key}" is a flag nothing ever sets`);
        }
    }
}

// ── ARENA HAZARDS ──────────────────────────────────────────────────────────
// A hazard keyed to an arena that does not exist is silently dead: spawnHazards
// looks it up by currentArena and finds nothing, so the arena just plays flat
// and nothing ever reports it.
const HAZARD_KINDS = new Set(['zone', 'sweeper', 'barrier', 'wind', 'singularity', 'strike']);
const arenaKeys = new Set(Object.keys(ARENAS));

for (const [arena, cfg] of Object.entries(ARENA_HAZARDS || {})) {
    const at = `ARENA_HAZARDS.${arena}`;
    if (!arenaKeys.has(arena)) {
        err(`${at} — no such arena in ARENAS`);
        continue;
    }
    if (!cfg || !HAZARD_KINDS.has(cfg.kind)) {
        err(`${at} — unknown hazard kind ${cfg ? JSON.stringify(cfg.kind) : '(none)'}`);
        continue;
    }
    if (cfg.kind === 'zone') {
        if (!Array.isArray(cfg.circles) || !cfg.circles.length) err(`${at} — zone with no circles`);
        else cfg.circles.forEach((c, i) => {
            if (!(c.x >= 0 && c.x <= 1) || !(c.y >= 0 && c.y <= 1)) err(`${at} circle #${i + 1} — x/y must be 0-1 fractions`);
            if (!(c.r > 0)) err(`${at} circle #${i + 1} — radius must be positive`);
        });
        if (!cfg.damage && !cfg.slow) warn(`${at} — zone neither damages nor slows, so it does nothing`);
        if (cfg.damage && !(cfg.intervalMs > 0)) err(`${at} — damaging zone needs a positive intervalMs`);
        if (cfg.slow != null && !(cfg.slow > 0 && cfg.slow <= 1)) err(`${at} — slow must be in (0, 1]`);
    } else if (cfg.kind === 'barrier') {
        if (!Array.isArray(cfg.rects) || !cfg.rects.length) err(`${at} — barrier with no rects`);
        if (!(cfg.onMs > 0) || !(cfg.offMs > 0)) err(`${at} — barrier needs positive onMs and offMs`);
        // A barrier that is never down walls the arena in permanently.
        if (cfg.offMs != null && cfg.offMs < 400) warn(`${at} — offMs under 400ms leaves almost no gap to pass through`);
    } else if (cfg.kind === 'sweeper') {
        if (!(cfg.speed > 0)) err(`${at} — sweeper needs a positive speed`);
        if (!(cfg.radius > 0)) err(`${at} — sweeper needs a positive radius`);
        if (!(cfg.spawnMs > 0)) err(`${at} — sweeper needs a positive spawnMs`);
        if (!['h', 'v', 'any'].includes(cfg.axis)) err(`${at} — axis must be 'h', 'v' or 'any'`);
    } else if (cfg.kind === 'strike') {
        // Sokovia's falling rubble. With no warning there is nothing to dodge,
        // and over about a fifth of a small window's short side there is
        // nowhere to walk to.
        if (!(cfg.radius > 0)) err(`${at} — strike needs a positive radius`);
        if (cfg.radius > 90) err(`${at} — radius ${cfg.radius} leaves no room to get out from under it`);
        if (!(cfg.damage > 0)) err(`${at} — strike needs positive damage`);
        if (!(cfg.warnMs >= 600)) err(`${at} — warnMs under 600 is too short a warning to walk out of`);
        if (!(cfg.everyMs > 0)) err(`${at} — strike needs a positive everyMs`);
        if (cfg.aimed != null && !(cfg.aimed >= 0 && cfg.aimed <= 1)) err(`${at} — aimed must be between 0 and 1`);
    } else if (cfg.kind === 'wind') {
        if (!(cfg.strength > 0)) err(`${at} — wind needs a positive strength`);
        if (!(cfg.shiftMs > 0)) err(`${at} — wind needs a positive shiftMs`);
    } else if (cfg.kind === 'singularity') {
        if (!(cfg.x >= 0 && cfg.x <= 1) || !(cfg.y >= 0 && cfg.y <= 1)) err(`${at} — x/y must be 0-1 fractions`);
        if (!(cfg.radiusPct > 0)) err(`${at} — needs a positive radiusPct`);
        // Over about a third of the short side and there is no room left to fight
        // around it; banishToRandomSpot would also start failing to find anywhere
        // legal to land and fall back to a corner every time.
        if (cfg.radiusPct > 0.33) err(`${at} — radiusPct ${cfg.radiusPct} swallows the arena`);
        if (!(cfg.damage > 0)) err(`${at} — needs positive damage`);
        if (!(cfg.cooldownMs > 0)) err(`${at} — needs a positive cooldownMs, or it would re-trigger every frame`);
    }
}

// ── ARENA COVER ────────────────────────────────────────────────────────────
// spawnCover() falls back to Deep Space's asteroids for an arena with no layout
// of its own, which is how eight arenas played on the same ground until 8 Nov
// 2026. Every arena on the picker now has one, and on a few window sizes every
// piece has to stay on the field, off a barrier's line, out of a damaging zone
// and clear of a wormhole, and on a desktop-sized window off the two starting
// spots. Positions are fractions and sizes are pixels, so a layout that fits a
// desktop can still collide on a phone. Anyone who does start inside cover (a
// duo's partner, or anyone on a phone) is stepped out of it by
// clearFightersOfCover() in game.js, so that is not an error here.
{
    const CHAR = 18;
    const WINDOWS = [
        [1880, 900, 'a big desktop'], [1300, 680, 'a desktop'], [1000, 560, 'a small window'],
        [800, 480, 'a narrow window'], [370, 640, 'an upright phone'], [820, 330, 'a sideways phone']
    ];
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const inside = (p, r, pad) => p.x > r.l - pad && p.x < r.r + pad && p.y > r.t - pad && p.y < r.b + pad;
    const distToRect = (x, y, r) => Math.hypot(Math.max(r.l - x, 0, x - r.r), Math.max(r.t - y, 0, y - r.b));
    for (const arena of Object.keys(ARENAS)) {
        if (ARENAS[arena].eventOnly) continue;
        const layout = (ARENA_LAYOUTS || {})[arena];
        if (!layout) { err(`ARENA_LAYOUTS.${arena} — no cover of its own, so it plays on Deep Space's asteroids`); continue; }
        const hz = (ARENA_HAZARDS || {})[arena];
        const reported = new Set();
        const report = (msg) => { if (!reported.has(msg)) { reported.add(msg); err(msg); } };
        for (const [W, H, where] of WINDOWS) {
            const pieces = layout.map((p, i) => {
                const cx = p.x * W + (p.dx || 0), cy = p.y * H + (p.dy || 0);
                return { i, key: `${p.x},${p.y}`, l: cx - p.w / 2, r: cx + p.w / 2, t: cy - p.h / 2, b: cy + p.h / 2 };
            });
            const spots = (W >= 800 && H >= 480)
                ? [{ x: W * 0.25, y: H / 2, who: "the player's start" }, { x: W * 0.75, y: H / 2, who: "the opponent's start" }]
                : [];
            // The two health panels sit over the top corners of the field (246
            // by 184 on a desktop, measured 8 Nov 2026) and the timer over the
            // top middle. On a small window the panels cover a third of the
            // height, so some cover always goes partly under them; a piece that
            // is mostly hidden on a desktop-sized window is the mistake.
            const hud = W >= 1000 ? [{ l: 0, r: 272, t: 0, b: 190 }, { l: W - 272, r: W, t: 0, b: 190 },
                                     { l: W / 2 - 45, r: W / 2 + 45, t: 0, b: 80 }] : [];
            const hidden = (c) => hud.reduce((sum, b) =>
                sum + Math.max(0, Math.min(c.r, b.r) - Math.max(c.l, b.l)) * Math.max(0, Math.min(c.b, b.b) - Math.max(c.t, b.t)), 0)
                / ((c.r - c.l) * (c.b - c.t));
            for (const c of pieces) {
                const at = `ARENA_LAYOUTS.${arena} piece #${c.i + 1}`;
                if (c.l < 4 || c.t < 4 || c.r > W - 4 || c.b > H - 4) report(`${at} — runs off the field on ${where}`);
                if (hidden(c) > 0.5) report(`${at} — is mostly hidden under a health panel or the timer on ${where}`);
                for (const s of spots) if (inside(s, c, CHAR + 2)) report(`${at} — sits on ${s.who} on ${where}`);
                if (!hz) continue;
                // On a window under 480 tall the long barriers (Naboo's shields
                // are 340 high) reach the top and bottom edges, so the far end of
                // one can brush a piece there. Harmless: a lit barrier shoves
                // fighters clear and blocks the same bolts the piece would.
                if (hz.kind === 'barrier' && H >= 480) {
                    for (const b of hz.rects) {
                        const bx = b.x * W, by = b.y * H;
                        if (hit(c, { l: bx - b.w / 2, r: bx + b.w / 2, t: by - b.h / 2, b: by + b.h / 2 }))
                            report(`${at} — stands on a ${hz.label} line on ${where}`);
                    }
                } else if (hz.kind === 'zone' && hz.damage) {
                    for (const z of hz.circles) if (distToRect(z.x * W, z.y * H, c) < z.r) report(`${at} — stands in the ${hz.label} on ${where}`);
                } else if (hz.kind === 'singularity') {
                    const r = hz.radiusPct * Math.min(W, H);
                    if (distToRect(hz.x * W, hz.y * H, c) < r + CHAR * 2) report(`${at} — crowds the ${hz.label} on ${where}`);
                }
            }
            // Pieces sharing an x and y are one shape (an L or a T) and are meant
            // to touch; separate pieces must not overlap.
            for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) {
                if (pieces[a].key === pieces[b].key) continue;
                if (hit(pieces[a], pieces[b])) report(`ARENA_LAYOUTS.${arena} pieces #${a + 1} and #${b + 1} — overlap on ${where}`);
            }
        }
    }
}

// An oversized arena needs cover placed in fractions (which ARENA_LAYOUTS always
// is) and a sane scale — past about 3x the fighters are specks.
for (const [arena, cfg] of Object.entries(ARENAS)) {
    if (cfg.worldScale == null) continue;
    if (!(cfg.worldScale >= 1)) err(`ARENAS.${arena} — worldScale must be at least 1`);
    if (cfg.worldScale > 3) warn(`ARENAS.${arena} — worldScale ${cfg.worldScale} zooms out far enough that characters become specks`);
}

// An event-only arena (the End Event's Burnt Castle) plays with hazards off by
// design, so it is not one that "plays flat" by accident.
const arenasWithoutHazards = [...arenaKeys].filter(a => !(ARENA_HAZARDS || {})[a] && !(ARENAS[a] && ARENAS[a].eventOnly));
if (arenasWithoutHazards.length) {
    warn(`arenas with no hazard (they play flat): ${arenasWithoutHazards.join(', ')}`);
}

// ── REPORT ─────────────────────────────────────────────────────────────────

const factionCounts = Object.keys(characters)
    .filter(f => Array.isArray(characters[f]))
    .map(f => `${f} ${characters[f].length}`)
    .join(', ');

if (!QUIET) {
    console.log('');
    console.log('Galactic Legends — data validation');
    console.log('──────────────────────────────────');
    console.log(`  characters   ${allChars.length}  (${factionCounts})`);
    console.log(`  weapons      ${Object.keys(WEAPON_LIBRARY).length}`);
    console.log(`  arenas       ${Object.keys(ARENAS).length}`);
    console.log(`  achievements ${Object.keys(achievements).length}`);
    console.log(`  shop items   ${shopItems.length}`);
    console.log(`  unlock flags ${unlockKeys.size}`);
    console.log(`  hazards      ${Object.keys(ARENA_HAZARDS || {}).length} of ${arenaKeys.size} arenas`);
    console.log('');

    /*  ── THE VAULT ──────────────────────────────────────────────────────
     *  What is out of rotation right now, and what puts it back. Vaulted data
     *  is never deleted, so it is invisible in every count above — this is the
     *  only place the totals and the live game are reconciled. The authoritative
     *  list of vaults is THE VAULT — INDEX at the top of game.js; this prints
     *  what those flags are actually set to. */
    const poisonSpitVaulted = readVaultSwitch(src, 'POISON_SPIT_VAULTED');
    const snapIntroVaulted = readVaultSwitch(src, 'SNAP_INTRO_VAULTED');
    const seasonCardVaulted = readVaultSwitch(src, 'SEASON_CARD_VAULTED');
    const doomTrailerVaulted = readVaultSwitch(src, 'DOOM_TRAILER_VAULTED');
    const state = (v) => v === null ? '? (switch not found — renamed?)' : (v ? 'VAULTED' : 'live');

    // Characters carrying a flat `vaulted: true` — out unconditionally, as
    // opposed to `retiredBy`, which retires on an unlock flag.
    const vaultedChars = allChars.filter(e => e.char && e.char.vaulted);
    const vaultedSprites = (SPRITE_CATALOG || []).filter(s => s && s.vaulted);
    const vaultedPatterns = (FORGE_PATTERNS || []).filter(p => p && p.vaulted);
    const vaultedWeapons = Object.keys(WEAPON_LIBRARY || {})
        .filter(k => WEAPON_LIBRARY[k] && WEAPON_LIBRARY[k].vaulted);

    console.log('The vault  (out of rotation, data retained)');
    console.log('──────────────────────────────────');
    const packLoaded = html && html.indexOf('fortnite-pack.js') >= 0;
    console.log(`  Content pack        ${fs.existsSync(packPath) ? (packLoaded ? 'LOADED by index.html' : 'present, NOT loaded') : 'no pack file (fortnite-pack.js is in the project vault)'}`);
    // What the pack plugs into stays in game.js, so the vaulted pack can be
    // dropped back in: with no pack, all of it does nothing (7 Nov list, tidying).
    if (!packLoaded) console.log('                      dormant until a pack is loaded: applyContentPack and the pack season switch, Wrixel and Guardian Customization in Kamino, the Poi Roi / Cluster Coast checks');
    console.log(`  Poison Spit         ${state(poisonSpitVaulted)}  — POISON_SPIT_VAULTED`);
    console.log(`  Snap intro          ${state(snapIntroVaulted)}  — SNAP_INTRO_VAULTED (THANOS code plays it)`);
    console.log(`  Season card         ${state(seasonCardVaulted)}  — SEASON_CARD_VAULTED`);
    console.log(`  Doom Event trailer  ${state(doomTrailerVaulted)}  — DOOM_TRAILER_VAULTED (the tile starts the event)`);
    console.log(`  Characters          ${vaultedChars.length} vaulted outright` +
                (vaultedChars.length ? `  — ${vaultedChars.map(e => e.char.id).join(', ')}` : ''));
    console.log(`  Sprites             ${vaultedSprites.length} of ${(SPRITE_CATALOG || []).length} vaulted` +
                (vaultedSprites.length ? `  — ${vaultedSprites.map(s => s.id).join(', ')}` : ''));
    console.log(`  Weapons             ${vaultedWeapons.length} of ${Object.keys(WEAPON_LIBRARY || {}).length} vaulted` +
                (vaultedWeapons.length ? `  — ${vaultedWeapons.join(', ')}` : ''));
    console.log(`  Forge patterns      ${vaultedPatterns.length} of ${(FORGE_PATTERNS || []).length} vaulted` +
                (vaultedPatterns.length ? `  — ${vaultedPatterns.map(p => p.baseKey).join(', ')}` : ''));

    console.log(`  → in rotation       ${allChars.length - vaultedChars.length} of ${allChars.length} characters` +
                `  (${vaultedChars.length} vaulted)`);
    console.log('');
}

if (errors.length) {
    console.log(`Errors (${errors.length})`);
    errors.forEach(e => console.log('  ✗ ' + e));
    console.log('');
}

if (warnings.length && !QUIET) {
    console.log(`Warnings (${warnings.length})`);
    warnings.forEach(w => console.log('  ! ' + w));
    console.log('');
}

if (!errors.length && !warnings.length) {
    console.log('✓ No issues found.');
} else if (!errors.length) {
    console.log(`✓ No errors. ${warnings.length} warning(s).`);
}

process.exit(errors.length ? 1 : 0);
