import {
	ALFA_INERZIA,
	BADGE_DISPONIBILI,
	RATE_LIMIT_MS,
	XP_BASE,
	XP_PER_LIVELLO
} from './constants.ts';
import { calcolaIndiceAggregato, italySlot } from './affollamento.ts';
import type {
	Badge,
	ParametriMicroclima,
	Segnalazione,
	UtenteRegistrato,
	ValutazioneMicroArea
} from '#lib/types/domain.ts';

const WEEK_MS = 7 * 86_400_000;

export interface DettaglioXP {
	xpBase: number;
	moltiplicatore: number;
	xpTotali: number;
	vociBonus: { label: string; xp: number }[];
}

export function calcolaXP(input: {
	microAree?: readonly ValutazioneMicroArea[];
	clima?: ParametriMicroclima;
	note?: string;
	fotoUrl?: string;
}): DettaglioXP {
	const vociBonus: { label: string; xp: number }[] = [];
	let moltiplicatore = 1.0;

	if (input.microAree && input.microAree.length > 0) {
		moltiplicatore += 0.5;
		vociBonus.push({ label: 'Dettaglio micro-aree', xp: Math.round(XP_BASE * 0.5) });
	}

	if (input.clima && (input.clima.aerazione || input.clima.igiene || input.clima.rumore)) {
		moltiplicatore += 0.5;
		vociBonus.push({ label: 'Parametri microclima', xp: Math.round(XP_BASE * 0.5) });
	}

	if (input.fotoUrl) {
		moltiplicatore += 0.5;
		vociBonus.push({ label: 'Foto ambiente', xp: Math.round(XP_BASE * 0.5) });
	} else if (input.note && input.note.trim().length >= 8) {
		moltiplicatore += 0.2;
		vociBonus.push({ label: 'Note descrittive', xp: Math.round(XP_BASE * 0.2) });
	}

	return {
		xpBase: XP_BASE,
		moltiplicatore,
		xpTotali: Math.round(XP_BASE * moltiplicatore),
		vociBonus
	};
}

/** Aggiornamento ricorsivo del Trust Score tramite peer cross-validation (alfa = 0.85). */
export function calcolaNuovoTrustScore(
	sPrecedente: number,
	cUtente: number,
	cAgg: number,
	alfa = ALFA_INERZIA
): number {
	const accuratezza = 1 - Math.min(100, Math.abs(cUtente - cAgg)) / 100;
	const prossimo = alfa * sPrecedente + (1 - alfa) * accuratezza;
	return Number(Math.min(1, Math.max(0.1, prossimo)).toFixed(3));
}

/**
 * Aggiorna il Trust Score con peer cross-validation (RF-20) escludendo le segnalazioni
 * dell'utente stesso per evitare self-bias. Se non esistono segnalazioni attive di altri
 * utenti nella finestra TTL, il Trust Score resta invariato.
 */
export function calcolaTrustScorePeer(
	sPrecedente: number,
	cUtente: number,
	utenteId: string,
	segnalazioniAttive: readonly Pick<
		Segnalazione,
		'utenteId' | 'timestamp' | 'ttlMinuti' | 'utenteTrustScore' | 'affollamento'
	>[],
	oraMs: number,
	alfa = ALFA_INERZIA
): { nuovoTrustScore: number; cAggPeer: number | null } {
	const segnalazioniPeer = segnalazioniAttive.filter((s) => s.utenteId !== utenteId);
	const cAggPeer = calcolaIndiceAggregato(segnalazioniPeer, oraMs);
	if (cAggPeer === null) {
		return { nuovoTrustScore: sPrecedente, cAggPeer: null };
	}
	return {
		nuovoTrustScore: calcolaNuovoTrustScore(sPrecedente, cUtente, cAggPeer, alfa),
		cAggPeer
	};
}

export function calcolaLivello(puntiXP: number): number {
	return Math.floor(Math.max(0, puntiXP) / XP_PER_LIVELLO) + 1;
}

export function settimanaAttivaIso(oraMs: number): string {
	return new Date(italySlot(oraMs).monday).toISOString().slice(0, 10);
}

/** Normalizza streak e contatore settimanale salvati su DB rispetto alla settimana ISO corrente (ora italiana). */
export function normalizzaStreakPerLettura(
	input: {
		ultimaSettimanaAttiva: string | null;
		streakSettimanale: number;
		segnalazioniSettimana: number;
	},
	oraMs: number
): { streakSettimanale: number; segnalazioniSettimana: number } {
	if (!input.ultimaSettimanaAttiva) {
		return { streakSettimanale: 0, segnalazioniSettimana: 0 };
	}

	const currentMondayMs = italySlot(oraMs).monday;
	const currentMondayIso = new Date(currentMondayMs).toISOString().slice(0, 10);
	const prevMondayIso = new Date(currentMondayMs - WEEK_MS).toISOString().slice(0, 10);

	if (input.ultimaSettimanaAttiva === currentMondayIso) {
		return {
			streakSettimanale: input.streakSettimanale,
			segnalazioniSettimana: input.segnalazioniSettimana
		};
	}

	if (input.ultimaSettimanaAttiva === prevMondayIso) {
		return {
			streakSettimanale: input.streakSettimanale,
			segnalazioniSettimana: 0
		};
	}

	return { streakSettimanale: 0, segnalazioniSettimana: 0 };
}

