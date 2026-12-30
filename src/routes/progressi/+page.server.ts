import type { PageServerLoad } from './$types';
import { caricaCatalogoBadgeServer } from '#lib/server/services/profilo.ts';

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const badges = await caricaCatalogoBadgeServer();
	return { badges };
};
