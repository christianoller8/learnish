const pad = (n) => String(n).padStart(2, '0');

/** The real clock: `today()` is the local date of this PC. */
export const systemClock = {
  now: () => Date.now(),
  today() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  },
};
