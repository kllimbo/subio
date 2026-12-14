import { indexedDatabase } from './indexeddb.js';
import { selectRepository } from './session.ts';
export const localDatabase = selectRepository({ kind: 'local' }, indexedDatabase);
