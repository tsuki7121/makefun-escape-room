import { CODES } from './game-state.js';

function recordProgress(state) {
  state.lastProgressAt = Date.now();
}

function completeStage(state, nextStage) {
  recordProgress(state);
  state.stage = nextStage;
  state.hintLevel = 0;
}

export function pressKeypad(state, key) {
  const response = (result) => ({
    entry: state.keypadEntry,
    result,
  });

  if (state.drawerOpen || state.doorOpen) return response('ignored');

  const input = String(key);

  if (/^[0-9]$/.test(input)) {
    if (state.keypadEntry.length >= 4) return response('ignored');

    state.keypadEntry += input;
    state.moves += 1;
    return response('typing');
  }

  if (input === 'C' || input === 'Backspace') {
    if (!state.keypadEntry.length) return response('ignored');

    state.keypadEntry =
      input === 'C' ? '' : state.keypadEntry.slice(0, -1);
    state.moves += 1;
    return response('typing');
  }

  if (input !== 'OK' && input !== 'Enter') return response('ignored');

  state.moves += 1;

  if (state.keypadEntry !== CODES.keypad) {
    state.wrongAttempts += 1;
    state.keypadEntry = '';
    return response('denied');
  }

  state.drawerOpen = true;
  state.inventory.log = true;
  state.inventory.shard = true;
  completeStage(state, 'dial');
  return response('opened');
}

export function turnDial(state, index, delta) {
  if (!Number.isInteger(index) || index < 0 || index >= 3) {
    return undefined;
  }

  const current = state.dials[index];

  if (
    state.hatchOpen ||
    state.doorOpen ||
    !Number.isFinite(delta) ||
    !Number.isInteger(delta)
  ) {
    return current;
  }

  const next = ((current + (delta % 10)) % 10 + 10) % 10;
  state.selectedDial = index;

  if (next !== current) {
    state.dials[index] = next;
    state.moves += 1;
  }

  return next;
}

export function tryDialCode(state) {
  // Repeated submissions after opening have no side effects.
  if (state.hatchOpen) return true;
  if (state.doorOpen) return false;

  state.moves += 1;

  const matches = CODES.dial.every(
    (value, index) => state.dials[index] === value,
  );

  if (!matches) {
    state.wrongAttempts += 1;
    return false;
  }

  state.hatchOpen = true;
  state.inventory.fuse = true;
  completeStage(state, state.drawerOpen ? 'fuse' : 'drawer');
  return true;
}

export function pressWire(state, color) {
  const response = (result) => ({
    result,
    progress: state.wireProgress,
  });

  if (
    !state.fuseInserted ||
    state.doorOpen ||
    !CODES.wireOrder.includes(color)
  ) {
    return response('ignored');
  }

  state.moves += 1;

  if (color !== CODES.wireOrder[state.wireProgress]) {
    state.wireProgress = 0;
    state.wrongAttempts += 1;
    return response('reset');
  }

  state.wireProgress += 1;
  recordProgress(state);

  if (state.wireProgress === CODES.wireOrder.length) {
    state.doorOpen = true;
    state.finishedAt = state.lastProgressAt;
    completeStage(state, 'escaped');
    return response('opened');
  }

  return response('progress');
}

export function canInsertFuse(state) {
  return Boolean(
    state.inventory.fuse && !state.fuseInserted && !state.doorOpen,
  );
}

export function stageProgress(state) {
  return {
    a: Boolean(state.drawerOpen),
    b: Boolean(state.hatchOpen),
    c: Boolean(state.doorOpen),
  };
}