/** Calcola i nuovi contatori settimanali e streak quando l'utente invia una segnalazione valida. */
export function calcolaAggiornamentoSettimana(
	input: {
		ultimaSettimanaAttiva: string | null;
		streakSettimanale: number;
		segnalazioniSettimana: number;
	},
	oraMs: number
): {
	ultimaSettimanaAttiva: string;
	streakSettimanale: number;
	segnalazioniSettimana: number;
} {
	const currentMondayMs = italySlot(oraMs).monday;
	const currentMondayIso = new Date(currentMondayMs).toISOString().slice(0, 10);
	const prevMondayIso = new Date(currentMondayMs - WEEK_MS).toISOString().slice(0, 10);

	if (input.ultimaSettimanaAttiva === currentMondayIso) {
		return {
			ultimaSettimanaAttiva: currentMondayIso,
			streakSettimanale: Math.max(1, input.streakSettimanale),
			segnalazioniSettimana: input.segnalazioniSettimana + 1
		};
	}

	if (input.ultimaSettimanaAttiva === prevMondayIso) {
		return {
			ultimaSettimanaAttiva: currentMondayIso,
			streakSettimanale: input.streakSettimanale + 1,
			segnalazioniSettimana: 1
		};
	}

	return {
		ultimaSettimanaAttiva: currentMondayIso,
		streakSettimanale: 1,
		segnalazioniSettimana: 1
	};
}

export function calcolaStreakSettimanale(
	segnalazioni: readonly Pick<Segnalazione, 'timestamp'>[],
	oraMs: number
): number {
	const settimaneAttive = new Set(
		segnalazioni.filter((s) => s.timestamp <= oraMs).map((s) => italySlot(s.timestamp).monday)
	);
	let settimana = italySlot(oraMs).monday;
	if (!settimaneAttive.has(settimana)) {
		settimana -= WEEK_MS;
	}
	let streak = 0;
	while (settimaneAttive.has(settimana)) {
		streak += 1;
		settimana -= WEEK_MS;
	}
	return streak;
}

export function contaSegnalazioniSettimana(
	segnalazioni: readonly Pick<Segnalazione, 'timestamp'>[],
	oraMs: number
): number {
	const settimanaCorrente = italySlot(oraMs).monday;
	return segnalazioni.filter(
		(s) => s.timestamp <= oraMs && italySlot(s.timestamp).monday === settimanaCorrente
	).length;
}

/** Valuta i badge sbloccabili in semantica AND (coerente con `selezionaNuoviBadgeDaCatalogo`). */
export function valutaBadgeSbloccabili(
	utente: Pick<UtenteRegistrato, 'puntiXP' | 'streakSettimanale' | 'badgeIds'>,
	totaleSegnalazioni: number,
	catalogo: readonly Badge[] = BADGE_DISPONIBILI
): Badge[] {
	return catalogo.filter((badge) => {
		if (utente.badgeIds.includes(badge.id)) return false;

		const haAlmenoUnaSoglia =
			badge.sogliaXP !== undefined ||
			badge.sogliaStreak !== undefined ||
			badge.sogliaSegnalazioni !== undefined;
		if (!haAlmenoUnaSoglia) return false;

		if (badge.sogliaXP !== undefined && utente.puntiXP < badge.sogliaXP) return false;
		if (badge.sogliaStreak !== undefined && utente.streakSettimanale < badge.sogliaStreak) {
			return false;
		}
		if (badge.sogliaSegnalazioni !== undefined && totaleSegnalazioni < badge.sogliaSegnalazioni) {
			return false;
		}

		return true;
	});
}

export function calcolaCooldownMs(
	segnalazioni: readonly Segnalazione[],
	utenteId: string,
	palestraId: string,
	oraMs: number
): number {
	const ultimo = segnalazioni.reduce(
		(max, s) =>
			s.utenteId === utenteId && s.palestraId === palestraId ? Math.max(max, s.timestamp) : max,
		-Infinity
	);
	return Math.max(0, ultimo + RATE_LIMIT_MS - oraMs);
}

/** Restituisce il motivo specifico se la nota viola le regole di moderazione, altrimenti null. */
export function motivoModerazioneNote(note: string): string | null {
	if (!note.trim()) return null;
	const normalizzato = note.normalize('NFKC').toLocaleLowerCase('it');
	if (/(?:https?:\/\/|www\.)/iu.test(normalizzato)) {
		return 'Rimuovi link o indirizzi web dalla nota.';
	}
	if (/(?:\b[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\+?\d[\s().-]*){9,}\b)/iu.test(normalizzato)) {
		return 'Rimuovi email o numeri di telefono dalla nota.';
	}
	if (/\b(?:vaffanculo|stronz[oaie]|ti ammazzo|ti uccido)\b/iu.test(normalizzato)) {
		return 'Rimuovi linguaggio offensivo dalla nota.';
	}
	return null;
}

/** Controllo moderazione lato client (pre-validazione prima di IServizioModerazione backend). */
export function verificaContenutoNote(note: string): boolean {
	return motivoModerazioneNote(note) === null;
}
