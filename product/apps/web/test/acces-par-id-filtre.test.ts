import { describe, it, expect } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { schema } from '@tiktrends/db';
import { filtreAtteignables } from '../lib/portee-identifiant';

/**
 * Le filtre des accès par identifiant · un membre SANS restriction garde la
 * requête d'avant à l'octet près ; un membre restreint voit sa liste ET les
 * objets communs ; une liste vide laisse les communs seuls.
 */
const dialecte = new PgDialect();
const texte = (s: ReturnType<typeof and>) => dialecte.sqlToQuery(s!);
const A = schema.assets;

describe('filtreAtteignables', () => {
  it('« toutes » · aucun filtre, la requête d’avant', () => {
    expect(filtreAtteignables(A.brandId, 'toutes'), 'un membre libre reçoit un filtre de marque').toBeUndefined();
    const avant = texte(and(eq(A.id, 'x'), eq(A.workspaceId, 'ws')));
    expect(texte(and(eq(A.id, 'x'), eq(A.workspaceId, 'ws'), filtreAtteignables(A.brandId, 'toutes'))), 'un membre libre voit sa requête changer').toEqual(avant);
  });

  it('une liste · la marque dans la liste, ou commune', () => {
    const q = texte(and(eq(A.workspaceId, 'ws'), filtreAtteignables(A.brandId, ['a1'])));
    expect(q.sql).toContain('"brand_id" in ($2)');
    expect(q.sql, 'les objets communs ne sont plus atteignables').toContain('"brand_id" is null');
    expect(q.params).toEqual(['ws', 'a1']);
  });

  it('une liste vide · les communs seuls', () => {
    expect(texte(and(filtreAtteignables(A.brandId, []))).sql).toBe('"assets"."brand_id" is null');
  });
});
