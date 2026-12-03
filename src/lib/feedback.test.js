import { describe, expect, test } from 'vitest';
import { analyticsPath, outsideReferrer, visitUrl, feedbackError, feedbackPayload, goatcounterUrl } from './feedback.js';

describe('feedback form', () => {
  test('asks for a real message and a plausible optional email', () => {
    expect(feedbackError({ message: 'corto', email: '' })).toMatch(/mínimo/);
    expect(feedbackError({ message: 'x'.repeat(2001), email: '' })).toMatch(/largo/);
    expect(feedbackError({ message: 'Falta la pista Mirador en la lista', email: 'no-es-correo' })).toMatch(/correo/);
    expect(feedbackError({ message: 'Falta la pista Mirador en la lista', email: '' })).toBeNull();
    expect(feedbackError({ message: 'Falta la pista Mirador en la lista', email: ' a@b.es ' })).toBeNull();
  });

  test('builds the request, leaving out an empty email', () => {
    const context = { key: 'k', appName: 'Traza', resort: 'Baqueira Beret' };
    expect(feedbackPayload({ message: '  Muy útil el mapa  ', email: '' }, context)).toEqual({
      access_key: 'k',
      subject: 'Opinión sobre Traza (Baqueira Beret)',
      from_name: 'Traza',
      message: 'Muy útil el mapa',
      botcheck: '',
    });
    const withEmail = feedbackPayload({ message: 'Muy útil el mapa', email: ' a@b.es ' }, { ...context, resort: null });
    expect(withEmail.email).toBe('a@b.es');
    expect(withEmail.subject).toBe('Opinión sobre Traza');
  });
});

describe('analytics', () => {
  test('only plain site codes become an address', () => {
    expect(goatcounterUrl('traza')).toBe('https://traza.goatcounter.com/count');
    expect(goatcounterUrl('evil.com/x')).toBeNull();
    expect(goatcounterUrl(null)).toBeNull();
  });

  test('records the resort and nothing else from the address', () => {
    expect(analyticsPath('/traza/', 'baqueira')).toBe('/traza/?estacion=baqueira');
    expect(analyticsPath('/traza/', null)).toBe('/traza/');
    const here = 'https://example.github.io';
    expect(outsideReferrer(`${here}/vieja/?grupo=ABCD2345`, here)).toBe('');
    expect(outsideReferrer('https://otro.example/pagina', here)).toBe('https://otro.example/pagina');
    expect(outsideReferrer('', here)).toBe('');
    const url = new URL(visitUrl('https://traza.goatcounter.com/count', { path: '/traza/?estacion=baqueira', title: 'Baqueira Beret', referrer: '', screen: '390,844,3' }));
    expect([...url.searchParams.keys()].sort()).toEqual(['p', 'r', 'rnd', 's', 't']);
    expect(url.searchParams.get('p')).toBe('/traza/?estacion=baqueira');
  });
});
