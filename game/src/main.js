import {
  CODES,
  createState,
  stageOf,
  objectiveFor,
  hintFor,
  LOG_TEXT,
  FLAVOR,
} from './game-state.js';
import { PodSound } from './sound.js';
import {
  pressKeypad,
  turnDial,
  tryDialCode,
  pressWire,
  canInsertFuse,
  stageProgress,
  pressStar,
} from './locks.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const elements = {
  room: $('#room'),
  objective: $('#objective'),
  timer: $('#timer'),
  moves: $('#moves'),
  powerMeter: $('#powerMeter'),
  powerFill: $('#powerFill'),
  chipA: $('#chipA'),
  chipB: $('#chipB'),
  chipC: $('#chipC'),
  chipD: $('#chipD'),
  titleScreen: $('#titleScreen'),
  beginBtn: $('#beginBtn'),
  starPanel: $('#starPanel'),
  starProgress: $('#starProgress'),
  slotChart: $('#slotChart'),
  hintBtn: $('#hintBtn'),
  soundBtn: $('#soundBtn'),
  restartBtn: $('#restartBtn'),
  message: $('#message'),
  keypadPanel: $('#keypadPanel'),
  keypadDisplay: $('#keypadDisplay'),
  dialPanel: $('#dialPanel'),
  dialOpenBtn: $('#dialOpenBtn'),
  logPanel: $('#logPanel'),
  logText: $('#logText'),
  winPanel: $('#winPanel'),
  winStats: $('#winStats'),
  winRestart: $('#winRestart'),
  drawerUnit: $('#drawerUnit'),
  drawerFace: $('#drawerFace'),
  drawerLight: $('#drawerLight'),
  floorHatch: $('#floorHatch'),
  hatchDialFace: $('#hatchDialFace'),
  exitDoor: $('#exitDoor'),
  doorLight: $('#doorLight'),
  fuseSlot: $('#fuseSlot'),
  wireBox: $('#wireBox'),
  slotLog: $('#slotLog'),
  slotShard: $('#slotShard'),
  slotFuse: $('#slotFuse'),
};

const sound = new PodSound();
let state = createState();
let powerRefilledAt = Date.now();
let currentMessage = 'Your ears ring. Emergency power hums. Somewhere, a signal repeats.';
let timerId = null;
let signalTimeout = null;
let signalStopped = false;
let shotMode = new URLSearchParams(window.location.search).has('shot');
let bunkSearched = false;
let crewPhotoFound = false;
const INSPECT = {
  bunk: ['INSPECT · CREW BUNK', 'A photo by the sea', 'Beneath the straps: a faded photo of someone waiting beside a sea you cannot remember. You take it. Whatever else this pod took, it does not get this.'],
  vent: ['INSPECT · VENT', 'Something still breathes', 'Warm air brushes your fingers. The grille is bolted tight, but the pod is still cycling air — you have time, not forever.'],
  porthole: ['INSPECT · PORTHOLE', 'A ringed giant', 'Cold stars beyond scratched glass. The pod has stopped tumbling. Five bright stars hold a shape you almost recognise.'],
};
function openInspect(kind) {
  const [eyebrow, title, text] = INSPECT[kind];
  $('#inspectEyebrow').textContent = eyebrow;
  $('#inspectTitle').textContent = title;
  $('#inspectText').textContent = text;
  openPanel($('#inspectPanel'));
}
let shotObjective = null;
const BEST_KEY = 'kestrel-pod-best';
function loadBest() {
  try { const b = JSON.parse(localStorage.getItem(BEST_KEY)); return b && b.ms > 0 ? b : null; } catch { return null; }
}
function showBestRun() {
  const el = $('#bestRun'); if (!el) return;
  const best = loadBest();
  el.hidden = !best;
  if (best) el.textContent = `BEST ESCAPE ${formatTime(best.ms)} · RANK ${best.rank} — BEAT IT`;
}
// ===== Unified feedback: one language for every lock =====
// success = warm glow settling to green · fail = shake + alarm edge · hint = cold outline.
let feedbackTimer = null;
function feedback(kind, panel, message) {
  document.body.dataset.feedback = kind;
  if (panel) {
    panel.classList.remove('fb-success', 'fb-fail', 'fb-hint', 'shake');
    void panel.offsetWidth;
    panel.classList.add(`fb-${kind}`);
    if (kind === 'fail') panel.classList.add('shake');
  }
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    document.body.dataset.feedback = '';
    $$('.panel').forEach((p) => p.classList.remove('fb-success', 'fb-fail', 'fb-hint'));
  }, 1100);
  if (message) setMessage(message); else render();
}
// ===== Run persistence: in-progress escape survives a reload =====
const SAVE_KEY = 'kestrel-pod-save-v1';
function saveRun() {
  if (shotMode || !elements.titleScreen.hidden || state.doorOpen) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      state: { ...state, startedAt: undefined, finishedAt: undefined },
      elapsedMs: Date.now() - state.startedAt,
      crewPhotoFound, bunkSearched, currentMessage,
    }));
  } catch {}
}
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    const st = s && s.state;
    const ok = st && typeof st === 'object'
      && ['drawer','dial','fuse','stars','wires'].includes(st.stage)
      && st.inventory && typeof st.inventory === 'object'
      && ['log','shard','fuse','chart'].every((k) => typeof st.inventory[k] === 'boolean')
      && Array.isArray(st.dials) && st.dials.length === 3 && st.dials.every((d) => Number.isInteger(d) && d >= 0 && d <= 9)
      && Number.isFinite(st.moves) && st.moves >= 0
      && Number.isFinite(s.elapsedMs) && s.elapsedMs >= 0 && s.elapsedMs < 86400000;
    if (!ok) { clearSave(); return null; }
    return s;
  } catch { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} }
