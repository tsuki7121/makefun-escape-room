# KESTREL POD

Wake alone in a crashed escape pod and work through its three compartment locks, then restore the distress beacon to release the exit. Read the room, recover the crew log, and watch the repeating signal before the pod’s emergency power runs out.

## How to play

Serve the repository as static files and open `game/`, or open `game/index.html` through a local server. The game is designed for desktop browsers.

- Click the highlighted room objects to inspect or interact with them.
- Click keypad buttons or type digits while the keypad is open. Use **Backspace** to erase, **Enter** to submit, and **Esc** to close a panel.
- Click the dial arrows or numbers to turn a dial. Use **Left/Right** to select a dial and **Up/Down** to turn it; the mouse wheel also turns the dial under the pointer.
- Click wire terminals to enter the signal sequence.
- Click the Log Page in your inventory to read it again.
- Press **H** or the Hint button for a graduated hint (three levels per lock). Clicking the Log Page or Star Chart in the inventory reopens its clue. Press **R** after escaping to restart.

## The three locks and the beacon finale

Lock A is the console drawer. Its clue is stamped on the pod’s wall nameplate.

Lock B is the floor hatch. The recovered Log Page contains its dial clue.

Lock C is the porthole star chart. Beneath the floor hatch, beside the fuse, lies a hand-drawn chart: touch Vega, Rigel, Antares, Polaris and Sirius in order to align the way home.

The beacon finale (D) is not a fourth lock: fit the recovered fuse into the exit panel, then repeat the repeating signal-lamp order (blue-red-green-blue, shape-coded circle/triangle/square so it never depends on color alone) to route the distress signal and release the hatch.

## Files

- `game/index.html` — game structure and accessible controls
- `game/style.css` — room art, layout, panels, and visual states
- `game/src/game-state.js` — game state, objectives, hints, and flavor text
- `game/src/sound.js` — synthesized Web Audio effects
- `game/src/locks.js` — keypad, dial, wire, and lock logic
- `game/src/main.js` — interface wiring and game flow

Single-room crashed-pod escape: three locks (keypad, dials, star sequence), then restore the beacon in the wire finale. Journal clues support each puzzle; four deterministic `?shot=` states show the three-lock panorama, dials, stars, and the escape result.

## Offline play and screenshots

The game uses no external fonts, libraries, or network requests; the painted pod backdrop ships locally as `game/assets/pod.webp`. All sound is synthesized in the browser with Web Audio.

For staged screenshots, add one of these query strings to `game/index.html`:

- `?shot=pano` — whole room, locks A/B/C labelled in one frame (screenshot 1, the cover)
- `?shot=cover` — title screen
- `?shot=drawer`
- `?shot=dial`
- `?shot=stars`
- `?shot=win`

## Systems

- Clue journal: the recovered log panel keeps every clue, unlocking entries as locks fall.
- Failure hints: two wrong attempts on a lock surface a specific in-panel hint.
- Emergency power drains over time and surges back each time a lock is solved.
- Win screen traces the aligned constellation and the answered beacon waveform.

- Mission checklist: a live A-D tracker in the room marks the current lock and checks off each solved lock (LOCKS n/3 · BEACON state in the objective too).
- Inspectable room: bunk and vent open inspection cards; searching the bunk recovers the Crew Photo collectible, kept in inventory and remembered in the rescue epilogue.
- Rescue epilogue: the win screen closes the story and reports time, moves, wrong tries and whether the crew photo was saved.

- Pod schematic: the mission panel carries a blueprint of the pod with A-D markers that pulse on the current lock and turn green as locks fall.
- Oxygen + alarm phases: oxygen drains over time and recovers a little per lock; the HUD alarm phase (NOMINAL/CAUTION/CRITICAL/RESCUE) drives the room's red vignette.
- Shape-coded signal: lamps and wire terminals carry circle/triangle/square symbols as well as colors, so the beacon finale never depends on color alone. The sequence is never printed — watch the lamps repeat it, then repeat it back.
- Worn keypad + hatch pressure: the four code keys are visibly fingerprint-worn, and the dial panel's pressure gauge rises as the hatch combination nears release.

- Best-run persistence: your fastest escape and rank are kept in localStorage, shown on the title screen as a target to beat and celebrated as NEW BEST on the win screen.
- Worn keys + entry dots: the four code keys are scuffed and fingerprint-sheened, with a dot readout tracking entry progress.
- Star chart grid: the chart sits on a coordinate grid over nebula washes, counts n/5 ALIGNED, and rings the next star in sequence.
- Epilogue variants: the rescue ending changes if the crew photo was left behind, and a flawless run earns its own commendation line.

## Architecture

- `game/src/game-state.js` — codes, clue text, objectives, hints, state factory (pure data/logic).
- `game/src/locks.js` — pure lock rules (keypad, dials, stars, wires); no DOM, unit-testable.
- `game/src/main.js` — rendering, input, staged `?shot=` states, unified feedback, persistence.
- `game/src/sound.js` — WebAudio synth cues, no audio assets.
- Three-color art direction: dark base + warm amber light + cold cyan accent; green means solved, red means alarm.
- Unified feedback: every lock answers through one `feedback()` path — success glows warm-to-green, failure shakes with an alarm edge, hints get a cold outline.
- Persistence: an in-progress run (stage, inventory, locks, moves, elapsed) autosaves to `localStorage`; the title screen offers Continue, and winning/restarting clears the save. Best escape time/rank persists separately.

## Implemented systems
Three-lock progression (keypad, dials, star chart) feeding a separate beacon finale; five-slot inventory (uncollected items unnamed); mission checklist, clue journal and hints; oxygen/power meters; unified success/fail/hint feedback; saved run + best-run persistence; S/A/B/C rank; sound; mouse + keyboard; fully offline static files, no network requests.

## Screenshot evidence
1. Panorama: single room, three labelled locks, plain-sight nameplate clue, inventory.
2. Lock B dials mid-solve with progress and recovered items.
3. Lock C constellation partially aligned.
4. Escaped: rank, stats and answer-free escape log.
