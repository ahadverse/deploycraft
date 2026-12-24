// T42: does a 5-field cron expression fire at this minute? Read in UTC.

const MONTHS: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};
const DAYS: Record<string, number> = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

const FIELDS = [
  { min: 0, max: 59, names: {} as Record<string, number> },
  { min: 0, max: 23, names: {} as Record<string, number> },
  { min: 1, max: 31, names: {} as Record<string, number> },
  { min: 1, max: 12, names: MONTHS },
  { min: 0, max: 7, names: DAYS },
];

function value(raw: string, names: Record<string, number>): number {
  const named = names[raw.toUpperCase()];
  if (named !== undefined) return named;
  if (!/^\d+$/.test(raw)) throw new Error(`Not a cron value: ${raw}`);
  return Number(raw);
}

/** Every value a field allows, e.g. "1-10/3" → 1, 4, 7, 10. */
export function fieldValues(field: string, index: number): Set<number> {
  const { min, max, names } = FIELDS[index]!;
  const values = new Set<number>();
  for (const part of field.split(',')) {
    const [range = '', stepRaw] = part.split('/');
    const step = stepRaw === undefined ? 1 : Number(stepRaw);
    if (!Number.isInteger(step) || step <= 0) throw new Error(`Not a cron step: ${part}`);
    let low: number;
    let high: number;
    if (range === '*') {
      low = min;
      high = max;
    } else if (range.includes('-')) {
      const [a = '', b = ''] = range.split('-');
      low = value(a, names);
      high = value(b, names);
    } else {
      low = value(range, names);
      // "5/15": from 5 to the end, every 15.
      high = stepRaw === undefined ? low : max;
    }
    if (low < min || high > max || low > high) throw new Error(`Out of range: ${part}`);
    for (let v = low; v <= high; v += step) values.add(index === 4 && v === 7 ? 0 : v);
  }
  return values;
}

export function cronMatches(expression: string, at: Date): boolean {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return false;
  try {
    const [minute, hour, dom, month, dow] = fields.map((f, i) => fieldValues(f, i));
    if (!minute!.has(at.getUTCMinutes()) || !hour!.has(at.getUTCHours())) return false;
    if (!month!.has(at.getUTCMonth() + 1)) return false;
    const domOk = dom!.has(at.getUTCDate());
    const dowOk = dow!.has(at.getUTCDay());
    // Classic cron: when both day fields are restricted, either one may match.
    const domAny = fields[2]!.startsWith('*');
    const dowAny = fields[4]!.startsWith('*');
    if (!domAny && !dowAny) return domOk || dowOk;
    return domOk && dowOk;
  } catch {
    return false;
  }
}
