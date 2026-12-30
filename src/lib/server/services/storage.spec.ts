import { describe, expect, it } from 'vitest';
import {
	estraiPathDaFotoUrl,
	MAX_FOTO_BYTES,
	rilevaFormatoImmagine,
	rimuoviMetadatiImmagine,
	validaESanitizzaImmagine
} from './storage.ts';

function creaChunkPng(type: string, data: Uint8Array): Uint8Array {
	const out = new Uint8Array(12 + data.length);
	const view = new DataView(out.buffer);
	view.setUint32(0, data.length, false);
	for (let i = 0; i < 4; i += 1) {
		out[4 + i] = type.charCodeAt(i);
	}
	out.set(data, 8);
	// CRC segnaposto per test strutturale dei chunk
	view.setUint32(8 + data.length, 0x12345678, false);
	return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
	const total = parts.reduce((acc, p) => acc + p.length, 0);
	const out = new Uint8Array(total);
	let offset = 0;
	for (const p of parts) {
		out.set(p, offset);
		offset += p.length;
	}
	return out;
}

function creaChunkRiff(fourCC: string, payload: Uint8Array): Uint8Array {
	const pad = payload.length % 2;
	const out = new Uint8Array(8 + payload.length + pad);
	const view = new DataView(out.buffer);
	for (let i = 0; i < 4; i += 1) {
		out[i] = fourCC.charCodeAt(i);
	}
	view.setUint32(4, payload.length, true);
	out.set(payload, 8);
	return out;
}

