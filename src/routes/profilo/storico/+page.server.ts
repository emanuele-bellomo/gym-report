import type { PageServerLoad } from './$types';
import { caricaSegnalazioniUtente } from '#lib/server/services/profilo.ts';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	if (!locals.user) {
		return { segnalazioni: [], timestamp: Date.now() };
	}

	const segnalazioni = await caricaSegnalazioniUtente(locals.user.id, 100);
	const maxReportTs = segnalazioni.reduce((max, s) => Math.max(max, s.timestamp), 0);
	const timestamp = Math.max(Date.now(), maxReportTs);
	return { segnalazioni, timestamp };
};
