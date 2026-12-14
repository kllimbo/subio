import { model } from '../core/state.js';
import { iso } from './dates.js';
import { monthlyCost } from './pricing.ts';
export function monthlyEquivalent(s, today = iso()) {
  return monthlyCost(s, today, { currency: model.preferences.currency, ...model.rates });
}
