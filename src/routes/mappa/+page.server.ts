import type { PageServerLoad } from './$types';
import { cercaPalestreServer } from '#lib/server/services/palestre.ts';

export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const timestamp = Date.now();
	return {
		risultati: cercaPalestreServer({ oraMs: timestamp }),
		timestamp
	};
};
