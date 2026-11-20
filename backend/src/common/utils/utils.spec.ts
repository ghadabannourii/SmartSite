import type { Connection, SortOrder } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';

import { addMs, durationToMs } from './time.util.js';
import {
  buildSort,
  daysBetween,
  escapeRegex,
  round2,
  searchRegex,
  startOfDay,
  toDateOrUndefined,
} from './query.util.js';
import { validatePasswordPolicy } from './password-policy.util.js';
import { nextReference, slugPrefix } from './reference.util.js';

describe('time.util', () => {
  it.each([
    ['10ms', 10],
    ['250', 250],
    ['30s', 30_000],
    ['10m', 600_000],
    ['2h', 7_200_000],
    ['3d', 259_200_000],
    ['1w', 604_800_000],
    [42, 42],
  ] as Array<[string | number, number]>)('convertit %s en millisecondes', (input, expected) => {
    expect(durationToMs(input)).toBe(expected);
  });

  it('accepte la casse, les espaces et applique le fallback', () => {
    expect(durationToMs(' 7 D ')).toBe(604_800_000);
    expect(durationToMs('nope', 1_234)).toBe(1_234);
    expect(durationToMs(Number.NaN, 99)).toBe(99);
  });

  it('ajoute un délai sans muter la date source', () => {
    const source = new Date('2026-01-01T00:00:00.000Z');
    const result = addMs(source, 60_000);

    expect(result.toISOString()).toBe('2026-01-01T00:01:00.000Z');
    expect(source.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('query.util', () => {
  it('échappe les métacaractères regex', () => {
    expect(escapeRegex('a.b*c')).toBe('a\\.b\\*c');

    const regex = searchRegex('  a.b  ');
    expect(regex).toBeInstanceOf(RegExp);
    expect(regex?.source).toBe('a\\.b');
    expect('a.b'.match(regex!)).not.toBeNull();
    expect('axb'.match(regex!)).toBeNull();
    expect(searchRegex('   ')).toBeUndefined();
    expect(searchRegex(undefined)).toBeUndefined();
  });

  it('n’autorise que les champs de tri autorisés', () => {
    const fallback: Record<string, SortOrder> = { createdAt: -1 };

    expect(buildSort('name', 'asc', ['name', 'createdAt'], fallback)).toEqual({ name: 1 });
    expect(buildSort('name', 'desc', ['name'], fallback)).toEqual({ name: -1 });
    expect(buildSort('evil', 'asc', ['name'], fallback)).toBe(fallback);
    expect(buildSort(undefined, undefined, ['name'], fallback)).toBe(fallback);
  });

  it('convertit les dates et calcule les écarts', () => {
    const source = new Date('2026-01-01T18:32:10.500Z');

    expect(toDateOrUndefined(undefined)).toBeUndefined();
    expect(toDateOrUndefined('')).toBeUndefined();
    expect(toDateOrUndefined('invalid')).toBeUndefined();
    expect(toDateOrUndefined('2026-01-01T00:00:00.000Z')?.toISOString()).toBe(
      '2026-01-01T00:00:00.000Z',
    );
    expect(toDateOrUndefined(source)).toBe(source);
    expect(startOfDay(source).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(source.toISOString()).toBe('2026-01-01T18:32:10.500Z');
    expect(
      daysBetween(new Date('2026-01-01T00:00:00.000Z'), new Date('2026-01-11T00:00:00.000Z')),
    ).toBe(10);
    expect(round2(1.005)).toBe(1.01);
    expect(round2(12.344)).toBe(12.34);
  });
});

describe('password-policy.util', () => {
  it('accepte un mot de passe robuste', () => {
    expect(validatePasswordPolicy('Azerty!2026')).toEqual([]);
  });

  it('respecte une longueur minimale personnalisée', () => {
    expect(validatePasswordPolicy('Short12!', { minLength: 8 })).toEqual([]);
    expect(validatePasswordPolicy('Short1!', { minLength: 8 })).toContain(
      'Le mot de passe doit contenir au moins 8 caractères.',
    );
  });

  it('rejette les mots de passe courants', () => {
    expect(validatePasswordPolicy('password123')).toContain('Ce mot de passe est trop courant.');
  });

  it('rejette la réutilisation de la partie locale de l’email', () => {
    const errors = validatePasswordPolicy('Ghada!2026Secure', {
      email: 'ghada@smartsite.tn',
    });
    expect(errors).toContain('Le mot de passe ne doit pas contenir votre adresse email.');
  });

  it('rejette les espaces et les caractères répétés', () => {
    expect(validatePasswordPolicy(' Valid!2026 ')).toContain(
      'Le mot de passe ne doit pas commencer ou finir par un espace.',
    );
    expect(validatePasswordPolicy('Valid !2026')).toContain(
      "Le mot de passe ne doit pas contenir d'espace.",
    );
    expect(validatePasswordPolicy('Aaaaa!2026xy')).toContain(
      'Le mot de passe ne doit pas contenir quatre caractères identiques consécutifs.',
    );
    expect(validatePasswordPolicy(`${'A'.repeat(129)}a1!`)).toContain(
      'Le mot de passe ne peut pas dépasser 128 caractères.',
    );
  });
});

describe('reference.util', () => {
  it('génère un préfixe stable sans accents', () => {
    expect(slugPrefix('Évacuation des déchets')).toBe('EVACUA');
    expect(slugPrefix('Projet #2026-Équipe')).toBe('PROJET');
    expect(slugPrefix('123456789')).toBe('123456');
  });

  it('incrémente atomiquement le compteur et formate la référence', async () => {
    const findOneAndUpdate = vi.fn().mockResolvedValue({ seq: 42 });
    const collection = vi.fn().mockReturnValue({ findOneAndUpdate });
    const connection = { collection } as unknown as Connection;
    const date = new Date('2026-11-20T12:00:00.000Z');

    const reference = await nextReference(connection, 'order', 'CMD', undefined, date);

    expect(collection).toHaveBeenCalledWith('counters');
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'order' },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after', session: undefined },
    );
    expect(reference).toBe('CMD-2026-0042');
  });

  it('démarre à 1 quand le compteur n’existe pas encore', async () => {
    const findOneAndUpdate = vi.fn().mockResolvedValue(null);
    const collection = vi.fn().mockReturnValue({ findOneAndUpdate });
    const connection = { collection } as unknown as Connection;

    const reference = await nextReference(
      connection,
      'delivery',
      'LIV',
      undefined,
      new Date('2026-11-20T12:00:00.000Z'),
    );

    expect(reference).toBe('LIV-2026-0001');
  });
});
