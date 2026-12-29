import { RAGGIO_TERRA_METRI, SOGLIA_GEOFENCING_METRI } from './constants.ts';
import type { CoordinateGPS } from '#lib/types/domain.ts';

const TO_RAD = Math.PI / 180;

/** Formula di Haversine: distanza ortodromica in metri tra due coordinate WGS84. */
export function calcolaDistanzaHaversine(
	lat1: number,
	lon1: number,
	lat2: number,
	lon2: number
): number {
	const dLat = (lat2 - lat1) * TO_RAD;
	const dLon = (lon2 - lon1) * TO_RAD;
	const phi1 = lat1 * TO_RAD;
	const phi2 = lat2 * TO_RAD;

	const a = Math.sin(dLat / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLon / 2) ** 2;
	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

	return RAGGIO_TERRA_METRI * c;
}

export function calcolaDistanzaKm(a: CoordinateGPS, b: CoordinateGPS): number {
	return calcolaDistanzaHaversine(a.latitudine, a.longitudine, b.latitudine, b.longitudine) / 1000;
}

export function verificaProssimita(
	latU: number,
	lonU: number,
	destinazione: CoordinateGPS,
	sogliaMetri = SOGLIA_GEOFENCING_METRI
): { valido: boolean; distanzaMetri: number } {
	const distanzaMetri = calcolaDistanzaHaversine(
		latU,
		lonU,
		destinazione.latitudine,
		destinazione.longitudine
	);
	return {
		valido: distanzaMetri <= sogliaMetri,
		distanzaMetri
	};
}
