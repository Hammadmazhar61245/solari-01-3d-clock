// Classic non-module controller — initializes immediately so UI & controls are always responsive
(function () {
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  const TAG_COLORS = {
    'Coding': '#E4572E',
    'Study': '#F2B134',
    'Design': '#7A9E7E',
    'Deep Work': '#F3C6A5'
  };

  const state = {
    mode: 'clock',          // 'clock' | 'track' | 'timer'
    is24Hour: true,
    soundEnabled: true,
    cameraPreset: 0,
    zenMode: false,
    isFullscreen: false,
    isPinned: false,
    isAwake: true,

    // Time Tracker state
    activeTag: 'Coding',
    trackRunning: false,
    trackElapsedMs: 0,
    trackStartStamp: 0,
    trackLaps: [],

    // Industrial Countdown Timer state
    timerStatus: 'idle',    // 'idle' | 'running' | 'paused' | 'finished'
    timerDurationSec: 1500,
    timerTotalMs: 1500000,
    timerRemainingMs: 1500000,
    timerEndPerf: 0,

    // Persisted sessions
    sessions: []
  };

  const el = {
    headerDate: document.getElementById('header-date'),
    logCountBadge: document.getElementById('log-count-badge'),
    dockMiniReadout: document.getElementById('dock-mini-readout'),
    toast: document.getElementById('toast'),

    btnLogbook: document.getElementById('btn-logbook'),
    btnCloseLogbook: document.getElementById('btn-close-logbook'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    logbookDrawer: document.getElementById('logbook-drawer'),
    todayTotalText: document.getElementById('today-total-text'),
    tagDistBar: document.getElementById('tag-dist-bar'),
    tagDistLegend: document.getElementById('tag-dist-legend'),
    sessionList: document.getElementById('session-list'),

    btnZen: document.getElementById('btn-zen'),
    zenExitPill: document.getElementById('zen-exit-pill'),
    btnAwake: document.getElementById('btn-awake'),
    btnPin: document.getElementById('btn-pin'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnMinimize: document.getElementById('btn-minimize'),
    btnClose: document.getElementById('btn-close'),

    btnModeClock: document.getElementById('btn-mode-clock'),
    btnModeTrack: document.getElementById('btn-mode-track'),
    btnModeTimer: document.getElementById('btn-mode-timer'),
    btnFormat: document.getElementById('btn-format'),
    btnSound: document.getElementById('btn-sound'),

    trackTaskInput: document.getElementById('track-task-input'),
    btnTrackToggle: document.getElementById('btn-track-toggle'),
    btnTrackLap: document.getElementById('btn-track-lap'),
    btnTrackLog: document.getElementById('btn-track-log'),
    btnTrackReset: document.getElementById('btn-track-reset'),
    lapStrip: document.getElementById('lap-strip'),

    timerInH: document.getElementById('timer-in-h'),
    timerInM: document.getElementById('timer-in-m'),
    timerInS: document.getElementById('timer-in-s'),
    timerEtaBadge: document.getElementById('timer-eta-badge'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnTimerLog: document.getElementById('btn-timer-log'),
    btnTimerReset: document.getElementById('btn-timer-reset')
  };

  const api = window.solariAPI || null;
  const audio = new window.SolariAudio();
  let lastRenderedDigits = '';
  let toastTimer = null;

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  }

  function formatDurationHMS(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hh = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('visible'), 2400);
  }

  function persistPrefs(partial) {
    if (api) {
      api.updatePrefs(partial).catch(() => {});
    } else {
      try {
        const prev = JSON.parse(localStorage.getItem('solari01_prefs') || '{}');
        localStorage.setItem('solari01_prefs', JSON.stringify({ ...prev, ...partial }));
      } catch {}
    }
  }

  function persistSessions() {
    if (api) {
      api.saveSessions(state.sessions).catch(() => {});
    } else {
      try {
        localStorage.setItem('solari01_sessions', JSON.stringify(state.sessions));
      } catch {}
    }
  }

  function pushTo3D(digitsStr, telemetry, immediate = false) {
    const scene = window.SOLARI_3D;
    if (!scene) return;
    if (digitsStr !== lastRenderedDigits || immediate) {
      lastRenderedDigits = digitsStr;
      scene.setDigits(digitsStr, () => audio.playFlap(0.95), immediate);
    }
    if (telemetry) {
      scene.setTelemetry(telemetry);
    }
  }

  // --- Mode Management ---
  function setMode(mode, save = true) {
    const allowed = ['clock', 'track', 'timer'];
    state.mode = allowed.includes(mode) ? mode : 'clock';

    document.body.classList.toggle('mode-clock', state.mode === 'clock');
    document.body.classList.toggle('mode-track', state.mode === 'track');
    document.body.classList.toggle('mode-timer', state.mode === 'timer');

    el.btnModeClock.classList.toggle('active', state.mode === 'clock');
    el.btnModeTrack.classList.toggle('active', state.mode === 'track');
    el.btnModeTimer.classList.toggle('active', state.mode === 'timer');

    if (save) persistPrefs({ mode: state.mode });
    syncStatusClasses();
    updateDisplay(false);
  }

  function syncStatusClasses() {
    document.body.classList.toggle('state-tracking', state.trackRunning);
    document.body.classList.toggle('state-timer-running', state.timerStatus === 'running' || state.timerStatus === 'finished');
  }

  function set24Hour(is24, save = true) {
    state.is24Hour = Boolean(is24);
    el.btnFormat.textContent = state.is24Hour ? '24H' : '12H';
    if (save) persistPrefs({ is24Hour: state.is24Hour });
    updateDisplay(false);
  }

  function setSoundEnabled(flag, save = true) {
    state.soundEnabled = Boolean(flag);
    audio.setEnabled(state.soundEnabled);
    el.btnSound.classList.toggle('active', state.soundEnabled);
    if (save) persistPrefs({ soundEnabled: state.soundEnabled });
  }

  function setCameraPreset(idx, save = true) {
    const clamped = Math.max(0, Math.min(3, Number(idx) || 0));
    state.cameraPreset = clamped;
    document.querySelectorAll('.cam-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.cam) === clamped);
    });
    if (window.SOLARI_3D) window.SOLARI_3D.setCameraPreset(clamped);
    if (save) persistPrefs({ cameraPreset: clamped });
  }

  function setActiveTag(tag, save = true) {
    state.activeTag = TAG_COLORS[tag] ? tag : 'Coding';
    document.querySelectorAll('.tag-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.tag === state.activeTag);
    });
    if (save) persistPrefs({ activeTag: state.activeTag });
  }

  // --- Time Tracker Controls ---
  function getTrackMs() {
    if (!state.trackRunning) return state.trackElapsedMs;
    return state.trackElapsedMs + (performance.now() - state.trackStartStamp);
  }

  function toggleTrack() {
    if (state.trackRunning) {
      state.trackElapsedMs += performance.now() - state.trackStartStamp;
      state.trackRunning = false;
    } else {
      state.trackStartStamp = performance.now();
      state.trackRunning = true;
    }
    syncTrackUi();
    updateDisplay(false);
  }

  function addLap() {
    const ms = getTrackMs();
    if (ms < 500) return;
    state.trackLaps.unshift({
      num: state.trackLaps.length + 1,
      time: formatDurationHMS(ms / 1000)
    });
    if (state.trackLaps.length > 5) state.trackLaps.pop();
    renderLaps();
  }

  function renderLaps() {
    el.lapStrip.innerHTML = '';
    el.lapStrip.classList.toggle('has-laps', state.trackLaps.length > 0);
    state.trackLaps.forEach((lap) => {
      const span = document.createElement('span');
      span.className = 'lap-chip';
      span.textContent = `LAP ${lap.num} · ${lap.time}`;
      el.lapStrip.appendChild(span);
    });
  }

  function resetTrack() {
    state.trackRunning = false;
    state.trackElapsedMs = 0;
    state.trackStartStamp = 0;
    state.trackLaps = [];
    renderLaps();
    syncTrackUi();
    updateDisplay(false);
  }

  function logTrackSession() {
    const sec = Math.floor(getTrackMs() / 1000);
    if (sec < 1) return;
    const label = (el.trackTaskInput.value || '').trim() || `${state.activeTag} Session`;
    addSessionRecord({
      label,
      tag: state.activeTag,
      durationSec: sec,
      source: 'Track'
    });
    resetTrack();
    showToast(`Logged ${formatDurationHMS(sec)} — ${label}`);
  }

  function syncTrackUi() {
    const hasTime = getTrackMs() >= 1000;
    el.btnTrackToggle.textContent = state.trackRunning ? 'Pause' : (hasTime ? 'Resume' : 'Start');
    el.btnTrackLap.disabled = !state.trackRunning;
    el.btnTrackLog.disabled = !hasTime;
    syncStatusClasses();
  }

  // --- Industrial Countdown Timer Controls ---
  function setTimerInputsFromSec(sec) {
    const clamped = Math.max(1, Math.min(23 * 3600 + 59 * 60 + 59, Math.floor(sec)));
    state.timerDurationSec = clamped;
    el.timerInH.value = Math.floor(clamped / 3600);
    el.timerInM.value = Math.floor((clamped % 3600) / 60);
    el.timerInS.value = clamped % 60;
    document.querySelectorAll('.preset-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.sec) === clamped);
    });
    if (state.timerStatus === 'idle') {
      state.timerTotalMs = clamped * 1000;
      state.timerRemainingMs = state.timerTotalMs;
      updateTimerEtaText();
      updateDisplay(false);
    }
  }

  function readTimerInputsSec() {
    const h = Math.max(0, Math.min(23, parseInt(el.timerInH.value, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt(el.timerInM.value, 10) || 0));
    const s = Math.max(0, Math.min(59, parseInt(el.timerInS.value, 10) || 0));
    el.timerInH.value = h;
    el.timerInM.value = m;
    el.timerInS.value = s;
    return h * 3600 + m * 60 + s;
  }

  function updateTimerEtaText() {
    if (state.timerStatus === 'finished') {
      el.timerEtaBadge.textContent = 'COMPLETE · LOG OR RESET';
      return;
    }
    if (state.timerStatus === 'idle') {
      const m = Math.floor(state.timerDurationSec / 60);
      const s = state.timerDurationSec % 60;
      el.timerEtaBadge.textContent = `READY · ${m}m ${pad2(s)}s`;
      return;
    }
    const endDate = new Date(Date.now() + state.timerRemainingMs);
    let h = endDate.getHours();
    const min = pad2(endDate.getMinutes());
    const fmt = state.is24Hour ? `${pad2(h)}:${min}` : `${h % 12 || 12}:${min} ${h >= 12 ? 'PM' : 'AM'}`;
    el.timerEtaBadge.textContent = state.timerStatus === 'paused' ? `PAUSED · ENDS ~${fmt}` : `ENDS AT ${fmt}`;
  }

  function toggleTimer() {
    if (state.timerStatus === 'idle') {
      const sec = readTimerInputsSec();
      if (sec <= 0) return;
      state.timerDurationSec = sec;
      persistPrefs({ timerDurationSec: sec });
      state.timerTotalMs = sec * 1000;
      state.timerRemainingMs = state.timerTotalMs;
      state.timerEndPerf = performance.now() + state.timerRemainingMs;
      state.timerStatus = 'running';
    } else if (state.timerStatus === 'running') {
      state.timerRemainingMs = Math.max(0, state.timerEndPerf - performance.now());
      state.timerStatus = 'paused';
    } else if (state.timerStatus === 'paused') {
      state.timerEndPerf = performance.now() + state.timerRemainingMs;
      state.timerStatus = 'running';
    } else if (state.timerStatus === 'finished') {
      resetTimer();
      return;
    }
    syncTimerUi();
    updateDisplay(false);
  }

  function resetTimer() {
    state.timerStatus = 'idle';
    state.timerTotalMs = state.timerDurationSec * 1000;
    state.timerRemainingMs = state.timerTotalMs;
    syncTimerUi();
    updateDisplay(false);
  }

  function logTimerBlock() {
    const elapsedSec = Math.floor((state.timerTotalMs - state.timerRemainingMs) / 1000);
    if (elapsedSec < 1) return;
    const label = (el.trackTaskInput.value || '').trim() || `Timed ${state.activeTag} Block`;
    addSessionRecord({
      label,
      tag: state.activeTag,
      durationSec: elapsedSec,
      source: 'Timer'
    });
    resetTimer();
    showToast(`Logged ${formatDurationHMS(elapsedSec)} timer block`);
  }

  function syncTimerUi() {
    if (state.timerStatus === 'idle') el.btnTimerToggle.textContent = 'Start';
    else if (state.timerStatus === 'running') el.btnTimerToggle.textContent = 'Pause';
    else if (state.timerStatus === 'paused') el.btnTimerToggle.textContent = 'Resume';
    else el.btnTimerToggle.textContent = 'Clear';

    const elapsedSec = Math.floor((state.timerTotalMs - state.timerRemainingMs) / 1000);
    el.btnTimerLog.disabled = elapsedSec < 1;
    updateTimerEtaText();
    syncStatusClasses();
  }

  // --- Logbook & CSV Export ---
  function addSessionRecord({ label, tag, durationSec, source }) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      tag: TAG_COLORS[tag] ? tag : 'Coding',
      durationSec,
      source,
      timestamp: new Date().toISOString()
    };
    state.sessions.unshift(entry);
    persistSessions();
    renderLogbook();
  }

  function deleteSession(id) {
    state.sessions = state.sessions.filter((s) => s.id !== id);
    persistSessions();
    renderLogbook();
  }

  function renderLogbook() {
    el.logCountBadge.textContent = `Log (${state.sessions.length})`;

    const todayKey = new Date().toISOString().slice(0, 10);
    let todaySec = 0;
    const tagTotals = {};
    let allSec = 0;

    state.sessions.forEach((s) => {
      allSec += s.durationSec;
      tagTotals[s.tag] = (tagTotals[s.tag] || 0) + s.durationSec;
      if ((s.timestamp || '').slice(0, 10) === todayKey) {
        todaySec += s.durationSec;
      }
    });

    const th = Math.floor(todaySec / 3600);
    const tm = Math.floor((todaySec % 3600) / 60);
    el.todayTotalText.textContent = `Today: ${pad2(th)}h ${pad2(tm)}m`;

    // Tag distribution bar
    el.tagDistBar.innerHTML = '';
    el.tagDistLegend.innerHTML = '';
    if (allSec > 0) {
      Object.keys(TAG_COLORS).forEach((tag) => {
        const val = tagTotals[tag] || 0;
        if (val <= 0) return;
        const pct = (val / allSec) * 100;
        const seg = document.createElement('div');
        seg.className = 'dist-seg';
        seg.style.width = `${pct.toFixed(1)}%`;
        seg.style.backgroundColor = TAG_COLORS[tag];
        el.tagDistBar.appendChild(seg);

        const item = document.createElement('span');
        item.className = 'legend-item';
        item.innerHTML = `<span class="tag-swatch" style="background:${TAG_COLORS[tag]}"></span>${tag} ${Math.round(pct)}%`;
        el.tagDistLegend.appendChild(item);
      });
    }

    // Session cards
    el.sessionList.innerHTML = '';
    if (!state.sessions.length) {
      el.sessionList.innerHTML = '<div class="empty-log">No logged blocks yet. Track a session or finish a timer and click Log.</div>';
      return;
    }

    state.sessions.forEach((s) => {
      const dt = new Date(s.timestamp);
      const timeLabel = `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
      const card = document.createElement('div');
      card.className = 'session-card';
      card.innerHTML = `
        <div class="session-left">
          <div class="session-label"></div>
          <div class="session-meta">
            <span class="tag-swatch" style="background:${TAG_COLORS[s.tag] || '#E4572E'}"></span>
            <span>${s.tag}</span>
            <span>·</span>
            <span>${s.source}</span>
            <span>·</span>
            <span>${timeLabel}</span>
          </div>
        </div>
        <div class="session-right">
          <span class="session-dur">${formatDurationHMS(s.durationSec)}</span>
          <button class="session-del" type="button" title="Delete session">×</button>
        </div>
      `;
      card.querySelector('.session-label').textContent = s.label;
      card.querySelector('.session-del').addEventListener('click', () => deleteSession(s.id));
      el.sessionList.appendChild(card);
    });
  }

  async function exportCsv() {
    if (!state.sessions.length) {
      showToast('No sessions to export yet');
      return;
    }
    const header = 'Timestamp,Task,Tag,Source,DurationSeconds,FormattedDuration\n';
    const rows = state.sessions.map((s) => {
      const safeLabel = `"${String(s.label).replace(/"/g, '""')}"`;
      return `${s.timestamp},${safeLabel},${s.tag},${s.source},${s.durationSec},${formatDurationHMS(s.durationSec)}`;
    }).join('\n');
    const csv = header + rows + '\n';

    if (api) {
      const res = await api.exportCsv(csv);
      if (res && res.ok) showToast('CSV exported successfully');
    } else {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `solari-01-timelog-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('CSV downloaded');
    }
  }

  // --- Display Tick (Clock / Track / Timer) ---
  function updateDisplay(immediate = false) {
    const now = new Date();
    el.headerDate.textContent = `${DAYS[now.getDay()]} · ${pad2(now.getDate())} ${MONTHS[now.getMonth()]}`;

    let digits = '000000';
    let formatted = '00:00:00';
    let telemetry = { mode: state.mode, progress: 0, active: false, alert: false };

    if (state.mode === 'clock') {
      let h = now.getHours();
      const m = now.getMinutes();
      const s = now.getSeconds();
      const suffix = state.is24Hour ? '' : (h >= 12 ? ' PM' : ' AM');
      if (!state.is24Hour) h = h % 12 || 12;

      digits = `${pad2(h)}${pad2(m)}${pad2(s)}`;
      formatted = `${pad2(h)}:${pad2(m)}:${pad2(s)}${suffix}`;
      telemetry = {
        mode: 'clock',
        progress: (s + now.getMilliseconds() / 1000) / 60,
        active: true,
        alert: false
      };
    } else if (state.mode === 'track') {
      const totalSec = Math.floor(getTrackMs() / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      digits = `${pad2(h)}${pad2(m)}${pad2(s)}`;
      formatted = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
      telemetry = {
        mode: 'track',
        progress: 1,
        active: state.trackRunning,
        alert: false
      };
      if (state.trackRunning && totalSec >= 1) {
        el.btnTrackLog.disabled = false;
      }
    } else {
      // Timer mode
      if (state.timerStatus === 'running') {
        state.timerRemainingMs = Math.max(0, state.timerEndPerf - performance.now());
        if (state.timerRemainingMs <= 0) {
          state.timerStatus = 'finished';
          audio.playTimerChime();
          syncTimerUi();
          showToast('Timer Complete — Click Log Block or Reset');
        }
      }
      const totalSec = Math.ceil(state.timerRemainingMs / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      digits = `${pad2(h)}${pad2(m)}${pad2(s)}`;
      formatted = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
      const frac = state.timerTotalMs > 0 ? state.timerRemainingMs / state.timerTotalMs : 0;
      telemetry = {
        mode: 'timer',
        progress: frac,
        active: state.timerStatus === 'running',
        alert: state.timerStatus === 'finished'
      };
      if (state.timerStatus === 'running') {
        const elapsedSec = Math.floor((state.timerTotalMs - state.timerRemainingMs) / 1000);
        if (elapsedSec >= 1) el.btnTimerLog.disabled = false;
      }
    }

    el.dockMiniReadout.textContent = formatted;
    pushTo3D(digits, telemetry, immediate);
  }

  setInterval(() => {
    if (!document.hidden) {
      updateDisplay(false);
    } else if (state.timerStatus === 'running' && performance.now() >= state.timerEndPerf) {
      updateDisplay(false);
    }
  }, 150);

  // --- Zen Mode ---
  let zenPeekTimer = null;
  function setZenMode(enabled) {
    state.zenMode = Boolean(enabled);
    document.body.classList.toggle('zen-mode', state.zenMode);
    el.btnZen.classList.toggle('active', state.zenMode);
    if (state.zenMode) {
      el.logbookDrawer.classList.remove('open');
    }
  }

  window.addEventListener('mousemove', () => {
    if (!state.zenMode) return;
    document.body.classList.add('zen-peek');
    clearTimeout(zenPeekTimer);
    zenPeekTimer = setTimeout(() => document.body.classList.remove('zen-peek'), 2200);
  }, { passive: true });

  // --- Physical 3D Hardware Key Events ---
  window.addEventListener('solari:key-press', (e) => {
    const keyId = e.detail && e.detail.keyId;
    audio.playKeyClick();
    if (keyId === 'mode') {
      const order = ['clock', 'track', 'timer'];
      setMode(order[(order.indexOf(state.mode) + 1) % order.length]);
    } else if (keyId === 'play') {
      if (state.mode === 'track') toggleTrack();
      else if (state.mode === 'timer') toggleTimer();
      else setMode('track');
    } else if (keyId === 'reset') {
      if (state.mode === 'track') resetTrack();
      else if (state.mode === 'timer') resetTimer();
    }
  });

  window.addEventListener('solari:3d-ready', () => {
    setCameraPreset(state.cameraPreset, false);
    updateDisplay(true);
  });

  // --- Window & UI Event Bindings ---
  function blurActive() {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
  }

  function syncFullscreenUi(isFs) {
    state.isFullscreen = Boolean(isFs);
    el.btnFullscreen.classList.toggle('active', state.isFullscreen);
  }

  async function toggleFullscreen() {
    if (api) syncFullscreenUi(await api.toggleFullscreen());
    else if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
      syncFullscreenUi(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      syncFullscreenUi(false);
    }
  }

  el.btnModeClock.addEventListener('click', () => { audio.playKeyClick(); setMode('clock'); blurActive(); });
  el.btnModeTrack.addEventListener('click', () => { audio.playKeyClick(); setMode('track'); blurActive(); });
  el.btnModeTimer.addEventListener('click', () => { audio.playKeyClick(); setMode('timer'); blurActive(); });

  el.btnFormat.addEventListener('click', () => { audio.playKeyClick(); set24Hour(!state.is24Hour); blurActive(); });
  el.btnSound.addEventListener('click', () => { setSoundEnabled(!state.soundEnabled); blurActive(); });

  el.btnTrackToggle.addEventListener('click', () => {
    audio.playKeyClick();
    if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('play');
    toggleTrack();
    blurActive();
  });
  el.btnTrackLap.addEventListener('click', () => { audio.playKeyClick(); addLap(); blurActive(); });
  el.btnTrackLog.addEventListener('click', () => { audio.playKeyClick(); logTrackSession(); blurActive(); });
  el.btnTrackReset.addEventListener('click', () => {
    audio.playKeyClick();
    if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('reset');
    resetTrack();
    blurActive();
  });

  el.btnTimerToggle.addEventListener('click', () => {
    audio.playKeyClick();
    if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('play');
    toggleTimer();
    blurActive();
  });
  el.btnTimerLog.addEventListener('click', () => { audio.playKeyClick(); logTimerBlock(); blurActive(); });
  el.btnTimerReset.addEventListener('click', () => {
    audio.playKeyClick();
    if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('reset');
    resetTimer();
    blurActive();
  });

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playKeyClick();
      const sec = Number(btn.dataset.sec);
      state.timerStatus = 'idle';
      setTimerInputsFromSec(sec);
      persistPrefs({ timerDurationSec: sec });
      syncTimerUi();
      blurActive();
    });
  });

  [el.timerInH, el.timerInM, el.timerInS].forEach((inp) => {
    inp.addEventListener('change', () => {
      const sec = readTimerInputsSec();
      if (sec > 0) {
        state.timerStatus = 'idle';
        setTimerInputsFromSec(sec);
        persistPrefs({ timerDurationSec: sec });
        syncTimerUi();
      }
    });
  });

  document.querySelectorAll('.tag-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      audio.playKeyClick();
      setActiveTag(pill.dataset.tag);
      blurActive();
    });
  });

  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playKeyClick();
      setCameraPreset(Number(btn.dataset.cam));
      blurActive();
    });
  });

  el.btnLogbook.addEventListener('click', () => {
    el.logbookDrawer.classList.toggle('open');
    blurActive();
  });
  el.btnCloseLogbook.addEventListener('click', () => {
    el.logbookDrawer.classList.remove('open');
    blurActive();
  });
  el.btnExportCsv.addEventListener('click', () => { exportCsv(); blurActive(); });

  el.btnZen.addEventListener('click', () => { setZenMode(!state.zenMode); blurActive(); });
  el.zenExitPill.addEventListener('click', () => { setZenMode(false); });

  el.btnAwake.addEventListener('click', async () => {
    if (!api) return;
    state.isAwake = Boolean(await api.toggleAwake());
    el.btnAwake.classList.toggle('active', state.isAwake);
    blurActive();
  });

  el.btnPin.addEventListener('click', async () => {
    if (!api) return;
    state.isPinned = Boolean(await api.togglePin());
    el.btnPin.classList.toggle('active', state.isPinned);
    blurActive();
  });

  el.btnFullscreen.addEventListener('click', () => { toggleFullscreen(); blurActive(); });
  el.btnMinimize.addEventListener('click', () => { if (api) api.minimize(); blurActive(); });
  el.btnClose.addEventListener('click', () => { if (api) api.close(); });

  // --- Keyboard Shortcuts ---
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const order = ['clock', 'track', 'timer'];
      setMode(order[(order.indexOf(state.mode) + 1) % order.length]);
      if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('mode');
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === 'track') {
        toggleTrack();
        if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('play');
      } else if (state.mode === 'timer') {
        toggleTimer();
        if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('play');
      }
      return;
    }

    if (e.key === 'F11') { e.preventDefault(); toggleFullscreen(); return; }
    if (e.key === 'Escape') {
      if (state.zenMode) { setZenMode(false); return; }
      if (el.logbookDrawer.classList.contains('open')) { el.logbookDrawer.classList.remove('open'); return; }
      if (state.isFullscreen && api) { api.exitFullscreen().then(() => syncFullscreenUi(false)); }
      return;
    }

    if (e.key >= '1' && e.key <= '4') {
      setCameraPreset(Number(e.key) - 1);
      return;
    }

    const k = e.key.toLowerCase();
    if (k === 'r') {
      if (state.mode === 'track') { resetTrack(); if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('reset'); }
      else if (state.mode === 'timer') { resetTimer(); if (window.SOLARI_3D) window.SOLARI_3D.triggerKeyRecoil('reset'); }
    } else if (k === 'l') {
      el.logbookDrawer.classList.toggle('open');
    } else if (k === 'z') {
      setZenMode(!state.zenMode);
    } else if (k === 'h') {
      set24Hour(!state.is24Hour);
    } else if (k === 'm') {
      setSoundEnabled(!state.soundEnabled);
    } else if (k === 'f') {
      toggleFullscreen();
    } else if (k === 't' && api) {
      api.togglePin().then((p) => { state.isPinned = Boolean(p); el.btnPin.classList.toggle('active', state.isPinned); });
    }
  });

  // --- Power & Visibility ---
  document.addEventListener('visibilitychange', () => {
    if (!window.SOLARI_3D) return;
    if (document.hidden) window.SOLARI_3D.pause();
    else { updateDisplay(true); window.SOLARI_3D.start(); }
  });

  if (api) {
    api.onVisibilityChange((visible) => {
      if (!window.SOLARI_3D) return;
      if (visible) { updateDisplay(true); window.SOLARI_3D.start(); }
      else window.SOLARI_3D.pause();
    });
    api.onFullscreenChange((isFs) => syncFullscreenUi(isFs));
  }

  // --- Bootstrap ---
  async function init() {
    try {
      if (api) {
        const data = await api.getState();
        const prefs = data.prefs || {};
        state.sessions = Array.isArray(data.sessions) ? data.sessions : [];
        set24Hour(prefs.is24Hour ?? true, false);
        setSoundEnabled(prefs.soundEnabled ?? true, false);
        setActiveTag(prefs.activeTag || 'Coding', false);
        setTimerInputsFromSec(prefs.timerDurationSec ?? 1500);
        setCameraPreset(prefs.cameraPreset ?? 0, false);
        setMode(prefs.mode || 'clock', false);
        syncFullscreenUi(data.isFullscreen);

        state.isPinned = Boolean(data.isAlwaysOnTop);
        el.btnPin.classList.toggle('active', state.isPinned);
        state.isAwake = Boolean(data.isKeepAwake);
        el.btnAwake.classList.toggle('active', state.isAwake);
      } else {
        set24Hour(true, false);
        setSoundEnabled(true, false);
        setActiveTag('Coding', false);
        setTimerInputsFromSec(1500);
        setMode('clock', false);
      }
    } catch (err) {
      console.warn('SOLARI-01 init fallback:', err);
    } finally {
      syncTrackUi();
      syncTimerUi();
      renderLogbook();
      updateDisplay(true);
    }
  }

  init();
})();