function restoreSave(save) {
  const muted = state.muted;
  state = { ...createState(), ...save.state, muted };
  state.startedAt = Date.now() - (save.elapsedMs || 0);
  state.finishedAt = null;
  crewPhotoFound = !!save.crewPhotoFound;
  bunkSearched = !!save.bunkSearched;
  currentMessage = save.currentMessage || currentMessage;
  elements.titleScreen.hidden = true;
  closePanels();
  render(); tickTimer();
}
const lockFails = { keypad: 0, dial: 0, stars: 0, wires: 0 };
const FAIL_HINTS = {
  keypad: 'Hint: the pod nameplate on the wall carries a serial number — four digits, in plain sight.',
  dial: 'Hint: the recovered crew log in your inventory names the hatch combination.',
  stars: 'Hint: follow the chart order exactly — Vega first, Sirius last; Mira and Altair are decoys.',
  wires: 'Hint: watch the wall beacon repeat, then copy its order: blue, red, green, blue.',
};
function noteLockFail(lock, hintId) {
  lockFails[lock] += 1;
  if (lockFails[lock] >= 2) {
    const el = document.getElementById(hintId);
    if (el) { el.textContent = FAIL_HINTS[lock]; el.hidden = false; }
  }
}
function renderJournal() {
  const list = document.getElementById('journalEntries');
  if (!list) return;
  const entries = [
    ['A · KEYPAD', state.drawerOpen ? 'Nameplate SN 7391 opened the drawer.' : 'A serial number is stamped somewhere on this pod.'],
    ['B · DIALS', state.hatchOpen ? 'Crew log dials 4-1-8 freed the fuse and chart.' : state.inventory.log ? 'The crew log names the floor-hatch dials.' : 'Locked — recover the crew log first.'],
    ['C · STAR CHART', state.starsDone ? 'Vega to Sirius: the way home is aligned.' : state.inventory.chart ? 'Trace Vega, Rigel, Antares, Polaris, Sirius.' : 'Locked — a chart must be hidden in this pod.'],
    ['◆ BEACON FINALE', state.doorOpen ? 'The beacon signal released the hatch.' : 'The wall beacon repeats its order. The fuse slot waits.'],
  ];
  list.innerHTML = entries.map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('');
}

function setMessage(message) {
  currentMessage = message;
  render();
}

function openPanel(panel) {
  closePanels();
  if (!panel) return;
  panel.hidden = false;
}

function closePanels() {
  $$('.panel').forEach((panel) => {
    panel.hidden = true;
  });
}

