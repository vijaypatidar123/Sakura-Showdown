// YouTube is the sole owner of lifecycle events, audio permission and saves in the release build.
(() => {
  'use strict';
  let sdk = window.ytgame;
  let hosted = true;

  if (!HOSTED) {
    hosted = false;
    const key = 'sakura-showdown.v1';
    sdk = {
      game: {
        firstFrameReady() {},
        gameReady() {},
        loadData: () => window.localStorage.getItem(key),
        saveData: (data) => window.localStorage.setItem(key, data),
      },
      system: {
        isAudioEnabled: () => true,
        onAudioEnabledChange() {},
        onPause: (fn) =>
          document.addEventListener('visibilitychange', () => {
            if (document.hidden) fn();
          }),
        onResume: (fn) =>
          document.addEventListener('visibilitychange', () => {
            if (!document.hidden) fn();
          }),
      },
    };
  }

  const flag = (value, fallback = false) => (typeof value === 'boolean' ? value : fallback);
  const count = (value, max) => (Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0);
  function profile(data = {}) {
    return {
      v: 1,
      music: flag(data.music, true),
      sfx: flag(data.sfx, true),
      xl: flag(data.xl),
      moon: flag(data.moon),
      hints: flag(data.hints, true),
      champions: count(data.champions, 63),
      reduced: flag(data.reduced, window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      difficulty: count(data.difficulty, 3) || 2,
      wins: count(data.wins, 999999),
      best: count(data.best, 999999),
    };
  }
  const score = (data) => data.best;
  let hooks, bootPromise, player, lastSnapshot, wake, loadDeadline;
  let paused = false,
    sound = false,
    interactive = false,
    readyRequested = false;
  let writable = false,
    writing = false,
    persisted = '',
    issue = '';
  let targetScore = 0,
    sentScore = 0,
    posting = false;

  function report(fatal = true) {
    if (paused || !sdk?.health) return;
    try {
      if (fatal) sdk.health.logError();
      else sdk.health.logWarning();
    } catch {
      /* Health reporting is best effort. */
    }
  }

  function warn(message) {
    if (paused) {
      issue = message;
      return;
    }
    report(false);
    hooks.onIssue?.(message);
  }

  // Never delay a checkpoint while a score request is in flight.
  async function postScore() {
    if (paused || !interactive || posting || targetScore <= sentScore) return;
    if (sdk?.IN_PLAYABLES_ENV === false || !sdk?.engagement?.sendScore) return;
    posting = true;
    const value = targetScore;
    try {
      await sdk.engagement.sendScore({ value });
      sentScore = value;
    } catch {
      report(false);
    } finally {
      posting = false;
      if (targetScore > value) postScore();
    }
  }

  // At most one write in flight. Changes made during that write collapse into one
  // new snapshot. Only acknowledge a score whose matching save succeeded.
  async function flush() {
    if (!writable || paused || writing) return;
    writing = true;
    let retried = false;
    while (!paused) {
      const data = lastSnapshot;
      const payload = JSON.stringify(data);
      if (payload === persisted) break;
      try {
        await sdk.game.saveData(payload);
        persisted = payload;
        targetScore = score(data);
        retried = false;
        postScore();
      } catch {
        if (retried && data === lastSnapshot) {
          warn('Progress could not be saved. Keep the game open and try again.');
          break;
        }
        retried = true;
      }
    }
    writing = false;
  }

  function save(data = player) {
    if (!writable || !data) return;
    player = data;
    const next = profile(data);
    next.best = Math.max(lastSnapshot.best, next.best);
    next.wins = Math.max(lastSnapshot.wins, next.wins);
    next.champions |= lastSnapshot.champions;
    lastSnapshot = next;
    return flush();
  }

  function pause() {
    if (paused) return;
    // Start a final synchronous checkpoint before returning control to the host.
    save();
    paused = true;
    loadDeadline?.pause();
    hooks.onPause?.();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    loadDeadline?.resume();
    hooks.onAudio?.(sound);
    hooks.onResume?.();
    wake?.();
    wake = null;
    if (issue) {
      const message = issue;
      issue = '';
      warn(message);
    }
    if (readyRequested) ready();
    flush();
    postScore();
  }

  function waitForResume() {
    return new Promise((resolve) => {
      wake = resolve;
    });
  }

  // Keep the same cloud request across pauses. Only time spent with the host
  // active should count against the deadline, even if a pause lasts minutes.
  async function readSave() {
    while (paused) await waitForResume();
    let timer;
    try {
      return await Promise.race([
        sdk.game.loadData(),
        new Promise((_, reject) => {
          let remaining = 2400,
            started;
          loadDeadline = {
            pause() {
              clearTimeout(timer);
              remaining = Math.max(0, remaining - (performance.now() - started));
            },
            resume() {
              started = performance.now();
              timer = setTimeout(reject, remaining);
            },
          };
          if (!paused) loadDeadline.resume();
        }),
      ]);
    } finally {
      clearTimeout(timer);
      loadDeadline = null;
      // A response may arrive while paused. Defer processing until resume.
      while (paused) await waitForResume();
    }
  }

  async function load() {
    let data = profile();
    try {
      // A stalled or rejected read must never lead to an empty overwrite.
      const raw = await readSave();
      if (raw !== '' && raw != null) {
        const parsed = JSON.parse(raw);
        if (
          parsed === null ||
          typeof parsed !== 'object' ||
          Array.isArray(parsed) ||
          (parsed.v != null && parsed.v !== 1)
        )
          throw Error('Unreadable save');
        data = profile(parsed);
      }
      persisted = JSON.stringify(data);
      targetScore = score(data);
      writable = true;
    } catch {
      warn('Save unavailable. Progress will only last for this session.');
    }
    player = data;
    lastSnapshot = profile(data);
    while (paused) await waitForResume();
    return data;
  }

  function boot(callbacks = {}) {
    if (bootPromise) return bootPromise;
    hooks = callbacks;
    if (!sdk) {
      warn('YouTube services unavailable. Progress will only last for this session.');
      return (bootPromise = Promise.resolve(profile()));
    }
    sdk.game.firstFrameReady();
    sdk.system.onPause(pause);
    sdk.system.onResume(resume);
    sdk.system.onAudioEnabledChange((enabled) => {
      sound = enabled === true;
      if (!paused) hooks.onAudio?.(sound);
    });
    sound = sdk.system.isAudioEnabled() === true;
    if (!paused) hooks.onAudio?.(sound);
    return (bootPromise = load());
  }

  function ready() {
    if (interactive || !bootPromise) return;
    readyRequested = true;
    if (paused) return;
    interactive = true;
    sdk?.game.gameReady();
    postScore();
  }

  window.SakuraPlatform = Object.freeze({
    boot,
    ready,
    save,
    report,
    hosted,
    get paused() {
      return paused;
    },
    get audioEnabled() {
      return !paused && sound;
    },
  });
})();
