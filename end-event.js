/*  THE SEASON 3 END EVENT — CUTSCENES AND THE QTE
 *  ===============================================
 *  The story half of the End Event (game.js, THE SEASON 3 END EVENT, runs the
 *  fights). Thirteen cutscenes and the quick-time ending, drawn in a stage of
 *  their own that covers the game the way Starfight's overlay does. Two of
 *  them came later (2026-11-01): 'aftermath', after the Snap (the Nullifier
 *  takes Cody and Fox, and Rocket keeps a twig of Groot), and 'replant', after
 *  the season cards (he plants it, and Groot comes up again). A last one
 *  came on 2026-11-11: 'goose', after 'replant' (the cat turns up on the
 *  Helicarrier in front of Fury and Captain Marvel, and Fury runs).
 *
 *  A second ending came after that (2026-11-10, game.js, THE BLAST ARROW
 *  ENDING): two more cutscenes, 'holdarrow' and 'arrowsaved', played in place
 *  of 'hold' and 'sacrifice', and the detonation (detonate) in place of the
 *  QTE. Hawkeye puts a blast arrow on the warhead, the player sets it off
 *  once the ship is clear, and Iron Man lives.
 *
 *  Why a file of its own. Like starfight.js: none of this
 *  needs the fighter code, only a way to draw the cast. It reaches the game
 *  only through the bridge game.js hands to init() — music, sounds, the key
 *  bindings and their labels, whether a pad or touch is in use, and each
 *  fighter's SpriteKit description, so the cast is drawn by the game's own
 *  renderer and looks like itself.
 *
 *  The look ("3D-rendered, but not 3D", the master prompt's section 11):
 *  one key light from the upper left. Fighters are painted into a scratch
 *  canvas, shaded across from the light and laid over a copy of their own
 *  silhouette in the rim colour (the sliver left showing is the rim light).
 *  Planets and the Doomship are radial-gradient shaded, with an atmosphere or
 *  hull highlight on the lit side. Space has three parallax star layers, the
 *  far one blurred; the camera pans, pushes in and shakes; glows are drawn
 *  additively (bloom); letterbox bars frame every scene.
 *
 *  The scenes are drawn in a virtual 1600 x 900 frame, scaled to cover the
 *  stage, within limits (resize: VIEW_MAX_ZOOM, VIEW_SIDE_SPARE): a 16:9
 *  stage is exactly the frame, a narrow one shows the whole action band with
 *  taller bars, a short, wide one shows more scenery past the sides (up to
 *  VIEW_SIDE_SPARE, so nothing a scene parks out of shot should sit closer
 *  than that to either side of the frame). Each is a table entry: a duration, a music key, subtitle cues, a
 *  banner or cards, one-shot cues (sounds, shake), and a draw(ctx, t, st).
 *
 *  window.EndEvent:
 *    init(bridge)                    from game.js at boot
 *    play(id, data, onDone)          a cutscene; onDone when it ends or is skipped
 *    qte(onWin)                      the fight for the controls; onWin once won
 *    detonate(onWin)                 the blast arrow ending's detonation; onWin once set off clear
 *    back(source)                    pad B or Back: skips a cutscene, never the QTE or the detonation
 *    stop()                          take the stage down (leaving the event)
 *    drawDoomship(ctx, x, y, scale, angle, t, opts)   for the parked ship in fights
 *    status()                        what is playing, for the tests
 *    seek(sec, hold)                 jump a cutscene ahead (and hold it), for the tests
 *
 *  Load order: index.html loads this after game.js, which runs inside
 *  DOMContentLoaded, so window.EndEvent exists when game.js calls init().
 */
window.EndEvent = (function () {
    'use strict';

    const VW = 1600, VH = 900;
    const TAU = Math.PI * 2;
    // How far past "fit" the view may zoom to cover a stage that is not 16:9.
    // Plain cover cut too much off a pane of another shape: a short, wide one
    // lost the bottom of the frame, where the cast stands (y 700 to 830), and a
    // narrow one lost the sides, where Doom and the portals are. At 1.2 at most
    // a twelfth of the frame goes off each edge; the rest of the gap is the
    // letterbox's (narrow) or more of the scenery past the frame (wide).
    const VIEW_MAX_ZOOM = 1.2;
    // A wide pane shows at most this much past either side of the frame: every
    // place's scenery is painted at least that far out.
    const VIEW_SIDE_SPARE = 300;
    // The letterbox covers this much of the frame, top and bottom (10.5%).
    const BAR_FRAME = 94.5;
    // The key light, from the upper left (normalised).
    const LIGHT = { x: -0.62, y: -0.78 };
    // The fighters stand a size up from the arena in every shot, so a wide
    // establishing frame still reads as people, not markers.
    const CAST_SCALE = 1.3;
    // The meter's length in steps (sixths). It starts in the middle, three
    // steps from either end.
    const QTE_SIXTHS = 6;
    const QTE_WINDOW_START = 1.5;    // s, the first prompt
    const QTE_WINDOW_END = 0.8;      // s, from the ninth prompt on
    const QTE_ACTIONS = ['up', 'left', 'down', 'right', 'fire', 'dodge', 'interact'];
    const QTE_ACTION_NAMES = { up: 'UP', left: 'LEFT', down: 'DOWN', right: 'RIGHT', fire: 'ATTACK', dodge: 'DODGE', interact: 'INTERACT' };
    const MOVE_ARROWS = { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight' };
    // Standard-mapping pad buttons: A fires, B dodges, Y interacts, the D-pad moves.
    const PAD_BUTTONS = { fire: 0, dodge: 1, interact: 3, up: 12, down: 13, left: 14, right: 15 };
    const PAD_FACES = { fire: 'A', dodge: 'B', interact: 'Y', up: '▲', down: '▼', left: '◀', right: '▶' };
    const PAD_COLORS = { fire: '#5bd25b', dodge: '#ff5a4f', interact: '#f2c230', up: '#d9dde3', down: '#d9dde3', left: '#d9dde3', right: '#d9dde3' };
    const PAD_BACK = 8;

    let B = null;

    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const lerp = (a, b, t) => a + (b - a) * t;
    const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
    const ease = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
    const easeOut = t => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
    const easeIn = t => { t = clamp(t, 0, 1); return t * t * t; };
    function rng(seed) {
        let s = seed >>> 0;
        return () => {
            s = (s + 0x6D2B79F5) >>> 0;
            let r = Math.imul(s ^ (s >>> 15), 1 | s);
            r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
            return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
    }
    const perfLow = () => !!(B && B.perf && B.perf() === 'low');
    const reduced = () => !!(B && B.reducedMotion && B.reducedMotion());
    const icon = (name) => (B && B.uiIcon ? B.uiIcon(name) : '');

    const S = {
        mounted: false, open: false,
        root: null, canvas: null, ctx: null, W: 0, H: 0, dpr: 1,
        view: { s: 1, ox: 0, oy: 0 },
        subs: null, subWho: null, subText: null, banner: null, card: null, skip: null,
        qteEl: null, knob: null, prompt: null, promptKey: null, promptLabel: null, promptRing: null, touchBtn: null,
        mode: null,            // 'scene' | 'qte' | 'det' | null
        scene: null,           // the cutscene playing
        qte: null,             // the QTE's state
        det: null,             // the detonation's state (the blast arrow ending)
        detEl: null, detMeter: null, detKnob: null, detPrompt: null, detKey: null, detBtn: null,
        raf: 0, lastTs: 0, now: 0,
        shakeAmp: 0, shakeX: 0, shakeY: 0,
        // What each of the subtitle, banner and card shows, its fade timer and
        // when it last went out (showUi).
        ui: { sub: { shown: null, timer: 0, offAt: 0 }, banner: { shown: null, timer: 0, offAt: 0 }, card: { shown: null, timer: 0, offAt: 0 } },
        padPrev: {}, stickPrev: '',
        ac: null
    };

    function init(bridge) {
        B = bridge || null;
    }

    // ── THE STAGE ────────────────────────────────────────────────
    // One overlay in .game-container, built the first time anything plays.
    // Its two buttons carry nav-skip so the pad's menu navigation in game.js
    // never focuses or presses them: pad Back and B skip through back().
    function mount() {
        if (S.mounted) return true;
        const host = document.querySelector('.game-container') || document.body;
        const o = document.createElement('div');
        o.id = 'endEventStage';
        o.className = 'ee-stage';
        o.setAttribute('aria-hidden', 'true');
        o.innerHTML = `
            <canvas class="ee-canvas"></canvas>
            <div class="ee-subs" aria-live="polite"><span class="ee-sub-who"></span><span class="ee-sub-text"></span></div>
            <div class="ee-banner"><div class="ee-banner-title"></div><div class="ee-banner-text"></div></div>
            <div class="ee-card"><div class="ee-card-eyebrow"></div><div class="ee-card-title"></div><div class="ee-card-text"></div></div>
            <div class="ee-qte">
                <div class="ee-meter">
                    <span class="ee-meter-end ee-meter-iron">IRON MAN</span>
                    <div class="ee-meter-track"><div class="ee-meter-fill"></div><div class="ee-meter-ticks"></div><div class="ee-meter-knob"></div></div>
                    <span class="ee-meter-end ee-meter-doom">DOOM</span>
                </div>
                <div class="ee-prompt">
                    <div class="ee-prompt-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ee-ring-bg" cx="50" cy="50" r="44"></circle><circle class="ee-ring-fg" cx="50" cy="50" r="44"></circle></svg><div class="ee-prompt-key"></div></div>
                    <div class="ee-prompt-label"></div>
                </div>
                <button type="button" class="ee-touch-btn nav-skip" tabindex="-1"></button>
            </div>
            <div class="ee-det">
                <div class="ee-det-meter">
                    <span class="ee-det-end ee-det-close">TOO CLOSE</span>
                    <div class="ee-det-track"><div class="ee-det-safe"></div><div class="ee-det-knob"></div></div>
                    <span class="ee-det-end ee-det-clear">CLEAR</span>
                </div>
                <div class="ee-det-prompt"><div class="ee-det-key"></div><div class="ee-det-label">SET IT OFF</div></div>
                <button type="button" class="ee-det-btn nav-skip" tabindex="-1">SET IT OFF</button>
            </div>
            <button type="button" class="ee-skip nav-skip" tabindex="-1">Skip ${icon('play_arrow')}</button>`;
        host.appendChild(o);
        S.root = o;
        S.canvas = o.querySelector('.ee-canvas');
        S.ctx = S.canvas.getContext('2d');
        S.subs = o.querySelector('.ee-subs');
        S.subWho = o.querySelector('.ee-sub-who');
        S.subText = o.querySelector('.ee-sub-text');
        S.banner = o.querySelector('.ee-banner');
        S.card = o.querySelector('.ee-card');
        S.skip = o.querySelector('.ee-skip');
        S.qteEl = o.querySelector('.ee-qte');
        S.knob = o.querySelector('.ee-meter-knob');
        S.fill = o.querySelector('.ee-meter-fill');
        S.prompt = o.querySelector('.ee-prompt');
        S.promptKey = o.querySelector('.ee-prompt-key');
        S.promptLabel = o.querySelector('.ee-prompt-label');
        S.promptRing = o.querySelector('.ee-ring-fg');
        S.touchBtn = o.querySelector('.ee-touch-btn');
        S.detEl = o.querySelector('.ee-det');
        S.detMeter = o.querySelector('.ee-det-meter');
        S.detKnob = o.querySelector('.ee-det-knob');
        S.detPrompt = o.querySelector('.ee-det-prompt');
        S.detKey = o.querySelector('.ee-det-key');
        S.detBtn = o.querySelector('.ee-det-btn');
        // The green part of the bar starts where the ship is clear.
        o.querySelector('.ee-det-safe').style.left = (DET_SAFE / DET_FAR * 100) + '%';
        S.detBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); detInput(); });
        const ticks = o.querySelector('.ee-meter-ticks');
        for (let i = 1; i < QTE_SIXTHS; i++) {
            const tk = document.createElement('i');
            tk.style.left = (i / QTE_SIXTHS * 100) + '%';
            ticks.appendChild(tk);
        }
        S.skip.addEventListener('click', (e) => { e.preventDefault(); skip(); });
        S.touchBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); qteInput('touch'); });
        S.canvas.addEventListener('mousedown', (e) => {
            if (S.mode === 'qte' && e.button === 0 && qteMode() === 'keys') qteInput('fire');
        });
        // Capture, so a cutscene's Esc never reaches the game's own handler
        // (which would read it as "back out of the pick screen").
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', () => { if (S.open) resize(); });
        S.mounted = true;
        return true;
    }

    function resize() {
        if (!S.canvas) return;
        const r = S.root.getBoundingClientRect();
        const cap = perfLow() ? 1 : 1.5;
        S.dpr = Math.min(cap, window.devicePixelRatio || 1);
        S.W = Math.max(1, Math.round(r.width));
        S.H = Math.max(1, Math.round(r.height));
        S.canvas.width = Math.round(S.W * S.dpr);
        S.canvas.height = Math.round(S.H * S.dpr);
        // Cover, within limits (VIEW_MAX_ZOOM): a 16:9 stage is exactly the
        // frame, any other shape gives up a little of the frame and makes up
        // the rest with bars or with scenery.
        const sFit = Math.min(S.W / VW, S.H / VH), sCover = Math.max(S.W / VW, S.H / VH);
        const s = Math.max(Math.min(sCover, sFit * VIEW_MAX_ZOOM), Math.min(sCover, S.W / (VW + VIEW_SIDE_SPARE * 2)));
        S.view = { s, ox: (S.W - VW * s) / 2, oy: (S.H - VH * s) / 2 };
        // The bars cover the frame's own top and bottom tenth wherever that is
        // on screen (taller on a narrow stage, which shows the whole frame
        // with room to spare), and never less than 7% of the stage, so on a
        // short, wide one a subtitle and its speaker still sit on black, and
        // Skip has black behind it. (At 5.5% the line ran up over the feet
        // of the front row.)
        S.bar = Math.max(S.H * 0.07, S.view.oy + BAR_FRAME * s);
        // The subtitles and the banner place themselves by the bars.
        S.root.style.setProperty('--ee-bar', Math.round(S.bar) + 'px');
        // On a bar too slim for the speaker's name over a line of text (a
        // short, wide stage), the name goes in front of the line instead
        // (styles.css, .is-slim), so a one-line subtitle still sits on black.
        // Stacked, the name stood over the feet of the front row.
        const fs = parseFloat(getComputedStyle(S.subs).fontSize) || 16;
        S.root.classList.toggle('is-slim', S.bar < fs * 2.4 + 12);
    }

    function openStage() {
        mount();
        // The bars slide in from here (letterbox), once per opening.
        if (!S.open) S.openedAt = performance.now();
        S.root.classList.add('is-open');
        S.root.setAttribute('aria-hidden', 'false');
        S.open = true;
        resize();
        try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
        if (!S.raf) { S.lastTs = 0; S.raf = requestAnimationFrame(frame); }
    }

    function closeStage() {
        if (!S.mounted) return;
        S.root.classList.remove('is-open', 'is-qte', 'is-det', 'is-cards');
        S.root.setAttribute('aria-hidden', 'true');
        S.open = false;
        S.mode = null;
        S.scene = null;
        S.qte = null;
        S.det = null;
        setSub(null); setBanner(null); setCard(null);
        if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    }

    // ── SUBTITLES, THE BANNER AND THE CARDS ──────────────────────
    /** Each of the three changes by going out and coming back in, never by
     *  swapping the words under the reader's eye: the old one fades (UI_OUT
     *  ms, which must match each one's CSS fade-out in styles.css: .ee-subs
     *  0.14s, .ee-banner 0.25s, .ee-card 0.3s) and only then do the new
     *  words go up. One that starts while the last is still fading waits for
     *  it too, so two lines a tenth of a second apart (or the end scene's
     *  cards, a fifth) no longer flash the new words in at half strength. */
    const UI_OUT = { sub: 140, banner: 250, card: 300 };
    function showUi(key, el, item, fill) {
        const u = S.ui[key];
        if (u.shown === item) return;
        const was = u.shown;
        u.shown = item;
        if (!el) return;
        clearTimeout(u.timer);
        const now = performance.now();
        if (was) u.offAt = now;
        el.classList.remove('is-on');
        if (!item) return;
        const go = () => { if (u.shown !== item) return; fill(item); el.classList.add('is-on'); };
        const wait = UI_OUT[key] - (now - u.offAt);
        if (wait < 16) go(); else u.timer = setTimeout(go, wait);
    }
    function setSub(cue) {
        showUi('sub', S.subs, cue, (c) => {
            S.subWho.textContent = c[2] ? c[2] : '';
            S.subWho.style.display = c[2] ? '' : 'none';
            S.subText.textContent = c[3];
            S.subs.classList.toggle('is-narration', !c[2]);
        });
    }
    function setBanner(b) {
        showUi('banner', S.banner, b, (x) => {
            S.banner.querySelector('.ee-banner-title').textContent = x.title;
            S.banner.querySelector('.ee-banner-text').textContent = x.text;
            S.banner.style.setProperty('--ee-accent', x.color || '#9dff6a');
            // A banner can ask for the left of the frame ('left'), as a card
            // asks for its place: the Snap's and the aftermath's would
            // otherwise sit on the parked Doomship. A new place is taken at
            // once, while the banner is still out (the last one has faded):
            // left to the transition, which eases the centring transform too,
            // the Snap's slid in from off the left edge after the escape's,
            // and a centred one slid half its width back across the sky.
            const place = x.place || '';
            if (S.banner.dataset.place !== place) {
                S.banner.style.transition = 'none';
                S.banner.dataset.place = place;
                void S.banner.offsetWidth;
                S.banner.style.transition = '';
            }
            fitBanner();
        });
    }
    /** Shrinks the banner to its lines. CSS sizes a box as wide as its words
     *  to the longest line it could hold (so a long banner took the whole
     *  640px cap) before text-wrap: balance evens the lines out, which left
     *  a third of the box empty, over the parked Doomship in the Snap. So
     *  the words are laid out once at the cap, the widest balanced line is
     *  measured, and the text is held to that. It is set in em, so it scales
     *  with the font (which follows the stage's width) and the lines stay
     *  the same on a resize; max-width: 100% in the CSS lets them wrap again
     *  if the stage gets too narrow for them. */
    function fitBanner() {
        const el = S.banner.querySelector('.ee-banner-text');
        el.style.width = '';
        const range = document.createRange();
        range.selectNodeContents(el);
        let w = 0;
        for (const r of range.getClientRects()) w = Math.max(w, r.width);
        const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
        if (w > 0) el.style.width = ((Math.ceil(w) + 1) / fs).toFixed(3) + 'em';
    }
    /** A card's place: `place` if it gives one ('top', 'middle' or 'low'),
     *  otherwise the middle for a scene that is only cards (the end) or the
     *  QTE's, and the top for a card over a scene with people in it (the
     *  replant's), where the middle of the frame is the action itself and
     *  the top is wall or sky. */
    function setCard(c) {
        showUi('card', S.card, c, (x) => {
            const place = x.place || (S.scene && S.scene.subs && S.scene.subs.length ? 'top' : 'middle');
            S.card.dataset.place = place;
            S.card.querySelector('.ee-card-eyebrow').textContent = x.eyebrow || '';
            // A title of two sentences gets a line each, so it never wraps
            // as "...is over. The / Ghostbusters...".
            const title = S.card.querySelector('.ee-card-title');
            title.replaceChildren();
            // (The space stays in the text, so the title still reads as one.)
            const parts = String(x.title || '').split(/(?<=[.!?])\s+(?=[A-Z])/);
            parts.forEach((part, i) => {
                const line = document.createElement('span');
                line.textContent = i < parts.length - 1 ? part + ' ' : part;
                title.appendChild(line);
            });
            S.card.querySelector('.ee-card-text').textContent = x.text || '';
            S.card.style.setProperty('--ee-accent', x.color || '#9dff6a');
        });
    }

    // ── PLAYING A CUTSCENE ───────────────────────────────────────
    function play(id, data, onDone) {
        const def = SCENES[id];
        if (!def) { if (onDone) onDone(); return; }
        openStage();
        S.root.classList.remove('is-qte', 'is-det');
        S.root.classList.toggle('is-cards', !!def.cards);
        S.mode = 'scene';
        S.qte = null;
        S.det = null;
        warm();
        S.scene = { id, def, data: data || null, onDone: onDone || null, t: 0, fired: new Set(), st: null };
        S.scene.st = def.setup ? def.setup(S.scene.data) : {};
        // A scene's lines can depend on the run (the Snap names who went), so
        // they are resolved once here, not every frame.
        const resolve = (v) => typeof v === 'function' ? v(S.scene.data) : (v || []);
        S.scene.subs = resolve(def.subs);
        S.scene.banners = resolve(def.banners);
        S.scene.cards = resolve(def.cards);
        S.shakeAmp = 0;
        setSub(null); setBanner(null); setCard(null);
        if (def.music && B && B.music) B.music(def.music);
    }

    /** The painted sheets every space shot needs, made before the first
     *  frame rather than during it: two planets and the sky take a moment on
     *  a slow machine, and they are made once. */
    function warm() {
        if (S.warm) return;
        S.warm = true;
        try { planetTexture('e666'); planetTexture('e616'); nebula(); [0, 1, 2].forEach(starLayer); } catch (err) { console.warn(err); }
    }

    function skip() {
        if (S.mode !== 'scene' || !S.scene) return;
        finishScene();
    }

    function finishScene() {
        const sc = S.scene;
        if (!sc) return;
        S.scene = null;
        S.mode = null;
        setSub(null); setBanner(null); setCard(null);
        // Nothing else is shown until the caller decides: the next cutscene
        // keeps the stage up, a fight or a card takes it down.
        const done = sc.onDone;
        if (done) done();
        if (!S.mode) closeStage();
    }

    function back(source) {
        if (S.mode === 'scene') skip();
    }

    function stop() {
        closeStage();
    }

    function onKey(e) {
        if (!S.open) return;
        const key = B && B.normalizeKey ? B.normalizeKey(e) : e.key;
        if (key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            // One skip per press: a held Esc auto-repeats and used to run
            // through several scenes, the ending included.
            if (S.mode === 'scene' && !e.repeat) skip();
            return;
        }
        // The detonation reads one key, the player's Interact. Every other key
        // is left alone: there is no wrong answer in it, only too soon.
        if (S.mode === 'det') {
            const kbd = B && B.keyBindings ? B.keyBindings() : {};
            if (key === kbd.interact) {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) detInput();
            } else if (key === ' ' || /^Arrow/.test(key || '')) e.preventDefault();
            return;
        }
        if (S.mode !== 'qte') return;
        if (e.repeat) { e.preventDefault(); return; }
        const kb = B && B.keyBindings ? B.keyBindings() : {};
        let action = null;
        for (const a of QTE_ACTIONS) {
            if (key === kb[a] || (MOVE_ARROWS[a] && key === MOVE_ARROWS[a])) { action = a; break; }
        }
        if (action || key === ' ' || /^Arrow/.test(key || '')) e.preventDefault();
        if (action) qteInput(action);
        else if (key && key.length <= 6 && !/^(Shift|Control|Alt|Meta|Tab|CapsLock)$/.test(key)) qteInput('wrong');
    }

    // ── THE FRAME ────────────────────────────────────────────────
    function frame(ts) {
        S.raf = requestAnimationFrame(frame);
        if (!S.open) return;
        const dt = S.lastTs ? clamp((ts - S.lastTs) / 1000, 0, 0.05) : 1 / 60;
        S.lastTs = ts;
        S.now = performance.now();
        S.castsLast = S.casts || 0;
        S.casts = 0;
        S.flashCover = 0;
        pollPad();
        if (S.root.clientWidth !== S.W || S.root.clientHeight !== S.H) resize();

        // Shake decays on its own; a cue sets the amplitude.
        if (S.shakeAmp > 0.05 && !reduced()) {
            S.shakeX = (Math.random() - 0.5) * S.shakeAmp;
            S.shakeY = (Math.random() - 0.5) * S.shakeAmp;
            S.shakeAmp *= Math.pow(0.04, dt);
        } else { S.shakeAmp = 0; S.shakeX = 0; S.shakeY = 0; }

        const ctx = S.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, S.canvas.width, S.canvas.height);
        const v = S.view, k = S.dpr;
        ctx.setTransform(k * v.s, 0, 0, k * v.s, k * v.ox, k * v.oy);

        if (S.mode === 'scene' && S.scene) {
            const sc = S.scene;
            // Scene time is frame time, capped per frame (dt), so a hitch slows
            // the scene down rather than jumping past a line of it.
            sc.t = sc.hold != null ? sc.hold : sc.t + dt;
            const def = sc.def;
            (def.cues || []).forEach((c, i) => {
                if (sc.t >= c[0] && !sc.fired.has(i)) { sc.fired.add(i); try { c[1](sc.st, sc.data); } catch (err) { console.warn(err); } }
            });
            try { def.draw(ctx, sc.t, sc.st, dt, sc.data); } catch (err) { console.warn('Doom Event scene', sc.id, err); }
            ctx.setTransform(k, 0, 0, k, 0, 0);
            letterbox(ctx);
            let cue = null;
            for (const s of sc.subs) if (sc.t >= s[0] && sc.t < s[1]) { cue = s; break; }
            setSub(cue);
            let ban = null;
            for (const b of sc.banners) if (sc.t >= b.at && sc.t < b.until) { ban = b; break; }
            setBanner(ban);
            let card = null;
            for (const c of sc.cards) if (sc.t >= c.at && sc.t < c.until) { card = c; break; }
            setCard(card);
            if (sc.t >= def.dur) finishScene();
        } else if (S.mode === 'qte' && S.qte) {
            updateQte(dt);
            // A win ends the QTE inside updateQte (S.qte goes to null and the
            // next scene starts), so there is nothing left to draw this frame.
            // Drawing anyway threw "reading 't'" once at the end of every win.
            if (S.qte) {
                try { drawQte(ctx, dt); } catch (err) { console.warn('Doom Event QTE', err); }
            }
            ctx.setTransform(k, 0, 0, k, 0, 0);
            letterbox(ctx);
        } else if (S.mode === 'det' && S.det) {
            updateDet(dt);
            // Set off clear, it ends inside updateDet, as a QTE win does.
            if (S.det) {
                try { drawDet(ctx, dt); } catch (err) { console.warn('Doom Event detonation', err); }
            }
            ctx.setTransform(k, 0, 0, k, 0, 0);
            letterbox(ctx);
        }
    }

    /** The bars come in over the first half second the stage is up, and stay
     *  up from one cutscene to the next (they used to start again from
     *  nothing with every scene, so they slid in again behind each fade).
     *  Drawn in screen space, so they frame the stage whatever its shape;
     *  S.bar is resize()'s. */
    function letterbox(ctx) {
        const h = S.bar * easeOut((S.now - S.openedAt) / 500);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, S.W, h);
        ctx.fillRect(0, S.H - h, S.W, h);
        // A soft vignette, the lens.
        const g = ctx.createRadialGradient(S.W / 2, S.H / 2, Math.min(S.W, S.H) * 0.35, S.W / 2, S.H / 2, Math.max(S.W, S.H) * 0.75);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.55)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S.W, S.H);
    }

    function shake(amp) { if (!reduced()) S.shakeAmp = Math.max(S.shakeAmp, amp); }
    function snd(name, gap, rate) { if (B && B.playSound) B.playSound(name, gap == null ? 60 : gap, rate || 1); }

    /** A synthesised boom: noise through a closing low-pass. The game has no
     *  explosion sample, and this one is at the SFX volume like the rest. */
    function boomSound(big) {
        const vol = B && B.sfxVolume ? B.sfxVolume() : 0.8;
        if (!vol) return;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            S.ac = S.ac || new AC();
            const ac = S.ac;
            if (ac.state === 'suspended') ac.resume();
            const dur = big ? 3.4 : 1.5;
            const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) {
                const k = i / d.length;
                d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, big ? 2.2 : 3.2);
            }
            const src = ac.createBufferSource();
            src.buffer = buf;
            const lp = ac.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(big ? 1100 : 1500, ac.currentTime);
            lp.frequency.exponentialRampToValueAtTime(50, ac.currentTime + dur);
            const g = ac.createGain();
            g.gain.value = vol * (big ? 0.95 : 0.6);
            src.connect(lp); lp.connect(g); g.connect(ac.destination);
            src.start();
        } catch (e) {}
    }

    // ── THE PAD ──────────────────────────────────────────────────
    // Read here as well as in game.js: the QTE needs the face buttons and the
    // D-pad as answers, and a cutscene needs Back. game.js's menu navigation
    // sends B through back() on its own.
    function pollPad() {
        let pad = null;
        try {
            const pads = navigator.getGamepads ? navigator.getGamepads() : [];
            for (const p of pads) if (p && p.connected) { pad = p; break; }
        } catch (e) { pad = null; }
        if (!pad) { S.padPrev = {}; S.stickPrev = ''; return; }
        const down = i => !!(pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));
        const fresh = i => { const d = down(i); const was = !!S.padPrev[i]; S.padPrev[i] = d; return d && !was; };
        const back = fresh(PAD_BACK);
        if (back && S.mode === 'scene') skip();
        const pressed = {};
        for (const a of Object.keys(PAD_BUTTONS)) pressed[a] = fresh(PAD_BUTTONS[a]);
        // The left stick, flicked, counts as the D-pad.
        const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
        let dir = '';
        if (Math.abs(ax) > 0.7 || Math.abs(ay) > 0.7) dir = Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? 'left' : 'right') : (ay < 0 ? 'up' : 'down');
        if (dir && dir !== S.stickPrev) pressed[dir] = true;
        S.stickPrev = dir;
        if (S.mode === 'det') { if (pressed.interact) detInput(); return; }
        if (S.mode !== 'qte') return;
        for (const a of QTE_ACTIONS) if (pressed[a]) { qteInput(a); return; }
        // Any other face or shoulder button is a wrong answer, as a wrong key is.
        for (const i of [2, 4, 5, 6, 7]) if (fresh(i)) { qteInput('wrong'); return; }
    }

    // ── THE QTE: IRON MAN AGAINST DOOM FOR THE CONTROLS ──────────
    //  A meter in sixths with Iron Man's end on the left and Doom's on the
    //  right, starting in the middle. One prompt at a time: the right answer in
    //  time pushes it a sixth toward Iron Man; a wrong one, or none, a sixth
    //  toward Doom. The window starts at 1.5 s and closes to 0.8 s by the
    //  ninth prompt. Iron Man's end wins (onWin, and the sacrifice plays).
    //  Doom's end plays the fall and the Mission Failed card, then the QTE
    //  starts again from the middle. It cannot be skipped.
    //
    //  The player has never seen it before, so it teaches itself: Doom says
    //  what is at stake, a caption says what to press before the first prompt
    //  shows, and a second one says what the bar is for once they have seen
    //  it move. The ring's label answers every press (got it, wrong key, too
    //  slow). The bar, the yoke and the two of them all move the same way: a
    //  tug of war, the controls hauled toward whoever is winning.
    const QTE_INTRO = 4.6;           // s before the first prompt, the first time
    const QTE_INTRO_AGAIN = 2.4;     // after a Mission Failed: they know Doom's line
    const QTE_GOAL_FOR = 3.4;        // s the "what the bar is for" caption stays
    const QTE_KNOCK = 0.75;          // s of the fall still in the cockpit: Doom throws him out
    function qte(onWin) {
        openStage();
        S.root.classList.add('is-qte');
        S.root.classList.remove('is-cards', 'is-det');
        S.mode = 'qte';
        S.scene = null;
        S.det = null;
        S.qte = newQte(onWin, 0);
        setBanner(null); setCard(null); setSub(null);
        if (B && B.music) B.music('doom');
        paintMeter();
    }
    function newQte(onWin, fails) {
        const q = {
            onWin, fails,
            pos: QTE_SIXTHS / 2, idx: 0,
            // pos, eased, for the picture: the two of them slide to a new
            // place rather than jumping there.
            view: QTE_SIXTHS / 2,
            state: 'intro', t: 0, stateAt: 0,
            prompt: null, last: null, flash: null,
            fx: [], wrestle: 0, outcome: null,
            firstAt: null          // when the first prompt was answered (or ran out)
        };
        if (S.qteEl) { S.qteEl.dataset.state = 'intro'; S.qteEl.classList.remove('is-out'); }
        return q;
    }
    function qteMode() {
        if (B && B.padInUse && B.padInUse()) return 'pad';
        if (B && B.touch && B.touch()) return 'touch';
        return 'keys';
    }
    function qteWindow(idx) {
        return lerp(QTE_WINDOW_START, QTE_WINDOW_END, clamp(idx / 8, 0, 1));
    }
    // The state also goes on the overlay, so the CSS can take the meter down
    // for the fall and the Mission Failed card (it read as a score there).
    function qteState(q, state) { q.state = state; q.stateAt = q.t; if (S.qteEl) S.qteEl.dataset.state = state; }
    function newPrompt(q) {
        const mode = qteMode();
        let action;
        do { action = QTE_ACTIONS[Math.floor(Math.random() * QTE_ACTIONS.length)]; } while (action === q.last && QTE_ACTIONS.length > 1);
        q.last = action;
        const win = qteWindow(q.idx);
        q.prompt = { action, mode, window: win, at: q.t, until: q.t + win };
        qteState(q, 'prompt');
        // The label: the player's own key (keyLabel goes through keyFaces, so
        // it reads right on any layout), the pad's face button, or one big
        // button to tap.
        const kb = B && B.keyBindings ? B.keyBindings() : {};
        let face, color = '#ffffff';
        if (mode === 'pad') { face = PAD_FACES[action]; color = PAD_COLORS[action]; }
        else if (mode === 'touch') face = '';
        else face = B && B.keyLabel ? B.keyLabel(kb[action]) : String(kb[action] || action);
        S.prompt.dataset.mode = mode;
        S.promptKey.textContent = face;
        S.promptKey.style.setProperty('--ee-key', color);
        S.promptKey.classList.toggle('is-long', String(face).length > 2);
        S.promptLabel.textContent = QTE_ACTION_NAMES[action];
        // The ring starts full every time, not where the last one stopped.
        if (S.promptRing) S.promptRing.style.strokeDashoffset = '0';
        S.prompt.classList.add('is-on');
        S.prompt.classList.remove('is-good', 'is-bad');
        if (mode === 'touch') {
            const left = (18 + Math.random() * 64) + '%', top = (34 + Math.random() * 30) + '%';
            S.touchBtn.textContent = QTE_ACTION_NAMES[action];
            S.touchBtn.style.left = left;
            S.touchBtn.style.top = top;
            S.touchBtn.classList.add('is-on');
            // The answer (GOT IT! or TOO SLOW!) shows where the button was,
            // where the player is looking. The ring itself stays hidden.
            S.prompt.style.left = left;
            S.prompt.style.top = top;
        } else {
            S.touchBtn.classList.remove('is-on');
            S.prompt.style.left = S.prompt.style.top = '';
        }
    }
    function qteInput(answer) {
        const q = S.qte;
        if (S.mode !== 'qte' || !q || q.state !== 'prompt' || !q.prompt) return;
        const right = answer === q.prompt.action || (answer === 'touch' && q.prompt.mode === 'touch');
        resolvePrompt(q, right, right ? 'right' : 'wrong');
    }
    /** why: 'right', 'wrong' (another key) or 'time' (none in time). */
    function resolvePrompt(q, right, why) {
        const mode = q.prompt ? q.prompt.mode : qteMode();
        q.pos = clamp(q.pos + (right ? 1 : -1), 0, QTE_SIXTHS);
        q.idx++;
        if (q.firstAt == null) q.firstAt = q.t;
        q.flash = { good: right, at: q.t };
        // A jolt the way the struggle just went: +1 toward Iron Man.
        q.wrestle = right ? 1 : -1;
        S.prompt.classList.add(right ? 'is-good' : 'is-bad');
        // The ring answers the press in words, so a miss is never a mystery.
        S.promptLabel.textContent = right ? 'GOT IT!' : why === 'time' ? 'TOO SLOW!' : mode === 'pad' ? 'WRONG BUTTON!' : 'WRONG KEY!';
        S.touchBtn.classList.remove('is-on');
        snd(right ? 'punch' : 'bluntHit', 40);
        if (!right) shake(10);
        paintMeter(right ? 'good' : 'bad');
        q.prompt = null;
        if (q.pos >= QTE_SIXTHS) { qteState(q, 'won'); S.prompt.classList.remove('is-on'); snd('repulsorShoot', 100, 0.8); }
        else if (q.pos <= 0) { qteState(q, 'fall'); S.prompt.classList.remove('is-on'); q.fallFx = []; q.fallAt = q.t; snd('punch', 60, 0.7); shake(18); }
        else qteState(q, 'gap');
    }
    /** The bar. The knob is where the struggle stands (pos sixths from Doom's
     *  end, so it travels toward IRON MAN as he wins). The fill is the lead,
     *  from the middle out to the knob, in the colour of whoever has it: a fill
     *  from one end read backwards, Iron Man's gold shrinking as he won.
     *  `hit` ('good' or 'bad') flashes it as it moves. `at`, if given, paints
     *  that position instead of q.pos (the fall puts the bar back in the
     *  middle while it is hidden). */
    function paintMeter(hit, at) {
        const q = S.qte;
        if (!q || !S.knob) return;
        const p = at == null ? q.pos : at;
        const pct = (1 - p / QTE_SIXTHS) * 100;
        S.knob.style.left = pct + '%';
        S.fill.style.left = Math.min(50, pct) + '%';
        S.fill.style.width = Math.abs(pct - 50) + '%';
        const meter = S.knob.closest('.ee-meter');
        if (!meter) return;
        meter.classList.toggle('is-iron', p > QTE_SIXTHS / 2);
        meter.classList.toggle('is-doom', p < QTE_SIXTHS / 2);
        meter.classList.remove('is-hit-good', 'is-hit-bad');
        if (hit) { void meter.offsetWidth; meter.classList.add('is-hit-' + hit); }
    }
    /** What the subtitle bar says, by state: Doom's line, then the two
     *  how-to captions (no speaker, like the scenes' own captions), the win
     *  and the fall. */
    function qteSub(q, since) {
        // Off a little before the picture goes black (1.45 to 1.8 s), so the
        // line goes with it.
        if (q.state === 'won') return since < 1.55 ? QTE_LINES.won : null;
        if (q.state === 'fall') return since >= 0.3 && since < 3.0 ? QTE_LINES.fall : null;
        if (q.state === 'failed') return null;
        const first = !q.fails;
        if (q.state === 'intro' && first && since < 2.7) return since >= 0.3 ? QTE_LINES.intro : null;
        // What to press: up from the end of Doom's line until the first prompt
        // has been answered (or missed) and a beat after.
        if (q.firstAt == null || q.t < q.firstAt + 0.4) {
            if (q.state === 'intro' && since < (first ? 2.8 : 0.3)) return null;
            const mode = q.prompt ? q.prompt.mode : qteMode();
            return mode === 'pad' ? QTE_LINES.howPad : mode === 'touch' ? QTE_LINES.howTouch : QTE_LINES.howKeys;
        }
        // Then what the bar is for, now they have seen it move.
        if (q.t < q.firstAt + 0.4 + QTE_GOAL_FOR) return QTE_LINES.goal;
        return null;
    }
    function updateQte(dt) {
        const q = S.qte;
        q.t += dt;
        q.wrestle *= Math.pow(0.02, dt);
        q.view += (q.pos - q.view) * (1 - Math.pow(0.0004, dt));
        const since = q.t - q.stateAt;
        if (q.state !== 'failed') setSub(qteSub(q, since));
        if (q.state === 'intro') {
            if (since >= (q.fails ? QTE_INTRO_AGAIN : QTE_INTRO)) newPrompt(q);
        } else if (q.state === 'prompt') {
            const p = q.prompt;
            const left = clamp((p.until - q.t) / p.window, 0, 1);
            if (S.promptRing) S.promptRing.style.strokeDashoffset = String(276.5 * (1 - left));
            if (q.t >= p.until) resolvePrompt(q, false, 'time');
        } else if (q.state === 'gap') {
            // Long enough to read the ring's answer.
            if (since >= 0.42) newPrompt(q);
        } else if (q.state === 'won') {
            // The bar goes out with the picture (drawQte fades to black from
            // 1.45 to 1.8 s), on the QTE's own clock so the two stay together
            // even when the frame rate drops.
            if (since >= 1.45 && S.qteEl) S.qteEl.classList.add('is-out');
            if (since >= 1.8) {
                setSub(null);
                const win = q.onWin;
                S.qte = null;
                S.mode = null;
                if (win) win();
                if (!S.mode) closeStage();
            }
        } else if (q.state === 'fall') {
            if (since >= QTE_KNOCK + 3.6) {
                qteState(q, 'failed');
                // Back to the middle now, while the bar is hidden (the CSS
                // takes it down for 'failed'): done on the restart, the knob
                // and fill slid back from Doom's end as it came up again,
                // the fill in Iron Man's gold across Doom's half.
                paintMeter(null, QTE_SIXTHS / 2);
                setSub(null);
                setCard({ eyebrow: 'Season 3 Doom Event', title: 'MISSION FAILED', text: 'Iron Man fell. Take the controls back from Doom.', color: '#ff3b2f' });
                boomSound(false);
            }
        } else if (q.state === 'failed') {
            // The card goes first, and the cockpit only comes back once it
            // has faded out (UI_OUT.card), not under it.
            if (since >= 2.8) setCard(null);
            if (since >= 2.8 + UI_OUT.card / 1000) {
                const fails = q.fails + 1;
                S.qte = newQte(q.onWin, fails);
                paintMeter();
            }
        }
    }
    const QTE_LINES = {
        intro:    [0, 0, 'DOCTOR DOOM', 'You will not take Doom\'s ship, Stark.'],
        howKeys:  [0, 0, '', 'Press the key in the ring before it runs out.'],
        howPad:   [0, 0, '', 'Press the button in the ring before it runs out.'],
        howTouch: [0, 0, '', 'Tap the button before it goes away.'],
        goal:     [0, 0, '', 'Push the bar to Iron Man\'s end to take the ship.'],
        won:      [0, 0, 'IRON MAN', 'My ship now.'],
        fall:     [0, 0, 'DOCTOR DOOM', 'Fall, Stark. Doom catches no one.']
    };

    // ── THE DETONATION: HAWKEYE'S BLAST ARROW ON THE WARHEAD ─────
    //  The blast arrow ending's own ending (game.js, THE BLAST ARROW ENDING),
    //  played where the other ending plays the QTE. 'holdarrow' has just put
    //  Hawkeye's blast arrow on the warhead and Doom has snapped his four off
    //  the ship. Here the Ghostbusters let go, the empty ship climbs away with
    //  its engines still lit, and the player sets the arrow off with Interact
    //  (their own key, the pad's Y, or one big button on a touch screen).
    //
    //  One rule, the owner's: too close and the blast takes everyone on the
    //  field (the Mission Failed card, then this part starts again); any time
    //  after that and everyone lives (onWin). There is no "too late": the ship
    //  only gets further away, so the prompt simply stays up until it is
    //  pressed. A bar across the top shows how far the ship has got, red for
    //  TOO CLOSE and green for CLEAR, Egon says when it is clear, and nothing
    //  is read before the Ghostbusters let go, so a press during the caption
    //  that explains it cannot lose it. It cannot be skipped, like the QTE.
    const DET_INTRO = 5.4;           // s before the Ghostbusters let go, the first time
    const DET_INTRO_AGAIN = 2.6;     // after a Mission Failed: they have read the caption
    const DET_SAFE = 3.6;            // s after the let-go before the ship is clear
    const DET_FAR = 6.6;             // s for the bar's knob to reach the far end
    const DET_FAIL_CARD = 1.7;       // s of the blast before the Mission Failed card
    const DET_WON = 3.9;             // s of the blast before the next scene
    // Where the beam holds the ship ('holdarrow' leaves it here), and the
    // point in the sky it flies off toward: it shrinks into that point the way
    // anything flying away does, so one fixed shot can hold the whole flight.
    const DET_HELD = { x: 1040, y: 326, s: 1.15, a: -0.2 };
    const DET_VANISH = { x: 1330, y: 236 };
    // Where Hawkeye and Iron Man stand in 'holdarrow', here and in 'arrowsaved'.
    const ARROW_HAWK = { x: 716, y: 742 };
    const ARROW_IRON = { x: 860, y: 664 };

    function detonate(onWin) {
        openStage();
        S.root.classList.add('is-det');
        S.root.classList.remove('is-cards', 'is-qte');
        S.mode = 'det';
        S.scene = null;
        S.qte = null;
        S.det = newDet(onWin, 0);
        setBanner(null); setCard(null); setSub(null);
        if (B && B.music) B.music('ghostbusters');
    }
    function newDet(onWin, fails) {
        const d = {
            onWin, fails,
            state: 'intro', t: 0, stateAt: 0,
            flyAt: 0, flew: 0,          // when they let go, and how long it has flown
            blastAt: 0, at: null, atScale: 1, safe: false,
            fx: [], deb: [], mode: null,
            lines: {}
        };
        if (S.detEl) { S.detEl.dataset.state = 'intro'; S.detEl.classList.remove('is-out'); }
        if (S.detPrompt) S.detPrompt.classList.remove('is-on', 'is-clear');
        if (S.detBtn) S.detBtn.classList.remove('is-on', 'is-clear');
        paintDet(d);
        return d;
    }
    function detState(d, state) { d.state = state; d.stateAt = d.t; if (S.detEl) S.detEl.dataset.state = state; }
    /** The ship `u` seconds after the Ghostbusters let go (0 or less: still
     *  held, straining in the beam). Its size falls off with its distance, and
     *  it closes on DET_VANISH at the same rate, which is all perspective is. */
    function detShip(u, t) {
        if (u <= 0) {
            const pull = Math.sin(t * 1.7);
            return { x: DET_HELD.x + pull * 12 + Math.sin(t * 13) * 3, y: DET_HELD.y - pull * 6 + Math.cos(t * 11) * 2.5,
                     s: DET_HELD.s, a: DET_HELD.a - pull * 0.05 };
        }
        const k = Math.pow(Math.min(u / DET_FAR, 1.8), 1.6);
        const dist = 1 + 9 * k;
        return { x: DET_VANISH.x + (DET_HELD.x - DET_VANISH.x) / dist, y: DET_VANISH.y + (DET_HELD.y - DET_VANISH.y) / dist,
                 s: DET_HELD.s / dist, a: lerp(DET_HELD.a, -0.46, easeOut(seg(u, 0, 1.4))) };
    }
    /** Where on the frame a point of the ship's own drawing is (drawDoomship
     *  scales, then turns): the warhead hangs at (52, 48), and the arrow goes
     *  into the underside of it. sh: { x, y, a, s } (s 1.15 when left out). */
    function shipPoint(sh, lx, ly) {
        const ca = Math.cos(sh.a), sa = Math.sin(sh.a), k = sh.s == null ? 1.15 : sh.s;
        return { x: sh.x + (lx * ca - ly * sa) * k, y: sh.y + (lx * sa + ly * ca) * k };
    }
    const warheadAt = (sh) => shipPoint(sh, 44, 58);
    /** A blast arrow: shaft, fletching, and the red head with its light.
     *  (x, y) is the head, `ang` the way it flies (or flew, once it is in). */
    function blastArrow(ctx, x, y, ang, s, t, stuck) {
        const dx = Math.cos(ang), dy = Math.sin(ang), L = 30 * s;
        const tx = x - dx * L, ty = y - dy * L;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = Math.max(1, 2.6 * s);
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = '#f2ead8'; ctx.lineWidth = Math.max(0.8, 1.6 * s);
        ctx.beginPath();
        ctx.moveTo(tx, ty); ctx.lineTo(tx - (dx * 6 + dy * 5) * s, ty - (dy * 6 - dx * 5) * s);
        ctx.moveTo(tx, ty); ctx.lineTo(tx - (dx * 6 - dy * 5) * s, ty - (dy * 6 + dx * 5) * s);
        ctx.stroke();
        ctx.fillStyle = '#b3261e';
        ctx.beginPath(); ctx.arc(x - dx * 3 * s, y - dy * 3 * s, Math.max(1.2, 4.2 * s), 0, TAU); ctx.fill();
        ctx.restore();
        // The light: steady in flight, blinking once it is in. Never smaller
        // than a few pixels, so the ship can still be found by it far off.
        const on = !stuck || reduced() || Math.sin(t * 9) > -0.2;
        glow(ctx, x - dx * 3 * s, y - dy * 3 * s, Math.max(9, 22 * s), '255,90,40', on ? 0.95 : 0.25);
        if (on) glow(ctx, x - dx * 3 * s, y - dy * 3 * s, Math.max(3, 7 * s), '255,240,200', 0.9);
    }
    /** The bar: how far the ship has got, and whether that is far enough. */
    function paintDet(d) {
        if (!S.detKnob) return;
        const clear = d.flew >= DET_SAFE;
        S.detKnob.style.left = (clamp(d.flew / DET_FAR, 0, 1) * 100) + '%';
        S.detMeter.classList.toggle('is-clear', clear);
        S.detMeter.classList.toggle('is-close', !clear);
        S.detPrompt.classList.toggle('is-clear', clear);
        S.detBtn.classList.toggle('is-clear', clear);
    }
    /** The thing to press, in the player's own terms, kept in step with the
     *  input they last touched (a pad picked up half way shows Y). */
    function paintDetPrompt(d) {
        const mode = qteMode();
        if (d.mode === mode) return;
        d.mode = mode;
        const kb = B && B.keyBindings ? B.keyBindings() : {};
        let face, color = '#ffffff';
        if (mode === 'pad') { face = PAD_FACES.interact; color = PAD_COLORS.interact; }
        else if (mode === 'touch') face = '';
        else face = B && B.keyLabel ? B.keyLabel(kb.interact) : String(kb.interact || 'E');
        S.detPrompt.dataset.mode = mode;
        S.detKey.textContent = face;
        S.detKey.style.setProperty('--ee-key', color);
        S.detKey.classList.toggle('is-long', String(face).length > 2);
        S.detBtn.classList.toggle('is-on', mode === 'touch');
        S.detPrompt.classList.add('is-on');
    }
    /** A caption, made once per detonation so the subtitle bar sees the same
     *  line from frame to frame (showUi compares what it is handed). */
    function detLine(d, key, who, text) {
        if (!d.lines[key]) d.lines[key] = [0, 0, who, text];
        return d.lines[key];
    }
    function detHow(d, short) {
        const mode = qteMode();
        const kb = B && B.keyBindings ? B.keyBindings() : {};
        const key = B && B.keyLabel ? B.keyLabel(kb.interact) : String(kb.interact || 'E');
        const press = mode === 'pad' ? 'Press Y' : mode === 'touch' ? 'Tap the button' : 'Press ' + key;
        if (short) return detLine(d, 'again-' + mode + key, '', press + ' to set the arrow off.');
        return detLine(d, 'how-' + mode + key, '', press + ' to set the arrow off. Wait until the ship is clear of everyone.');
    }
    function detSub(d, since) {
        if (d.state === 'intro') {
            if (!d.fails && since < 2.5) return since >= 0.3 ? detLine(d, 'peter', 'PETER VENKMAN', 'We can\'t hold it much longer!') : null;
            return since >= (d.fails ? 0.3 : 2.7) ? detHow(d, false) : null;
        }
        if (d.state === 'fly') {
            if (d.flew < 1.6) return detLine(d, 'ray', 'RAY STANTZ', 'Letting go!');
            if (d.flew >= DET_SAFE && d.flew < DET_SAFE + 2.6) return detLine(d, 'egon', 'EGON SPENGLER', 'It\'s clear. Now, Hawkeye.');
            // Still waiting, long after it was safe: say what to press again.
            if (d.flew >= DET_SAFE + 4.5) return detHow(d, true);
            return null;
        }
        if (d.state === 'won') return since >= 0.7 && since < 3.2 ? detLine(d, 'won', 'RAY STANTZ', 'It\'s gone! And we\'re all still here!') : null;
        return null;
    }
    /** Interact, from a key, the pad or the touch button. Only once the ship
     *  has been let go, and only once. */
    function detInput() {
        const d = S.det;
        if (S.mode !== 'det' || !d || d.state !== 'fly') return;
        d.flew = d.t - d.flyAt;
        d.safe = d.flew >= DET_SAFE;
        const sh = detShip(d.flew, d.t);
        d.at = warheadAt(sh);
        d.atScale = sh.s / DET_HELD.s;
        d.blastAt = d.t;
        S.detPrompt.classList.remove('is-on');
        S.detBtn.classList.remove('is-on');
        boomSound(true);
        shake(d.safe ? 12 : 34);
        burst(d.deb, d.at.x, d.at.y, d.safe ? 26 : 60, { sp: d.safe ? 160 : 520, life: 3, r: d.safe ? 3 : 7, c: ['#55606b', '#2b3239', '#8b96a2'], drag: 0.9, rock: true });
        burst(d.fx, d.at.x, d.at.y, d.safe ? 70 : 120, { sp: d.safe ? 300 : 700, life: 1.6, r: 3, c: ['#ffffff', '#ffd27a', '#c6ff4a'], drag: 0.7 });
        detState(d, d.safe ? 'won' : 'blast');
    }
    function updateDet(dt) {
        const d = S.det;
        d.t += dt;
        const since = d.t - d.stateAt;
        if (d.state !== 'failed') setSub(detSub(d, since));
        if (d.state === 'intro') {
            if (since >= (d.fails ? DET_INTRO_AGAIN : DET_INTRO)) {
                d.flyAt = d.t;
                d.flew = 0;
                detState(d, 'fly');
                snd('dash', 100, 0.7);
                shake(6);
                d.mode = null;
                paintDetPrompt(d);
            }
        } else if (d.state === 'fly') {
            d.flew = d.t - d.flyAt;
            paintDet(d);
            paintDetPrompt(d);
        } else if (d.state === 'blast') {
            if (since >= DET_FAIL_CARD) {
                detState(d, 'failed');
                setSub(null);
                setCard({ eyebrow: 'Season 3 Doom Event', title: 'MISSION FAILED', text: 'The ship was still too close. Let it get clear, then set the arrow off.', color: '#ff3b2f' });
            }
        } else if (d.state === 'failed') {
            if (since >= 3.0) setCard(null);
            if (since >= 3.0 + UI_OUT.card / 1000) S.det = newDet(d.onWin, d.fails + 1);
        } else if (d.state === 'won') {
            if (since >= DET_WON) {
                setSub(null);
                const win = d.onWin;
                S.det = null;
                S.mode = null;
                if (win) win();
                if (!S.mode) closeStage();
            }
        }
    }

    /** For the tests: jump the playing cutscene to `sec` seconds in. With
     *  `hold`, the clock stops there until the next seek. */
    function seek(sec, hold) {
        if (!S.scene) return;
        S.scene.t = sec;
        S.scene.hold = hold ? sec : null;
    }

    function status() {
        const q = S.qte;
        return {
            run: B && B.run ? B.run() : null,
            open: S.open,
            mode: S.mode,
            scene: S.scene ? S.scene.id : null,
            t: S.scene ? S.scene.t : (q ? q.t : S.det ? S.det.t : 0),
            qte: q ? {
                pos: q.pos, idx: q.idx, state: q.state, fails: q.fails,
                prompt: q.prompt ? { action: q.prompt.action, mode: q.prompt.mode, window: q.prompt.window, left: q.prompt.until - q.t } : null
            } : null,
            det: S.det ? { state: S.det.state, fails: S.det.fails, flew: S.det.flew, safeAt: DET_SAFE, clear: S.det.flew >= DET_SAFE } : null
        };
    }

    // ══ THE PAINTERS ═════════════════════════════════════════════

    /** The camera. `c` is the point at the centre of the frame and the zoom,
     *  for the nearest layer (depth 1); a layer at depth 0.2 moves and zooms a
     *  fifth as much, which is the whole of the parallax. Shake is per depth
     *  too, so the far stars barely move when the near hull rattles. */
    function cam(ctx, c, depth, fn) {
        const d = depth == null ? 1 : depth;
        const z = 1 + ((c.z || 1) - 1) * d;
        ctx.save();
        ctx.translate(VW / 2 + S.shakeX * d, VH / 2 + S.shakeY * d);
        ctx.scale(z, z);
        if (c.rot) ctx.rotate(c.rot * d);
        ctx.translate(-(VW / 2 + (c.x - VW / 2) * d), -(VH / 2 + (c.y - VH / 2) * d));
        fn();
        ctx.restore();
    }

    function glow(ctx, x, y, r, rgb, a) {
        if (r <= 0 || a <= 0) return;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${rgb},${a})`);
        g.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.restore();
    }

    /** The whole stage washed with `color` (black by default) at `a`. A wash
     *  of any other colour is a flash (the blasts, the Snap, the cuts to
     *  white): with reduced motion on, the flashes in one frame together
     *  cover no more than REDUCED_FLASH of it (frame() resets the count), so
     *  a flash is still there, softened, and a cut through white becomes a
     *  cut through a pale wash. A slow coloured dip that hides a cut (the
     *  portal's blue, the doomship's haze) is not a flash: it passes `wash`,
     *  and is left alone, or the cut it covers showed through it. */
    const REDUCED_FLASH = 0.45;
    function fade(ctx, a, color, wash) {
        if (a <= 0) return;
        if (color && color !== '#000' && !wash && reduced()) {
            const cover = S.flashCover || 0;
            a = Math.min(a, 1 - (1 - REDUCED_FLASH) / (1 - cover));
            if (a <= 0.005) return;
            S.flashCover = 1 - (1 - cover) * (1 - a);
        }
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.fillStyle = color || '#000';
        ctx.fillRect(0, 0, S.canvas.width, S.canvas.height);
        ctx.restore();
    }

    function scratch(i) {
        S.scratch = S.scratch || [];
        if (!S.scratch[i]) {
            const c = document.createElement('canvas');
            c.width = 512; c.height = 512;
            S.scratch[i] = c;
        }
        return S.scratch[i];
    }

    // ── SPACE ────────────────────────────────────────────────────
    function starLayer(i) {
        S.stars = S.stars || [];
        if (S.stars[i]) return S.stars[i];
        const c = document.createElement('canvas');
        c.width = VW; c.height = VH;
        const g = c.getContext('2d');
        const r = rng(91 + i * 17);
        const n = [260, 150, 60][i];
        if (i === 0 && !perfLow()) g.filter = 'blur(1.1px)';
        for (let k = 0; k < n; k++) {
            const x = r() * VW, y = r() * VH;
            const rad = (i === 0 ? 0.5 : i === 1 ? 0.8 : 1.3) * (0.6 + r() * 0.9);
            const tint = r();
            g.fillStyle = tint < 0.15 ? '#ffd9b0' : tint < 0.3 ? '#b8d0ff' : '#ffffff';
            g.globalAlpha = (i === 0 ? 0.45 : i === 1 ? 0.7 : 0.95) * (0.5 + r() * 0.5);
            g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
        }
        g.filter = 'none';
        g.globalAlpha = 1;
        S.stars[i] = c;
        return c;
    }
    function nebula() {
        if (S.nebula) return S.nebula;
        const c = document.createElement('canvas');
        c.width = VW / 2; c.height = VH / 2;
        const g = c.getContext('2d');
        const r = rng(7);
        const blobs = [['120,40,150', 0.22], ['200,80,40', 0.12], ['40,80,170', 0.16], ['150,30,90', 0.14]];
        for (let k = 0; k < 9; k++) {
            const [rgb, a] = blobs[k % blobs.length];
            const x = r() * c.width, y = r() * c.height, rad = 90 + r() * 220;
            const gr = g.createRadialGradient(x, y, 0, x, y, rad);
            gr.addColorStop(0, `rgba(${rgb},${a})`);
            gr.addColorStop(1, `rgba(${rgb},0)`);
            g.fillStyle = gr;
            g.fillRect(0, 0, c.width, c.height);
        }
        S.nebula = c;
        return c;
    }
    /** Deep space: black, the nebula, and three star layers at three depths.
     *  Each layer is a tile that wraps, so a long pan never runs out of sky. */
    function space(ctx, c) {
        ctx.fillStyle = '#02030a';
        ctx.fillRect(-VW, -VH, VW * 3, VH * 3);
        cam(ctx, c, 0.06, () => {
            const img = nebula(), x0 = -200, y0 = -120, w = VW + 400, h = VH + 240;
            ctx.drawImage(img, x0, y0, w, h);
            // A wide stage shows past the frame's sides (VIEW_SIDE_SPARE),
            // beyond the sheet's ends, where its glows stopped in a hard
            // vertical line. There it goes on mirrored, which meets it with
            // no seam. (Only drawn when the view does reach past the frame.)
            if (S.view && S.view.ox > 0.5) {
                const m = VIEW_SIDE_SPARE, sw = m * img.width / w;
                ctx.save();
                ctx.scale(-1, 1);
                ctx.drawImage(img, 0, 0, sw, img.height, -x0, y0, m, h);
                ctx.drawImage(img, img.width - sw, 0, sw, img.height, -(x0 + w + m), y0, m, h);
                ctx.restore();
            }
        });
        [0.12, 0.3, 0.55].forEach((d, i) => {
            const img = starLayer(i);
            const z = 1 + ((c.z || 1) - 1) * d;
            const ox = -((c.x - VW / 2) * d) % VW, oy = -((c.y - VH / 2) * d) % VH;
            ctx.save();
            ctx.translate(VW / 2 + S.shakeX * d, VH / 2 + S.shakeY * d);
            ctx.scale(z, z);
            ctx.translate(-VW / 2, -VH / 2);
            for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
                ctx.drawImage(img, ox + gx * VW, oy + gy * VH);
            }
            ctx.restore();
        });
    }

    // ── PLANETS ──────────────────────────────────────────────────
    //  A surface strip, painted once, twice as wide as it is tall so it can
    //  turn under the circle's clip. Then light: a terminator falling away
    //  from the key light, a hot limb on the lit edge, and an atmosphere.
    const PLANETS = {
        // Earth-666: burnt orange and purple, cracked with lava.
        e666: { seed: 666, base: ['#d9632e', '#8e2f3c', '#3d1438'], land: ['#4a1838', '#2c0d2a', '#6e2440'],
                lava: true, atmo: '255,120,70', night: '20,6,24' },
        // Earth-616: blue oceans, green and brown land, white cloud.
        e616: { seed: 616, base: ['#2f7fd4', '#1d4f9a', '#0b2350'], land: ['#3f7f3a', '#2f6a34', '#8a7a4a'],
                ice: true, clouds: true, atmo: '120,190,255', night: '2,6,20', lights: true }
    };
    /** A sheet of soft shapes, grown by a random walk of small discs so the
     *  edges are ragged like a coastline, never a ring of ovals. Drawn three
     *  times across so it wraps. */
    function grownSheet(W, H, PAD, r, count, steps, spread, rad, yBand) {
        const c = document.createElement('canvas');
        c.width = W + PAD * 2; c.height = H;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        for (let k = 0; k < count; k++) {
            let x = r() * W, y = H * (yBand[0] + r() * (yBand[1] - yBand[0]));
            const n = steps[0] + Math.floor(r() * (steps[1] - steps[0]));
            let a = r() * TAU;
            for (let s = 0; s < n; s++) {
                // A drifting heading, so a continent runs somewhere.
                a += (r() - 0.5) * 1.4;
                x += Math.cos(a) * spread[0] * r(); y += Math.sin(a) * spread[1] * r();
                y = Math.max(H * 0.08, Math.min(H * 0.92, y));
                const rr = rad[0] + r() * (rad[1] - rad[0]);
                for (const dx of [-W, 0, W]) { g.beginPath(); g.arc(PAD + x + dx, y, rr, 0, TAU); g.fill(); }
            }
        }
        return c;
    }
    /** The sheet, recoloured: `paint(g)` fills it, only where the sheet is. */
    function tintSheet(sheet, paint) {
        const c = document.createElement('canvas');
        c.width = sheet.width; c.height = sheet.height;
        const g = c.getContext('2d');
        g.drawImage(sheet, 0, 0);
        g.globalCompositeOperation = 'source-in';
        paint(g, c.width, c.height);
        return c;
    }
    function planetTexture(key) {
        S.ptex = S.ptex || {};
        if (S.ptex[key]) return S.ptex[key];
        const P = PLANETS[key];
        const H = 256, W = 512, PAD = 24;
        const r = rng(P.seed);
        const blur = (px) => perfLow() ? 'none' : `blur(${px}px)`;
        // One turn of the world, on sheets a little wider than a turn: every
        // shape is drawn three times across, so a blur at the seam has the
        // other side of the world to draw from. The middle is cut out after.
        const sheet = () => { const c = document.createElement('canvas'); c.width = W + PAD * 2; c.height = H; return c; };
        const one = sheet();
        const g = one.getContext('2d');
        const wrap = (img, f) => { g.filter = f || 'none'; g.drawImage(img, 0, 0); g.filter = 'none'; };
        const gr = g.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, P.base[1]); gr.addColorStop(0.5, P.base[0]); gr.addColorStop(1, P.base[2]);
        g.fillStyle = gr;
        g.fillRect(0, 0, one.width, H);
        // Shallow water or ash: a few wide, faint washes.
        const wash = sheet();
        const wg = wash.getContext('2d');
        for (let k = 0; k < 10; k++) {
            const x = r() * W, y = r() * H, rad = 40 + r() * 90;
            const tone = P.lava ? '255,170,90' : '90,170,230';
            for (const dx of [-W, 0, W]) {
                const w = wg.createRadialGradient(PAD + x + dx, y, 0, PAD + x + dx, y, rad);
                w.addColorStop(0, `rgba(${tone},0.1)`);
                w.addColorStop(1, `rgba(${tone},0)`);
                wg.fillStyle = w;
                wg.fillRect(0, 0, wash.width, H);
            }
        }
        wrap(wash);
        // Land, or the scorched plates: grown continents in two tones, the
        // second a softer growth inside the first (forest in the green,
        // desert in the brown; char inside char on the burnt world).
        const landSheet = P.lava
            ? grownSheet(W, H, PAD, r, 12, [40, 80], [12, 8], [5, 12], [0.14, 0.86])
            : grownSheet(W, H, PAD, r, 7, [60, 115], [13, 8], [5, 13], [0.18, 0.82]);
        const land = tintSheet(landSheet, (lg, w, h) => {
            lg.fillStyle = P.land[0]; lg.fillRect(0, 0, w, h);
            lg.globalCompositeOperation = 'source-atop';
            const rr = rng(P.seed + 1);
            for (let k = 0; k < 30; k++) {
                const x = rr() * W, y = rr() * h, rad = 10 + rr() * 34;
                const col = k % 3 === 0 ? P.land[2] : P.land[1];
                for (const dx of [-W, 0, W]) {
                    const pg = lg.createRadialGradient(PAD + x + dx, y, 0, PAD + x + dx, y, rad);
                    pg.addColorStop(0, col); pg.addColorStop(1, 'rgba(0,0,0,0)');
                    lg.fillStyle = pg;
                    lg.fillRect(0, 0, w, h);
                }
            }
        });
        // A lighter shelf round each coast first, for the living world.
        if (!P.lava) {
            g.globalAlpha = 0.4;
            wrap(tintSheet(landSheet, (lg, w, h) => { lg.fillStyle = '#7cc6ef'; lg.fillRect(0, 0, w, h); }), blur(5));
        }
        g.globalAlpha = P.lava ? 0.85 : 1;
        wrap(land, blur(1.4));
        g.globalAlpha = 1;
        if (P.ice) {
            const ice = sheet();
            const ig = ice.getContext('2d');
            ig.fillStyle = 'rgba(240,248,255,0.92)';
            for (const [y0, dir] of [[0, 1], [H, -1]]) {
                ig.beginPath();
                ig.moveTo(0, y0);
                for (let x = -PAD; x <= W + PAD; x += 8) ig.lineTo(PAD + x, y0 + dir * (H * 0.055 + Math.sin(x / W * TAU * 3 + y0) * 5 + Math.sin(x / W * TAU * 7) * 2));
                ig.lineTo(ice.width, y0);
                ig.closePath(); ig.fill();
            }
            wrap(ice, blur(1.5));
        }
        if (P.lava) {
            // Lava seams: branching, thin, each laid twice, wide and blurred
            // under, fine and hot on top.
            const seam = sheet();
            const sg = seam.getContext('2d');
            const paths = [];
            for (let k = 0; k < 44; k++) {
                let x = r() * W, y = H * (0.12 + r() * 0.76);
                const pts = [[x, y]];
                let a = r() * TAU;
                for (let s = 0; s < 7; s++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * (5 + r() * 9); y += Math.sin(a) * (3 + r() * 6); pts.push([x, y]); }
                paths.push(pts);
            }
            const lay = (width, col) => {
                sg.clearRect(0, 0, seam.width, H);
                sg.strokeStyle = col; sg.lineWidth = width; sg.lineCap = 'round'; sg.lineJoin = 'round';
                paths.forEach(pts => { for (const dx of [-W, 0, W]) { sg.beginPath(); pts.forEach(([px, py], i) => i ? sg.lineTo(PAD + px + dx, py) : sg.moveTo(PAD + px + dx, py)); sg.stroke(); } });
            };
            lay(3.2, 'rgba(255,110,40,0.5)'); wrap(seam, blur(2));
            lay(0.9, 'rgba(255,214,130,0.85)'); wrap(seam);
        }
        if (P.clouds) {
            // Weather: long thin streaks that wander in bands, broken up, and
            // a few soft puffs where a system has piled up.
            const cl = sheet();
            const cg = cl.getContext('2d');
            cg.fillStyle = '#fff';
            for (let k = 0; k < 22; k++) {
                let x = r() * W, y = H * (0.12 + r() * 0.76);
                const n = 3 + Math.floor(r() * 6);
                let a = (r() - 0.5) * 0.5;
                for (let s = 0; s < n; s++) {
                    a += (r() - 0.5) * 0.35;
                    const rx = 10 + r() * 16, ry = 3 + r() * 4;
                    for (const dx of [-W, 0, W]) { cg.beginPath(); cg.ellipse(PAD + x + dx, y, rx, ry, a, 0, TAU); cg.fill(); }
                    x += Math.cos(a) * rx * 1.2; y += Math.sin(a) * rx * 1.2 + (r() - 0.5) * 4;
                }
            }
            for (let k = 0; k < 7; k++) {
                const x = r() * W, y = H * (0.2 + r() * 0.6), rad = 12 + r() * 14;
                for (const dx of [-W, 0, W]) {
                    const pg = cg.createRadialGradient(PAD + x + dx, y, 0, PAD + x + dx, y, rad);
                    pg.addColorStop(0, 'rgba(255,255,255,0.8)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
                    cg.fillStyle = pg;
                    cg.fillRect(PAD + x + dx - rad, y - rad, rad * 2, rad * 2);
                }
            }
            g.globalAlpha = 0.5;
            wrap(cl, blur(2.6));
            g.globalAlpha = 1;
        }
        // Twice across, so the visible half can turn without a seam.
        const c = document.createElement('canvas');
        c.width = W * 2; c.height = H;
        const cc = c.getContext('2d');
        cc.drawImage(one, PAD, 0, W, H, 0, 0, W, H);
        cc.drawImage(one, PAD, 0, W, H, W, 0, W, H);
        S.ptex[key] = c;
        return c;
    }
    /** opts: spin (turns per second, as a fraction of the strip), crack (0-1,
     *  the fissures of a world about to go), glowRim. */
    function planet(ctx, key, x, y, r, t, opts) {
        const o = opts || {};
        const P = PLANETS[key];
        const tex = planetTexture(key);
        // The atmosphere first, outside the disc, on the lit side.
        // A faint ring all round, and a brighter one leaning to the light;
        // both start under the disc so no gap shows between air and ground.
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        [[0, 0.16, 1.16], [0.06, 0.42, 1.2]].forEach(([off, a, out]) => {
            const ax = x + LIGHT.x * r * off, ay = y + LIGHT.y * r * off;
            const atmo = ctx.createRadialGradient(ax, ay, r * 0.92, ax, ay, r * out);
            atmo.addColorStop(0, `rgba(${P.atmo},${a})`);
            atmo.addColorStop(0.35, `rgba(${P.atmo},${a * 0.45})`);
            atmo.addColorStop(1, `rgba(${P.atmo},0)`);
            ctx.fillStyle = atmo;
            ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, TAU); ctx.fill();
        });
        ctx.restore();

        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
        const spin = ((t * (o.spin || 0.01)) % 1 + 1) % 1;
        const tw = tex.width / 2, th = tex.height;
        const sx = spin * tw;
        // The near half of the world, wrapped round the disc in strips: the
        // middle shows wide, the edges crowd together as they turn away.
        const N = r > 120 ? 48 : 28, half = tw / 2;
        for (let i = 0; i < N; i++) {
            const u0 = -1 + 2 * i / N, u1 = -1 + 2 * (i + 1) / N;
            const l0 = Math.asin(u0) / Math.PI + 0.5, l1 = Math.asin(u1) / Math.PI + 0.5;
            ctx.drawImage(tex, sx + l0 * half, 0, Math.max(0.5, (l1 - l0) * half), th, x + u0 * r, y - r, (u1 - u0) * r + 0.6, r * 2);
        }
        // Night side: the terminator runs across the disc away from the light.
        const shade = ctx.createLinearGradient(x + LIGHT.x * r, y + LIGHT.y * r, x - LIGHT.x * r, y - LIGHT.y * r);
        shade.addColorStop(0, 'rgba(0,0,0,0)');
        shade.addColorStop(0.42, 'rgba(0,0,0,0.04)');
        shade.addColorStop(0.64, `rgba(${P.night},0.72)`);
        shade.addColorStop(1, `rgba(${P.night},0.97)`);
        ctx.fillStyle = shade;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        // And the edge falls off all round, the way a ball does: less on the
        // lit side (the fall-off is centred a little toward the light), where
        // an even ring of shade under the lit limb made the limb read as a
        // separate hoop with a dark gap inside it.
        const lx = x + LIGHT.x * r * 0.16, ly = y + LIGHT.y * r * 0.16;
        const limb = ctx.createRadialGradient(lx, ly, r * 0.6, lx, ly, r * 1.16);
        limb.addColorStop(0, 'rgba(0,0,0,0)');
        limb.addColorStop(1, 'rgba(0,0,0,0.3)');
        ctx.fillStyle = limb;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        // City lights on the dark side of a living world.
        if (P.lights) {
            const rr = rng(42);
            ctx.fillStyle = 'rgba(255,214,140,0.7)';
            for (let k = 0; k < 70; k++) {
                const a = Math.atan2(-LIGHT.y, -LIGHT.x) + (rr() - 0.5) * 1.8;
                const d = r * (0.35 + rr() * 0.6);
                ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4, 1.4);
            }
        }
        // A specular bloom where the light hits.
        const spec = ctx.createRadialGradient(x + LIGHT.x * r * 0.5, y + LIGHT.y * r * 0.5, 0, x + LIGHT.x * r * 0.5, y + LIGHT.y * r * 0.5, r * 0.7);
        spec.addColorStop(0, 'rgba(255,245,230,0.18)');
        spec.addColorStop(1, 'rgba(255,245,230,0)');
        ctx.fillStyle = spec;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        // Fissures glowing through, for the world that is about to go.
        if (o.crack > 0) {
            const rr = rng(13);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(255,200,110,${0.9 * o.crack})`;
            ctx.lineWidth = 2 + 5 * o.crack;
            for (let k = 0; k < 9; k++) {
                const a = rr() * TAU;
                let px = o.crackX != null ? o.crackX : x, py = o.crackY != null ? o.crackY : y;
                ctx.beginPath(); ctx.moveTo(px, py);
                const len = r * 2 * o.crack;
                for (let s = 0; s < 6; s++) {
                    const aa = a + (rr() - 0.5) * 0.9;
                    px += Math.cos(aa) * len / 6; py += Math.sin(aa) * len / 6;
                    ctx.lineTo(px, py);
                }
                ctx.stroke();
            }
            ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();
        // The lit limb: brightest square to the light and fading out toward
        // the terminator at both ends (a flat arc stopped dead at its ends,
        // like a clip-on ring).
        ctx.save();
        const la = Math.atan2(LIGHT.y, LIGHT.x), span = 1.45;
        ctx.lineWidth = Math.max(1, r * 0.025);
        if (ctx.createConicGradient) {
            const cg = ctx.createConicGradient(la - span, x, y);
            const e = span * 2 / TAU;
            cg.addColorStop(0, `rgba(${P.atmo},0)`);
            cg.addColorStop(e * 0.5, `rgba(${P.atmo},0.55)`);
            cg.addColorStop(e, `rgba(${P.atmo},0)`);
            cg.addColorStop(1, `rgba(${P.atmo},0)`);
            ctx.strokeStyle = cg;
        } else ctx.strokeStyle = `rgba(${P.atmo},0.45)`;
        ctx.beginPath();
        ctx.arc(x, y, r - ctx.lineWidth / 2, la - span, la + span);
        ctx.stroke();
        ctx.restore();
    }

    // ── THE DOOMSHIP ─────────────────────────────────────────────
    //  Side on, nose to +x, about 300 units long: a steel wedge with a green
    //  canopy, a tail fin, swept wings (the far one darker, behind the hull,
    //  the near one over it), and the planet-killers slung under the belly on
    //  pylons. Two of them in the opening; one once Earth-666 has had its own.
    function paintDoomship(ctx, t, o) {
        const nukes = o.nukes == null ? 2 : o.nukes;
        const steel = ctx.createLinearGradient(0, -60, 0, 40);
        steel.addColorStop(0, '#8b96a2'); steel.addColorStop(0.35, '#55606b'); steel.addColorStop(0.7, '#2b3239'); steel.addColorStop(1, '#14181d');
        const dark = ctx.createLinearGradient(0, -60, 0, 20);
        dark.addColorStop(0, '#3f4852'); dark.addColorStop(1, '#151a20');
        ctx.lineJoin = 'round';
        // Far wing.
        ctx.fillStyle = dark;
        ctx.beginPath(); ctx.moveTo(10, -18); ctx.lineTo(-62, -56); ctx.lineTo(-104, -56); ctx.lineTo(-72, -20); ctx.closePath(); ctx.fill();
        // Tail fin.
        ctx.fillStyle = steel;
        ctx.beginPath(); ctx.moveTo(-90, -26); ctx.lineTo(-126, -70); ctx.lineTo(-148, -70); ctx.lineTo(-134, -22); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
        // Hull.
        ctx.fillStyle = steel;
        ctx.beginPath();
        ctx.moveTo(152, 4);
        ctx.quadraticCurveTo(122, -14, 70, -22);
        ctx.lineTo(-60, -28);
        ctx.lineTo(-118, -26);
        ctx.lineTo(-142, -16);
        ctx.lineTo(-148, 6);
        ctx.lineTo(-128, 22);
        ctx.lineTo(-40, 27);
        ctx.quadraticCurveTo(82, 25, 152, 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
        // Hull light: a highlight along the spine, from the key light.
        ctx.strokeStyle = 'rgba(220,235,250,0.45)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(120, -12); ctx.quadraticCurveTo(90, -20, 60, -23); ctx.lineTo(-60, -27); ctx.stroke();
        // Panel lines.
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
        [40, -10, -60, -100].forEach(px => { ctx.beginPath(); ctx.moveTo(px, -26); ctx.lineTo(px - 4, 25); ctx.stroke(); });
        // Canopy.
        const glass = ctx.createLinearGradient(20, -40, 60, -18);
        glass.addColorStop(0, '#d8ffc0'); glass.addColorStop(0.4, '#4fe07a'); glass.addColorStop(1, '#0e4a24');
        ctx.fillStyle = glass;
        ctx.beginPath(); ctx.moveTo(66, -21); ctx.quadraticCurveTo(40, -42, -2, -30); ctx.lineTo(-8, -27); ctx.closePath(); ctx.fill();
        // The green trim, Doom's colour, glowing.
        ctx.save();
        if (!perfLow()) { ctx.shadowBlur = 10; ctx.shadowColor = '#3cff7a'; }
        ctx.strokeStyle = 'rgba(80,255,130,0.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(140, 3); ctx.lineTo(-138, 0); ctx.stroke();
        ctx.beginPath(); ctx.arc(-34, -10, 7, 0, TAU); ctx.stroke();
        ctx.restore();
        // Near wing.
        ctx.fillStyle = steel;
        ctx.beginPath(); ctx.moveTo(26, 8); ctx.lineTo(-54, 50); ctx.lineTo(-98, 50); ctx.lineTo(-62, 10); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.strokeStyle = 'rgba(80,255,130,0.7)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-54, 50); ctx.lineTo(-98, 50); ctx.stroke();
        // Engines.
        ctx.fillStyle = '#1c2228';
        ctx.fillRect(-156, -12, 12, 9); ctx.fillRect(-156, 4, 12, 9);
        // The warheads.
        const slots = nukes >= 2 ? [-46, 52] : nukes === 1 ? [52] : [];
        slots.forEach(cx => {
            ctx.fillStyle = '#2a3036';
            ctx.fillRect(cx - 8, 22, 6, 16); ctx.fillRect(cx + 14, 22, 6, 16);
            paintNukeBody(ctx, cx, 48, 1);
        });
        // Engine glow, and the warhead tips' bloom.
        const thrust = o.thrust == null ? 0.6 : o.thrust;
        const fl = 0.85 + 0.15 * Math.sin(t * 0.03);
        [-8, 8].forEach(dy => {
            glow(ctx, -160, dy, 22 + 40 * thrust * fl, '90,255,150', 0.75);
            if (thrust > 0.2) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const fg = ctx.createLinearGradient(-160, 0, -160 - 120 * thrust, 0);
                fg.addColorStop(0, 'rgba(180,255,200,0.85)'); fg.addColorStop(1, 'rgba(40,255,120,0)');
                ctx.fillStyle = fg;
                ctx.beginPath(); ctx.moveTo(-158, dy - 5); ctx.lineTo(-160 - 120 * thrust * fl, dy); ctx.lineTo(-158, dy + 5); ctx.closePath(); ctx.fill();
                ctx.restore();
            }
        });
        slots.forEach(cx => glow(ctx, cx + 50, 48, 22, '220,255,90', 0.6 + 0.2 * Math.sin(t * 0.005)));
        // The pod, clamped on behind the fin, once it has hitched its ride.
        if (o.pod) paintPod(ctx, -78, -34, 0, 0.55, { clamped: true, open: o.podOpen || 0 });
    }
    function paintNukeBody(ctx, cx, cy, s) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(s, s);
        const body = ctx.createLinearGradient(0, -12, 0, 12);
        body.addColorStop(0, '#c7ccd1'); body.addColorStop(0.45, '#7d858c'); body.addColorStop(1, '#2d3237');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(-46, -11); ctx.lineTo(30, -11);
        ctx.quadraticCurveTo(52, -11, 54, 0);
        ctx.quadraticCurveTo(52, 11, 30, 11);
        ctx.lineTo(-46, 11); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1; ctx.stroke();
        // Hazard band.
        ctx.save();
        ctx.beginPath(); ctx.rect(4, -11, 18, 22); ctx.clip();
        ctx.fillStyle = '#f2c230'; ctx.fillRect(4, -11, 18, 22);
        ctx.fillStyle = '#111';
        for (let k = -3; k < 6; k++) { ctx.beginPath(); ctx.moveTo(4 + k * 7, 11); ctx.lineTo(10 + k * 7, -11); ctx.lineTo(13 + k * 7, -11); ctx.lineTo(7 + k * 7, 11); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        // Fins.
        ctx.fillStyle = '#4a5157';
        ctx.beginPath(); ctx.moveTo(-36, -11); ctx.lineTo(-54, -22); ctx.lineTo(-50, -11); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-36, 11); ctx.lineTo(-54, 22); ctx.lineTo(-50, 11); ctx.closePath(); ctx.fill();
        // The tip.
        ctx.fillStyle = '#c6ff4a';
        ctx.beginPath(); ctx.arc(50, 0, 3.4, 0, TAU); ctx.fill();
        ctx.restore();
    }
    /** A falling warhead, nose first along `ang`. */
    function nuke(ctx, x, y, ang, s, t) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        paintNukeBody(ctx, 0, 0, s);
        ctx.restore();
        glow(ctx, x + Math.cos(ang) * 50 * s, y + Math.sin(ang) * 50 * s, 30 * s, '220,255,90', 0.7);
        glow(ctx, x - Math.cos(ang) * 50 * s, y - Math.sin(ang) * 50 * s, 20 * s, '255,170,80', 0.6 + 0.3 * Math.sin(t * 0.04));
    }

    /** Doom's ship, at (x, y), `scale` times its size. An `angle` past a right
     *  angle is drawn mirrored rather than upside down: a ship that turns to
     *  fly left banks round, it does not roll over. opts: nukes, thrust, pod,
     *  podOpen, parked (game.js's fights: one warhead left, a slow hover). */
    function drawDoomship(ctx, x, y, scale, angle, t, opts) {
        const o = opts || {};
        const a = angle || 0;
        const flip = Math.cos(a) < 0;
        const tt = t == null ? performance.now() : t;
        ctx.save();
        ctx.translate(x, y + (o.parked ? Math.sin(tt / 900) * 4 * scale : 0));
        if (flip) { ctx.scale(-scale, scale); ctx.rotate(-(a - Math.PI)); }
        else { ctx.scale(scale, scale); ctx.rotate(a); }
        if (o.parked) {
            // In a fight this is drawn every frame under 20-odd fighters, so
            // the hull comes off a cached image and only the glow is live.
            const m = ctx.getTransform();
            const k = Math.min(4, Math.max(1, Math.ceil(Math.hypot(m.a, m.b) * 2) / 2));
            if (!S.shipCache || S.shipCache.k !== k) {
                const c = document.createElement('canvas');
                c.width = Math.ceil(340 * k); c.height = Math.ceil(170 * k);
                const g = c.getContext('2d');
                g.setTransform(k, 0, 0, k, 175 * k, 82 * k);
                paintDoomship(g, 0, { nukes: 1, thrust: 0 });
                S.shipCache = { k, c };
            }
            ctx.drawImage(S.shipCache.c, -175, -82, 340, 170);
            const fl = 0.8 + 0.2 * Math.sin(tt * 0.006);
            glow(ctx, -160, -8, 26 * fl, '90,255,150', 0.55);
            glow(ctx, -160, 8, 26 * fl, '90,255,150', 0.55);
            glow(ctx, 102, 48, 18, '220,255,90', 0.5);
        } else {
            paintDoomship(ctx, tt, o);
        }
        ctx.restore();
    }

    // ── THE ESCAPE POD ───────────────────────────────────────────
    function paintPod(ctx, x, y, ang, s, o) {
        const op = o || {};
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.scale(s, s);
        const hull = ctx.createLinearGradient(-20, 0, 20, 0);
        hull.addColorStop(0, '#120d18'); hull.addColorStop(0.4, '#5b4a70'); hull.addColorStop(1, '#100b16');
        ctx.fillStyle = hull;
        ctx.beginPath();
        ctx.moveTo(-18, 26); ctx.lineTo(-15, -14);
        ctx.quadraticCurveTo(0, -38, 15, -14);
        ctx.lineTo(18, 26); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#2b2236';
        ctx.beginPath(); ctx.moveTo(-18, 18); ctx.lineTo(-28, 32); ctx.lineTo(-16, 28); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(18, 18); ctx.lineTo(28, 32); ctx.lineTo(16, 28); ctx.closePath(); ctx.fill();
        if (op.open > 0) {
            // The hatch, swung up, and the light from inside.
            ctx.fillStyle = `rgba(255,220,160,${0.8 * op.open})`;
            ctx.beginPath(); ctx.ellipse(0, -8, 9, 13, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = '#3a2e48';
            ctx.save(); ctx.translate(9, -20); ctx.rotate(-1.4 * op.open);
            ctx.beginPath(); ctx.ellipse(0, 12, 9, 13, 0, 0, TAU); ctx.fill(); ctx.restore();
        } else {
            ctx.fillStyle = 'rgba(160,240,190,0.85)';
            ctx.beginPath(); ctx.ellipse(0, -8, 6, 9, 0, 0, TAU); ctx.fill();
        }
        if (op.clamped) {
            ctx.fillStyle = '#20262c';
            ctx.fillRect(-12, 24, 6, 8); ctx.fillRect(6, 24, 6, 8);
        }
        ctx.restore();
        // The engine is at the pod's base, local (0, +30), which turns to
        // (-sin, +cos) * 30: the glow sat on the wrong side of a tilted pod.
        if (op.thrust) glow(ctx, x - Math.sin(ang) * 30 * s, y + Math.cos(ang) * 30 * s, 26 * s * op.thrust, '255,160,80', 0.8);
    }

    // ── PORTALS ──────────────────────────────────────────────────
    /** A ring of light. 'space' is the Space Stone's blue, 'gb' the
     *  Ghostbusters' green, 'twisted' the green-violet of Doom's summons. */
    function portal(ctx, x, y, r, open, t, kind, flat) {
        if (open <= 0.01) return;
        const pal = kind === 'gb' ? ['120,255,90', '#d8ffc8', 'rgba(8,40,8,0.95)']
                  : kind === 'twisted' ? ['170,90,255', '#c8ff9a', 'rgba(20,4,30,0.95)']
                  : ['90,170,255', '#d6ecff', 'rgba(4,10,40,0.95)'];
        const R = r * easeOut(open);
        const sy = flat || 1;
        glow(ctx, x, y, R * 2.2, pal[0], 0.45);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, sy);
        const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        core.addColorStop(0, pal[2]);
        core.addColorStop(0.75, `rgba(${pal[0]},0.65)`);
        core.addColorStop(1, `rgba(${pal[0]},0.95)`);
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = pal[1];
        for (let k = 0; k < 4; k++) {
            ctx.globalAlpha = 0.65;
            ctx.lineWidth = 2.5 + k * 0.6;
            const a0 = t * 0.003 * (k % 2 ? -1 : 1) + k * 1.6;
            ctx.beginPath(); ctx.arc(0, 0, R * (0.62 + k * 0.11), a0, a0 + 2.1); ctx.stroke();
        }
        // Sparks flung off the rim.
        const rr = rng(Math.floor(t / 90));
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = pal[1];
        for (let k = 0; k < 10; k++) {
            const a = rr() * TAU, d = R * (0.95 + rr() * 0.25);
            ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2, 2);
        }
        ctx.restore();
    }

    // ── THE CAST ─────────────────────────────────────────────────
    function desc(id) {
        S.desc = S.desc || {};
        if (!(id in S.desc)) S.desc[id] = B && B.fighter ? B.fighter(id) : null;
        return S.desc[id];
    }
    function aura(ctx, x, y, s, kind, t) {
        const pulse = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(t / (kind === 'twisted' ? 420 : 260) + y * 0.01);
        const r = (18 + (kind === 'twisted' ? 10 : 13) + pulse * 5) * s;
        const g = ctx.createRadialGradient(x, y, 9 * s, x, y, r);
        if (kind === 'twisted') {
            g.addColorStop(0, 'rgba(120,255,70,0.34)'); g.addColorStop(0.6, 'rgba(110,40,160,0.22)'); g.addColorStop(1, 'rgba(60,0,90,0)');
        } else {
            g.addColorStop(0, 'rgba(255,45,20,0.62)'); g.addColorStop(0.55, 'rgba(255,30,10,0.30)'); g.addColorStop(1, 'rgba(255,0,0,0)');
        }
        ctx.save();
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.restore();
    }
    /** One of the cast, by roster id, through SpriteKit, lit.
     *  o: scale, state ('idle' 'walk' 'dash' 'fire' 'swing'), phase, alpha,
     *  rim (colour), erode (0-1: the Snap's dust, eating it left to right),
     *  tint (a colour wash, for a hologram), flat (skip the lighting). */
    /** Paint one fighter, lit, into scratch canvas A (px square, the fighter
     *  centred and `f` px to a unit). Returns false if there is nothing to draw. */
    function paintCast(A, px, f, d, ang, op, t, lit) {
        const a = A.getContext('2d');
        a.setTransform(1, 0, 0, 1, 0, 0);
        a.globalCompositeOperation = 'source-over';
        a.globalAlpha = 1;
        a.clearRect(0, 0, A.width, A.height);
        a.setTransform(f, 0, 0, f, px / 2, px / 2);
        window.SpriteKit.drawFighter(a, {
            x: 0, y: 0, angle: ang, color: d.color, kit: d.kit || undefined,
            weapon: d.weapon, weaponConfig: d.weaponConfig,
            weaponColor: d.blade ? d.saberColor : (d.weaponConfig && d.weaponConfig.color) || '#ffffff',
            reach: (d.weaponConfig && d.weaponConfig.reach) || 0,
            bladeless: false, state: op.state || 'idle', phase: op.phase, t, scale: 1,
            charge: op.charge || 0, loaded: true
        });
        a.setTransform(1, 0, 0, 1, 0, 0);
        if (lit || op.tint) {
            a.globalCompositeOperation = 'source-atop';
            if (op.tint) {
                a.fillStyle = op.tint;
                a.fillRect(0, 0, px, px);
            }
            if (lit) {
                const g = a.createLinearGradient(px / 2 + LIGHT.x * px * 0.28, px / 2 + LIGHT.y * px * 0.28, px / 2 - LIGHT.x * px * 0.28, px / 2 - LIGHT.y * px * 0.28);
                g.addColorStop(0, 'rgba(255,240,220,0.16)');
                g.addColorStop(0.5, 'rgba(0,0,0,0)');
                g.addColorStop(1, 'rgba(0,0,20,0.36)');
                a.fillStyle = g;
                a.fillRect(0, 0, px, px);
            }
            a.globalCompositeOperation = 'source-over';
        }
        if (op.erode > 0) {
            // The Snap: the left of the body is already dust.
            a.globalCompositeOperation = 'destination-out';
            const ex = px * clamp(op.erode, 0, 1) * 1.1 - px * 0.05;
            const eg = a.createLinearGradient(ex - px * 0.12, 0, ex + px * 0.04, 0);
            eg.addColorStop(0, 'rgba(0,0,0,1)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
            a.fillStyle = eg;
            a.fillRect(0, 0, px, px);
            a.globalCompositeOperation = 'source-over';
        }
    }
    /** The rim: the sprite in A, filled with the rim colour, into R. */
    function paintRim(R, A, px, col) {
        const r = R.getContext('2d');
        r.setTransform(1, 0, 0, 1, 0, 0);
        r.globalCompositeOperation = 'source-over';
        r.clearRect(0, 0, px + 2, px + 2);
        r.drawImage(A, 0, 0, px, px, 0, 0, px, px);
        r.globalCompositeOperation = 'source-in';
        r.fillStyle = col;
        r.fillRect(0, 0, px, px);
        r.globalCompositeOperation = 'source-over';
    }
    /** A crowd member, from the cache: the lit sprite with its rim baked in,
     *  for one of 48 headings and one of 8 steps of the idle bob or the walk
     *  cycle. Each fighter keeps its own offset into the cycle so a crowd
     *  never bobs in step. Most-recently used is kept; the oldest go. */
    const CAST_CACHE_MAX = 320;
    function cachedCast(id, d, ang, op, px, f, lit, scale) {
        S.castCache = S.castCache || new Map();
        const state = op.state || 'idle';
        const hb = ((Math.round(ang / TAU * 48) % 48) + 48) % 48;
        const seed = (id.length * 131 + id.charCodeAt(0) * 17) % 997;
        const cycle = state === 'walk' ? 465 : 2244;
        const step = Math.floor((((S.now + seed * 7) % cycle) / cycle) * 8);
        const rim = lit && op.rim !== false ? (op.rim || '#ffe6c4') : '';
        const key = `${id}|${state}|${hb}|${step}|${px}|${lit ? 1 : 0}|${rim}|${op.tint || ''}`;
        let img = S.castCache.get(key);
        if (img) { S.castCache.delete(key); S.castCache.set(key, img); return img; }
        const A = scratch(0), R = scratch(1);
        paintCast(A, px, f, d, hb / 48 * TAU, op, step / 8 * cycle, lit);
        const pad = 4;
        img = document.createElement('canvas');
        img.width = img.height = px + pad * 2;
        const g = img.getContext('2d');
        if (rim) {
            paintRim(R, A, px, rim);
            const off = 1.7 * scale * (px / (124 * scale));
            g.drawImage(R, 0, 0, px, px, pad + LIGHT.x * off, pad + LIGHT.y * off, px, px);
        }
        g.drawImage(A, 0, 0, px, px, pad, pad, px, px);
        S.castCache.set(key, img);
        if (S.castCache.size > CAST_CACHE_MAX) S.castCache.delete(S.castCache.keys().next().value);
        return img;
    }
    function cast(ctx, id, x, y, ang, o) {
        const op = o || {};
        const d = desc(id);
        if (!d || !window.SpriteKit || !window.SpriteKit.drawFighter) return;
        const scale = (op.scale || 1) * (d.sizeMult || 1) * CAST_SCALE;
        const alpha = op.alpha == null ? 1 : op.alpha;
        if (alpha <= 0.01) return;
        S.casts = (S.casts || 0) + 1;
        const t = op.t != null ? op.t : S.now;
        if (d.aura && !op.tint) aura(ctx, x, y, scale, d.aura, t);
        const half = 62;
        const m = ctx.getTransform();
        const k = Math.hypot(m.a, m.b) * scale;
        const lit = !op.flat && !perfLow();
        const dw = half * 2 * scale;
        const state = op.state || 'idle';
        // A crowd (last frame drew more than five) comes from the cache, at a
        // size rounded to 8 px so a slow push-in does not refill it each frame.
        // A charging weapon is skipped too: the cache key has no charge in it, so
        // a crowd shot (gearup) lost Doom's Nullifier glow.
        if ((S.castsLast || 0) > 5 && !(op.erode > 0) && !(op.charge > 0) && op.phase == null && (state === 'idle' || state === 'walk')) {
            const px = Math.max(48, Math.min(512, Math.ceil(half * 2 * k / 8) * 8));
            const img = cachedCast(id, d, ang, op, px, px / (half * 2), lit, scale);
            const pad = 4 * dw / px;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(img, x - dw / 2 - pad, y - dw / 2 - pad, dw + pad * 2, dw + pad * 2);
            ctx.restore();
            return;
        }
        const px = Math.max(48, Math.min(512, Math.ceil(half * 2 * k)));
        const f = px / (half * 2);
        const A = scratch(0);
        paintCast(A, px, f, d, ang, op, t, lit);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (lit && op.rim !== false) {
            const R = scratch(1);
            paintRim(R, A, px, op.rim || '#ffe6c4');
            const off = 1.7 * scale;
            ctx.drawImage(R, 0, 0, px, px, x - dw / 2 + LIGHT.x * off, y - dw / 2 + LIGHT.y * off, dw, dw);
        }
        ctx.drawImage(A, 0, 0, px, px, x - dw / 2, y - dw / 2, dw, dw);
        ctx.restore();
    }
    /** A soft contact shadow under a figure standing on a floor. */
    function footShadow(ctx, x, y, s0, a) {
        const s = (s0 == null ? 1 : s0) * CAST_SCALE;
        const g = ctx.createRadialGradient(x - LIGHT.x * 10 * s, y + 12 * s, 0, x - LIGHT.x * 10 * s, y + 12 * s, 34 * s);
        g.addColorStop(0, `rgba(0,0,0,${0.45 * (a == null ? 1 : a)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(x - LIGHT.x * 10 * s, y + 12 * s, 34 * s, 14 * s, 0, 0, TAU); ctx.fill();
    }
    /** A name plate, the in-game one's shape, for the lineups. */
    function plate(ctx, x, y, text, color) {
        ctx.save();
        ctx.font = `bold 13px ${B && B.uiFont ? B.uiFont() : 'Inter, sans-serif'}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const w = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - w / 2 - 7, y - 9, w + 14, 18, 3); else ctx.rect(x - w / 2 - 7, y - 9, w + 14, 18);
        ctx.fill();
        ctx.fillStyle = color || '#ffffff';
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    // ── PARTICLES ────────────────────────────────────────────────
    function stepParts(ctx, list, dt, add) {
        if (!list.length) return;
        ctx.save();
        if (add) ctx.globalCompositeOperation = 'lighter';
        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.life -= dt;
            if (p.life <= 0) { list.splice(i, 1); continue; }
            p.vx *= Math.pow(p.drag || 0.6, dt);
            p.vy = p.vy * Math.pow(p.drag || 0.6, dt) + (p.g || 0) * dt;
            p.x += p.vx * dt; p.y += p.vy * dt;
            const k = p.life / p.max;
            ctx.globalAlpha = clamp(k * (p.a || 1), 0, 1);
            ctx.fillStyle = p.c;
            if (p.rock) {
                p.rot = (p.rot || 0) + (p.spin || 0) * dt;
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
                ctx.beginPath(); ctx.moveTo(-p.r, -p.r * 0.6); ctx.lineTo(p.r * 0.8, -p.r); ctx.lineTo(p.r, p.r * 0.7); ctx.lineTo(-p.r * 0.5, p.r); ctx.closePath(); ctx.fill();
                ctx.restore();
            } else {
                ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.3, p.r * (p.shrink ? k : 1)), 0, TAU); ctx.fill();
            }
        }
        ctx.restore();
    }
    function cap(n) { return perfLow() ? Math.ceil(n / 3) : n; }
    function burst(list, x, y, n, o) {
        for (let i = 0; i < cap(n); i++) {
            const a = (o.a0 != null ? o.a0 : 0) + (o.spread != null ? (Math.random() - 0.5) * o.spread : Math.random() * TAU);
            const sp = (o.sp || 200) * (0.3 + Math.random() * 0.9);
            const life = (o.life || 1) * (0.6 + Math.random() * 0.6);
            list.push({ x: x + (Math.random() - 0.5) * (o.jit || 0), y: y + (Math.random() - 0.5) * (o.jit || 0),
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, r: (o.r || 2) * (0.5 + Math.random()),
                c: Array.isArray(o.c) ? o.c[i % o.c.length] : o.c, g: o.g || 0, drag: o.drag, a: o.alpha, rock: o.rock,
                spin: o.rock ? (Math.random() - 0.5) * 6 : 0, shrink: o.shrink });
        }
    }
    /** The Snap's dust, blowing off a figure the way it leaves the tile in the
     *  Snap intro: ash and the fighter's own colour, mostly up and to the right. */
    function snapDust(list, x, y, color, n) {
        const ash = ['#8a7a66', '#6e6255', '#b3a38c', color || '#a274ff'];
        for (let i = 0; i < cap(n || 6); i++) {
            const a = -Math.PI * 0.18 + (Math.random() - 0.5) * 1.2;
            const sp = 30 + Math.random() * 90;
            const life = 1.2 + Math.random() * 0.8;
            list.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 34, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10,
                life, max: life, r: 1 + Math.random() * 2.2, c: ash[i % ash.length], drag: 0.8 });
        }
    }

    /** The heart of an explosion at progress p (0-1): the flash, a fireball,
     *  and a shockwave ring going out flat across the plane of the blast. */
    function blast(ctx, x, y, R, p, rgb) {
        if (p <= 0 || p >= 1.6) return;
        const c = rgb || '255,190,110';
        const fb = R * (0.35 + 0.65 * easeOut(p / 0.6));
        const fa = clamp(1 - (p - 0.3) / 0.9, 0, 1);
        glow(ctx, x, y, fb * 2.2, c, 0.85 * fa);
        const core = ctx.createRadialGradient(x, y, 0, x, y, fb);
        core.addColorStop(0, `rgba(255,255,240,${0.95 * fa})`);
        core.addColorStop(0.45, `rgba(${c},${0.85 * fa})`);
        core.addColorStop(1, `rgba(120,30,20,0)`);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(x, y, fb, 0, TAU); ctx.fill();
        const rr = R * 3.2 * easeOut(p / 1.2);
        const ra = clamp(1 - p / 1.4, 0, 1);
        ctx.strokeStyle = `rgba(255,240,220,${0.8 * ra})`;
        ctx.lineWidth = 3 + 10 * ra;
        ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.28, -0.12, 0, TAU); ctx.stroke();
        ctx.strokeStyle = `rgba(${c},${0.5 * ra})`;
        ctx.lineWidth = 18 * ra;
        ctx.beginPath(); ctx.ellipse(x, y, rr * 0.92, rr * 0.26, -0.12, 0, TAU); ctx.stroke();
        ctx.restore();
    }

    // ── THE PLACES ───────────────────────────────────────────────
    /** Earth-666, outside Lord Trick's walls, side on: a burnt orange and
     *  purple sky, the black castle with its purple windows, the scorched
     *  courtyard, and the escape pod on its pad.
     *  o: battle (bolts across the wall: the siege going on), burning (0-1:
     *  fire and smoke on the towers, the castle taken), sky(ctx) (drawn in
     *  the sky's layer, so a thing falling out of it goes behind the hills
     *  and the castle), podX/podY/podThrust/podOpen/noPod. */
    function castleYard(ctx, c, t, o) {
        const op = o || {};
        const hz = 560;
        cam(ctx, c, 0.15, () => {
            const sky = ctx.createLinearGradient(0, -100, 0, hz);
            sky.addColorStop(0, '#12061c'); sky.addColorStop(0.55, '#4a1a3a'); sky.addColorStop(1, '#d0602e');
            ctx.fillStyle = sky; ctx.fillRect(-400, -200, VW + 800, hz + 200);
            glow(ctx, 1080, 470, 380, '255,140,60', 0.4);
            ctx.fillStyle = 'rgba(255,190,140,0.9)';
            ctx.beginPath(); ctx.arc(1080, 470, 70, 0, TAU); ctx.fill();
            if (op.sky) op.sky(ctx);
        });
        cam(ctx, c, 0.45, () => {
            // Far hills, burnt.
            ctx.fillStyle = '#2a0f1e';
            ctx.beginPath(); ctx.moveTo(-400, hz);
            for (let x = -400; x <= VW + 400; x += 80) ctx.lineTo(x, hz - 50 - 40 * Math.sin(x * 0.006) - 20 * Math.sin(x * 0.017));
            ctx.lineTo(VW + 400, hz); ctx.closePath(); ctx.fill();
        });
        cam(ctx, c, 0.75, () => {
            // The fortress.
            const r = rng(31);
            ctx.fillStyle = '#07040b';
            // The wall runs on past the frame's right edge (to 2080, two more
            // towers): a short, wide pane shows VIEW_SIDE_SPARE past the side,
            // and the wall used to stop dead in the plain there. The extra
            // towers come last, so rng(31) still lights the first six the same.
            ctx.fillRect(780, hz - 170, 1300, 170);
            for (let x = 780; x < 2080; x += 22) ctx.fillRect(x, hz - 186, 13, 16);
            const towers = [[800, 300, 60], [960, 230, 46], [1130, 340, 74], [1300, 240, 50], [1460, 310, 64], [1620, 260, 56], [1790, 280, 60], [1960, 250, 54]];
            towers.forEach(([tx, th, tw]) => {
                ctx.fillStyle = '#07040b';
                ctx.fillRect(tx - tw / 2, hz - th, tw, th);
                for (let k = 0; k < 4; k++) ctx.fillRect(tx - tw / 2 + k * tw / 3.5, hz - th - 14, tw / 7, 14);
                ctx.beginPath(); ctx.moveTo(tx - tw * 0.45, hz - th - 14); ctx.lineTo(tx, hz - th - 14 - tw * 1.1); ctx.lineTo(tx + tw * 0.45, hz - th - 14); ctx.closePath(); ctx.fill();
                for (let k = 0; k < Math.floor(th / 40); k++) {
                    if (r() < 0.7) {
                        const wx = tx + (r() - 0.5) * tw * 0.5, wy = hz - th + 26 + k * 38;
                        ctx.fillStyle = 'rgba(190,110,255,0.95)';
                        ctx.fillRect(wx - 4, wy, 8, 13);
                        glow(ctx, wx, wy + 6, 22, '170,90,255', 0.35);
                    }
                }
            });
            // The gate.
            const gx = 1210;
            const gg = ctx.createLinearGradient(0, hz - 130, 0, hz);
            gg.addColorStop(0, 'rgba(120,50,190,0.4)'); gg.addColorStop(1, 'rgba(210,140,255,0.85)');
            ctx.fillStyle = gg;
            ctx.beginPath(); ctx.moveTo(gx - 50, hz); ctx.lineTo(gx - 50, hz - 90); ctx.arc(gx, hz - 90, 50, Math.PI, 0); ctx.lineTo(gx + 50, hz); ctx.closePath(); ctx.fill();
            glow(ctx, gx, hz - 50, 120, '170,90,255', 0.35);
            if (op.burning > 0) {
                // The castle taken: fires along the top of it, smoke rolling
                // off them with the wind. Everything moves on the clock (sines
                // and looping puffs, never Math.random()), so a held frame holds.
                const b = op.burning;
                const puffs = perfLow() ? 3 : 6;
                // Two towers and two stretches of wall either side of the gate
                // (the wall fires sit low enough to show under the letterbox).
                [[800, 300], [1035, 186], [1385, 186], [1460, 310]].forEach(([fx, fh], i) => {
                    const fy = hz - fh - 4;
                    // Smoke, lit warm from the fire under it, cooling as it climbs.
                    for (let k = 0; k < puffs; k++) {
                        const life = (t * 0.32 + k / puffs + i * 0.13) % 1;
                        const px = fx + life * 200 + Math.sin(t * 0.8 + k + i) * 8, py = fy - 20 - life * 170;
                        const pr = 24 + life * 64;
                        const a = 0.6 * b * Math.sin(life * Math.PI);
                        const sg = ctx.createRadialGradient(px, py, 0, px, py, pr);
                        sg.addColorStop(0, `rgba(${Math.round(lerp(150, 70, life))},${Math.round(lerp(78, 52, life))},${Math.round(lerp(64, 66, life))},${a})`);
                        sg.addColorStop(1, 'rgba(60,40,56,0)');
                        ctx.fillStyle = sg;
                        ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
                    }
                    const fl = 0.8 + 0.2 * Math.sin(t * 9 + i * 1.7);
                    glow(ctx, fx, fy - 12, 120 * fl, '255,110,40', 0.75 * b);
                    // Three tongues of flame over the battlements, and a hot core.
                    [[-13, 0.8, 0], [0, 1.25, 1.3], [13, 0.9, 2.1]].forEach(([dx, hgt, ph]) => {
                        const H = 48 * hgt * (0.72 + 0.28 * Math.sin(t * 12 + ph + i));
                        const tip = fx + dx + 4 * Math.sin(t * 5 + ph);
                        ctx.fillStyle = `rgba(255,150,60,${0.92 * b})`;
                        ctx.beginPath();
                        ctx.moveTo(fx + dx - 13, fy + 6);
                        ctx.quadraticCurveTo(fx + dx - 9, fy - H * 0.6, tip, fy - H);
                        ctx.quadraticCurveTo(fx + dx + 9, fy - H * 0.5, fx + dx + 13, fy + 6);
                        ctx.closePath(); ctx.fill();
                    });
                    ctx.fillStyle = `rgba(255,236,170,${0.9 * b})`;
                    ctx.beginPath();
                    ctx.moveTo(fx - 9, fy + 6);
                    ctx.quadraticCurveTo(fx - 4, fy - 20 * fl, fx + 1, fy - 30 * fl);
                    ctx.quadraticCurveTo(fx + 5, fy - 14 * fl, fx + 9, fy + 6);
                    ctx.closePath(); ctx.fill();
                });
            }
            if (op.battle) {
                // The siege still going on: bolts across the wall.
                const rb = rng(Math.floor(t * 6));
                for (let k = 0; k < 6; k++) {
                    const x0 = 820 + rb() * 760, y0 = hz - 100 - rb() * 200;
                    ctx.strokeStyle = rb() < 0.5 ? 'rgba(255,140,40,0.9)' : 'rgba(200,120,255,0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (rb() - 0.5) * 80, y0 + 20 + rb() * 50); ctx.stroke();
                }
            }
        });
        cam(ctx, c, 1, () => {
            const land = ctx.createLinearGradient(0, hz, 0, VH + 200);
            land.addColorStop(0, '#3a1a14'); land.addColorStop(1, '#0f0707');
            ctx.fillStyle = land; ctx.fillRect(-400, hz, VW + 800, VH);
            // Ember cracks.
            const rc = rng(5);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let k = 0; k < 10; k++) {
                let x = rc() * VW * 1.2 - 100, y = hz + 40 + rc() * 300;
                const g = 0.4 + 0.3 * Math.sin(t * 1.4 + k);
                ctx.strokeStyle = `rgba(255,110,40,${g})`;
                ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.moveTo(x, y);
                for (let s = 0; s < 5; s++) { x += (rc() - 0.3) * 60; y += (rc() - 0.5) * 18; ctx.lineTo(x, y); }
                ctx.stroke();
            }
            ctx.restore();
            // The pad and the pod.
            const px = op.podX == null ? 300 : op.podX, py = hz + 70;
            ctx.fillStyle = '#2b2630';
            ctx.beginPath(); ctx.ellipse(300, py + 6, 120, 28, 0, 0, TAU); ctx.fill();
            ctx.strokeStyle = '#6b6276'; ctx.lineWidth = 3; ctx.stroke();
            const blink = (Math.floor(t * 2) % 2) ? 0.95 : 0.3;
            [-95, -35, 35, 95].forEach(dx => { ctx.fillStyle = `rgba(255,120,60,${blink})`; ctx.beginPath(); ctx.arc(300 + dx, py + 6 + (Math.abs(dx) > 60 ? 8 : 20), 3.5, 0, TAU); ctx.fill(); });
            if (!op.noPod) paintPod(ctx, px, (op.podY == null ? py - 40 : op.podY), 0, 2.2, { thrust: op.podThrust || 0, open: op.podOpen || 0 });
        });
    }

    /** Asgard: deep space over a golden city, the Bifrost, and a landing pad. */
    function asgardPad(ctx, c, t) {
        const hz = 600;
        cam(ctx, c, 0.08, () => {
            const sky = ctx.createLinearGradient(0, -200, 0, hz);
            sky.addColorStop(0, '#03040c'); sky.addColorStop(0.6, '#101a3a'); sky.addColorStop(1, '#3a2b5a');
            ctx.fillStyle = sky; ctx.fillRect(-500, -300, VW + 1000, hz + 300);
            // Tiled either side, so a wide pane (VIEW_SIDE_SPARE) has stars
            // past the frame's edges too.
            const stars = starLayer(1);
            for (const ox of [-VW, 0, VW]) ctx.drawImage(stars, ox, 0);
        });
        cam(ctx, c, 0.3, () => {
            // The Bifrost, in spectrum strips.
            const bands = ['#ff4d6d', '#ff9a3c', '#ffe14d', '#5ddb7a', '#4dc9ff', '#6d6dff', '#b86dff'];
            ctx.save();
            ctx.translate(1180, hz - 10);
            ctx.rotate(-0.5);
            bands.forEach((col, i) => {
                ctx.globalAlpha = 0.3 + 0.18 * Math.sin(t * 1.6 + i * 0.6);
                ctx.fillStyle = col;
                ctx.fillRect(-10, -(i + 1) * 12, 1400, 12);
            });
            ctx.restore();
            glow(ctx, 1180, hz - 40, 160, '200,220,255', 0.3);
        });
        cam(ctx, c, 0.6, () => {
            const pillar = (x, w, h) => {
                const g = ctx.createLinearGradient(0, hz - h, 0, hz);
                g.addColorStop(0, '#e2bf6a'); g.addColorStop(0.5, '#8a6f35'); g.addColorStop(1, '#2e2411');
                ctx.fillStyle = g;
                ctx.fillRect(x, hz - h, w, h);
                ctx.fillStyle = '#f0d27e';
                ctx.beginPath(); ctx.arc(x + w / 2, hz - h, w / 2, Math.PI, 0); ctx.fill();
                ctx.fillStyle = 'rgba(255,220,140,0.25)';
                ctx.fillRect(x + w * 0.15, hz - h, w * 0.18, h);
            };
            const r = rng(11);
            for (let i = 0; i < 16; i++) {
                const x = 60 + i * 100 + r() * 30, w = 24 + r() * 30, h = 120 + r() * 220;
                pillar(x, w, h);
            }
            // A few more past each side for wide panes, from their own seed so
            // the sixteen above keep the look they always had at 16:9.
            const r2 = rng(12);
            for (const i of [-4, -3, -2, -1, 16, 17, 18, 19]) {
                const x = 60 + i * 100 + r2() * 30, w = 24 + r2() * 30, h = 120 + r2() * 220;
                pillar(x, w, h);
            }
        });
        cam(ctx, c, 1, () => {
            const g = ctx.createLinearGradient(0, hz, 0, VH + 200);
            g.addColorStop(0, '#6b5022'); g.addColorStop(0.3, '#3a2d16'); g.addColorStop(1, '#120d07');
            ctx.fillStyle = g; ctx.fillRect(-500, hz, VW + 1000, VH);
            // The pad: concentric gold rings in the deck.
            ctx.strokeStyle = 'rgba(247,217,140,0.35)'; ctx.lineWidth = 3;
            for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.ellipse(800, 760, 240 * k, 60 * k, 0, 0, TAU); ctx.stroke(); }
            ctx.strokeStyle = 'rgba(247,217,140,0.5)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-500, hz); ctx.lineTo(VW + 500, hz); ctx.stroke();
        });
    }

    /** Wakanda at dusk, side on: the sky, the low sun, the Golden City, and the
     *  savanna with its vibranium seams. The ground has a little texture
     *  (dry grass and stones, smaller toward the horizon) and the horizon a
     *  warm haze, because four scenes stand on it and the aftermath looks at
     *  it from close: as a flat gradient it read as a brown board. */
    function wakandaGround() {
        // Built again if the performance setting changes mid-event.
        const low = perfLow();
        if (S.wkGround && S.wkGround.low === low) return S.wkGround;
        const hz = 560, r = rng(77);
        const n = low ? 40 : 120;
        const tufts = [], stones = [];
        for (let k = 0; k < n; k++) {
            const y = hz + 10 + Math.pow(r(), 0.8) * (VH + 220 - hz);
            const x = -500 + r() * (VW + 1000);
            const s = 0.45 + 1.05 * (y - hz) / (VH + 220 - hz);
            if (r() < 0.7) tufts.push({ x, y, s, lean: (r() - 0.5) * 0.6, h: 8 + r() * 8 });
            else stones.push({ x, y, s, w: 3 + r() * 5 });
        }
        // Mottling: soft darker and lighter patches, painted once at low
        // resolution (it is all blur anyway) and stretched over the ground.
        const m = document.createElement('canvas');
        m.width = 320; m.height = 96;
        const g = m.getContext('2d');
        for (let k = 0; k < 46; k++) {
            const x = r() * m.width, y = r() * m.height, rad = 6 + r() * 22;
            const dark = r() < 0.6;
            const pg = g.createRadialGradient(x, y, 0, x, y, rad);
            pg.addColorStop(0, dark ? 'rgba(50,30,14,0.18)' : 'rgba(230,180,110,0.12)');
            pg.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = pg;
            g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        S.wkGround = { low, tufts, stones, mottle: m };
        return S.wkGround;
    }
    function wakanda(ctx, c, t) {
        const hz = 560;
        cam(ctx, c, 0.1, () => {
            const sky = ctx.createLinearGradient(0, -300, 0, hz);
            sky.addColorStop(0, '#120a2a'); sky.addColorStop(0.5, '#5a2f4e'); sky.addColorStop(1, '#e08a4a');
            ctx.fillStyle = sky; ctx.fillRect(-600, -400, VW + 1200, hz + 400);
            glow(ctx, 480, hz - 40, 420, '255,190,110', 0.45);
            ctx.fillStyle = 'rgba(255,220,160,0.95)';
            ctx.beginPath(); ctx.arc(480, hz - 40, 56, 0, TAU); ctx.fill();
        });
        cam(ctx, c, 0.4, () => {
            const r = rng(21);
            for (let i = 0; i < 22; i++) {
                const x = -200 + i * 95 + r() * 40, w = 30 + r() * 46, h = 80 + r() * 230, sp = 16 + r() * 34;
                ctx.fillStyle = '#2a1a2e';
                ctx.beginPath(); ctx.moveTo(x - w / 2, hz); ctx.lineTo(x - w * 0.16, hz - h); ctx.lineTo(x + w * 0.16, hz - h); ctx.lineTo(x + w / 2, hz); ctx.closePath(); ctx.fill();
                ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(x, hz - h); ctx.lineTo(x, hz - h - sp); ctx.stroke();
                ctx.fillStyle = 'rgba(255,206,120,0.8)';
                for (let k = 0; k < 4; k++) if (r() < 0.7) ctx.fillRect(x + (r() - 0.5) * w * 0.4, hz - h * r(), 3, 3);
            }
        });
        cam(ctx, c, 1, () => {
            const land = ctx.createLinearGradient(0, hz, 0, VH + 300);
            land.addColorStop(0, '#8a6132'); land.addColorStop(0.4, '#6b4a2a'); land.addColorStop(1, '#3a2614');
            ctx.fillStyle = land; ctx.fillRect(-600, hz, VW + 1200, VH);
            // On a low performance setting the ground is only the stones and
            // grass (a few path fills): the haze, the mottling (a texture
            // stretched over the whole ground) and the seams' glow are the
            // full-screen fills, and the aftermath's close-up is all ground.
            const low = perfLow();
            // The haze where the land meets the sky: the city's feet go soft in
            // it and the ground reads as running off into the distance.
            if (!low) {
                const haze = ctx.createLinearGradient(0, hz - 70, 0, hz + 60);
                haze.addColorStop(0, 'rgba(255,170,105,0)');
                haze.addColorStop(0.54, 'rgba(255,170,105,0.3)');
                haze.addColorStop(1, 'rgba(255,170,105,0)');
                ctx.fillStyle = haze; ctx.fillRect(-600, hz - 70, VW + 1200, 130);
            }
            // Stones and dry grass, lit from the upper left like everything else.
            const gr = wakandaGround();
            if (!low) ctx.drawImage(gr.mottle, -600, hz + 6, VW + 1200, VH + 300 - hz);
            ctx.save();
            ctx.fillStyle = 'rgba(40,24,12,0.45)';
            ctx.beginPath();
            gr.stones.forEach(p => { ctx.moveTo(p.x + p.w * p.s, p.y); ctx.ellipse(p.x, p.y, p.w * p.s, p.w * 0.55 * p.s, 0, 0, TAU); });
            ctx.fill();
            ctx.fillStyle = 'rgba(214,170,110,0.35)';
            ctx.beginPath();
            gr.stones.forEach(p => { ctx.moveTo(p.x + p.w * 0.1 * p.s, p.y - p.w * 0.2 * p.s); ctx.ellipse(p.x - p.w * 0.35 * p.s, p.y - p.w * 0.2 * p.s, p.w * 0.45 * p.s, p.w * 0.22 * p.s, 0, 0, TAU); });
            ctx.fill();
            ctx.lineCap = 'round';
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = 'rgba(70,46,20,0.55)';
            ctx.beginPath();
            gr.tufts.forEach(p => {
                for (let b = -1; b <= 1; b++) {
                    ctx.moveTo(p.x + b * 2 * p.s, p.y);
                    ctx.lineTo(p.x + (b * 5 + p.lean * 10) * p.s, p.y - p.h * (b ? 0.75 : 1) * p.s);
                }
            });
            ctx.stroke();
            ctx.strokeStyle = 'rgba(226,186,112,0.4)';
            ctx.beginPath();
            gr.tufts.forEach(p => { ctx.moveTo(p.x - 2 * p.s, p.y); ctx.lineTo(p.x + (-5 + p.lean * 10) * p.s, p.y - p.h * 0.75 * p.s); });
            ctx.stroke();
            ctx.restore();
            // The vibranium seams: a soft glow under a fine bright line, with
            // round joins (sharp-cornered, they read as sticks up close). With
            // no glow (low setting) the line is a little heavier, as it was.
            const rs = rng(3);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            for (let k = 0; k < 8; k++) {
                let x = rs() * VW * 1.3 - 200, y = hz + 60 + rs() * 260;
                const a = 0.3 + 0.2 * Math.sin(t * 1.1 + k);
                const pts = [[x, y]];
                for (let s = 0; s < 5; s++) { x += (rs() - 0.35) * 70; y += (rs() - 0.5) * 20; pts.push([x, y]); }
                ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
                if (!low) { ctx.strokeStyle = `rgba(150,110,230,${a * 0.25})`; ctx.lineWidth = 7; ctx.stroke(); }
                ctx.strokeStyle = `rgba(170,135,240,${a})`; ctx.lineWidth = low ? 2.4 : 1.8; ctx.stroke();
            }
            ctx.restore();
        });
    }

    /** Inside the Doomship: dark steel, a green-lit console, and the front
     *  windows with whatever is outside: Wakanda at dusk with the beam's
     *  orange across it (the QTE: the ship is still held over the field), or
     *  space. o: outside ('space'), beam, alarm, yoke ({ x, lean }: the
     *  control column they fight over, leaning toward whoever has it). */
    function cockpit(ctx, c, t, o) {
        const op = o || {};
        cam(ctx, c, 0.5, () => {
            // The windows: three panes in a dark frame.
            const panes = [[180, 120, 520, 360], [560, 90, 1040, 330], [1080, 120, 1420, 360]];
            panes.forEach(([x0, y0, x1, y1]) => {
                ctx.save();
                ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0 + 30, y0); ctx.lineTo(x1 - 30, y0); ctx.lineTo(x1, y1); ctx.closePath(); ctx.clip();
                if (op.outside === 'space') {
                    ctx.fillStyle = '#02030a'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
                    ctx.drawImage(starLayer(2), -((t * 40) % VW), 0);
                    ctx.drawImage(starLayer(2), VW - ((t * 40) % VW), 0);
                } else {
                    const g = ctx.createLinearGradient(0, y0, 0, y1);
                    g.addColorStop(0, '#3b1d40'); g.addColorStop(1, '#e08a4a');
                    ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
                    // The Golden City's spires along the bottom of the glass,
                    // the same dusk as 'hold': the ship has not got away yet.
                    const r = rng(x0);
                    ctx.fillStyle = '#2a1a2e';
                    for (let x = x0 - 10; x < x1 + 10; x += 30 + r() * 34) {
                        const h = 26 + r() * 70, w = 12 + r() * 14;
                        ctx.beginPath(); ctx.moveTo(x - w / 2, y1); ctx.lineTo(x - w * 0.16, y1 - h); ctx.lineTo(x + w * 0.16, y1 - h); ctx.lineTo(x + w / 2, y1); ctx.closePath(); ctx.fill();
                    }
                }
                if (op.beam) {
                    const p = 0.6 + 0.4 * Math.sin(t * 9);
                    glow(ctx, (x0 + x1) / 2, y1, 300, '255,130,60', 0.55 * p);
                    ctx.strokeStyle = `rgba(255,200,140,${0.6 * p})`; ctx.lineWidth = 6;
                    ctx.beginPath(); ctx.moveTo(x0, y1 - 20); ctx.bezierCurveTo((x0 + x1) / 2, y0 + 40, (x0 + x1) / 2, y1, x1, y0 + 30); ctx.stroke();
                }
                ctx.restore();
            });
            ctx.fillStyle = '#0e1216';
            ctx.fillRect(-300, -200, VW + 600, 90 + 200);
            ctx.fillRect(-300, 360, VW + 600, 60);
        });
        cam(ctx, c, 1, () => {
            const wall = ctx.createLinearGradient(0, 360, 0, VH + 200);
            wall.addColorStop(0, '#2a3138'); wall.addColorStop(1, '#0b0e11');
            ctx.fillStyle = wall; ctx.fillRect(-300, 400, VW + 600, VH);
            // The console, across the bottom, with Doom's green lights. Its
            // top edge is lit and it carries a few screens, so it reads as a
            // console and not as more floor.
            ctx.fillStyle = '#161b20';
            ctx.beginPath(); ctx.moveTo(-200, 820); ctx.lineTo(260, 640); ctx.lineTo(1340, 640); ctx.lineTo(1800, 820); ctx.lineTo(1800, 1100); ctx.lineTo(-200, 1100); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = op.alarm ? 'rgba(255,120,100,0.45)' : 'rgba(120,255,170,0.32)'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-200, 820); ctx.lineTo(260, 640); ctx.lineTo(1340, 640); ctx.lineTo(1800, 820); ctx.stroke();
            [[330, 662], [470, 662], [1130, 662], [1270, 662]].forEach(([x, y], k) => {
                ctx.fillStyle = '#071a10'; ctx.fillRect(x - 46, y, 92, 30);
                ctx.strokeStyle = op.alarm ? 'rgba(255,90,70,0.7)' : 'rgba(80,255,130,0.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 46, y, 92, 30);
                ctx.beginPath();
                for (let s = 0; s <= 10; s++) ctx.lineTo(x - 40 + s * 8, y + 15 + Math.sin(t * 4 + s * 0.9 + k * 2) * 8);
                ctx.stroke();
            });
            const r = rng(77);
            for (let k = 0; k < 40; k++) {
                const x = 300 + r() * 1000, y = 700 + r() * 70;
                const on = Math.sin(t * (2 + r() * 4) + k) > -0.3;
                ctx.fillStyle = op.alarm && k % 3 === 0 ? `rgba(255,60,50,${on ? 0.95 : 0.3})` : `rgba(80,255,130,${on ? 0.9 : 0.25})`;
                ctx.fillRect(x, y, 6, 4);
            }
            // The yoke they fight over: a column up from the console to its grips.
            const yk = op.yoke || { x: 800, lean: 0 };
            const bx = yk.x, by = 670, len = 76, a = yk.lean || 0;
            const tx = bx + Math.sin(a) * len, ty = by - Math.cos(a) * len;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.strokeStyle = '#3a444e'; ctx.lineWidth = 16;
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
            ctx.lineWidth = 12;
            ctx.beginPath(); ctx.moveTo(tx - Math.cos(a) * 46, ty - Math.sin(a) * 46); ctx.lineTo(tx + Math.cos(a) * 46, ty + Math.sin(a) * 46); ctx.stroke();
            ctx.restore();
            glow(ctx, tx, ty, 30, '80,255,130', 0.3);
            if (op.alarm) {
                // A slow red wash and two beacons, not a strobe: at full
                // strength the old wash turned the whole cockpit into a red
                // screen. Steady under reduced motion.
                const p = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 6);
                ctx.fillStyle = `rgba(255,30,20,${0.08 + 0.08 * p})`;
                ctx.fillRect(-300, -200, VW + 600, VH + 400);
                glow(ctx, 120, 430, 160, '255,50,40', 0.25 + 0.35 * p);
                glow(ctx, 1480, 430, 160, '255,50,40', 0.25 + 0.35 * (reduced() ? 0.5 : 1 - p));
            }
        });
    }

    /** Doom's Base: an octagonal hall lit green, with a window on space. */
    function doomBase(ctx, c, t, o) {
        const op = o || {};
        cam(ctx, c, 0.3, () => {
            ctx.fillStyle = '#05070a'; ctx.fillRect(-400, -300, VW + 800, VH + 600);
            // The window: an octagon, space through it, and the last of the blast.
            ctx.save();
            ctx.beginPath();
            for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * TAU / 8; const x = 800 + Math.cos(a) * 300, y = 330 + Math.sin(a) * 240; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            ctx.closePath(); ctx.clip();
            ctx.fillStyle = '#02030a'; ctx.fillRect(400, 60, 800, 560);
            ctx.drawImage(starLayer(1), 0, 0);
            const fl = op.flash || 0;
            if (fl > 0) { glow(ctx, 960, 260, 260, '255,200,120', 0.9 * fl); glow(ctx, 960, 260, 80, '255,255,240', fl); }
            planet(ctx, 'e616', 640, 470, 70, t, { spin: 0.008 });
            ctx.restore();
            ctx.strokeStyle = '#3cff7a'; ctx.lineWidth = 4;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * TAU / 8; const x = 800 + Math.cos(a) * 300, y = 330 + Math.sin(a) * 240; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            ctx.closePath(); ctx.stroke();
            glow(ctx, 800, 330, 380, '60,255,120', 0.12);
        });
        cam(ctx, c, 1, () => {
            const fl = ctx.createLinearGradient(0, 560, 0, VH + 200);
            fl.addColorStop(0, '#1c2328'); fl.addColorStop(1, '#07090b');
            ctx.fillStyle = fl; ctx.fillRect(-400, 560, VW + 800, VH);
            ctx.strokeStyle = 'rgba(60,255,120,0.35)'; ctx.lineWidth = 2;
            for (let k = -6; k <= 6; k++) { ctx.beginPath(); ctx.moveTo(800 + k * 60, 560); ctx.lineTo(800 + k * 220, VH + 100); ctx.stroke(); }
            // Pillars with green light strips.
            [140, 1460].forEach(x => {
                ctx.fillStyle = '#12171b'; ctx.fillRect(x - 50, -100, 100, 760);
                ctx.fillStyle = 'rgba(60,255,120,0.75)'; ctx.fillRect(x - 4, 60, 8, 520);
                glow(ctx, x, 320, 140, '60,255,120', 0.2);
            });
        });
    }

    /** The Helicarrier's bridge: a dark room and one big holo table (the
     *  signal scene draws the table). `alert` (0-1) turns the wall of
     *  monitors red and spiky: the signal coming in, on every screen at once,
     *  so the room itself says "something has been picked up" before the
     *  holo does. */
    function bridgeRoom(ctx, c, t, alert) {
        const al = clamp(alert || 0, 0, 1);
        cam(ctx, c, 0.4, () => {
            const g = ctx.createLinearGradient(0, -100, 0, VH);
            g.addColorStop(0, '#04070e'); g.addColorStop(1, '#0b1626');
            ctx.fillStyle = g; ctx.fillRect(-400, -300, VW + 800, VH + 600);
            // Monitors along the back wall. On alert the calm sine gets a
            // spike riding on it (the same blip on every screen, a beat apart).
            for (let k = 0; k < 7; k++) {
                const x = 120 + k * 210, y = 120;
                ctx.fillStyle = al > 0 ? `rgb(${Math.round(10 + 24 * al)},${Math.round(26 - 12 * al)},${Math.round(46 - 24 * al)})` : '#0a1a2e';
                ctx.fillRect(x, y, 170, 100);
                ctx.strokeStyle = al > 0 ? `rgba(${Math.round(80 + 175 * al)},${Math.round(180 - 110 * al)},${Math.round(255 - 195 * al)},0.65)` : 'rgba(80,180,255,0.6)';
                ctx.lineWidth = 2; ctx.strokeRect(x, y, 170, 100);
                ctx.strokeStyle = al > 0 ? `rgba(${Math.round(120 + 135 * al)},${Math.round(200 - 120 * al)},${Math.round(255 - 185 * al)},0.6)` : 'rgba(120,200,255,0.5)';
                ctx.lineWidth = 1.2;
                const spikeAt = ((t * 0.9 + k * 0.13) % 1) * 17;
                ctx.beginPath();
                for (let s = 0; s <= 17; s++) {
                    const spike = al * 34 * Math.max(0, 1 - Math.abs(s - spikeAt) / 1.5) * (s % 2 ? -1 : 1);
                    ctx.lineTo(x + s * 10, y + 50 + Math.sin(t * 3 + s * 0.8 + k) * 18 * (1 - 0.5 * al) + spike);
                }
                ctx.stroke();
            }
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(-400, 250, VW + 800, 6);
        });
        cam(ctx, c, 1, () => {
            ctx.fillStyle = '#060b14'; ctx.fillRect(-400, 560, VW + 800, VH);
        });
    }

    /** Four proton streams from four throwers, crossing and going on as one
     *  beam, with blue-white arcs wound round the orange body. The same
     *  drawing as the beam in fight 7 (game.js, endEventDrawStreams). */
    function streams(ctx, from, to, t, k) {
        if (k <= 0 || !from.length) return;
        let cx = 0, cy = 0;
        from.forEach(p => { cx += p.x; cy += p.y; });
        cx /= from.length; cy /= from.length;
        const ang = Math.atan2(to.y - cy, to.x - cx);
        const join = { x: cx + Math.cos(ang) * 110, y: cy + Math.sin(ang) * 110 };
        const now = t * 1000;
        const wob = (x0, y0, x1, y1, amp, freq, ph) => {
            const len = Math.hypot(x1 - x0, y1 - y0);
            const n = Math.max(6, Math.round(len / 16));
            const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1);
            ctx.beginPath();
            for (let i = 0; i <= n; i++) {
                const s = i / n;
                const off = Math.sin(s * freq + ph) * amp * Math.sin(s * Math.PI);
                const x = x0 + (x1 - x0) * s + nx * off, y = y0 + (y1 - y0) * s + ny * off;
                if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
            }
            ctx.stroke();
        };
        ctx.save();
        ctx.globalAlpha = k;
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        from.forEach((p, i) => {
            ctx.strokeStyle = 'rgba(255,122,58,0.8)'; ctx.lineWidth = 5;
            wob(p.x, p.y, join.x, join.y, 8, 9, now * 0.02 + i);
            ctx.strokeStyle = 'rgba(190,220,255,0.85)'; ctx.lineWidth = 1.6;
            wob(p.x, p.y, join.x, join.y, 12, 13, -now * 0.03 + i * 2);
        });
        ctx.strokeStyle = 'rgba(255,110,40,0.7)'; ctx.lineWidth = 22;
        wob(join.x, join.y, to.x, to.y, 5, 7, now * 0.015);
        ctx.strokeStyle = 'rgba(255,210,150,0.9)'; ctx.lineWidth = 9;
        wob(join.x, join.y, to.x, to.y, 4, 7, now * 0.015);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        wob(join.x, join.y, to.x, to.y, 2, 7, now * 0.015);
        ctx.strokeStyle = 'rgba(170,210,255,0.85)'; ctx.lineWidth = 2;
        for (let j = 0; j < 3; j++) wob(join.x, join.y, to.x, to.y, 18 + j * 5, 11 + j * 3, now * (0.03 + j * 0.01) + j * 2);
        ctx.restore();
        glow(ctx, join.x, join.y, 60, '255,170,90', 0.6 * k);
        glow(ctx, to.x, to.y, 90, '255,150,80', 0.7 * k);
    }

    /** The beam wound round the ship: loops of stream around the hull,
     *  tilted with it (ang, the ship's heading; level when left out). */
    function beamWrap(ctx, x, y, s, t, k, ang) {
        if (k <= 0) return;
        const tilt = ang || 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k;
        for (let j = 0; j < 4; j++) {
            const ph = t * (2.4 + j * 0.5) + j;
            ctx.strokeStyle = j % 2 ? 'rgba(170,210,255,0.8)' : 'rgba(255,140,60,0.85)';
            ctx.lineWidth = j % 2 ? 2 : 5;
            ctx.beginPath();
            ctx.ellipse(x + Math.sin(ph) * 10 * s, y + Math.cos(ph * 1.3) * 6 * s, (170 + j * 14) * s, (58 + j * 8) * s, tilt + Math.sin(ph * 0.5) * 0.15, 0, TAU);
            ctx.stroke();
        }
        ctx.restore();
        glow(ctx, x, y, 220 * s, '255,140,70', 0.35 * k);
    }

    /** A figure's position as it walks from a to b between two times. */
    function walk(t, t0, t1, a, b) {
        const p = ease(seg(t, t0, t1));
        return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), moving: t > t0 && t < t1 };
    }
    const facing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    const name = (id) => { const d = desc(id); return d ? String(d.name).split(' · ')[0] : id; };
    function listNames(ids) {
        const n = ids.map(name);
        if (n.length <= 1) return n.join('');
        return n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
    }

    // ══ THE SCENES ═══════════════════════════════════════════════
    //  [start, end, speaker, line] for subtitles; cues are [time, fn(st)].
    const SCENES = {};

    // ── THE OPENING'S OWN PIECES (the 'doomship' and 'escape' scenes) ──
    /** A name tag over a group in a wide shot, so a first-time player can tell
     *  the two armies apart, and find Lord Trick, before the siege asks them
     *  to pick one of the Bone Guard. Bigger than plate(): it names a crowd
     *  across a wide frame, not one fighter in a lineup. The notch points down
     *  at who it names; the bar under the words is the side's colour. */
    function armyTag(ctx, x, y, text, accent, a) {
        if (a <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.font = `bold 17px ${B && B.uiFont ? B.uiFont() : 'Inter, sans-serif'}`;
        if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const w = ctx.measureText(text).width + 24, h = 30;
        ctx.fillStyle = 'rgba(6,4,10,0.74)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 4); else ctx.rect(x - w / 2, y - h / 2, w, h);
        ctx.moveTo(x - 8, y + h / 2); ctx.lineTo(x, y + h / 2 + 9); ctx.lineTo(x + 8, y + h / 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillRect(x - w / 2 + 6, y + h / 2 - 4, w - 12, 2);
        ctx.fillStyle = '#f4f1ea';
        ctx.fillText(text, x, y - 2);
        ctx.restore();
    }

    /** A pod's engine, drawn here rather than through paintPod's own thrust,
     *  which puts the glow on the wrong side once the pod is turned (it is
     *  only ever right standing upright on the pad). The flame comes out of
     *  the base, whatever way the nose points. */
    function podBurn(ctx, x, y, ang, s, k) {
        if (k <= 0) return;
        const bx = x - Math.sin(ang) * 30 * s, by = y + Math.cos(ang) * 30 * s;
        const ex = bx - Math.sin(ang) * 46 * s * k, ey = by + Math.cos(ang) * 46 * s * k;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createLinearGradient(bx, by, ex, ey);
        fg.addColorStop(0, 'rgba(255,230,170,0.95)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = fg;
        const nx = Math.cos(ang) * 9 * s, ny = Math.sin(ang) * 9 * s;
        ctx.beginPath(); ctx.moveTo(bx - nx, by - ny); ctx.lineTo(ex, ey); ctx.lineTo(bx + nx, by + ny); ctx.closePath(); ctx.fill();
        ctx.restore();
        glow(ctx, bx, by, 28 * s * k, '255,160,80', 0.8);
    }

    /** The warhead coming down out of the sky over the pad, k from 0 (high,
     *  far off) to 1 (gone behind the hills). Drawn in the castle yard's sky
     *  layer, so it falls behind the hills; it comes down over the open plain
     *  between the pod and the castle, so it is never hidden by the walls and
     *  passes the climbing pod on its way. */
    function escapeWarhead(ctx, k, t) {
        const p = easeIn(k) * 0.5 + k * 0.5;
        const x = lerp(830, 700, p), y = lerp(130, 470, p);
        const ang = Math.atan2(340, -130);
        const dx = Math.cos(ang), dy = Math.sin(ang);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const tg = ctx.createLinearGradient(x, y, x - dx * 240, y - dy * 240);
        tg.addColorStop(0, 'rgba(255,240,200,0.9)'); tg.addColorStop(1, 'rgba(255,160,80,0)');
        ctx.strokeStyle = tg; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - dx * 22, y - dy * 22); ctx.lineTo(x - dx * 240, y - dy * 240); ctx.stroke();
        ctx.restore();
        glow(ctx, x, y, 80 + 170 * k, '255,230,170', 0.35 + 0.4 * k);
        nuke(ctx, x, y, ang, 0.6, t * 1000);
    }

    // The escape's first shot. Trick tells the Giants to go, so they lead;
    // he is the nearest of the three to the camera, so the one talking is
    // the one you can see. They reach the pad one at a time, at either side
    // of the pod and in front of it, so each one's climb in can be seen and
    // they don't pile up on it. [id, from x, y, to x, y, leaves, reaches the pod]
    const ESCAPE_RUN = [
        ['twistedgiant', 1150, 618, 250, 630, 0.2, 2.6],
        ['twistedgiant', 1290, 640, 395, 644, 0.35, 2.95],
        ['lordtrick', 1230, 740, 300, 704, 0.6, 3.3]
    ];
    // Where they climb to: the hatch (the pod stands at 300, 590 at 2.2, its
    // hatch 18 above that), a little low so they go in behind the hull.
    const ESCAPE_HATCH = { x: 300, y: 600 };
    // The Bone Guard out of the gate after them: why the castle is lost, and
    // why they run. They stop well inside the frame, as the camera follows
    // the trio left. [id, from x, y, to x, y, comes out, stops and shoots]
    const ESCAPE_CHASE = [
        ['wheen', 1205, 612, 1110, 652, 0.9, 1.75],
        ['skeleton', 1225, 604, 1165, 700, 1.25, 2.05]
    ];
    const ESCAPE_SHOT_GAP = 0.45, ESCAPE_SHOTS = 4;
    function escapeRunner(i, t) {
        const [, x0, y0, x1, y1, t0, t1] = ESCAPE_RUN[i];
        return walk(t, t0, t1, { x: x0, y: y0 }, { x: x1, y: y1 });
    }
    /** The Bone Guard's bolts, worked out from the clock: each is fired from
     *  where its shooter stopped at a spot just behind Lord Trick, and lands
     *  short. No state, so a seek lands on the same frame as playing through. */
    function escapeBolts(ctx, t) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ESCAPE_CHASE.forEach(([, , , x1, y1, , stop], s) => {
            for (let k = 0; k < ESCAPE_SHOTS; k++) {
                const tf = stop + k * ESCAPE_SHOT_GAP;
                const age = t - tf;
                if (age < 0 || age > 1.2) continue;
                const r = rng(17 + s * 11 + k);
                const tr = escapeRunner(2, tf + 0.3);
                const fx = x1 - 34, fy = y1 - 4;
                const tx = tr.x + 120 + r() * 90, ty = tr.y - 20 + r() * 50;
                const dist = Math.hypot(tx - fx, ty - fy), fly = dist / 1500;
                if (age < fly) {
                    const p = age / fly, hx = lerp(fx, tx, p), hy = lerp(fy, ty, p);
                    const ux = (tx - fx) / dist, uy = (ty - fy) / dist;
                    ctx.strokeStyle = 'rgba(255,170,60,0.95)'; ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - ux * 70, hy - uy * 70); ctx.stroke();
                    glow(ctx, hx, hy, 14, '255,170,60', 0.6);
                } else if (age < fly + 0.3) {
                    const q = (age - fly) / 0.3;
                    glow(ctx, tx, ty, 34 * (1 - q) + 8, '255,150,60', 0.8 * (1 - q));
                }
            }
        });
        ctx.restore();
    }

    // The pod's last stretch onto Doom's hull, in the ship's own units (where
    // paintDoomship carries it: (-78, -34), at 0.55 of the ship's scale): in
    // from under the tail, up over the fin to a hover, turning upright as it
    // slows, then straight down onto the hull. Flying in the ship's units is
    // what makes the hand-over to drawDoomship's own clamped pod seamless.
    // The arc is kept as low as it can go and still pass over the tail fin
    // (its top is at -70; the pod clears it by about 4), and the ship sits a
    // little low in the frame, so the pod never rises under the EARTH-666
    // banner, which is still up while it comes in, even in a short-wide
    // window (the banner's bottom is at about virtual y 285 in 1600x700 and
    // 320 in 1600x600; the pod's top never goes above about 335).
    const HITCH = { p0: [-270, 120], p1: [-300, -122], hover: [-78, -84], at: [-78, -34], fly: 1.0, drop: 0.5 };
    const ESCAPE_HITCH_AT = 13.65;
    const ESCAPE_CLAMP_AT = ESCAPE_HITCH_AT + HITCH.fly + HITCH.drop;
    const ESCAPE_SHIP = { x: 860, y: 580, s: 2.3 };
    function podHitch(u) {
        const H = HITCH;
        if (u < 0) return null;
        // The heading it flies along, as the nose turns up for the drop.
        const endTravel = Math.atan2(H.hover[1] - H.p1[1], H.hover[0] - H.p1[0]) + Math.PI / 2;
        const upright = ease(seg(u, H.fly * 0.75, H.fly + H.drop * 0.6));
        if (u < H.fly) {
            const s = u / H.fly, p = 1 - (1 - s) * (1 - s), q = 1 - p;
            const x = q * q * H.p0[0] + 2 * q * p * H.p1[0] + p * p * H.hover[0];
            const y = q * q * H.p0[1] + 2 * q * p * H.p1[1] + p * p * H.hover[1];
            const dx = 2 * q * (H.p1[0] - H.p0[0]) + 2 * p * (H.hover[0] - H.p1[0]);
            const dy = 2 * q * (H.p1[1] - H.p0[1]) + 2 * p * (H.hover[1] - H.p1[1]);
            const travel = (dx || dy) ? Math.atan2(dy, dx) + Math.PI / 2 : endTravel;
            return { x, y, ang: lerp(travel, 0, upright), thrust: 1 };
        }
        const k = ease(seg(u - H.fly, 0, H.drop));
        return { x: lerp(H.hover[0], H.at[0], k), y: lerp(H.hover[1], H.at[1], k), ang: lerp(endTravel, 0, upright), thrust: 0.5 * (1 - k) + 0.15 };
    }
    const escapeBob = (t) => Math.sin(t * 1.1) * 5;

    // 2. The Doomship, passing Earth-666 on its way to Earth-616.
    //    The first thing the player sees. Space: Doom's ship and its two
    //    warheads (each lit up in turn as he names them), where he is taking
    //    them, and the burnt world below. Then the camera dives through the
    //    atmosphere (out of the peach haze it fades to) onto the siege, with a
    //    tag over each side, so the player knows which army they are about to
    //    fight for, and that the castle is Lord Trick's.
    SCENES.doomship = {
        dur: 14.8, music: 'doom',
        subs: [
            [0.7, 3.9, 'DOCTOR DOOM', 'Two warheads. Either one can burn a whole world.'],
            [4.1, 6.6, 'DOCTOR DOOM', 'And Doom is taking them to Earth-616.'],
            [6.8, 10.0, 'DOCTOR DOOM', 'Below, Earth-666 is still at war over its ashes.'],
            [10.4, 13.8, '', 'The Bone Guard is storming Lord Trick\'s fortress.']
        ],
        setup: () => ({ fx: [] }),
        cues: [
            [0.3, () => snd('repulsorCharge', 100, 0.6)],
            [6.75, () => snd('dash', 60, 0.6)],
            [10.0, () => snd('halloweenBlasterShot', 60)],
            [11.1, () => snd('halloweenBlasterShot', 60)],
            [12.3, () => snd('halloweenBlasterShot', 60)],
            [13.4, () => snd('halloweenBlasterShot', 60)]
        ],
        draw(ctx, t, st, dt) {
            if (t < 9.8) {
                const push = ease(seg(t, 6.6, 9.8));
                const c = { x: lerp(760, 1250, push * 0.9), y: lerp(470, 560, push), z: lerp(1, 3.4, easeIn(seg(t, 6.6, 9.8))) };
                space(ctx, c);
                cam(ctx, c, 0.35, () => planet(ctx, 'e666', 1250, 560, 270, t, { spin: 0.012 }));
                cam(ctx, c, 1, () => {
                    const p = easeOut(seg(t, 0, 6.2));
                    const x = lerp(-320, 820, p), y = 400 + Math.sin(t * 1.3) * 6;
                    drawDoomship(ctx, x, y, 1.3, 0.03, t * 1000, { nukes: 2, thrust: 1 - p * 0.5 });
                    // "Two warheads": slung nose to tail they can pass for one
                    // long missile, so each is ringed in turn as he says it.
                    // Slots as paintDoomship has them: bodies at -46 and 52, y 48.
                    [-46, 52].forEach((cx, i) => {
                        const a = (t - 1.6 - i * 0.45) / 0.9;
                        if (a <= 0 || a >= 1) return;
                        const k = Math.sin(a * Math.PI);
                        const wx = x + Math.cos(0.03) * cx * 1.3 - Math.sin(0.03) * 48 * 1.3;
                        const wy = y + Math.sin(0.03) * cx * 1.3 + Math.cos(0.03) * 48 * 1.3;
                        glow(ctx, wx, wy, 90, '210,255,110', 0.22 * k);
                        ctx.save();
                        ctx.globalCompositeOperation = 'lighter';
                        ctx.strokeStyle = `rgba(220,255,130,${0.85 * k})`;
                        ctx.lineWidth = 2.5;
                        ctx.beginPath(); ctx.ellipse(wx + 5, wy, 78 + 8 * a, 26 + 4 * a, 0.03, 0, TAU); ctx.stroke();
                        ctx.restore();
                    });
                });
                // Into the atmosphere: the haze the next shot comes out of.
                fade(ctx, seg(t, 9.2, 9.8), '#ffcf9a', true);
                // Out of the warning card's dark: the first picture comes up
                // from black with the bars, not lit on its first frame.
                fade(ctx, 1 - seg(t, 0, 0.5));
            } else {
                const u = t - 9.8;
                const c = { x: lerp(840, 900, ease(u / 5)), y: 560, z: lerp(1.02, 1.1, ease(u / 5)) };
                castleYard(ctx, c, t, { battle: true });
                cam(ctx, c, 1, () => {
                    // Lord Trick and his two Giants hold the gate, as they do in
                    // the siege, and as they will run from it in the escape.
                    const gate = [['twistedgiant', 1110, 584], ['twistedgiant', 1330, 588], ['lordtrick', 1220, 614]];
                    const bone = [['halloweengiant', 520, 790], ['wheen', 600, 715], ['lordtreat', 680, 790], ['skeleton', 745, 700]];
                    const burnt = [['hawlo', 1065, 740], ['burntskeleton', 1160, 795], ['burntskeleton', 1005, 820]];
                    gate.concat(bone, burnt).forEach(([id, x, y]) => footShadow(ctx, x, y, id === 'twistedgiant' || id === 'halloweengiant' ? 2 : 1));
                    gate.forEach(([id, x, y], i) => cast(ctx, id, x + Math.sin(t * 1.4 + i) * 3, y, Math.PI - 0.15, {}));
                    bone.forEach(([id, x, y], i) => cast(ctx, id, x + Math.sin(t * 2 + i) * 6, y, -0.05, { state: (Math.floor(t * 3 + i) % 2) ? 'fire' : 'idle', phase: (t * 3 + i) % 1 }));
                    burnt.forEach(([id, x, y], i) => cast(ctx, id, x + Math.sin(t * 2.3 + i) * 6, y, Math.PI + 0.05, { state: (Math.floor(t * 3 + i + 0.5) % 2) ? 'fire' : 'idle', phase: (t * 3 + i) % 1 }));
                    // Bolts across the yard.
                    const r = rng(Math.floor(t * 5));
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    for (let k = 0; k < 5; k++) {
                        const left = r() < 0.5;
                        const x0 = left ? 640 + r() * 100 : 1010 + r() * 120, y0 = 700 + r() * 120;
                        const len = 60 + r() * 60;
                        ctx.strokeStyle = left ? 'rgba(255,170,60,0.95)' : 'rgba(255,90,30,0.95)';
                        ctx.lineWidth = 3;
                        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (left ? len : -len), y0 + (r() - 0.5) * 10); ctx.stroke();
                    }
                    ctx.restore();
                    // Who is who, once the haze has cleared.
                    const a = seg(t, 10.4, 10.9);
                    armyTag(ctx, 640, 628, 'BONE GUARD', '#ffb35c', a);
                    armyTag(ctx, 1085, 688, 'BURNT LEGION', '#ff5a3a', a);
                    armyTag(ctx, 1220, 548, 'LORD TRICK', '#c48bff', a);
                });
                fade(ctx, 1 - seg(u, 0, 0.6), '#ffcf9a', true);
                fade(ctx, seg(t, 14.3, 14.8));
            }
        }
    };

    // 4. The escape: the pod, the warhead, the end of Earth-666, and the
    //    pod's ride on Doom's hull. Five shots: the yard (Trick and the Giants
    //    run for the pod with the Bone Guard shooting after them out of the
    //    castle they have taken); orbit (Doom lets one warhead go); the pad
    //    (the pod lifts as the warhead streaks down); space (the hit, the pod
    //    climbing away, the planet going, the banner over what is left); and
    //    close on the Doomship (the pod settles on the hull, and the ship flies
    //    on: Doom has no idea yet, and finds out when he lands in 'asgard').
    SCENES.escape = {
        dur: 17.9, music: 'doom',
        subs: [
            [0.3, 3.6, 'LORD TRICK', 'The castle is lost! To the pod, both of you, now!'],
            [4.6, 6.6, 'DOCTOR DOOM', 'Vermin. One warhead will do.'],
            [7.6, 9.0, 'LORD TRICK', 'Go, go, GO!'],
            // "Has no idea" rather than "never notices": he finds them as
            // soon as he lands, which is how 'asgard' opens.
            [15.25, 17.85, '', 'Doom has no idea he has passengers.']
        ],
        // Up right after the blast (10.8) so there is time to read it; its
        // dark panel reads fine over the cream flash. Down just before the
        // clamps bite, so the eye is free for that.
        banners: [{ at: 10.9, until: 15.0, title: 'EARTH-666', text: 'Earth-666 is gone. The Bone Guard and the Burnt Legion are no more.', color: '#ff8c1a' }],
        // One particle list per shot (puffs: the launch smoke; fx and deb:
        // the blast; sparks: the clamps), so nothing from one shot can drift
        // into the next, even after a seek (which fires a skipped cue late).
        setup: () => ({ puffs: [], fx: [], deb: [], sparks: [], smoke: 0 }),
        cues: [
            // A shot sound for every bolt in the first shot.
            ...ESCAPE_CHASE.flatMap(ch => Array.from({ length: ESCAPE_SHOTS }, (_, k) => [ch[6] + k * ESCAPE_SHOT_GAP, () => snd('halloweenBlasterShot', 60)])),
            [3.85, () => snd('bluntHit', 60, 0.8)],
            [6.6, () => snd('repulsorShoot', 100, 0.5)],
            [7.6, () => snd('repulsorCharge', 100, 0.8)],
            [9.4, () => boomSound(false)],
            [10.8, (st) => {
                boomSound(true); shake(36);
                burst(st.deb, 800, 560, 70, { sp: 260, life: 3.2, r: 9, c: ['#5a2a1e', '#8e2f3c', '#3d1438', '#d9632e'], drag: 0.85, rock: true });
                burst(st.fx, 800, 560, 90, { sp: 420, life: 1.6, r: 3, c: ['#ffd27a', '#ff8a3a', '#ffffff'], drag: 0.7 });
            }],
            [ESCAPE_CLAMP_AT, (st) => {
                // The clamps bite: a clank and a few sparks, and no shake.
                // The ship does not so much as twitch, and nor does Doom.
                snd('bluntHit', 60, 0.7);
                const S2 = ESCAPE_SHIP;
                burst(st.sparks, S2.x - 78 * S2.s, S2.y + escapeBob(ESCAPE_CLAMP_AT) - 18 * S2.s, 22, { sp: 170, life: 0.55, r: 2, c: ['#fff3c0', '#ffd27a', '#ff9a4a'], drag: 0.3, g: 260 });
            }]
        ],
        draw(ctx, t, st, dt) {
            // Reduced motion: the big white flashes come down to a glow.
            const FL = reduced() ? 0.4 : 1;
            if (t < 4.2) {
                // The camera drifts left with them, toward the pod: in a
                // narrow window the pod and the boarding would otherwise sit
                // right on the left edge.
                const c = { x: lerp(790, 705, ease(seg(t, 0.4, 3.0))), y: 560, z: 1.05 };
                const podOpen = seg(t, 2.4, 2.75) * (1 - seg(t, 3.7, 3.95));
                // The pod is drawn here, not by castleYard, so whoever is
                // climbing in can go behind its hull (into it), while whoever
                // is still running passes in front.
                castleYard(ctx, c, t, { burning: 1, noPod: true });
                cam(ctx, c, 1, () => {
                    const t1 = (i) => ESCAPE_RUN[i][6];
                    // k: the climb, from the step to gone through the hatch.
                    // inside: how far behind the hull they have gone, a
                    // cross-fade over the climb's first part, so nobody jumps
                    // from in front of the pod to behind it in one frame.
                    const boarding = (i) => seg(t, t1(i) - 0.05, t1(i) + 0.4);
                    const inside = (i) => seg(t, t1(i) - 0.05, t1(i) + 0.2);
                    const runner = (i, a, shadow) => {
                        const id = ESCAPE_RUN[i][0];
                        const p = escapeRunner(i, t);
                        // Into the pod: up to the hatch, smaller as they go in.
                        const k = boarding(i);
                        if (k >= 1 || a <= 0) return;
                        const x = lerp(p.x, ESCAPE_HATCH.x, ease(k)), y = lerp(p.y, ESCAPE_HATCH.y, ease(k));
                        if (shadow) footShadow(ctx, x, lerp(p.y, 640, k), id === 'twistedgiant' ? 2 : 1, 1 - k);
                        cast(ctx, id, x, y, Math.PI, { state: p.moving ? 'dash' : 'idle', alpha: (1 - k) * a, scale: 1 - 0.4 * k });
                    };
                    // Behind the pod: whoever is climbing in, at full strength...
                    ESCAPE_RUN.forEach((r, i) => { if (boarding(i) > 0) runner(i, 1, true); });
                    paintPod(ctx, 300, 590, 0, 2.2, { open: podOpen });
                    ESCAPE_CHASE.forEach(([id, x0, y0, x1, y1, t0, t1]) => {
                        if (t < t0) return;
                        const p = walk(t, t0, t1, { x: x0, y: y0 }, { x: x1, y: y1 });
                        const a = seg(t, t0, t0 + 0.35);
                        const ph = t >= t1 ? ((t - t1) / ESCAPE_SHOT_GAP) % 1 : 1;
                        footShadow(ctx, p.x, p.y, 1, a);
                        cast(ctx, id, p.x, p.y, Math.PI, ph < 0.4 ? { state: 'fire', phase: ph / 0.4, alpha: a } : { state: p.moving ? 'walk' : 'idle', alpha: a });
                    });
                    escapeBolts(ctx, t);
                    // ...and in front of it: everyone still running, plus a
                    // copy of each climber fading out over the pod, so the
                    // hull comes up over them instead of cutting in.
                    ESCAPE_RUN.forEach((r, i) => runner(i, 1 - inside(i), boarding(i) <= 0));
                });
                // Out of the fight's results card: up from black.
                fade(ctx, 1 - seg(t, 0, 0.4));
                fade(ctx, seg(t, 3.9, 4.2));
            } else if (t < 7.4) {
                const u = t - 4.2;
                const c = { x: 800, y: lerp(430, 470, ease(u / 3.2)), z: 1.05 };
                space(ctx, c);
                cam(ctx, c, 0.5, () => planet(ctx, 'e666', 820, 1380, 820, t, { spin: 0.004 }));
                cam(ctx, c, 1, () => {
                    drawDoomship(ctx, 760, 330 + Math.sin(t) * 4, 1.5, 0, t * 1000, { nukes: t < 6.6 ? 2 : 1, thrust: 0.25 });
                    if (t >= 6.6) {
                        // The rear warhead lets go and tips nose down; the front
                        // one stays, the one the rest of the story is about.
                        const k = seg(t, 6.6, 7.4);
                        nuke(ctx, 760 - 46 * 1.5, 330 + Math.sin(6.6) * 4 + 48 * 1.5 + easeIn(k) * 420, Math.PI / 2 * easeOut(k), 1.5, t * 1000);
                    }
                });
                fade(ctx, 1 - seg(u, 0, 0.4));
                fade(ctx, seg(t, 7.1, 7.4));
            } else if (t < 9.4) {
                // The pod gets off the ground as the warhead comes down out of
                // the sky behind the castle: just in time, and you can see it.
                const u = t - 7.4;
                const c = { x: 600, y: 560, z: 1.1 };
                const fall = seg(u, 0.45, 1.95);
                castleYard(ctx, c, t, {
                    burning: 1, podY: 580 - easeIn(seg(u, 0.3, 1.7)) * 1100, podThrust: u > 0.25 ? 1 : 0,
                    sky: (g) => { if (fall > 0 && fall < 1) escapeWarhead(g, fall, t); }
                });
                cam(ctx, c, 1, () => {
                    // Thrust smoke on the pad, on the clock: the same smoke at
                    // any frame rate.
                    if (u > 0.25 && u < 1.6) {
                        st.smoke += dt * 50;
                        while (st.smoke >= 1) {
                            st.smoke -= 1;
                            burst(st.puffs, 300, 640, 2, { sp: 120, life: 1.0, r: 7, c: ['rgba(200,190,180,0.5)', 'rgba(255,160,90,0.6)'], a0: Math.PI / 2, spread: 2.6, drag: 0.5, shrink: false });
                        }
                    }
                    stepParts(ctx, st.puffs, dt, false);
                });
                // The sky lighting up under the warhead, then white as it hits.
                fade(ctx, seg(u, 0.9, 1.95) * 0.45 * FL, '#fff1d6');
                fade(ctx, seg(t, 9.05, 9.4) * FL, '#ffffff');
                // The orbit shot went to black: this one comes up out of it.
                fade(ctx, 1 - seg(u, 0, 0.3));
            } else if (t < 13.5) {
                const u = t - 9.4;
                const c = { x: 760, y: 470, z: lerp(1.0, 1.08, ease(u / 4)) };
                space(ctx, c);
                cam(ctx, c, 0.7, () => {
                    // The warhead is in: its fire at the top of the world, and
                    // the cracks running out from it until the whole thing goes.
                    const k = seg(t, 9.45, 10.8);
                    if (t < 11.0) {
                        planet(ctx, 'e666', 800, 560, 240, t, { spin: 0.01, crack: k, crackX: 760, crackY: 360 });
                        glow(ctx, 760, 350, 40 + 70 * k, '255,220,150', 0.9 * (1 - seg(t, 10.8, 11.0)));
                    }
                    stepParts(ctx, st.deb, dt, false);
                    blast(ctx, 800, 560, 240, (t - 10.8) / 2.2, '255,170,90');
                    stepParts(ctx, st.fx, dt, true);
                });
                cam(ctx, c, 1, () => {
                    // The pod, climbing away up and to the left, toward the
                    // Doomship: the blast and its ring come out after it.
                    const kk = seg(t, 9.4, 11.7), p = (kk + kk * kk) / 2;
                    if (kk < 1) {
                        const px = lerp(690, 40, p), py = lerp(275, 30, p);
                        const ang = Math.atan2(-245, -650) + Math.PI / 2;
                        const bx = Math.sin(ang), by = -Math.cos(ang);
                        for (let j = 1; j <= 5; j++) glow(ctx, px - bx * j * 26, py - by * j * 26, 16 - j * 2, '255,190,120', 0.5 - j * 0.08);
                        podBurn(ctx, px, py, ang, 0.9, 1);
                        paintPod(ctx, px, py, ang, 0.9, {});
                    }
                });
                fade(ctx, (1 - seg(u, 0, 0.35)) * FL, '#ffffff');
                fade(ctx, (t >= 10.8 ? 1 - seg(t, 10.8, 11.6) : 0) * 0.9 * FL, '#fff4dc');
                fade(ctx, seg(t, 13.2, 13.5));
            } else {
                // Close on the Doomship, flying on. The pod catches it up from
                // under the tail and settles on the hull behind the fin; the
                // ship never changes, which is the point.
                const u = t - 13.5;
                const c = { x: 800 + u * 240, y: 450, z: 1 };
                space(ctx, c);
                // What is left of Earth-666, burning, falling behind.
                cam(ctx, c, 0.2, () => {
                    glow(ctx, 220, 760, 560, '255,120,50', 0.32);
                    glow(ctx, 220, 760, 170, '255,200,140', 0.25);
                });
                cam(ctx, { x: VW / 2, y: VH / 2, z: 1 }, 1, () => {
                    // Cinders of the planet streaming past: the ship's speed.
                    // Twelve, for the longer wrap below: as many on screen at
                    // 16:9 as the ten had on the old one (rng(666) gives the
                    // first ten the same paths).
                    const rr = rng(666);
                    for (let k = 0; k < 12; k++) {
                        const sp = 160 + rr() * 420, y0 = 130 + rr() * 640, sz = 3 + rr() * 7, ph = rr() * 1900, spin = (rr() - 0.5) * 3;
                        // Wrapped well past both sides (VIEW_SIDE_SPARE plus their size),
                        // so on a wide pane none pops in or out in view.
                        const x = 1920 - ((u * sp + ph) % 2240);
                        ctx.save();
                        ctx.translate(x, y0); ctx.rotate(u * spin + k);
                        ctx.fillStyle = '#3a1a18';
                        ctx.strokeStyle = 'rgba(255,140,60,0.65)'; ctx.lineWidth = 1.2;
                        ctx.beginPath(); ctx.moveTo(-sz, -sz * 0.6); ctx.lineTo(sz * 0.8, -sz); ctx.lineTo(sz, sz * 0.7); ctx.lineTo(-sz * 0.5, sz); ctx.closePath(); ctx.fill(); ctx.stroke();
                        ctx.restore();
                    }
                    const S2 = ESCAPE_SHIP, sy = S2.y + escapeBob(t);
                    const clamped = t >= ESCAPE_CLAMP_AT;
                    drawDoomship(ctx, S2.x, sy, S2.s, 0, t * 1000, { nukes: 1, thrust: 0.55, pod: clamped });
                    const h = clamped ? null : podHitch(t - ESCAPE_HITCH_AT);
                    if (h) {
                        const px = S2.x + h.x * S2.s, py = sy + h.y * S2.s, ps = 0.55 * S2.s;
                        podBurn(ctx, px, py, h.ang, ps, h.thrust);
                        paintPod(ctx, px, py, h.ang, ps, {});
                    }
                    if (clamped) {
                        const q = seg(t, ESCAPE_CLAMP_AT, ESCAPE_CLAMP_AT + 0.5);
                        glow(ctx, S2.x - 78 * S2.s, sy - 18 * S2.s, 50 * (1 - q) + 6, '255,240,200', 0.8 * (1 - q));
                    }
                    stepParts(ctx, st.sparks, dt, true);
                });
                fade(ctx, 1 - seg(u, 0, 0.3));
                fade(ctx, seg(t, 17.5, 17.9));
            }
        }
    };

    // 5. Asgard: the Doomship lands, and Doom finds his passengers.
    //    The pod rode in clamped behind the fin (the escape's last shot). Doom
    //    steps out under the belly, looks up at it, wrenches the hatch open
    //    with a green thread of his power, and Lord Trick and the two Giants
    //    tumble out at his feet and beg. Each line has about a second for every
    //    15 letters, and the action is paced to the lines: the first cut put
    //    three long lines in nine seconds, which no one could read.
    //    No Nullifier here: a round from it would leave nothing of the pod,
    //    and the next scene is where it is shown.
    const AS_HATCH = { x: 905, y: 712 };     // under the belly, where Doom steps out
    const AS_DOOM = { x: 640, y: 770 };      // where he stops and looks up
    const AS_POD = { x: 900 - 78 * 1.6, y: 600 - 34 * 1.6 - 7 };   // the pod's hatch, ship parked
    // Where the three land, facing him: Trick nearest, the Giants a step back
    // and apart, so nobody stands inside anybody or in front of the warhead.
    const AS_SPOTS = [['lordtrick', 795, 782, 1.4], ['twistedgiant', 985, 768, 1.25], ['twistedgiant', 1135, 818, 1.25]];
    /** Angle a turned toward b by k (0-1), the short way round, so a figure
     *  turning from left to up-right turns through up, not all the way round. */
    const asTurnTo = (a, b, k) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU - Math.PI) * clamp(k, 0, 1);
    SCENES.asgard = {
        dur: 16.2, music: 'doom',
        subs: [
            // Nothing on screen says where we are until the signal names it,
            // so the narrator does, while the ship comes down.
            [0.5, 3.0, '', 'Asgard. The Doomship comes in to land.'],
            [3.15, 6.2, 'DOCTOR DOOM', 'Something has fastened itself to Doom\'s hull.'],
            [7.3, 10.8, 'LORD TRICK', 'Mercy, my lord! We are all that is left of Earth-666!'],
            [11.0, 12.7, 'DOCTOR DOOM', 'Then serve Doom, and live.'],
            // "Super Zeroes" is his sneer: the heroes are named beside it so a
            // first-time player knows who he means.
            [12.85, 15.85, 'DOCTOR DOOM', 'Help me crush the heroes, these "Super Zeroes".']
        ],
        setup: () => ({ fx: [], order: [{ i: -1 }, { i: 0 }, { i: 1 }, { i: 2 }] }),
        cues: [
            [2.6, () => { shake(8); snd('bluntHit', 60, 0.6); }],     // touchdown
            [6.0, () => snd('zap', 80, 0.9)],                         // Doom takes hold of the hatch
            [6.75, () => snd('bluntHit', 60, 1.4)],                   // it clangs open
            [6.95, () => snd('dash', 60)],                            // out they come
            [8.15, () => { snd('bluntHit', 60, 0.5); shake(4); }]     // the Giants hit the deck
        ],
        draw(ctx, t, st, dt) {
            // One slow push, from the landing onto the four of them.
            const k = ease(seg(t, 2.8, 16.2));
            const c = { x: lerp(820, 805, k), y: lerp(560, 655, k), z: lerp(1, 1.22, k) };
            asgardPad(ctx, c, t);
            cam(ctx, c, 1, () => {
                const land = easeOut(seg(t, 0, 2.6));
                const sx = 900, sy = lerp(180, 600, land);
                // The ship's shadow on the pad, darkening as it comes down.
                ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.3 * land})`;
                ctx.beginPath(); ctx.ellipse(900, 760, 260 * (0.6 + 0.4 * land), 40, 0, 0, TAU); ctx.fill();
                const podOpen = seg(t, 6.65, 7.05);
                drawDoomship(ctx, sx, sy, 1.6, 0, t * 1000, { nukes: 1, thrust: t < 2.8 ? 1 - land * 0.7 : 0.08, pod: true, podOpen });
                if (t < 3.0 && Math.random() < 0.6) burst(st.fx, sx - 250, 740, 3, { sp: 160, life: 1, r: 8, c: ['rgba(240,220,170,0.4)'], spread: 3, a0: 0, drag: 0.5 });
                stepParts(ctx, st.fx, dt, false);
                // Something alive in the pod: a slow violet pulse from the
                // moment Doom looks up until the hatch opens, so the eye finds
                // the pod as he speaks about it.
                const stir = seg(t, 3.3, 3.9) * (1 - seg(t, 6.7, 7.2));
                if (stir > 0) glow(ctx, AS_POD.x, AS_POD.y, 54 + (reduced() ? 0 : 8 * Math.sin(t * 5)), '205,150,255', 0.65 * stir);

                // Doom's heading: left, away from the hatch; up at the pod
                // once he stops; round to Trick once the three are down.
                const toPod = facing(AS_DOOM, AS_POD), toTrick = facing(AS_DOOM, { x: AS_SPOTS[0][1], y: AS_SPOTS[0][2] });
                const dAng = asTurnTo(asTurnTo(Math.PI, toPod, ease(seg(t, 3.6, 4.1))), toTrick, ease(seg(t, 7.6, 8.0)));
                // Out from the hatch, and (as he offers them the deal) one
                // step toward them, so the last five seconds are not a still.
                const dp = t < 12.9 ? walk(t, 2.95, 4.2, AS_HATCH, AS_DOOM) : walk(t, 12.9, 13.7, AS_DOOM, { x: AS_DOOM.x + 45, y: AS_DOOM.y + 4 });
                // The grip: his hand lights, a green thread runs to the hatch
                // and pulls it open. A thread, not a round, so it never reads
                // as the Nullifier firing.
                const grip = seg(t, 5.9, 6.3) * (1 - seg(t, 6.85, 7.2));
                const hand = { x: dp.x + Math.cos(dAng) * 38, y: dp.y + Math.sin(dAng) * 38 };

                // The cast, nearest drawn last (the three cross Doom's depth
                // on the way down). The list is the scene's own, refilled in
                // place each frame.
                const order = st.order;
                order.forEach(o => {
                    if (o.i < 0) { o.y = dp.y; o.on = t > 2.8; return; }
                    const f = seg(t, 6.95 + o.i * 0.16, 7.85 + o.i * 0.16);
                    o.y = lerp(AS_POD.y, AS_SPOTS[o.i][2], f);
                    o.on = f > 0;
                });
                order.sort((a, b) => a.y - b.y);
                order.forEach(o => {
                    if (!o.on) return;
                    if (o.i < 0) {
                        // Out of the belly hatch in its light, then a few steps left.
                        const hl = seg(t, 2.6, 2.85) * (1 - seg(t, 3.3, 3.8));
                        if (hl > 0) glow(ctx, AS_HATCH.x, AS_HATCH.y - 30, 80, '170,255,190', 0.5 * hl);
                        const a = seg(t, 2.8, 3.2);
                        footShadow(ctx, dp.x, dp.y, 1.4, a);
                        cast(ctx, 'drdoom', dp.x, dp.y, dAng, { scale: 1.4, state: dp.moving ? 'walk' : 'idle', rim: '#c8ffd8', alpha: a });
                        return;
                    }
                    const i = o.i;
                    const [id, x, y, s] = AS_SPOTS[i];
                    // Out of the hatch and down to the deck in a hop, growing
                    // steadily as they come forward off the hull (from the
                    // pod's size, not at once), then cowering. The Giants'
                    // sprite is twice the size, so they start at about half
                    // Trick's share: all three squeeze out at the pod's size.
                    const t0 = 6.95 + i * 0.16;
                    const f = seg(t, t0, t0 + 0.9);
                    const px = lerp(AS_POD.x, x, f), py = o.y - Math.sin(f * Math.PI) * 60;
                    footShadow(ctx, x, y, s * (id === 'twistedgiant' ? 2 : 1), f * f);
                    // They shake until Doom says they will live.
                    const shiver = f >= 1 ? Math.sin(t * 38 + i * 2.1) * 1.8 * (1 - seg(t, 11.0, 11.8)) : 0;
                    const leap = facing(AS_POD, { x, y });
                    const ang = asTurnTo(leap, Math.PI, seg(t, t0 + 0.9, t0 + 1.1));
                    cast(ctx, id, px + shiver, py, ang, { scale: s * lerp(id === 'twistedgiant' ? 0.22 : 0.4, 1, f), state: f < 1 ? 'dash' : 'idle', alpha: seg(f, 0, 0.2) });
                });

                if (grip > 0) {
                    glow(ctx, hand.x, hand.y, 26 + 26 * grip, '130,255,150', 0.7 * grip);
                    glow(ctx, AS_POD.x, AS_POD.y, 40, '130,255,150', 0.7 * grip);
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.strokeStyle = `rgba(150,255,170,${0.75 * grip})`;
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    const dx = AS_POD.x - hand.x, dy = AS_POD.y - hand.y, len = Math.hypot(dx, dy);
                    for (let s = 0; s <= 24; s++) {
                        const u = s / 24;
                        const w = Math.sin(u * 9 - t * 18) * 7 * Math.sin(u * Math.PI);
                        const x = hand.x + dx * u - dy / len * w, y = hand.y + dy * u + dx / len * w;
                        if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y);
                    }
                    ctx.stroke();
                    ctx.restore();
                }
            });
            fade(ctx, 1 - seg(t, 0, 0.5));
            fade(ctx, seg(t, 15.8, 16.2));
        }
    };

    // 6. Gearing up: the Nullifier, the portals, the twisted, the Winter Soldier.
    //    Two shots. A close-up on the Nullifier while Doom names it (it is
    //    what kills in fight 7 and the aftermath, so it gets its own time).
    //    Then the pad, wide: Thanos says why he is in this (the heroes are his
    //    enemies too) and opens the Space Stone's portals; everyone the heroes
    //    fight next walks out and gets a name plate, so a first-time player
    //    knows who is who before fight 1; Doom calls up his twisted copies
    //    behind him; and Red Skull hauls Bucky through and turns him.
    //    Unless the player turned Bucky already, as Red Skull, before the
    //    event (data.buckyTurned, the owner's ask of 2026-11-06): then he is
    //    the Winter Soldier before the scene starts, walks through at Red
    //    Skull's side on his own feet, and there is no turning (GU_END_TURNED).
    //    The front line, the portals and Red Skull keep inside x 350-1250, so
    //    a narrow window (which crops the sides) still shows every one of them,
    //    and the front line's names sit high enough to clear the bottom bar in
    //    a short, wide one (1600 x 700).
    const GEARUP_VILLAINS = ['killmonger', 'namor', 'loki', 'ragnarok', 'venom', 'mandarin', 'laufey', 'stane', 'blonsky'];
    const GU_PORTALS = [{ x: 350, y: 720 }, { x: 500, y: 800 }, { x: 1100, y: 800 }, { x: 1250, y: 720 }];
    // Arrival i comes out of portal GU_FROM[i] and walks to front-line slot
    // GU_SLOT[i]: left side, right side, in turn, from the outside in, so
    // nobody walks across anybody already standing.
    const GU_FROM = [0, 3, 1, 2, 0, 3, 1, 2, 1];
    const GU_SLOT = [0, 8, 1, 7, 2, 6, 3, 5, 4];
    const guSlot = (s) => ({ x: 350 + s * 112.5, y: 842 + (s % 2) * 26 });
    // Lord Trick, Doom and Thanos in the middle, the Giants at their backs,
    // and the twisted three right behind Doom: his own, at his shoulder.
    const GU_GIANTS = [[560, 662], [1045, 655]];
    const GU_TWISTED = [['twistedfox', 690, 642], ['twistedjonesy', 800, 628], ['twistedposeidon', 910, 642]];
    const GU_DOOM = { x: 800, y: 706 }, GU_TRICK = { x: 680, y: 726 }, GU_THANOS = { x: 925, y: 718 };
    const GU_RS_PORTAL = { x: 1235, y: 772 }, GU_RS = { x: 1105, y: 786 };
    // Bucky, a step behind Red Skull's back while he is hauled along.
    const GU_BUCKY_OFF = { x: 64, y: 12 };
    // How long the scene runs: with the turn, and without it (data.buckyTurned).
    const GU_END = 18.6, GU_END_TURNED = 17.8;
    /** A name plate over or under someone who has just come in, in the
     *  in-game plate's shape (plate()) but a size up and fading in, so it
     *  still reads in a small window. Widths are measured once per name. */
    function guPlate(ctx, st, x, y, text, color, a) {
        if (a <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.font = `bold 16px ${B && B.uiFont ? B.uiFont() : 'Inter, sans-serif'}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const w = st.plateW[text] || (st.plateW[text] = ctx.measureText(text).width);
        ctx.fillStyle = 'rgba(0,0,0,0.62)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - w / 2 - 8, y - 11, w + 16, 22, 4); else ctx.rect(x - w / 2 - 8, y - 11, w + 16, 22);
        ctx.fill();
        ctx.fillStyle = color || '#ffffff';
        ctx.fillText(text, x, y + 1);
        ctx.restore();
    }
    SCENES.gearup = {
        dur: GU_END, music: 'doom',
        subs: (d) => [
            [0.4, 2.0, 'DOCTOR DOOM', 'The Ultimate Nullifier.'],
            [2.1, 5.7, 'DOCTOR DOOM', 'The deadliest weapon there ever was, and ever will be.'],
            [6.3, 10.0, 'THANOS', 'The heroes are my enemies too. Come through, all of you.'],
            // "Copies": the real Commander Fox is called in with the heroes in
            // the very next scene, so these must not read as Fox gone bad.
            [10.25, 13.65, 'DOCTOR DOOM', 'And from the dark, twisted copies of my own making.'],
            ...(d && d.buckyTurned
                // Turned already (the player did it, as Red Skull): he is
                // presented, not turned.
                ? [[13.85, 17.3, 'RED SKULL', 'HYDRA is here, Doctor. And so is the Winter Soldier.']]
                : [[13.85, 15.2, 'RED SKULL', 'Sergeant Barnes.'],
                   [15.4, 17.5, 'RED SKULL', 'You are the Winter Soldier now.']])
        ],
        // pos and order are refilled in place every frame (the walkers' depth
        // sort); names and plate widths are looked up once.
        setup: (d) => {
            const turned = !!(d && d.buckyTurned);
            // frame() reads def.dur every frame (as the Snap's setup does).
            SCENES.gearup.dur = turned ? GU_END_TURNED : GU_END;
            return { turned, end: SCENES.gearup.dur, fx: [], plateW: {}, names: {}, pos: GEARUP_VILLAINS.map(() => ({ x: 0, y: 0, moving: false, on: false, t0: 0 })), order: GEARUP_VILLAINS.map((_, i) => i) };
        },
        cues: [
            [0.6, () => snd('repulsorCharge', 120, 0.5)],
            [7.0, () => snd('zap', 80, 0.7)],                       // the portals open
            [10.9, () => { snd('zap', 80, 0.5); shake(5); }],        // Doom's summons
            [12.85, () => snd('zap', 80, 0.9)],                      // Red Skull's portal
            // The turn: a jolt, not a blow (a neck snap here read as Red Skull
            // killing him).
            [15.3, (st) => { if (st.turned) return; snd('zap', 100, 0.6); shake(6); burst(st.fx, GU_RS.x + GU_BUCKY_OFF.x, GU_RS.y + GU_BUCKY_OFF.y, 40, { sp: 200, life: 0.9, r: 2.4, c: ['#ff3b2f', '#ffffff', '#c0c8d0'], drag: 0.6 }); }]
        ],
        draw(ctx, t, st, dt) {
            if (t < 6.0) {
                const c = { x: 800, y: 660, z: lerp(1.9, 2.15, ease(t / 6.0)) };
                asgardPad(ctx, c, t);
                cam(ctx, c, 1, () => {
                    const ch = seg(t, 0.4, 4.6);
                    footShadow(ctx, 800, 700, 1.6);
                    cast(ctx, 'drdoom', 800, 700, -0.5, { scale: 1.6, state: 'idle', charge: ch, rim: '#c8ffd8' });
                    glow(ctx, 800 + Math.cos(-0.5) * 34, 700 + Math.sin(-0.5) * 34, 50 + 80 * ch, '130,255,140', 0.5 + 0.4 * ch);
                });
                fade(ctx, 1 - seg(t, 0, 0.4));
                fade(ctx, seg(t, 5.7, 6.0) * 0.8);
                return;
            }
            const c = { x: 800, y: 672, z: lerp(1.02, 1.06, ease(seg(t, 6.0, st.end))) };
            const nm = (id) => st.names[id] || (st.names[id] = name(id));
            asgardPad(ctx, c, t);
            cam(ctx, c, 1, () => {
                // Thanos's gauntlet: lit from his line, brightest as the
                // portals open, out once they close.
                const tAng = Math.PI / 2 + 0.35;
                const gaunt = { x: GU_THANOS.x + Math.cos(tAng) * 34, y: GU_THANOS.y + Math.sin(tAng) * 34 };
                const sp = seg(t, 6.3, 7.0) * (1 - seg(t, 11.4, 12.2));
                const open = seg(t, 7.0, 7.6) * (1 - seg(t, 11.4, 12.0));

                // ── The back: the Giants, and Doom's twisted three. ──
                GU_GIANTS.forEach(([x, y]) => {
                    footShadow(ctx, x, y, 2);
                    cast(ctx, 'twistedgiant', x, y, Math.PI / 2 + (x < 800 ? 0.25 : -0.25), {});
                });
                GU_TWISTED.forEach(([id, x, y], i) => {
                    const t0 = 11.0 + i * 0.4;
                    portal(ctx, x, y - 10, 46, seg(t, t0 - 0.3, t0 + 0.1) * (1 - seg(t, t0 + 0.8, t0 + 1.3)), t * 1000, 'twisted');
                    if (t < t0) return;
                    const a = seg(t, t0, t0 + 0.5);
                    footShadow(ctx, x, y, 1, a);
                    cast(ctx, id, x, y, Math.PI / 2, { alpha: a });
                });

                // ── The Space Stone's portals. ──
                GU_PORTALS.forEach(p => portal(ctx, p.x, p.y - 40, 70, open, t * 1000, 'space'));

                // ── The middle: Lord Trick, Doom, Thanos. ──
                footShadow(ctx, GU_TRICK.x, GU_TRICK.y, 1.15);
                cast(ctx, 'lordtrick', GU_TRICK.x, GU_TRICK.y, Math.PI / 2 + 0.2, { scale: 1.15 });
                // Doom faces his army, turns to his own as he calls them up
                // behind him, and turns back.
                const summon = seg(t, 10.4, 10.9) * (1 - seg(t, 12.5, 13.0));
                const dAng = asTurnTo(Math.PI / 2 + 0.15, -Math.PI / 2, ease(summon));
                footShadow(ctx, GU_DOOM.x, GU_DOOM.y, 1.25);
                cast(ctx, 'drdoom', GU_DOOM.x, GU_DOOM.y, dAng, { scale: 1.25, rim: '#c8ffd8' });
                // The crowd's sprites come from a cache that has no charge, so
                // the power in his hand is a glow of its own.
                const pw = seg(t, 10.6, 11.0) * (1 - seg(t, 12.2, 12.7));
                if (pw > 0) glow(ctx, GU_DOOM.x + Math.cos(dAng) * 36, GU_DOOM.y + Math.sin(dAng) * 36, 40 + 40 * pw, '130,255,140', 0.7 * pw);
                footShadow(ctx, GU_THANOS.x, GU_THANOS.y, 1.3);
                cast(ctx, 'thanos', GU_THANOS.x, GU_THANOS.y, tAng, { scale: 1.3 });
                glow(ctx, gaunt.x, gaunt.y, 50 + 50 * sp, '90,150,255', 0.55 * sp);

                // ── Red Skull hauls Bucky through, and turns him. ──
                portal(ctx, GU_RS_PORTAL.x, GU_RS_PORTAL.y - 40, 64, seg(t, 12.8, 13.2) * (1 - seg(t, 14.6, 15.2)), t * 1000, 'space');
                let rsPlate = null;
                if (t > 13.1) {
                    const p = walk(t, 13.1, 14.4, GU_RS_PORTAL, GU_RS);
                    const a = seg(t, 13.1, 13.4);
                    // He drags Bucky (who comes out a beat behind him, limp,
                    // pointed back at the hand that has him), then lets go,
                    // turns on him, and does it.
                    const b = { x: p.x + GU_BUCKY_OFF.x, y: p.y + GU_BUCKY_OFF.y };
                    // With the Soldier already his, he turns from the portal to
                    // face the heroes' way rather than to the man behind him.
                    const rAng = asTurnTo(Math.PI, st.turned ? Math.PI / 2 + 0.3 : facing(GU_RS, b), ease(seg(t, 14.4, 14.75)));
                    footShadow(ctx, p.x, p.y, 1.15, a);
                    cast(ctx, 'redskull', p.x, p.y, rAng, { scale: 1.15, state: p.moving ? 'walk' : 'idle', alpha: a });
                    if (st.turned) {
                        // The Winter Soldier at his back, walking, not dragged,
                        // and turning with him to face Doom's enemies.
                        const ba = seg(t, 13.3, 13.6);
                        const wsAng = asTurnTo(facing(b, p), Math.PI / 2 + 0.2, ease(seg(t, 14.55, 15.0)));
                        footShadow(ctx, b.x, b.y, 1.1, ba);
                        cast(ctx, 'wintersoldier', b.x, b.y, wsAng, { scale: 1.1, state: p.moving ? 'walk' : 'idle', alpha: ba });
                        rsPlate = { p, b, a, ba };
                    } else {
                        const ba = seg(t, 13.3, 13.6);
                        const swap = seg(t, 15.3, 15.8);
                        const limp = p.moving ? facing(b, p) + Math.sin(t * 6) * 0.25 : facing(b, p);
                        const wsAng = asTurnTo(facing(b, p), facing(b, GU_DOOM), ease(seg(t, 16.0, 16.6)));
                        // The turning: red light in Red Skull's hand and on Bucky,
                        // a flash, and the Winter Soldier where he stood.
                        const charge = seg(t, 14.8, 15.3) * (1 - seg(t, 15.3, 15.9));
                        if (charge > 0) {
                            glow(ctx, p.x + Math.cos(rAng) * 34, p.y + Math.sin(rAng) * 34, 40, '255,60,50', 0.7 * charge);
                            glow(ctx, b.x, b.y, 70, '255,60,50', 0.45 * charge);
                        }
                        footShadow(ctx, b.x, b.y, 1.1, ba);
                        if (swap < 1) cast(ctx, 'bucky', b.x, b.y, limp, { scale: 1.1, alpha: ba * (1 - swap) });
                        if (swap > 0) cast(ctx, 'wintersoldier', b.x, b.y, wsAng, { scale: 1.1, alpha: swap });
                        if (t > 15.25 && t < 16.1) glow(ctx, b.x, b.y, 100, '255,60,50', (reduced() ? 0.3 : 0.65) * (1 - seg(t, 15.3, 16.1)));
                        rsPlate = { p, b, a, ba };
                    }
                }

                // ── The villains walk out, one after another, into a line. ──
                // Sorted by depth each frame (in the scene's own arrays), so a
                // walker never paints over someone already standing in front.
                GEARUP_VILLAINS.forEach((id, i) => {
                    const o = st.pos[i];
                    const t0 = 7.6 + i * 0.42;
                    const p = walk(t, t0, t0 + 1.4, GU_PORTALS[GU_FROM[i]], guSlot(GU_SLOT[i]));
                    o.x = p.x; o.y = p.y; o.moving = p.moving; o.on = t >= t0; o.t0 = t0;
                });
                st.order.sort((a, b) => st.pos[a].y - st.pos[b].y);
                st.order.forEach(i => {
                    const o = st.pos[i];
                    if (!o.on) return;
                    const id = GEARUP_VILLAINS[i];
                    const from = GU_PORTALS[GU_FROM[i]], to = guSlot(GU_SLOT[i]);
                    const a = seg(t, o.t0, o.t0 + 0.3);
                    footShadow(ctx, o.x, o.y, 1, a);
                    cast(ctx, id, o.x, o.y, o.moving ? facing(from, to) : -Math.PI / 2, { state: o.moving ? 'walk' : 'idle', alpha: a, flat: perfLow() });
                });

                // Thanos's hand on the portals: a spark of the Stone's blue
                // flies from the gauntlet to each spot, and the portal opens
                // where it lands, so it is plain whose doing they are.
                const fly = seg(t, 6.6, 7.05);
                if (fly > 0 && fly < 1) {
                    ctx.fillStyle = '#e6f2ff';
                    GU_PORTALS.forEach(p => {
                        const mx = (gaunt.x + p.x) / 2, my = Math.min(gaunt.y, p.y) - 110;
                        // The spark and a short tail behind it.
                        for (let k = 0; k < 4; k++) {
                            const q = clamp(ease(fly) - k * 0.05, 0, 1), r = 1 - q;
                            const x = r * r * gaunt.x + 2 * r * q * mx + q * q * p.x;
                            const y = r * r * gaunt.y + 2 * r * q * my + q * q * (p.y - 40);
                            if (!k) glow(ctx, x, y, 28, '120,180,255', 0.9);
                            ctx.globalAlpha = 1 - k * 0.25;
                            ctx.beginPath(); ctx.arc(x, y, 4.5 - k, 0, TAU); ctx.fill();
                        }
                        ctx.globalAlpha = 1;
                    });
                }
                stepParts(ctx, st.fx, dt, true);

                // ── The names, over everything. ──
                st.order.forEach(i => {
                    const o = st.pos[i];
                    if (o.on) guPlate(ctx, st, o.x, o.y + 44, nm(GEARUP_VILLAINS[i]), '#ffffff', seg(t, o.t0 + 0.15, o.t0 + 0.5));
                });
                // The middle one a row higher: three long names side by side
                // would run into each other.
                GU_TWISTED.forEach(([id, x, y], i) => guPlate(ctx, st, x + (i - 1) * 14, y - (i === 1 ? 72 : 46), nm(id), '#d4ffb0', seg(t, 11.3 + i * 0.4, 11.7 + i * 0.4)));
                // Thanos is new to the story here and speaks, so he is named
                // as his line starts. Under his feet: over his head the plate
                // would sit on Twisted Poseidon's.
                guPlate(ctx, st, GU_THANOS.x, GU_THANOS.y + 54, nm('thanos'), '#ffffff', seg(t, 6.3, 6.7));
                if (rsPlate) {
                    const { p, b, a, ba } = rsPlate;
                    // Low and left enough to clear the right Giant's hand.
                    guPlate(ctx, st, p.x - 36, p.y - 42, nm('redskull'), '#ffffff', a);
                    // One name out before the other comes in: crossfaded,
                    // the two read as neither.
                    if (st.turned) {
                        guPlate(ctx, st, b.x + 30, b.y - 50, nm('wintersoldier'), '#ffffff', ba);
                    } else {
                        guPlate(ctx, st, b.x + 30, b.y - 50, nm('bucky'), '#ffffff', ba * (1 - seg(t, 15.3, 15.45)));
                        guPlate(ctx, st, b.x + 30, b.y - 50, nm('wintersoldier'), '#ffffff', seg(t, 15.55, 15.9));
                    }
                }
            });
            fade(ctx, 1 - seg(t, 6.0, 6.35));
            fade(ctx, seg(t, st.end - 0.4, st.end));
        }
    };

    // 7. The signal: Fury calls everyone in.
    //  Two pictures on the holo table, each one what Fury is saying as he says
    //  it. First Asgard, with Doom on it in his green and the villains popping
    //  up round him in red (the signal); then the team, called up one hologram
    //  at a time with a name under each, Cody and Fox last, on their own line
    //  (the roll call). The names matter: the pick card comes straight after
    //  and asks the player to choose one of these people. Fury himself is in
    //  the room, so the roll call is everyone else.
    //  Kept inside the middle ~1050 px of the frame, so a narrow pane (which
    //  crops the sides) still shows Fury, the whole table and every name.
    const SIGNAL_TABLE = { x: 900, y: 712 };
    const SIGNAL_FURY = { x: 440, y: 736 };
    const SIGNAL_HOLO = 'rgba(90,190,255,0.55)';
    // On Asgard with Doom: the ones the player just watched arrive in the
    // gearing-up scene. [id, x, y, appears at (s)], drawn back to front.
    const SIGNAL_VILLAINS = [
        ['thanos', 790, 622, 3.0], ['redskull', 1010, 622, 3.25], ['lordtrick', 700, 652, 3.5], ['loki', 1100, 652, 3.75],
        ['killmonger', 640, 676, 4.0], ['venom', 1160, 676, 4.25], ['namor', 780, 690, 4.5], ['mandarin', 1020, 690, 4.75]
    ];
    const SIGNAL_DOOM = { x: 900, y: 662, at: 0.9 };
    const SIGNAL_CALL = 6.35;        // the first hologram of the roll call
    const SIGNAL_CLONES = ['cody', 'fox'];
    const SIGNAL_CLONES_AT = 8.0;    // with "And Commander Cody and Commander Fox."
    const SIGNAL_ASSEMBLE = 10.45;   // "Avengers... assemble."

    /** The name the fighter goes by in the arena ("Iron Man", not the suit's
     *  mark), as the in-fight name tags read. */
    const callName = (id) => { const d = desc(id); return d && d.arenaName ? String(d.arenaName) : name(id); };

    /** A hologram's name tag: the in-game plate's shape, in the holo's blue,
     *  at `a` opacity. Inter, as the pick card's tiles are, so the same name
     *  reads the same way on both. */
    function holoName(ctx, x, y, text, a, rgb) {
        if (a <= 0.01) return;
        const col = rgb || '150,215,255';
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.font = `bold 13px ${B && B.uiFont ? B.uiFont() : 'Inter, sans-serif'}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const w = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(2,10,24,0.72)';
        ctx.strokeStyle = `rgba(${col},0.55)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - w / 2 - 7, y - 9, w + 14, 18, 3); else ctx.rect(x - w / 2 - 7, y - 9, w + 14, 18);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = `rgb(${col})`;
        ctx.fillText(text, x, y + 0.5);
        ctx.restore();
    }

    /** The roll call's grid: `perRow` across, the first row at the back (top),
     *  every other row shifted half a place so no name sits under the one
     *  behind it. The clone commanders get the front row to themselves, so
     *  "and Commander Cody and Commander Fox" has its own place to land. */
    function signalGrid(ids, cx, top, gapX, gapY, perRow) {
        const main = ids.filter(id => !SIGNAL_CLONES.includes(id));
        const clones = ids.filter(id => SIGNAL_CLONES.includes(id));
        const rows = [];
        for (let i = 0; i < main.length; i += perRow) rows.push(main.slice(i, i + perRow));
        if (clones.length) rows.push(clones);
        const out = [];
        rows.forEach((row, r) => {
            const cl = clones.length && r === rows.length - 1;
            // Their two names are the longest on the table: a wider step.
            const gx = cl ? gapX * 1.3 : gapX;
            const shift = cl || rows.length < 2 ? 0 : r % 2 ? gapX / 4 : -gapX / 4;
            row.forEach((id, k) => out.push({ id, x: cx + (k - (row.length - 1) / 2) * gx + shift, y: top + r * gapY, clone: cl }));
        });
        return out;
    }

    /** Asgard on the holo: the domed towers the player has just seen, the
     *  place's name over them, Doom in the middle with the signal pulsing off
     *  him, and the villains appearing round him one after another. `a` fades
     *  the whole picture out when the roll call takes the table. */
    function signalAsgard(ctx, t, a) {
        const T = SIGNAL_TABLE, D = SIGNAL_DOOM;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(110,200,255,0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(T.x, T.y - 52, 330, 54, 0, 0, TAU); ctx.stroke();
        for (let k = 0; k < 9; k++) {
            const w = 24, x = T.x - 280 + k * 66 - w / 2, h = 70 + (k * 37) % 110, base = T.y - 92;
            ctx.beginPath();
            ctx.moveTo(x, base); ctx.lineTo(x, base - h);
            ctx.arc(x + w / 2, base - h, w / 2, Math.PI, 0);
            ctx.lineTo(x + w, base);
            ctx.stroke();
        }
        // The signal: a red ring going out across the holo's floor from Doom,
        // over and over, from the moment the scene opens.
        for (let j = 0; j < 2; j++) {
            const ph = (((t - 0.5) / 1.4 + j * 0.5) % 1 + 1) % 1;
            if (t < 0.5 + j * 0.7) continue;
            ctx.strokeStyle = `rgba(255,70,60,${0.75 * (1 - ph)})`;
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.ellipse(D.x, D.y + 14, 20 + 300 * ph, (20 + 300 * ph) * 0.17, 0, 0, TAU); ctx.stroke();
        }
        ctx.restore();
        // The place's name, over the towers.
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        ctx.font = `700 20px ${B && B.canvasFont ? B.canvasFont() : 'Orbitron'}, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
        ctx.fillStyle = 'rgba(170,225,255,0.95)';
        ctx.fillText('ASGARD', T.x, T.y - 300);
        ctx.restore();
        // Doom, and the villains round him, as holograms.
        const figs = [];
        SIGNAL_VILLAINS.forEach(([id, x, y, at]) => figs.push({ id, x, y, at, doom: false }));
        figs.push({ id: 'drdoom', x: D.x, y: D.y, at: D.at, doom: true });
        figs.sort((p, q) => p.y - q.y);
        figs.forEach(f => {
            const k = seg(t, f.at, f.at + 0.35);
            if (k <= 0) return;
            const rise = (1 - easeOut(k)) * 18;
            // A flash where each one comes up, so the eye goes to it.
            glow(ctx, f.x, f.y, f.doom ? 90 : 60, f.doom ? '120,255,150' : '255,80,60', 0.5 * (1 - seg(t, f.at, f.at + 0.6)) * a);
            cast(ctx, f.id, f.x, f.y + rise, Math.PI / 2, { scale: f.doom ? 1.0 : 0.75, alpha: a * k * 0.92, tint: f.doom ? 'rgba(110,255,140,0.55)' : 'rgba(255,70,55,0.55)', flat: true });
        });
        // His full name, as his lines are signed (DOCTOR DOOM), not the arena's "Doom".
        holoName(ctx, D.x, D.y + 60, name('drdoom'), a * seg(t, D.at + 0.2, D.at + 0.6), '150,255,170');
    }

    SCENES.signal = {
        dur: 12.8, music: 'avengers',
        // Each line is one thought, at a pace a first-time player can read
        // (about 15 letters a second), and each lands with its picture.
        subs: [
            [0.4, 2.7, 'NICK FURY', 'That signal out of Asgard is Doom.'],
            [2.85, 6.0, 'NICK FURY', 'And every villain we ever put down is with him.'],
            [6.2, 7.7, 'NICK FURY', 'Get me every Avenger.'],
            [7.8, 10.2, 'NICK FURY', 'And Commander Cody and Commander Fox.'],
            [SIGNAL_ASSEMBLE, 12.4, 'NICK FURY', 'Avengers... assemble.']
        ],
        setup: (data) => {
            const ids = ((data && data.team) || []).filter(id => id !== 'fury');
            const spots = signalGrid(ids, SIGNAL_TABLE.x, 380, 124, 90, 7);
            // When each one comes up: the Avengers in a quick run as Fury asks
            // for them, the clone commanders together when he names them.
            let n = 0, m = 0;
            spots.forEach(s => { s.at = s.clone ? SIGNAL_CLONES_AT + 0.3 * m++ : SIGNAL_CALL + 0.075 * n++; });
            return { spots, top: spots.length ? spots[0].y : 380 };
        },
        cues: [
            [0.6, () => snd('zap', 120, 1.5)],
            [SIGNAL_CALL - 0.1, () => snd('repulsorCharge', 120, 1.3)],
            [SIGNAL_CLONES_AT, () => snd('zap', 120, 1.2)],
            [SIGNAL_ASSEMBLE, () => snd('repulsorCharge', 120, 0.8)]
        ],
        draw(ctx, t, st) {
            const T = SIGNAL_TABLE, F = SIGNAL_FURY;
            const c = { x: lerp(830, 870, ease(t / 12.8)), y: 520, z: lerp(1.0, 1.08, ease(t / 12.8)) };
            // The wall of screens goes red with the signal, and calms when
            // Fury turns from it to call his people.
            bridgeRoom(ctx, c, t, seg(t, 0.3, 1.0) * (1 - seg(t, 5.9, 6.6)));
            cam(ctx, c, 1, () => {
                // The holo table, and the light it throws up.
                ctx.fillStyle = '#0c1a2c';
                ctx.beginPath(); ctx.ellipse(T.x, T.y, 400, 86, 0, 0, TAU); ctx.fill();
                ctx.strokeStyle = 'rgba(80,190,255,0.7)'; ctx.lineWidth = 3; ctx.stroke();
                glow(ctx, T.x, T.y - 160, 420, '60,170,255', 0.18);
                // The table's light on Fury, so the man talking is not a
                // black shape on a black floor.
                glow(ctx, F.x + 40, F.y - 20, 150, '80,170,255', 0.16);
                // The projection: a soft column of light from the table top up
                // through whatever it is showing.
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const beam = ctx.createLinearGradient(0, T.y, 0, 300);
                beam.addColorStop(0, 'rgba(70,160,255,0.10)');
                beam.addColorStop(1, 'rgba(70,160,255,0)');
                ctx.fillStyle = beam;
                ctx.beginPath();
                ctx.moveTo(T.x - 330, T.y - 20); ctx.lineTo(T.x - 470, 300); ctx.lineTo(T.x + 470, 300); ctx.lineTo(T.x + 330, T.y - 20);
                ctx.closePath(); ctx.fill();
                ctx.restore();
                const ag = 1 - seg(t, 5.9, 6.4);
                if (ag > 0) signalAsgard(ctx, t, ag);
                // The roll call. Each hologram rises a little into place with a
                // flash, its name a beat behind it; on "assemble" they all
                // light up together.
                const all = seg(t, SIGNAL_ASSEMBLE, SIGNAL_ASSEMBLE + 0.25) * (1 - seg(t, SIGNAL_ASSEMBLE + 0.4, SIGNAL_ASSEMBLE + 1.4));
                if (all > 0) glow(ctx, T.x, (st.top + T.y) / 2, 520, '90,190,255', 0.35 * all);
                st.spots.forEach(s => {
                    const k = seg(t, s.at, s.at + 0.3);
                    if (k <= 0) return;
                    glow(ctx, s.x, s.y, 54, s.clone ? '255,235,160' : '120,210,255', 0.55 * (1 - seg(t, s.at, s.at + 0.55)));
                    cast(ctx, s.id, s.x, s.y + (1 - easeOut(k)) * 16, Math.PI / 2, { scale: 0.85, alpha: k * (0.82 + 0.15 * all), tint: SIGNAL_HOLO, flat: true });
                    holoName(ctx, s.x, s.y + 40, callName(s.id), seg(t, s.at + 0.1, s.at + 0.4));
                });
                // Fury looks at the table, up at the team as it comes in, and
                // turns to the room for "assemble".
                const look = lerp(lerp(-0.3, -0.6, ease(seg(t, 6.0, 6.8))), Math.PI / 2 - 0.5, ease(seg(t, SIGNAL_ASSEMBLE - 0.3, SIGNAL_ASSEMBLE + 0.3)));
                footShadow(ctx, F.x, F.y, 1.5);
                cast(ctx, 'fury', F.x, F.y, look, { scale: 1.5, rim: '#b8dcff' });
            });
            fade(ctx, 1 - seg(t, 0, 0.5));
            fade(ctx, seg(t, 12.4, 12.8));
        }
    };

    // 9. The portal: Thanos drops the heroes into Wakanda; Doom follows.
    //  Asgard, just after fight 1: the team on the pad, facing Doom and Thanos.
    //  Doom gives the order, a bolt from the gauntlet opens the floor under
    //  the heroes (and only under them), they lose their footing and drop
    //  into it, and the camera follows them in. A wash of the portal's own
    //  blue carries the eye through to the other end: the same portal, open in
    //  Wakanda's sky, and the heroes tumbling out of it to land in the same
    //  ranks. Then the Doomship comes in over the city and stops where it
    //  stays for every Wakanda fight, and Doom says why.
    //  Everyone who matters is kept inside the middle ~1050 px of the frame,
    //  so a narrow pane (which crops the sides) still shows the speaker.
    // The hole is sized to the heroes' ranks and kept flat and low, so its
    // top edge (y ~608) stays on the deck below the horizon (asgardPad's y 600)
    // and its right edge stays well short of Doom: it opens under them, not
    // over the city or the two villains.
    const PORTAL_HOLE = { x: 675, y: 730, r: 450, flat: 0.27 };   // under the heroes (all of them), not Doom
    const PORTAL_SKY = { x: 780, y: 300, r: 250, flat: 0.3 };      // over Wakanda
    const PORTAL_DOOM = { x: 1162, y: 648 };
    const PORTAL_THANOS = { x: 1266, y: 716 };
    const PORTAL_OPEN = 2.85;     // the bolt, and the floor goes
    const PORTAL_CUT = 4.85;      // Asgard -> Wakanda, through the blue
    const PORTAL_BLUE = 'rgb(28,62,140)';
    const PORTAL_SHIP_AT = 7.5;   // the Doomship comes in
    const PORTAL_SHIP_PARK = { x: 1160, y: 300 };   // where the snap scene finds it

    /** The heroes in ranks: two or three deep (fewer when there are fewer of
     *  them), the front rank at yFront, every other rank shifted half a place
     *  so each face shows. Index order is kept, back rank first. */
    function portalRanks(ids, cx, yFront, gapX, gapY) {
        const n = ids.length;
        const rows = Math.max(1, Math.min(3, Math.ceil(n / 8)));
        const per = Math.ceil(n / rows);
        const out = [];
        ids.forEach((id, i) => {
            const r = Math.floor(i / per), col = i % per;
            const inRow = Math.min(per, n - r * per);
            const shift = rows > 1 ? (r % 2 ? gapX / 4 : -gapX / 4) : 0;
            out.push({ id, x: cx + (col - (inRow - 1) / 2) * gapX + shift, y: yFront - (rows - 1 - r) * gapY });
        });
        return out;
    }
    /** A number from 0 to 1 that is the same for a hero every frame (so the
     *  fall order looks random but a held frame never flickers). */
    const portalHash = (i, k) => (((i + 1) * 2654435761 + k * 40503) >>> 0) % 1000 / 1000;

    SCENES.portal = {
        dur: 13.0, music: 'avengers',
        subs: [
            [0.3, 2.8, 'DOCTOR DOOM', 'Thanos. Open the ground beneath them.'],
            [3.15, 4.6, 'STAR-LORD', 'Oh, come ON!'],
            [6.4, 9.8, 'CAPTAIN AMERICA', 'Wakanda. Everyone on your feet, and stay together.'],
            [9.95, 12.6, 'DOCTOR DOOM', 'Fight on, heroes. Doom will be watching.']
        ],
        setup: (data) => {
            const team = (data && data.team) || [];
            // Spaced so a hero facing sideways (at Doom) keeps his weapon out
            // of his neighbour; the same ranks land in Wakanda. On the pad the
            // ranks sit at y 672 / 736 / 800, all inside the hole's ellipse and
            // clear of the horizon line behind them.
            const ag = portalRanks(team, PORTAL_HOLE.x, 800, 96, 64);
            const wk = portalRanks(team, 780, 792, 96, 72);
            // Each hero's own moment: when the floor goes from under them, and
            // when they come out of the sky. Spread, not in waves. The drops
            // run 3.15 to ~4.0 s, so the last few are still going down as the
            // camera dives in after them (4.0 to 4.85).
            const heroes = team.map((id, i) => ({
                id, a: ag[i], w: wk[i],
                drop: PORTAL_OPEN + 0.3 + portalHash(i, 1) * 0.85,
                out: PORTAL_CUT + 0.12 + portalHash(i, 2) * 0.7,
                spin: (portalHash(i, 3) < 0.5 ? -1 : 1) * (2.5 + portalHash(i, 4) * 2.5)
            }));
            return { heroes, fx: [], landed: {} };
        },
        cues: [
            [PORTAL_OPEN, () => { snd('zap', 80, 0.6); shake(10); }],
            [PORTAL_OPEN + 0.35, () => snd('dash', 80, 0.55)],
            [PORTAL_CUT + 0.05, () => snd('dash', 80, 0.7)],
            [PORTAL_CUT + 0.95, () => { shake(6); snd('bluntHit', 60, 0.5); }],
            [PORTAL_CUT + 1.4, () => snd('bluntHit', 60, 0.65)],
            [PORTAL_SHIP_AT, () => snd('repulsorCharge', 150, 0.45)]
        ],
        draw(ctx, t, st, dt) {
            if (t < PORTAL_CUT) {
                // Asgard. The camera follows the last of them into the hole.
                const dive = easeIn(seg(t, 4.0, PORTAL_CUT));
                const H = PORTAL_HOLE;
                const c = { x: lerp(795, H.x, dive), y: lerp(600, H.y, dive), z: lerp(1.04, 1.7, dive) };
                asgardPad(ctx, c, t);
                cam(ctx, c, 1, () => {
                    const open = seg(t, PORTAL_OPEN, PORTAL_OPEN + 0.5);
                    portal(ctx, H.x, H.y, H.r, open, t * 1000, 'space', H.flat);
                    // Doom gives the order to Thanos, then looks at the heroes.
                    const dLook = lerp(facing(PORTAL_DOOM, PORTAL_THANOS), Math.PI, ease(seg(t, 1.2, 1.9)));
                    footShadow(ctx, PORTAL_DOOM.x, PORTAL_DOOM.y, 1.2);
                    cast(ctx, 'drdoom', PORTAL_DOOM.x, PORTAL_DOOM.y, dLook, { scale: 1.2, rim: '#c8ffd8' });
                    // The heroes: facing the two of them; when the floor goes they
                    // stagger, then drop into it, smaller and smaller, turning
                    // over, drawn in toward the middle of the hole as they go.
                    const tgt = { x: (PORTAL_DOOM.x + PORTAL_THANOS.x) / 2, y: (PORTAL_DOOM.y + PORTAL_THANOS.y) / 2 };
                    st.heroes.forEach((h, i) => {
                        const s = h.a;
                        const k = seg(t, h.drop, h.drop + 0.85);
                        if (k >= 1) return;
                        const e = easeIn(k);
                        const stagger = t > PORTAL_OPEN ? 1 - k : 0;
                        const wob = stagger * Math.sin(t * 15 + i * 1.7) * 0.35;
                        const hop = stagger * Math.abs(Math.sin(t * 11 + i)) * 5 * (1 - seg(t, PORTAL_OPEN, h.drop));
                        const x = lerp(s.x, H.x + (s.x - H.x) * 0.45, e);
                        const y = lerp(s.y, H.y + (s.y - H.y) * 0.45, e) + e * 40 - hop;
                        footShadow(ctx, s.x, s.y, 1, (1 - open * 0.6) * (1 - e));
                        cast(ctx, h.id, x, y, facing(s, tgt) + wob + e * h.spin, { scale: 1 - 0.85 * e, alpha: 1 - seg(k, 0.55, 1), flat: true });
                    });
                    footShadow(ctx, PORTAL_THANOS.x, PORTAL_THANOS.y, 1.3);
                    cast(ctx, 'thanos', PORTAL_THANOS.x, PORTAL_THANOS.y, Math.PI, { scale: 1.3 });
                    // The gauntlet lights on the order, and a bolt from it to the
                    // middle of the floor opens the hole: it is plainly Thanos's doing.
                    const gx = PORTAL_THANOS.x - 30, gy = PORTAL_THANOS.y - 12;
                    glow(ctx, gx, gy, 60, '90,150,255', 0.6 * seg(t, 2.2, PORTAL_OPEN - 0.1) * (1 - seg(t, PORTAL_OPEN + 0.4, PORTAL_OPEN + 1.2)));
                    const bolt = seg(t, PORTAL_OPEN - 0.12, PORTAL_OPEN) * (1 - seg(t, PORTAL_OPEN + 0.1, PORTAL_OPEN + 0.45));
                    if (bolt > 0) {
                        ctx.save();
                        ctx.globalCompositeOperation = 'lighter';
                        ctx.lineCap = 'round';
                        const r = rng(Math.floor(t * 30));
                        [[10, 'rgba(90,150,255,0.5)'], [3, 'rgba(220,240,255,0.95)']].forEach(([w, col]) => {
                            ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = bolt;
                            ctx.beginPath(); ctx.moveTo(gx, gy);
                            for (let k = 1; k <= 6; k++) ctx.lineTo(lerp(gx, H.x, k / 6) + (k < 6 ? (r() - 0.5) * 34 : 0), lerp(gy, H.y, k / 6) + (k < 6 ? (r() - 0.5) * 24 : 0));
                            ctx.stroke();
                        });
                        ctx.restore();
                        glow(ctx, H.x, H.y, 160, '120,180,255', 0.6 * bolt);
                    }
                });
                fade(ctx, 1 - seg(t, 0, 0.4));
                fade(ctx, seg(t, 4.45, PORTAL_CUT), PORTAL_BLUE, true);
                return;
            }
            // Wakanda, out of the blue: the far end of the same portal.
            const c = { x: 800, y: 540, z: 1.0 };
            const P = PORTAL_SKY;
            wakanda(ctx, c, t);
            cam(ctx, c, 1, () => {
                // The Doomship comes in over the city and stops at the back,
                // where it stays for every fight here.
                const sh = easeOut(seg(t, PORTAL_SHIP_AT, PORTAL_SHIP_AT + 2.6));
                if (t > PORTAL_SHIP_AT) drawDoomship(ctx, lerp(1900, PORTAL_SHIP_PARK.x, sh), lerp(170, PORTAL_SHIP_PARK.y, sh), 0.9, Math.PI, t * 1000, { nukes: 1, thrust: 1 - sh * 0.8 });
                portal(ctx, P.x, P.y, P.r, 1 - seg(t, 7.0, 7.6), t * 1000, 'space', P.flat);
                // Once it is in, the heroes turn to look at it.
                const turn = ease(seg(t, PORTAL_SHIP_AT + 0.9, PORTAL_SHIP_AT + 1.8));
                st.heroes.forEach((h, i) => {
                    if (t < h.out) return;
                    const s = h.w;
                    const k = seg(t, h.out, h.out + 0.75);
                    const from = { x: P.x + (s.x - P.x) * 0.3, y: P.y + 6 };
                    // Out of the hole small (it is far up), larger as they come
                    // down; gravity on the drop, the spread out of it eased.
                    const x = lerp(from.x, s.x, easeOut(k));
                    let y = lerp(from.y, s.y, easeIn(k));
                    if (k >= 1 && !st.landed[i]) {
                        st.landed[i] = t;
                        burst(st.fx, s.x, s.y + 12, 6, { sp: 80, life: 0.8, r: 6, c: ['rgba(200,160,110,0.5)'], a0: -Math.PI / 2, spread: 3, drag: 0.4 });
                    }
                    // A small bounce off the ground.
                    if (st.landed[i]) y -= Math.sin(seg(t, st.landed[i], st.landed[i] + 0.28) * Math.PI) * 9;
                    const settle = lerp(-Math.PI / 2, facing(s, PORTAL_SHIP_PARK), turn);
                    footShadow(ctx, s.x, s.y, 1, k);
                    cast(ctx, h.id, x, y, settle + (1 - k) * h.spin, { scale: lerp(0.55, 1, easeOut(k)), flat: true });
                });
                stepParts(ctx, st.fx, dt, false);
            });
            fade(ctx, 1 - seg(t, PORTAL_CUT, PORTAL_CUT + 0.4), PORTAL_BLUE, true);
            fade(ctx, seg(t, 12.6, 13.0));
        }
    };

    // 15. The Snap. Thanos kills Groot first (Rocket sees it), cuts down any
    //     extras, and snaps. Groot's body stays where he fell: the next scene
    //     comes back to it.
    //
    //  Staging (polished 2026-11-01). The team stands in a block on the left,
    //  right-aligned (snapCrowd), so Groot and Rocket stand clear of it and
    //  nearest Thanos whatever the head count, and the first thing he does is
    //  plain to see. He punches from arm's length: the two bodies never
    //  overlap. The extras (cutDown) are the ones nearest him, the right of
    //  the back row: when Groot falls they charge him, and he cuts them down
    //  where he stands, so he never crosses the field. The cut-down stay down,
    //  as Groot does; only the Snap turns anyone to dust, so the two never look
    //  alike. A name comes up over Groot as Thanos picks him out, and over
    //  each of the snapped as they go: the sprites are small, and the player
    //  should not have to wait for the banner to know who that was.
    //  The camera pushes in for the kill, pulls back for the Snap, and ends
    //  drifting in on Rocket at Groot's body, which is where 'aftermath'
    //  picks up. Thanos steps back through his portal once it is done: the
    //  next scene opens on Doom, and Gamora says "they are coming back".
    //  Every beat after the kill waits for the cut-down line (snapTimes), so
    //  a long list of names still reads at a talking pace; the length covers
    //  the longest of those (four names or more) and still leaves THE SNAP
    //  banner time to read before the fade.
    const SNAP_DUR = 17.0;
    // Where Groot stands and falls in the Snap, and where 'aftermath' finds
    // him: one place, so the body is the same either side of the cut.
    const GROOT_AT = { x: 1040, y: 738 };
    // The body, once down: knocked a step back, turned over, flat.
    const GROOT_DOWN = { x: GROOT_AT.x - 10, y: GROOT_AT.y + 6, ang: 2.4 };
    // Rocket kneels at his left, between him and the team, a body's width off
    // so the close-up shows the two of them apart.
    const ROCKET_KNEEL = { x: GROOT_AT.x - 84, y: GROOT_AT.y + 24 };
    // Where the Snap's camera comes to rest, on Rocket at Groot's body:
    // 'aftermath' opens on the same framing and pulls back from it.
    const SNAP_END_CAM = { x: 915, y: 545, z: 1.14 };
    // Thanos's mark and his portal, inside the frame in a narrow window too.
    const THANOS_PORTAL = { x: 1300, y: 690 };
    const THANOS_MARK = { x: 1222, y: 722 };
    // Where he stands to hit Groot: an arm's length, not inside him.
    const THANOS_STRIKE = { x: GROOT_AT.x + 98, y: GROOT_AT.y - 4 };

    /** The Snap's timings for this run. Everything up to Groot's fall is
     *  fixed; after it, the cut-down line gets the time its length needs
     *  (15 characters a second, capped), and the Snap waits for it. */
    function snapTimes(d) {
        const cut = (d && d.cutDown) || [];
        const n = cut.length;
        const groot = !d || d.grootKilled !== false;
        const T = { n, groot };
        T.hit = 3.95;                             // Thanos's fist lands on Groot
        T.per = n ? Math.min(0.5, 1.5 / n) : 0;   // one cut-down to the next
        T.cut0 = groot ? 5.4 : 3.6;               // the first of them goes down
        // The cut-down line. A run that lost few heroes in the fights can have
        // up to eight names here, which as one line read at about 26
        // characters a second: past four they go in two lines, four names at
        // most in each, with the time their length needs (capped at 7.5 s:
        // at 6 eight long names still went by at 22 a second), and the Snap
        // (and the scene's end, T.end, at most about 20.7 s) waits for them.
        const groups = n > 4 ? [cut.slice(0, 4), cut.slice(4)] : [cut];
        const texts = n ? groups.map((g, i) => i === 0 ? `Thanos cuts down ${listNames(g)}.` : `Then ${listNames(g)}.`) : [];
        T.capLine = texts.join(' ');
        T.capAt = T.cut0 + 0.25;
        const want = texts.map(x => Math.max(1.6, x.length / 15));
        const total = want.reduce((a, b) => a + b, 0);
        const k = total > 0 ? Math.min(1, (texts.length > 1 ? 7.5 : 4.2) / total) : 1;
        T.caps = [];
        let at = T.capAt;
        texts.forEach((x, i) => { const d = want[i] * k; T.caps.push([at, at + d, x]); at += d + 0.1; });
        T.capDur = n ? at - 0.1 - T.capAt : 0;
        // Thanos goes to his strike mark only if there is someone to strike.
        T.strikes = groot || n > 0;
        const last = n ? T.cut0 + T.per * (n - 1) : T.hit;
        T.back0 = last + 0.45; T.back1 = T.back0 + 0.9;
        T.line = n ? T.capAt + T.capDur + 0.15 : Math.max(groot ? 5.75 : 3.0, T.back1 - 0.6);
        T.snap = T.line + 2.25;                   // the line ends on the snap
        T.dust = T.snap + 0.35;                   // the first of the snapped starts to go
        const m = ((d && d.snapped) || []).length;
        T.dustEnd = T.dust + Math.max(0, m - 1) * 0.3 + 1.4;
        // He leaves once they are gone, but early enough that his portal has
        // shut before the fade (it closes 1.2 to 1.6 s after he turns): with
        // a long list he turns his back on the last of the dust.
        // The scene's length: SNAP_DUR, or longer when a long cut-down list
        // pushed the Snap late, so THE SNAP banner still gets its time.
        T.end = Math.max(SNAP_DUR, T.snap + 5.0);
        T.exit = Math.min(T.end - 2.1, Math.max(T.snap + 3.6, T.dustEnd + 0.4));
        // THE SNAP banner: as the dust is going, and never less than 4.6 s
        // before the scene ends (with a long cut-down line the Snap is late).
        T.banner = Math.max(T.snap + 0.2, Math.min(T.snap + 1.6, T.end - 4.6));
        return T;
    }
    /** The team at the Snap: rows of up to seven, right-aligned on x 860, the
     *  back row first and each other row half a place in. Two rows for the
     *  usual count, three for a big one, so the left end stays in a narrow
     *  window. */
    function snapCrowd(n) {
        const rows = clamp(Math.ceil(n / 7), 1, 3);
        const per = Math.ceil(n / rows);
        const gap = 72 * CAST_SCALE;
        // Three rows sit 72 apart (as the portal's ranks do): at 84 the front
        // row went half under the bottom bar in a short pane.
        const ys = rows === 1 ? [744] : rows === 2 ? [694, 790] : [648, 720, 792];
        const out = [];
        for (let i = 0; i < n; i++) {
            const row = Math.floor(i / per), col = i % per;
            out.push({ x: 860 - col * gap - (row % 2 ? gap / 2 : 0), y: ys[row], col });
        }
        return out;
    }
    // The cut-down bodies, where the last Snap left them, for 'aftermath' to
    // lie in the same places (game.js hands it no cutDown). The Snap's setup
    // fills it and the aftermath's takes it and clears it, so a later
    // aftermath with no Snap before it (a dev-panel jump) has none.
    let SNAP_BODIES = null;
    // And everyone left standing, in the same way: the aftermath opens on the
    // Snap's last framing, so a survivor who moved across the cut looked like
    // a glitch (Fox jumped about 550 px).
    let SNAP_STANDING = null;
    /** Turn from heading a toward heading b by k, the short way round. */
    function snapTurnTo(a, b, k) {
        const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
        return a + d * k;
    }
    /** A body on the ground: squashed onto the ground plane (lying flat, seen
     *  at the camera's angle), darkened, and held still (t 0: no idle bob, no
     *  breathing). In a crowd shot it comes from the cast cache like everyone
     *  else, whose idle step is too small to see on a body this flat. The
     *  darkening goes in sixths, because the tint is part of that cache's key:
     *  a smooth one would paint a new sprite every frame of every fall. */
    function snapFallen(ctx, id, x, y, ang, k, o) {
        const kq = Math.round(k * 6) / 6;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, 1 - 0.3 * k);
        cast(ctx, id, 0, 0, ang, Object.assign({ tint: `rgba(28,22,14,${0.45 * kq})`, t: 0 }, o));
        ctx.restore();
    }
    /** A cut-down body at rest, as the Snap leaves it and 'aftermath' finds it. */
    function snapBody(ctx, b, o) {
        footShadow(ctx, b.x, b.y, 1, 0.5);
        snapFallen(ctx, b.id, b.x, b.y, b.ang, 1, Object.assign({ flat: !!b.flat }, o));
    }
    /** Groot: standing (k 0) facing `look`, going down, and lying where he fell
     *  (k 1). The Snap and 'aftermath' both draw him with this, so the body is
     *  in the same place and pose in both. */
    function grootBody(ctx, k, look, o) {
        const x = lerp(GROOT_AT.x, GROOT_DOWN.x, k), y = lerp(GROOT_AT.y, GROOT_DOWN.y, k);
        footShadow(ctx, x, y, 1, 1 - k * 0.5);
        if (k <= 0) { cast(ctx, 'groot', x, y, look, o || {}); return; }
        snapFallen(ctx, 'groot', x, y, lerp(look, GROOT_DOWN.ang, k), k, o);
    }

    SCENES.snap = {
        dur: SNAP_DUR, music: 'doom',
        subs: (d) => {
            const T = snapTimes(d);
            const out = [[0.5, 2.7, 'THANOS', 'You fought well. It changes nothing.']];
            if (T.groot) {
                out.push([2.85, 4.15, 'THANOS', 'The tree first.']);
                out.push([4.25, 5.55, 'ROCKET', 'GROOT! No!']);
            }
            T.caps.forEach(([a, b, x]) => out.push([a, b, '', x]));
            out.push([T.line, T.line + 2.3, 'THANOS', 'Half of you. As it was meant to be.']);
            return out;
        },
        banners: (d) => {
            if (!(d && d.snapped && d.snapped.length)) return [];
            const T = snapTimes(d);
            // Gone as the picture starts to fade (showUi takes 0.25 s to take
            // it down), not hanging over the aftermath's first frames.
            return [{ at: T.banner, until: T.end - 0.4, place: 'left', title: 'THE SNAP', text: `${listNames(d.snapped)} ${d.snapped.length > 1 ? 'were' : 'was'} snapped out of existence.`, color: '#b98cff' }];
        },
        setup: (d) => {
            const data = d || {};
            const T = snapTimes(data);
            // frame() reads def.dur every frame, so this run's length holds.
            SCENES.snap.dur = T.end;
            const cut = data.cutDown || [];
            const snapped = data.snapped || [];
            // Cody and Fox stand next after the cut-down, so once those have
            // run they are the right end of the back row: the nearest to the
            // ground 'aftermath' has them run out onto, and clear of the bottom
            // bar on a short, wide pane. Last in the team's order, they stood
            // at the far end of the front row, half under the bar at 1920x600,
            // and in 'aftermath' ran through the others, Fox stopping shoulder
            // to shoulder with the one at the right end, his name on him.
            const rest = (data.standing || []).filter(id => !cut.includes(id) && id !== 'groot' && id !== 'rocket');
            const ids = [...cut, ...rest.filter(id => SIGNAL_CLONES.includes(id)), ...rest.filter(id => !SIGNAL_CLONES.includes(id))];
            const spots = snapCrowd(ids.length).map((p, i) => ({ id: ids[i], x: p.x, y: p.y, col: p.col, cut: i < cut.length ? i : -1, snapIdx: snapped.indexOf(ids[i]) }));
            // The cut-down are the first ids, so the right of the back row:
            // each runs at Thanos and goes down on his own spot on an arc over
            // the top of him (clear of Groot's body on his left and of his
            // mark on his right), knocked back from it. Every other one meets
            // him a step further out and is thrown further, so with several
            // the bodies lie in two staggered rings, not in one heap. The arc
            // is flattened to the ground (wider than it is deep), so the far
            // ones stay on the ground below the skyline, and it stops short of
            // the spot where Doom stands in 'aftermath', where they still lie.
            // It is centred above him, so one or two land up and to the right
            // of Groot, at the edge of the aftermath's close-up, not over him.
            const spread = cut.length > 1 ? Math.min(0.38, 1.1 / (cut.length - 1)) : 0;
            spots.forEach(s => {
                if (s.cut >= 0) {
                    const a = -1.85 + (s.cut - (cut.length - 1) / 2) * spread, far = s.cut % 2;
                    const r = 110 + far * 20, kb = 34 + far * 30;
                    const ex = Math.cos(a) * 1.15, ey = Math.sin(a) * 0.75;
                    s.strike = { x: THANOS_STRIKE.x + ex * r, y: THANOS_STRIKE.y + ey * r };
                    s.kb = { x: ex * kb, y: ey * kb };
                    s.hitAt = T.cut0 + s.cut * T.per;
                } else if (s.snapIdx >= 0) {
                    s.goAt = T.dust + s.snapIdx * 0.3;
                }
            });
            // Where they end up, for 'aftermath'.
            SNAP_BODIES = spots.filter(s => s.cut >= 0).map(s => ({ id: s.id, x: s.strike.x + s.kb.x, y: s.strike.y + s.kb.y, ang: facing(s.strike, THANOS_STRIKE) + 1.6, flat: spots.length > 14 }));
            SNAP_STANDING = spots.filter(s => s.cut < 0 && s.snapIdx < 0).map(s => ({ id: s.id, x: s.x, y: s.y }));
            // The ones left look at the nearest one who goes, as they go.
            spots.forEach(s => {
                if (s.cut >= 0 || s.snapIdx >= 0) return;
                let best = null, bd = 260;
                spots.forEach(o => { if (o.snapIdx >= 0) { const dd = Math.hypot(o.x - s.x, o.y - s.y); if (dd < bd) { bd = dd; best = o; } } });
                s.look = best;
            });
            // Rocket starts just off the right end of the front row, a short
            // run from where Groot will fall.
            const frontY = spots.reduce((m, s) => Math.max(m, s.y), 0);
            const frontX = spots.reduce((m, s) => s.y === frontY ? Math.max(m, s.x) : m, 760);
            const rocket = (data.standing || []).includes('rocket') ? { id: 'rocket', x: frontX + 95, y: frontY + 25 } : null;
            return { T, spots, fx: [], data, rocket };
        },
        cues: [],
        draw(ctx, t, st, dt) {
            const T = st.T;
            // The camera: wide while he speaks, in on the kill, back out for
            // the Snap, then drifting in on Rocket and Groot.
            const camAt = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
            // (Kept low enough that the parked Doomship stays clear of the top bar.)
            let c = camAt({ x: 805, y: 565, z: 1.0 }, { x: 925, y: 548, z: 1.12 }, ease(seg(t, 2.7, 3.9)));
            c = camAt(c, { x: 800, y: 575, z: 1.03 }, ease(seg(t, T.line - 0.3, T.line + 1.4)));
            c = camAt(c, SNAP_END_CAM, ease(seg(t, T.dustEnd - 0.3, T.end)));
            wakanda(ctx, c, t);
            cam(ctx, c, 1, () => {
                drawDoomship(ctx, 1160, 300, 0.9, Math.PI, t * 1000, { parked: true });
                const P = THANOS_PORTAL, H = THANOS_MARK, TS = THANOS_STRIKE;
                // His portal: in at the start, and again for his way out,
                // shutting right behind him (he is gone by T.exit + 1.2).
                const open = Math.max(seg(t, 0.2, 0.7) * (1 - seg(t, 2.0, 2.6)), seg(t, T.exit, T.exit + 0.5) * (1 - seg(t, T.exit + 1.2, T.exit + 1.6)));
                portal(ctx, P.x, P.y, 90, open, t * 1000, 'space');

                // Thanos: out of the portal to his mark, to Groot (and holds
                // there for the extras), back to his mark to snap, and out.
                let th = walk(t, 0.7, 1.8, P, H), thAng = Math.PI, swingP = null, thAlpha = 1;
                if (T.strikes && t >= 2.8 && t < T.back0) {
                    th = walk(t, 2.8, 3.6, H, TS);
                    if (T.groot && t >= 3.63 && t < 4.33) swingP = seg(t, 3.63, 4.33);   // impact at 3.95
                } else if (T.strikes && t >= T.back0) {
                    th = walk(t, T.back0, T.back1, TS, H);                 // stepping back, still facing them
                }
                if (t >= T.exit) {
                    thAng = lerp(Math.PI, TAU - 0.36, ease(seg(t, T.exit, T.exit + 0.35)));
                    if (t >= T.exit + 0.3) th = walk(t, T.exit + 0.3, T.exit + 1.2, H, P);
                    thAlpha = 1 - seg(t, T.exit + 0.85, T.exit + 1.2);
                }

                // Groot's fall, keyed to the clock rather than to the frame
                // that passed it, so a seek lands on the right pose.
                const gk = T.groot ? easeOut(seg(t, T.hit, T.hit + 0.55)) : 0;
                if (T.groot && !st.grootHit && t >= T.hit) {
                    st.grootHit = true;
                    if (t < T.hit + 0.4) {
                        snd('punch', 30, 0.8); shake(9);
                        burst(st.fx, GROOT_AT.x + 10, GROOT_AT.y - 6, 22, { sp: 190, life: 0.8, r: 2.6, c: ['#8d6b45', '#5b4128', '#8fbf5e', '#c9e6a0'], drag: 0.5 });
                    }
                }

                // The team. The cut-down run at him and go down; the snapped
                // go to dust; the rest watch Thanos, then whoever goes nearest.
                let target = null;
                st.spots.forEach((s) => {
                    const id = s.id;
                    if (s.cut >= 0) {
                        const h = s.hitAt;
                        const p = walk(t, h - 0.75, h - 0.08, s, s.strike);
                        if (t < h) {
                            if (t > h - 0.9 && (!target || h < target.h)) target = { x: p.x, y: p.y, h };
                            footShadow(ctx, p.x, p.y, 1);
                            cast(ctx, id, p.x, p.y, facing(p, TS), { state: p.moving ? 'dash' : 'idle', flat: st.spots.length > 14 });
                            return;
                        }
                        if (!s.hit) {
                            s.hit = true;
                            if (t < h + 0.3) { snd('punch', 30); shake(5); burst(st.fx, s.strike.x, s.strike.y, 14, { sp: 160, life: 0.6, r: 2, c: ['#ff3b2f', '#ffffff'], drag: 0.5 }); }
                        }
                        const k = easeOut(seg(t, h, h + 0.45));
                        if (t < h + 0.3) target = target || { x: s.strike.x, y: s.strike.y, h };
                        const bx = s.strike.x + s.kb.x * k, by = s.strike.y + s.kb.y * k;
                        footShadow(ctx, bx, by, 1, 1 - k * 0.5);
                        snapFallen(ctx, id, bx, by, facing(s.strike, TS) + k * 1.6, k, { flat: st.spots.length > 14 });
                        return;
                    }
                    let erode = 0;
                    if (s.snapIdx >= 0) {
                        erode = seg(t, s.goAt, s.goAt + 1.4);
                        if (erode >= 1) return;
                        // About 48 puffs a second, whatever the frame rate.
                        if (erode > 0 && Math.random() < dt * 48) snapDust(st.fx, s.x - 20 + erode * 40, s.y, (desc(id) || {}).color, 3);
                    }
                    let ang = facing(s, th);
                    if (s.look) ang = snapTurnTo(ang, facing(s, s.look), ease(seg(t, s.look.goAt + 0.2, s.look.goAt + 0.8)));
                    footShadow(ctx, s.x, s.y, 1, 1 - erode);
                    cast(ctx, id, s.x, s.y, ang, { erode, flat: st.spots.length > 14 });
                });
                // Thanos turns to each of them as they come.
                if (target && t > (T.groot ? 4.4 : 2.8) && t < T.back0) { thAng = facing(th, target); swingP = seg(t, target.h - 0.32, target.h + 0.38); }

                // Groot: struck, down, and he stays down, his leaves round him.
                if (T.groot) {
                    fallenLeaves(ctx, GROOT_DOWN.x, GROOT_DOWN.y, 9, seg(t, T.hit + 0.15, T.hit + 0.7));
                    grootBody(ctx, gk, facing(GROOT_AT, th), {});
                }
                // Rocket: he runs to him and stays at his side.
                if (st.rocket) {
                    const p = T.groot ? walk(t, 4.1, 4.8, st.rocket, ROCKET_KNEEL) : { x: st.rocket.x, y: st.rocket.y, moving: false };
                    footShadow(ctx, p.x, p.y, 1);
                    cast(ctx, 'rocket', p.x, p.y, T.groot && t > 4.0 ? facing(p, GROOT_DOWN) : facing(p, th), { state: p.moving ? 'dash' : 'idle' });
                }
                footShadow(ctx, th.x, th.y, 1.35, thAlpha);
                cast(ctx, 'thanos', th.x, th.y, thAng, { scale: 1.35, alpha: thAlpha, state: th.moving ? 'walk' : (swingP != null ? 'swing' : 'idle'), phase: swingP != null ? swingP : undefined });
                // The gauntlet: a low glow, lifted and building through the
                // line, the flare of the snap, then a lower glow after.
                const raise = seg(t, T.line + 0.6, T.line + 2.1);
                const snapK = t > T.snap ? 1 - seg(t, T.snap, T.snap + 1.15) : 0;
                const used = t > T.snap ? 1 : 0;
                glow(ctx, th.x + Math.cos(thAng) * 30, th.y - 18, 40 + 60 * raise * (1 - used * 0.5) + 200 * snapK, '255,210,110', (0.3 + 0.5 * raise * (1 - used) + 0.15 * used + snapK * 0.9) * thAlpha);
                if (!st.snapDone && t >= T.snap) {
                    st.snapDone = true;
                    if (t < T.snap + 0.3) { snd('neckSnap', 200); shake(14); }
                }
                stepParts(ctx, st.fx, dt, false);

                // Who is who: a name over Groot as Thanos picks him out, and
                // over each of the snapped as they go (the banner that names
                // them comes later). The cut-down get none: the caption names
                // them as they fall, and their plates would pile up on his
                // shoulder when there are several.
                if (T.groot) {
                    const a = seg(t, 2.9, 3.2) * (1 - seg(t, T.hit + 0.6, T.hit + 0.95));   // gone before anyone charges past
                    if (a > 0) { ctx.save(); ctx.globalAlpha = a; plate(ctx, GROOT_AT.x, GROOT_AT.y - 52, name('groot'), '#c9e6a0'); ctx.restore(); }
                }
                // Each plate just overlaps the top (or, every other place
                // along a row, the bottom) of its own figure, so it reads as
                // that one's and not the row behind's, and two neighbours'
                // long names never sit side by side.
                st.spots.forEach((s) => {
                    if (s.snapIdx < 0) return;
                    const a = seg(t, s.goAt, s.goAt + 0.25) * (1 - seg(t, s.goAt + 1.5, s.goAt + 1.9));
                    if (a <= 0) return;
                    ctx.save(); ctx.globalAlpha = a; plate(ctx, s.x, s.y + (s.col % 2 ? 34 : -34), name(s.id), '#d9c4ff'); ctx.restore();
                });
            });
            // The snap's flash: softer with reduced motion.
            fade(ctx, (t > T.snap ? 1 - seg(t, T.snap, T.snap + 0.65) : 0) * (reduced() ? 0.35 : 0.85), '#fff6e0');
            fade(ctx, 1 - seg(t, 0, 0.4));
            fade(ctx, seg(t, T.end - 0.4, T.end));
        }
    };

    /** Groot's twig: a short brown stick with a fork, a bud and one leaf, the
     *  green of it still alive. Drawn in the scene's frame at (x, y). */
    function twig(ctx, x, y, ang, s, a) {
        if (a <= 0.01) return;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.scale(s, s);
        ctx.globalAlpha = a;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#3a2716'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(16, 0); ctx.moveTo(4, 0); ctx.lineTo(12, -7); ctx.stroke();
        ctx.strokeStyle = '#8d6b45'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(16, 0); ctx.moveTo(4, 0); ctx.lineTo(12, -7); ctx.stroke();
        ctx.fillStyle = '#8fbf5e';
        ctx.beginPath(); ctx.ellipse(19, -3, 6, 3, -0.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#c9e6a0';
        ctx.beginPath(); ctx.arc(13, -8, 2, 0, TAU); ctx.fill();
        ctx.restore();
    }
    /** A few of Groot's leaves on the ground round where he fell: in a ring
     *  round the body rather than under it, so they show. The same seed every
     *  time, so the Snap and 'aftermath' scatter them alike (the close-up
     *  asks for more, and the first ones are the same ones). */
    function fallenLeaves(ctx, x, y, n, a) {
        if (a != null && a <= 0) return;
        const r = rng(42);
        ctx.save();
        ctx.globalAlpha = a == null ? 1 : a;
        for (let k = 0; k < n; k++) {
            const ang = r() * TAU, d = 40 + r() * 34;
            const lx = x + Math.cos(ang) * d * 1.25, ly = y + 6 + Math.sin(ang) * d * 0.6;
            ctx.fillStyle = k % 3 ? '#6f8f45' : '#a4c46a';
            ctx.beginPath(); ctx.ellipse(lx, ly, 7, 3.5, r() * TAU, 0, TAU); ctx.fill();
        }
        ctx.restore();
    }

    // 15b. After the Snap (2026-11-01). Doom steps down with the Nullifier;
    //      Cody and Fox stand in front of the others and it takes them both.
    //      Then, close, Rocket at Groot's body, and the twig into his pocket.
    //
    //  Polished 2026-11-01: Groot and Rocket are where the Snap left them
    //  (GROOT_DOWN, ROCKET_KNEEL), drawn by the same grootBody, and anyone
    //  Thanos cut down still lies where he fell (SNAP_BODIES). Doom stands
    //  inside the frame of a narrow window, and the commanders step out in
    //  front of the others, between them and Doom, clear of Rocket, so his
    //  rounds cross open ground; a name comes up over each as he steps out,
    //  before anything else on screen says who they are. The lines follow
    //  who is actually there (one commander or two), and every line and
    //  banner has the time it needs to read.
    // The wide shot holds on after Doom's line so THE NULLIFIER banner reads
    // on its own (it used to come up over the line). The close-up ends a beat
    // after Rocket's last line: its FOR GROOT banner went, because fight 7
    // opens a second later with its own FOR GROOT announcement saying it.
    const AFTER_CLOSE = 13.8;                     // the cut to the close-up
    const AFTER_DUR = AFTER_CLOSE + 12.6;
    const AFTER_DOOM = { x: 1250, y: 650 };
    const AFTER_SHOT = (i) => 5.6 + i * 1.1;      // each Nullifier round leaves Doom
    SCENES.aftermath = {
        dur: AFTER_DUR, music: 'doom',
        subs: (d) => {
            const who = (d && d.nullified) || [];
            const C = AFTER_CLOSE;
            const out = [[0.5, 2.9, 'DOCTOR DOOM', 'Thanos had his turn. Now Doom has his.']];
            if (who.length > 1) {
                out.push([3.0, 4.9, 'COMMANDER CODY', 'Fox, on me! Keep him off them!']);
                out.push([5.0, 6.3, 'COMMANDER FOX', 'Open fire!']);
            } else if (who.length) {
                out.push([3.0, 4.9, name(who[0]).toUpperCase(), 'Get behind me! Open fire!']);
            }
            if (who.length) out.push([7.0, 9.4, 'DOCTOR DOOM', 'The Nullifier leaves nothing behind.']);
            out.push([C + 0.3, C + 2.2, 'ROCKET', 'Hey. Come on, buddy. Get up.']);
            out.push([C + 2.4, C + 3.9, 'ROCKET', 'Okay. Okay, I got you.']);
            out.push([C + 4.0, C + 6.3, 'ROCKET', 'I\'m gonna plant you somewhere good.']);
            out.push([C + 6.6, C + 8.5, 'GAMORA', 'Rocket. They are coming back.']);
            out.push([C + 8.7, C + 11.5, 'ROCKET', 'Good. Let \'em come. Every last one of \'em.']);
            return out;
        },
        banners: (d) => {
            const out = [];
            const who = (d && d.nullified) || [];
            if (who.length) {
                // As the last of them is gone. Their name plates said
                // "Commander" as they stepped out, so here it is the names
                // the dialogue uses, and the banner is short enough to read.
                const short = who.map(id => name(id).replace(/^Commander /, ''));
                const names = short.length > 1 ? short.slice(0, -1).join(', ') + ' and ' + short[short.length - 1] : short[0];
                // After Doom's line, not over it, and gone as the shot fades.
                out.push({ at: 9.5, until: AFTER_CLOSE - 0.4, place: 'left', title: 'THE NULLIFIER', text: `${names} stood in front of the others, and it took ${who.length > 1 ? 'them both' : 'him'}.`, color: '#9dff6a' });
            }
            return out;
        },
        setup: (d) => {
            const data = d || {};
            const survivors = (data.survivors || []).filter(id => id !== 'rocket');
            // The others: a block of rows of three on the left, right-aligned.
            // Where the Snap left them, when it played just before (it always
            // does in a run); a dev-panel jump straight here has no Snap, and
            // gets the block below.
            const was = SNAP_STANDING || [];
            SNAP_STANDING = null;
            const at = id => was.find(p => p.id === id);
            const gap = 72 * CAST_SCALE;
            const spots = survivors.map((id, i) => {
                const row = Math.floor(i / 3), col = i % 3;
                return at(id) || { id, x: 720 - col * gap - (row % 2 ? gap / 2 : 0), y: 676 + row * 96 };
            });
            // The commanders start where they stood and run out in front of
            // the others, into the open ground above Rocket and Groot.
            const homes = [{ x: 812, y: 676 }, { x: 800, y: 772 }], tos = [{ x: 900, y: 622 }, { x: 928, y: 684 }];
            const clones = (data.nullified || []).slice(0, 2).map((id, i) => ({ id, home: at(id) ? { x: at(id).x, y: at(id).y } : homes[i], to: tos[i] }));
            // Whoever Thanos cut down, where the Snap left them.
            const bodies = SNAP_BODIES || [];
            SNAP_BODIES = null;
            return { spots, clones, bodies, fx: [], bolts: [], data };
        },
        cues: [
            [0.6, () => { snd('zap', 80, 0.5); }],
            [4.7, (st) => { if (st.clones.length) snd('repulsorCharge', 120, 0.5); }],
            [AFTER_SHOT(0), (st) => { if (st.clones.length) { snd('zap', 80, 0.4); shake(8); } }],
            [AFTER_SHOT(1), (st) => { if (st.clones.length > 1) { snd('zap', 80, 0.4); shake(8); } }],
            [10.2, () => { snd('zap', 80, 0.5); }],
            [AFTER_CLOSE + 3.3, () => snd('zap', 200, 1.8)]
        ],
        draw(ctx, t, st, dt) {
            if (t < AFTER_CLOSE) {
                // Opens where the Snap left off, on Rocket at Groot's body, and
                // pulls back as Doom comes down.
                const k = ease(seg(t, 0.2, 2.4));
                const z = lerp(1.0, 1.05, ease(t / AFTER_CLOSE));
                const c = { x: lerp(SNAP_END_CAM.x, 830, k), y: lerp(SNAP_END_CAM.y, 575, k), z: lerp(SNAP_END_CAM.z, z, k) };
                wakanda(ctx, c, t);
                cam(ctx, c, 1, () => {
                    drawDoomship(ctx, 1160, 300, 0.9, Math.PI, t * 1000, { parked: true });
                    const D = AFTER_DOOM;
                    // The cut-down, Groot where he fell, Rocket beside him.
                    st.bodies.forEach(b => snapBody(ctx, b));
                    fallenLeaves(ctx, GROOT_DOWN.x, GROOT_DOWN.y, 9);
                    grootBody(ctx, 1, 0, {});
                    footShadow(ctx, ROCKET_KNEEL.x, ROCKET_KNEEL.y, 1);
                    cast(ctx, 'rocket', ROCKET_KNEEL.x, ROCKET_KNEEL.y, facing(ROCKET_KNEEL, GROOT_DOWN), {});
                    // The others watch Doom, and once the commanders are gone,
                    // the ground where they stood.
                    const gone = st.clones.length ? st.clones[st.clones.length - 1].to : null;
                    st.spots.forEach(s => {
                        footShadow(ctx, s.x, s.y, 1);
                        const ang = gone ? snapTurnTo(facing(s, D), facing(s, gone), ease(seg(t, 8.2, 8.9))) : facing(s, D);
                        cast(ctx, s.id, s.x, s.y, ang, {});
                    });
                    // Doom, down from the ship in a green flash, and back up
                    // once he has said his piece.
                    const din = seg(t, 0.4, 1.0), dout = seg(t, 10.2, 10.8);
                    if (t < 1.2 || (t > 10.1 && t < 11.0)) glow(ctx, D.x, D.y, 150, '120,255,120', 0.6 * (t < 1.2 ? 1 - seg(t, 0.6, 1.2) : seg(t, 10.1, 10.4) * (1 - seg(t, 10.6, 11.0))));
                    let charge = 0;
                    st.clones.forEach((cl, i) => { const s0 = AFTER_SHOT(i); if (t > s0 - 0.9 && t < s0) charge = Math.max(charge, seg(t, s0 - 0.9, s0)); });
                    if (din > 0 && dout < 1) {
                        footShadow(ctx, D.x, D.y, 1.3, din * (1 - dout));
                        // He aims at whoever is next, and back at the rest once they are gone.
                        const next = st.clones.find((cl, i) => t < AFTER_SHOT(i) + 0.3);
                        const ang = next ? facing(D, next.to) : facing(D, { x: 600, y: 720 });
                        cast(ctx, 'drdoom', D.x, D.y, ang, { scale: 1.3, alpha: din * (1 - dout), charge, rim: '#c8ffd8' });
                        if (charge > 0) glow(ctx, D.x + Math.cos(ang) * 40, D.y + Math.sin(ang) * 40, 40 + 70 * charge, '130,255,140', 0.4 + 0.5 * charge);
                    }
                    // Cody and Fox: forward, firing, and then nothing left of them.
                    const fire0 = st.clones.length > 1 ? 5.0 : 4.0;
                    st.clones.forEach((cl, i) => {
                        // From where the Snap left them, often the far end of
                        // its last row: a run, not a step.
                        const p = walk(t, 2.0 + i * 0.15, 3.5 + i * 0.15, cl.home, cl.to);
                        const hitAt = AFTER_SHOT(i) + 0.25;
                        const erode = seg(t, hitAt, hitAt + 1.0);
                        if (t > AFTER_SHOT(i) && t < hitAt) {
                            // The Nullifier's round, on its way.
                            const k = seg(t, AFTER_SHOT(i), hitAt);
                            const bx = lerp(D.x - 30, p.x, k), by = lerp(D.y, p.y, k);
                            glow(ctx, bx, by, 46, '150,255,110', 0.9);
                            ctx.fillStyle = '#eaffd8'; ctx.beginPath(); ctx.arc(bx, by, 7, 0, TAU); ctx.fill();
                        }
                        if (t >= hitAt && !cl.hit) {
                            cl.hit = true;
                            if (t < hitAt + 0.3) burst(st.fx, p.x, p.y, 30, { sp: 220, life: 0.9, r: 2.6, c: ['#9dff6a', '#eaffd8', '#3cff7a'], drag: 0.5 });
                        }
                        // About 50 puffs a second, whatever the frame rate.
                        if (erode > 0 && erode < 1 && Math.random() < dt * 51) snapDust(st.fx, p.x - 20 + erode * 40, p.y, '#9dff6a', 3);
                        if (erode >= 1) return;
                        // Blaster fire at Doom while they can: it does nothing.
                        const firing = t > fire0 && t < hitAt;
                        if (firing && Math.random() < dt * 21) {
                            const a = facing(p, D);
                            st.bolts.push({ x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 26, vx: Math.cos(a) * 1500, vy: Math.sin(a) * 1500, life: 0.4 });
                        }
                        footShadow(ctx, p.x, p.y, 1, 1 - erode);
                        cast(ctx, cl.id, p.x, p.y, p.moving ? facing(cl.home, cl.to) : facing(p, D), { state: p.moving ? 'dash' : (firing ? 'fire' : 'idle'), phase: (t * 5) % 1, erode });
                        if (t > hitAt && t < hitAt + 0.5) glow(ctx, p.x, p.y, 110, '150,255,110', 0.8 * (1 - seg(t, hitAt, hitAt + 0.5)));
                    });
                    // The blaster bolts: red streaks that splash on Doom's armour.
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    for (let i = st.bolts.length - 1; i >= 0; i--) {
                        const b = st.bolts[i];
                        b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
                        if (b.life <= 0 || b.x > D.x - 20) {
                            if (b.x > D.x - 20) burst(st.fx, D.x - 20, b.y, 3, { sp: 120, life: 0.3, r: 1.6, c: ['#ff6a50', '#ffd0b0'], drag: 0.4 });
                            st.bolts.splice(i, 1); continue;
                        }
                        const n = Math.hypot(b.vx, b.vy);
                        ctx.strokeStyle = 'rgba(255,80,60,0.95)'; ctx.lineWidth = 3;
                        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx / n * 26, b.y - b.vy / n * 26); ctx.stroke();
                    }
                    ctx.restore();
                    stepParts(ctx, st.fx, dt, true);
                    // Who they are, as they step out: the name of each over
                    // him, going as he goes. The one in front has his at his
                    // left side: over him it would sit on the other, and
                    // under him, on Rocket.
                    st.clones.forEach((cl, i) => {
                        const hitAt = AFTER_SHOT(i) + 0.25;
                        const a = seg(t, 3.0 + i * 0.3, 3.3 + i * 0.3) * (1 - seg(t, hitAt, hitAt + 0.6));
                        if (a <= 0) return;
                        const p = walk(t, 2.0 + i * 0.15, 3.5 + i * 0.15, cl.home, cl.to);
                        ctx.save(); ctx.globalAlpha = a; plate(ctx, p.x - (i ? 80 : 0), p.y - (i ? 0 : 36), name(cl.id), '#c8ffd8'); ctx.restore();
                    });
                });
                fade(ctx, 1 - seg(t, 0, 0.5));
                fade(ctx, seg(t, AFTER_CLOSE - 0.4, AFTER_CLOSE));
            } else {
                // Close on Groot and Rocket.
                const u = t - AFTER_CLOSE, U = AFTER_DUR - AFTER_CLOSE;
                // Close enough that the twig in his hand reads (a size up from
                // the first cut of this scene, which held the pair at 2.3).
                const c = { x: lerp(948, 960, ease(u / U)), y: 728, z: lerp(3.0, 3.15, ease(u / U)) };
                wakanda(ctx, c, t);
                cam(ctx, c, 1, () => {
                    const R0 = ROCKET_KNEEL;
                    // "Get up": he leans in and shakes him, twice, and Groot
                    // only rocks with it.
                    const nudge = Math.sin(Math.PI * seg(u, 0.8, 1.1)) + Math.sin(Math.PI * seg(u, 1.4, 1.7));
                    st.bodies.forEach(b => snapBody(ctx, b));      // the same bodies, at the top edge of this frame
                    fallenLeaves(ctx, GROOT_DOWN.x, GROOT_DOWN.y, 14);
                    ctx.save();
                    ctx.translate(GROOT_DOWN.x, GROOT_DOWN.y);
                    ctx.rotate(nudge * 0.03);
                    ctx.translate(-GROOT_DOWN.x, -GROOT_DOWN.y);
                    grootBody(ctx, 1, 0, { rim: '#ffe0b0' });
                    ctx.restore();
                    const R = { x: R0.x + nudge * 9, y: R0.y - nudge * 2 };
                    footShadow(ctx, R.x, R.y, 1);
                    // On "Let 'em come" the ember glow he fights fight 7 with
                    // comes up under him (drawEndEventBack in game.js draws the
                    // same one), so fight 7's FOR GROOT announcement has something to point back at.
                    const fury = seg(u, 8.8, 9.6);
                    if (fury > 0) {
                        const pulse = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1000 / 180);
                        const r0 = 15, r1 = 26 * (2.1 + pulse * 0.5);
                        const g = ctx.createRadialGradient(R.x, R.y, r0, R.x, R.y, r1);
                        g.addColorStop(0, `rgba(255,120,40,${(0.34 + 0.14 * pulse) * fury})`);
                        g.addColorStop(1, 'rgba(255,60,20,0)');
                        ctx.fillStyle = g;
                        ctx.beginPath(); ctx.arc(R.x, R.y, r1, 0, TAU); ctx.fill();
                    }
                    // He turns aside to put it away (5.9 to 6.6), and on his
                    // last line looks up from Groot to the parked Doomship,
                    // the way they will come: a clear turn of fifty degrees
                    // or so, not a glance.
                    const look = facing(R, GROOT_DOWN) + 0.5 * Math.sin(Math.PI * seg(u, 5.8, 6.8));
                    cast(ctx, 'rocket', R.x, R.y, snapTurnTo(look, facing(R, { x: 1160, y: 300 }), ease(seg(u, 8.6, 9.3))), { rim: '#ffd8b0' });
                    // The twig: off Groot (2.6 to 3.3), held up, then into the
                    // pocket (5.9 to 6.6). Held up in front of his face, clear
                    // of the cannon, and a size up, so it reads.
                    const onBody = { x: GROOT_DOWN.x + 8, y: GROOT_DOWN.y - 4 };
                    const hand = { x: R0.x + 10, y: R0.y - 40 };
                    const pocket = { x: R0.x - 6, y: R0.y + 14 };
                    const up = ease(seg(u, 2.6, 3.3)), away = ease(seg(u, 5.9, 6.6));
                    const tx = lerp(lerp(onBody.x, hand.x, up), pocket.x, away);
                    const ty = lerp(lerp(onBody.y, hand.y, up), pocket.y, away) - Math.sin(up * Math.PI) * 10;
                    const life = seg(u, 2.9, 3.4) * (1 - seg(u, 5.6, 6.1));
                    if (life > 0) glow(ctx, tx + 6, ty - 3, 40, '150,255,110', 0.85 * life);
                    if (!st.sprig && u >= 3.3) {
                        st.sprig = true;
                        if (u < 3.6) burst(st.fx, tx + 14, ty - 4, 10, { sp: 50, life: 0.7, r: 1.4, c: ['#c9e6a0', '#9dff6a'], drag: 0.5 });
                    }
                    twig(ctx, tx, ty, -0.3 + up * 0.5, 1.3 * (1 - away * 0.6), 1 - seg(u, 6.3, 6.6));
                    stepParts(ctx, st.fx, dt, true);
                    // Gamora, into the frame behind him from off its left edge.
                    // She stops a sword's length off and holds it to one side.
                    const gTo = { x: R0.x - 125, y: R0.y - 58 };
                    // From x 470: past the left edge even on a wide pane, which
                    // shows VIEW_SIDE_SPARE more of the side (at zoom 3, a third).
                    const gp = walk(t, AFTER_CLOSE + 5.3, AFTER_CLOSE + 6.9, { x: 470, y: R0.y - 90 }, gTo);
                    if (u > 5.3) {
                        footShadow(ctx, gp.x, gp.y, 1);
                        cast(ctx, 'gamora', gp.x, gp.y, facing(gp, R0) - 0.45, { state: gp.moving ? 'walk' : 'idle', rim: '#ffe0c0' });
                    }
                });
                fade(ctx, 1 - seg(u, 0, 0.4));
                fade(ctx, seg(t, AFTER_DUR - 0.4, AFTER_DUR));
            }
        }
    };

    // 18. Holding the ship. Fight 7 ended with Doom snapping himself, Lord
    //  Trick and the Giants onto the parked Doomship and the beam fading out.
    //  So this opens on the ship already climbing away with them aboard, nose
    //  up and away from the Ghostbusters, and lets the player watch the four
    //  of them put the beam back up and catch it (the spec's "swing their
    //  joined beam onto it and hold it"). From then on it is a tug of war, the
    //  engines one way and the beam the other, which is what the QTE's bar is
    //  too. Iron Man rises into the shot, says what he is doing, and breaks in
    //  through the hull.
    const GHOSTBUSTERS = ['winston', 'egon', 'ray', 'peter'];
    // The beats, in seconds: the streams go up, the beam lands on the ship,
    // Iron Man rises into the shot, he launches, and he is inside.
    const HOLD = { fire: 2.9, catch: 3.35, iron: 4.5, launch: 7.3, inside: 8.6 };
    /** The Doomship in 'hold' at time t: climbing away until the beam lands,
     *  yanked back by it, then straining against it. a is its heading, nose up
     *  and to the right (away from the Ghostbusters), as in the QTE's fall. */
    function holdShip(t) {
        if (t < HOLD.catch) {
            const k = easeIn(seg(t, 0, HOLD.catch));
            return { x: lerp(960, 1090, k), y: lerp(440, 290, k), a: -0.36 };
        }
        const s = t - HOLD.catch;
        const jerk = easeOut(seg(s, 0, 0.45));
        const pull = Math.min(1, s / 0.8) * Math.sin(s * 1.7);
        return {
            x: lerp(1090, 1040, jerk) + pull * 14 + Math.sin(t * 13) * 3,
            y: lerp(290, 326, jerk) - pull * 7 + Math.cos(t * 11) * 2.5,
            a: lerp(-0.36, -0.2, jerk) - pull * 0.06
        };
    }
    /** Where Iron Man goes in: the top of the hull, behind the canopy. */
    function holdEntry(sh) {
        const ca = Math.cos(sh.a), sa = Math.sin(sh.a), k = 1.15;
        return { x: sh.x + (24 * ca + 12 * sa) * k, y: sh.y + (24 * sa - 12 * ca) * k };
    }
    SCENES.hold = {
        dur: 12.4, music: 'ghostbusters',
        subs: [
            [0.3, 2.7, 'RAY STANTZ', 'Doom\'s on that ship! It\'s taking off!'],
            [2.8, 5.0, 'PETER VENKMAN', 'Then grab it! Don\'t let go, Ray!'],
            [5.1, 7.7, 'IRON MAN', 'Keep it there. I\'m going in after Doom.'],
            [8.9, 12.0, 'EGON SPENGLER', 'We can hold it for about forty seconds. Probably.']
        ],
        setup: () => ({ fx: [] }),
        cues: [
            [HOLD.fire, () => snd('zap', 80, 0.8)],
            [HOLD.catch, (st) => {
                snd('bluntHit', 60, 0.7); shake(6);
                const sh = holdShip(HOLD.catch);
                burst(st.fx, sh.x, sh.y, 26, { sp: 260, life: 0.7, r: 2.4, c: ['#ffd27a', '#ffffff', '#aad4ff'], drag: 0.5 });
            }],
            [HOLD.iron, () => snd('repulsorCharge', 100)],
            [HOLD.launch, () => snd('dash', 100, 0.9)],
            [HOLD.inside, (st) => {
                snd('bluntHit', 60, 0.9); shake(7);
                const e = holdEntry(holdShip(HOLD.inside));
                burst(st.fx, e.x, e.y, 30, { sp: 220, life: 0.8, r: 2.6, c: ['#ffd27a', '#ff8a3a', '#ffffff'], drag: 0.5 });
            }]
        ],
        draw(ctx, t, st, dt) {
            const c = { x: 820, y: lerp(500, 482, ease(t / 12.4)), z: lerp(1.0, 1.05, ease(t / 12.4)) };
            wakanda(ctx, c, t);
            cam(ctx, c, 1, () => {
                const sh = holdShip(t);
                drawDoomship(ctx, sh.x, sh.y, 1.15, sh.a, t * 1000, { nukes: 1, thrust: 1 });
                // They stand clear of the left edge, so a narrow window keeps
                // all four, and high enough that a short one does too.
                const gbs = GHOSTBUSTERS.map((id, i) => ({ id, x: 362 + i * 64, y: 708 + (i % 2) * 18 }));
                const firing = t >= HOLD.fire;
                gbs.forEach(g => footShadow(ctx, g.x, g.y, 1));
                gbs.forEach(g => cast(ctx, g.id, g.x, g.y, facing(g, sh), { state: firing ? 'fire' : 'idle', phase: (t * 4) % 1 }));
                if (firing) {
                    // The streams reach out from the packs to the ship, then hold on.
                    const from = gbs.map(g => { const a = facing(g, sh); return { x: g.x + Math.cos(a) * 24, y: g.y + Math.sin(a) * 24 }; });
                    let cx = 0, cy = 0;
                    from.forEach(p => { cx += p.x; cy += p.y; });
                    cx /= from.length; cy /= from.length;
                    const da = Math.atan2(sh.y - cy, sh.x - cx);
                    const reach = easeOut(seg(t, HOLD.fire, HOLD.catch));
                    const to = { x: lerp(cx + Math.cos(da) * 130, sh.x, reach), y: lerp(cy + Math.sin(da) * 130, sh.y, reach) };
                    streams(ctx, from, to, t, seg(t, HOLD.fire, HOLD.fire + 0.12));
                    beamWrap(ctx, sh.x, sh.y, 1.15, t, seg(t, HOLD.catch, HOLD.catch + 0.4), sh.a);
                    if (t < HOLD.catch + 0.5) glow(ctx, sh.x, sh.y, 180, '255,200,120', 0.8 * (1 - seg(t, HOLD.catch, HOLD.catch + 0.5)) * seg(t, HOLD.catch - 0.05, HOLD.catch));
                }
                // Iron Man: up into the shot, a hover while he says it, then
                // in through the top of the hull.
                if (t > HOLD.iron && t < HOLD.inside + 0.15) {
                    const hover = { x: 760, y: 640 + Math.sin(t * 3) * 4 };
                    let p, state = 'idle';
                    if (t < HOLD.launch) {
                        const k = easeOut(seg(t, HOLD.iron, HOLD.iron + 0.8));
                        p = { x: hover.x, y: lerp(900, hover.y, k) };
                        if (k < 1) state = 'dash';
                    } else {
                        const e = holdEntry(sh);
                        const k = easeIn(seg(t, HOLD.launch, HOLD.inside));
                        p = { x: lerp(hover.x, e.x, k), y: lerp(hover.y, e.y, k) };
                        state = 'dash';
                    }
                    const a = 1 - seg(t, HOLD.inside - 0.08, HOLD.inside + 0.1);
                    glow(ctx, p.x, p.y + 18, 40, '255,220,150', 0.8 * a);
                    if (Math.random() < 0.8) burst(st.fx, p.x, p.y + 16, 2, { sp: 60, life: 0.5, r: 3, c: ['#ffd27a', '#ffffff'], a0: Math.PI / 2, spread: 0.8, drag: 0.4 });
                    cast(ctx, 'ironman', p.x, p.y, facing(p, sh), { scale: 1.1, state, alpha: a, rim: '#ffe6b0' });
                }
                // The way he went in, glowing for a moment after.
                if (t >= HOLD.inside) {
                    const e = holdEntry(sh);
                    glow(ctx, e.x, e.y, 60, '255,170,90', 0.7 * (1 - seg(t, HOLD.inside, HOLD.inside + 1.6)));
                }
                stepParts(ctx, st.fx, dt, true);
            });
            fade(ctx, 1 - seg(t, 0, 0.4));
            fade(ctx, seg(t, 12.0, 12.4));
        }
    };

    // 18b. The blast arrow ending's 'hold' (game.js, THE BLAST ARROW ENDING;
    //  played in place of 'hold' when the run rolled that ending). It opens
    //  the same way, beat for beat: the ship climbing away, the four streams
    //  going up and catching it, and Iron Man rising into the shot to go in
    //  after Doom. Then Hawkeye walks in and tells him to stay, and puts a
    //  blast arrow on the warhead under the hull. Three shots: the field,
    //  the cockpit (the ship warns Doom there is a bomb on it, and Doom snaps
    //  his four away with the Gauntlet, the way the other ending's cockpit
    //  shot has him do on the self-destruct count), and the field again for
    //  Hawkeye's last word before the detonation (EndEvent.detonate).
    const HAR = { iron: 4.5, hawk: 5.6, there: 6.9, draw: 9.0, loose: 9.9, hit: 10.3, cockpit: 12.9, turn: 15.4, snap: 18.7, outside: 20.0 };
    // The cockpit: Doom at the yoke, the other three behind him. [id, x, y, scale]
    const HAR_PILOT = { x: 770, y: 705 };
    const HAR_CREW = [['twistedgiant', 1170, 650, 0.72], ['lordtrick', 1085, 760, 1.05], ['twistedgiant', 1270, 730, 0.72]];
    /** The four streams from the Ghostbusters to the ship, and the loops of
     *  beam round its hull, at strength k: 'hold' draws the same thing. */
    function holdBeam(ctx, gbs, sh, t, reach, k) {
        const from = gbs.map(g => { const a = facing(g, sh); return { x: g.x + Math.cos(a) * 24, y: g.y + Math.sin(a) * 24 }; });
        let cx = 0, cy = 0;
        from.forEach(p => { cx += p.x; cy += p.y; });
        cx /= from.length; cy /= from.length;
        const da = Math.atan2(sh.y - cy, sh.x - cx);
        const to = { x: lerp(cx + Math.cos(da) * 130, sh.x, reach), y: lerp(cy + Math.sin(da) * 130, sh.y, reach) };
        streams(ctx, from, to, t, k);
    }
    SCENES.holdarrow = {
        dur: 22.6, music: 'ghostbusters',
        subs: [
            [0.3, 2.7, 'RAY STANTZ', 'Doom\'s on that ship! It\'s taking off!'],
            [2.8, 5.0, 'PETER VENKMAN', 'Then grab it! Don\'t let go, Ray!'],
            [5.1, 6.9, 'IRON MAN', 'Keep it there. I\'m going in after Doom.'],
            [7.0, 9.6, 'HAWKEYE', 'Stay down here, Tony. One blast arrow will do it.'],
            [10.6, 12.6, 'EGON SPENGLER', 'It\'s stuck to the warhead.'],
            [13.2, 15.4, 'DOOMSHIP', 'Warning. There is a bomb on the warhead.'],
            [15.6, 17.2, 'LORD TRICK', 'A bomb? Get us off this ship!'],
            [17.3, 19.0, 'DOCTOR DOOM', 'Doom is already leaving.'],
            [20.3, 22.2, 'HAWKEYE', 'Let it go. I\'ll set it off when it\'s clear.']
        ],
        setup: () => ({ fx: [] }),
        cues: [
            [HOLD.fire, () => snd('zap', 80, 0.8)],
            [HOLD.catch, (st) => {
                snd('bluntHit', 60, 0.7); shake(6);
                const sh = holdShip(HOLD.catch);
                burst(st.fx, sh.x, sh.y, 26, { sp: 260, life: 0.7, r: 2.4, c: ['#ffd27a', '#ffffff', '#aad4ff'], drag: 0.5 });
            }],
            [HAR.iron, () => snd('repulsorCharge', 100)],
            [HAR.loose, () => snd('arrowShoot', 80, 0.85)],
            [HAR.hit, (st) => {
                snd('bluntHit', 60, 1.6); shake(3);
                const w = warheadAt(holdShip(HAR.hit));
                burst(st.fx, w.x, w.y, 14, { sp: 150, life: 0.5, r: 2, c: ['#ffb347', '#ffffff', '#ff5a1f'], drag: 0.5 });
            }],
            [HAR.cockpit + 0.3, () => snd('zap', 200, 0.5)],
            // Doom's snap, the sound fight 7 used when he snapped onto the ship.
            [HAR.snap, (st) => {
                snd('neckSnap', 200, 1.2); shake(4);
                [['drdoom', HAR_PILOT.x, HAR_PILOT.y], ...HAR_CREW].forEach(([id, x, y]) => {
                    snapDust(st.fx, x, y, '#ffd27a', 12);
                    burst(st.fx, x, y, 10, { sp: 140, life: 0.8, r: 2, c: ['#ffd27a', '#fff2c0'], drag: 0.6 });
                });
            }]
        ],
        draw(ctx, t, st, dt) {
            if (t >= HAR.cockpit && t < HAR.outside) {
                // The cockpit, the beam's orange in the windows, every light red.
                const u = t - HAR.cockpit;
                const c = { x: 800, y: 560, z: lerp(1.0, 1.06, ease(u / (HAR.outside - HAR.cockpit))) };
                cockpit(ctx, c, t, { beam: true, alarm: true });
                cam(ctx, c, 1, () => {
                    const gone = seg(t, HAR.snap, HAR.snap + 0.3);
                    if (gone < 1) {
                        // Doom is flying it, his back to us, until the ship
                        // speaks; then he turns to the three behind him.
                        const turn = ease(seg(t, HAR.turn, HAR.turn + 0.6));
                        const da = -Math.PI / 2 + turn * (Math.PI / 2 + 0.25);
                        const tint = gone > 0 ? `rgba(255,214,120,${0.75 * Math.min(1, gone * 3)})` : undefined;
                        HAR_CREW.forEach(([id, x, y, s]) => {
                            footShadow(ctx, x, y, s * (id === 'twistedgiant' ? 2 : 1), 1 - gone);
                            cast(ctx, id, x, y, facing({ x, y }, HAR_PILOT), { scale: s, alpha: 1 - gone, tint, rim: '#ffb0a0' });
                        });
                        footShadow(ctx, HAR_PILOT.x, HAR_PILOT.y, 1.35, 1 - gone);
                        cast(ctx, 'drdoom', HAR_PILOT.x, HAR_PILOT.y, da, { scale: 1.35, alpha: 1 - gone, tint, rim: '#c8ffd8' });
                        // The Gauntlet coming up on his free hand.
                        const raise = seg(t, HAR.snap - 0.8, HAR.snap);
                        if (raise > 0) glow(ctx, HAR_PILOT.x + 30, HAR_PILOT.y - 26, 26 + 40 * raise, '255,210,110', (0.35 + 0.6 * raise) * (1 - gone));
                    }
                    if (t >= HAR.snap) glow(ctx, 960, 710, 380, '255,210,110', (reduced() ? 0.5 : 0.9) * (1 - seg(t, HAR.snap, HAR.snap + 1.0)));
                    stepParts(ctx, st.fx, dt, false);
                });
                fade(ctx, 1 - seg(u, 0, 0.4));
                fade(ctx, seg(t, HAR.outside - 0.35, HAR.outside));
                return;
            }
            const c = { x: 820, y: lerp(500, 482, ease(t / 12.9)), z: lerp(1.0, 1.05, ease(t / 12.9)) };
            wakanda(ctx, c, t);
            cam(ctx, c, 1, () => {
                const sh = holdShip(t);
                drawDoomship(ctx, sh.x, sh.y, 1.15, sh.a, t * 1000, { nukes: 1, thrust: 1 });
                const w = warheadAt(sh);
                const aim = facing(ARROW_HAWK, w);
                // The arrow, once it is in.
                if (t >= HAR.hit) blastArrow(ctx, w.x, w.y, aim, 1, t, true);
                const gbs = GHOSTBUSTERS.map((id, i) => ({ id, x: 362 + i * 64, y: 708 + (i % 2) * 18 }));
                const firing = t >= HOLD.fire;
                gbs.forEach(g => footShadow(ctx, g.x, g.y, 1));
                gbs.forEach(g => cast(ctx, g.id, g.x, g.y, facing(g, sh), { state: firing ? 'fire' : 'idle', phase: (t * 4) % 1 }));
                if (firing) {
                    holdBeam(ctx, gbs, sh, t, easeOut(seg(t, HOLD.fire, HOLD.catch)), seg(t, HOLD.fire, HOLD.fire + 0.12));
                    beamWrap(ctx, sh.x, sh.y, 1.15, t, seg(t, HOLD.catch, HOLD.catch + 0.4), sh.a);
                    if (t < HOLD.catch + 0.5) glow(ctx, sh.x, sh.y, 180, '255,200,120', 0.8 * (1 - seg(t, HOLD.catch, HOLD.catch + 0.5)) * seg(t, HOLD.catch - 0.05, HOLD.catch));
                }
                // Iron Man: up into the shot as in 'hold', and there he stays.
                // He looks round at Hawkeye when Hawkeye speaks.
                if (t > HAR.iron) {
                    const rise = easeOut(seg(t, HAR.iron, HAR.iron + 0.8));
                    const p = { x: ARROW_IRON.x, y: lerp(900, ARROW_IRON.y + Math.sin(t * 3) * 4, rise) };
                    const look = ease(seg(t, 7.0, 7.5)) - ease(seg(t, 9.4, 9.9));
                    let toShip = facing(p, sh), toHawk = facing(p, ARROW_HAWK);
                    if (toHawk - toShip > Math.PI) toHawk -= TAU;
                    if (toShip - toHawk > Math.PI) toHawk += TAU;
                    glow(ctx, p.x, p.y + 18, 40, '255,220,150', 0.8);
                    if (rise < 1 && Math.random() < 0.8) burst(st.fx, p.x, p.y + 16, 2, { sp: 60, life: 0.5, r: 3, c: ['#ffd27a', '#ffffff'], a0: Math.PI / 2, spread: 0.8, drag: 0.4 });
                    cast(ctx, 'ironman', p.x, p.y, lerp(toShip, toHawk, look), { scale: 1.1, state: rise < 1 ? 'dash' : 'idle', rim: '#ffe6b0' });
                }
                // Hawkeye: in from the right of the field, a look up at it,
                // the bow drawn, and the arrow away.
                if (t > HAR.hawk) {
                    const step = walk(t, HAR.hawk, HAR.there, { x: 980, y: 800 }, ARROW_HAWK);
                    const drawn = t >= HAR.draw && t < HAR.loose + 0.35;
                    footShadow(ctx, step.x, step.y, 1.1);
                    cast(ctx, 'hawkeye', step.x, step.y, step.moving ? facing(step, ARROW_HAWK) : aim, {
                        scale: 1.1, rim: '#ffe6b0',
                        state: step.moving ? 'walk' : drawn ? 'fire' : 'idle',
                        phase: drawn ? clamp(seg(t, HAR.loose, HAR.loose + 0.35), 0, 0.99) : undefined
                    });
                    // The arrow on the string, its light already lit, then in the air.
                    if (t >= HAR.draw && t < HAR.hit) {
                        const fly = easeIn(seg(t, HAR.loose, HAR.hit));
                        const from = { x: ARROW_HAWK.x + Math.cos(aim) * 26, y: ARROW_HAWK.y + Math.sin(aim) * 26 };
                        blastArrow(ctx, lerp(from.x, w.x, fly), lerp(from.y, w.y, fly), aim, 1, t, false);
                    }
                }
                stepParts(ctx, st.fx, dt, true);
            });
            fade(ctx, 1 - seg(t, 0, 0.4));
            // Out to the cockpit, and back in from it (only before the cut:
            // left on after it, this one would black out the field's return).
            if (t < HAR.cockpit) fade(ctx, seg(t, HAR.cockpit - 0.35, HAR.cockpit));
            if (t >= HAR.outside) fade(ctx, 1 - seg(t, HAR.outside, HAR.outside + 0.4));
            fade(ctx, seg(t, 22.2, 22.6));
        }
    };


    // 19. The QTE (window.EndEvent.qte, above): the cockpit, Iron Man against
    //  Doom for the yoke, the beam still glowing outside the windows.
    //  (The blast arrow ending plays the detonation here: EndEvent.detonate.)

    // 20. The sacrifice, and the closing shot at Doom's Base. Four shots:
    //  the ship climbing out with the warhead on it (why he flies away), the
    //  cockpit (he sets it off with himself inside, and behind his back Doom
    //  snaps the four of them out on the countdown), the blast far from Earth,
    //  and Doom's Base, where the four of them are safe.
    const SAC = { cockpit: 5.8, snap: 11.1, outside: 12.4, boom: 12.9, base: 15.3 };
    // Behind Iron Man in the cockpit, in the shadows: beaten off the yoke and
    // waiting. [id, x, y, scale]
    const SAC_VILLAINS = [['twistedgiant', 1150, 650, 0.72], ['drdoom', 1045, 730, 1.25], ['lordtrick', 1160, 780, 1.05], ['twistedgiant', 1262, 724, 0.72]];
    const SAC_PILOT = { x: 770, y: 705 };
    SCENES.sacrifice = {
        dur: 22.8, music: 'doom',
        subs: [
            [0.4, 2.8, 'IRON MAN', 'Doom\'s second warhead is still live.'],
            [3.0, 5.5, 'IRON MAN', 'Not over my planet. Taking it way out.'],
            [6.1, 8.3, 'IRON MAN', 'Self-destruct. Override all of it.'],
            [8.5, 10.0, 'IRON MAN', 'I am Iron Man.'],
            [10.2, 12.35, 'DOOMSHIP', 'Self-destruct in three. Two. One.'],
            [15.7, 17.1, '', 'Doom\'s Base.'],
            [17.2, 19.2, 'LORD TRICK', 'He never even saw us leave.'],
            [19.4, 22.4, 'DOCTOR DOOM', 'Stark died for nothing. Doom has the Gauntlet.']
        ],
        setup: () => ({ fx: [], deb: [] }),
        cues: [
            [6.1, () => snd('repulsorCharge', 100, 0.6)],
            // Doom's snap, the sound fight 7 used when he snapped onto the ship.
            [SAC.snap, (st) => {
                snd('neckSnap', 200, 1.2); shake(4);
                SAC_VILLAINS.forEach(([id, x, y]) => {
                    snapDust(st.fx, x, y, '#ffd27a', 12);
                    burst(st.fx, x, y, 10, { sp: 140, life: 0.8, r: 2, c: ['#ffd27a', '#fff2c0'], drag: 0.6 });
                });
            }],
            [SAC.boom, (st) => {
                boomSound(true); shake(30);
                burst(st.deb, 1000, 380, 50, { sp: 300, life: 3, r: 6, c: ['#55606b', '#2b3239', '#8b96a2'], drag: 0.9, rock: true });
                burst(st.fx, 1000, 380, 90, { sp: 500, life: 1.6, r: 3, c: ['#ffffff', '#ffd27a', '#c6ff4a'], drag: 0.7 });
            }]
        ],
        draw(ctx, t, st, dt) {
            if (t < SAC.cockpit) {
                // Out of Earth's sky, nose up, the planet falling away below.
                const c = { x: 800, y: 450, z: 1.0 };
                space(ctx, c);
                const k = ease(t / SAC.cockpit);
                cam(ctx, c, 0.6, () => planet(ctx, 'e616', 800, lerp(1350, 1100, k), lerp(720, 330, k), t, { spin: 0.01 }));
                cam(ctx, c, 1, () => {
                    const x = 800, y = lerp(560, 300, k), sc = lerp(1.1, 0.8, k);
                    drawDoomship(ctx, x, y, sc, -Math.PI / 2, t * 1000, { nukes: 1, thrust: 1 });
                    // The warhead still slung under it, live: a warning pulse
                    // on it while he says so, so the eye finds it.
                    const pulse = reduced() ? 0.6 : 0.5 + 0.5 * Math.sin(t * 7);
                    const on = 1 - 0.65 * seg(t, 2.8, 3.6);
                    glow(ctx, x + 48 * sc, y - 60 * sc, 80 * sc, '255,80,40', (0.2 + 0.5 * pulse) * on);
                });
                fade(ctx, 1 - seg(t, 0, 0.5));
                fade(ctx, seg(t, SAC.cockpit - 0.3, SAC.cockpit));
            } else if (t < SAC.outside) {
                const u = t - SAC.cockpit;
                const c = { x: 800, y: 560, z: lerp(1.0, 1.06, ease(u / (SAC.outside - SAC.cockpit))) };
                cockpit(ctx, c, t, { outside: 'space', alarm: t > 6.2 });
                cam(ctx, c, 1, () => {
                    // Iron Man at the yoke, eyes on the way out: his back is to
                    // us and to them the whole time.
                    footShadow(ctx, SAC_PILOT.x, SAC_PILOT.y, 1.35);
                    cast(ctx, 'ironman', SAC_PILOT.x, SAC_PILOT.y, -Math.PI / 2, { scale: 1.35, rim: '#ffe6b0' });
                    // Behind him, in shadow, the four of them. On the countdown
                    // Doom raises the Gauntlet (a glint on his hand) and snaps
                    // them all away, and Iron Man never turns round.
                    const gone = seg(t, SAC.snap, SAC.snap + 0.3);
                    if (gone < 1) {
                        SAC_VILLAINS.forEach(([id, x, y, s]) => {
                            footShadow(ctx, x, y, s * (id === 'twistedgiant' ? 2 : 1), 1 - gone);
                            // They go the way fight 7 sent them: a gold shimmer, then nothing.
                            const tint = gone > 0 ? `rgba(255,214,120,${0.75 * Math.min(1, gone * 3)})` : 'rgba(4,10,8,0.4)';
                            cast(ctx, id, x, y, facing({ x, y }, SAC_PILOT), { scale: s, alpha: 1 - gone, tint, rim: '#9fd8b4' });
                        });
                        const d = SAC_VILLAINS[1];
                        const raise = seg(t, SAC.snap - 0.8, SAC.snap);
                        glow(ctx, d[1] - 22, d[2] - 28, 26 + 40 * raise, '255,210,110', 0.35 + 0.6 * raise);
                    }
                    if (t >= SAC.snap) glow(ctx, 1130, 720, 300, '255,210,110', (reduced() ? 0.5 : 0.9) * (1 - seg(t, SAC.snap, SAC.snap + 1.0)));
                    stepParts(ctx, st.fx, dt, false);
                });
                fade(ctx, 1 - seg(u, 0, 0.4));
            } else if (t < SAC.base) {
                // Far out, Earth small and safe behind: the ship glows from
                // inside for a moment, then the warhead goes with it.
                const u = t - SAC.outside;
                const c = { x: 800, y: 450, z: lerp(1.0, 0.94, ease(u / (SAC.base - SAC.outside))) };
                space(ctx, c);
                cam(ctx, c, 0.4, () => planet(ctx, 'e616', 430, 680, 80, t, { spin: 0.01 }));
                cam(ctx, c, 1, () => {
                    if (t < SAC.boom) {
                        const k = seg(t, SAC.outside, SAC.boom);
                        const x = lerp(970, 1000, k);
                        drawDoomship(ctx, x, 380, 0.5, 0, t * 1000, { nukes: 1, thrust: 0.8 });
                        const flick = reduced() ? 1 : 0.7 + 0.3 * Math.sin(t * 40);
                        glow(ctx, x, 380, 50 + 110 * k, '230,255,170', (0.25 + 0.55 * k) * flick);
                    }
                    stepParts(ctx, st.deb, dt, false);
                    blast(ctx, 1000, 380, 200, (t - SAC.boom) / 2.4, '220,255,140');
                    stepParts(ctx, st.fx, dt, true);
                });
                fade(ctx, 1 - seg(u, 0, 0.15));
                fade(ctx, t >= SAC.boom ? (1 - seg(t, SAC.boom, SAC.boom + 0.8)) * (reduced() ? 0.45 : 0.9) : 0, '#fbffe8');
                fade(ctx, seg(t, SAC.base - 0.4, SAC.base));
            } else {
                baseShot(ctx, t, t - SAC.base);
            }
        }
    };
    /** Doom's Base, the shot both endings close on, `u` seconds in (7.5 s
     *  long). The last of the blast fades in the window; the four of them
     *  watch it, and Doom turns round for his line (4 s in). */
    function baseShot(ctx, t, u) {
        const c = { x: 800, y: 560, z: lerp(1.0, 1.12, ease(u / 7.5)) };
        doomBase(ctx, c, t, { flash: 1 - seg(u, 0, 2.4) });
        const turn = ease(seg(u, 4.0, 4.6));
        const da = -Math.PI / 2 + turn * Math.PI;
        cam(ctx, c, 1, () => {
            [['twistedgiant', 500, 720, 1.1], ['lordtrick', 650, 740, 1.15], ['drdoom', 800, 720, 1.35], ['twistedgiant', 1110, 720, 1.1]].forEach(([id, x, y, s]) => {
                footShadow(ctx, x, y, s * (id === 'twistedgiant' ? 2 : 1));
                cast(ctx, id, x, y, id === 'drdoom' ? da : -Math.PI / 2 + (x - 800) * 0.0008, { scale: s, rim: id === 'drdoom' ? '#c8ffd8' : '#ffe0b0' });
            });
            // The Gauntlet on Doom's free hand, turning with him: the
            // same solid gold glove as the end scene's last picture
            // (endShotDoom's hand, 18 forward and 28 to the side at
            // scale 1.9, is 13 and 20 at his 1.35 here), so it is on
            // screen as a thing he wears when he says he has it. A soft
            // glow alone, out past his body, read as a smudge on the
            // floor. The pulse never drops below most of its strength.
            const g = reduced() ? 0.9 : 0.85 + 0.15 * Math.sin(t * 3);
            const hx = 800 + Math.cos(da) * 13 - Math.sin(da) * 20, hy = 720 + Math.sin(da) * 13 + Math.cos(da) * 20;
            glow(ctx, hx, hy, 60, '255,210,110', 0.55 * g);
            ctx.fillStyle = '#7a5410';
            ctx.beginPath(); ctx.arc(hx, hy, 6, 0, TAU); ctx.fill();
            ctx.fillStyle = '#ffd34d';
            ctx.beginPath(); ctx.arc(hx, hy, 4.8, 0, TAU); ctx.fill();
            glow(ctx, hx, hy, 14, '255,250,230', 0.85 * g);
        });
        fade(ctx, 1 - seg(u, 0, 0.6));
        fade(ctx, seg(u, 7.1, 7.5));
    }

    // 20b. The blast arrow ending's 'sacrifice' (played in its place): nobody
    //  had to fly the warhead anywhere. Two shots: the field after the
    //  blast, the last of it going out high in the sky where the detonation
    //  left it, Iron Man down on the ground beside Hawkeye; and Doom's Base,
    //  the same shot the other ending closes on (baseShot), where the four of
    //  them are safe and Doom still has the Gauntlet.
    const ARS = { base: 9.0 };
    SCENES.arrowsaved = {
        dur: ARS.base + 7.5, music: 'avengers',
        subs: [
            [0.6, 3.0, 'IRON MAN', 'I was about to fly that thing into space.'],
            [3.2, 4.9, 'HAWKEYE', 'You\'re welcome, Tony.'],
            [5.2, 8.3, 'IRON MAN', 'Doom got off before it blew. He\'s still out there.'],
            [ARS.base + 0.4, ARS.base + 1.8, '', 'Doom\'s Base.'],
            [ARS.base + 1.9, ARS.base + 3.9, 'LORD TRICK', 'They never even saw us leave.'],
            [ARS.base + 4.1, ARS.base + 7.1, 'DOCTOR DOOM', 'Let them cheer. Doom has the Gauntlet.']
        ],
        setup: () => ({ fx: [] }),
        cues: [
            [1.0, () => snd('dash', 100, 0.8)],
            [ARS.base, () => { if (B && B.music) B.music('doom'); }]
        ],
        draw(ctx, t, st, dt) {
            if (t >= ARS.base) { baseShot(ctx, t, t - ARS.base); return; }
            const c = { x: lerp(850, 800, ease(t / ARS.base)), y: lerp(466, 520, ease(t / ARS.base)), z: lerp(1.0, 1.16, ease(t / ARS.base)) };
            wakanda(ctx, c, t);
            cam(ctx, c, 1, () => {
                // What is left of the blast, where the ship went: the same
                // yellow-green, thinning out.
                const k = 1 - 0.8 * seg(t, 0, ARS.base);
                glow(ctx, DET_VANISH.x - 40, DET_VANISH.y + 14, 260, '220,255,140', 0.4 * k);
                glow(ctx, DET_VANISH.x - 40, DET_VANISH.y + 14, 50, '251,255,232', 0.55 * k);
                const gbs = GHOSTBUSTERS.map((id, i) => ({ id, x: 362 + i * 64, y: 708 + (i % 2) * 18 }));
                gbs.forEach(g => footShadow(ctx, g.x, g.y, 1));
                // They turn from the sky to the two of them.
                const turn = ease(seg(t, 1.2, 2.2));
                gbs.forEach(g => {
                    const up = facing(g, DET_VANISH);
                    cast(ctx, g.id, g.x, g.y, lerp(up, facing(g, ARROW_HAWK), turn), { rim: '#d8ffc8' });
                });
                // Iron Man comes down out of his hover and lands by Hawkeye.
                const land = ease(seg(t, 0.4, 1.6));
                const I = { x: lerp(ARROW_IRON.x, 842, land), y: lerp(ARROW_IRON.y, 738, land) };
                const H = ARROW_HAWK;
                const face = ease(seg(t, 1.4, 2.2));
                footShadow(ctx, H.x, H.y, 1.1);
                cast(ctx, 'hawkeye', H.x, H.y, lerp(facing(H, DET_VANISH), facing(H, I), face), { scale: 1.1, rim: '#ffe6b0' });
                footShadow(ctx, I.x, I.y, 1.1, land);
                if (land < 1) glow(ctx, I.x, I.y + 18, 36, '255,220,150', 0.7 * (1 - land));
                cast(ctx, 'ironman', I.x, I.y, lerp(facing(I, DET_VANISH), facing(I, H), face), { scale: 1.1, state: land < 1 ? 'dash' : 'idle', rim: '#ffe6b0' });
                stepParts(ctx, st.fx, dt, true);
            });
            fade(ctx, 1 - seg(t, 0, 0.6));
            fade(ctx, seg(t, ARS.base - 0.4, ARS.base));
        }
    };

    // 21. The end: the season-change cards. Each card has a picture of its
    //     own under it, so what it says is also shown: Earth-616 whole, with
    //     the last of the blast going out up and to the right of it, where the
    //     sacrifice showed the Doomship go (Tony); the Ghostbusters at their
    //     green portal in Wakanda, where the player last saw them (the season
    //     change); Doom at his base with the Gauntlet on his hand (what comes
    //     next). The pictures change through black in the gaps
    //     between the cards, are dimmed under the words, and keep to the top
    //     corner and the bottom third, clear of the middle where the cards sit.
    //     The gaps are 0.6 s so each card has faded out (0.3 s out in
    //     styles.css, .ee-card)
    //     before the next one's words go in; the season card has the most to
    //     read, so it stays longest.
    SCENES.end = {
        // The first card is the ending's: data.ending is 'arrow' after the
        // blast arrow ending (game.js, runEndEventStep), where nobody died
        // for it. The picture under it is the same blast either way.
        dur: 13.7, music: 'doom', cards: (data) => [
            { at: 0.5, until: 3.9, eyebrow: 'Season 3 Doom Event', title: data && data.ending === 'arrow'
                ? 'Hawkeye\'s blast arrow saved Earth-616.\nIron Man came home.'
                : 'Tony Stark gave his life to save Earth-616.', text: '', color: '#ffd23a' },
            // One sentence a line: setCard() splits a title at the end of each
            // sentence (the '\n' is only whitespace to it), so the two read as
            // two lines, never as "...is over. The / Ghostbusters...".
            { at: 4.5, until: 9.3, eyebrow: 'Season change', title: 'The Halloween mini-season is over.\nThe Ghostbusters mini-season has begun.', text: '', color: '#9dff6a' },
            { at: 9.9, until: 13.3, eyebrow: 'Coming next', title: 'Marvel Season, Part 2: Doom has the Gauntlet.', text: '', color: '#3cff7a' }
        ],
        draw(ctx, t) {
            if (t < 4.2) endShotEarth(ctx, t);
            else if (t < 9.6) endShotSeason(ctx, t, t - 4.2);
            else endShotDoom(ctx, t, t - 9.6);
            fade(ctx, 0.35);
            // In from black, through black at each change of picture, out to black.
            fade(ctx, 1 - seg(t, 0, 0.5));
            fade(ctx, seg(t, 3.9, 4.2) * (1 - seg(t, 4.2, 4.6)));
            fade(ctx, seg(t, 9.3, 9.6) * (1 - seg(t, 9.6, 10.0)));
            fade(ctx, seg(t, 13.3, 13.7));
        }
    };
    /** Card 1's picture: Earth-616 low in the corner, safe, and up and to
     *  the right of it the last of the blast going out, with a few sparks
     *  still drifting off it. It is laid out the way the sacrifice's last
     *  shot of space was (Earth low on the left, the Doomship blowing up
     *  above it on the right) and in that blast's yellow-green and white, so
     *  the player sees it as the same explosion, and so as Tony. The sparks
     *  are placed by the clock from a fixed seed, not by Math.random(), so a
     *  held frame stays still. */
    function endShotEarth(ctx, t) {
        const c = { x: 800 - t * 8, y: 450, z: 1 + t * 0.012 };
        space(ctx, c);
        cam(ctx, c, 0.3, () => planet(ctx, 'e616', 330, 930, 270, t, { spin: 0.01 }));
        cam(ctx, c, 0.5, () => {
            const X = 1200, Y = 250, k = 1 - 0.7 * seg(t, 0, 4.2);
            glow(ctx, X, Y, 230, '220,255,140', 0.4 * k);
            glow(ctx, X, Y, 44, '251,255,232', 0.6 * k);
            const r = rng(616);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            // What is left of its shockwave: the same flat, tilted pair of
            // rings the blast threw out, thin now and still widening, which
            // is what tells it apart from a star.
            const rr = 300 + 12 * t;
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = `rgba(255,240,220,${0.22 * k})`;
            ctx.beginPath(); ctx.ellipse(X, Y, rr, rr * 0.28, -0.12, 0, TAU); ctx.stroke();
            ctx.strokeStyle = `rgba(220,255,140,${0.18 * k})`;
            ctx.beginPath(); ctx.ellipse(X, Y, rr * 0.92, rr * 0.26, -0.12, 0, TAU); ctx.stroke();
            for (let i = 0; i < 18; i++) {
                const a = r() * TAU, sp = 10 + r() * 26, d = 26 + r() * 80 + sp * t;
                ctx.globalAlpha = (0.35 + r() * 0.5) * k;
                ctx.fillStyle = i % 3 ? '#c6ff4a' : '#ffd27a';
                ctx.beginPath(); ctx.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.8, 1.2 + r() * 1.6, 0, TAU); ctx.fill();
            }
            ctx.restore();
        });
    }
    /** Card 2's picture: the four Ghostbusters shoulder to shoulder in front
     *  of their green portal on the Wakandan plain at dusk. Low in the frame,
     *  under the card. */
    function endShotSeason(ctx, t, u) {
        // Framed low, so the horizon and the towers sit above the card and
        // the plain ground is what the words go over.
        const c = { x: 800 - u * 6, y: 610, z: 1.05 + u * 0.012 };
        wakanda(ctx, c, t);
        endShade(ctx, 0.55);
        cam(ctx, c, 1, () => {
            portal(ctx, 800, 726, 104, seg(u, 0.1, 1.0), t * 1000, 'gb', 0.42);
            const gbs = GHOSTBUSTERS.map((id, i) => ({ id, x: 800 + (i - 1.5) * 84, y: 788 + (i % 2) * 10 }));
            gbs.forEach(g => footShadow(ctx, g.x, g.y, 1));
            gbs.forEach(g => cast(ctx, g.id, g.x, g.y, Math.PI / 2 + (g.x - 800) * 0.0016, { rim: '#d8ffc8' }));
        });
    }
    /** Card 3's picture: Doom alone at his base, facing out, with the
     *  Gauntlet on his hand, a gold glove that glows; a slow push in. Framed close and low,
     *  so the floor rises over the bottom of the big window and Earth-616
     *  in it is not sitting right behind the words. */
    function endShotDoom(ctx, t, u) {
        const k = ease(u / 4.1);
        const c = { x: 800, y: lerp(630, 645, k), z: lerp(1.25, 1.34, k) };
        doomBase(ctx, c, t, { flash: 0 });
        endShade(ctx, 0.5);
        cam(ctx, c, 1, () => {
            footShadow(ctx, 800, 770, 1.9);
            cast(ctx, 'drdoom', 800, 770, Math.PI / 2, { scale: 1.9, rim: '#c8ffd8' });
            // On his free hand (the Nullifier is in the other one): a solid
            // gold glove under the glow, so it shows as a thing he is
            // wearing on every frame and not as a light near his mask, and a
            // pulse that never drops below most of its strength.
            const g = 0.85 + 0.15 * Math.sin(t * 3);
            glow(ctx, 772, 788, 80, '255,210,110', 0.55 * g);
            ctx.fillStyle = '#7a5410';
            ctx.beginPath(); ctx.arc(772, 788, 8, 0, TAU); ctx.fill();
            ctx.fillStyle = '#ffd34d';
            ctx.beginPath(); ctx.arc(772, 788, 6.5, 0, TAU); ctx.fill();
            glow(ctx, 772, 788, 18, '255,250,230', 0.85 * g);
        });
    }
    /** The top of the frame darkened down to where the cards sit, so the
     *  words read cleanly over a bright sky or a window, while the bottom
     *  third, where the subject stands, keeps its light. Fixed to the frame,
     *  not the world, so it does not move with the camera. */
    function endShade(ctx, a) {
        const g = ctx.createLinearGradient(0, 120, 0, 600);
        g.addColorStop(0, `rgba(0,0,0,${a})`);
        g.addColorStop(0.75, `rgba(0,0,0,${a * 0.8})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-400, -300, VW + 800, 900);
    }

    /** A quiet room at night: a wall, a window on the stars with the moon in
     *  it, a lamp, and a workbench across the front with the pot on it. */
    function quietRoom(ctx, c, t) {
        cam(ctx, c, 0.35, () => {
            const wall = ctx.createLinearGradient(0, -200, 0, VH);
            wall.addColorStop(0, '#0d1422'); wall.addColorStop(1, '#1b2230');
            ctx.fillStyle = wall; ctx.fillRect(-400, -300, VW + 800, VH + 600);
            // The window, stars and the moon through it.
            ctx.save();
            ctx.beginPath(); ctx.rect(980, 150, 420, 330); ctx.clip();
            ctx.fillStyle = '#03050c'; ctx.fillRect(980, 150, 420, 330);
            ctx.drawImage(starLayer(1), -200, -60);
            glow(ctx, 1290, 250, 120, '220,230,255', 0.35);
            ctx.fillStyle = '#e8ecf4'; ctx.beginPath(); ctx.arc(1290, 250, 34, 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(160,170,190,0.5)';
            ctx.beginPath(); ctx.arc(1280, 242, 7, 0, TAU); ctx.arc(1302, 262, 5, 0, TAU); ctx.fill();
            ctx.restore();
            ctx.strokeStyle = '#2b3442'; ctx.lineWidth = 14; ctx.strokeRect(980, 150, 420, 330);
            ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(1190, 150); ctx.lineTo(1190, 480); ctx.stroke();
        });
        cam(ctx, c, 1, () => {
            // The lamp's warm pool.
            glow(ctx, 430, 520, 520, '255,190,110', 0.28);
            ctx.fillStyle = '#2a2018'; ctx.fillRect(418, 430, 24, 230);
            ctx.fillStyle = '#c98a3e';
            ctx.beginPath(); ctx.moveTo(370, 440); ctx.lineTo(490, 440); ctx.lineTo(462, 380); ctx.lineTo(398, 380); ctx.closePath(); ctx.fill();
            glow(ctx, 430, 450, 120, '255,210,140', 0.5);
            // The bench: a top, lit along its front edge, and the face below.
            ctx.fillStyle = '#4a3322'; ctx.fillRect(-300, 650, VW + 600, 40);
            ctx.fillStyle = '#7a5636'; ctx.fillRect(-300, 650, VW + 600, 5);
            ctx.fillStyle = '#2b1e14'; ctx.fillRect(-300, 690, VW + 600, VH);
        });
    }
    /** The pot: terracotta, a rim, the soil in it. (x, y) is the soil's middle. */
    function pot(ctx, x, y, s) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s, s);
        const body = ctx.createLinearGradient(-60, 0, 60, 0);
        body.addColorStop(0, '#d98a5a'); body.addColorStop(0.5, '#b8653a'); body.addColorStop(1, '#7a3f22');
        ctx.fillStyle = body;
        ctx.beginPath(); ctx.moveTo(-52, 10); ctx.lineTo(52, 10); ctx.lineTo(40, 96); ctx.lineTo(-40, 96); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c4703f'; ctx.fillRect(-62, -6, 124, 20);
        ctx.fillStyle = 'rgba(255,220,180,0.35)'; ctx.fillRect(-62, -6, 124, 4);
        ctx.fillStyle = '#2a1b10';
        ctx.beginPath(); ctx.ellipse(0, -4, 54, 10, 0, 0, TAU); ctx.fill();
        ctx.restore();
    }

    // 22. After the end (2026-11-01): Rocket plants the twig, and Groot comes
    //     straight up out of the pot, a sapling again. Rocket steps up to the
    //     pot and leans over it to plant it by hand and pat the soil down, then
    //     straightens; the camera pushes in on the two of them
    //     while they talk, and pulls back for the card so its words go over
    //     the wall and the window, with the two of them below.
    SCENES.replant = {
        dur: 21.0, music: 'avengers',
        subs: [
            [0.6, 2.6, '', 'Later. Somewhere quiet.'],
            [2.9, 5.0, 'ROCKET', 'Okay, buddy. Your turn.'],
            [9.1, 10.6, 'GROOT', 'I am Groot.'],
            // Two lines rather than one at 18 characters a second.
            [10.8, 12.3, 'ROCKET', 'Yeah. Welcome back.'],
            [12.4, 14.6, 'ROCKET', 'We\'re starting over, you and me.']
        ],
        cards: [
            { at: 14.8, until: 20.6, eyebrow: 'After the Doom Event', title: 'Groot is growing again.', text: 'He starts over at level 1. His contracts in the Dossier grow him back up.', color: '#8fbf5e' }
        ],
        setup: () => ({ fx: [] }),
        cues: [
            // Rocket pats the soil down over it.
            [4.4, (st) => burst(st.fx, 820, 676, 10, { sp: 60, life: 0.6, r: 2.4, c: ['#3a2716', '#5a3d24'], a0: -Math.PI / 2, spread: 2.4, g: 140, drag: 0.6 })],
            [5.6, () => snd('zap', 200, 1.9)],
            [7.6, (st) => { snd('zap', 200, 2.4); burst(st.fx, 820, 620, 26, { sp: 140, life: 1.0, r: 2.2, c: ['#9dff6a', '#d8ffc8', '#8fbf5e'], drag: 0.5 }); }]
        ],
        draw(ctx, t, st, dt) {
            // In on the pot through the planting and the growing, held close
            // for the talk, then back out and up under Rocket's last line, so
            // the two of them are already below the card when it comes in
            // and its words go over the wall. A slow drift out after that,
            // so the card does not sit over a frozen frame.
            const pin = ease(seg(t, 0, 10)), back = ease(seg(t, 13.0, 15.0));
            const c = {
                x: lerp(lerp(810, 770, pin), 790, back),
                y: lerp(lerp(560, 615, pin), 470, back),
                z: lerp(lerp(1.35, 1.8, pin), 1.12, back) - 0.04 * seg(t, 15.0, 21.0)
            };
            quietRoom(ctx, c, t);
            cam(ctx, c, 1, () => {
                const P = { x: 820, y: 676 };
                // Rocket: one step up to the pot's side with the twig, then a
                // lean in over the rim to push it in and pat the soil (his hand
                // ends over the soil, so the twig only goes the last few
                // inches by itself), and back up. He starts back a little when
                // Groot comes up.
                const step = walk(t, 2.0, 3.2, { x: 660, y: 640 }, { x: 712, y: 640 });
                const lean = 24 * (ease(seg(t, 3.2, 3.7)) - ease(seg(t, 4.8, 5.3)));
                const startle = 10 * (seg(t, 7.6, 7.85) - seg(t, 8.0, 8.9));
                const R = { x: step.x - startle + lean, y: step.y };
                const pat = t > 4.2 && t < 4.8 ? 0.25 * Math.sin((t - 4.2) * 20) : 0;
                cast(ctx, 'rocket', R.x, R.y, facing(R, P) + pat, { scale: 1.2, state: step.moving ? 'walk' : 'idle', rim: '#ffd8b0' });
                pot(ctx, P.x, P.y, 1);
                // The twig: out of his pocket and up in his hand, carried over,
                // turned upright and pushed into the soil.
                const out = ease(seg(t, 0.9, 1.9)), plant = ease(seg(t, 3.3, 4.2));
                const pocket = { x: R.x - 4, y: R.y + 26 }, hand = { x: R.x + 42, y: R.y - 22 };
                const hx = lerp(pocket.x, hand.x, out), hy = lerp(pocket.y, hand.y, out);
                const tx = lerp(hx, P.x, plant);
                const ty = lerp(hy, P.y - 14, plant) + seg(t, 4.2, 4.7) * 10;
                const sprout = ease(seg(t, 5.6, 7.6));
                const bloom = seg(t, 7.4, 8.6);
                if (bloom < 1) {
                    // Cut off at the soil line, so the end that goes in is
                    // hidden by the soil; everything above it shows, which is
                    // the whole twig until it is planted.
                    ctx.save();
                    ctx.beginPath(); ctx.rect(-400, -400, VW + 800, P.y - 3 + 400); ctx.clip();
                    twig(ctx, tx, ty, lerp(-0.3 + out * 0.4, -Math.PI / 2 + 0.2, plant), 1, (1 - bloom) * seg(t, 0.9, 1.1));
                    ctx.restore();
                }
                // The sapling: a stem, two leaves opening, then Groot himself.
                if (sprout > 0 && bloom < 1) {
                    const h = 70 * sprout;
                    ctx.save();
                    ctx.globalAlpha = 1 - bloom;
                    ctx.strokeStyle = '#6f8f45'; ctx.lineWidth = 6; ctx.lineCap = 'round';
                    ctx.beginPath(); ctx.moveTo(P.x, P.y - 4); ctx.quadraticCurveTo(P.x + 10 * Math.sin(t * 3), P.y - h * 0.6, P.x, P.y - h); ctx.stroke();
                    const open = seg(t, 6.6, 7.6);
                    ctx.fillStyle = '#8fbf5e';
                    [-1, 1].forEach(sg => {
                        ctx.beginPath(); ctx.ellipse(P.x + sg * 14 * open, P.y - h - 4, 4 + 12 * open, 5 + 2 * open, sg * (0.6 - 0.3 * open), 0, TAU); ctx.fill();
                    });
                    ctx.restore();
                    glow(ctx, P.x, P.y - h, 50 + 40 * sprout, '150,255,110', 0.35 + 0.3 * sprout);
                }
                if (bloom > 0) {
                    const G = { x: P.x, y: P.y - 34 * ease(bloom) };
                    // He comes up facing out, then turns to Rocket to speak.
                    // The angle to Rocket is taken the short way round (up and
                    // over to the left), whatever side of him Rocket is on.
                    let toR = facing(G, R);
                    if (toR > 0) toR -= TAU;
                    const turn = ease(seg(t, 8.8, 9.3));
                    const sway = Math.sin(t * 2.2) * lerp(0.2, 0.1, turn);
                    glow(ctx, P.x, P.y - 40, 120, '150,255,110', 0.5 * (1 - seg(t, 8.6, 10.2)) + 0.12);
                    cast(ctx, 'groot', G.x, G.y, lerp(-Math.PI / 2, toR, turn) + sway, { scale: 0.32 + 0.23 * ease(bloom), alpha: bloom, rim: '#e8ffd0' });
                    // His feet are still in the soil: draw the rim back over them.
                    ctx.fillStyle = '#c4703f'; ctx.fillRect(P.x - 62, P.y - 6, 124, 20);
                    ctx.fillStyle = 'rgba(255,220,180,0.35)'; ctx.fillRect(P.x - 62, P.y - 6, 124, 4);
                }
                stepParts(ctx, st.fx, dt, false);
            });
            fade(ctx, 1 - seg(t, 0, 0.6));
            fade(ctx, seg(t, 20.6, 21.0));
        }
    };

    // 23. Goose (2026-11-11, the owner's ask: "make a cutscene after the
    //     rocket scene in the event where goose uses his mouth to teleport
    //     himself in front of captain marvel and nick fury catching up, as
    //     soon as nick sees goose, he starts sprinting"). The Helicarrier's
    //     bridge, quiet now. Fury and Captain Marvel talk; Goose has been
    //     sitting off to the right the whole time. His mouth opens, the
    //     tentacles go out of it to the floor in front of the two of them and
    //     take hold, and he is there, not here. Fury looks down, sees what it
    //     is and runs for it (the cat took his eye once). Goose watches him
    //     go, walks round to Captain Marvel and sits down beside her, so the
    //     two of them are under the card that says what he is now: the first
    //     sidekick (SIDEKICKS in game.js; sprite-kit.js draws him).
    //     The lines are the same after either ending: nobody says who lived.
    //     Everyone stays inside the middle of the frame, so a narrow pane
    //     still shows whoever is speaking.
    const GOOSE_FURY = { x: 640, y: 700 }, GOOSE_CAROL = { x: 880, y: 700 };
    const GOOSE_SAT = { x: 1170, y: 790 }, GOOSE_LANDS = { x: 762, y: 800 };
    const GOOSE_STAYS = { x: 968, y: 776 };       // beside Captain Marvel, for the card
    const GOOSE_OUT = 10.4;       // the tentacles leave his mouth
    const GOOSE_JUMP = 11.0;      // he is at the other end of them
    const GOOSE_RUN = 12.3;       // Fury goes
    const GOOSE_RUN_FOR = 1.7;
    const GOOSE_PURPLE = '192,90,216';
    /** Fury on the bridge at time t: where he stands, the start back when he
     *  sees the cat, and the run, which builds up speed. */
    function gooseFuryAt(t) {
        const run = seg(t, GOOSE_RUN, GOOSE_RUN + GOOSE_RUN_FOR);
        const back = 18 * easeOut(seg(t, GOOSE_JUMP + 0.5, GOOSE_JUMP + 0.68));
        return { x: GOOSE_FURY.x - back - 1080 * run * run, y: GOOSE_FURY.y + 34 * run * run, run };
    }
    SCENES.goose = {
        dur: 23.0, music: 'avengers',
        subs: [
            [0.6, 2.4, '', 'Later. On the Helicarrier.'],
            [2.7, 5.1, 'NICK FURY', 'You missed quite a fight, Danvers.'],
            [5.3, 8.4, 'CAPTAIN MARVEL', 'I came as fast as I could. It is a big galaxy.'],
            [8.6, 10.5, 'CAPTAIN MARVEL', 'And I did not come alone.'],
            [11.6, 12.4, 'GOOSE', 'Meow.'],
            [12.5, 14.0, 'NICK FURY', 'No. Not the cat!'],
            [14.3, 16.5, 'CAPTAIN MARVEL', 'It was one eye, Fury. Let it go.']
        ],
        cards: [
            { at: 16.8, until: 22.6, eyebrow: 'After the Doom Event', title: 'Goose is your first sidekick.', text: 'He follows Nick Fury and Captain Marvel into fights. You can find him in Kamino, under Sidekicks.', color: '#e8923a' }
        ],
        setup: () => ({ fx: [] }),
        cues: [
            [GOOSE_OUT, () => snd('dash', 120, 0.8)],
            // Gone from where he sat, and there in front of them.
            [GOOSE_JUMP, (st) => {
                snd('zap', 200, 1.7);
                const o = { sp: 150, life: 0.7, r: 2.6, c: ['#c05ad8', '#e58ae6', '#f3d2ff'], drag: 0.4, shrink: true };
                burst(st.fx, GOOSE_SAT.x, GOOSE_SAT.y, 22, o);
                burst(st.fx, GOOSE_LANDS.x, GOOSE_LANDS.y, 26, o);
            }],
            [GOOSE_RUN, () => snd('dash', 120, 1.3)]
        ].concat([0.25, 0.55, 0.85, 1.1].map(d => [GOOSE_RUN + d, (st) => {
            // What his boots kick up behind him.
            const f = gooseFuryAt(GOOSE_RUN + d);
            burst(st.fx, f.x + 30, f.y + 22, 7, { sp: 80, life: 0.5, r: 3, c: ['rgba(150,185,230,0.55)', 'rgba(200,220,245,0.45)'], a0: 0, spread: 1.4, drag: 0.3, shrink: true });
        }])),
        draw(ctx, t, st, dt) {
            const SK = window.SpriteKit;
            const F0 = GOOSE_FURY, C = GOOSE_CAROL, G0 = GOOSE_SAT, D = GOOSE_LANDS;
            const ms = t * 1000;
            // Held on the two of them, a little closer as they talk; across to
            // the cat for what he does and back with him; then out and a
            // little down, which takes the wall of screens off the top of the
            // frame, so the card's words go over plain dark wall with Captain
            // Marvel and the cat below them.
            const toCat = ease(seg(t, 9.0, 10.0)) * (1 - ease(seg(t, GOOSE_JUMP - 0.05, GOOSE_JUMP + 0.5)));
            const back = ease(seg(t, 14.6, 16.6));
            const c = {
                x: lerp(lerp(790, 985, toCat), 800, back),
                y: lerp(lerp(650, 710, toCat), 716, back),
                z: lerp(lerp(1.22 + 0.05 * seg(t, 0, 9), 1.5, toCat), 1.12, back) - 0.03 * seg(t, 16.6, 23.0)
            };
            bridgeRoom(ctx, c, t, 0);
            cam(ctx, c, 1, () => {
                // The deck plate they stand on, and the screens' light on it,
                // so nobody is a dark shape on a dark floor.
                ctx.fillStyle = '#0c1a2c';
                ctx.beginPath(); ctx.ellipse(800, 770, 640, 160, 0, 0, TAU); ctx.fill();
                ctx.strokeStyle = 'rgba(80,190,255,0.5)'; ctx.lineWidth = 3; ctx.stroke();
                ctx.strokeStyle = 'rgba(80,190,255,0.16)'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(800, 770, 450, 110, 0, 0, TAU); ctx.stroke();
                glow(ctx, 770, 650, 430, '80,170,255', 0.17);

                const jumped = t >= GOOSE_JUMP;
                const f = gooseFuryAt(t);
                // ── Captain Marvel: on Fury, a look across at the cat as she
                // says she did not come alone, down at him when he lands,
                // after Fury as he goes, and down at the cat again once he
                // has sat down next to her.
                let cAng = lerp(Math.PI, facing(C, G0), ease(seg(t, 9.0, 9.8)));
                cAng = lerp(cAng, facing(C, D), ease(seg(t, GOOSE_JUMP + 0.1, GOOSE_JUMP + 0.5)));
                cAng = lerp(cAng, Math.PI, ease(seg(t, GOOSE_RUN + 0.2, GOOSE_RUN + 1.0)));
                cAng = lerp(cAng, facing(C, GOOSE_STAYS), ease(seg(t, 16.3, 17.1)));
                footShadow(ctx, C.x, C.y, 1.4);
                cast(ctx, 'captainmarvel', C.x, C.y, cAng + Math.sin(t * 1.3) * 0.03, { scale: 1.4, rim: '#ffe6b0' });

                // ── Fury: on her, then down at what has turned up at his
                // feet, a start back, round, and away to the left.
                if (f.x > -260) {
                    let fAng = lerp(facing(F0, C), facing(F0, D), ease(seg(t, GOOSE_JUMP + 0.4, GOOSE_JUMP + 0.6)));
                    fAng = lerp(fAng, Math.PI, ease(seg(t, GOOSE_RUN, GOOSE_RUN + 0.25)));
                    const running = f.run > 0 && f.run < 1;
                    footShadow(ctx, f.x, f.y, 1.4);
                    // The walk cycle on a faster clock is the sprint.
                    cast(ctx, 'fury', f.x, f.y, fAng + (running ? 0 : Math.sin(t * 1.1 + 1) * 0.03),
                         running ? { scale: 1.4, state: 'walk', t: ms * 2.4, rim: '#b8dcff' } : { scale: 1.4, rim: '#b8dcff' });
                }

                // ── Goose.
                if (SK && SK.drawGoose) {
                    const GS = 2.4;
                    const open = ease(seg(t, 10.0, 10.35)) * (1 - ease(seg(t, GOOSE_JUMP + 0.4, GOOSE_JUMP + 0.75)));
                    // He watches Fury go, then walks round to Captain Marvel.
                    const trot = walk(t, 14.4, 16.4, D, GOOSE_STAYS);
                    const gx = jumped ? trot.x : G0.x, gy = jumped ? trot.y : G0.y;
                    let gAng;
                    if (!jumped) gAng = facing(G0, D);
                    else {
                        // He lands looking back along his own tentacles, turns
                        // up to Fury, and round after him when he bolts.
                        gAng = lerp(facing(D, G0), facing(D, F0), ease(seg(t, GOOSE_JUMP + 0.4, GOOSE_JUMP + 0.8)));
                        gAng = lerp(gAng, -Math.PI, ease(seg(t, GOOSE_RUN + 0.2, GOOSE_RUN + 0.9)));
                        // Round the short way (up and over) to the way he is
                        // walking, and once he is there, round to face out.
                        gAng = lerp(gAng, facing(D, GOOSE_STAYS) - TAU, ease(seg(t, 14.3, 14.8)));
                        gAng = lerp(gAng, Math.PI * 0.72 - TAU, ease(seg(t, 16.3, 16.9)));
                    }
                    // The light of it: at his mouth as it opens, and over
                    // both ends as he goes from one to the other.
                    const pop = seg(t, GOOSE_JUMP - 0.12, GOOSE_JUMP) * (1 - seg(t, GOOSE_JUMP, GOOSE_JUMP + 0.55));
                    if (pop > 0) {
                        glow(ctx, G0.x, G0.y, 150, GOOSE_PURPLE, 0.7 * pop);
                        glow(ctx, D.x, D.y, 170, GOOSE_PURPLE, 0.75 * pop);
                    }
                    const arrive = jumped ? seg(t, GOOSE_JUMP, GOOSE_JUMP + 0.16) : 1;
                    SK.drawGoose(ctx, { x: gx, y: gy, angle: gAng, scale: GS, t: ms, moving: jumped && trot.moving, run: false,
                                        mouth: open, alpha: arrive });
                    const m = SK.gooseMouth({ x: gx, y: gy, angle: gAng, scale: GS });
                    if (open > 0) glow(ctx, m.x, m.y, 26 + 20 * open, GOOSE_PURPLE, 0.5 * open);
                    if (SK.drawGooseTentacles) {
                        if (!jumped && t >= GOOSE_OUT) {
                            // Out of his mouth to the floor in front of them.
                            SK.drawGooseTentacles(ctx, { x: m.x, y: m.y, tx: D.x, ty: D.y, t: ms, r: 24, scale: 2,
                                                         k: easeOut(seg(t, GOOSE_OUT, GOOSE_OUT + 0.42)) });
                        } else if (jumped && t < GOOSE_JUMP + 0.4) {
                            // And back in, from where he was.
                            SK.drawGooseTentacles(ctx, { x: m.x, y: m.y, tx: G0.x, ty: G0.y, t: ms, r: 24, scale: 2,
                                                         k: 1 - ease(seg(t, GOOSE_JUMP + 0.02, GOOSE_JUMP + 0.4)) });
                        }
                    }
                }
                stepParts(ctx, st.fx, dt, false);
            });
            // The pop, over the whole frame for a moment.
            fade(ctx, 0.2 * seg(t, GOOSE_JUMP - 0.06, GOOSE_JUMP) * (1 - seg(t, GOOSE_JUMP, GOOSE_JUMP + 0.3)), '#c05ad8');
            fade(ctx, 1 - seg(t, 0, 0.6));
            fade(ctx, seg(t, 22.6, 23.0));
        }
    };

    // ── THE DETONATION'S PICTURE ─────────────────────────────────
    //  One shot of the field, the way 'holdarrow' left it: the Ghostbusters
    //  with the ship in their beam, Hawkeye and Iron Man watching it. They let
    //  go, it flies off toward DET_VANISH, and the blast is drawn where the
    //  ship was when Interact was pressed: far off and bright if it was clear,
    //  over the whole field if it was not.
    function drawDet(ctx, dt) {
        const d = S.det;
        const t = d.t;
        const since = t - d.stateAt;
        const flying = d.state !== 'intro';
        const blown = d.state === 'won' || d.state === 'blast' || d.state === 'failed';
        const u = flying ? d.flew : 0;
        const bt = blown ? t - d.blastAt : -1;
        // A slow drift up and out after the ship, so the frame is not frozen.
        const k = ease(seg(u, 0, DET_FAR));
        const c = { x: lerp(820, 850, k), y: lerp(482, 466, k), z: lerp(1.05, 1.0, k) };
        wakanda(ctx, c, t);
        cam(ctx, c, 1, () => {
            const sh = detShip(u, t);
            const gbs = GHOSTBUSTERS.map((id, i) => ({ id, x: 362 + i * 64, y: 708 + (i % 2) * 18 }));
            // The streams drop the moment they let go.
            const beam = flying ? 1 - seg(u, 0, 0.25) : 1;
            if (!blown) {
                drawDoomship(ctx, sh.x, sh.y, sh.s, sh.a, t * 1000, { nukes: 1, thrust: 1 });
                const w = warheadAt(sh);
                blastArrow(ctx, w.x, w.y, facing(ARROW_HAWK, w), sh.s / DET_HELD.s, t, true);
            }
            gbs.forEach(g => footShadow(ctx, g.x, g.y, 1));
            gbs.forEach(g => cast(ctx, g.id, g.x, g.y, facing(g, sh), { state: beam > 0 ? 'fire' : 'idle', phase: (t * 4) % 1 }));
            if (beam > 0) {
                const from = gbs.map(g => { const a = facing(g, sh); return { x: g.x + Math.cos(a) * 24, y: g.y + Math.sin(a) * 24 }; });
                streams(ctx, from, { x: sh.x, y: sh.y }, t, beam);
                beamWrap(ctx, sh.x, sh.y, sh.s, t, beam, sh.a);
            }
            // Hawkeye with his eye on it, and Iron Man beside him, on the
            // ground for once: the one who did not have to go.
            footShadow(ctx, ARROW_HAWK.x, ARROW_HAWK.y, 1.1);
            cast(ctx, 'hawkeye', ARROW_HAWK.x, ARROW_HAWK.y, facing(ARROW_HAWK, sh), { scale: 1.1, rim: '#ffe6b0' });
            const iy = ARROW_IRON.y + Math.sin(t * 3) * 4;
            glow(ctx, ARROW_IRON.x, iy + 18, 34, '255,220,150', 0.6);
            cast(ctx, 'ironman', ARROW_IRON.x, iy, facing(ARROW_IRON, sh), { scale: 1.1, rim: '#ffe6b0' });
            if (blown) {
                // Clear: the fireball is the size the ship was, with room to
                // spare. Too close: it is the field.
                const R = d.safe ? 110 + 380 * d.atScale : 1000;
                stepParts(ctx, d.deb, dt, false);
                blast(ctx, d.at.x, d.at.y, R, bt / (d.safe ? 2.4 : 1.9), '220,255,140');
                stepParts(ctx, d.fx, dt, true);
                // The field lit by it for a moment.
                if (d.safe) glow(ctx, d.at.x, d.at.y, 900, '220,255,170', 0.3 * (1 - seg(bt, 0, 1.6)));
            }
        });
        fade(ctx, 1 - seg(t, 0, 0.5));
        if (blown) {
            if (d.safe) {
                fade(ctx, (1 - seg(bt, 0, 0.7)) * 0.5, '#fbffe8');
                // Out to black before 'arrowsaved' fades in, not a hard cut.
                fade(ctx, seg(since, DET_WON - 0.5, DET_WON));
            } else {
                // White, then dark under the Mission Failed card.
                fade(ctx, 1 - seg(bt, 0.5, 1.5), '#fbffe8');
                fade(ctx, seg(bt, 0.9, DET_FAIL_CARD) * 0.85);
            }
        }
    }

    // ── THE QTE'S PICTURES ───────────────────────────────────────
    function drawQte(ctx, dt) {
        const q = S.qte;
        const t = q.t;
        const since = t - q.stateAt;
        // The fall's own clock (q.fallAt) runs from Doom's blow on through the
        // Mission Failed card, so the picture under the card does not start over.
        const knock = q.state === 'fall' && since < QTE_KNOCK;
        if (q.state === 'failed' || (q.state === 'fall' && !knock)) { drawFall(ctx, t - q.fallAt - QTE_KNOCK, q, dt); return; }
        const won = q.state === 'won' ? since : -1;
        const c = { x: 800, y: 560, z: 1.08 };
        // A tug of war over the yoke: it leans toward whoever is winning and
        // the two of them are hauled that way with it, the same way the knob
        // on the meter goes (Iron Man's end is the left). q.view is the
        // meter's pos, eased; wrestle is the jolt of the last answer.
        const lead = q.view - QTE_SIXTHS / 2;
        const mid = 800 - lead * 22 - q.wrestle * 14;
        const lean = won >= 0 ? -0.45 : clamp((mid - 800) / 120, -0.55, 0.55);
        cockpit(ctx, c, t, { beam: true, yoke: { x: 800, lean } });
        cam(ctx, c, 1, () => {
            const sway = Math.sin(t * 7) * 4;
            let ix = mid - 96 + sway, dx = mid + 96 + sway, ia = 0, da = Math.PI;
            let iState = 'swing', dState = 'swing';
            const y = 640;
            // Won: a repulsor shove sends Doom staggering back from the yoke,
            // and Iron Man has it to himself.
            if (won >= 0) {
                const k = easeOut(seg(won, 0, 0.45));
                dx += k * 240; da = Math.PI + k * 0.7;
                ix = lerp(ix, 735, easeOut(seg(won, 0.15, 0.8)));
                iState = 'fire'; dState = 'idle';
                if (won < 0.25) glow(ctx, ix + 60, y, 90, '200,240,255', 0.9 * (1 - won / 0.25));
            }
            // Doom's end: he wrenches free and throws Iron Man out of the
            // ship, off to the left, before the fall cuts in.
            if (knock) {
                const k = easeIn(seg(since, 0.12, QTE_KNOCK));
                dx = lerp(dx, ix + 120, easeOut(seg(since, 0, 0.18)));
                ix -= k * 900; ia = -k * 5;
                iState = 'dash'; dState = since < 0.3 ? 'swing' : 'idle';
                if (since < 0.35) glow(ctx, dx - 70, y - 6, 120, '255,70,60', 0.8 * (1 - since / 0.35));
            }
            footShadow(ctx, dx, y, 1.5);
            if (!knock || since < 0.3) footShadow(ctx, ix, y, 1.5);
            const swingI = (t * 1.6) % 1, swingD = (t * 1.6 + 0.5) % 1;
            cast(ctx, 'drdoom', dx, y, da, { scale: 1.5, state: dState, phase: swingD, rim: '#c8ffd8' });
            cast(ctx, 'ironman', ix, y, ia, { scale: 1.5, state: iState, phase: swingI, rim: '#ffe6b0' });
            if (q.flash && won < 0 && !knock) {
                const k = 1 - seg(t, q.flash.at, q.flash.at + 0.35);
                if (k > 0) glow(ctx, (ix + dx) / 2, y - 10, 120, q.flash.good ? '255,215,90' : '255,70,60', 0.6 * k);
            }
            if (won >= 0) glow(ctx, 760, 600, 400, '255,220,150', 0.3 * seg(won, 0, 1));
        });
        fade(ctx, 1 - seg(t, 0, 0.5));
        // Out to black before the sacrifice fades in, not a hard cut.
        if (won >= 0) fade(ctx, seg(won, 1.45, 1.8));
        if (knock) fade(ctx, seg(since, QTE_KNOCK - 0.15, QTE_KNOCK));
    }
    /** Doom has thrown Iron Man out of the ship, and he falls. The ship climbs
     *  away the way it was pulling in 'hold' (nose up and to the right), out
     *  of the Ghostbusters' beam. u: seconds since the cut, running on under
     *  the Mission Failed card. */
    function drawFall(ctx, u, q, dt) {
        q.fallFx = q.fallFx || [];
        const sky = ctx.createLinearGradient(0, 0, 0, VH);
        sky.addColorStop(0, '#120a2a'); sky.addColorStop(0.6, '#5a2f4e'); sky.addColorStop(1, '#e08a4a');
        ctx.fillStyle = sky; ctx.fillRect(-400, -300, VW + 800, VH + 600);
        // Clouds rushing up past him.
        const r = rng(4);
        ctx.fillStyle = 'rgba(255,220,200,0.18)';
        for (let k = 0; k < 14; k++) {
            const x = r() * VW, y = ((r() * VH * 2 - u * (300 + r() * 500)) % (VH * 2) + VH * 2) % (VH * 2) - VH / 2;
            ctx.beginPath(); ctx.ellipse(x, y, 140 + r() * 140, 30 + r() * 20, 0, 0, TAU); ctx.fill();
        }
        const k = easeOut(seg(u, 0, 3.6));
        const sx = 820 + k * 260, sy = lerp(320, -110, k), ss = lerp(1.3, 0.5, k), sa = -0.36;
        drawDoomship(ctx, sx, sy, ss, sa, S.now, { nukes: 1, thrust: 1 });
        beamWrap(ctx, sx, sy, ss, u, 1 - seg(u, 0, 1.2), sa);
        const fx = 720 + Math.sin(u * 3) * 30, fy = lerp(400, 780, easeIn(seg(u, 0, 3.6)));
        if (Math.random() < 0.6) burst(q.fallFx, fx, fy, 2, { sp: 90, life: 0.5, r: 2, c: ['#ffd27a', '#7efcff'], drag: 0.4 });
        stepParts(ctx, q.fallFx, dt, true);
        cast(ctx, 'ironman', fx, fy, u * 5, { scale: lerp(1.3, 0.7, seg(u, 0, 3.6)), state: 'dash', rim: '#ffe6b0' });
        fade(ctx, 1 - seg(u, 0, 0.2));
        fade(ctx, seg(u, 2.9, 3.6) * 0.85);
        if (q.state === 'failed') fade(ctx, 0.85);
    }

    return { init, play, qte, detonate, back, stop, drawDoomship, status, seek };
})();