function formatTime(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function updateEmergencyPower(now = Date.now()) {
  const percent = Math.max(18, 100 - (now - powerRefilledAt) / 1200);
  if (elements.powerFill) elements.powerFill.style.width = `${percent}%`;
  if (elements.powerMeter) elements.powerMeter.setAttribute('aria-valuenow', String(Math.round(percent)));
  const locksDone = [state.drawerOpen, state.hatchOpen, state.starsDone, state.doorOpen].filter(Boolean).length;
  const elapsedMin = Math.max(0, (now - state.startedAt) / 60000);
  const o2 = state.doorOpen ? 100 : Math.max(24, Math.min(100, 96 - elapsedMin * 4 + locksDone * 7));
  const o2Fill = $('#o2Fill'); if (o2Fill) o2Fill.style.width = `${o2}%`;
  const o2Meter = $('#o2Meter'); if (o2Meter) o2Meter.setAttribute('aria-valuenow', String(Math.round(o2)));
  const phase = state.doorOpen ? 'RESCUE' : (percent < 38 || o2 < 45) ? 'CRITICAL' : (percent < 72 || o2 < 78) ? 'CAUTION' : 'NOMINAL';
  const phaseEl = $('#alarmPhase');
  if (phaseEl) { phaseEl.textContent = phase; phaseEl.dataset.phase = phase.toLowerCase(); }
  document.body.dataset.alarm = phase.toLowerCase();
}
function updateHintVisibility(now = Date.now()) {
  const shouldShow = stateOfGame() !== 'escaped';

  elements.hintBtn.hidden = !shouldShow;
}

function stateOfGame() {
  return stageOf(state);
}

function render() {
  const stage = stateOfGame();
  const progress = stageProgress(state);

  const locksDone = [progress.a, progress.b, progress.c, progress.d].filter(Boolean).length;
  const locks3 = [progress.a, progress.b, progress.c].filter(Boolean).length;
  const beaconState = progress.d ? 'BEACON RESTORED' : (progress.c ? 'BEACON AWAITS' : 'BEACON OFFLINE');
  document.body.dataset.stage = stage;
  elements.objective.textContent = document.body.dataset.shot === 'pano' && shotObjective ? shotObjective : `${shotObjective || objectiveFor(stage)} · LOCKS ${locks3}/3 · ${beaconState}`;
  const missionCount = $('#missionCount'); if (missionCount) missionCount.textContent = `LOCKS ${locks3}/3`;
  [['#missionA', progress.a], ['#missionB', progress.b], ['#missionC', progress.c], ['#missionD', progress.d]].forEach(([sel, done], i) => {
    const li = $(sel); if (!li) return;
    li.classList.toggle('done', done);
    li.classList.toggle('current', !done && locksDone === i);
    const mark = li.querySelector('i'); if (mark) mark.textContent = done ? '✓' : '○';
  });
  [['#schA', progress.a], ['#schB', progress.b], ['#schC', progress.c], ['#schD', progress.d]].forEach(([sel, done], i) => {
    const g = $(sel); if (!g) return;
    g.classList.toggle('done', done);
    g.classList.toggle('current', !done && locksDone === i);
  });
  const slotPhoto = $('#slotPhoto');
  if (slotPhoto) {
    slotPhoto.classList.toggle('filled', crewPhotoFound);
    slotPhoto.classList.toggle('empty', !crewPhotoFound);
    slotPhoto.disabled = !crewPhotoFound;
    slotPhoto.setAttribute('aria-label', `Crew Photo: ${crewPhotoFound ? 'in inventory' : 'not yet found'}`);
  }
  renderJournal();
  elements.moves.textContent = String(state.moves);
  elements.message.textContent = currentMessage;

  for (const [element, solved] of [
    [elements.chipA, progress.a],
    [elements.chipB, progress.b],
    [elements.chipC, progress.c],
    [elements.chipD, progress.d],
  ]) {
    element.classList.toggle('solved', solved);
    element.dataset.check = solved ? '✓' : '○';
    element.setAttribute(
      'aria-label',
      `Lock ${element.textContent}: ${solved ? 'solved' : 'unsolved'}`,
    );
  }

  elements.drawerUnit.classList.toggle('open', state.drawerOpen);
  elements.drawerUnit.classList.toggle('solved', state.drawerOpen);
  elements.drawerFace.classList.toggle('open', state.drawerOpen);
  elements.drawerFace.classList.toggle('solved', state.drawerOpen);
  elements.drawerLight.classList.toggle('lit', state.drawerOpen);
  elements.drawerLight.setAttribute(
    'aria-label',
    state.drawerOpen ? 'Drawer unlocked' : 'Drawer locked',
  );

  elements.floorHatch.classList.toggle('open', state.hatchOpen);
  elements.floorHatch.classList.toggle('solved', state.hatchOpen);
  elements.exitDoor.classList.toggle('open', state.doorOpen);
  elements.exitDoor.classList.toggle('solved', state.doorOpen);
  elements.exitDoor.classList.toggle('win-glow', state.doorOpen);
  elements.room.classList.toggle('win-glow', state.doorOpen);
  elements.doorLight.classList.toggle('lit', state.fuseInserted);
  elements.doorLight.classList.toggle('solved', state.doorOpen);
  elements.doorLight.setAttribute(
    'aria-label',
    state.fuseInserted ? 'Exit panel powered' : 'Exit panel has no power',
  );

  elements.fuseSlot.classList.toggle('filled', state.fuseInserted);
  elements.fuseSlot.setAttribute(
    'aria-label',
    state.fuseInserted ? 'Fuse installed' : 'Empty fuse slot',
  );

  elements.slotLog.classList.toggle('filled', state.inventory.log);
  elements.slotLog.classList.toggle('empty', !state.inventory.log);
  elements.slotLog.disabled = !state.inventory.log;
  elements.slotLog.setAttribute(
    'aria-label',
    `Log Page: ${state.inventory.log ? 'in inventory' : 'not yet found'}`,
  );

  elements.slotShard.classList.toggle('filled', state.inventory.shard);
  elements.slotShard.classList.toggle('empty', !state.inventory.shard);
  elements.slotShard.disabled = !state.inventory.shard;
  elements.slotShard.setAttribute(
    'aria-label',
    `Keycard Shard: ${state.inventory.shard ? 'in inventory' : 'not yet found'}`,
  );

  elements.slotFuse.classList.toggle('filled', state.inventory.fuse);
  elements.slotFuse.classList.toggle('empty', !state.inventory.fuse);
  elements.slotFuse.disabled = !state.inventory.fuse;
  elements.slotFuse.setAttribute(
    'aria-label',
    `Fuse: ${state.inventory.fuse ? (state.fuseInserted ? 'installed' : 'in inventory') : 'not yet found'}`,
  );

  const kd = $('#keypadDesc'); if (kd) kd.textContent = state.drawerOpen ? '✓ DRAWER OPEN — Log Page and Keycard Shard recovered.' : 'Enter the four-digit identification code.';
  elements.keypadDisplay.classList.toggle('solved', state.drawerOpen);
  const entryLength = state.keypadEntry.length;
  elements.keypadDisplay.textContent =
    state.keypadEntry + '•'.repeat(Math.max(0, 4 - entryLength)) || '____';
  const dots = $('#keypadDots');
  if (dots) dots.textContent = [0, 1, 2, 3].map((i) => (i < entryLength ? '●' : '○')).join(' ');

  $$('.dial').forEach((dialElement, index) => {
    const value = state.dials[index];
    const output = dialElement.querySelector('.dial-num');
    output.textContent = String(value);
    output.setAttribute('aria-label', `Dial ${index + 1}: ${value}`);
    dialElement.classList.toggle('selected', state.selectedDial === index);
    dialElement.setAttribute(
      'aria-label',
      `Dial ${index + 1}${state.selectedDial === index ? ', selected' : ''}`,
    );
  });

  const hatchDigits = elements.hatchDialFace.querySelectorAll('span');
  hatchDigits.forEach((digit, index) => {
    digit.textContent = String(state.dials[index]);
  });

  const pressureFill = $('#dialPressureFill');
  if (pressureFill) {
    const correct = state.dials.filter((v, i) => v === CODES.dial[i]).length;
    pressureFill.style.width = `${state.hatchOpen ? 100 : correct * 33}%`;
  }
  const wires = $$('.wire');
  wires.forEach((wire) => {
    const sequenceIndex = CODES.wireOrder
      .slice(0, state.wireProgress)
      .lastIndexOf(wire.dataset.color);
    wire.classList.toggle('correct', sequenceIndex >= 0);
    wire.classList.toggle('solved', state.doorOpen);
    wire.disabled = !state.fuseInserted || state.doorOpen;
    wire.setAttribute(
      'aria-label',
      `${wire.dataset.color} wire terminal${sequenceIndex >= 0 ? ', lit' : ''}`,
    );
  });

  let progressPips = elements.wireBox.querySelector('.wire-progress');
  if (!progressPips) {
    progressPips = document.createElement('div');
    progressPips.className = 'wire-progress';
    progressPips.setAttribute('aria-hidden', 'true');
    CODES.wireOrder.forEach(() => {
      const pip = document.createElement('span');
      pip.className = 'wire-progress-pip';
      progressPips.append(pip);
    });
    elements.wireBox.append(progressPips);
  }
  progressPips.querySelectorAll('.wire-progress-pip').forEach((pip, index) => {
    pip.classList.toggle('lit', index < state.wireProgress);
  });

  elements.slotChart.classList.toggle('filled', state.inventory.chart);
  elements.slotChart.classList.toggle('empty', !state.inventory.chart);
  elements.slotChart.disabled = !state.inventory.chart;
  elements.slotChart.setAttribute('aria-label', `Star Chart: ${state.inventory.chart ? 'in inventory' : 'not yet found'}`);
  const starsLit = state.starsDone ? 5 : state.starProgress;
  elements.starProgress.textContent = `${starsLit}/5 ALIGNED  ` + CODES.starOrder.map((_, i) => i < starsLit ? '●' : '○').join(' ');
  $$('.star-btn').forEach((b) => {
    const idx = CODES.starOrder.indexOf(b.dataset.star);
    b.classList.toggle('lit', state.starsDone ? idx >= 0 : idx >= 0 && idx < state.starProgress);
    b.classList.toggle('next', !state.starsDone && idx === state.starProgress);
  });
  const pts = [[12,37],[34,16],[55,35],[74,11],[90,29]].slice(0, state.starsDone ? 5 : state.starProgress).map(p=>p.join(',')).join(' ');
  const poly = $('#starPolyline'); if (poly) poly.setAttribute('points', pts);
  document.body.dataset.stage = stage;
  elements.logText.textContent = LOG_TEXT;
  elements.soundBtn.textContent = state.muted ? 'Sound: off' : 'Sound: on';
  elements.soundBtn.setAttribute('aria-pressed', String(state.muted));
  elements.soundBtn.setAttribute(
    'aria-label',
    state.muted ? 'Turn sound on' : 'Mute sound',
  );

  updateHintVisibility();
  saveRun();
}

function tickTimer() {
  const now = Date.now();
  const end = state.finishedAt ?? now;
  elements.timer.textContent = formatTime(end - state.startedAt);
  elements.timer.dateTime = `PT${Math.max(0, Math.floor((end - state.startedAt) / 1000))}S`;
  updateHintVisibility(now);
  updateEmergencyPower(now);
}

function onHotspot(event) {
  const action = event.currentTarget.dataset.action;

  if (action === 'nameplate') {
    const plate = $('#nameplate');
    plate.classList.remove('clue-pulse');
    void plate.offsetWidth;
    plate.classList.add('clue-pulse');
    setTimeout(() => plate.classList.remove('clue-pulse'), 900);
    setMessage(FLAVOR.nameplate);
    return;
  }

  if (action === 'drawer') {
    if (state.drawerOpen) {
      setMessage('The console drawer is open. Its recovered log is in your inventory.');
      elements.logText.textContent = LOG_TEXT;
      openPanel(elements.logPanel);
    } else {
      state.keypadEntry = '';
      render();
      openPanel(elements.keypadPanel);
    }
    return;
  }

  if (action === 'hatch') {
    if (!state.drawerOpen) {
      setMessage('The floor hatch control is locked. Open the console drawer first.');
      return;
    }
    if (state.hatchOpen) {
      setMessage('The floor hatch is open. A replacement fuse is in your inventory.');
      return;
    }
    openPanel(elements.dialPanel);
    return;
  }

  if (action === 'door') {
    if (!state.fuseInserted && !canInsertFuse(state)) {
      setMessage('The exit panel is dead. Its fuse slot is empty.');
      sound.denied();
      return;
    }

    if (canInsertFuse(state)) {
      state.fuseInserted = true;
      state.moves += 1;
      state.stage = 'wires';
      state.lastProgressAt = Date.now();
      state.hintLevel = 0;
      sound.pickup();
      sound.clunk();
      setMessage('The fuse seats with a clunk. The wire terminals wake up.');
      render();
      return;
    }

    setMessage(state.starsDone ? 'The panel is live. Repeat the wall beacon’s signal order on the wire terminals.' : 'The panel is live, but the airlock still refuses: the star alignment (Lock C) is not set.');
    return;
  }

  if (action === 'porthole') {
    if (state.starsDone) { setMessage('The constellation holds steady beyond the glass. Home has a direction again.'); return; }
    if (state.inventory.chart) { openPanel(elements.starPanel); setMessage('You raise the star chart to the porthole. Five bright stars wait.'); return; }
    setMessage(FLAVOR.porthole + ' Something in this pod must chart those stars.');
  } else if (action === 'bunk') {
    if (!state.bunkSearched) {
      state.bunkSearched = true;
      crewPhotoFound = true;
      sound.pickup();
      setMessage('Beneath the straps: a faded crew photo. You pocket it — a reason to get home.');
    } else {
      setMessage(FLAVOR.bunkSearched);
    }
    openInspect('bunk');
    render();
  } else if (action === 'vent') {
    setMessage(FLAVOR.vent);
    openInspect('vent');
  }
}

function onKeypadKey(event) {
  const result = pressKeypad(state, event.currentTarget.dataset.key);
  render();

  if (result.result === 'typing') {
    sound.keyPress();
  } else if (result.result === 'opened') {
    sound.unlocked();
    sound.pickup();
    powerRefilledAt = Date.now();
    feedback('success', elements.keypadPanel, 'The console drawer releases. You recover a Log Page and a Keycard Shard. Emergency power surges.');
    setTimeout(() => {
      if (state.drawerOpen) closePanels();
      render();
    }, 650);
  } else if (result.result === 'denied') {
    elements.keypadPanel.classList.remove('shake');
    void elements.keypadPanel.offsetWidth;
    elements.keypadPanel.classList.add('shake');
    sound.denied();
    noteLockFail('keypad', 'keypadFailHint');
    feedback('fail', elements.keypadPanel, 'Access denied. The keypad clears.');
  }
}

function onDialTurn(index, delta) {
  const before = state.dials[index];
  const value = turnDial(state, index, delta);
  render();

  if (value !== before) sound.dialClick();
}

function onWirePress(event) {
  const color = event.currentTarget.dataset.color;
  const result = pressWire(state, color);

  if (result.result === 'ignored') return;

  if (result.result === 'reset') {
    sound.denied();
    noteLockFail('wires', 'starFailHint');
    feedback('fail', elements.wireBox, 'Wrong signal. The sequence resets. ' + (lockFails.wires >= 2 ? FAIL_HINTS.wires : ''));
    render();
    return;
  }

  sound.wireZap(color);

  if (result.result === 'opened') {
    render();
    winGame();
    return;
  }

  feedback('success', elements.wireBox, `Signal accepted: ${color.toUpperCase()}. Continue the sequence.`);
  render();
}

function winGame() {
  clearSave();
  feedback('success', null);
  state.doorOpen = true;
  state.finishedAt = Date.now();
    state.stage = 'escaped';
  state.lastProgressAt = state.finishedAt;
  render();
  sound.doorOpen();

  setTimeout(() => {
    const elapsed = state.finishedAt - state.startedAt;
    const score = elapsed / 1000 + state.moves * 2 + state.wrongAttempts * 15 + state.hintLevel * 10;
    const rank = score < 240 ? 'S' : score < 420 ? 'A' : score < 720 ? 'B' : 'C';
    const rankEl = $('#winRank'); if (rankEl) rankEl.textContent = `ESCAPE RANK · ${rank}`;
    elements.winStats.textContent = `Time: ${formatTime(elapsed)} · Moves: ${state.moves} · Wrong tries: ${state.wrongAttempts}\nLocks 3/3 · Beacon restored${crewPhotoFound ? ' · Crew photo saved' : ' · Crew photo left behind'}`;
    const epi = $('#winEpilogue');
    if (epi) epi.textContent = (crewPhotoFound
      ? 'Rescue answers on the beacon frequency you restored. As the pod falls away below, the crew photo in your pocket finally has somewhere to go home to.'
      : 'Rescue answers on the beacon frequency you restored. The pod falls away below — and somewhere in its dark, a photo by the sea keeps waiting.')
      + (state.wrongAttempts === 0 ? ' Not one wrong try: the pod never even knew you were afraid.' : '');
    const prevBest = loadBest();
    const isBest = !prevBest || elapsed < prevBest.ms;
    if (isBest) { try { localStorage.setItem(BEST_KEY, JSON.stringify({ ms: elapsed, rank })); } catch {} }
    const wb = $('#winBest');
    if (wb) { wb.hidden = false; wb.textContent = isBest ? `★ NEW BEST — ${formatTime(elapsed)} · RANK ${rank}` : `BEST ${formatTime(prevBest.ms)} · RANK ${prevBest.rank}`; }
    showBestRun();
    openPanel(elements.winPanel);
  }, 900);
}

function resetGame() {
  clearSave();
  const muted = state.muted;
  state = createState();
  state.muted = muted;
  currentMessage = 'Your ears ring. Emergency power hums. Somewhere, a signal repeats.';
  bunkSearched = false;
  crewPhotoFound = false;
  shotObjective = null;
  elements.titleScreen.hidden = true;
  closePanels();

  signalStopped = false;
  if (signalTimeout !== null) {
    clearTimeout(signalTimeout);
    signalTimeout = null;
  }

  if (timerId !== null) clearInterval(timerId);
  if (!shotMode) {
    startSignalLoop();
    timerId = setInterval(tickTimer, 500);
  }

  render();
  tickTimer();
  showBestRun();
}

function applyShotState() {
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (!['cover', 'pano', 'drawer', 'dial', 'stars', 'win'].includes(shot)) return false;

  shotMode = true;
  document.body.dataset.shot = shot;
  powerRefilledAt = Date.now();
  signalStopped = true;
  state = createState();
  closePanels();

  if (shot === 'cover') {
    const br = $('#bestRun'); if (br) { br.hidden = false; br.textContent = 'BEST ESCAPE 03:07 · RANK S — BEAT IT'; }
    elements.titleScreen.hidden = false;
    currentMessage = 'Your ears ring. Emergency power hums. Somewhere, a signal repeats.';
    $('.lamp[data-color="blue"]')?.classList.add('on');
  }

  elements.titleScreen.hidden = shot === 'cover' ? false : true;
  if (shot === 'pano') {
    // Screenshot 1: whole room, three locks labelled in one frame, clue in plain sight.
    state.startedAt = Date.now() - 12000; state.moves = 0;
    shotObjective = 'Restore the beacon. Escape the pod.';
    currentMessage = 'Read the room: the nameplate, the hatch, the stars. The beacon finale waits beyond.';
  }
  $('.lamp[data-color="blue"]')?.classList.add('on');
  if (shot === 'drawer') {
    state.startedAt = Date.now() - 47000; state.moves = 6;
    state.drawerOpen = true;
    state.inventory.log = true;
    state.inventory.shard = true;
    crewPhotoFound = true;
    state.stage = 'dial';
    state.keypadEntry = '7391';
    shotObjective = 'Lock A solved — the recovered log points to the floor hatch (Lock B).';
    currentMessage = 'The console drawer is open. The recovered log waits in your inventory.';
    openPanel(elements.keypadPanel);
  }

  if (shot === 'dial') {
    state.startedAt = Date.now() - 89000; state.moves = 10;
    state.drawerOpen = true;
    state.inventory.log = true;
    state.inventory.shard = true;
    state.dials = [CODES.dial[0], CODES.dial[1], 0];
    state.selectedDial = 2;
    crewPhotoFound = true;
    state.stage = 'dial';
    currentMessage = 'Two dials set from the recovered log — one to go.';
    openPanel(elements.dialPanel);
  }

  if (shot === 'stars') {
    state.startedAt = Date.now() - 133000; state.moves = 13;
    state.drawerOpen = true; state.hatchOpen = true;
    state.inventory.log = true; state.inventory.shard = true;
    state.inventory.fuse = true; state.inventory.chart = true;
    state.starProgress = 3; state.stage = 'stars'; crewPhotoFound = true;
    currentMessage = 'Vega, Rigel, Antares — the constellation is taking shape.';
    openPanel(elements.starPanel);
  }

  if (shot === 'win') {
    state.drawerOpen = true;
    state.hatchOpen = true;
    state.fuseInserted = true;
    state.doorOpen = true;
    state.inventory.log = true;
    state.inventory.shard = true;
    state.inventory.fuse = true;
    state.inventory.chart = true;
    state.starsDone = true;
    state.starProgress = 5;
    state.wireProgress = CODES.wireOrder.length;
    crewPhotoFound = true;
    state.stage = 'escaped';
    state.finishedAt = state.startedAt + 187000;
    state.moves = 18;
    state.startedAt = state.finishedAt - 187000;
    currentMessage = 'The exit hatch opens into white light.';
    elements.winStats.textContent = 'Time: 03:07 · Moves: 18 · Wrong tries: 0\nLocks 3/3 · Beacon restored · Crew photo saved';
    const r = $('#winRank'); if (r) r.textContent = 'ESCAPE RANK · S';
    const wb = $('#winBest'); if (wb) { wb.hidden = false; wb.textContent = '★ NEW BEST — 03:07 · RANK S'; }
    openPanel(elements.winPanel);
  }

  render();
  tickTimer();
  return true;
}

function startSignalLoop() {
  const colors = CODES.wireOrder;
  let index = 0;

  const step = () => {
    if (signalStopped || shotMode) return;

    $$('.lamp').forEach((lamp) => lamp.classList.remove('on'));
    const lamp = $(`.lamp[data-color="${colors[index]}"]`);
    lamp?.classList.add('on');

    signalTimeout = setTimeout(() => {
      lamp?.classList.remove('on');
      index += 1;

      const endOfCycle = index >= colors.length;
      if (endOfCycle) index = 0;

      signalTimeout = setTimeout(step, endOfCycle ? 850 : 250);
    }, 650);
  };

  step();
}

$('#slotPhoto')?.addEventListener('click', () => { if (crewPhotoFound) openInspect('bunk'); });

function handleKeydown(event) {
  sound.ensure();

  if (event.key === 'Escape') {
    closePanels();
    return;
  }

  if (!elements.keypadPanel.hidden) {
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      const result = pressKeypad(state, event.key);
      render();
      if (result.result === 'typing') sound.keyPress();
      return;
    }

    if (event.key === 'Backspace') {
      event.preventDefault();
      const result = pressKeypad(state, 'Backspace');
      render();
      if (result.result === 'typing') sound.keyPress();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      submitKeypad();
    }
    return;
  }

  if (!elements.dialPanel.hidden) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      state.selectedDial = (state.selectedDial + step + 3) % 3;
      render();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      onDialTurn(state.selectedDial, event.key === 'ArrowUp' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      tryOpenDial();
    }
    return;
  }

  if (event.key.toLowerCase() === 'h' && !elements.hintBtn.hidden) {
    showHint();
  }

  if (event.key.toLowerCase() === 'r' && stateOfGame() === 'escaped') {
    resetGame();
  }
}

