import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ottieniDettaglioPalestraServer, parsePalestraId } from '#lib/server/services/palestre.ts';

export const GET: RequestHandler = async ({ params }) => {
	const palestraId = parsePalestraId(params.id);
	if (!palestraId) {
		return json({ errore: 'Palestra non trovata.' }, { status: 404 });
	}

	const timestamp = Date.now();
	const dettaglio = await ottieniDettaglioPalestraServer(palestraId, timestamp);
	if (!dettaglio) {
		return json({ errore: 'Palestra non trovata.' }, { status: 404 });
	}

	return json(
		{
			...dettaglio,
			timestamp
		},
		{
			headers: { 'cache-control': 'no-store' }
		}
	);
};
