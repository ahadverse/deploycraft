const MONTH_NAMES: Record<string, number> = {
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

const DAY_NAMES: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const FIELDS = [
  { min: 0, max: 59, names: {} as Record<string, number> },
  { min: 0, max: 23, names: {} as Record<string, number> },
  { min: 1, max: 31, names: {} as Record<string, number> },
  { min: 1, max: 12, names: MONTH_NAMES },
  { min: 0, max: 7, names: DAY_NAMES },
];

const parseValue = (raw: string, names: Record<string, number>) => {
  const named = names[raw.toUpperCase()];
  if (named !== undefined) return named;
  if (!/^\d+$/.test(raw)) return null;
  return Number(raw);
};

const isValidPart = (part: string, min: number, max: number, names: Record<string, number>) => {
  const [range, stepRaw, ...extra] = part.split('/');
  if (extra.length > 0 || !range) return false;
  if (stepRaw !== undefined && (!/^\d+$/.test(stepRaw) || Number(stepRaw) <= 0)) return false;
  if (range === '*') return true;
  const bounds = range.split('-');
  if (bounds.length > 2) return false;
  const values = bounds.map((bound) => parseValue(bound, names));
  if (values.some((value) => value === null || value < min || value > max)) return false;
  if (values.length === 2 && values[0]! > values[1]!) return false;
  return true;
};

export const isValidCronExpression = (expression: string) => {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return false;
  return fields.every((field, index) => {
    const { min, max, names } = FIELDS[index]!;
    return field.split(',').every((part) => isValidPart(part, min, max, names));
  });
};
