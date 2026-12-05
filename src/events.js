// The shared event format. game-nav and house-view read this same shape; see docs/data.md.
export const SCHEMA = 'gamify.event/1';
export const SOURCE = 'exercise-progression';

export function benchmarkEvent({ test, place, value, inputs, at, note, id }) {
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
    unit: test.kind === 'time' ? 's' : test.unit,
    inputs: inputs ?? {},
    ...(note ? { note } : {}),
  };
}
