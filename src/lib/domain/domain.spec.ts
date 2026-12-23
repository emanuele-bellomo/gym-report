import { describe, expect, it } from 'vitest';
import {
	calcolaIndiceAggregato,
	calcolaPesoTemporale,
	isSegnalazioneValida,
	mappaLivello
} from './affollamento.ts';
import { MINUTO_MS, TTL_SEGNALAZIONE_MINUTI } from './constants.ts';
import {
	calcolaCooldownMs,
	calcolaNuovoTrustScore,
	calcolaXP,
	verificaContenutoNote
} from './gamification.ts';
import { calcolaDistanzaHaversine, verificaProssimita } from './geofencing.ts';
import type { Segnalazione } from '#lib/types/domain.ts';

function creaSegnalazione(overrides: Partial<Segnalazione>): Segnalazione {
	return {
		id: 'test-1',
		palestraId: 'demo:milano-isola',
		palestraNome: 'Fit Express Milano Isola',
		utenteId: 'u1',
		utenteTrustScore: 0.5,
		timestamp: 1_000_000_000,
		affollamento: 50,
		microAree: [],
		ttlMinuti: TTL_SEGNALAZIONE_MINUTI,
		sorgente: 'sessione',
		...overrides
	};
}

describe('ServizioGeofencing (Haversine)', () => {
	it('restituisce 0 metri per coordinate identiche', () => {
		const d = calcolaDistanzaHaversine(45.4851692, 9.1984749, 45.4851692, 9.1984749);
		expect(d).toBeCloseTo(0, 5);
	});

	it('valida correttamente una posizione entro 100 m e rifiuta oltre 100 m', () => {
		const palestra = { latitudine: 45.4851692, longitudine: 9.1984749 };
		const vicino = verificaProssimita(45.4854, 9.1986, palestra);
		const lontano = verificaProssimita(45.487, 9.201, palestra);

		expect(vicino.valido).toBe(true);
		expect(vicino.distanzaMetri).toBeLessThanOrEqual(100);
		expect(lontano.valido).toBe(false);
		expect(lontano.distanzaMetri).toBeGreaterThan(100);
	});
});

describe('ServizioAffollamento (decadimento esponenziale e TTL)', () => {
	it('dimezza il peso temporale esattamente dopo T_1/2 = 30 minuti', () => {
		const t0 = 1_700_000_000_000;
		expect(calcolaPesoTemporale(t0, t0)).toBeCloseTo(1, 5);
		expect(calcolaPesoTemporale(t0, t0 + 30 * MINUTO_MS)).toBeCloseTo(0.5, 5);
		expect(calcolaPesoTemporale(t0, t0 + 120 * MINUTO_MS)).toBeCloseTo(0.0625, 4);
	});

	it('esclude le segnalazioni oltre il TTL di 120 minuti', () => {
		const ora = 1_700_000_000_000;
		const attiva = creaSegnalazione({ timestamp: ora - 119 * MINUTO_MS });
		const scaduta = creaSegnalazione({ timestamp: ora - 120 * MINUTO_MS });

		expect(isSegnalazioneValida(attiva, ora)).toBe(true);
		expect(isSegnalazioneValida(scaduta, ora)).toBe(false);
		expect(calcolaIndiceAggregato([scaduta], ora)).toBeNull();
	});

	it('pondera C_agg(t) per decadimento temporale e Trust Score', () => {
		const ora = 1_700_000_000_000;
		const recenteAltaFiducia = creaSegnalazione({
			timestamp: ora,
			utenteTrustScore: 1.0,
			affollamento: 20
		});
		const vecchiaBassaFiducia = creaSegnalazione({
			id: 'test-2',
			timestamp: ora - 60 * MINUTO_MS, // peso temporale = 0.25
			utenteTrustScore: 0.5,
			affollamento: 100
		});

		const indice = calcolaIndiceAggregato([recenteAltaFiducia, vecchiaBassaFiducia], ora);
		// (1.0*20 + 0.125*100) / 1.125 = 28.88 -> 29
		expect(indice).toBe(29);
		expect(mappaLivello(indice!)).toBe('POCO_AFFOLLATA');
	});
});

describe('MotoreGamification (Trust Score, XP, Rate Limit e Moderazione)', () => {
	it('aggiorna il Trust Score con alfa = 0.85 tramite peer cross-validation', () => {
		const preciso = calcolaNuovoTrustScore(0.5, 60, 60);
		expect(preciso).toBeCloseTo(0.575, 3);

		const impreciso = calcolaNuovoTrustScore(0.5, 100, 0);
		expect(impreciso).toBeCloseTo(0.425, 3);
	});

	it('applica i moltiplicatori XP per report completi (RF-18 / RF-19)', () => {
		const base = calcolaXP({});
		const completo = calcolaXP({
			microAree: [{ microAreaId: 'a1', tipo: 'SALA_PESI', stato: 'LIBERA' }],
			clima: { aerazione: 3 },
			fotoUrl: 'data:image/webp;base64,abc'
		});

		expect(base.xpTotali).toBe(10);
		expect(completo.xpTotali).toBe(25);
		expect(completo.moltiplicatore).toBe(2.5);
	});

	it('applica il rate limit di 30 minuti per utente e palestra e filtra note vietate', () => {
		const ora = 1_700_000_000_000;
		const recente = creaSegnalazione({ timestamp: ora - 10 * MINUTO_MS });

		expect(calcolaCooldownMs([recente], 'u1', 'demo:milano-isola', ora)).toBe(20 * MINUTO_MS);
		expect(calcolaCooldownMs([recente], 'u1', 'demo:roma-boccea', ora)).toBe(0);
		expect(verificaContenutoNote('Sala pesi tranquilla, rack liberi')).toBe(true);
		expect(verificaContenutoNote('Scrivimi su https://spam.example')).toBe(false);
	});
});
