import { describe, expect, it } from 'vitest';
import { largeurMinimale, lireStyleEnLigne, longueurPx, type BoiteRendue } from '../src';

const b = (nom: string, style: string, enfants?: BoiteRendue[]): BoiteRendue => ({ nom, style: lireStyleEnLigne(style), ...(enfants ? { enfants } : {}) });

describe('largeur incompressible · lecture des styles rendus', () => {
  it('lit un style en ligne, parenthèses comprises', () => {
    expect(lireStyleEnLigne('padding:clamp(16px, 4vw, 48px);background:linear-gradient(a;b), #fff;min-width:0'))
      .toEqual({ padding: 'clamp(16px, 4vw, 48px)', background: 'linear-gradient(a;b), #fff', 'min-width': '0' });
  });
  it('évalue px, vw, clamp, min, max pour un écran donné', () => {
    expect(longueurPx('12px', 320)).toBe(12);
    expect(longueurPx('10vw', 320)).toBe(32);
    expect(longueurPx('clamp(16px, 4vw, 48px)', 320)).toBe(16);
    expect(longueurPx('clamp(16px, 4vw, 48px)', 1600)).toBe(48);
    expect(longueurPx('min(440px, 100vw)', 320)).toBe(320);
    expect(longueurPx('calc(1px + 2px)', 320)).toBeNull();
  });
});

describe('largeur incompressible · une composition à deux panneaux', () => {
  // La forme de `AuthShell` · <main> rembourré, une rangée qui passe à la ligne, deux panneaux.
  const panneau = (nom: string, flex = '1 1 340px', extra = '') => b(nom, `flex:${flex};max-width:440px;min-width:0;padding:clamp(22px, 5vw, 34px);border:1px solid #fff${extra}`);
  const compo = (opts: { main?: string; carte?: BoiteRendue; rangee?: string } = {}) =>
    b('main', opts.main ?? 'display:flex;padding:clamp(16px, 4vw, 48px)', [
      b('fond', 'position:fixed;inset:0;width:5000px'),
      b('rangée', opts.rangee ?? 'margin:auto;width:100%;max-width:928px;min-width:0;display:flex;flex-wrap:wrap;gap:clamp(18px, 4vw, 48px)', [
        opts.carte ?? panneau('carte'), panneau('pitch'),
      ]),
    ]);

  it('la forme saine tient à 320 px · rembourrage de main + le plus large panneau rétréci', () => {
    const m = largeurMinimale(compo(), 320);
    expect(m.largeur).toBe(16 * 2 + 22 * 2 + 2);
    expect(m.detail.join('\n')).not.toContain('fond');
  });

  it('une carte qui ne rétrécit plus (flex 0 0 440px) est vue · 440 + rembourrage de main', () => {
    const m = largeurMinimale(compo({ carte: panneau('carte', '0 0 440px') }), 320);
    expect(m.largeur).toBe(472);
    expect(m.detail.join('\n')).toContain('carte · 440 px (base de flex sans rétrécir)');
  });

  it('un min-width posé sur <main> est vu', () => {
    const m = largeurMinimale(compo({ main: 'display:flex;padding:48px;min-width:420px' }), 320);
    expect(m.largeur).toBe(420);
    expect(m.detail.join('\n')).toContain('main · 420 px (min-width)');
  });

  it('une rangée qui ne passe plus à la ligne additionne ses panneaux et l’écart', () => {
    const m = largeurMinimale(compo({ rangee: 'display:flex;gap:clamp(18px, 4vw, 48px)' }), 320);
    expect(m.largeur).toBe(32 + 46 + 18 + 46);
  });

  it('un panneau sans min-width compte pour l’infini, avec sa raison', () => {
    const m = largeurMinimale(compo({ carte: b('carte', 'flex:1 1 340px;padding:22px') }), 320);
    expect(m.largeur).toBe(Infinity);
    expect(m.detail.join('\n')).toContain('carte · pas de min-width');
  });
});
