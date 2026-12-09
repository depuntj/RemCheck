import { describe, expect, it } from 'vitest';
import { resolveSchedule, validateSchedule } from './effective-schedule.js';

const named = {
  name: 'Reguler',
  windowStart: 420,
  windowEnd: 1080,
  minWorkMinutes: 480,
  toleranceMinutes: 15,
};

const noCustom = {
  customWindowStart: null,
  customWindowEnd: null,
  customMinWorkMinutes: null,
  customToleranceMinutes: null,
};

describe('resolveSchedule', () => {
  it('uses the named schedule when one is assigned', () => {
    expect(resolveSchedule(noCustom, named)).toEqual({
      schedule: { windowStart: 420, windowEnd: 1080, minWorkMinutes: 480, toleranceMinutes: 15 },
      scheduleName: 'Reguler',
    });
  });

  it('uses the custom fields when no named schedule is assigned', () => {
    const custom = {
      customWindowStart: 480,
      customWindowEnd: 960,
      customMinWorkMinutes: 180,
      customToleranceMinutes: 10,
    };
    expect(resolveSchedule(custom, null)).toEqual({
      schedule: { windowStart: 480, windowEnd: 960, minWorkMinutes: 180, toleranceMinutes: 10 },
      scheduleName: null,
    });
  });

  it('refuses an employee with neither', () => {
    expect(() => resolveSchedule({ ...noCustom, customWindowStart: 480 }, null)).toThrow();
  });
});

describe('validateSchedule', () => {
  const ok = { windowStart: 420, windowEnd: 1080, minWorkMinutes: 180, toleranceMinutes: 15 };

  it('accepts a sane schedule', () => {
    expect(() => validateSchedule(ok)).not.toThrow();
  });

  it('refuses a window that ends before it starts or crosses midnight', () => {
    expect(() => validateSchedule({ ...ok, windowEnd: 400 })).toThrow();
    expect(() => validateSchedule({ ...ok, windowEnd: 1440 })).toThrow();
  });

  it('refuses minimum hours longer than the window', () => {
    expect(() => validateSchedule({ ...ok, minWorkMinutes: 700 })).toThrow();
    expect(() => validateSchedule({ ...ok, minWorkMinutes: 0 })).toThrow();
  });

  it('refuses a negative or excessive tolerance', () => {
    expect(() => validateSchedule({ ...ok, toleranceMinutes: -1 })).toThrow();
    expect(() => validateSchedule({ ...ok, toleranceMinutes: 121 })).toThrow();
  });
});
