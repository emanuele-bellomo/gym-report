import type { PageServerLoad } from './$types';
import { caricaSegnalazioniUtente } from '#lib/server/services/profilo.ts';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	if (!locals.user) {
		return { segnalazioni: [] };
	}

	const segnalazioni = await caricaSegnalazioniUtente(locals.user.id, 100);
	return { segnalazioni };
};
