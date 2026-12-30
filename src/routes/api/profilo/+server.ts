import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { aggiornaPreferenzeProfilo, caricaProfiloUtente } from '#lib/server/services/profilo.ts';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json({ errore: 'Autenticazione richiesta.' }, { status: 401 });
	}

	const utente = await caricaProfiloUtente(locals.user.id, locals.user.email);
	if (!utente) {
		return json({ errore: 'Profilo utente non trovato.' }, { status: 404 });
	}

	return json({ utente });
};

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) {
		return json({ errore: 'Autenticazione richiesta.' }, { status: 401 });
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ errore: 'Payload JSON non valido.' }, { status: 400 });
	}

	if (
		typeof body !== 'object' ||
		body === null ||
		!('notificheAttive' in body) ||
		typeof body.notificheAttive !== 'boolean'
	) {
		return json({ errore: 'Specifica un valore booleano per notificheAttive.' }, { status: 400 });
	}

	const notificheAttive = body.notificheAttive;
	const ok = await aggiornaPreferenzeProfilo(locals.user.id, { notificheAttive });
	if (!ok) {
		return json({ errore: 'Profilo utente non trovato.' }, { status: 404 });
	}

	return json({ ok: true, notificheAttive });
};
