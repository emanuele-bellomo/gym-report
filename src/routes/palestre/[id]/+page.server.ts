import type { PageServerLoad } from './$types';
import { ottieniDettaglioPalestraServer, parsePalestraId } from '#lib/server/services/palestre.ts';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const palestraId = parsePalestraId(params.id);
	if (!palestraId) {
		return { dettaglio: null, timestamp: Date.now() };
	}

	const dettaglio = await ottieniDettaglioPalestraServer(palestraId);
	const maxReportTs = dettaglio
		? dettaglio.segnalazioniRecenti.reduce((max, s) => Math.max(max, s.timestamp), 0)
		: 0;
	const timestamp = Math.max(Date.now(), maxReportTs);
	return { dettaglio, timestamp };
};
