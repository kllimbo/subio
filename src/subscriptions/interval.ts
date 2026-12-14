export function validInterval(value: unknown): boolean {
  return (
    (typeof value === 'string' || typeof value === 'number') &&
    Number.isInteger(Number(value)) &&
    Number(value) >= 1 &&
    Number(value) <= 36600
  );
}
