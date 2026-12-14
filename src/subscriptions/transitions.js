import { expireTrash, save } from '../storage/persistence.js';
import { iso, catchUpDate, isValidDateKey, isValidBillingDay, dateDay } from './dates.js';
import { model } from '../core/state.js';

function processDateTransitions() {
  expireTrash();
  const today = iso(0);
  let changed = false;
  for (const s of model.user.subscriptions) {
    if (s.status === 'trial' && Number(s.price) !== 0) {
      s.price = 0;
      changed = true;
    }
    const endDate =
      s.status === 'trial' ? s.trialEnd || s.next : s.status === 'cancelled' ? s.endDate || s.next : '';
    if (
      endDate &&
      endDate < today &&
      !s.archived &&
      (s.status === 'trial' || s.status === 'cancelled')
    ) {
      s.archived = true;
      changed = true;
      continue;
    }
    if (s.auto && s.status === 'active' && !s.archived && s.period !== 'once' && s.next < today) {
      const next = catchUpDate(s.next, s, today);
      if (next !== s.next && isValidDateKey(next)) {
        s.next = next;
        changed = true;
      }
    }
  }
  if (changed) save();
}

function normalizeBillingDays() {
  for (const s of model.user.subscriptions) {
    if (s && typeof s === 'object' && !isValidBillingDay(s.billingDay)) {
      const day = dateDay(s.next);
      if (day) {
        s.billingDay = day;
      }
    }
  }
}

export { processDateTransitions, normalizeBillingDays };
