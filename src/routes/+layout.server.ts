import type { LayoutServerLoad } from './$types';
import { caricaProfiloUtente } from '#lib/server/services/profilo.ts';

export const load: LayoutServerLoad = async ({ locals }) => {
	const serverNowMs = Date.now();
	if (!locals.user) {
		return { utente: null, serverNowMs };
	}

	const utente = await caricaProfiloUtente(locals.user.id, locals.user.email, serverNowMs);
	return { utente, serverNowMs };
};
