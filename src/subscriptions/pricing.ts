import { validInterval } from './interval';
import type { Rates, Currency, Subscription } from '../core/types';
function rubPerUnit(currency: Currency, rates: Rates) {
  if (currency === 'RUB') return 1;
  if (currency === 'USD') return rates.rate && rates.rate > 0 ? rates.rate : null;
  if (currency === 'EUR') return rates.eurRate && rates.eurRate > 0 ? rates.eurRate : null;
  return null;
}

export function monthlyCost(s: Subscription, today: string, rates: Rates): number | null {
  if (s.period === 'other' && !validInterval(s.interval)) return null;
  let n = Number(s.price) || 0;
  if (n === 0) return 0;
  if (s.period === 'year') n /= 12;
  else if (s.period === 'week') n *= 52 / 12;
  else if (s.period === 'once') {
    const months =
      12 * (Number(today.slice(0, 4)) - Number(s.next.slice(0, 4))) +
      Number(today.slice(5, 7)) -
      Number(s.next.slice(5, 7));
    if (months < 0 || months >= 12) return 0;
    n /= 12;
  } else if (s.period === 'other') n *= 30 / (Number(s.interval) || 30);
  if (s.currency !== rates.currency) {
    const fromRate = rubPerUnit(s.currency, rates);
    const toRate = rubPerUnit(rates.currency, rates);
    if (!fromRate || !toRate) return null;
    n = (n * fromRate) / toRate;
  }
  return n;
}
