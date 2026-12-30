import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	cercaPalestreServer,
	type OrdinamentoPalestreServer
} from '#lib/server/services/palestre.ts';
import type { CoordinateGPS, LivelloAffollamento } from '#lib/types/domain.ts';

const LIVELLI_VALIDI = new Set<string>(['TUTTE', 'LIBERA', 'POCO_AFFOLLATA', 'AFFOLLATA', 'PIENA']);

const ORDINAMENTI_VALIDI = new Set<string>([
	'consigliate',
	'piu-vicine',
	'meno-affollate',
	'piu-recenti'
]);

export const GET: RequestHandler = async ({ url }) => {
	const query = url.searchParams.get('q')?.trim() || undefined;
	const comune = url.searchParams.get('comune')?.trim() || undefined;
	const codiceComune = url.searchParams.get('codiceComune')?.trim() || undefined;
	const latParam = url.searchParams.get('lat');
	const lonParam = url.searchParams.get('lon');
	const raggioParam = url.searchParams.get('raggioKm');
	const livelloParam = url.searchParams.get('livello') ?? 'TUTTE';
	const ordinaParam = url.searchParams.get('ordina') ?? 'consigliate';

	let posizione: CoordinateGPS | null = null;
	if (latParam !== null || lonParam !== null) {
		if (latParam === null || lonParam === null) {
			return json(
				{ errore: 'Specifica entrambi i parametri lat e lon per la ricerca GPS.' },
				{ status: 400 }
			);
		}
		const latitudine = Number(latParam);
		const longitudine = Number(lonParam);
		if (
			!Number.isFinite(latitudine) ||
			!Number.isFinite(longitudine) ||
			latitudine < -90 ||
			latitudine > 90 ||
			longitudine < -180 ||
			longitudine > 180
		) {
			return json({ errore: 'Coordinate GPS non valide.' }, { status: 400 });
		}
		posizione = { latitudine, longitudine };
	}

	let raggioKm: number | undefined;
	if (raggioParam !== null) {
		const parsed = Number(raggioParam);
		if (!Number.isFinite(parsed) || parsed <= 0) {
			return json({ errore: 'Parametro raggioKm non valido.' }, { status: 400 });
		}
		raggioKm = parsed;
	}

	if (!LIVELLI_VALIDI.has(livelloParam)) {
		return json({ errore: 'Filtro livello non valido.' }, { status: 400 });
	}
	if (!ORDINAMENTI_VALIDI.has(ordinaParam)) {
		return json({ errore: 'Criterio di ordinamento non valido.' }, { status: 400 });
	}

	const timestamp = Date.now();
	const palestre = await cercaPalestreServer({
		query,
		comune,
		codiceComune,
		posizione,
		raggioKm,
		filtroLivello: livelloParam as LivelloAffollamento | 'TUTTE',
		ordinamento: ordinaParam as OrdinamentoPalestreServer,
		oraMs: timestamp
	});

	return json(
		{
			palestre,
			totale: palestre.length,
			timestamp
		},
		{
			headers: { 'cache-control': 'no-store' }
		}
	);
};
