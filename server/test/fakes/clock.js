const pad = (n) => String(n).padStart(2, '0');

/** Adjustable clock: `today()` is the local date of `now()`. */
export class FakeClock {
  /** @param {string|number} [start]  ISO local time ('2026-11-05T10:00:00') or epoch ms */
  constructor(start = '2026-11-05T10:00:00') {
    this.ms = typeof start === 'number' ? start : new Date(start).getTime();
  }

  now() {
    return this.ms;
  }

  today() {
    const d = new Date(this.ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  set(start) {
    this.ms = typeof start === 'number' ? start : new Date(start).getTime();
    return this;
  }

  advance(ms) {
    this.ms += ms;
    return this;
  }

  advanceMinutes(minutes) {
    return this.advance(minutes * 60_000);
  }

  advanceDays(days) {
    const d = new Date(this.ms);
    d.setDate(d.getDate() + days);
    this.ms = d.getTime();
    return this;
  }
}
