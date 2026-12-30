import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ottieniStoricoPalestraServer, parsePalestraId } from '#lib/server/services/palestre.ts';

export const GET: RequestHandler = async ({ params, url }) => {
	const palestraId = parsePalestraId(params.id);
	if (!palestraId) {
		return json({ errore: 'Palestra non trovata.' }, { status: 404 });
	}

	const giornoParam = url.searchParams.get('giorno');
	let giornoSettimana: number | undefined;
	if (giornoParam !== null) {
		const parsed = Number(giornoParam);
		if (!Number.isInteger(parsed) || parsed < 0 || parsed > 6) {
			return json(
				{
					errore:
						'Il parametro giorno deve essere un intero compreso tra 0 (Lunedì) e 6 (Domenica).'
				},
				{ status: 400 }
			);
		}
		giornoSettimana = parsed;
	}

	const fasce = await ottieniStoricoPalestraServer(palestraId, giornoSettimana);
	if (!fasce) {
		return json({ errore: 'Palestra non trovata.' }, { status: 404 });
	}

	return json(
		{
			palestraId: String(palestraId),
			giornoSettimana: giornoSettimana ?? null,
			fasce
		},
		{
			headers: { 'cache-control': 'no-store' }
		}
	);
};
