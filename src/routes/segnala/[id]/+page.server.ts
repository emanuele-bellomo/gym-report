import type { PageServerLoad } from './$types';
import { ottieniDettaglioPalestraServer, parsePalestraId } from '#lib/server/services/palestre.ts';
import { ottieniCooldownPalestraServer } from '#lib/server/services/segnalazioni.ts';

export const load: PageServerLoad = async ({ locals, params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });

	const palestraId = parsePalestraId(params.id);
	if (!palestraId) {
		return { palestra: null, cooldown: null };
	}

	const oraMs = Date.now();
	const dettaglio = await ottieniDettaglioPalestraServer(palestraId, oraMs);
	if (!dettaglio) {
		return { palestra: null, cooldown: null };
	}

	const cooldown = locals.user
		? await ottieniCooldownPalestraServer(locals.user.id, palestraId, oraMs)
		: null;

	return {
		palestra: dettaglio.palestra,
		cooldown
	};
};
