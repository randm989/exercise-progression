// Turning what you type into one comparable number per test.

// Estimated 1-rep max from a submaximal set: Epley on reps done plus reps in reserve.
export function e1rm(weight, reps, repsInReserve) {
  return weight * (1 + (reps + repsInReserve) / 30);
}

// "7:05.3", "1:32", "95.4" -> seconds. Returns NaN on bad input.
export function parseTime(text) {
  const s = String(text).trim();
  if (!/^\d+(:\d{1,2})?(:\d{1,2})?(\.\d+)?$/.test(s)) return NaN;
  const parts = s.split(':').map(Number);
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function formatTime(seconds) {
  const tenths = Math.round(seconds * 10);
  const m = Math.floor(tenths / 600);
  const rest = tenths - m * 600;
  return `${m}:${String(Math.floor(rest / 10)).padStart(2, '0')}.${rest % 10}`;
}

// unit: the event's own unit, for machine tests whose stack may read in kg.
export function formatValue(test, value, unit) {
  if (test.kind === 'time') return formatTime(value);
  if (test.kind === 'e1rm') return `${Math.round(value)} ${test.machine ? unit ?? 'lb' : 'lb'} e1RM${test.perHand ? ' each' : ''}`;
  if (test.kind === 'seconds') return `${Math.round(value)} s`;
  return `${Math.round(value * 10) / 10} ${test.unit}`;
}

// Is a better than b for this test?
export function isBetter(test, a, b) {
  return test.lowerIsBetter ? a < b : a > b;
}