function submitKeypad() {
  const result = pressKeypad(state, 'OK');
  render();

  if (result.result === 'opened') {
    sound.unlocked();
    sound.pickup();
    powerRefilledAt = Date.now();
    feedback('success', elements.keypadPanel, 'The console drawer releases. You recover a Log Page and a Keycard Shard. Emergency power surges.');
    setTimeout(() => {
      closePanels();
      render();
    }, 650);
  } else if (result.result === 'denied') {
    elements.keypadPanel.classList.remove('shake');
    void elements.keypadPanel.offsetWidth;
    elements.keypadPanel.classList.add('shake');
    sound.denied();
    noteLockFail('keypad', 'keypadFailHint');
    feedback('fail', elements.keypadPanel, 'Access denied. The keypad clears.');
  }
}

function tryOpenDial() {
  const opened = tryDialCode(state);

  if (opened) {
    sound.clunk();
    sound.pickup();
    powerRefilledAt = Date.now();
    feedback('success', elements.dialPanel, 'The floor hatch releases. Inside: a spare fuse — and a hand-drawn star chart. Emergency power surges.');
    render();
    setTimeout(() => {
      closePanels();
      render();
    }, 550);
    return;
  }

  elements.dialPanel.classList.remove('shake');
  void elements.dialPanel.offsetWidth;
  elements.dialPanel.classList.add('shake');
  sound.denied();
  noteLockFail('dial', 'dialFailHint');
  feedback('fail', elements.dialPanel, 'The hatch stays sealed. The dials click back into place.');
  render();
}

