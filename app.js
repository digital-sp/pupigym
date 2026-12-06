(function () {
  'use strict';

  const STORAGE_KEY = 'ironlog_state_v1';
  const DEFAULTS = window.IRONLOG_DEFAULTS;
  const REST_OPTIONS = [60, 90, 120, 180];
  const EQUIPMENT_OPTIONS = ['Barra', 'Mancuernas', 'Máquina', 'Polea', 'Peso corporal', 'Otro'];
  const MUSCLE_FILTERS = ['Todos', 'Pecho', 'Espalda', 'Pierna', 'Hombro', 'Brazos', 'Core'];
  const SAMPLE_ROUTINE_IDS = new Set(['rt-push', 'rt-pull', 'rt-legs']);
  const SENSITIVE_AREAS = ['shoulder', 'lumbar', 'knee', 'wrist-elbow', 'neck'];

  // ---------- State ----------
  let state = loadState();
  let pendingAvatar = '🏋️';
  let pendingPhoto = '';
  let currentTab = 'train';
  let workoutMinimized = false;
  let selectedMuscleFilter = 'Todos';
  let exerciseSearchQuery = '';
  let calendarDate = new Date();
  let selectedCalendarDayKey = null; // 'YYYY-MM-DD'
  let selectedProgressExerciseId = null;
  let modalReturnFocus = null;

  let activeDurationInterval = null;
  let restTimerState = {
    active: false,
    durationSec: 90,
    endTime: 0,
    intervalId: null
  };
  let audioCtx = null;
  let deferredInstallPrompt = null;

  // ---------- Storage ----------
  function getDefaultState() {
    return {
      exercises: structuredCloneSafe(DEFAULTS.INITIAL_EXERCISES),
      profiles: [], activeProfileId: null, weightEntries: [],
      routines: [],
      workouts: [],
      activeWorkout: null,
      settings: {
        defaultRestSec: 90,
        soundEnabled: true,
        vibrateEnabled: true
      },
      lastBackupAt: null
    };
  }

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = JSON.parse(raw);
      const base = getDefaultState();
      return {
        exercises: Array.isArray(parsed.exercises) && parsed.exercises.length
          ? [
              ...base.exercises.map((defaultExercise) => {
                const saved = parsed.exercises.find((item) => item.id === defaultExercise.id);
                if (!saved) return defaultExercise;
                const { videoId: _legacyVideoId, ...savedData } = saved;
                return {
                  ...defaultExercise,
                  ...savedData
                };
              }),
              ...parsed.exercises
                .filter((saved) => !base.exercises.some((item) => item.id === saved.id))
                .map(({ videoId: _legacyVideoId, ...savedData }) => savedData)
            ]
          : base.exercises,
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles : (parsed.profile ? [parsed.profile] : []),
        activeProfileId: parsed.activeProfileId || (parsed.profile && parsed.profile.id) || null,
        weightEntries: Array.isArray(parsed.weightEntries) ? parsed.weightEntries : [],
        routines: Array.isArray(parsed.routines) ? parsed.routines.filter((routine) => !SAMPLE_ROUTINE_IDS.has(routine?.id)) : [],
        workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
        activeWorkout: parsed.activeWorkout || null,
        settings: Object.assign({}, base.settings, parsed.settings || {}),
        lastBackupAt: parsed.lastBackupAt || null
      };
    } catch (err) {
      console.error('Error leyendo localStorage:', err);
      return getDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Error guardando localStorage:', err);
      showToast('No se pudo guardar en almacenamiento local', 'error');
    }
  }

  // ---------- Helpers ----------
  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getExerciseById(id) {
    return state.exercises.find((e) => e.id === id) || null;
  }

  function exerciseFocus(exercise) {
    const name = String(exercise?.name || '').toLowerCase();
    const group = String(exercise?.muscle || '').toLowerCase();
    if (/gemelo|gemelos|pantorrilla/.test(name + ' ' + group)) return 'calves';
    if (/isquio|femoral|rumano|peso muerto|good morning|curl nórdico/.test(name + ' ' + group)) return 'hamstrings';
    if (/glúte|glute|hip thrust|patada de glúteo/.test(name + ' ' + group)) return 'glutes';
    if (/cuádr|quad|sentadilla|prensa|extensión de pierna|zancada/.test(name + ' ' + group)) return 'quads';
    if (/core|abdomen|abdominal|plancha|crunch|oblicuo/.test(name + ' ' + group)) return 'abs';
    if (/tríceps|triceps/.test(name + ' ' + group)) return 'triceps';
    if (/bíceps|biceps/.test(name + ' ' + group)) return 'biceps';
    if (/hombro|deltoide|elevación lateral|press militar|face pull/.test(name + ' ' + group)) return /face pull|pájaro|posterior/.test(name) ? 'rearDelts' : 'delts';
    if (/pecho|press banca|apertura|cruce|fondos/.test(name + ' ' + group)) return 'chest';
    if (/espalda|jalón|jalon|dominada|pullover|remo/.test(name + ' ' + group)) return /remo|face pull/.test(name) ? 'upperBack' : 'lats';
    return 'core';
  }

  function exerciseSecondaryFocus(primary) {
    return ({ chest: 'triceps', lats: 'biceps', upperBack: 'rearDelts', delts: 'triceps', rearDelts: 'upperBack', biceps: 'forearms', triceps: 'shoulders', quads: 'glutes', hamstrings: 'glutes', glutes: 'hamstrings', calves: 'hamstrings', abs: 'obliques' })[primary] || 'abs';
  }

  function exerciseAnatomySvg(exercise, side = 'front') {
    const primary = exerciseFocus(exercise);
    const secondary = exerciseSecondaryFocus(primary);
    const region = (key, shape) => `<g class="anatomy-region ${key === primary ? 'is-primary' : key === secondary ? 'is-secondary' : ''}">${shape}</g>`;
    const head = '<circle class="anatomy-silhouette" cx="40" cy="10" r="6"/><path class="anatomy-silhouette" d="M35 17h10l4 4 9 2 6 8-5 4-7-6-3 15 5 15-3 5 4 19-4 23-5 1-3-21-2-16-2 16-3 21-5-1-4-23 4-19-3-5 5-15-3-15-7 6-5-4 6-8 9-2z"/>';
    const front = {
      chest: '<path d="M29 24Q34 20 40 24Q46 20 51 24L49 33Q44 35 40 31Q36 35 31 33Z"/>',
      delts: '<ellipse cx="27" cy="25" rx="5" ry="6"/><ellipse cx="53" cy="25" rx="5" ry="6"/>',
      biceps: '<path d="M22 30q-4 4-2 10l3 5 4-2-1-8 1-4zm36 0q4 4 2 10l-3 5-4-2 1-8-1-4z"/>',
      triceps: '<path d="M18 29q-3 4-1 10l3 4 3-2-1-8zm44 0q3 4 1 10l-3 4-3-2 1-8z"/>',
      forearms: '<path d="M20 45l3-1 4 10-3 3-5-8zm40 0-3-1-4 10 3 3 5-8z"/>',
      abs: '<path d="M35 35h10l2 18-3 7h-8l-3-7z"/>',
      obliques: '<path d="M30 35l4 1 2 17-4 4-4-12zm20 0-4 1-2 17 4 4 4-12z"/>',
      quads: '<path d="M31 61q5-2 8 2l-2 22-5 2-4-15zm18 0q-5-2-8 2l2 22 5 2 4-15z"/>',
      hamstrings: '<path d="M31 62l7 1-2 21-5 3-3-15zm18 0-7 1 2 21 5 3 3-15z"/>',
      glutes: '<path d="M32 52q8-5 16 0l2 10q-10 5-20 0z"/>',
      calves: '<path d="M31 88l6-1-1 18-4 7-3-5zm18 0-6-1 1 18 4 7 3-5z"/>',
      lats: '<path d="M28 29l6 3-2 16-5 4-4-13zm24 0-6 3 2 16 5 4 4-13z"/>',
      upperBack: '<path d="M34 22l6 2 6-2 5 8-4 8-7-5-7 5-4-8z"/>',
      rearDelts: '<ellipse cx="27" cy="25" rx="5" ry="6"/><ellipse cx="53" cy="25" rx="5" ry="6"/>',
      shoulders: '<ellipse cx="27" cy="25" rx="5" ry="6"/><ellipse cx="53" cy="25" rx="5" ry="6"/>'
    };
    const back = {
      delts: '<ellipse cx="27" cy="25" rx="5" ry="6"/><ellipse cx="53" cy="25" rx="5" ry="6"/>',
      triceps: '<path d="M18 29q-3 4-1 10l3 4 3-2-1-8zm44 0q3 4 1 10l-3 4-3-2 1-8z"/>',
      forearms: '<path d="M20 45l3-1 4 10-3 3-5-8zm40 0-3-1-4 10 3 3 5-8z"/>',
      hamstrings: '<path d="M31 62l7 1-2 21-5 3-3-15zm18 0-7 1 2 21 5 3 3-15z"/>',
      glutes: '<path d="M32 52q8-5 16 0l2 10q-10 5-20 0z"/>',
      calves: '<path d="M31 88l6-1-1 18-4 7-3-5zm18 0-6-1 1 18 4 7 3-5z"/>',
      lats: '<path d="M28 29l6 3-2 16-5 4-4-13zm24 0-6 3 2 16 5 4 4-13z"/>',
      upperBack: '<path d="M34 21l6 3 6-3 7 8-5 11-8-5-8 5-5-11z"/>',
      lowerBack: '<path d="M35 39h10l3 13-8 5-8-5z"/>',
      rearDelts: '<ellipse cx="27" cy="25" rx="5" ry="6"/><ellipse cx="53" cy="25" rx="5" ry="6"/>',
      shoulders: '<ellipse cx="27" cy="25" rx="5" ry="6"/><ellipse cx="53" cy="25" rx="5" ry="6"/>'
    };
    const parts = side === 'back' ? back : front;
    const zones = Object.entries(parts).map(([key, shape]) => region(key, shape)).join('');
    return `<svg class="anatomy-svg" viewBox="0 0 80 118" role="img" aria-label="Mapa muscular ${side === 'back' ? 'posterior' : 'frontal'}: ${escapeHtml(exercise?.muscle || 'cuerpo completo')}"><g class="anatomy-base">${head}</g>${zones}</svg>`;
  }

  function exerciseThumb(exercise) {
    return `<span class="exercise-thumb" aria-hidden="true">${exerciseAnatomySvg(exercise)}</span>`;
  }

  function exerciseMatchesMuscleFilter(exercise, filter) {
    if (!filter || filter === 'Todos') return true;
    const muscle = String(exercise?.muscle || '').toLowerCase();
    if (filter === 'Pierna') return ['pierna', 'cuádriceps', 'isquios', 'glúteos', 'gemelos'].includes(muscle);
    if (filter === 'Hombro') return muscle === 'hombro' || muscle === 'hombros';
    if (filter === 'Brazos') return muscle === 'bíceps' || muscle === 'tríceps';
    return muscle === filter.toLowerCase();
  }

  function injuryAreaName(area) {
    return ({ shoulder: 'hombro', lumbar: 'zona lumbar', knee: 'rodilla', 'wrist-elbow': 'muñeca o codo', neck: 'cuello' })[area] || area;
  }

  function getInjuryWarnings(profile, exercise) {
    const flagged = new Set(Array.isArray(profile?.injuries) ? profile.injuries : []);
    const name = String(exercise?.name || '').toLowerCase();
    const warnings = [];
    const add = (area, when, message, alternative) => {
      if (flagged.has(area) && when.test(name)) warnings.push({ area, message, alternative });
    };
    add('shoulder', /tras nuca|press militar|press de hombro|fondos|upright row|remo al mentón/, 'Este movimiento puede exigir bastante al hombro. Mantén un rango cómodo y no fuerces la posición final.', 'Prueba press en máquina con agarre neutro o press landmine con carga ligera.');
    add('lumbar', /peso muerto|good morning|remo con barra|remo inclinado|sentadilla con barra/, 'La zona lumbar trabaja para estabilizar. Conserva una carga controlable y evita compensar redondeando o arqueando la espalda.', 'Prueba hip thrust o remo con apoyo de pecho; reduce el recorrido si no puedes mantener la postura.');
    add('knee', /sentadilla|prensa de piernas|zancada|extensión de cuádriceps|step-up/, 'Ajusta profundidad y carga a un rango tolerable; no rebotes ni continúes si aparece dolor articular.', 'Prueba sentadilla a cajón o puente de glúteos con recorrido cómodo.');
    add('wrist-elbow', /curl|fondos|press francés|extensión de tríceps|press cerrado/, 'Evita una muñeca doblada y controla la bajada; el agarre no debería provocar dolor en muñeca o codo.', 'Prueba mancuernas con agarre neutro o polea con una empuñadura cómoda.');
    add('neck', /tras nuca|encogimientos|sentadilla con barra|press militar/, 'Mantén la cabeza alineada con el tronco y evita empujar la barbilla hacia delante o cargar directamente sobre el cuello.', 'Prueba una variante con apoyo de espalda y agarre frontal o neutro.');
    return warnings;
  }

  function renderInjuryWarnings(exercises) {
    const profile = activeProfile();
    const notices = exercises.flatMap((item) => {
      const exercise = getExerciseById(item.exerciseId);
      return exercise ? getInjuryWarnings(profile, exercise).map((warning) => ({ exercise, warning })) : [];
    });
    if (!notices.length) return '';
    return `<section class="injury-warning-card"><h4>Cuida tus zonas sensibles</h4>${notices.map(({ exercise, warning }) => `<div class="injury-warning-item"><strong>${escapeHtml(exercise.name)} · ${escapeHtml(injuryAreaName(warning.area))}</strong><p>${escapeHtml(warning.message)}</p><span>Alternativa: ${escapeHtml(warning.alternative)}</span></div>`).join('')}<small>Si tienes dolor actual o una lesión en tratamiento, sigue las indicaciones de tu profesional sanitario.</small></section>`;
  }

  function formatDurationClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }

  function formatDurationHuman(totalSec) {
    const mins = Math.round(totalSec / 60);
    if (mins < 60) return `${Math.max(1, mins)} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }

  function formatNumber(n) {
    return new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(n);
  }

  function toDayKey(dateInput) {
    const d = new Date(dateInput);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateShort(iso) {
    return new Date(iso).toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    });
  }

  function formatDateTime(iso) {
    return new Date(iso).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function estimate1RM(kg, reps) {
    const w = Number(kg) || 0;
    const r = Number(reps) || 0;
    if (w <= 0 || r <= 0) return 0;
    if (r === 1) return w;
    return +(w * (1 + r / 30)).toFixed(1);
  }

  // Historical stats from completed workouts
  function getExerciseHistoryStats(exerciseId) {
    let bestWeight = 0;
    let best1RM = 0;
    let bestSetVolume = 0;
    let totalSets = 0;
    const sessions = []; // chronological oldest -> newest

    const chronological = [...state.workouts].sort(
      (a, b) => new Date(a.finishedAt) - new Date(b.finishedAt)
    );

    for (const w of chronological) {
      const exEntry = (w.exercises || []).find((ex) => ex.exerciseId === exerciseId);
      if (!exEntry) continue;
      const completedSets = (exEntry.sets || []).filter((s) => s.completed);
      if (!completedSets.length) continue;

      let sessionMaxWeight = 0;
      let sessionMax1RM = 0;
      for (const s of completedSets) {
        const kg = Number(s.kg) || 0;
        const reps = Number(s.reps) || 0;
        const rm = estimate1RM(kg, reps);
        const vol = kg * reps;
        if (kg > bestWeight) bestWeight = kg;
        if (rm > best1RM) best1RM = rm;
        if (vol > bestSetVolume) bestSetVolume = vol;
        if (kg > sessionMaxWeight) sessionMaxWeight = kg;
        if (rm > sessionMax1RM) sessionMax1RM = rm;
        totalSets += 1;
      }

      sessions.push({
        workoutId: w.id,
        date: w.finishedAt,
        maxWeight: sessionMaxWeight,
        max1RM: sessionMax1RM,
        sets: completedSets
      });
    }

    return {
      bestWeight,
      best1RM,
      bestSetVolume,
      totalSets,
      sessions
    };
  }

  function getPreviousSetsForExercise(exerciseId) {
    // state.workouts is newest-first
    for (const w of state.workouts) {
      const exEntry = (w.exercises || []).find((ex) => ex.exerciseId === exerciseId);
      if (exEntry) {
        const done = (exEntry.sets || []).filter((s) => s.completed);
        if (done.length) return done;
      }
    }
    return [];
  }

  // ---------- Toast ----------
  function showToast(message, variant) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${variant === 'success' ? 'toast--success' : variant === 'gold' ? 'toast--gold' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2800);
  }

  // ---------- Audio & Vibration ----------
  function unlockAudio() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    } catch (_) {}
  }

  function playRestFinishedBeep() {
    if (!state.settings.soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      const now = audioCtx.currentTime;
      const notes = [880, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.22, now + i * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.13);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.14);
      });
    } catch (_) {}
  }

  function triggerRestVibration() {
    if (!state.settings.vibrateEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([220, 100, 220, 100, 280]);
      } catch (_) {}
    }
  }

  // ---------- Rest Timer ----------
  function startRestTimer(seconds) {
    const sec = Math.max(5, Number(seconds) || state.settings.defaultRestSec || 90);
    unlockAudio();
    if (restTimerState.intervalId) {
      clearInterval(restTimerState.intervalId);
    }
    restTimerState.active = true;
    restTimerState.durationSec = sec;
    restTimerState.endTime = Date.now() + sec * 1000;
    renderRestTimer();

    restTimerState.intervalId = setInterval(() => {
      const remainingMs = restTimerState.endTime - Date.now();
      if (remainingMs <= 0) {
        finishRestTimer(true);
      } else {
        renderRestTimer();
      }
    }, 250);
  }

  function adjustRestTimer(deltaSec) {
    if (!restTimerState.active) return;
    const remainingMs = restTimerState.endTime - Date.now() + deltaSec * 1000;
    if (remainingMs <= 0) {
      finishRestTimer(false);
      return;
    }
    restTimerState.endTime = Date.now() + remainingMs;
    const newRemainingSec = Math.ceil(remainingMs / 1000);
    if (newRemainingSec > restTimerState.durationSec) {
      restTimerState.durationSec = newRemainingSec;
    }
    renderRestTimer();
  }

  function finishRestTimer(notify) {
    if (restTimerState.intervalId) {
      clearInterval(restTimerState.intervalId);
      restTimerState.intervalId = null;
    }
    restTimerState.active = false;
    document.getElementById('restTimerBar').classList.add('hidden');

    if (notify) {
      playRestFinishedBeep();
      triggerRestVibration();
      showToast('¡Descanso terminado! Siguiente serie', 'success');
    }
  }

  function renderRestTimer() {
    const bar = document.getElementById('restTimerBar');
    if (!restTimerState.active) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const remainingMs = Math.max(0, restTimerState.endTime - Date.now());
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / (restTimerState.durationSec * 1000)) * 100));

    document.getElementById('restTimerClock').textContent = formatDurationClock(remainingSec);
    document.getElementById('restTimerProgress').style.width = `${pct}%`;

    document.querySelectorAll('.rest-preset-chip').forEach((btn) => {
      const p = Number(btn.dataset.preset);
      btn.classList.toggle('active', p === restTimerState.durationSec);
    });
  }

  // ---------- Modal System ----------
  function openModal({ title, bodyHtml, footerHtml, onMount }) {
    const backdrop = document.getElementById('modalBackdrop');
    modalReturnFocus = document.activeElement;
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalBody').__documentClickHandler = null;
    const footer = document.getElementById('modalFooter');
    footer.__documentClickHandler = null;
    if (footerHtml) {
      footer.innerHTML = footerHtml;
      footer.classList.remove('hidden');
    } else {
      footer.innerHTML = '';
      footer.classList.add('hidden');
    }
    backdrop.classList.remove('hidden');
    backdrop.setAttribute('aria-hidden', 'false');
    backdrop.style.pointerEvents = 'auto';
    backdrop.inert = false;
    document.body.style.overflow = 'hidden';
    if (typeof onMount === 'function') onMount();
  }

  function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    const body = document.getElementById('modalBody');
    const footer = document.getElementById('modalFooter');
    backdrop.classList.add('hidden');
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.style.pointerEvents = 'none';
    backdrop.inert = true;
    body.innerHTML = '';
    body.__documentClickHandler = null;
    footer.innerHTML = '';
    footer.__documentClickHandler = null;
    footer.classList.add('hidden');
    document.body.style.overflow = '';
    if (modalReturnFocus && document.contains(modalReturnFocus)) modalReturnFocus.focus?.();
    modalReturnFocus = null;
  }

  function delegateModalClicks(root, handler) {
    if (root) root.__documentClickHandler = handler;
  }

  function confirmAction({ title, message, confirmText, danger, onConfirm }) {
    openModal({
      title,
      bodyHtml: `<p class="card-desc" style="margin:0">${escapeHtml(message)}</p>`,
      footerHtml: `
        <button id="confirmCancelBtn" class="btn btn-secondary" style="flex:1" type="button" data-modal-dismiss>Cancelar</button>
        <button id="confirmOkBtn" class="btn ${danger ? 'btn-ghost-danger' : 'btn-primary'}" style="flex:1" type="button">${escapeHtml(confirmText || 'Confirmar')}</button>
      `,
      onMount: () => {
        delegateModalClicks(document.getElementById('modalFooter'), (e) => {
          if (e.target.closest('#confirmOkBtn')) {
            closeModal();
            onConfirm();
          } else if (e.target.closest('#confirmCancelBtn')) closeModal();
        });
      }
    });
  }

  function showOnboarding() {
    const app = document.getElementById('app');
    const screen = document.getElementById('onboardingScreen');
    if (!app || !screen) return;
    app.classList.add('is-onboarding');
    screen.classList.remove('hidden');
    screen.setAttribute('aria-hidden', 'false');
    document.getElementById('welcomeName')?.focus();
  }

  function hideOnboarding() {
    const app = document.getElementById('app');
    const screen = document.getElementById('onboardingScreen');
    app?.classList.remove('is-onboarding');
    if (screen) {
      screen.classList.add('hidden');
      screen.setAttribute('aria-hidden', 'true');
    }
  }

  function createInitialProfile(form) {
    const data = new FormData(form);
    const selected = data.getAll('injuries').map(String);
    const profile = {
      id: uid('athlete'), name: String(data.get('name') || '').trim(), sex: 'other', age: 25,
      heightCm: 170, weightKg: 70, experience: String(data.get('experience') || 'beginner'),
      goal: String(data.get('goal') || 'hypertrophy'), days: Number(data.get('days') || 4),
      injuries: selected.includes('none') ? [] : selected.filter((area) => SENSITIVE_AREAS.includes(area)),
      avatar: '🏋️', photo: ''
    };
    if (!profile.name) return;
    state.profiles.push(profile);
    state.activeProfileId = profile.id;
    state.weightEntries.push({ profileId: profile.id, date: toDayKey(new Date()), kg: profile.weightKg });
    saveState();
    hideOnboarding();
    switchTab('train');
    renderProfileTab();
    if (state.activeWorkout) showActiveWorkoutOverlay();
    showToast(`Perfil listo, ${profile.name}`, 'success');
  }

  // ---------- Navigation & Tabs ----------
  function switchTab(tab) {
    currentTab = tab;
    const titles = {
      train: 'Entrenar',
      history: 'Historial',
      exercises: 'Ejercicios',
      profile: 'Perfil'
    };
    document.getElementById('headerTitle').textContent = titles[tab] || 'Pupi Gym';

    document.querySelectorAll('.tab-view').forEach((el) => {
      const isTarget = el.id === `tab-${tab}`;
      el.classList.toggle('active', isTarget);
      el.hidden = !isTarget;
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    if (tab === 'train') renderRoutines();
    if (tab === 'history') renderHistoryTab();
    if (tab === 'exercises') renderExercisesTab();
    if (tab === 'profile') renderProfileTab();
  }

  // ---------- TAB 1: ROUTINES ----------
  function renderRoutines() {
    const list = document.getElementById('routinesList');
    const countLabel = document.getElementById('routinesCountLabel');
    countLabel.textContent = `${state.routines.length} ${state.routines.length === 1 ? 'rutina' : 'rutinas'}`;

    if (!state.routines.length) {
      list.innerHTML = `
        <div class="empty-state">
          <strong>Aún no tienes rutinas</strong>
          Crea tu primera rutina personalizada o inicia un entrenamiento libre arriba.
        </div>
      `;
      return;
    }

    list.innerHTML = state.routines
      .map((rt) => {
        const totalSets = rt.exercises.reduce((acc, ex) => acc + (ex.sets || 3), 0);
        const warmupMuscles = [...new Set(rt.exercises.map(x => getExerciseById(x.exerciseId)?.muscle).filter(Boolean))].slice(0, 3).join(', ');
        const exPreview = rt.exercises
          .slice(0, 4)
          .map((item) => {
            const ex = getExerciseById(item.exerciseId);
            const name = ex ? ex.name : 'Ejercicio eliminado';
            return `<li class="routine-card__exercise"><span class="routine-card__exercise-main">${ex ? exerciseThumb(ex) : ''}<span>${escapeHtml(name)}</span></span><span>${item.sets} series</span></li>`;
          })
          .join('');
        const extraCount = rt.exercises.length > 4 ? `<li style="color:var(--text-muted)"><span>+ ${rt.exercises.length - 4} ejercicios más</span><span></span></li>` : '';

        return `
          <article class="routine-card" data-routine-id="${escapeHtml(rt.id)}">
            <div class="routine-card__top">
              <div>
                <h4 class="routine-card__title">${escapeHtml(rt.name)}</h4>
                <div class="routine-card__meta">${rt.exercises.length} ejercicios · ${totalSets} series${rt.notes ? ` · ${escapeHtml(rt.notes)}` : ''}</div>
              </div>
              <div class="routine-card__menu">
                <button class="icon-btn" data-action="edit-routine" data-id="${escapeHtml(rt.id)}" type="button" title="Editar rutina" aria-label="Editar rutina">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="icon-btn" data-action="duplicate-routine" data-id="${escapeHtml(rt.id)}" type="button" title="Duplicar rutina" aria-label="Duplicar rutina">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
                <button class="icon-btn" data-action="delete-routine" data-id="${escapeHtml(rt.id)}" type="button" title="Eliminar rutina" aria-label="Eliminar rutina">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </div>
            </div>
            <ul class="routine-card__exercises">${exPreview}${extraCount}</ul>
            <details class="warmup-guide"><summary>Calentamiento recomendado · 5 min</summary><p>Adaptado a ${escapeHtml(warmupMuscles || 'la sesión')}: 2 min de movilidad general, 2 min de movimientos dinámicos de la zona y 1 min de series ligeras del primer ejercicio.</p></details>
            <button class="btn btn-primary btn-block" data-action="start-routine" data-id="${escapeHtml(rt.id)}" type="button">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
              <span>Iniciar rutina</span>
            </button>
          </article>
        `;
      })
      .join('');
  }

  function openRoutineEditorModal(routineId) {
    const existing = routineId ? state.routines.find((r) => r.id === routineId) : null;
    const draft = existing
      ? structuredCloneSafe(existing)
      : { id: null, name: '', notes: '', exercises: [] };

    function renderEditor() {
      const exHtml = draft.exercises.length
        ? draft.exercises
            .map((item, idx) => {
              const ex = getExerciseById(item.exerciseId);
              const name = ex ? ex.name : 'Ejercicio';
              const muscle = ex ? ex.muscle : '';
              const reps = item.reps || '8-12';
              const restSec = Number(item.restSec) || 90;
              return `
                <div class="routine-edit-ex" data-idx="${idx}">
                  ${ex ? exerciseThumb(ex) : ''}
                  <div class="routine-edit-ex__main">
                    <div style="font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(name)}</div>
                    <div class="routine-edit-ex__muscle">${escapeHtml(muscle)}</div>
                    <div class="routine-edit-ex__settings">
                      <label>Series <span class="sets-stepper"><button type="button" data-rt-act="dec-sets" data-idx="${idx}" aria-label="Menos series">−</button><strong>${item.sets}</strong><button type="button" data-rt-act="inc-sets" data-idx="${idx}" aria-label="Más series">+</button></span></label>
                      <label>Reps <select class="input-field" data-rt-field="reps" data-idx="${idx}" aria-label="Rango de repeticiones">${['4-6','6-8','8-12','10-15','12-15'].map(range=>`<option value="${range}" ${range===reps?'selected':''}>${range}</option>`).join('')}</select></label>
                      <label>Descanso <select class="input-field" data-rt-field="restSec" data-idx="${idx}" aria-label="Descanso entre series">${REST_OPTIONS.map(sec=>`<option value="${sec}" ${sec===restSec?'selected':''}>${sec}s</option>`).join('')}</select></label>
                    </div>
                  </div>
                  <div class="routine-edit-ex__controls">
                    <button type="button" class="icon-btn" data-rt-act="move-up" data-idx="${idx}" aria-label="Mover arriba" title="Mover arriba">↑</button>
                    <button type="button" class="icon-btn" data-rt-act="move-down" data-idx="${idx}" aria-label="Mover abajo" title="Mover abajo">↓</button>
                    <button type="button" class="icon-btn" data-rt-act="remove-ex" data-idx="${idx}" aria-label="Quitar ejercicio" title="Quitar">×</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="empty-state" style="padding:18px">Añade al menos un ejercicio a tu rutina.</div>`;

      openModal({
        title: existing ? 'Editar rutina' : 'Nueva rutina',
        bodyHtml: `
          <div class="form-group">
            <label class="form-label" for="rtNameInput">Nombre de la rutina</label>
            <input id="rtNameInput" class="input-field" type="text" placeholder="Ej. Empuje / Push" value="${escapeHtml(draft.name)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="rtNotesInput">Notas (opcional)</label>
            <input id="rtNotesInput" class="input-field" type="text" placeholder="Ej. Pecho, hombro y tríceps" value="${escapeHtml(draft.notes || '')}">
          </div>
          <div class="section-header compact" style="margin-top:4px">
            <span class="form-label" style="margin:0">Ejercicios (${draft.exercises.length})</span>
            <button id="rtAddExBtn" class="btn btn-secondary btn-xs" type="button">+ Añadir ejercicios</button>
          </div>
      <div id="rtExercisesList" class="card-stack" style="gap:8px">${exHtml}</div>
          ${renderInjuryWarnings(draft.exercises)}
          <aside class="routine-safety-note"><strong>Progresión segura</strong><ul><li>En los multiarticulares, prepara el movimiento con varias series ligeras y aumenta la carga poco a poco.</li><li>Controla la fase de bajada y evita rebotes; deja que la técnica marque el rango.</li><li>Reparte el trabajo de cada músculo durante la semana y añade volumen gradualmente.</li></ul><small>Si aparece dolor agudo, para y consulta a un profesional sanitario.</small></aside>
        `,
        footerHtml: `
            <button id="rtCancelBtn" class="btn btn-secondary" style="flex:1" type="button" data-modal-dismiss>Cancelar</button>
          <button id="rtSaveBtn" class="btn btn-primary" style="flex:1.4" type="button">Guardar rutina</button>
        `,
        onMount: () => {
          const nameInput = document.getElementById('rtNameInput');
          const notesInput = document.getElementById('rtNotesInput');
          nameInput.oninput = (e) => { draft.name = e.target.value; };
          notesInput.oninput = (e) => { draft.notes = e.target.value; };

          delegateModalClicks(document.getElementById('modalBody'), (e) => {
            const addButton = e.target.closest('#rtAddExBtn');
            if (addButton) {
            openExercisePickerModal({
              multi: true,
              preselectedIds: draft.exercises.map((x) => x.exerciseId),
              onConfirm: (selectedIds) => {
                const currentMap = new Map(draft.exercises.map((x) => [x.exerciseId, x]));
                const nextList = [];
                for (const id of selectedIds) {
                  if (currentMap.has(id)) {
                    nextList.push(currentMap.get(id));
                  } else {
                    nextList.push({
                      exerciseId: id,
                      sets: 3,
                      reps: '8-12',
                      restSec: state.settings.defaultRestSec || 90
                    });
                  }
                }
                draft.exercises = nextList;
                renderEditor();
              },
              onCancel: () => renderEditor()
            });
              return;
            }
            const btn = e.target.closest('#rtExercisesList [data-rt-act]');
            if (!btn) return;
            const idx = Number(btn.dataset.idx);
            const act = btn.dataset.rtAct;
            if (act === 'dec-sets') {
              draft.exercises[idx].sets = Math.max(1, draft.exercises[idx].sets - 1);
            } else if (act === 'inc-sets') {
              draft.exercises[idx].sets = Math.min(12, draft.exercises[idx].sets + 1);
            } else if (act === 'move-up' && idx > 0) {
              const tmp = draft.exercises[idx - 1];
              draft.exercises[idx - 1] = draft.exercises[idx];
              draft.exercises[idx] = tmp;
            } else if (act === 'move-down' && idx < draft.exercises.length - 1) {
              const tmp = draft.exercises[idx + 1];
              draft.exercises[idx + 1] = draft.exercises[idx];
              draft.exercises[idx] = tmp;
            } else if (act === 'remove-ex') {
              draft.exercises.splice(idx, 1);
            }
            renderEditor();
          });
          document.getElementById('rtExercisesList').addEventListener('change', (e) => {
            const field = e.target.closest('[data-rt-field]');
            if (!field) return;
            const item = draft.exercises[Number(field.dataset.idx)];
            if (item) item[field.dataset.rtField] = field.dataset.rtField === 'restSec' ? Number(field.value) : field.value;
          });

          document.getElementById('rtSaveBtn').onclick = () => {
            const cleanName = draft.name.trim();
            if (!cleanName) {
              showToast('Escribe un nombre para la rutina');
              nameInput.focus();
              return;
            }
            if (!draft.exercises.length) {
              showToast('Añade al menos un ejercicio');
              return;
            }
            if (existing) {
              const idx = state.routines.findIndex((r) => r.id === existing.id);
              state.routines[idx] = {
                id: existing.id,
                name: cleanName,
                notes: draft.notes.trim(),
                exercises: draft.exercises
              };
              showToast('Rutina actualizada', 'success');
            } else {
              state.routines.unshift({
                id: uid('rt'),
                name: cleanName,
                notes: draft.notes.trim(),
                exercises: draft.exercises
              });
              showToast('Rutina creada', 'success');
            }
            saveState();
            closeModal();
            renderRoutines();
          };
        }
      });
    }

    renderEditor();
  }

  function duplicateRoutine(routineId) {
    const rt = state.routines.find((r) => r.id === routineId);
    if (!rt) return;
    const copy = structuredCloneSafe(rt);
    copy.id = uid('rt');
    copy.name = `${rt.name} (Copia)`;
    state.routines.unshift(copy);
    saveState();
    renderRoutines();
    showToast('Rutina duplicada', 'success');
  }

  function deleteRoutine(routineId) {
    const rt = state.routines.find((r) => r.id === routineId);
    if (!rt) return;
    confirmAction({
      title: 'Eliminar rutina',
      message: `¿Seguro que quieres eliminar "${rt.name}"? Tu historial de entrenamientos no se verá afectado.`,
      confirmText: 'Eliminar',
      danger: true,
      onConfirm: () => {
        state.routines = state.routines.filter((r) => r.id !== routineId);
        saveState();
        renderRoutines();
        showToast('Rutina eliminada');
      }
    });
  }

  // ---------- Exercise Picker Modal ----------
  function openExercisePickerModal({ multi, preselectedIds, onConfirm, onCancel }) {
    let search = '';
    let muscle = 'Todos';
    const selected = new Set(preselectedIds || []);

    function renderPicker() {
      const filtered = state.exercises.filter((ex) => {
        const matchMuscle = exerciseMatchesMuscleFilter(ex, muscle);
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          ex.name.toLowerCase().includes(q) ||
          ex.muscle.toLowerCase().includes(q) ||
          (ex.equipment || '').toLowerCase().includes(q);
        return matchMuscle && matchSearch;
      });

      const pillsHtml = MUSCLE_FILTERS
        .map(
          (m) => `<button type="button" class="filter-pill ${muscle === m ? 'active' : ''}" data-pick-muscle="${escapeHtml(m)}">${escapeHtml(m)}</button>`
        )
        .join('');

      const listHtml = filtered.length
        ? filtered
            .map((ex) => {
              const isSel = selected.has(ex.id);
              const warnings = getInjuryWarnings(activeProfile(), ex);
              return `
                <button type="button" class="picker-item ${isSel ? 'selected' : ''}" data-pick-ex="${escapeHtml(ex.id)}">
                  ${exerciseThumb(ex)}
                  <div class="picker-item__copy">
                    <div style="font-weight:600;font-size:14px">${escapeHtml(ex.name)}</div>
                    <div style="font-size:12px;color:var(--text-secondary)">${escapeHtml(ex.muscle)} · ${escapeHtml(ex.equipment || 'Libre')}</div>
                    ${warnings.length ? `<small class="picker-item__warning">Precaución para ${escapeHtml(injuryAreaName(warnings[0].area))}</small>` : ''}
                  </div>
                  <span class="badge ${isSel ? 'badge-blue' : ''}">${isSel ? '✓ Seleccionado' : multi ? 'Elegir' : '+ Añadir'}</span>
                </button>
              `;
            })
            .join('')
        : `<div class="empty-state" style="padding:18px">No hay ejercicios con ese filtro.</div>`;

      openModal({
        title: multi ? `Seleccionar ejercicios (${selected.size})` : 'Añadir ejercicio',
        bodyHtml: `
          <div class="search-box">
            <svg class="search-box__icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="pickerSearchInput" class="search-box__input" type="search" placeholder="Buscar ejercicio..." value="${escapeHtml(search)}">
          </div>
          <div id="pickerPills" class="pills-scroll">${pillsHtml}</div>
          <div id="pickerList" class="card-stack" style="gap:8px;max-height:46dvh;overflow-y:auto">${listHtml}</div>
        `,
        footerHtml: multi
          ? `
            <button id="pickerCancelBtn" class="btn btn-secondary" style="flex:1" type="button">Volver</button>
            <button id="pickerDoneBtn" class="btn btn-primary" style="flex:1.4" type="button">Confirmar (${selected.size})</button>
          `
          : `<button id="pickerCancelBtn" class="btn btn-secondary btn-block" type="button">Cerrar</button>`,
        onMount: () => {
          const input = document.getElementById('pickerSearchInput');
          input.oninput = (e) => {
            search = e.target.value;
            const pos = e.target.selectionStart;
            renderPicker();
            const restored = document.getElementById('pickerSearchInput');
            if (restored) {
              restored.focus();
              restored.setSelectionRange(pos, pos);
            }
          };

          delegateModalClicks(document.getElementById('modalBody'), (e) => {
            const pill = e.target.closest('[data-pick-muscle]');
            if (pill) { muscle = pill.dataset.pickMuscle; renderPicker(); return; }
            const item = e.target.closest('[data-pick-ex]');
            if (!item) return;
            const id = item.dataset.pickEx;
            if (multi) {
              if (selected.has(id)) selected.delete(id); else selected.add(id);
              renderPicker();
            } else {
              closeModal();
              onConfirm([id]);
            }
          });
          delegateModalClicks(document.getElementById('modalFooter'), (e) => {
            if (e.target.closest('#pickerCancelBtn')) {
              closeModal();
              if (typeof onCancel === 'function') onCancel();
            } else if (e.target.closest('#pickerDoneBtn')) {
              closeModal();
              onConfirm(Array.from(selected));
            }
          });
        }
      });
    }

    renderPicker();
  }

  // ---------- ACTIVE WORKOUT ----------
  function startWorkoutFromRoutine(routine) {
    if (!activeProfile()) {
      showOnboarding();
      showToast('Crea tu perfil para empezar');
      return;
    }
    if (state.activeWorkout) {
      confirmAction({
        title: 'Entrenamiento en curso',
        message: 'Ya tienes un entrenamiento activo. ¿Quieres reanudarlo o empezar uno nuevo descartando el actual?',
        confirmText: 'Empezar nuevo',
        danger: true,
        onConfirm: () => {
          state.activeWorkout = null;
          createAndLaunchWorkout(routine);
        }
      });
      return;
    }
    createAndLaunchWorkout(routine);
  }

  function createAndLaunchWorkout(routine) {
    const exercises = routine
      ? routine.exercises
          .map((item) => {
            const ex = getExerciseById(item.exerciseId);
            if (!ex) return null;
            const setsCount = Math.max(1, item.sets || 3);
            const sets = [];
            for (let i = 0; i < setsCount; i++) {
              sets.push({ kg: item.suggestedKg ? String(item.suggestedKg) : '', reps: item.reps ? String(item.reps).split('-')[0] : '', completed: false });
            }
            return {
              exerciseId: ex.id,
              restSec: item.restSec || state.settings.defaultRestSec || 90,
              sets
            };
          })
          .filter(Boolean)
      : [];

    state.activeWorkout = {
      id: uid('wk'),
      name: routine ? routine.name : 'Entrenamiento libre',
      routineId: routine ? routine.id : null,
      startedAt: new Date().toISOString(),
      exercises
    };
    workoutMinimized = false;
    saveState();
    showActiveWorkoutOverlay();
  }

  function showActiveWorkoutOverlay() {
    if (!state.activeWorkout) return;
    workoutMinimized = false;
    document.getElementById('minimizedWorkoutBar').classList.add('hidden');
    const overlay = document.getElementById('activeWorkoutOverlay');
    overlay.classList.remove('hidden');
    overlay.style.pointerEvents = 'auto';
    overlay.inert = false;
    document.getElementById('activeWorkoutNameInput').value = state.activeWorkout.name;
    startDurationTicker();
    renderActiveWorkout();
  }

  function minimizeActiveWorkout() {
    if (!state.activeWorkout) return;
    workoutMinimized = true;
    const overlay = document.getElementById('activeWorkoutOverlay');
    overlay.classList.add('hidden');
    overlay.style.pointerEvents = 'none';
    overlay.inert = true;
    document.getElementById('minimizedWorkoutBar').classList.remove('hidden');
    document.getElementById('minimizedWorkoutName').textContent = state.activeWorkout.name || 'Entrenamiento';
    updateDurationDisplays();
  }

  function startDurationTicker() {
    if (activeDurationInterval) clearInterval(activeDurationInterval);
    updateDurationDisplays();
    activeDurationInterval = setInterval(updateDurationDisplays, 1000);
  }

  function stopDurationTicker() {
    if (activeDurationInterval) {
      clearInterval(activeDurationInterval);
      activeDurationInterval = null;
    }
  }

  function updateDurationDisplays() {
    if (!state.activeWorkout) return;
    const w = state.activeWorkout;
    const paused = w.pausedAt ? Date.now() - new Date(w.pausedAt).getTime() : 0;
    const elapsedSec = Math.floor((Date.now() - new Date(w.startedAt).getTime() - (Number(w.pausedDurationMs) || 0) - paused) / 1000);
    const formatted = formatDurationClock(elapsedSec);
    const mainClock = document.getElementById('activeDurationVal');
    const miniClock = document.getElementById('minimizedWorkoutTimer');
    if (mainClock) mainClock.textContent = formatted;
    if (miniClock) miniClock.textContent = formatted;
  }

  function computeActiveWorkoutLiveStats() {
    const w = state.activeWorkout;
    if (!w) return { volume: 0, completedSets: 0, prsCount: 0, prSetMap: new Map() };

    let volume = 0;
    let completedSets = 0;
    let prsCount = 0;
    const prSetMap = new Map(); // `${exIdx}-${setIdx}` => { weightPR, rmPR }

    w.exercises.forEach((exItem, exIdx) => {
      const hist = getExerciseHistoryStats(exItem.exerciseId);
      let runningMaxWeight = hist.bestWeight;
      let runningMax1RM = hist.best1RM;

      exItem.sets.forEach((s, setIdx) => {
        if (!s.completed) return;
        const kg = Number(s.kg) || 0;
        const reps = Number(s.reps) || 0;
        completedSets += 1;
        volume += kg * reps;

        const rm = estimate1RM(kg, reps);
        const weightPR = kg > 0 && kg > runningMaxWeight;
        const rmPR = rm > 0 && rm > runningMax1RM;

        if (weightPR) runningMaxWeight = kg;
        if (rmPR) runningMax1RM = rm;

        if (weightPR || rmPR) {
          prsCount += 1;
          prSetMap.set(`${exIdx}-${setIdx}`, { weightPR, rmPR });
        }
      });
    });

    return { volume, completedSets, prsCount, prSetMap };
  }

  function updateActiveWorkoutMetricsHeader(stats) {
    const s = stats || computeActiveWorkoutLiveStats();
    document.getElementById('activeVolumeVal').textContent = `${formatNumber(s.volume)} kg`;
    const total = state.activeWorkout ? state.activeWorkout.exercises.reduce((n, ex) => n + ex.sets.length, 0) : 0;
    document.getElementById('activeSetsVal').textContent = `${s.completedSets} / ${total}`;
    document.getElementById('activePrsVal').textContent = String(s.prsCount);
    const pauseBtn = document.getElementById('toggleWorkoutPause'); if (pauseBtn) { pauseBtn.textContent = state.activeWorkout.pausedAt ? 'Reanudar' : 'Pausar'; pauseBtn.setAttribute('aria-label', state.activeWorkout.pausedAt ? 'Reanudar cronómetro' : 'Pausar cronómetro'); }
  }

  function renderActiveWorkout() {
    const w = state.activeWorkout;
    if (!w) return;

    const container = document.getElementById('activeExercisesContainer');
    const liveStats = computeActiveWorkoutLiveStats();
    updateActiveWorkoutMetricsHeader(liveStats);

    if (!w.exercises.length) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Sin ejercicios todavía</strong>
          Pulsa «Añadir ejercicio» para empezar a registrar tus series.
        </div>
      `;
      return;
    }

    container.innerHTML = w.exercises
      .map((exItem, exIdx) => {
        const exInfo = getExerciseById(exItem.exerciseId) || {
          name: 'Ejercicio personalizado',
          muscle: 'General',
          equipment: ''
        };
        const prevSets = getPreviousSetsForExercise(exItem.exerciseId);

        const restOptionsHtml = REST_OPTIONS.map(
          (sec) => `<option value="${sec}" ${Number(exItem.restSec) === sec ? 'selected' : ''}>Descanso ${sec}s</option>`
        ).join('');

        const setsHtml = exItem.sets
          .map((set, setIdx) => {
            const prev = prevSets[setIdx] || prevSets[prevSets.length - 1] || null;
            const prevText = prev ? `${prev.kg} kg × ${prev.reps}` : '—';
            const prInfo = liveStats.prSetMap.get(`${exIdx}-${setIdx}`);
            const prBadges = prInfo
              ? `<div class="set-pr-strip">
                  ${prInfo.weightPR ? '<span class="badge badge-gold"><svg class="ui-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 3 4 5 4-5M8 3H5l2 7h5l-4-7Zm8 0h3l-2 7h-5l4-7Z"/><circle cx="12" cy="15" r="5"/><path d="m10.5 15 1 1 2-2"/></svg> Récord Peso</span>' : ''}
                  ${prInfo.rmPR ? '<span class="badge badge-blue"><svg class="ui-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 10-12h-7z"/></svg> Récord 1RM</span>' : ''}
                </div>`
              : '';

            return `
              <div class="set-row ${set.completed ? 'completed' : ''}" data-ex-idx="${exIdx}" data-set-idx="${setIdx}">
                <button type="button" class="set-num-btn ${set.kind === 'warmup' ? 'set-type-warmup' : set.kind === 'failure' ? 'set-type-failure' : ''}" data-wk-act="set-options" data-ex-idx="${exIdx}" data-set-idx="${setIdx}" title="Opciones de serie">${set.kind === 'warmup' ? 'W' : set.kind === 'failure' ? 'F' : setIdx + 1}</button>
                <button type="button" class="set-prev ${prev ? 'set-prev--clickable' : ''}" data-wk-act="copy-prev" data-ex-idx="${exIdx}" data-set-idx="${setIdx}" data-prev-kg="${prev ? prev.kg : ''}" data-prev-reps="${prev ? prev.reps : ''}" aria-label="Copiar marca anterior">${escapeHtml(prevText)}</button>
                <div class="set-load-input">
                  <input
                    class="set-input"
                    type="number"
                    inputmode="decimal"
                    step="0.5"
                    min="0"
                    placeholder="${prev ? escapeHtml(String(prev.kg)) : '0'}"
                    value="${escapeHtml(set.kg)}"
                    data-wk-input="kg"
                    data-ex-idx="${exIdx}"
                    data-set-idx="${setIdx}"
                    aria-label="Peso en kilogramos serie ${setIdx + 1}"
                  ><button class="plate-calc-btn" type="button" data-plate-calc data-ex-idx="${exIdx}" data-set-idx="${setIdx}" aria-label="Calcular discos">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 8h2m-2 4h2m-2 4h2m4-8h4m-4 4h4m-4 4h4"/></svg>
                  </button>
                </div>
                <input
                  class="set-input"
                  type="number"
                  inputmode="numeric"
                  step="1"
                  min="0"
                  placeholder="${prev ? escapeHtml(String(prev.reps)) : '0'}"
                  value="${escapeHtml(set.reps)}"
                  data-wk-input="reps"
                  data-ex-idx="${exIdx}"
                  data-set-idx="${setIdx}"
                  aria-label="Repeticiones serie ${setIdx + 1}"
                >
                <button type="button" class="set-check-btn" data-wk-act="toggle-set" data-ex-idx="${exIdx}" data-set-idx="${setIdx}" aria-label="Completar serie ${setIdx + 1}">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </button>
                ${prBadges}
              </div>
            `;
          })
          .join('');

        return `
          <section class="workout-ex-card" data-ex-idx="${exIdx}">
            <div class="workout-ex-card__header">
              <div class="workout-ex-card__identity">
                ${exerciseThumb(exInfo)}
                <div class="workout-ex-card__identity-copy">
                  <h3 class="workout-ex-card__title" data-guide="${escapeHtml(exItem.exerciseId)}" role="button" tabindex="0">${escapeHtml(exInfo.name)}</h3>
                  <div class="workout-ex-card__sub">
                    <span>${escapeHtml(exInfo.muscle)}</span>
                    <select class="workout-ex-card__rest-select" data-wk-rest="${exIdx}" aria-label="Tiempo de descanso">
                      ${restOptionsHtml}
                    </select>
                  </div>
                </div>
              </div>
              <button type="button" class="icon-btn" style="width:34px;height:34px" data-wk-act="remove-exercise" data-ex-idx="${exIdx}" title="Quitar ejercicio" aria-label="Quitar ejercicio">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>

            <div class="sets-table-head">
              <span>Serie</span>
              <span>Anterior</span>
              <span>KG</span>
              <span>Reps</span>
              <span>✓</span>
            </div>

            <div class="sets-list">${setsHtml}</div>

            <div class="ex-sets-actions">
              <button type="button" class="btn btn-secondary btn-xs" data-wk-act="add-set" data-ex-idx="${exIdx}">+ Añadir serie</button>
              ${exItem.sets.length > 1 ? `<button type="button" class="btn btn-secondary btn-xs" data-wk-act="remove-last-set" data-ex-idx="${exIdx}" data-set-idx="${exItem.sets.length - 1}">- Quitar serie</button>` : ''}
            </div>
          </section>
        `;
      })
      .join('');
  }

  function handleToggleSet(exIdx, setIdx) {
    const exItem = state.activeWorkout.exercises[exIdx];
    const set = exItem.sets[setIdx];

    if (!set.completed) {
      // Auto-fill from previous workout placeholder if empty
      const prevSets = getPreviousSetsForExercise(exItem.exerciseId);
      const prev = prevSets[setIdx] || prevSets[prevSets.length - 1] || null;
      if ((set.kg === '' || set.kg === null) && prev) {
        set.kg = String(prev.kg);
      }
      if ((set.reps === '' || set.reps === null) && prev) {
        set.reps = String(prev.reps);
      }
      if (set.kg === '' || set.kg === null) {
        set.kg = '0';
      }
      if (!Number(set.reps) || Number(set.reps) <= 0) {
        showToast('Introduce las repeticiones antes de marcar la serie');
        return;
      }
      set.completed = true;
      saveState();
      renderActiveWorkout();

      // Check if this set triggered a PR
      const stats = computeActiveWorkoutLiveStats();
      const pr = stats.prSetMap.get(`${exIdx}-${setIdx}`);
      if (pr) {
        showToast('¡Nuevo récord personal!', 'gold');
      }

      // Start automatic rest timer
      startRestTimer(exItem.restSec || state.settings.defaultRestSec || 90);
    } else {
      set.completed = false;
      saveState();
      renderActiveWorkout();
    }
  }

  function finishActiveWorkout() {
    const w = state.activeWorkout;
    if (!w) return;

    const liveStats = computeActiveWorkoutLiveStats();
    if (liveStats.completedSets === 0) {
      confirmAction({
        title: 'Sin series completadas',
        message: 'No has marcado ninguna serie con ✓. ¿Quieres descartar este entrenamiento?',
        confirmText: 'Descartar',
        danger: true,
        onConfirm: discardActiveWorkout
      });
      return;
    }

    const finishedAt = new Date().toISOString();
    const durationSec = Math.max(
      1,
      Math.floor((new Date(finishedAt).getTime() - new Date(w.startedAt).getTime()) / 1000)
    );

    const cleanedExercises = [];
    w.exercises.forEach((exItem, exIdx) => {
      const exInfo = getExerciseById(exItem.exerciseId);
      const completedSets = [];
      exItem.sets.forEach((s, setIdx) => {
        if (!s.completed) return;
        const prInfo = liveStats.prSetMap.get(`${exIdx}-${setIdx}`) || { weightPR: false, rmPR: false };
        completedSets.push({
          kg: Number(s.kg) || 0,
          reps: Number(s.reps) || 0,
          completed: true,
          isWeightPR: prInfo.weightPR,
          is1RMPR: prInfo.rmPR
        });
      });
      if (completedSets.length > 0) {
        cleanedExercises.push({
          exerciseId: exItem.exerciseId,
          name: exInfo ? exInfo.name : 'Ejercicio',
          muscle: exInfo ? exInfo.muscle : 'General',
          sets: completedSets
        });
      }
    });

    const record = {
      id: w.id,
      name: (w.name || 'Entrenamiento').trim(),
      routineId: w.routineId || null,
      startedAt: w.startedAt,
      finishedAt,
      durationSec,
      totalVolume: Math.round(liveStats.volume * 10) / 10,
      totalSets: liveStats.completedSets,
      prsCount: liveStats.prsCount,
      exercises: cleanedExercises
    };

    state.workouts.unshift(record);
    state.activeWorkout = null;
    workoutMinimized = false;
    saveState();

    stopDurationTicker();
    finishRestTimer(false);
    document.getElementById('activeWorkoutOverlay').classList.add('hidden');
    document.getElementById('minimizedWorkoutBar').classList.add('hidden');

    showWorkoutSummaryModal(record);
    if (currentTab === 'history') renderHistoryTab();
    if (currentTab === 'profile') renderProfileTab();
  }

  function discardActiveWorkout() {
    state.activeWorkout = null;
    workoutMinimized = false;
    saveState();
    stopDurationTicker();
    finishRestTimer(false);
    const overlay = document.getElementById('activeWorkoutOverlay');
    overlay.classList.add('hidden');
    overlay.style.pointerEvents = 'none';
    document.getElementById('minimizedWorkoutBar').classList.add('hidden');
    closeModal();
    switchTab('train');
    renderRoutines();
    showToast('Entrenamiento descartado');
  }

  function showWorkoutSummaryModal(record) {
    openModal({
      title: '¡Entrenamiento guardado!',
      bodyHtml: `
        <div style="text-align:center;padding:6px 0 4px">
          <div class="summary-mark-wrap"><svg class="summary-mark" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 10v12M4 13v6m4-3h20m-4-6v12m4-9v6"/></svg></div>
          <h4 style="margin:0 0 4px;font-size:18px">${escapeHtml(record.name)}</h4>
          <p class="section-subtitle" style="margin:0">${escapeHtml(formatDateTime(record.finishedAt))}</p>
        </div>
        <div class="stats-grid">
          <div class="stat-box">
            <span class="stat-box__label">Duración</span>
            <span class="stat-box__value accent-blue">${formatDurationHuman(record.durationSec)}</span>
          </div>
          <div class="stat-box">
            <span class="stat-box__label">Volumen total</span>
            <span class="stat-box__value">${formatNumber(record.totalVolume)} kg</span>
          </div>
          <div class="stat-box">
            <span class="stat-box__label">Series completadas</span>
            <span class="stat-box__value accent-green">${record.totalSets}</span>
          </div>
          <div class="stat-box">
            <span class="stat-box__label">Récords (PRs)</span>
            <span class="stat-box__value accent-gold">${record.prsCount}</span>
          </div>
        </div>
      `,
      footerHtml: `
        <button id="summaryHistoryBtn" class="btn btn-secondary" style="flex:1" type="button">Ver historial</button>
        <button id="summaryOkBtn" class="btn btn-primary" style="flex:1" type="button">Listo</button>
      `,
      onMount: () => {
        document.getElementById('summaryOkBtn').onclick = closeModal;
        document.getElementById('summaryHistoryBtn').onclick = () => {
          closeModal();
          switchTab('history');
        };
      }
    });
  }

  // ---------- TAB 2: HISTORY (CALENDAR, CHARTS, LIST) ----------
  function renderHistoryTab() {
    renderCalendar();
    renderProgressSection();
    renderHistoryList();
  }

  function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const monthName = new Date(year, month, 1).toLocaleDateString('es-ES', {
      month: 'long',
      year: 'numeric'
    });
    document.getElementById('calendarMonthLabel').textContent = monthName;

    const trainedDaysMap = new Map();
    let monthWorkoutsCount = 0;

    for (const w of state.workouts) {
      const d = new Date(w.finishedAt);
      const key = toDayKey(d);
      trainedDaysMap.set(key, (trainedDaysMap.get(key) || 0) + 1);
      if (d.getFullYear() === year && d.getMonth() === month) {
        monthWorkoutsCount += 1;
      }
    }

    document.getElementById('calendarMonthStats').textContent = `${monthWorkoutsCount} ${monthWorkoutsCount === 1 ? 'entrenamiento' : 'entrenamientos'} este mes`;

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = toDayKey(new Date());

    let html = '';
    for (let i = 0; i < startOffset; i++) {
      html += `<div class="cal-day cal-day--empty"></div>`;
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isTrained = trainedDaysMap.has(key);
      const isToday = key === todayKey;
      const isSelected = key === selectedCalendarDayKey;
      const classes = [
        'cal-day',
        isToday ? 'cal-day--today' : '',
        isTrained ? 'cal-day--trained' : '',
        isSelected ? 'cal-day--selected' : ''
      ]
        .filter(Boolean)
        .join(' ');
      html += `<button type="button" class="${classes}" data-cal-day="${key}">${day}</button>`;
    }

    document.getElementById('calendarGrid').innerHTML = html;

    const filterBar = document.getElementById('calendarFilterBar');
    if (selectedCalendarDayKey) {
      filterBar.classList.remove('hidden');
      const [fy, fm, fd] = selectedCalendarDayKey.split('-');
      document.getElementById('calendarFilterText').textContent = `Filtrando por ${fd}/${fm}/${fy}`;
    } else {
      filterBar.classList.add('hidden');
    }
  }

  function renderProgressSection() {
    const select = document.getElementById('progressExerciseSelect');

    // Count sessions per exercise
    const sessionCounts = new Map();
    for (const w of state.workouts) {
      for (const ex of w.exercises || []) {
        sessionCounts.set(ex.exerciseId, (sessionCounts.get(ex.exerciseId) || 0) + 1);
      }
    }

    const sortedExercises = [...state.exercises].sort((a, b) => {
      const ca = sessionCounts.get(a.id) || 0;
      const cb = sessionCounts.get(b.id) || 0;
      if (cb !== ca) return cb - ca;
      return a.name.localeCompare(b.name, 'es');
    });

    if (!selectedProgressExerciseId || !getExerciseById(selectedProgressExerciseId)) {
      const firstLogged = sortedExercises.find((e) => (sessionCounts.get(e.id) || 0) > 0);
      selectedProgressExerciseId = (firstLogged || sortedExercises[0] || {}).id || '';
    }

    select.innerHTML = sortedExercises
      .map((ex) => {
        const count = sessionCounts.get(ex.id) || 0;
        const suffix = count > 0 ? ` (${count} ${count === 1 ? 'sesión' : 'sesiones'})` : '';
        return `<option value="${escapeHtml(ex.id)}" ${ex.id === selectedProgressExerciseId ? 'selected' : ''}>${escapeHtml(ex.name)}${suffix}</option>`;
      })
      .join('');

    const stats = getExerciseHistoryStats(selectedProgressExerciseId);
    const lastSession = stats.sessions[stats.sessions.length - 1];

    document.getElementById('progressStatsRow').innerHTML = `
      <div class="mini-stat">
        <span class="mini-stat__label">Peso máx.</span>
        <span class="mini-stat__val accent-blue">${stats.bestWeight > 0 ? `${formatNumber(stats.bestWeight)} kg` : '—'}</span>
      </div>
      <div class="mini-stat">
        <span class="mini-stat__label">1RM est.</span>
        <span class="mini-stat__val accent-gold">${stats.best1RM > 0 ? `${formatNumber(stats.best1RM)} kg` : '—'}</span>
      </div>
      <div class="mini-stat">
        <span class="mini-stat__label">Último</span>
        <span class="mini-stat__val">${lastSession ? `${formatNumber(lastSession.maxWeight)} kg` : '—'}</span>
      </div>
    `;

    const chartContainer = document.getElementById('progressChartContainer');
    if (!stats.sessions.length) {
      chartContainer.innerHTML = `<div class="chart-empty">Completa un entrenamiento con este ejercicio para ver la gráfica de evolución.</div>`;
      return;
    }

    const points = stats.sessions.slice(-12);
    const W = 340;
    const H = 160;
    const padL = 38;
    const padR = 14;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const weights = points.map((p) => p.maxWeight);
    let minVal = Math.min(...weights);
    let maxVal = Math.max(...weights);
    if (minVal === maxVal) {
      minVal = Math.max(0, minVal - 5);
      maxVal = maxVal + 5;
    } else {
      const span = maxVal - minVal;
      minVal = Math.max(0, minVal - span * 0.15);
      maxVal = maxVal + span * 0.15;
    }

    const coords = points.map((p, idx) => {
      const x = points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
      const y = padT + plotH - ((p.maxWeight - minVal) / (maxVal - minVal)) * plotH;
      return { x, y, val: p.maxWeight, date: p.date };
    });

    const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPoints =
      coords.length > 1
        ? `${coords[0].x.toFixed(1)},${padT + plotH} ${polylinePoints} ${coords[coords.length - 1].x.toFixed(1)},${padT + plotH}`
        : '';

    const gridLines = [0, 0.5, 1]
      .map((t) => {
        const y = padT + plotH - t * plotH;
        const val = minVal + t * (maxVal - minVal);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#262c37" stroke-dasharray="3 3"/>
          <text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#667085" font-size="10">${Math.round(val)}</text>
        `;
      })
      .join('');

    const dotsHtml = coords
      .map((c, idx) => {
        const showLabel = idx === 0 || idx === coords.length - 1 || coords.length <= 5;
        const dStr = new Date(c.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
        return `
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="#3B82F6" stroke="#000000" stroke-width="2"/>
          ${showLabel ? `<text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#98a2b3" font-size="9.5">${escapeHtml(dStr)}</text>` : ''}
        `;
      })
      .join('');

    chartContainer.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="160" role="img" aria-label="Gráfica de peso máximo">
        <defs>
          <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2f80ed" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#2f80ed" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${areaPoints ? `<polygon points="${areaPoints}" fill="url(#chartAreaGrad)"/>` : ''}
        ${coords.length > 1 ? `<polyline fill="none" stroke="#2f80ed" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}"/>` : ''}
        ${dotsHtml}
      </svg>
    `;
  }

  function renderHistoryList() {
    const list = document.getElementById('historyList');
    const filtered = selectedCalendarDayKey
      ? state.workouts.filter((w) => toDayKey(w.finishedAt) === selectedCalendarDayKey)
      : state.workouts;

    document.getElementById('historyCountLabel').textContent = `${filtered.length} ${filtered.length === 1 ? 'entrenamiento' : 'entrenamientos'}`;

    if (!filtered.length) {
      list.innerHTML = `
        <div class="empty-state">
          <strong>${selectedCalendarDayKey ? 'Sin entrenamientos ese día' : 'Aún no hay sesiones registradas'}</strong>
          ${selectedCalendarDayKey ? 'Pulsa «Ver todos» para mostrar todo tu historial.' : 'Completa una rutina en la pestaña Entrenar para empezar a ver tu progreso.'}
        </div>
      `;
      return;
    }

    list.innerHTML = filtered
      .map((w) => {
        const exRows = (w.exercises || [])
          .slice(0, 4)
          .map((ex) => {
            const exInfo = getExerciseById(ex.exerciseId) || { name: ex.name, muscle: 'General' };
            const bestSet = ex.sets.reduce(
              (best, s) => (Number(s.kg) * Number(s.reps) > Number(best.kg) * Number(best.reps) ? s : best),
              ex.sets[0] || { kg: 0, reps: 0 }
            );
            return `
              <div class="history-card__ex-row">
                <span class="history-card__exercise-name">${exerciseThumb(exInfo)}<span>${ex.sets.length} × ${escapeHtml(ex.name)}</span></span>
                <span>Mejor: ${formatNumber(bestSet.kg)} kg × ${bestSet.reps}</span>
              </div>
            `;
          })
          .join('');

        return `
          <article class="history-card" data-history-id="${escapeHtml(w.id)}">
            <div class="history-card__top">
              <div>
                <h4 class="history-card__title">${escapeHtml(w.name)}</h4>
                <div class="history-card__date">${escapeHtml(formatDateTime(w.finishedAt))}</div>
              </div>
              ${w.prsCount > 0 ? `<span class="badge badge-gold"><svg class="ui-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 3 4 5 4-5M8 3H5l2 7h5l-4-7Zm8 0h3l-2 7h-5l4-7Z"/><circle cx="12" cy="15" r="5"/><path d="m10.5 15 1 1 2-2"/></svg> ${w.prsCount} PR</span>` : ''}
            </div>

            <div class="history-card__metrics">
              <span><svg class="ui-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> <strong>${formatDurationHuman(w.durationSec)}</strong></span>
              <span><svg class="ui-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8v8m-3-6v4m18-6v8m3-6v4M6 12h12"/></svg> <strong>${formatNumber(w.totalVolume)} kg</strong></span>
              <span><svg class="ui-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg> <strong>${w.totalSets} series</strong></span>
            </div>

            <div class="history-card__exercises">
              ${exRows}
              ${w.exercises.length > 4 ? `<span style="font-size:12px;color:var(--text-muted)">+ ${w.exercises.length - 4} ejercicios más</span>` : ''}
            </div>

            <div style="display:flex;gap:8px;padding-top:4px">
              <button type="button" class="btn btn-secondary btn-xs" style="flex:1" data-hist-act="detail" data-id="${escapeHtml(w.id)}">Ver detalle</button>
              <button type="button" class="btn btn-ghost-danger btn-xs" data-hist-act="delete" data-id="${escapeHtml(w.id)}">Eliminar</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function openWorkoutDetailModal(workoutId) {
    const w = state.workouts.find((item) => item.id === workoutId);
    if (!w) return;

    const exBlocks = w.exercises
      .map((ex) => {
        const setsList = ex.sets
          .map(
            (s, i) => `
              <div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-bottom:1px solid var(--border)">
                <span style="color:var(--text-secondary)">Serie ${i + 1}</span>
                <span style="font-weight:700">${formatNumber(s.kg)} kg × ${s.reps} reps ${(s.isWeightPR || s.is1RMPR) ? ' · Récord' : ''}</span>
              </div>
            `
          )
          .join('');
        return `
          <div class="card" style="padding:12px;background:var(--bg)">
            <div class="history-detail-exercise-title">${exerciseThumb(getExerciseById(ex.exerciseId) || { name: ex.name, muscle: 'General' })}<span>${escapeHtml(ex.name)}</span></div>
            ${setsList}
          </div>
        `;
      })
      .join('');

    openModal({
      title: w.name,
      bodyHtml: `
        <div class="section-subtitle">${escapeHtml(formatDateTime(w.finishedAt))}</div>
        <div class="mini-stats-row" style="margin-top:4px">
          <div class="mini-stat"><span class="mini-stat__label">Duración</span><span class="mini-stat__val">${formatDurationHuman(w.durationSec)}</span></div>
          <div class="mini-stat"><span class="mini-stat__label">Volumen</span><span class="mini-stat__val">${formatNumber(w.totalVolume)} kg</span></div>
          <div class="mini-stat"><span class="mini-stat__label">Series</span><span class="mini-stat__val">${w.totalSets}</span></div>
        </div>
        <div class="card-stack" style="gap:10px">${exBlocks}</div>
      `,
      footerHtml: `<button id="detailCloseBtn" class="btn btn-primary btn-block" type="button">Cerrar</button>`,
      onMount: () => {
        document.getElementById('detailCloseBtn').onclick = closeModal;
      }
    });
  }

  // ---------- TAB 3: EXERCISES LIBRARY ----------
  function renderExercisesTab() {
    const pillsEl = document.getElementById('muscleFilterPills');
    const groups = MUSCLE_FILTERS;
    pillsEl.innerHTML = groups
      .map(
        (g) => `<button type="button" class="filter-pill ${selectedMuscleFilter === g ? 'active' : ''}" data-muscle="${escapeHtml(g)}" role="tab">${escapeHtml(g)}</button>`
      )
      .join('');

    const q = exerciseSearchQuery.trim().toLowerCase();
    document.getElementById('clearExerciseSearchBtn').classList.toggle('hidden', !q);

    const filtered = state.exercises.filter((ex) => {
      const matchMuscle = exerciseMatchesMuscleFilter(ex, selectedMuscleFilter);
      const matchQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle.toLowerCase().includes(q) ||
        (ex.equipment || '').toLowerCase().includes(q);
      return matchMuscle && matchQuery;
    });

    document.getElementById('exercisesCountLabel').textContent = `${filtered.length} ${filtered.length === 1 ? 'ejercicio' : 'ejercicios'}`;

    const listEl = document.getElementById('exercisesList');
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state"><strong>Sin resultados</strong>Prueba con otro término o crea un ejercicio personalizado.</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((ex) => {
        const stats = getExerciseHistoryStats(ex.id);
        return `
          <article class="exercise-card" data-ex-id="${escapeHtml(ex.id)}">
            ${exerciseThumb(ex)}
            <div class="exercise-card__main">
              <h4 class="exercise-card__name" data-guide="${escapeHtml(ex.id)}" role="button" tabindex="0">
                <span>${escapeHtml(ex.name)}</span>
                ${ex.custom ? '<span class="badge badge-blue">Personalizado</span>' : ''}
              </h4>
              <div class="exercise-card__meta">
                <span>${escapeHtml(ex.muscle)}</span>
                <span>·</span>
                <span>${escapeHtml(ex.equipment || 'Libre')}</span>
                ${stats.bestWeight > 0 ? `<span>·</span><span style="color:var(--green)">PR ${formatNumber(stats.bestWeight)} kg</span>` : ''}
              </div>
            </div>
            <button type="button" class="icon-btn" data-ex-detail="${escapeHtml(ex.id)}" aria-label="Ver detalles de ${escapeHtml(ex.name)}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </article>
        `;
      })
      .join('');
  }

  function openCreateExerciseModal() {
    const muscleOptions = DEFAULTS.MUSCLE_GROUPS.map(
      (g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`
    ).join('');
    const equipOptions = EQUIPMENT_OPTIONS.map(
      (eq) => `<option value="${escapeHtml(eq)}">${escapeHtml(eq)}</option>`
    ).join('');

    openModal({
      title: 'Nuevo ejercicio',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="newExName">Nombre del ejercicio</label>
          <input id="newExName" class="input-field" type="text" placeholder="Ej. Press inclinado en Multipower">
        </div>
        <div class="form-group">
          <label class="form-label" for="newExMuscle">Grupo muscular</label>
          <select id="newExMuscle" class="input-field select-field">${muscleOptions}</select>
        </div>
        <div class="form-group">
          <label class="form-label" for="newExEquip">Equipamiento</label>
          <select id="newExEquip" class="input-field select-field">${equipOptions}</select>
        </div>
      `,
      footerHtml: `
        <button id="cancelNewExBtn" class="btn btn-secondary" style="flex:1" type="button">Cancelar</button>
        <button id="saveNewExBtn" class="btn btn-primary" style="flex:1.4" type="button">Guardar ejercicio</button>
      `,
      onMount: () => {
        const nameInput = document.getElementById('newExName');
        nameInput.focus();
        document.getElementById('cancelNewExBtn').onclick = closeModal;
        document.getElementById('saveNewExBtn').onclick = () => {
          const name = nameInput.value.trim();
          const muscle = document.getElementById('newExMuscle').value;
          const equipment = document.getElementById('newExEquip').value;
          if (!name) {
            showToast('Escribe el nombre del ejercicio');
            nameInput.focus();
            return;
          }
          state.exercises.unshift({
            id: uid('ex-custom'),
            name,
            muscle,
            equipment,
            custom: true
          });
          saveState();
          closeModal();
          renderExercisesTab();
          showToast('Ejercicio añadido a tu biblioteca', 'success');
        };
      }
    });
  }

  function showExerciseGuide(id) {
    const ex = getExerciseById(id);
    if (!ex) return;

    const nameAndMuscle = `${ex.name} ${ex.muscle}`.toLowerCase();
    const isLower = /sentadilla|prensa|zancada|gemelo|curl femoral|peso muerto|hip thrust|glúteo|isquio|cuádriceps/.test(nameAndMuscle);
    const isPull = /remo|jalón|jalon|dominada|curl|face pull|pullover/.test(nameAndMuscle);
    const movementCue = isLower
      ? 'Mantén el pie firme y la columna neutra. Desciende hasta un rango cómodo y vuelve empujando el suelo.'
      : isPull
        ? 'Alarga los brazos sin perder tensión y lleva los codos hacia el torso, sin balancear el cuerpo.'
        : 'Estabiliza el tronco, baja con control y vuelve a la posición inicial sin rebotes.';
    const stats = getExerciseHistoryStats(ex.id);
    const trend = stats.sessions.slice(-8).map((session) => Number(session.maxWeight) || 0);
    const chartMax = Math.max(1, ...trend);
    const chartPoints = trend.map((value, index) => {
      const x = trend.length < 2 ? 50 : 8 + (index / (trend.length - 1)) * 84;
      const y = 52 - (value / chartMax) * 40;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const chartMarkup = trend.length
      ? `<div class="exercise-progress-chart"><svg viewBox="0 0 100 60" role="img" aria-label="Evolución del peso máximo"><defs><linearGradient id="exerciseTrendFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3B82F6" stop-opacity=".32"/><stop offset="1" stop-color="#3B82F6" stop-opacity="0"/></linearGradient></defs><polygon points="${chartPoints} 92,58 8,58" fill="url(#exerciseTrendFill)"/><polyline points="${chartPoints}" fill="none" stroke="#3B82F6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${trend.map((value,index)=>{const x=trend.length<2?50:8+(index/(trend.length-1))*84;const y=52-(value/chartMax)*40;return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="#60A5FA"/>`;}).join('')}</svg><div class="exercise-progress-caption"><span>${trend.length} sesiones</span><strong>${formatNumber(stats.bestWeight)} kg máx.</strong></div></div>`
      : '<div class="exercise-progress-empty">Completa una sesión con este ejercicio para ver aquí tu evolución y récords.</div>';
    const recentRows = stats.sessions.slice(-5).reverse().map((session) => `<div class="exercise-progress-row"><span>${escapeHtml(formatDateShort(session.date))}</span><strong>${formatNumber(session.maxWeight)} kg · ${session.sets.length} series</strong></div>`).join('');

    openModal({
      title: ex.name,
      bodyHtml: `
        <div class="exercise-anatomy-hero">
          <div class="exercise-anatomy-panel"><span>Frontal</span>${exerciseAnatomySvg(ex, 'front')}</div>
          <div class="exercise-anatomy-panel"><span>Posterior</span>${exerciseAnatomySvg(ex, 'back')}</div>
        </div>
        <div class="muscle-map-legend"><span><i class="muscle-map-legend__primary"></i>Principal</span><span><i class="muscle-map-legend__secondary"></i>Secundario</span></div>
        <div class="exercise-detail-tags"><span class="badge badge-blue">${escapeHtml(ex.muscle)}</span><span class="badge">${escapeHtml(ex.equipment || 'Libre')}</span>${ex.custom ? '<span class="badge badge-green">Personalizado</span>' : ''}</div>
        <div class="exercise-guide-tabs" role="tablist" aria-label="Detalle del ejercicio">
          <button type="button" class="exercise-guide-tab is-active" data-guide-tab="technique" role="tab" aria-selected="true">Técnica</button>
          <button type="button" class="exercise-guide-tab" data-guide-tab="progress" role="tab" aria-selected="false">Progreso y PR</button>
        </div>
        <section class="exercise-guide-pane" data-guide-pane="technique">
          <h4 class="form-label">Cómo hacerlo</h4>
          <div class="guide-steps">
            <div class="guide-step"><strong>Posición inicial:</strong> apoya los pies con estabilidad, prepara el agarre y fija el abdomen antes de mover la carga.</div>
            <div class="guide-step"><strong>Ejecución:</strong> ${movementCue}</div>
            <div class="guide-step"><strong>Respiración:</strong> inspira durante la bajada o extensión controlada y exhala al superar el esfuerzo.</div>
          </div>
          <div class="injury-alert"><strong>Prevención y errores comunes</strong><ul><li>Evita arquear o redondear la zona lumbar; conserva una postura estable.</li><li>No rebotes ni fuerces el bloqueo articular al final del recorrido.</li><li>Usa un agarre cómodo y una carga que te permita controlar cada repetición.</li><li>Calienta con movilidad y series progresivas; detente si aparece dolor agudo.</li></ul></div>
        </section>
        <section class="exercise-guide-pane hidden" data-guide-pane="progress">
          <div class="exercise-progress-metrics">
            <article><span>Récord de peso</span><strong>${stats.bestWeight ? `${formatNumber(stats.bestWeight)} kg` : '—'}</strong></article>
            <article><span>1RM estimado</span><strong>${stats.best1RM ? `${formatNumber(stats.best1RM)} kg` : '—'}</strong></article>
            <article><span>Series registradas</span><strong>${stats.totalSets}</strong></article>
          </div>
          ${chartMarkup}
          ${recentRows ? `<div class="exercise-progress-history"><h4 class="form-label">Sesiones recientes</h4>${recentRows}</div>` : ''}
        </section>
      `,
      footerHtml: '<button class="btn btn-primary btn-block" id="guideClose">Listo</button>',
      onMount: () => {
        document.getElementById('guideClose').onclick = closeModal;
        document.querySelectorAll('[data-guide-tab]').forEach((tab) => tab.addEventListener('click', () => {
          const target = tab.dataset.guideTab;
          document.querySelectorAll('[data-guide-tab]').forEach((item) => {
            const active = item === tab;
            item.classList.toggle('is-active', active);
            item.setAttribute('aria-selected', String(active));
          });
          document.querySelectorAll('[data-guide-pane]').forEach((pane) => pane.classList.toggle('hidden', pane.dataset.guidePane !== target));
        }));
      }
    });
  }
  function openPlateCalculator(btn) {
    const ex=state.activeWorkout.exercises[Number(btn.dataset.exIdx)], set=ex&&ex.sets[Number(btn.dataset.setIdx)];
    openModal({title:'Calculadora de discos',bodyHtml:`<label class="form-label" for="plateTarget">Peso total (kg)</label><input id="plateTarget" class="input-field" type="number" min="20" step="0.5" value="${Math.max(20,Number(set&&set.kg)||20)}"><div id="plateOutput"></div>`,footerHtml:'<button class="btn btn-primary btn-block" id="plateClose">Cerrar</button>',onMount:()=>{const render=()=>{const target=Number(document.getElementById('plateTarget').value)||20;let rest=Math.max(0,(target-20)/2);const parts=[];[25,20,15,10,5,2.5,1.25].forEach(p=>{const c=Math.floor((rest+1e-6)/p);if(c){parts.push(`${c} × ${p} kg`);rest-=c*p;}});document.getElementById('plateOutput').innerHTML=`<div class="plate-result"><strong>${target} kg total</strong><span>${parts.join(' · ')||'Sin discos'}${rest>.01?` · faltan ${rest} kg`:''}</span></div>`;};document.getElementById('plateTarget').oninput=render;render();document.getElementById('plateClose').onclick=closeModal;}});
  }
  function openExerciseDetailModal(exerciseId) {
    const ex = getExerciseById(exerciseId);
    if (!ex) return;
    const stats = getExerciseHistoryStats(ex.id);
    const recentHtml = stats.sessions.length
      ? stats.sessions
          .slice(-5)
          .reverse()
          .map(
            (s) => `
              <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">
                <span style="color:var(--text-secondary)">${escapeHtml(formatDateShort(s.date))}</span>
                <span style="font-weight:600">${s.sets.length} series · Máx ${formatNumber(s.maxWeight)} kg</span>
              </div>
            `
          )
          .join('')
      : `<div class="empty-state" style="padding:16px">Aún no has registrado este ejercicio.</div>`;

    openModal({
      title: ex.name,
      bodyHtml: `
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <span class="badge badge-blue">${escapeHtml(ex.muscle)}</span>
          <span class="badge">${escapeHtml(ex.equipment || 'Libre')}</span>
          ${ex.custom ? '<span class="badge badge-green">Personalizado</span>' : ''}
        </div>
        <div class="mini-stats-row">
          <div class="mini-stat"><span class="mini-stat__label">Peso máx.</span><span class="mini-stat__val accent-blue">${stats.bestWeight > 0 ? `${formatNumber(stats.bestWeight)} kg` : '—'}</span></div>
          <div class="mini-stat"><span class="mini-stat__label">1RM est.</span><span class="mini-stat__val accent-gold">${stats.best1RM > 0 ? `${formatNumber(stats.best1RM)} kg` : '—'}</span></div>
          <div class="mini-stat"><span class="mini-stat__label">Total series</span><span class="mini-stat__val">${stats.totalSets}</span></div>
        </div>
        <div>
          <h4 class="form-label" style="margin:0 0 6px">Últimas sesiones</h4>
          ${recentHtml}
        </div>
      `,
      footerHtml: ex.custom
        ? `
          <button id="exDeleteBtn" class="btn btn-ghost-danger" style="flex:1" type="button">Eliminar</button>
          <button id="exCloseBtn" class="btn btn-primary" style="flex:1.4" type="button">Cerrar</button>
        `
        : `<button id="exCloseBtn" class="btn btn-primary btn-block" type="button">Cerrar</button>`,
      onMount: () => {
        document.getElementById('exCloseBtn').onclick = closeModal;
        const delBtn = document.getElementById('exDeleteBtn');
        if (delBtn) {
          delBtn.onclick = () => {
            confirmAction({
              title: 'Eliminar ejercicio',
              message: `¿Eliminar "${ex.name}" de tu biblioteca?`,
              confirmText: 'Eliminar',
              danger: true,
              onConfirm: () => {
                state.exercises = state.exercises.filter((item) => item.id !== ex.id);
                saveState();
                renderExercisesTab();
                showToast('Ejercicio eliminado');
              }
            });
          };
        }
      }
    });
  }

  // ---------- TAB 4: PROFILE & BACKUP ----------
  function activeProfile() {
    return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || null;
  }

  function renderPersonalProfilePanels() {
    const host = document.getElementById('profileManagerPanel');
    const metrics = document.getElementById('personalMetricsPanel');
    const weight = document.getElementById('bodyWeightPanel');
    if (!host || !metrics || !weight) return;
    const p = activeProfile();
    const heroAvatar=document.querySelector('.profile-avatar');const heroName=document.querySelector('.profile-hero h2');
    if(heroAvatar)heroAvatar.innerHTML=p?.photo?`<img src="${p.photo}" alt="Avatar">`:escapeHtml(p?.avatar||'PG');
    if(heroName)heroName.textContent=p?.name?`Atleta ${p.name}`:'Bienvenido a Pupi Gym';
    const selectOptions = (items, value) => items.map(([v, label]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${label}</option>`).join('');
    const avatars = ['🏋️', '🏃', '💪', '🦾', '🔥', '⚡', '🐺', '🦊'];
    const chosenAvatar=p?.avatar||(p?'🏋️':pendingAvatar), chosenPhoto=p?.photo||(p?'':pendingPhoto);
    host.innerHTML = `<div class="profile-panel-head"><div><h3 class="card-title">${p ? 'Perfil personal' : 'Bienvenido a Pupi Gym'}</h3><p class="card-desc">${p ? 'Tus datos se guardan en este dispositivo.' : 'Completa tus datos para adaptar el plan y las métricas.'}</p></div><div class="profile-switcher">${state.profiles.length > 1 ? `<select id="profileSwitcher" class="input-field" aria-label="Cambiar perfil">${state.profiles.map(x => `<option value="${escapeHtml(x.id)}" ${x.id === p?.id ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}</select>` : ''}<button id="addAthleteBtn" class="btn btn-secondary btn-sm" type="button">＋ Perfil</button></div></div>
      <form id="athleteForm" class="athlete-form"><div class="avatar-choice-row"><div class="avatar-preview">${chosenPhoto ? `<img src="${chosenPhoto}" alt="Avatar">` : escapeHtml(chosenAvatar)}</div><div class="avatar-options">${avatars.map(a => `<button class="avatar-option ${a === chosenAvatar ? 'active' : ''}" type="button" data-avatar="${a}">${a}</button>`).join('')}<label class="btn btn-secondary btn-xs upload-avatar">Subir foto<input id="avatarPhotoInput" type="file" accept="image/*" hidden></label></div></div>
      <div class="profile-fields"><label>Nombre<input class="input-field" name="name" required maxlength="40" value="${escapeHtml(p?.name || '')}" placeholder="Tu nombre"></label><label>Sexo<select class="input-field" name="sex">${selectOptions([['female','Mujer'],['male','Hombre'],['other','Otro']],p?.sex||'other')}</select></label><label>Edad<input class="input-field" name="age" type="number" min="14" max="100" value="${p?.age||''}" required></label><label>Altura (cm)<input class="input-field" name="heightCm" type="number" min="120" max="230" value="${p?.heightCm||''}" required></label><label>Peso actual (kg)<input class="input-field" name="weightKg" type="number" min="30" max="300" step="0.1" value="${p?.weightKg||''}" required></label><label>Experiencia<select class="input-field" name="experience">${selectOptions([['beginner','Principiante'],['intermediate','Intermedio'],['advanced','Avanzado']],p?.experience||'beginner')}</select></label><label>Objetivo<select class="input-field" name="goal">${selectOptions([['hypertrophy','Hipertrofia / Ganar músculo'],['cut','Definición / Perder grasa'],['strength','Fuerza máxima'],['health','Salud y movilidad']],p?.goal||'hypertrophy')}</select></label><label>Días por semana<select class="input-field" name="days">${[3,4,5,6].map(n=>`<option value="${n}" ${Number(p?.days||4)===n?'selected':''}>${n} días</option>`).join('')}</select></label></div><fieldset class="injury-fieldset profile-injury-fieldset"><legend class="form-label">Zonas sensibles o lesiones previas</legend><div class="injury-choice-grid">${[['none','Ninguna'],['shoulder','Hombro'],['lumbar','Espalda baja / lumbar'],['knee','Rodilla'],['wrist-elbow','Muñeca / codo'],['neck','Cuello']].map(([value,label])=>`<label class="injury-choice"><input type="checkbox" name="injuries" value="${value}" ${(value==='none' ? !(p?.injuries||[]).length : (p?.injuries||[]).includes(value))?'checked':''}><span>${label}</span></label>`).join('')}</div><small>Usamos esta información para mostrar avisos y alternativas al crear rutinas.</small></fieldset><button class="btn btn-primary btn-block" type="submit">${p?'Guardar perfil':'Crear perfil y continuar'}</button></form>`;
    if (!p || !p.weightKg || !p.heightCm || !p.age) metrics.innerHTML = '<h3 class="card-title">Métricas personales</h3><p class="card-desc">Completa altura, peso y edad para ver indicadores orientativos.</p>';
    else {
      const bmi = Number(p.weightKg) / (Number(p.heightCm) / 100) ** 2;
      const bmr = 10 * Number(p.weightKg) + 6.25 * Number(p.heightCm) - 5 * Number(p.age) + (p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78);
      const activity = {3:1.38,4:1.48,5:1.58,6:1.68}[p.days] || 1.48;
      const calories = Math.round(bmr * activity + ({hypertrophy:200,cut:-350,strength:100,health:0}[p.goal] || 0));
      const protein = Math.round(Number(p.weightKg) * ({hypertrophy:2,cut:2.1,strength:1.8,health:1.6}[p.goal] || 1.8));
      metrics.innerHTML = `<h3 class="card-title">Métricas personales <small>Orientativas</small></h3><div class="metric-grid"><div class="metric-tile"><span>IMC</span><strong>${bmi.toFixed(1)}</strong><div class="bmi-track"><i style="left:${Math.max(0,Math.min(100,(bmi-15)*4))}%"></i></div><small>No es un diagnóstico</small></div><div class="metric-tile"><span>Metabolismo basal</span><strong>${Math.round(bmr)} <small>kcal</small></strong></div><div class="metric-tile"><span>Calorías diarias</span><strong>${calories} <small>kcal</small></strong></div><div class="metric-tile"><span>Proteína diaria</span><strong>${protein} <small>g</small></strong></div></div>`;
    }
    const entries = state.weightEntries.filter(e=>e.profileId===(p?.id||'')).sort((a,b)=>a.date.localeCompare(b.date)).slice(-30);
    const values=entries.map(e=>Number(e.kg)); const lo=Math.min(...values,0), hi=Math.max(...values,1);
    const line=values.map((v,i)=>`${i?'L':'M'} ${10+i*280/Math.max(1,values.length-1)} ${88-(v-lo)/(hi-lo||1)*65}`).join(' ');
    weight.innerHTML=`<h3 class="card-title">Seguimiento de peso</h3><form id="weightEntryForm" class="weight-entry-form"><input name="kg" class="input-field" type="number" min="30" max="300" step="0.1" value="${p?.weightKg||''}" placeholder="kg" required><input name="date" class="input-field" type="date" value="${toDayKey(new Date())}" required><button class="btn btn-primary btn-sm">Registrar</button></form>${entries.length>1?`<div class="weight-chart"><svg viewBox="0 0 300 100"><defs><linearGradient id="weightFill"><stop stop-color="#3B82F6" stop-opacity=".35"/><stop offset="1" stop-color="#3B82F6" stop-opacity="0"/></linearGradient></defs><path d="${line} L290 100 L10 100Z" fill="url(#weightFill)"/><path d="${line}" fill="none" stroke="#60a5fa" stroke-width="3"/></svg><p>${entries[0].kg} kg → ${entries.at(-1).kg} kg</p></div>`:'<p class="card-desc">Registra dos pesajes para ver la gráfica.</p>'}`;
  }

  function persistAthlete(form) {
    const f=new FormData(form), old=activeProfile()||{};
    const selected = f.getAll('injuries').map(String);
    const p={...old,id:old.id||uid('athlete'),name:String(f.get('name')).trim(),sex:f.get('sex'),age:Number(f.get('age')),heightCm:Number(f.get('heightCm')),weightKg:Number(f.get('weightKg')),experience:f.get('experience'),goal:f.get('goal'),days:Number(f.get('days')),injuries:selected.includes('none')?[]:selected.filter((area)=>SENSITIVE_AREAS.includes(area)),avatar:old.avatar||(old.id?'🏋️':pendingAvatar),photo:old.photo||(old.id?'':pendingPhoto)};
    if(!state.profiles.some(x=>x.id===p.id))state.profiles.push(p);else state.profiles=state.profiles.map(x=>x.id===p.id?p:x);
    state.activeProfileId=p.id;state.weightEntries.push({profileId:p.id,date:toDayKey(new Date()),kg:p.weightKg});saveState();hideOnboarding();renderProfileTab();showToast('Perfil guardado','success');
  }

  function generatePersonalPlan() {
    const p=activeProfile();if(!p){switchTab('profile');showToast('Completa tu perfil para crear un plan');return;}
    const days=Number(p.days)||4,goal=p.goal||'hypertrophy',level={beginner:.22,intermediate:.34,advanced:.46}[p.experience]||.22;
    const split=days===3?'Full Body':days===4?'Torso-Pierna':days===5?'Upper / Lower · 5 días':'Push · Pull · Legs';
    const groups=days===3?[['Pecho','Espalda','Cuádriceps','Isquios','Hombros','Core'],['Espalda','Pecho','Glúteos','Cuádriceps','Bíceps','Core'],['Cuádriceps','Pecho','Espalda','Isquios','Tríceps','Gemelos']]:days===4?[['Pecho','Espalda','Hombros','Bíceps','Tríceps'],['Cuádriceps','Isquios','Glúteos','Gemelos'],['Pecho','Espalda','Hombros','Bíceps'],['Cuádriceps','Isquios','Glúteos','Core']]:days===5?[['Pecho','Espalda','Hombros','Bíceps','Tríceps'],['Cuádriceps','Isquios','Glúteos','Gemelos','Core'],['Pecho','Hombros','Tríceps'],['Espalda','Bíceps'],['Cuádriceps','Isquios','Glúteos','Gemelos']]:Array.from({length:days},(_,i)=>i%3===0?['Pecho','Hombros','Tríceps']:i%3===1?['Espalda','Bíceps']:['Cuádriceps','Isquios','Glúteos','Gemelos','Core']);
    const names=days===3?['Full Body A','Full Body B','Full Body C']:days===4?['Torso A','Pierna A','Torso B','Pierna B']:days===5?['Upper A','Lower A','Push','Pull','Legs']:['Push A','Pull A','Legs A','Push B','Pull B','Legs B'];
    const routines=groups.map((muscles,d)=>{const chosen=[];muscles.forEach(m=>{const list=state.exercises.filter(x=>x.muscle===m);if(list.length){let ex=list[(d*2+chosen.length)%list.length];if(Number(p.heightCm)>185&&m==='Cuádriceps')ex=state.exercises.find(x=>x.id==='ex-plus-39')||ex;if(!chosen.some(y=>y.exerciseId===ex.id))chosen.push(ex);}});const items=chosen.slice(0,6).map((ex,i)=>{const compound=/press-banca|sentadilla|peso-muerto|remo-barra|prensa|ex-plus-39/.test(ex.id);const kg=Math.max(0,Math.round(Number(p.weightKg)*level*(compound?1.1:.55)/2.5)*2.5);return{exerciseId:ex.id,sets:i===0?4:3,reps:goal==='strength'?'4-6':goal==='cut'?'10-15':'8-12',restSec:goal==='strength'?150:goal==='cut'?75:90,suggestedKg:kg,note:`Carga inicial conservadora por nivel ${p.experience}. Ajusta para mantener 2–3 repeticiones en reserva.`};});return{id:uid('rt-plan'),name:names[d],notes:`Por disponer ${days} días se recomienda ${split}. Objetivo: ${goal}. ${goal==='strength'?'4–6 reps y 150 s':goal==='cut'?'10–15 reps y 75 s':'8–12 reps y 90 s'}. ${Number(p.heightCm)>185?'Por tu estatura se proponen variantes más estables como hack squat y un rango de movimiento cómodo para tus palancas.':''} Kilos iniciales orientativos; prioriza técnica.`,exercises:items};});
    state.routines.push(...routines);saveState();renderRoutines();switchTab('train');showToast(`Plan ${split} creado`,'success');
  }

  // ---------- TAB 4: PROFILE & BACKUP ----------
  function renderProfileTab() {
    const totalWorkouts = state.workouts.length;
    const totalVolume = state.workouts.reduce((sum, w) => sum + (Number(w.totalVolume) || 0), 0);
    const totalDuration = state.workouts.reduce((sum, w) => sum + (Number(w.durationSec) || 0), 0);
    const totalPRs = state.workouts.reduce((sum, w) => sum + (Number(w.prsCount) || 0), 0);

    const volumeLabel =
      totalVolume >= 10000
        ? `${formatNumber(totalVolume / 1000)} t`
        : `${formatNumber(totalVolume)} kg`;

    renderPersonalProfilePanels();
    document.getElementById('profileStatsGrid').innerHTML = `
      <div class="stat-box">
        <span class="stat-box__label">Entrenamientos</span>
        <span class="stat-box__value accent-blue">${totalWorkouts}</span>
      </div>
      <div class="stat-box">
        <span class="stat-box__label">Volumen acumulado</span>
        <span class="stat-box__value">${volumeLabel}</span>
      </div>
      <div class="stat-box">
        <span class="stat-box__label">Tiempo total</span>
        <span class="stat-box__value">${formatDurationHuman(totalDuration)}</span>
      </div>
      <div class="stat-box">
        <span class="stat-box__label">Récords logrados</span>
        <span class="stat-box__value accent-gold">${totalPRs}</span>
      </div>
    `;

    document.querySelectorAll('#defaultRestPresets .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.rest) === Number(state.settings.defaultRestSec));
    });

    document.getElementById('settingSoundToggle').checked = Boolean(state.settings.soundEnabled);
    document.getElementById('settingVibrateToggle').checked = Boolean(state.settings.vibrateEnabled);

    const backupMeta = document.getElementById('backupMetaText');
    backupMeta.textContent = state.lastBackupAt
      ? `Última exportación: ${formatDateTime(state.lastBackupAt)}`
      : 'Aún no has exportado ninguna copia en este dispositivo.';
  }

  function exportBackupJson() {
    const payload = {
      app: 'Pupi Gym',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        exercises: state.exercises,
        routines: state.routines,
        workouts: state.workouts,
        settings: state.settings,
        profiles: state.profiles,
        activeProfileId: state.activeProfileId,
        weightEntries: state.weightEntries
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pupi-gym-backup-${toDayKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    state.lastBackupAt = payload.exportedAt;
    saveState();
    renderProfileTab();
    showToast('Copia de seguridad descargada (.json)', 'success');
  }

  function handleImportBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const data = parsed.data || parsed;
        if (!Array.isArray(data.exercises) || !Array.isArray(data.routines) || !Array.isArray(data.workouts)) {
          showToast('El archivo JSON no tiene un formato válido de Pupi Gym');
          return;
        }
        confirmAction({
          title: 'Importar copia de seguridad',
          message: `Se restaurarán ${data.routines.length} rutinas, ${data.workouts.length} entrenamientos y ${data.exercises.length} ejercicios. Esto reemplazará los datos actuales.`,
          confirmText: 'Restaurar datos',
          danger: false,
          onConfirm: () => {
            state.exercises = data.exercises.map(({ videoId: _legacyVideoId, ...exercise }) => exercise);
            state.routines = data.routines.filter((routine) => !SAMPLE_ROUTINE_IDS.has(routine?.id));
            state.workouts = data.workouts;
            state.profiles = Array.isArray(data.profiles) ? data.profiles : state.profiles;
            state.activeProfileId = data.activeProfileId || state.profiles[0]?.id || null;
            state.weightEntries = Array.isArray(data.weightEntries) ? data.weightEntries : state.weightEntries;
            if (data.settings) {
              state.settings = Object.assign({}, state.settings, data.settings);
            }
            saveState();
            renderRoutines();
            renderHistoryTab();
            renderExercisesTab();
            renderProfileTab();
            showToast('Copia de seguridad importada con éxito', 'success');
          }
        });
      } catch (err) {
        console.error(err);
        showToast('No se pudo leer el archivo JSON');
      }
    };
    reader.readAsText(file);
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const modalBody = document.getElementById('modalBody');
      const modalFooter = document.getElementById('modalFooter');
      for (const root of [modalBody, modalFooter]) {
        if (root?.contains(target) && typeof root.__documentClickHandler === 'function') {
          root.__documentClickHandler(e);
          break;
        }
      }
      const backdrop = document.getElementById('modalBackdrop');
      if (target.closest('[data-app-action="close-modal"]') || target === backdrop) {
        if (!backdrop.classList.contains('hidden')) closeModal();
        return;
      }
      if (target.closest('[data-modal-dismiss]')) {
        if (!backdrop.classList.contains('hidden')) closeModal();
        return;
      }
      if (target.closest('[data-app-action="discard-workout"]')) {
        confirmAction({
          title: 'Descartar entrenamiento',
          message: 'Se perderán todas las series registradas en esta sesión.',
          confirmText: 'Descartar', danger: true, onConfirm: discardActiveWorkout
        });
        return;
      }
      const routinesList = document.getElementById('routinesList');
      const routineButton = target.closest('#routinesList [data-action]');
      if (routineButton && routinesList.contains(routineButton)) {
        const id = routineButton.dataset.id;
        if (routineButton.dataset.action === 'start-routine') {
          const routine = state.routines.find((item) => item.id === id);
          if (routine) startWorkoutFromRoutine(routine);
        } else if (routineButton.dataset.action === 'edit-routine') openRoutineEditorModal(id);
        else if (routineButton.dataset.action === 'duplicate-routine') duplicateRoutine(id);
        else if (routineButton.dataset.action === 'delete-routine') deleteRoutine(id);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const backdrop = document.getElementById('modalBackdrop');
      if (backdrop && !backdrop.classList.contains('hidden')) {
        closeModal();
      } else if (state.activeWorkout && !document.getElementById('activeWorkoutOverlay').classList.contains('hidden')) {
        minimizeActiveWorkout();
      }
    });

    document.getElementById('generatePlanTrainBtn').addEventListener('click', generatePersonalPlan);
    document.getElementById('generatePlanProfileBtn').addEventListener('click', generatePersonalPlan);
    document.getElementById('onboardingProfileForm').addEventListener('submit', (e) => {
      e.preventDefault();
      createInitialProfile(e.currentTarget);
    });
    document.addEventListener('change', (e) => {
      const checkbox = e.target instanceof Element ? e.target.closest('input[name="injuries"]') : null;
      if (!checkbox) return;
      const form = checkbox.closest('form');
      const checks = [...form.querySelectorAll('input[name="injuries"]')];
      if (checkbox.value === 'none' && checkbox.checked) checks.filter((item) => item !== checkbox).forEach((item) => { item.checked = false; });
      else if (checkbox.value !== 'none' && checkbox.checked) checks.find((item) => item.value === 'none').checked = false;
      if (!checks.some((item) => item.checked)) checks.find((item) => item.value === 'none').checked = true;
    });
    // Bottom Navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Train Tab
    document.getElementById('startEmptyWorkoutBtn').addEventListener('click', () => startWorkoutFromRoutine(null));
    document.getElementById('newRoutineBtn').addEventListener('click', () => openRoutineEditorModal(null));
    // Minimized workout bar
    document.getElementById('resumeWorkoutBarBtn').addEventListener('click', showActiveWorkoutOverlay);

    // Active Workout Overlay
    document.getElementById('minimizeWorkoutBtn').addEventListener('click', minimizeActiveWorkout);
    document.getElementById('finishWorkoutBtn').addEventListener('click', finishActiveWorkout);
    document.getElementById('toggleWorkoutPause').addEventListener('click', () => { const w=state.activeWorkout; if(!w)return; if(w.pausedAt){w.pausedDurationMs=(Number(w.pausedDurationMs)||0)+(Date.now()-new Date(w.pausedAt).getTime());w.pausedAt=null;}else w.pausedAt=new Date().toISOString();saveState();updateDurationDisplays(); });
    document.getElementById('discardWorkoutBtn').dataset.appAction = 'discard-workout';

    document.getElementById('activeWorkoutNameInput').addEventListener('input', (e) => {
      if (!state.activeWorkout) return;
      state.activeWorkout.name = e.target.value;
      saveState();
    });

    document.getElementById('addExerciseToWorkoutBtn').addEventListener('click', () => {
      openExercisePickerModal({
        multi: false,
        preselectedIds: [],
        onConfirm: ([exId]) => {
          if (!state.activeWorkout || !exId) return;
          state.activeWorkout.exercises.push({
            exerciseId: exId,
            restSec: state.settings.defaultRestSec || 90,
            sets: [{ kg: '', reps: '', completed: false }]
          });
          saveState();
          renderActiveWorkout();
        }
      });
    });

    const activeContainer = document.getElementById('activeExercisesContainer');
    activeContainer.addEventListener('input', (e) => {
      const input = e.target.closest('[data-wk-input]');
      if (!input || !state.activeWorkout) return;
      const exIdx = Number(input.dataset.exIdx);
      const setIdx = Number(input.dataset.setIdx);
      const field = input.dataset.wkInput;
      const set = state.activeWorkout.exercises[exIdx]?.sets[setIdx];
      if (!set) return;
      set[field] = input.value;
      saveState();
      if (set.completed) {
        updateActiveWorkoutMetricsHeader();
      }
    });

    activeContainer.addEventListener('change', (e) => {
      const restSelect = e.target.closest('[data-wk-rest]');
      if (!restSelect || !state.activeWorkout) return;
      const exIdx = Number(restSelect.dataset.wkRest);
      state.activeWorkout.exercises[exIdx].restSec = Number(restSelect.value);
      saveState();
    });

    document.addEventListener('click', (e) => {
      if (!activeContainer.contains(e.target)) return;
      const guide = e.target.closest('[data-guide]'); if (guide) { showExerciseGuide(guide.dataset.guide); return; }
      const calc = e.target.closest('[data-plate-calc]'); if (calc) { openPlateCalculator(calc); return; }
      const btn = e.target.closest('[data-wk-act]');
      if (!btn || !state.activeWorkout) return;
      const act = btn.dataset.wkAct;
      const exIdx = Number(btn.dataset.exIdx);
      const setIdx = Number(btn.dataset.setIdx);
      const exItem = state.activeWorkout.exercises[exIdx];
      if (!exItem) return;

      if (act === 'toggle-set') {
        handleToggleSet(exIdx, setIdx);
      } else if (act === 'copy-prev') {
        const pKg = btn.dataset.prevKg;
        const pReps = btn.dataset.prevReps;
        if (pKg !== '' || pReps !== '') {
          exItem.sets[setIdx].kg = pKg;
          exItem.sets[setIdx].reps = pReps;
          saveState();
          renderActiveWorkout();
        }
      } else if (act === 'add-set') {
        const last = exItem.sets[exItem.sets.length - 1];
        exItem.sets.push({
          kg: last ? last.kg : '',
          reps: last ? last.reps : '',
          completed: false
        });
        saveState();
        renderActiveWorkout();
      } else if (act === 'remove-last-set') {
        if (exItem.sets.length > 1) {
          confirmAction({
            title: `Quitar serie ${setIdx + 1}`,
            message: 'Se eliminarán los datos de peso y repeticiones de esta serie.',
            confirmText: 'Eliminar serie', danger: true,
            onConfirm: () => { exItem.sets.pop(); saveState(); renderActiveWorkout(); }
          });
        }
      } else if (act === 'set-options') {
        const set = exItem.sets[setIdx];
        set.kind = set.kind === 'normal' ? 'warmup' : set.kind === 'warmup' ? 'failure' : 'normal';
        saveState(); renderActiveWorkout();
        showToast(set.kind === 'warmup' ? 'Serie de calentamiento' : set.kind === 'failure' ? 'Serie al fallo' : 'Serie normal');
      } else if (act === 'remove-exercise') {
        const hasDone = exItem.sets.some((s) => s.completed);
        const doRemove = () => {
          state.activeWorkout.exercises.splice(exIdx, 1);
          saveState();
          renderActiveWorkout();
        };
        if (hasDone) {
          confirmAction({
            title: 'Quitar ejercicio',
            message: 'Este ejercicio ya tiene series completadas. ¿Seguro que quieres quitarlo?',
            confirmText: 'Quitar',
            danger: true,
            onConfirm: doRemove
          });
        } else {
          doRemove();
        }
      }
    });

    // Rest Timer Controls
    document.getElementById('restQuickOpen').addEventListener('click', () => startRestTimer(state.settings.defaultRestSec || 90));
    document.getElementById('restMinus15Btn').addEventListener('click', () => adjustRestTimer(-15));
    document.getElementById('restPlus15Btn').addEventListener('click', () => adjustRestTimer(15));
    document.getElementById('restSkipBtn').addEventListener('click', () => finishRestTimer(false));
    document.querySelectorAll('.rest-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => startRestTimer(Number(btn.dataset.preset)));
    });

    // History Tab
    document.getElementById('calPrevBtn').addEventListener('click', () => {
      calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1);
      renderCalendar();
    });
    document.getElementById('calNextBtn').addEventListener('click', () => {
      calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
      renderCalendar();
    });
    document.getElementById('calendarGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cal-day]');
      if (!btn) return;
      const dayKey = btn.dataset.calDay;
      selectedCalendarDayKey = selectedCalendarDayKey === dayKey ? null : dayKey;
      renderCalendar();
      renderHistoryList();
    });
    document.getElementById('clearDateFilterBtn').addEventListener('click', () => {
      selectedCalendarDayKey = null;
      renderCalendar();
      renderHistoryList();
    });
    document.getElementById('progressExerciseSelect').addEventListener('change', (e) => {
      selectedProgressExerciseId = e.target.value;
      renderProgressSection();
    });
    document.getElementById('historyList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hist-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.histAct === 'detail') {
        openWorkoutDetailModal(id);
      } else if (btn.dataset.histAct === 'delete') {
        confirmAction({
          title: 'Eliminar entrenamiento',
          message: '¿Seguro que quieres borrar esta sesión del historial?',
          confirmText: 'Eliminar',
          danger: true,
          onConfirm: () => {
            state.workouts = state.workouts.filter((w) => w.id !== id);
            saveState();
            renderHistoryTab();
            showToast('Sesión eliminada');
          }
        });
      }
    });

    // Exercises Tab
    document.getElementById('exerciseSearchInput').addEventListener('input', (e) => {
      exerciseSearchQuery = e.target.value;
      renderExercisesTab();
    });
    document.getElementById('clearExerciseSearchBtn').addEventListener('click', () => {
      exerciseSearchQuery = '';
      document.getElementById('exerciseSearchInput').value = '';
      renderExercisesTab();
    });
    document.getElementById('muscleFilterPills').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-muscle]');
      if (!pill) return;
      selectedMuscleFilter = pill.dataset.muscle;
      renderExercisesTab();
    });
    document.getElementById('createExerciseBtn').addEventListener('click', openCreateExerciseModal);
    document.getElementById('exercisesList').addEventListener('click', (e) => {
      const guide = e.target.closest('[data-guide]'); if (guide) { showExerciseGuide(guide.dataset.guide); return; }
      const card = e.target.closest('[data-ex-id]');
      if (!card) return;
      showExerciseGuide(card.dataset.exId);
    });

    // Profile Tab
    document.getElementById('profileManagerPanel').addEventListener('submit', (e) => {
      if (e.target.id !== 'athleteForm') return;
      e.preventDefault(); persistAthlete(e.target);
    });
    document.getElementById('profileManagerPanel').addEventListener('click', (e) => {
      const avatar = e.target.closest('[data-avatar]');
      if (avatar) { const p=activeProfile(); pendingAvatar=avatar.dataset.avatar;pendingPhoto='';if(p){p.avatar=pendingAvatar;p.photo='';saveState();}renderPersonalProfilePanels();return; }
      if (e.target.closest('#addAthleteBtn')) { const name=prompt('Nombre del nuevo perfil'); if(!name?.trim())return; const p={id:uid('athlete'),name:name.trim(),sex:'other',age:25,heightCm:170,weightKg:70,experience:'beginner',goal:'hypertrophy',days:4,injuries:[],avatar:'💪',photo:''};state.profiles.push(p);state.activeProfileId=p.id;saveState();renderProfileTab(); }
    });
    document.getElementById('profileManagerPanel').addEventListener('change', (e) => {
      if(e.target.id==='profileSwitcher'){state.activeProfileId=e.target.value;pendingAvatar='🏋️';pendingPhoto='';saveState();renderProfileTab();}
      if(e.target.id==='avatarPhotoInput'&&e.target.files?.[0]){const file=e.target.files[0],reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{const c=document.createElement('canvas'),scale=Math.min(1,512/Math.max(img.width,img.height));c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);pendingPhoto=c.toDataURL('image/webp',.82);const p=activeProfile();if(p){p.photo=pendingPhoto;saveState();}renderPersonalProfilePanels();};img.src=reader.result;};reader.readAsDataURL(file);}
    });
    document.getElementById('bodyWeightPanel').addEventListener('submit',(e)=>{if(e.target.id!=='weightEntryForm')return;e.preventDefault();const p=activeProfile();if(!p)return;const f=new FormData(e.target);const kg=Number(f.get('kg'));state.weightEntries.push({profileId:p.id,date:String(f.get('date')),kg});p.weightKg=kg;saveState();renderProfileTab();showToast('Pesaje registrado','success');});

    document.getElementById('defaultRestPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rest]');
      if (!btn) return;
      state.settings.defaultRestSec = Number(btn.dataset.rest);
      saveState();
      renderProfileTab();
      showToast(`Descanso por defecto: ${state.settings.defaultRestSec}s`);
    });
    document.getElementById('settingSoundToggle').addEventListener('change', (e) => {
      state.settings.soundEnabled = e.target.checked;
      saveState();
      if (e.target.checked) unlockAudio();
    });
    document.getElementById('settingVibrateToggle').addEventListener('change', (e) => {
      state.settings.vibrateEnabled = e.target.checked;
      saveState();
    });
    document.getElementById('exportBackupBtn').addEventListener('click', exportBackupJson);
    document.getElementById('importBackupBtn').addEventListener('click', () => {
      document.getElementById('importBackupInput').click();
    });
    document.getElementById('importBackupInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      handleImportBackupFile(file);
    });
    document.getElementById('resetDemoBtn').addEventListener('click', () => {
      confirmAction({
        title: 'Borrar mis rutinas',
        message: 'Se eliminarán todas las rutinas guardadas. Tu perfil y el historial de entrenamientos se conservarán.',
        confirmText: 'Borrar rutinas',
        danger: true,
        onConfirm: () => {
          state.routines = [];
          saveState();
          renderRoutines();
          showToast('Rutinas borradas', 'success');
        }
      });
    });

    // Modal Backdrop & Close
    document.getElementById('modalCloseBtn').dataset.appAction = 'close-modal';

    // PWA Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      document.getElementById('installPwaBtn').classList.remove('hidden');
    });

    document.getElementById('installPwaBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice.outcome === 'accepted') {
        document.getElementById('installPwaBtn').classList.add('hidden');
      }
    });
  }

  // ---------- PWA Service Worker ----------
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./service-worker.js', { updateViaCache: 'none' })
          .catch((err) => console.warn('Service Worker no registrado:', err));
      });
    }
  }

  // ---------- Init ----------
  function init() {
    bindEvents();
    registerServiceWorker();
    renderRoutines();
    if (!activeProfile()) {
      showOnboarding();
      return;
    }
    switchTab('train');

    // Resume unfinished workout automatically if page was refreshed
    if (state.activeWorkout) {
      showActiveWorkoutOverlay();
    }
  }

  init();
})();
