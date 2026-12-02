import type { Repo } from './repo/base';

let current: Repo | null = null;
export const setRepo = (r: Repo) => { current = r; };
export const repo = (): Repo => {
  if (!current) throw new Error('Repository not initialised');
  return current;
};