describe('storage — rilevamento formato, validazione e rimozione EXIF/XMP/GPS (RNF-10)', () => {
	it('rimuove segmenti APP1 (EXIF/GPS) e COM dai JPEG preservando il flusso immagine', () => {
		const soi = new Uint8Array([0xff, 0xd8]);
		const app0 = new Uint8Array([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
		const exifPayload = new TextEncoder().encode('Exif\0\0GPS_COORDS_41.125');
		const app1 = concatBytes(
			new Uint8Array([
				0xff,
				0xe1,
				((exifPayload.length + 2) >> 8) & 0xff,
				(exifPayload.length + 2) & 0xff
			]),
			exifPayload
		);
		const commentPayload = new TextEncoder().encode('PrivateComment');
		const com = concatBytes(
			new Uint8Array([
				0xff,
				0xfe,
				((commentPayload.length + 2) >> 8) & 0xff,
				(commentPayload.length + 2) & 0xff
			]),
			commentPayload
		);
		const sosAndData = concatBytes(
			new Uint8Array([0xff, 0xda, 0x00, 0x04, 0x11, 0x22]),
			new Uint8Array(64).fill(0x55),
			new Uint8Array([0xff, 0xd9])
		);

		const rawJpeg = concatBytes(soi, app0, app1, com, sosAndData);
		expect(rilevaFormatoImmagine(rawJpeg)).toEqual({ mime: 'image/jpeg', estensione: 'jpg' });

		const esito = validaESanitizzaImmagine(rawJpeg, 'image/jpeg');
		expect(esito.ok).toBe(true);
		if (esito.ok) {
			const text = new TextDecoder().decode(esito.bytes);
			expect(text).not.toContain('GPS_COORDS');
			expect(text).not.toContain('PrivateComment');
			expect(esito.bytes[0]).toBe(0xff);
			expect(esito.bytes[1]).toBe(0xd8);
			// APP0 JFIF preservato
			expect(esito.bytes[2]).toBe(0xff);
			expect(esito.bytes[3]).toBe(0xe0);
		}
	});

	it('rimuove i chunk eXIf e tEXt dai PNG preservando IHDR e IEND', () => {
		const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		const ihdr = creaChunkPng('IHDR', new Uint8Array(13));
		const exif = creaChunkPng('eXIf', new TextEncoder().encode('GPS_SECRET_PNG'));
		const text = creaChunkPng('tEXt', new TextEncoder().encode('Author\0Mario'));
		const idat = creaChunkPng('IDAT', new Uint8Array(40));
		const iend = creaChunkPng('IEND', new Uint8Array(0));

		const rawPng = concatBytes(sig, ihdr, exif, text, idat, iend);
		expect(rilevaFormatoImmagine(rawPng)).toEqual({ mime: 'image/png', estensione: 'png' });

		const stripped = rimuoviMetadatiImmagine(rawPng, 'image/png');
		const decoded = new TextDecoder().decode(stripped);
		expect(decoded).not.toContain('GPS_SECRET_PNG');
		expect(decoded).not.toContain('Mario');
		expect(decoded).toContain('IHDR');
		expect(decoded).toContain('IDAT');
		expect(decoded).toContain('IEND');
	});

	it('rimuove chunk EXIF e XMP dai WebP, azzera i flag VP8X e aggiorna la dimensione RIFF', () => {
		const vp8xPayload = new Uint8Array(10);
		vp8xPayload[0] = 0x1c; // bit ICC(0x20)=0, Alpha(0x10)=1, EXIF(0x08)=1, XMP(0x04)=1
		const vp8x = creaChunkRiff('VP8X', vp8xPayload);
		const vp8 = creaChunkRiff('VP8 ', new Uint8Array(48));
		const exif = creaChunkRiff('EXIF', new TextEncoder().encode('WEBP_GPS_DATA'));
		const xmp = creaChunkRiff('XMP ', new TextEncoder().encode('<xmp>secret</xmp>'));

		const body = concatBytes(vp8x, vp8, exif, xmp);
		const header = new Uint8Array(12);
		header.set(new TextEncoder().encode('RIFF'), 0);
		new DataView(header.buffer).setUint32(4, 4 + body.length, true);
		header.set(new TextEncoder().encode('WEBP'), 8);

		const rawWebp = concatBytes(header, body);
		expect(rilevaFormatoImmagine(rawWebp)).toEqual({ mime: 'image/webp', estensione: 'webp' });

		const stripped = rimuoviMetadatiImmagine(rawWebp, 'image/webp');
		const decoded = new TextDecoder().decode(stripped);
		expect(decoded).not.toContain('WEBP_GPS_DATA');
		expect(decoded).not.toContain('secret');

		// Verifica aggiornamento lunghezza RIFF e azzeramento bit EXIF(0x08)/XMP(0x04) in VP8X
		const riffLen = new DataView(stripped.buffer, stripped.byteOffset).getUint32(4, true);
		expect(riffLen).toBe(stripped.length - 8);
		expect(stripped[12 + 8] & 0x0c).toBe(0);
		expect(stripped[12 + 8] & 0x10).toBe(0x10);
	});

	it('rifiuta WebP troncati o con chunk corrotto invece di restituire EXIF non rimossi (RNF-10)', () => {
		const vp8 = creaChunkRiff('VP8 ', new Uint8Array(48));
		const exif = creaChunkRiff('EXIF', new TextEncoder().encode('WEBP_SENSITIVE_GPS'));
		// Chunk finale corrotto: dichiara 500 byte ma ne contiene solo 4
		const corruptChunk = new Uint8Array(12);
		corruptChunk.set(new TextEncoder().encode('JUNK'), 0);
		new DataView(corruptChunk.buffer).setUint32(4, 500, true);

		const body = concatBytes(vp8, exif, corruptChunk);
		const header = new Uint8Array(12);
		header.set(new TextEncoder().encode('RIFF'), 0);
		new DataView(header.buffer).setUint32(4, 4 + body.length, true);
		header.set(new TextEncoder().encode('WEBP'), 8);

		const corruptedWebp = concatBytes(header, body);
		const esito = validaESanitizzaImmagine(corruptedWebp, 'image/webp');
		expect(esito.ok).toBe(false);
		expect(() => rimuoviMetadatiImmagine(corruptedWebp, 'image/webp')).toThrow();

		// Trailing bytes parziali (<8 byte) dopo chunk validi: rifiutato
		const trailingGarbageWebp = concatBytes(header, vp8, exif, new Uint8Array([0x01, 0x02, 0x03]));
		expect(validaESanitizzaImmagine(trailingGarbageWebp, 'image/webp').ok).toBe(false);
	});

	it('rifiuta file corrotti, troppo grandi (>4 MB), con magic bytes errati o MIME incoerente', () => {
		expect(MAX_FOTO_BYTES).toBe(4 * 1024 * 1024);
		expect(validaESanitizzaImmagine(new Uint8Array(10)).ok).toBe(false);
		expect(validaESanitizzaImmagine(new Uint8Array(MAX_FOTO_BYTES + 1)).ok).toBe(false);
		expect(validaESanitizzaImmagine(new TextEncoder().encode('not-an-image'.repeat(10))).ok).toBe(
			false
		);

		const fakePngDeclaredOnJpeg = concatBytes(
			new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
			new Uint8Array(80)
		);
		expect(validaESanitizzaImmagine(fakePngDeclaredOnJpeg, 'image/png').ok).toBe(false);
		expect(validaESanitizzaImmagine(fakePngDeclaredOnJpeg, 'image/jpeg').ok).toBe(true);
	});

	it('estrae correttamente il path relativo da URL pubblico Supabase Storage', () => {
		expect(
			estraiPathDaFotoUrl(
				'https://demo.supabase.co/storage/v1/object/public/segnalazioni/palestre/3/u1/abc.webp?t=1',
				'segnalazioni'
			)
		).toBe('palestre/3/u1/abc.webp');
		expect(estraiPathDaFotoUrl('palestre/3/u1/abc.webp', 'segnalazioni')).toBe(
			'palestre/3/u1/abc.webp'
		);
		expect(estraiPathDaFotoUrl('https://evil.example/img.jpg', 'segnalazioni')).toBeNull();
		expect(estraiPathDaFotoUrl('data:image/png;base64,abc', 'segnalazioni')).toBeNull();
	});
});
