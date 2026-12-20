export type GuardNetworkStatus = 'online' | 'offline';

type TimerHandle = unknown;

export interface GuardTimerScheduler {
  setTimeout(callback: () => void, delayMs: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}

const defaultScheduler: GuardTimerScheduler = {
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Any independently successful probe confirms Internet reachability. */
export function anyProbeSucceeded(results: readonly boolean[]): boolean {
  return results.some(Boolean);
}

/**
 * A brief transport handoff must not change the app-wide state. We wait for a
 * 6s quiet window, verify once, then verify one final time 1.5s later before
 * publishing Offline. Every external network event can cancel a pending transition.
 */
export function createOfflineConfirmationGate(options: {
  verify: () => Promise<boolean>;
  publish: (status: GuardNetworkStatus) => void;
  debounceMs?: number;
  retryDelayMs?: number;
  scheduler?: GuardTimerScheduler;
}): { refresh: () => void; stop: () => void } {
  const scheduler = options.scheduler || defaultScheduler;
  const debounceMs = options.debounceMs ?? 6000;
  const retryDelayMs = options.retryDelayMs ?? 1500;
  let active = true;
  let generation = 0;
  let debounceTimer: TimerHandle | null = null;
  let retryTimer: TimerHandle | null = null;

  const clearPending = () => {
    if (debounceTimer !== null) scheduler.clearTimeout(debounceTimer);
    if (retryTimer !== null) scheduler.clearTimeout(retryTimer);
    debounceTimer = null;
    retryTimer = null;
  };

  const safeVerify = async (): Promise<boolean> => {
    try { return await options.verify(); } catch { return false; }
  };

  const scheduleOfflineConfirmation = () => {
    if (!active || debounceTimer !== null || retryTimer !== null) return;
    debounceTimer = scheduler.setTimeout(() => {
      debounceTimer = null;
      const firstGeneration = ++generation;
      void safeVerify().then((reachable) => {
        if (!active || firstGeneration !== generation) return;
        if (reachable) {
          options.publish('online');
          return;
        }
        retryTimer = scheduler.setTimeout(() => {
          retryTimer = null;
          const retryGeneration = ++generation;
          void safeVerify().then((recovered) => {
            if (!active || retryGeneration !== generation) return;
            options.publish(recovered ? 'online' : 'offline');
          });
        }, retryDelayMs);
      });
    }, debounceMs);
  };

  const refresh = () => {
    if (!active) return;
    const requestGeneration = ++generation;
    void safeVerify().then((reachable) => {
      if (!active || requestGeneration !== generation) return;
      if (reachable) {
        clearPending();
        options.publish('online');
      } else {
        scheduleOfflineConfirmation();
      }
    });
  };

  return {
    refresh,
    stop: () => {
      active = false;
      generation += 1;
      clearPending();
    },
  };
}
