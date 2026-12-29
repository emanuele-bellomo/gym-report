import type { Badge, LivelloAffollamento, TipoMicroArea } from '#lib/types/domain.ts';

export const RAGGIO_TERRA_METRI = 6_371_000.0;
export const SOGLIA_GEOFENCING_METRI = 100.0;
export const TTL_SEGNALAZIONE_MINUTI = 120;
export const EMIVITA_MINUTI = 30;
export const RATE_LIMIT_MINUTI = 30;
export const ALFA_INERZIA = 0.85;
export const XP_BASE = 10;
export const XP_PER_LIVELLO = 100;
export const TRUST_SCORE_INIZIALE = 0.5;
export const RAGGIO_RICERCA_KM = 25;

export const MINUTO_MS = 60_000;
export const TTL_SEGNALAZIONE_MS = TTL_SEGNALAZIONE_MINUTI * MINUTO_MS;
export const RATE_LIMIT_MS = RATE_LIMIT_MINUTI * MINUTO_MS;

export interface LivelloMeta {
	livello: LivelloAffollamento;
	label: string;
	breve: string;
	descrizione: string;
	colore: string;
	bg: string;
	testo: string;
	bordo: string;
	valoreDefault: number;
	segmenti: number;
}

export const LIVELLI_AFFOLLAMENTO: readonly LivelloMeta[] = [
	{
		livello: 'LIBERA',
		label: 'Libera',
		breve: 'Libera',
		descrizione: 'Macchinari subito disponibili, zero attese',
		colore: 'var(--crowd-free)',
		bg: 'var(--crowd-free-bg)',
		testo: 'var(--crowd-free-text)',
		bordo: 'var(--crowd-free-border)',
		valoreDefault: 15,
		segmenti: 2
	},
	{
		livello: 'POCO_AFFOLLATA',
		label: 'Poco affollata',
		breve: 'Basso',
		descrizione: 'Allenamento fluido con spazio libero',
		colore: 'var(--crowd-low)',
		bg: 'var(--crowd-low-bg)',
		testo: 'var(--crowd-low-text)',
		bordo: 'var(--crowd-low-border)',
		valoreDefault: 38,
		segmenti: 4
	},
	{
		livello: 'AFFOLLATA',
		label: 'Affollata',
		breve: 'Medio',
		descrizione: 'Qualche attesa su rack e panche principali',
		colore: 'var(--crowd-busy)',
		bg: 'var(--crowd-busy-bg)',
		testo: 'var(--crowd-busy-text)',
		bordo: 'var(--crowd-busy-border)',
		valoreDefault: 65,
		segmenti: 6
	},
	{
		livello: 'PIENA',
		label: 'Piena',
		breve: 'Piena',
		descrizione: 'Picco di affluenza, attese elevate',
		colore: 'var(--crowd-full)',
		bg: 'var(--crowd-full-bg)',
		testo: 'var(--crowd-full-text)',
		bordo: 'var(--crowd-full-border)',
		valoreDefault: 90,
		segmenti: 8
	}
];

export const LIVELLO_META_MAP: Record<LivelloAffollamento, LivelloMeta> = {
	LIBERA: LIVELLI_AFFOLLAMENTO[0],
	POCO_AFFOLLATA: LIVELLI_AFFOLLAMENTO[1],
	AFFOLLATA: LIVELLI_AFFOLLAMENTO[2],
	PIENA: LIVELLI_AFFOLLAMENTO[3]
};

export const MICRO_AREE_DEFAULT: readonly { tipo: TipoMicroArea; nome: string }[] = [
	{ tipo: 'SALA_PESI', nome: 'Sala pesi' },
	{ tipo: 'AREA_CARDIO', nome: 'Area cardio' },
	{ tipo: 'SALE_CORSI', nome: 'Sale corsi' },
	{ tipo: 'SPOGLIATOI', nome: 'Spogliatoi' }
];

export const CAMPI_MICROCLIMA = [
	{ key: 'aerazione', label: 'Aerazione', opzioni: ['Scarsa', 'Adeguata', 'Ottima'] },
	{ key: 'igiene', label: 'Igiene', opzioni: ['Da migliorare', 'Adeguata', 'Ottima'] },
	{ key: 'rumore', label: 'Rumore', opzioni: ['Basso', 'Moderato', 'Alto'] }
] as const;

export const GIORNI_SETTIMANA = [
	'Lunedì',
	'Martedì',
	'Mercoledì',
	'Giovedì',
	'Venerdì',
	'Sabato',
	'Domenica'
] as const;

export const GIORNI_BREVI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'] as const;

export const BADGE_DISPONIBILI: readonly Badge[] = [
	{
		id: 'prima-segnalazione',
		nome: 'Prima segnalazione',
		descrizione: 'Invia il tuo primo report geolocalizzato alla community.',
		icona: 'check',
		sogliaSegnalazioni: 1
	},
	{
		id: 'occhio-alla-sala',
		nome: 'Occhio alla sala',
		descrizione: 'Raggiungi 100 XP contribuendo allo stato delle palestre.',
		icona: 'flag',
		sogliaXP: 100
	},
	{
		id: 'costanza-settimanale',
		nome: 'Tre settimane di fila',
		descrizione: 'Mantieni una streak attiva per almeno 3 settimane consecutive.',
		icona: 'flame',
		sogliaStreak: 3
	},
	{
		id: 'reporter-esperto',
		nome: 'Reporter esperto',
		descrizione: 'Raggiungi 250 XP con segnalazioni complete e affidabili.',
		icona: 'bolt',
		sogliaXP: 250
	}
];
