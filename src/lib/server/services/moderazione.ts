import { motivoModerazioneNote } from '#lib/domain/gamification.ts';
import {
	validaESanitizzaImmagine,
	type EsitoValidazioneImmagine
} from '#lib/server/services/storage.ts';

export const MAX_NOTE_LENGTH = 500;

export interface EsitoModerazione {
	idoneo: boolean;
	motivo?: string;
	immagineSanitizzata?: Extract<EsitoValidazioneImmagine, { ok: true }>;
}

export interface InputModerazione {
	note?: string | null;
	noteMicroAree?: readonly (string | null | undefined)[];
	foto?: {
		bytes: Uint8Array;
		mime?: string;
		consensoPrivacy: boolean;
	} | null;
}

export interface IServizioModerazione {
	verificaContenuto(input: InputModerazione): Promise<EsitoModerazione> | EsitoModerazione;
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const SOCIAL_HANDLE_REGEX = /(?:^|\s)@[a-z0-9._]{3,30}\b/iu;
const CODICE_FISCALE_REGEX = /\b[a-z]{6}\d{2}[a-z]\d{2}[a-z]\d{3}[a-z]\b/iu;
const SPAM_RIPETUTO_REGEX = /(.)\1{9,}/u;

export function sanitizzaNota(note: string | null | undefined): string | null {
	if (!note) return null;
	const pulita = note
		.replace(CONTROL_CHARS_REGEX, '')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return pulita.length > 0 ? pulita : null;
}

export function verificaSingolaNotaServer(note: string): string | null {
	if (note.length > MAX_NOTE_LENGTH) {
		return `La nota supera la lunghezza massima di ${MAX_NOTE_LENGTH} caratteri.`;
	}

	const motivoBase = motivoModerazioneNote(note);
	if (motivoBase) return motivoBase;

	const normalizzato = note.normalize('NFKC').toLocaleLowerCase('it');
	if (SOCIAL_HANDLE_REGEX.test(normalizzato)) {
		return 'Rimuovi tag o profili personali (@username) dalla nota.';
	}
	if (CODICE_FISCALE_REGEX.test(normalizzato)) {
		return 'Non inserire dati identificativi personali nella nota.';
	}
	if (SPAM_RIPETUTO_REGEX.test(normalizzato)) {
		return 'Il testo inserito contiene caratteri ripetuti non consentiti.';
	}

	return null;
}

/**
 * Implementazione server-side di `IServizioModerazione` (UC-08 / RNF-11):
 * modera testi (note principali e note micro-aree) e valida + sanitizza le foto allegate.
 */
export const servizioModerazione: IServizioModerazione = {
	verificaContenuto(input: InputModerazione): Promise<EsitoModerazione> {
		if (input.note) {
			const motivo = verificaSingolaNotaServer(input.note);
			if (motivo) {
				return Promise.resolve({ idoneo: false, motivo });
			}
		}

		if (input.noteMicroAree) {
			for (const notaArea of input.noteMicroAree) {
				if (!notaArea) continue;
				const motivo = verificaSingolaNotaServer(notaArea);
				if (motivo) {
					return Promise.resolve({ idoneo: false, motivo });
				}
			}
		}

		if (input.foto) {
			if (!input.foto.consensoPrivacy) {
				return Promise.resolve({
					idoneo: false,
					motivo: 'Conferma che la foto non ritrae persone riconoscibili o dati personali.'
				});
			}

			const esitoImg = validaESanitizzaImmagine(input.foto.bytes, input.foto.mime);
			if (!esitoImg.ok) {
				return Promise.resolve({ idoneo: false, motivo: esitoImg.errore });
			}

			return Promise.resolve({ idoneo: true, immagineSanitizzata: esitoImg });
		}

		return Promise.resolve({ idoneo: true });
	}
};
