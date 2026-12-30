import type { PageServerLoad } from './$types';
import { cercaPalestreServer } from '#lib/server/services/palestre.ts';
import { caricaSegnalazioniUtente } from '#lib/server/services/profilo.ts';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	if (!locals.user) {
		return { segnalazioniRecenti: [], palestreCatalogo: [] };
	}

	const [segnalazioniRecenti, palestreCatalogo] = await Promise.all([
		caricaSegnalazioniUtente(locals.user.id, 3),
		cercaPalestreServer()
	]);

	return { segnalazioniRecenti, palestreCatalogo };
};
