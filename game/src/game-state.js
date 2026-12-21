export const CODES = {
  keypad: '7391',
  dial: [4, 1, 8],
  wireOrder: ['blue', 'red', 'green', 'blue'],
  starOrder: ['Vega', 'Rigel', 'Antares', 'Polaris', 'Sirius'],
};

export const LOG_TEXT = `CREW LOG · EMERGENCY MAINTENANCE
The impact took the main bus. Emergency power is all we have.

Floor hatch dial: 4-1-8.
A spare fuse is stored beneath the hatch. Fit it into the exit panel.

The door remembers the signal order.
Beneath the hatch lies my star chart. Align the porthole stars:
VEGA → RIGEL → ANTARES → POLARIS → SIRIUS.
Only then will the airlock believe you know where home is.

I left the beacon running. Watch its lamps through a whole cycle.
If you find this, keep breathing. There is still a way out.`;

export const FLAVOR = {
  porthole:
    'Cold stars hang beyond the scratched glass. The pod has stopped tumbling. For now.',
  bunk:
    'You search beneath the straps. Nothing useful—only a faded photo of someone waiting beside a sea you cannot remember.',
  bunkSearched:
    'The bunk holds only the faded photo. You leave it tucked safely beneath the pillow.',
  vent:
    'A faint current of warm air brushes your fingers. The grille is bolted tight; something behind it still breathes.',
  nameplate:
    'The brass plate reads: KESTREL POD SN 7391. Four digits, stamped deep enough to survive the crash.',
};

const OBJECTIVES = {
  drawer: 'Lock A — find a way to open the console drawer.',
  dial: 'Lock B — read the recovered log and open the floor hatch.',
  fuse: 'Lock D — fit the recovered fuse into the exit panel.',
  stars: 'Lock C — align the porthole stars from the recovered star chart.',
  wires: 'Lock D — repeat the signal order at the exit wire terminals.',
  escaped: 'Exit released. You made it out.',
};

const HINTS = {
  drawer: [
    'The drawer needs four digits. Look for an identification number in the room.',
    'The gold nameplate carries the pod’s serial number.',
    'Enter 7391 into the console drawer keypad, then press OK.',
  ],
  dial: [
    'The recovered Log Page contains a maintenance instruction. Select it in your inventory.',
    'The log gives the floor hatch combination: 4-1-8, from left to right.',
    'Set the three floor hatch dials to 4, 1, and 8, then release the hatch.',
  ],
  fuse: [
    'The floor hatch held a replacement part for the powerless exit panel.',
    'The fuse belongs in the slot beside the exit hatch.',
    'Click the exit hatch to insert the fuse from your inventory.',
  ],
  stars: [
    'The star chart names five bright stars. Touch them at the porthole in chart order.',
    'Follow the chart line from the blue-white star to the brightest one.',
    'Click the porthole stars in this order: VEGA, RIGEL, ANTARES, POLARIS, SIRIUS.',
  ],
  wires: [
    'The log says the door remembers the signal order. Watch the wall lamps repeat.',
    'Follow one complete beacon cycle, including its repeated color.',
    'Click the wire terminals in this order: BLUE, RED, GREEN, BLUE.',
  ],
  escaped: [
    'The hatch is open. You can breathe again.',
    'Your escape is complete. Restart to try another run.',
    'Press R or select Play again to restart.',
  ],
};

export function createState() {
  const now = Date.now();

  return {
    stage: 'drawer',
    drawerOpen: false,
    hatchOpen: false,
    fuseInserted: false,
    starsDone: false,
    starProgress: 0,
    doorOpen: false,
    inventory: {
      log: false,
      shard: false,
      fuse: false,
      chart: false,
    },
    keypadEntry: '',
    dials: [0, 0, 0],
    selectedDial: 0,
    wireProgress: 0,
    wrongAttempts: 0,
    moves: 0,
    startedAt: now,
    finishedAt: null,
    hintLevel: 0,
    lastProgressAt: now,
    bunkSearched: false,
    muted: false,
  };
}

// Derive the current stage from completed actions; `stage` is a UI cache.
export function stageOf(state) {
  if (state.doorOpen) return 'escaped';
  if (!state.drawerOpen) return 'drawer';
  if (!state.hatchOpen) return 'dial';
  if (!state.starsDone) return 'stars';
  if (!state.fuseInserted) return 'fuse';
  return 'wires';
}

export function objectiveFor(stage) {
  return OBJECTIVES[stage] ?? OBJECTIVES.drawer;
}

// hintLevel is zero-based. Reading a hint does not change state.
// Callers can increment it after displaying a hint and reset it on progress.
export function hintFor(state) {
  const hints = HINTS[stageOf(state)];
  const level = Number.isFinite(state.hintLevel)
    ? Math.floor(state.hintLevel)
    : 0;
  const index = Math.max(0, Math.min(level, hints.length - 1));

  return hints[index];
}
