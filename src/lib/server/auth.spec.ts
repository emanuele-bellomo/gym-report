import { describe, expect, it } from 'vitest';
import { estraiCodiceErrorePostgres } from './auth.ts';

describe('estraiCodiceErrorePostgres', () => {
	it('estrae il codice 23505 da errori diretti e da wrapper Drizzle con cause annidata', () => {
		expect(estraiCodiceErrorePostgres({ code: '23505' })).toBe('23505');

		const drizzleWrapped = new Error('Failed query: insert into "profilo_utente"...', {
			cause: Object.assign(new Error('duplicate key value violates unique constraint'), {
				code: '23505'
			})
		});
		expect(estraiCodiceErrorePostgres(drizzleWrapped)).toBe('23505');

		const deepWrapped = { cause: { cause: { code: '23505' } } };
		expect(estraiCodiceErrorePostgres(deepWrapped)).toBe('23505');
	});

	it('gestisce errori senza codice, valori primitivi e riferimenti ciclici senza eccezioni', () => {
		expect(estraiCodiceErrorePostgres(null)).toBeUndefined();
		expect(estraiCodiceErrorePostgres('boom')).toBeUndefined();
		expect(estraiCodiceErrorePostgres(new Error('generic'))).toBeUndefined();

		const cyclic: { cause?: unknown } = {};
		cyclic.cause = cyclic;
		expect(estraiCodiceErrorePostgres(cyclic)).toBeUndefined();
	});
});
