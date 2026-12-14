import { initialData } from '../core/state.js';
import { isValidDateKey } from '../subscriptions/dates.js';
function parseSaved(raw) {
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw);
    if (
      !Array.isArray(data?.subscriptions) ||
      !data.subscriptions.every(
        (s) =>
          s &&
          typeof s.name === 'string' &&
          isValidDateKey(s.next) &&
          Number.isFinite(Number(s.price)) &&
          (!s.alerts || Array.isArray(s.alerts)) &&
          (!s.endDate || isValidDateKey(s.endDate)) &&
          (!s.trialEnd || isValidDateKey(s.trialEnd)),
      )
    )
      return null;
    return { ...initialData(), ...data };
  } catch {
    return null;
  }
}

export { parseSaved };
