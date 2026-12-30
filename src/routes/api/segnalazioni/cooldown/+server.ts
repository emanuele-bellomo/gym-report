import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { RATE_LIMIT_MINUTI } from '#lib/domain/constants.ts';
import { parsePalestraId } from '#lib/server/services/palestre.ts';
import { ottieniCooldownPalestraServer } from '#lib/server/services/segnalazioni.ts';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) {
		return json(
			{ errore: 'Autenticazione richiesta.' },
			{ status: 401, headers: { 'cache-control': 'no-store' } }
		);
	}

	const palestraIdRaw = url.searchParams.get('palestraId') ?? '';
	const palestraId = parsePalestraId(palestraIdRaw);
	if (!palestraId) {
		return json(
			{ errore: 'Parametro palestraId non valido.' },
			{ status: 400, headers: { 'cache-control': 'no-store' } }
		);
	}

	const oraMs = Date.now();
	const cooldown = await ottieniCooldownPalestraServer(locals.user.id, palestraId, oraMs);

	return json(
		{
			palestraId: String(palestraId),
			rateLimitMinuti: RATE_LIMIT_MINUTI,
			timestamp: oraMs,
			...cooldown
		},
		{ headers: { 'cache-control': 'no-store' } }
	);
};
