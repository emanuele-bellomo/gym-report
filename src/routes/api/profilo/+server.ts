import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { aggiornaPreferenzeProfilo, caricaProfiloUtente } from '#lib/server/services/profilo.ts';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json(
			{ errore: 'Autenticazione richiesta.' },
			{ status: 401, headers: NO_STORE_HEADERS }
		);
	}

	const utente = await caricaProfiloUtente(locals.user.id, locals.user.email);
	if (!utente) {
		return json(
			{ errore: 'Profilo utente non trovato.' },
			{ status: 404, headers: NO_STORE_HEADERS }
		);
	}

	return json({ utente }, { headers: NO_STORE_HEADERS });
};

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) {
		return json(
			{ errore: 'Autenticazione richiesta.' },
			{ status: 401, headers: NO_STORE_HEADERS }
		);
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ errore: 'Payload JSON non valido.' }, { status: 400, headers: NO_STORE_HEADERS });
	}

	if (
		typeof body !== 'object' ||
		body === null ||
		!('notificheAttive' in body) ||
		typeof body.notificheAttive !== 'boolean'
	) {
		return json(
			{ errore: 'Specifica un valore booleano per notificheAttive.' },
			{ status: 400, headers: NO_STORE_HEADERS }
		);
	}

	const notificheAttive = body.notificheAttive;
	const ok = await aggiornaPreferenzeProfilo(locals.user.id, { notificheAttive });
	if (!ok) {
		return json(
			{ errore: 'Profilo utente non trovato.' },
			{ status: 404, headers: NO_STORE_HEADERS }
		);
	}

	return json({ ok: true, notificheAttive }, { headers: NO_STORE_HEADERS });
};
