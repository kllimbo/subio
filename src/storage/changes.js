export const collections = ['subscriptions', 'customCatalog', 'trash'];
export function same(a, b) {
  if (Object.is(a, b)) return true;
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
  );
}
// Reuse unchanged snapshot rows; uploaded images are not serialized on settings changes.
export function capture(base, data) {
  const snapshot = { ...data };
  for (const k of collections) {
    const previous = new Map(base[k].map((item) => [item.id, item]));
    snapshot[k] = data[k].map((item) => {
      const old = previous.get(item.id);
      return same(old, item) ? old : structuredClone(item);
    });
  }
  return snapshot;
}
export function changes(base, next) {
  const edits = [];
  for (const name of collections) {
    const before = new Map(base[name].map((row) => [row.id, row]));
    const after = new Map(next[name].map((row) => [row.id, row]));
    if (after.size !== next[name].length) throw Error('record-conflict');
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const old = before.get(id),
        value = after.get(id);
      if (!same(old, value)) edits.push({ name, id, old, value });
    }
  }
  return edits;
}