function showHint() {
  if (elements.hintBtn.hidden || stateOfGame() === 'escaped') return;

  feedback('hint', null, hintFor(state));
  state.hintLevel += 1;
}

$$('.hotspot').forEach((hotspot) => {
  hotspot.addEventListener('click', (event) => {
    sound.ensure();
    onHotspot(event);
  });
});

$$('.key').forEach((key) => {
  key.addEventListener('click', () => {
    sound.ensure();
    if (key.dataset.key === 'OK') {
      submitKeypad();
    } else {
      onKeypadKey({ currentTarget: key });
    }
  });
});

$$('.dial-up').forEach((button) => {
  button.addEventListener('click', () => {
    sound.ensure();
    const dial = button.closest('.dial');
    onDialTurn(Number(dial.dataset.dial), 1);
  });
});

$$('.dial-down').forEach((button) => {
  button.addEventListener('click', () => {
    sound.ensure();
    const dial = button.closest('.dial');
    onDialTurn(Number(dial.dataset.dial), -1);
  });
});

$$('.dial-num').forEach((number) => {
  number.addEventListener('click', () => {
    sound.ensure();
    onDialTurn(Number(number.closest('.dial').dataset.dial), 1);
  });
});

$$('.dial').forEach((dial) => {
  dial.addEventListener(
    'wheel',
    (event) => {
      if (elements.dialPanel.hidden) return;
      event.preventDefault();
      sound.ensure();
      onDialTurn(
        Number(dial.dataset.dial),
        event.deltaY < 0 ? 1 : -1,
      );
    },
    { passive: false },
  );
});

