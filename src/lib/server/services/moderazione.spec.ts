import { describe, expect, it } from 'vitest';
import {
	MAX_NOTE_LENGTH,
	sanitizzaNota,
	servizioModerazione,
	verificaSingolaNotaServer
} from './moderazione.ts';

function creaJpegConExif(exifPayloadText: string): Uint8Array {
	const soi = [0xff, 0xd8];
	const exifBytes = Array.from(new TextEncoder().encode(`Exif\0\0${exifPayloadText}`));
	const app1Len = exifBytes.length + 2;
	const app1 = [0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, ...exifBytes];
	// Segmento SOS minimale + dati compressi >= 64 byte + EOI
	const sos = [0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00];
	const payload = Array.from({ length: 64 }, (_, i) => (i + 1) & 0x7f);
	const eoi = [0xff, 0xd9];
	return new Uint8Array([...soi, ...app1, ...sos, ...payload, ...eoi]);
}

describe('sanitizzaNota e verificaSingolaNotaServer (UC-08 / RNF-11)', () => {
	it('pulisce caratteri di controllo, spazi multipli e righe vuote in eccesso', () => {
		expect(sanitizzaNota('   ')).toBeNull();
		expect(sanitizzaNota('  Sala\u0000   pesi\tlibera\n\n\n\nok  ')).toBe('Sala pesi libera\n\nok');
	});

	it('accetta note utili e blocca link, contatti, handle social, codice fiscale, spam e insulti', () => {
		expect(verificaSingolaNotaServer('Panche libere, aerazione ottima in sala pesi.')).toBeNull();
		expect(verificaSingolaNotaServer('a'.repeat(MAX_NOTE_LENGTH + 1))).not.toBeNull();
		expect(verificaSingolaNotaServer('Vedi https://example.com/promo')).not.toBeNull();
		expect(verificaSingolaNotaServer('Scrivimi a mario.rossi@example.it')).not.toBeNull();
		expect(verificaSingolaNotaServer('Chiama +39 333 123 4567')).not.toBeNull();
		expect(verificaSingolaNotaServer('Seguimi @mario_fit99')).not.toBeNull();
		expect(verificaSingolaNotaServer('CF RSSMRA85M01A662Z')).not.toBeNull();
		expect(verificaSingolaNotaServer('ciaoooooooooooo')).not.toBeNull();
		expect(verificaSingolaNotaServer('Che posto vaffanculo')).not.toBeNull();
	});
});

describe('servizioModerazione.verificaContenuto', () => {
	it('blocca note non idonee sia principali sia sulle micro-aree', async () => {
		const mainBad = await servizioModerazione.verificaContenuto({
			note: 'Contattami su www.spam.it'
		});
		expect(mainBad.idoneo).toBe(false);

		const areaBad = await servizioModerazione.verificaContenuto({
			note: 'Tutto ok',
			noteMicroAree: ['Sala ok', 'Segui @utente_privato']
		});
		expect(areaBad.idoneo).toBe(false);
	});

	it('richiede il consenso privacy sulla foto e restituisce immagine valida senza EXIF', async () => {
		const jpeg = creaJpegConExif('GPSLatitude=41.1253');

		const senzaConsenso = await servizioModerazione.verificaContenuto({
			foto: { bytes: jpeg, mime: 'image/jpeg', consensoPrivacy: false }
		});
		expect(senzaConsenso.idoneo).toBe(false);

		const conConsenso = await servizioModerazione.verificaContenuto({
			note: 'Sala cardio quasi vuota',
			foto: { bytes: jpeg, mime: 'image/jpeg', consensoPrivacy: true }
		});
		expect(conConsenso.idoneo).toBe(true);
		expect(conConsenso.immagineSanitizzata?.mime).toBe('image/jpeg');
		const decoded = new TextDecoder().decode(conConsenso.immagineSanitizzata!.bytes);
		expect(decoded).not.toContain('GPSLatitude');
	});
});
