import type { PageServerLoad } from './$types';
import { cercaPalestreServer } from '#lib/server/services/palestre.ts';
import { caricaSegnalazioniUtente } from '#lib/server/services/profilo.ts';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	if (!locals.user) {
		return { segnalazioniRecenti: [], palestreCatalogo: [], timestamp: Date.now() };
	}

	const oraMs = Date.now();
	const [segnalazioniRecenti, palestreCatalogo] = await Promise.all([
		caricaSegnalazioniUtente(locals.user.id, 3),
		cercaPalestreServer({ oraMs })
	]);
	const maxReportTs = segnalazioniRecenti.reduce((max, s) => Math.max(max, s.timestamp), 0);
	const timestamp = Math.max(Date.now(), oraMs, maxReportTs);

	return { segnalazioniRecenti, palestreCatalogo, timestamp };
};
