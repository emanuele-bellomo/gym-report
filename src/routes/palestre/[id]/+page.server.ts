import type { PageServerLoad } from './$types';
import { ottieniDettaglioPalestraServer, parsePalestraId } from '#lib/server/services/palestre.ts';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const palestraId = parsePalestraId(params.id);
	if (!palestraId) {
		return { dettaglio: null };
	}

	const dettaglio = await ottieniDettaglioPalestraServer(palestraId, Date.now());
	return { dettaglio };
};
