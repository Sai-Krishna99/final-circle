import { describe, expect, it } from 'vitest';
import { readSound, writeSound } from './soundPref';

function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) };
}

const broken: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: () => {
    throw new Error('storage is blocked');
  },
  setItem: () => {
    throw new Error('storage is blocked');
  },
};

describe('the sound preference', () => {
  it('is off until the player turns it on, and remembers the choice', () => {
    const storage = memory();
    expect(readSound(storage)).toBe(false);
    writeSound(storage, true);
    expect(readSound(storage)).toBe(true);
    writeSound(storage, false);
    expect(readSound(storage)).toBe(false);
  });

  it('stays off, without failing, when there is no storage or it is blocked', () => {
    expect(readSound(null)).toBe(false);
    expect(readSound(broken)).toBe(false);
    expect(() => writeSound(null, true)).not.toThrow();
    expect(() => writeSound(broken, true)).not.toThrow();
  });
});
