import type { PageServerLoad } from './$types';
import { cercaPalestreServer } from '#lib/server/services/palestre.ts';

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const timestamp = Date.now();
	const risultati = await cercaPalestreServer({ oraMs: timestamp });
	return { risultati, timestamp };
};
