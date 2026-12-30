import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	inviaSegnalazioneServer,
	type FotoSegnalazioneUpload
} from '#lib/server/services/segnalazioni.ts';
import { MAX_FOTO_BYTES } from '#lib/server/services/storage.ts';

function parseBooleanFlag(raw: unknown): boolean {
	if (typeof raw === 'boolean') return raw;
	if (typeof raw === 'string') {
		const v = raw.trim().toLowerCase();
		return v === 'true' || v === '1' || v === 'on' || v === 'si';
	}
	return false;
}

function parseJsonField(
	raw: FormDataEntryValue | null,
	fieldName: string
): { ok: true; value: unknown } | { ok: false; errore: string } {
	if (raw === null) return { ok: true, value: undefined };
	if (typeof raw !== 'string') {
		return { ok: false, errore: `Il campo ${fieldName} deve essere testo JSON.` };
	}
	const trimmed = raw.trim();
	if (!trimmed) return { ok: true, value: undefined };
	try {
		return { ok: true, value: JSON.parse(trimmed) };
	} catch {
		return { ok: false, errore: `Formato JSON non valido per il campo ${fieldName}.` };
	}
}

function rispostaErrore(
	status: number,
	codiceErrore: 'NON_AUTENTICATO' | 'VALIDAZIONE' | 'MODERAZIONE',
	messaggio: string
) {
	return json(
		{
			successo: false,
			codiceErrore,
			messaggio
		},
		{
			status,
			headers: { 'cache-control': 'no-store' }
		}
	);
}

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) {
		return rispostaErrore(
			401,
			'NON_AUTENTICATO',
			'Effettua l’accesso per inviare una segnalazione.'
		);
	}

	const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';

	let payload: unknown;
	let foto: FotoSegnalazioneUpload | null = null;

	if (contentType.includes('multipart/form-data')) {
		let formData: FormData;
		try {
			formData = await request.formData();
		} catch {
			return rispostaErrore(400, 'VALIDAZIONE', 'Richiesta multipart/form-data non valida.');
		}

		let payloadObj: Record<string, unknown>;
		const payloadField = formData.get('payload');
		if (payloadField !== null) {
			const parsed = parseJsonField(payloadField, 'payload');
			if (!parsed.ok) {
				return rispostaErrore(400, 'VALIDAZIONE', parsed.errore);
			}
			if (
				typeof parsed.value !== 'object' ||
				parsed.value === null ||
				Array.isArray(parsed.value)
			) {
				return rispostaErrore(400, 'VALIDAZIONE', 'Il campo payload deve essere un oggetto JSON.');
			}
			payloadObj = parsed.value as Record<string, unknown>;
		} else {
			const microAreeParsed = parseJsonField(formData.get('microAree'), 'microAree');
			if (!microAreeParsed.ok) {
				return rispostaErrore(400, 'VALIDAZIONE', microAreeParsed.errore);
			}

			const climaParsed = parseJsonField(formData.get('clima'), 'clima');
			if (!climaParsed.ok) {
				return rispostaErrore(400, 'VALIDAZIONE', climaParsed.errore);
			}

			let climaValue = climaParsed.value;
			if (climaValue === undefined) {
				const aerazione = formData.get('aerazione');
				const igiene = formData.get('igiene');
				const rumore = formData.get('rumore');
				if (aerazione !== null || igiene !== null || rumore !== null) {
					climaValue = { aerazione, igiene, rumore };
				}
			}

			payloadObj = {
				palestraId: formData.get('palestraId'),
				latU: formData.get('latU'),
				lonU: formData.get('lonU'),
				affollamento: formData.get('affollamento'),
				microAree: microAreeParsed.value,
				clima: climaValue,
				note: formData.get('note')
			};
		}

		payload = payloadObj;

		const fotoEntry = formData.get('foto');
		if (fotoEntry instanceof File && (fotoEntry.size > 0 || fotoEntry.name.trim().length > 0)) {
			if (fotoEntry.size > MAX_FOTO_BYTES) {
				return rispostaErrore(
					422,
					'MODERAZIONE',
					'La foto supera la dimensione massima consentita di 4 MB.'
				);
			}

			const consensoRaw = formData.get('fotoConsensoPrivacy') ?? payloadObj.fotoConsensoPrivacy;
			const bytes = new Uint8Array(await fotoEntry.arrayBuffer());
			foto = {
				bytes,
				mime: fotoEntry.type || undefined,
				consensoPrivacy: parseBooleanFlag(consensoRaw)
			};
		}
	} else if (contentType.includes('application/json')) {
		try {
			payload = await request.json();
		} catch {
			return rispostaErrore(400, 'VALIDAZIONE', 'Payload JSON non valido.');
		}
	} else {
		return rispostaErrore(
			415,
			'VALIDAZIONE',
			'Usa Content-Type application/json oppure multipart/form-data.'
		);
	}

	const { status, esito } = await inviaSegnalazioneServer({
		userId: locals.user.id,
		email: locals.user.email,
		payload,
		foto
	});

	const headers: Record<string, string> = { 'cache-control': 'no-store' };
	if (status === 429 && esito.cooldownResiduoMs && esito.cooldownResiduoMs > 0) {
		headers['retry-after'] = String(Math.ceil(esito.cooldownResiduoMs / 1000));
	}

	return json(esito, { status, headers });
};
