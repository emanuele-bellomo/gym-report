import type { CoordinateGPS } from '#lib/types/domain.ts';

export interface RisultatoGPS {
	ok: boolean;
	coordinate?: CoordinateGPS;
	accuratezzaMetri?: number;
	errore?: string;
}

/** Implementazione browser di IModuloGPS tramite Web Geolocation API (RNF-05 / RNF-10). */
export function richiediCoordinateGPS(timeoutMs = 10_000): Promise<RisultatoGPS> {
	if (typeof navigator === 'undefined' || !navigator.geolocation) {
		return Promise.resolve({
			ok: false,
			errore:
				'GPS non disponibile su questo dispositivo o browser. Puoi comunque consultare i dati.'
		});
	}

	return new Promise((resolve) => {
		navigator.geolocation.getCurrentPosition(
			({ coords }) => {
				resolve({
					ok: true,
					coordinate: {
						latitudine: coords.latitude,
						longitudine: coords.longitude
					},
					accuratezzaMetri: coords.accuracy
				});
			},
			(err) => {
				const messaggio =
					err.code === err.PERMISSION_DENIED
						? 'Permesso GPS negato. La piattaforma resta attiva in modalità sola consultazione.'
						: 'Posizione GPS non disponibile al momento. Controlla il segnale e riprova.';
				resolve({ ok: false, errore: messaggio });
			},
			{ enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 }
		);
	});
}
