import { customAlphabet } from 'nanoid';

// Short, URL-safe, no ambiguous chars (no 0/O, no 1/I/l).
const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
const make = customAlphabet(alphabet, 10);

/**
 * Prefixed, collision-resistant IDs.
 * Prefix is short and human-friendly so you can eyeball what table a row is from.
 */
export function newId(prefix: string): string {
  return `${prefix}_${make()}`;
}

export const IdPrefix = {
  project: 'prj',
  backlog: 'bkl',
  spec: 'spc',
  plan: 'pln',
  task: 'tsk',
  run: 'run',
  gate: 'gat',
  artifact: 'art',
  cost: 'cst',
  audit: 'aud',
  wiki: 'wik',
  wikiLog: 'wlg',
  secret: 'sec',
  quota: 'qta',
  skill: 'skl',
  routine: 'rtn',
} as const;
