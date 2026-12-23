import { MINUTO_MS } from '#lib/domain/constants.ts';

export function cn(...classes: (string | false | null | undefined)[]): string {
	return classes.filter(Boolean).join(' ');
}

const kmFormatter = new Intl.NumberFormat('it-IT', {
	maximumFractionDigits: 1,
	style: 'unit',
	unit: 'kilometer'
});

const dateTimeFormatter = new Intl.DateTimeFormat('it-IT', {
	dateStyle: 'medium',
	timeStyle: 'short',
	timeZone: 'Europe/Rome'
});

export function formatKm(km: number): string {
	return kmFormatter.format(km);
}

export function formatDateTime(timestampMs: number): string {
	return dateTimeFormatter.format(timestampMs);
}

export function formatTempoTrascorso(timestampMs: number | null, oraMs: number): string {
	if (timestampMs === null) return 'Nessun dato recente (ultimi 120 min)';
	const minuti = Math.floor(Math.max(0, oraMs - timestampMs) / MINUTO_MS);
	if (minuti <= 0) return 'Aggiornato adesso';
	if (minuti === 1) return '1 min fa';
	return `${minuti} min fa`;
}

export function formatOra(ora: number): string {
	return `${String(ora % 24).padStart(2, '0')}:00`;
}
