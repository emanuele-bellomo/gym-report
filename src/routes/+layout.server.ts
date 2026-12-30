import type { LayoutServerLoad } from './$types';
import { caricaProfiloUtente } from '#lib/server/services/profilo.ts';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) {
		return { utente: null };
	}

	const utente = await caricaProfiloUtente(locals.user.id, locals.user.email);
	return { utente };
};