$$('.wire').forEach((wire) => {
  wire.addEventListener('click', onWirePress);
});

$$('[data-close]').forEach((button) => {
  button.addEventListener('click', closePanels);
});

elements.dialOpenBtn.addEventListener('click', () => {
  sound.ensure();
  tryOpenDial();
});

elements.slotLog.addEventListener('click', () => {
  if (!state.inventory.log) return;
  elements.logText.textContent = LOG_TEXT;
  openPanel(elements.logPanel);
});

elements.slotShard.addEventListener('click', () => {
  if (state.inventory.shard) {
    setMessage('A broken Keycard Shard. Its etched edge catches the lamp light.');
  }
});

elements.slotFuse.addEventListener('click', () => {
  if (state.inventory.fuse && !state.fuseInserted) {
    setMessage('A replacement fuse. It should fit the empty slot on the exit panel.');
  } else if (state.fuseInserted) {
    setMessage('The fuse is installed in the exit panel.');
  }
});

$$('.star-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.ensure();
    const result = pressStar(state, btn.dataset.star);
    if (result.result === 'reset') {
      sound.denied();
      elements.starPanel.classList.remove('shake'); void elements.starPanel.offsetWidth;
      elements.starPanel.classList.add('shake');
      noteLockFail('stars', 'starFailHint');
      feedback('fail', elements.starPanel, 'The alignment breaks. The chart line starts again at Vega.');
    } else if (result.result === 'opened') {
      sound.unlocked(); sound.pickup();
      powerRefilledAt = Date.now();
      feedback('success', elements.starPanel, 'Vega to Sirius — the constellation locks. Somewhere in the airlock, a bolt lets go. Emergency power surges.');
      render();
      setTimeout(() => { closePanels(); render(); }, 800);
      return;
    } else if (result.result === 'progress') {
      sound.wireZap('blue');
      setMessage(`${btn.dataset.star} holds. ${state.starProgress} of 5 stars aligned.`);
    }
    render();
  });
});
elements.slotChart.addEventListener('click', () => {
  if (state.inventory.chart) openPanel(elements.starPanel);
});
elements.beginBtn.addEventListener('click', () => {
  sound.ensure();
  clearSave();
  elements.titleScreen.hidden = true;
  state.startedAt = Date.now(); state.lastProgressAt = Date.now();
  setMessage('Your ears ring. Emergency power hums. Somewhere, a signal repeats.');
});
const continueBtn = $('#continueBtn');
if (continueBtn && !shotMode && loadSave()) continueBtn.hidden = false;
continueBtn?.addEventListener('click', () => { sound.ensure(); const sv = loadSave(); if (sv) restoreSave(sv); });
elements.hintBtn.addEventListener('click', showHint);
elements.restartBtn.addEventListener('click', resetGame);
elements.winRestart.addEventListener('click', resetGame);

elements.soundBtn.addEventListener('click', () => {
  sound.ensure();
  state.muted = sound.toggleMute();
  render();
});

elements.dialOpenBtn.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    tryOpenDial();
  }
});

window.addEventListener('keydown', handleKeydown);
window.addEventListener('pointerdown', () => sound.ensure(), { once: true });

render();

if (!applyShotState()) {
  startSignalLoop();
  timerId = setInterval(tickTimer, 500);
  tickTimer();
}
