import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { caricaSegnalazioniUtente } from '#lib/server/services/profilo.ts';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json({ errore: 'Autenticazione richiesta.' }, { status: 401 });
	}

	const segnalazioni = await caricaSegnalazioniUtente(locals.user.id);
	return json({ segnalazioni });
};
