import type { PageServerLoad } from './$types';
import {
	ottieniPalestraConMicroAreeServer,
	parsePalestraId
} from '#lib/server/services/palestre.ts';
import { ottieniCooldownPalestraServer } from '#lib/server/services/segnalazioni.ts';

export const load: PageServerLoad = async ({ locals, params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });

	const oraMs = Date.now();
	const palestraId = parsePalestraId(params.id);
	if (!palestraId) {
		return { palestra: null, cooldown: null, timestamp: oraMs };
	}

	const palestra = await ottieniPalestraConMicroAreeServer(palestraId);
	if (!palestra) {
		return { palestra: null, cooldown: null, timestamp: oraMs };
	}

	const cooldown = locals.user
		? await ottieniCooldownPalestraServer(locals.user.id, palestraId, oraMs)
		: null;

	return {
		palestra,
		cooldown,
		timestamp: oraMs
	};
};
