// The shared event format. game-nav and house-view read this same shape; see docs/data.md.
export const SCHEMA = 'gamify.event/1';
export const SOURCE = 'exercise-progression';

// unit: overrides the test's unit (machine tests log in the stack's own lb or kg).
export function benchmarkEvent({ test, place, value, inputs, at, note, id, unit }) {
  return {
    schema: SCHEMA,
    id: id ?? crypto.randomUUID(),
    source: SOURCE,
    type: 'exercise.benchmark',
    at: new Date(at).toISOString(),
    place,
    test: test.id,
    axis: test.axis,
    value,
    unit: unit ?? (test.kind === 'time' ? 's' : test.unit),
    inputs: inputs ?? {},
    ...(note ? { note } : {}),
  };
}

// Withdraws an earlier event. Shared logs are append-only unions by id, so a delete travels as its own event.
export function retractEvent(target, at = new Date()) {
  return { schema: SCHEMA, id: crypto.randomUUID(), source: SOURCE, type: 'gamify.retract', at: new Date(at).toISOString(), target };
}
