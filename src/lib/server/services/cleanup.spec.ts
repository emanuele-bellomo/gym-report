import { describe, expect, it } from 'vitest';
import { MINUTO_MS, TTL_SEGNALAZIONE_MINUTI } from '#lib/domain/constants.ts';
import {
	calcolaAggiornamentiCachePalestre,
	isSegnalazioneScaduta,
	verificaAutorizzazioneCron
} from './cleanup.ts';

describe('verificaAutorizzazioneCron', () => {
	it('restituisce 503 se CRON_SECRET non è configurato', () => {
		const res = verificaAutorizzazioneCron('Bearer abc', undefined);
		expect(res.ok).toBe(false);
		if (!res.ok) expect(res.status).toBe(503);
	});

	it('rifiuta header mancante, schema errato o token non corrispondente con 401', () => {
		expect(verificaAutorizzazioneCron(null, 'segreto-123')).toMatchObject({
			ok: false,
			status: 401
		});
		expect(verificaAutorizzazioneCron('Basic segreto-123', 'segreto-123')).toMatchObject({
			ok: false,
			status: 401
		});
		expect(verificaAutorizzazioneCron('Bearer sbagliato', 'segreto-123')).toMatchObject({
			ok: false,
			status: 401
		});
	});

	it('autorizza il Bearer token esatto (case-insensitive sullo schema)', () => {
		expect(verificaAutorizzazioneCron('Bearer segreto-123', 'segreto-123')).toEqual({ ok: true });
		expect(verificaAutorizzazioneCron('bearer segreto-123', 'segreto-123')).toEqual({ ok: true });
	});
});

describe('isSegnalazioneScaduta (RF-11 TTL 120 min)', () => {
	const ora = 1_750_000_000_000;

	it('considera attiva una segnalazione sotto TTL e scaduta esattamente al raggiungimento del TTL', () => {
		expect(
			isSegnalazioneScaduta(
				{ createdAt: new Date(ora - 119 * MINUTO_MS), ttlMinuti: TTL_SEGNALAZIONE_MINUTI },
				ora
			)
		).toBe(false);
		expect(
			isSegnalazioneScaduta(
				{ createdAt: new Date(ora - 120 * MINUTO_MS), ttlMinuti: TTL_SEGNALAZIONE_MINUTI },
				ora
			)
		).toBe(true);
		expect(
			isSegnalazioneScaduta(
				{ createdAt: new Date(ora - 180 * MINUTO_MS), ttlMinuti: TTL_SEGNALAZIONE_MINUTI },
				ora
			)
		).toBe(true);
	});
});

describe('calcolaAggiornamentiCachePalestre', () => {
	const ora = 1_750_000_000_000;

	it('azzera le palestre senza segnalazioni valide residue e ricalcola quelle con report attivi', () => {
		const recenteMs = ora - 10 * MINUTO_MS;
		const vecchiaAttivaMs = ora - 40 * MINUTO_MS;

		const res = calcolaAggiornamentiCachePalestre(
			[1, 2, 3],
			[
				{
					idPalestra: 2,
					createdAt: new Date(recenteMs),
					ttlMinuti: 120,
					affollamento: 20,
					utenteTrustScore: 0.9
				},
				{
					idPalestra: 2,
					createdAt: new Date(vecchiaAttivaMs),
					ttlMinuti: 120,
					affollamento: 80,
					utenteTrustScore: 0.5
				},
				// Palestra 3 ha solo una segnalazione già oltre TTL (non dovrebbe contare)
				{
					idPalestra: 3,
					createdAt: new Date(ora - 125 * MINUTO_MS),
					ttlMinuti: 120,
					affollamento: 70,
					utenteTrustScore: 0.8
				}
			],
			ora
		);

		expect(res.daAzzerare).toEqual([1, 3]);
		expect(res.daRicalcolare).toHaveLength(1);
		expect(res.daRicalcolare[0].idPalestra).toBe(2);
		expect(res.daRicalcolare[0].livelloAttuale).toBe('POCO_AFFOLLATA');
		expect(res.daRicalcolare[0].ultimoAggiornamento.getTime()).toBe(recenteMs);
	});
});
