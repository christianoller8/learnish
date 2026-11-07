// Day ticker: runs a callback every few minutes so the daily backup and the streak settlement also happen when the
// app stays open across midnight (MEJORAS R4).

/**
 * `onTick(today)` must be idempotent per day (`backupDatabase` and `settleStreak` are). Errors go to `onError` and never
 * stop the ticker; a tick that is still running makes the next one skip instead of overlapping.
 * @param {{ clock: { today(): string }, intervalMs?: number, onTick: (today: string) => unknown, onError?: (error: unknown) => void, setIntervalFn?: Function, clearIntervalFn?: Function }} options
 * @returns {{ start(): void, stop(): void, tick(): Promise<void> }}
 */
export function createDayTicker({ clock, intervalMs = 15 * 60_000, onTick, onError = () => {}, setIntervalFn = setInterval, clearIntervalFn = clearInterval }) {
  let timer = null;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await onTick(clock.today());
    } catch (error) {
      try {
        onError(error);
      } catch {
        // Logging must never take the ticker down either.
      }
    } finally {
      running = false;
    }
  };

  return {
    start() {
      if (timer !== null) return;
      timer = setIntervalFn(() => tick(), intervalMs);
      timer?.unref?.();
    },
    stop() {
      if (timer === null) return;
      clearIntervalFn(timer);
      timer = null;
    },
    tick,
  };
}
