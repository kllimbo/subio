import { model } from '../core/state.js';
export function find(id) {
  return model.user.subscriptions.find((s) => s.id === id);
}
