import { describe, expect, it } from 'vitest';
import {
  deriveProjectKey,
  formatTaskId,
  isValidProjectKey,
  parseTaskIdentifier,
  pickUniqueProjectKey,
} from '@/features/tasks/identifier';

describe('deriveProjectKey', () => {
  it('splits camelCase and multi-word project names into clean initials', () => {
    expect(deriveProjectKey('NeatPost')).toBe('NP');
    expect(deriveProjectKey('GymCore')).toBe('GC');
    expect(deriveProjectKey('Shared Ops')).toBe('SO');
    expect(deriveProjectKey('Getting started')).toBe('GS');
    expect(deriveProjectKey('Rakit Works Studio App')).toBe('RWSA');
  });

  it('uses up to 3 uppercase letters for single-word names and falls back safely', () => {
    expect(deriveProjectKey('Backend')).toBe('BAC');
    expect(deriveProjectKey('AI')).toBe('AI');
    expect(deriveProjectKey('X')).toBe('XP');
    expect(deriveProjectKey('   ---   ')).toBe('PRJ');
    expect(deriveProjectKey('123 Project')).toBe('PRJ');
  });
});

describe('pickUniqueProjectKey', () => {
  it('returns the derived key when free, or appends incrementing numbers on collision', () => {
    expect(pickUniqueProjectKey('NeatPost', [])).toBe('NP');
    expect(pickUniqueProjectKey('NeatPost', ['NP'])).toBe('NP2');
    expect(pickUniqueProjectKey('NeatPost', ['np', 'NP2'])).toBe('NP3');
  });
});

describe('formatTaskId & parseTaskIdentifier', () => {
  it('formats valid project key + positive integer number', () => {
    expect(formatTaskId('NP', 1)).toBe('NP-1');
    expect(formatTaskId('GC', 42)).toBe('GC-42');
    expect(formatTaskId(null, 1)).toBeNull();
    expect(formatTaskId('NP', 0)).toBeNull();
    expect(formatTaskId('NP', undefined)).toBeNull();
  });

  it('parses case-insensitive identifiers and rejects invalid strings', () => {
    expect(parseTaskIdentifier('np-4')).toEqual({ key: 'NP', number: 4 });
    expect(parseTaskIdentifier('  GC-12  ')).toEqual({ key: 'GC', number: 12 });
    expect(parseTaskIdentifier('NP2-9')).toEqual({ key: 'NP2', number: 9 });
    expect(parseTaskIdentifier('NP-0')).toBeNull();
    expect(parseTaskIdentifier('not-a-code')).toBeNull();
    expect(parseTaskIdentifier('123-4')).toBeNull();
  });

  it('validates uppercase project keys', () => {
    expect(isValidProjectKey('NP')).toBe(true);
    expect(isValidProjectKey('SO2')).toBe(true);
    expect(isValidProjectKey('np')).toBe(false);
    expect(isValidProjectKey('A')).toBe(false);
    expect(isValidProjectKey('TOOLONG')).toBe(false);
  });
});
