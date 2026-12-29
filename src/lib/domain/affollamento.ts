import { EMIVITA_MINUTI, MINUTO_MS, TTL_SEGNALAZIONE_MS } from './constants.ts';
import type {
	FasciaStorica,
	LivelloAffollamento,
	Palestra,
	ParametriMicroclima,
	Segnalazione,
	StatoPalestraLive
} from '#lib/types/domain.ts';

const LAMBDA_DECADIMENTO = Math.LN2 / EMIVITA_MINUTI;
const DAY_MS = 86_400_000;

const italyClock = new Intl.DateTimeFormat('en-GB', {
	timeZone: 'Europe/Rome',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	hourCycle: 'h23'
});

export function italySlot(timestampMs: number): { day: number; hour: number; monday: number } {
	const parts = Object.fromEntries(
		italyClock.formatToParts(timestampMs).map((part) => [part.type, Number(part.value)])
	);
	const date = Date.UTC(parts.year, parts.month - 1, parts.day);
	const day = (new Date(date).getUTCDay() + 6) % 7;
	return { day, hour: parts.hour, monday: date - day * DAY_MS };
}

export function isSegnalazioneValida(
	segnalazione: Pick<Segnalazione, 'timestamp' | 'ttlMinuti'>,
	oraMs: number
): boolean {
	const ttlMs = (segnalazione.ttlMinuti || TTL_SEGNALAZIONE_MS / MINUTO_MS) * MINUTO_MS;
	return segnalazione.timestamp <= oraMs && oraMs - segnalazione.timestamp < ttlMs;
}

/** Peso temporale esponenziale w(t) = e^(-lambda * deltaMinuti) con T_1/2 = 30 min. */
export function calcolaPesoTemporale(t0Ms: number, oraMs: number): number {
	const deltaMinuti = Math.max(0, (oraMs - t0Ms) / MINUTO_MS);
	return Math.exp(-LAMBDA_DECADIMENTO * deltaMinuti);
}

/** Indice aggregato C_agg(t) in [0, 100] ponderato per decadimento esponenziale e Trust Score. */
export function calcolaIndiceAggregato(
	segnalazioni: readonly Segnalazione[],
	oraMs: number
): number | null {
	const valide = segnalazioni.filter((s) => isSegnalazioneValida(s, oraMs));
	if (valide.length === 0) return null;

	let numeratore = 0;
	let denominatore = 0;

	for (const s of valide) {
		const peso = calcolaPesoTemporale(s.timestamp, oraMs) * Math.max(0.05, s.utenteTrustScore);
		numeratore += peso * s.affollamento;
		denominatore += peso;
	}

	if (denominatore === 0) return null;
	return Math.round(Math.min(100, Math.max(0, numeratore / denominatore)));
}

export function mappaLivello(indice: number): LivelloAffollamento {
	if (indice <= 25) return 'LIBERA';
	if (indice <= 50) return 'POCO_AFFOLLATA';
	if (indice <= 75) return 'AFFOLLATA';
	return 'PIENA';
}

export function calcolaStatoPalestra(
	palestra: Palestra,
	segnalazioni: readonly Segnalazione[],
	oraMs: number
): StatoPalestraLive {
	const valide = segnalazioni
		.filter((s) => s.palestraId === palestra.id && isSegnalazioneValida(s, oraMs))
		.sort((a, b) => b.timestamp - a.timestamp);

	const indiceAggregato = calcolaIndiceAggregato(valide, oraMs);
	const livelloAttuale = indiceAggregato !== null ? mappaLivello(indiceAggregato) : null;
	const piuRecente = valide[0] ?? null;

	const microAree = palestra.microAree.map((microArea) => {
		for (const s of valide) {
			const val = s.microAree.find((m) => m.tipo === microArea.tipo);
			if (val) {
				return { microArea, stato: val.stato, note: val.note };
			}
		}
		return { microArea, stato: null };
	});

	const microclima: ParametriMicroclima = {
		aerazione: valide.find((s) => s.clima?.aerazione)?.clima?.aerazione,
		igiene: valide.find((s) => s.clima?.igiene)?.clima?.igiene,
		rumore: valide.find((s) => s.clima?.rumore)?.clima?.rumore
	};

	return {
		indiceAggregato,
		livelloAttuale,
		ultimoAggiornamento: piuRecente?.timestamp ?? null,
		segnalazioniValideCount: valide.length,
		assenzaDatiRecenti: valide.length === 0,
		sorgenteRecente: piuRecente?.sorgente,
		microAree,
		microclima
	};
}

export function calcolaStoricoOrario(
	palestraId: string,
	giornoSettimana: number,
	segnalazioni: readonly Segnalazione[]
): FasciaStorica[] {
	const offset = Array.from(palestraId).reduce((tot, ch) => tot + ch.charCodeAt(0), 0);
	const isDemo = palestraId.startsWith('demo:');

	const buckets: number[][] = Array.from({ length: 24 }, (_, ora) => {
		if (!isDemo || ora < 6 || ora > 22 || (ora + giornoSettimana + offset) % 13 === 0) {
			return [];
		}
		const weekend = giornoSettimana >= 5;
		const picco = weekend ? ora >= 9 && ora <= 12 : ora >= 17 && ora <= 20;
		const base = picco ? 68 : ora >= 12 && ora <= 14 ? 46 : 20;
		return [Math.min(95, base + ((ora * 13 + giornoSettimana * 11 + offset) % 24))];
	});

	for (const s of segnalazioni) {
		if (s.palestraId !== palestraId) continue;
		const slot = italySlot(s.timestamp);
		if (slot.day === giornoSettimana) {
			buckets[slot.hour].push(s.affollamento);
		}
	}

	return buckets.map((valori, oraInizio) => ({
		giornoSettimana,
		oraInizio,
		affluenzaMedia: valori.length
			? Math.round(valori.reduce((acc, v) => acc + v, 0) / valori.length)
			: null,
		campioni: valori.length
	}));
}
