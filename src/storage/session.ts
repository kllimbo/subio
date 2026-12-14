import type { Repository, Snapshot, UserData, Preferences } from '../core/types';
export type Session = { kind: 'local' } | { kind: 'account'; userId: string };
export type AccountRepository = (id: string) => Repository;
export function selectRepository(
  session: Session,
  local: Repository,
  remote?: AccountRepository,
): Repository {
  if (session.kind === 'local') return local;
  if (!session.userId.trim() || !remote) throw Error('Account storage is not configured');
  return remote(session.userId);
}
// Explicit allowlist. Device and browser state may never cross this boundary.
export function accountData(s: Snapshot): UserData & Preferences {
  const {
    subscriptions,
    customCatalog,
    trash,
    language,
    theme,
    currency,
    showPeriod,
    showComment,
    showIcons,
  } = s;
  return structuredClone({
    subscriptions,
    customCatalog,
    trash,
    language,
    theme,
    currency,
    showPeriod,
    showComment,
    showIcons,
  });
}
