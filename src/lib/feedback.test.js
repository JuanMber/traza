import { describe, expect, test } from 'vitest';
import { feedbackError, feedbackPayload, goatcounterUrl } from './feedback.js';

describe('feedback form', () => {
  test('asks for a real message and a plausible optional email', () => {
    expect(feedbackError({ message: 'corto', email: '' })).toMatch(/mínimo/);
    expect(feedbackError({ message: 'x'.repeat(2001), email: '' })).toMatch(/largo/);
    expect(feedbackError({ message: 'Falta la pista Mirador en la lista', email: 'no-es-correo' })).toMatch(/correo/);
    expect(feedbackError({ message: 'Falta la pista Mirador en la lista', email: '' })).toBeNull();
    expect(feedbackError({ message: 'Falta la pista Mirador en la lista', email: ' a@b.es ' })).toBeNull();
  });

  test('builds the request, leaving out an empty email', () => {
    const context = { key: 'k', appName: 'Pistas 3D', resort: 'Baqueira Beret' };
    expect(feedbackPayload({ message: '  Muy útil el mapa  ', email: '' }, context)).toEqual({
      access_key: 'k',
      subject: 'Opinión sobre Pistas 3D (Baqueira Beret)',
      from_name: 'Pistas 3D',
      message: 'Muy útil el mapa',
      botcheck: '',
    });
    const withEmail = feedbackPayload({ message: 'Muy útil el mapa', email: ' a@b.es ' }, { ...context, resort: null });
    expect(withEmail.email).toBe('a@b.es');
    expect(withEmail.subject).toBe('Opinión sobre Pistas 3D');
  });
});

describe('analytics', () => {
  test('only plain site codes become an address', () => {
    expect(goatcounterUrl('pistas3d')).toBe('https://pistas3d.goatcounter.com/count');
    expect(goatcounterUrl('evil.com/x')).toBeNull();
    expect(goatcounterUrl(null)).toBeNull();
  });
});
