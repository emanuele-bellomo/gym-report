import { describe, expect, it } from 'vitest';
import {
	calcolaIndiceAggregato,
	calcolaPesoTemporale,
	calcolaStatoPalestra,
	isSegnalazioneValida,
	italySlot,
	mappaLivello,
	normalizzaStatoLive
} from './affollamento.ts';
import { MINUTO_MS, TTL_SEGNALAZIONE_MINUTI } from './constants.ts';
import {
	calcolaAggiornamentoSettimana,
	calcolaCooldownMs,
	calcolaLivello,
	calcolaNuovoTrustScore,
	calcolaTrustScorePeer,
	calcolaXP,
	normalizzaStreakPerLettura,
	settimanaAttivaIso,
	valutaBadgeSbloccabili,
	verificaContenutoNote
} from './gamification.ts';
import { calcolaDistanzaHaversine, calcolaDistanzaKm, verificaProssimita } from './geofencing.ts';
import type { Segnalazione } from '#lib/types/domain.ts';

function creaSegnalazione(overrides: Partial<Segnalazione>): Segnalazione {
	return {
		id: 'test-1',
		palestraId: '1',
		palestraNome: 'Virgin Active Bari',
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
	it('restituisce 0 metri per coordinate identiche ed è simmetrica', () => {
		const d0 = calcolaDistanzaHaversine(41.1253, 16.8661, 41.1253, 16.8661);
		expect(d0).toBeCloseTo(0, 5);

		const dAB = calcolaDistanzaHaversine(41.1253, 16.8661, 45.4642, 9.19);
		const dBA = calcolaDistanzaHaversine(45.4642, 9.19, 41.1253, 16.8661);
		expect(dAB).toBeCloseTo(dBA, 5);
		// Bari -> Milano ~ 787 km
		const km = calcolaDistanzaKm(
			{ latitudine: 41.1253, longitudine: 16.8661 },
			{ latitudine: 45.4642, longitudine: 9.19 }
		);
		expect(km).toBeGreaterThan(780);
		expect(km).toBeLessThan(795);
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

describe('ServizioAffollamento (decadimento esponenziale, TTL e fuso orario)', () => {
	it('dimezza il peso temporale esattamente dopo T_1/2 = 30 minuti', () => {
		const t0 = 1_700_000_000_000;
		expect(calcolaPesoTemporale(t0, t0)).toBeCloseTo(1, 5);
		expect(calcolaPesoTemporale(t0, t0 + 30 * MINUTO_MS)).toBeCloseTo(0.5, 5);
		expect(calcolaPesoTemporale(t0, t0 + 60 * MINUTO_MS)).toBeCloseTo(0.25, 5);
		expect(calcolaPesoTemporale(t0, t0 + 120 * MINUTO_MS)).toBeCloseTo(0.0625, 4);
	});

	it('esclude le segnalazioni oltre il TTL di 120 minuti o nel futuro', () => {
		const ora = 1_700_000_000_000;
		const attiva = creaSegnalazione({ timestamp: ora - 119 * MINUTO_MS });
		const scaduta = creaSegnalazione({ timestamp: ora - 120 * MINUTO_MS });
		const futura = creaSegnalazione({ timestamp: ora + MINUTO_MS });

		expect(isSegnalazioneValida(attiva, ora)).toBe(true);
		expect(isSegnalazioneValida(scaduta, ora)).toBe(false);
		expect(isSegnalazioneValida(futura, ora)).toBe(false);
		expect(calcolaIndiceAggregato([scaduta], ora)).toBeNull();
	});

	it('pondera C_agg(t) per decadimento temporale e Trust Score e mappa tutte le soglie di livello', () => {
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

		expect(mappaLivello(0)).toBe('LIBERA');
		expect(mappaLivello(25)).toBe('LIBERA');
		expect(mappaLivello(26)).toBe('POCO_AFFOLLATA');
		expect(mappaLivello(50)).toBe('POCO_AFFOLLATA');
		expect(mappaLivello(51)).toBe('AFFOLLATA');
		expect(mappaLivello(75)).toBe('AFFOLLATA');
		expect(mappaLivello(76)).toBe('PIENA');
		expect(mappaLivello(100)).toBe('PIENA');
	});

	it('calcola correttamente giorno e ora locali italiani (Europe/Rome CET e CEST)', () => {
		// Domenica 2026-01-11 23:30 UTC -> Lunedì 2026-01-12 00:30 CET (day = 0, hour = 0)
		const inverno = italySlot(Date.UTC(2026, 0, 11, 23, 30));
		expect(inverno.day).toBe(0);
		expect(inverno.hour).toBe(0);

		// Mercoledì 2026-07-15 16:00 UTC -> Mercoledì 18:00 CEST (day = 2, hour = 18)
		const estate = italySlot(Date.UTC(2026, 6, 15, 16, 0));
		expect(estate.day).toBe(2);
		expect(estate.hour).toBe(18);
	});

	it('normalizzaStatoLive azzera lo stato live allo scadere dei 120 minuti (RF-12)', () => {
		const t0 = 1_700_000_000_000;
		const statoIniziale = {
			indiceAggregato: 64,
			livelloAttuale: 'AFFOLLATA' as const,
			ultimoAggiornamento: t0,
			segnalazioniValideCount: 2,
			assenzaDatiRecenti: false,
			sorgenteRecente: 'sessione' as const,
			microAree: [
				{
					microArea: { id: '1', nome: 'Sala pesi', tipo: 'SALA_PESI' as const },
					stato: 'AFFOLLATA' as const
				}
			],
			microclima: { aerazione: 2 as const }
		};

		// Entro 120 min: invariato (stesso riferimento)
		const primaDellaScadenza = normalizzaStatoLive(statoIniziale, t0 + 119 * MINUTO_MS);
		expect(primaDellaScadenza).toBe(statoIniziale);

		// A 120 min esatti: scatta RF-12 (assenza dati recenti)
		const scaduto = normalizzaStatoLive(statoIniziale, t0 + 120 * MINUTO_MS);
		expect(scaduto.assenzaDatiRecenti).toBe(true);
		expect(scaduto.indiceAggregato).toBeNull();
		expect(scaduto.livelloAttuale).toBeNull();
		expect(scaduto.ultimoAggiornamento).toBeNull();
		expect(scaduto.segnalazioniValideCount).toBe(0);
		expect(scaduto.microAree).toEqual([
			{ microArea: { id: '1', nome: 'Sala pesi', tipo: 'SALA_PESI' }, stato: null }
		]);
		expect(scaduto.microclima).toEqual({});
	});

	it('calcolaStatoPalestra abbina le micro-aree per microAreaId anche con più aree dello stesso tipo', () => {
		const ora = 1_700_000_000_000;
		const palestraMultiSale = {
			id: '1',
			nome: 'Fit Club',
			indirizzo: 'Via Roma 1',
			comune: 'Bari',
			codiceComune: '072006',
			regione: 'Puglia',
			latitudine: 41.12,
			longitudine: 16.86,
			indiceAffollamento: null,
			livelloAttuale: null,
			microAree: [
				{ id: '10', nome: 'Sala corsi 1', tipo: 'SALE_CORSI' as const },
				{ id: '11', nome: 'Sala corsi 2', tipo: 'SALE_CORSI' as const }
			]
		};
		const report = creaSegnalazione({
			timestamp: ora - 5 * MINUTO_MS,
			microAree: [
				{ microAreaId: '10', tipo: 'SALE_CORSI', stato: 'LIBERA' },
				{ microAreaId: '11', tipo: 'SALE_CORSI', stato: 'PIENA' }
			]
		});

		const stato = calcolaStatoPalestra(palestraMultiSale, [report], ora);
		expect(stato.microAree.map((m) => [m.microArea.id, m.stato])).toEqual([
			['10', 'LIBERA'],
			['11', 'PIENA']
		]);
	});
});

describe('MotoreGamification (Trust Score, XP, Streak settimanale, Badge e Rate Limit)', () => {
	it('aggiorna il Trust Score con alfa = 0.85 e rispetta i limiti [0.1, 1.0]', () => {
		expect(calcolaNuovoTrustScore(0.5, 60, 60)).toBeCloseTo(0.575, 3);
		expect(calcolaNuovoTrustScore(0.5, 100, 0)).toBeCloseTo(0.425, 3);
		expect(calcolaNuovoTrustScore(0.1, 100, 0)).toBe(0.1);
		expect(calcolaNuovoTrustScore(1.0, 50, 50)).toBe(1.0);
	});

	it('applica peer cross-validation senza self-bias sul Trust Score (RF-20)', () => {
		const ora = 1_700_000_000_000;
		const proprioAppenaInviato = creaSegnalazione({
			id: 's-self-now',
			utenteId: 'u1',
			timestamp: ora,
			affollamento: 100,
			utenteTrustScore: 0.5
		});
		const proprioPrecedente = creaSegnalazione({
			id: 's-self-prev',
			utenteId: 'u1',
			timestamp: ora - 45 * MINUTO_MS,
			affollamento: 100,
			utenteTrustScore: 0.5
		});

		// Nessun report di altri utenti: il Trust Score non viene gonfiato dal proprio report
		const senzaPeer = calcolaTrustScorePeer(
			0.5,
			100,
			'u1',
			[proprioAppenaInviato, proprioPrecedente],
			ora
		);
		expect(senzaPeer).toEqual({ nuovoTrustScore: 0.5, cAggPeer: null });

		// Con un peer decaduto (60 min fa, 20%) e un report spam (100%):
		// cAggPeer deve restare 20 (senza contaminazione del report u1) e abbassare il Trust Score
		const peerDecaduto = creaSegnalazione({
			id: 's-peer-1',
			utenteId: 'u2',
			timestamp: ora - 60 * MINUTO_MS,
			affollamento: 20,
			utenteTrustScore: 0.5
		});
		const spamControPeer = calcolaTrustScorePeer(
			0.5,
			100,
			'u1',
			[proprioAppenaInviato, peerDecaduto],
			ora
		);
		expect(spamControPeer.cAggPeer).toBe(20);
		// 0.85 * 0.5 + 0.15 * (1 - 0.8) = 0.455
		expect(spamControPeer.nuovoTrustScore).toBeCloseTo(0.455, 3);

		// Con peer scaduto (>=120 min): escluso, Trust Score invariato
		const peerScaduto = creaSegnalazione({
			id: 's-peer-old',
			utenteId: 'u2',
			timestamp: ora - 120 * MINUTO_MS,
			affollamento: 20
		});
		expect(calcolaTrustScorePeer(0.5, 100, 'u1', [proprioAppenaInviato, peerScaduto], ora)).toEqual(
			{ nuovoTrustScore: 0.5, cAggPeer: null }
		);
	});

	it('applica i moltiplicatori XP per tutte le combinazioni e calcola il livello (RF-18 / RF-19)', () => {
		expect(calcolaXP({}).xpTotali).toBe(10);
		expect(calcolaXP({ note: 'breve' }).xpTotali).toBe(10);
		expect(calcolaXP({ note: 'Panche libere ora' }).xpTotali).toBe(12);
		expect(
			calcolaXP({
				microAree: [{ microAreaId: '1', tipo: 'SALA_PESI', stato: 'LIBERA' }],
				clima: { aerazione: 3 }
			}).xpTotali
		).toBe(20);

		const completo = calcolaXP({
			microAree: [{ microAreaId: '1', tipo: 'SALA_PESI', stato: 'LIBERA' }],
			clima: { aerazione: 3 },
			note: 'Nota descrittiva lunga',
			fotoUrl: 'https://example.supabase.co/storage/v1/object/public/segnalazioni/x.webp'
		});
		expect(completo.xpTotali).toBe(25);
		expect(completo.moltiplicatore).toBe(2.5);

		expect(calcolaLivello(0)).toBe(1);
		expect(calcolaLivello(99)).toBe(1);
		expect(calcolaLivello(100)).toBe(2);
		expect(calcolaLivello(250)).toBe(3);
	});

	it('gestisce ultima_settimana_attiva, streak consecutiva e azzeramento dopo inattività (RF-21)', () => {
		const lun1 = Date.UTC(2026, 2, 2, 12, 0); // 2026-03-02 (Lunedì)
		const mer1 = Date.UTC(2026, 2, 4, 18, 0); // stessa settimana
		const mar2 = Date.UTC(2026, 2, 10, 10, 0); // settimana successiva (lunedì 2026-03-09)
		const lun4 = Date.UTC(2026, 2, 23, 10, 0); // 2 settimane dopo (buco di 1 settimana)

		expect(settimanaAttivaIso(lun1)).toBe('2026-03-02');

		// Prima segnalazione in assoluto
		const s1 = calcolaAggiornamentoSettimana(
			{ ultimaSettimanaAttiva: null, streakSettimanale: 0, segnalazioniSettimana: 0 },
			lun1
		);
		expect(s1).toEqual({
			ultimaSettimanaAttiva: '2026-03-02',
			streakSettimanale: 1,
			segnalazioniSettimana: 1
		});

		// Seconda segnalazione nella stessa settimana: streak invariata, contatore settimanale +1
		const s2 = calcolaAggiornamentoSettimana(s1, mer1);
		expect(s2).toEqual({
			ultimaSettimanaAttiva: '2026-03-02',
			streakSettimanale: 1,
			segnalazioniSettimana: 2
		});

		// Lettura nella settimana successiva prima di segnalare: streak mantenuta, settimanali = 0
		expect(normalizzaStreakPerLettura(s2, mar2)).toEqual({
			streakSettimanale: 1,
			segnalazioniSettimana: 0
		});

		// Invio nella settimana successiva: streak sale a 2, settimanali = 1
		const s3 = calcolaAggiornamentoSettimana(s2, mar2);
		expect(s3).toEqual({
			ultimaSettimanaAttiva: '2026-03-09',
			streakSettimanale: 2,
			segnalazioniSettimana: 1
		});

		// Lettura dopo aver saltato una settimana intera: tutto azzerato
		expect(normalizzaStreakPerLettura(s3, lun4)).toEqual({
			streakSettimanale: 0,
			segnalazioniSettimana: 0
		});

		// Ripresa dopo pausa: streak riparte da 1
		const s4 = calcolaAggiornamentoSettimana(s3, lun4);
		expect(s4).toEqual({
			ultimaSettimanaAttiva: '2026-03-23',
			streakSettimanale: 1,
			segnalazioniSettimana: 1
		});
	});

	it('valuta i badge sbloccabili e applica rate limit 30 min e filtro note (RF-17 / RF-22)', () => {
		const ora = 1_700_000_000_000;
		const recente = creaSegnalazione({ timestamp: ora - 10 * MINUTO_MS });

		expect(calcolaCooldownMs([recente], 'u1', '1', ora)).toBe(20 * MINUTO_MS);
		expect(calcolaCooldownMs([recente], 'u1', '2', ora)).toBe(0);
		expect(verificaContenutoNote('Sala pesi tranquilla, rack liberi')).toBe(true);
		expect(verificaContenutoNote('Scrivimi su https://spam.example')).toBe(false);

		const sbloccati = valutaBadgeSbloccabili(
			{ puntiXP: 110, streakSettimanale: 3, badgeIds: ['prima-segnalazione'] },
			5
		);
		expect(sbloccati.map((b) => b.id)).toEqual(['occhio-alla-sala', 'costanza-settimanale']);

		// Semantica AND su badge con più soglie (coerente con selezionaNuoviBadgeDaCatalogo)
		const badgeCombinato = [
			{
				id: 'veterano',
				nome: 'Veterano',
				descrizione: '100 XP e streak 3',
				icona: 'shield' as const,
				sogliaXP: 100,
				sogliaStreak: 3
			}
		];
		expect(
			valutaBadgeSbloccabili(
				{ puntiXP: 150, streakSettimanale: 2, badgeIds: [] },
				10,
				badgeCombinato
			)
		).toEqual([]);
		expect(
			valutaBadgeSbloccabili(
				{ puntiXP: 150, streakSettimanale: 3, badgeIds: [] },
				10,
				badgeCombinato
			).map((b) => b.id)
		).toEqual(['veterano']);
	});
});
