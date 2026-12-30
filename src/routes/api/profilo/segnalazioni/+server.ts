import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { caricaSegnalazioniUtente } from '#lib/server/services/profilo.ts';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json(
			{ errore: 'Autenticazione richiesta.' },
			{ status: 401, headers: NO_STORE_HEADERS }
		);
	}

	const segnalazioni = await caricaSegnalazioniUtente(locals.user.id);
	return json({ segnalazioni }, { headers: NO_STORE_HEADERS });
};
