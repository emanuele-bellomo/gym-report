import { json } from '@sveltejs/kit';
import { CRON_SECRET } from '$app/env/private';
import type { RequestHandler } from './$types';
import {
	rimuoviSegnalazioniScadute,
	verificaAutorizzazioneCron
} from '#lib/server/services/cleanup.ts';

async function gestisciCleanup(request: Request): Promise<Response> {
	const auth = verificaAutorizzazioneCron(request.headers.get('authorization'), CRON_SECRET);
	if (!auth.ok) {
		return json(
			{ ok: false, errore: auth.errore },
			{
				status: auth.status,
				headers: { 'cache-control': 'no-store' }
			}
		);
	}

	try {
		const esito = await rimuoviSegnalazioniScadute();
		return json(
			{ ok: true, ...esito },
			{
				status: 200,
				headers: { 'cache-control': 'no-store' }
			}
		);
	} catch (err) {
		console.error('[cron/cleanup-segnalazioni] Errore durante la pulizia TTL:', err);
		return json(
			{ ok: false, errore: 'Errore interno durante la pulizia delle segnalazioni scadute.' },
			{
				status: 500,
				headers: { 'cache-control': 'no-store' }
			}
		);
	}
}

/** GET usato nativamente da Vercel Cron (invia automaticamente `Authorization: Bearer $CRON_SECRET`). */
export const GET: RequestHandler = async ({ request }) => gestisciCleanup(request);

/** POST utile per invocazioni da Supabase `pg_cron` + `pg_net` o scheduler esterni. */
export const POST: RequestHandler = async ({ request }) => gestisciCleanup(request);
