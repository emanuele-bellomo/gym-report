import { describe, expect, it } from 'vitest';
import type { BadgeRow } from '#lib/server/db/schema.ts';
import {
	risolviValutazioniMicroAree,
	selezionaNuoviBadgeDaCatalogo,
	validaPayloadSegnalazione
} from './segnalazioni.ts';
import { creaHeadersStorage } from './storage.ts';

const CATALOGO_BADGE_TEST: BadgeRow[] = [
	{
		id: 1,
		codice: 'prima-segnalazione',
		nome: 'Prima segnalazione',
		descrizione: 'Primo report',
		icona: 'check',
		sogliaXp: null,
		sogliaStreak: null,
		sogliaSegnalazioni: 1
	},
	{
		id: 2,
		codice: 'occhio-alla-sala',
		nome: 'Occhio alla sala',
		descrizione: '100 XP',
		icona: 'flag',
		sogliaXp: 100,
		sogliaStreak: null,
		sogliaSegnalazioni: null
	},
	{
		id: 3,
		codice: 'costanza-settimanale',
		nome: 'Tre settimane di fila',
		descrizione: 'Streak 3',
		icona: 'flame',
		sogliaXp: null,
		sogliaStreak: 3,
		sogliaSegnalazioni: null
	},
	{
		id: 4,
		codice: 'reporter-esperto',
		nome: 'Reporter esperto',
		descrizione: '250 XP',
		icona: 'bolt',
		sogliaXp: 250,
		sogliaStreak: null,
		sogliaSegnalazioni: null
	}
];

describe('validaPayloadSegnalazione', () => {
	it('valida e normalizza un payload completo valido', () => {
		const res = validaPayloadSegnalazione({
			palestraId: '7',
			latU: '41.1253',
			lonU: 16.8661,
			affollamento: 64.6,
			microAree: [{ microAreaId: '12', stato: 'AFFOLLATA', note: '  Rack   occupati  ' }],
			clima: { aerazione: 3, igiene: 2, rumore: 1 },
			note: '  Sala pesi   piena\n\n\nma cardio libero  '
		});

		expect(res.ok).toBe(true);
		if (res.ok) {
			expect(res.data.palestraId).toBe(7);
			expect(res.data.affollamento).toBe(65);
			expect(res.data.microAree).toEqual([
				{ microAreaId: 12, tipo: undefined, stato: 'AFFOLLATA', note: 'Rack occupati' }
			]);
			expect(res.data.clima).toEqual({ aerazione: 3, igiene: 2, rumore: 1 });
			expect(res.data.note).toBe('Sala pesi piena\n\nma cardio libero');
		}
	});

	it('rifiuta coordinate mancanti/fuori range, affollamento fuori [0,100] e microclima fuori [1,3]', () => {
		const noGps = validaPayloadSegnalazione({ palestraId: 1, affollamento: 50 });
		expect(noGps.ok).toBe(false);

		const badLat = validaPayloadSegnalazione({
			palestraId: 1,
			latU: 95,
			lonU: 16.8,
			affollamento: 50
		});
		expect(badLat.ok).toBe(false);

		const badCrowd = validaPayloadSegnalazione({
			palestraId: 1,
			latU: 41.1,
			lonU: 16.8,
			affollamento: 105
		});
		expect(badCrowd.ok).toBe(false);

		const badClima = validaPayloadSegnalazione({
			palestraId: 1,
			latU: 41.1,
			lonU: 16.8,
			affollamento: 50,
			clima: { aerazione: 4 }
		});
		expect(badClima.ok).toBe(false);
	});
});

describe('risolviValutazioniMicroAree', () => {
	const microAreePalestra = [
		{ id: 10, tipo: 'SALA_PESI' as const },
		{ id: 11, tipo: 'AREA_CARDIO' as const },
		{ id: 12, tipo: 'SALE_CORSI' as const },
		{ id: 13, tipo: 'SPOGLIATOI' as const }
	];

	it('risolve correttamente sia per microAreaId sia per tipo univoco', () => {
		const res = risolviValutazioniMicroAree(
			[
				{ microAreaId: 10, stato: 'AFFOLLATA', note: null },
				{ tipo: 'AREA_CARDIO', stato: 'LIBERA', note: 'Tapis roulant liberi' }
			],
			microAreePalestra
		);

		expect(res.ok).toBe(true);
		if (res.ok) {
			expect(res.valutazioni).toEqual([
				{ idMicroArea: 10, tipo: 'SALA_PESI', stato: 'AFFOLLATA', note: null },
				{ idMicroArea: 11, tipo: 'AREA_CARDIO', stato: 'LIBERA', note: 'Tapis roulant liberi' }
			]);
		}
	});

	it('rifiuta micro-aree di altre palestre, duplicati o tipo incoerente', () => {
		const estranea = risolviValutazioniMicroAree(
			[{ microAreaId: 999, stato: 'LIBERA', note: null }],
			microAreePalestra
		);
		expect(estranea.ok).toBe(false);

		const duplicata = risolviValutazioniMicroAree(
			[
				{ microAreaId: 10, stato: 'LIBERA', note: null },
				{ tipo: 'SALA_PESI', stato: 'PIENA', note: null }
			],
			microAreePalestra
		);
		expect(duplicata.ok).toBe(false);

		const incoerente = risolviValutazioniMicroAree(
			[{ microAreaId: 10, tipo: 'SPOGLIATOI', stato: 'LIBERA', note: null }],
			microAreePalestra
		);
		expect(incoerente.ok).toBe(false);
	});
});

describe('selezionaNuoviBadgeDaCatalogo', () => {
	it('sblocca solo i badge raggiunti e non ancora assegnati', () => {
		const prima = selezionaNuoviBadgeDaCatalogo(CATALOGO_BADGE_TEST, new Set(), {
			puntiXP: 15,
			streakSettimanale: 1,
			segnalazioniTotali: 1
		});
		expect(prima.map((b) => b.codice)).toEqual(['prima-segnalazione']);

		const successivi = selezionaNuoviBadgeDaCatalogo(CATALOGO_BADGE_TEST, new Set([1]), {
			puntiXP: 110,
			streakSettimanale: 3,
			segnalazioniTotali: 6
		});
		expect(successivi.map((b) => b.codice)).toEqual(['occhio-alla-sala', 'costanza-settimanale']);
	});
});

describe('creaHeadersStorage (compatibilità sb_secret_ e JWT legacy)', () => {
	it('invia solo apikey per chiavi moderne sb_secret_ senza Authorization Bearer', () => {
		const headers = creaHeadersStorage('sb_secret_abc123', { 'Content-Type': 'image/jpeg' });
		expect(headers).toEqual({
			apikey: 'sb_secret_abc123',
			'Content-Type': 'image/jpeg'
		});
		expect(headers.Authorization).toBeUndefined();
	});

	it('include Authorization Bearer per chiavi legacy service_role in formato JWT', () => {
		const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature';
		const headers = creaHeadersStorage(jwt);
		expect(headers).toEqual({
			apikey: jwt,
			Authorization: `Bearer ${jwt}`
		});
	});
});
