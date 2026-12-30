import { SUPABASE_SECRET_KEY, SUPABASE_STORAGE_BUCKET, SUPABASE_URL } from '$app/env/private';

export type MimeFotoConsentito = 'image/jpeg' | 'image/png' | 'image/webp';
export type EstensioneFotoConsentita = 'jpg' | 'png' | 'webp';

// Limite 4 MB compatibile con il body massimo di 4.5 MB su Vercel Serverless
export const MAX_FOTO_BYTES = 4 * 1024 * 1024;
export const MIN_FOTO_BYTES = 64;
const DEFAULT_BUCKET = 'segnalazioni';

export type EsitoValidazioneImmagine =
	| {
			ok: true;
			bytes: Uint8Array;
			mime: MimeFotoConsentito;
			estensione: EstensioneFotoConsentita;
	  }
	| {
			ok: false;
			errore: string;
	  };

function getStorageConfig(): { baseUrl: string; secretKey: string; bucket: string } | null {
	if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return null;
	return {
		baseUrl: SUPABASE_URL.replace(/\/+$/, ''),
		secretKey: SUPABASE_SECRET_KEY,
		bucket: SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET
	};
}

export function isStorageConfigurato(): boolean {
	return getStorageConfig() !== null;
}

/**
 * Costruisce gli header di autenticazione per Supabase Storage:
 * - chiavi opache moderne (`sb_secret_...`): solo `apikey` (non sono JWT);
 * - chiavi legacy `service_role` (JWT a 3 segmenti): `apikey` + `Authorization: Bearer`.
 */
export function creaHeadersStorage(
	secretKey: string,
	extra: Record<string, string> = {}
): Record<string, string> {
	const headers: Record<string, string> = {
		apikey: secretKey,
		...extra
	};
	if (!secretKey.startsWith('sb_secret_') && secretKey.split('.').length === 3) {
		headers.Authorization = `Bearer ${secretKey}`;
	}
	return headers;
}

/** Rileva il formato reale dell'immagine dai magic bytes (non si fida dell'header Content-Type). */
export function rilevaFormatoImmagine(
	bytes: Uint8Array
): { mime: MimeFotoConsentito; estensione: EstensioneFotoConsentita } | null {
	if (bytes.length < 12) return null;

	// JPEG: FF D8 FF
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return { mime: 'image/jpeg', estensione: 'jpg' };
	}

	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47 &&
		bytes[4] === 0x0d &&
		bytes[5] === 0x0a &&
		bytes[6] === 0x1a &&
		bytes[7] === 0x0a
	) {
		return { mime: 'image/png', estensione: 'png' };
	}

	// WebP: RIFF .... WEBP
	if (
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return { mime: 'image/webp', estensione: 'webp' };
	}

	return null;
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
	const total = chunks.reduce((sum, c) => sum + c.length, 0);
	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.length;
	}
	return out;
}

/** Rimuove i segmenti JPEG di metadati (EXIF/GPS APP1, APP2, IPTC APP13, commenti COM). */
function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
	if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;

	const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
	let offset = 2;

	while (offset < bytes.length) {
		if (bytes[offset] !== 0xff) {
			chunks.push(bytes.subarray(offset));
			break;
		}

		// Salta byte di padding 0xFF multipli
		let markerStart = offset;
		while (markerStart < bytes.length && bytes[markerStart] === 0xff) {
			markerStart += 1;
		}
		if (markerStart >= bytes.length) break;

		const marker = bytes[markerStart];

		// SOS (0xDA) o EOI (0xD9): copia il resto del flusso compresso così com'è
		if (marker === 0xda || marker === 0xd9) {
			chunks.push(bytes.subarray(offset));
			break;
		}

		// Marker standalone senza lunghezza (RST0..RST7, TEM)
		if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
			chunks.push(bytes.subarray(offset, markerStart + 1));
			offset = markerStart + 1;
			continue;
		}

		if (markerStart + 2 >= bytes.length) {
			chunks.push(bytes.subarray(offset));
			break;
		}

		const segLen = (bytes[markerStart + 1] << 8) | bytes[markerStart + 2];
		const segEnd = markerStart + 1 + segLen;
		if (segLen < 2 || segEnd > bytes.length) {
			chunks.push(bytes.subarray(offset));
			break;
		}

		// Rimuove APP1 (EXIF/XMP/GPS), APP2..APP15 e COM (commenti)
		const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
		if (!isMetadataSegment) {
			chunks.push(bytes.subarray(offset, segEnd));
		}

		offset = segEnd;
	}

	return concatChunks(chunks);
}

/** Rimuove i chunk ancillari di metadati PNG (eXIf, tEXt, iTXt, zTXt, tIME). */
function stripPngMetadata(bytes: Uint8Array): Uint8Array {
	if (bytes.length < 8) return bytes;

	const metadataTypes = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const chunks: Uint8Array[] = [bytes.subarray(0, 8)];
	let offset = 8;

	while (offset + 12 <= bytes.length) {
		const dataLen = view.getUint32(offset, false);
		const totalLen = 12 + dataLen;
		if (offset + totalLen > bytes.length) {
			chunks.push(bytes.subarray(offset));
			break;
		}

		const chunkType = String.fromCharCode(
			bytes[offset + 4],
			bytes[offset + 5],
			bytes[offset + 6],
			bytes[offset + 7]
		);

		if (!metadataTypes.has(chunkType)) {
			chunks.push(bytes.subarray(offset, offset + totalLen));
		}

		offset += totalLen;
	}

	return concatChunks(chunks);
}

/**
 * Rimuove i chunk EXIF e XMP dai file WebP (RIFF) aggiornando flag VP8X e dimensione RIFF.
 * Restituisce `null` se il file è corrotto o troncato, evitando di restituire metadati non rimossi (RNF-10).
 */
function stripWebpMetadata(bytes: Uint8Array): Uint8Array | null {
	if (bytes.length < 12) return null;

	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const keptChunks: Uint8Array[] = [];
	let offset = 12;
	let removedAny = false;

	while (offset < bytes.length) {
		if (offset + 8 > bytes.length) {
			return null;
		}
		const fourCC = String.fromCharCode(
			bytes[offset],
			bytes[offset + 1],
			bytes[offset + 2],
			bytes[offset + 3]
		);
		const chunkSize = view.getUint32(offset + 4, true);
		const paddedSize = chunkSize + (chunkSize % 2);
		const end = offset + 8 + paddedSize;

		if (end > bytes.length) {
			return null;
		}

		if (fourCC === 'EXIF' || fourCC === 'XMP ') {
			removedAny = true;
		} else {
			const slice = new Uint8Array(bytes.subarray(offset, end));
			if (fourCC === 'VP8X' && slice.length >= 12) {
				// Azzera i bit EXIF (0x08) e XMP (0x04) nel primo byte di flag VP8X
				slice[8] = slice[8] & ~0x0c;
			}
			keptChunks.push(slice);
		}

		offset = end;
	}

	if (keptChunks.length === 0) return null;
	if (!removedAny) return bytes;

	const payloadSize = keptChunks.reduce((sum, c) => sum + c.length, 0);
	const header = new Uint8Array(12);
	header.set(bytes.subarray(0, 12));
	const headerView = new DataView(header.buffer);
	headerView.setUint32(4, 4 + payloadSize, true);

	return concatChunks([header, ...keptChunks]);
}

/** Rimuove metadati EXIF/XMP/GPS (GDPR RNF-10) in base al formato reale rilevato. */
export function rimuoviMetadatiImmagine(bytes: Uint8Array, mime: MimeFotoConsentito): Uint8Array {
	if (mime === 'image/jpeg') return stripJpegMetadata(bytes);
	if (mime === 'image/png') return stripPngMetadata(bytes);
	const sanitizzata = stripWebpMetadata(bytes);
	if (!sanitizzata) {
		throw new Error('Immagine WebP corrotta o troncata.');
	}
	return sanitizzata;
}

/** Valida dimensione, magic bytes e rimuove metadati EXIF/GPS prima dell'upload. */
export function validaESanitizzaImmagine(
	bytes: Uint8Array,
	mimeDichiarato?: string
): EsitoValidazioneImmagine {
	if (bytes.byteLength < MIN_FOTO_BYTES) {
		return { ok: false, errore: 'Il file immagine selezionato è vuoto o danneggiato.' };
	}

	if (bytes.byteLength > MAX_FOTO_BYTES) {
		return { ok: false, errore: 'La foto supera la dimensione massima consentita di 4 MB.' };
	}

	const rilevato = rilevaFormatoImmagine(bytes);
	if (!rilevato) {
		return {
			ok: false,
			errore: 'Formato foto non valido: carica un file JPEG, PNG o WebP autentico.'
		};
	}

	if (
		mimeDichiarato &&
		mimeDichiarato !== 'application/octet-stream' &&
		mimeDichiarato !== rilevato.mime
	) {
		return {
			ok: false,
			errore: 'Il tipo di file dichiarato non corrisponde al contenuto dell’immagine.'
		};
	}

	if (rilevato.mime === 'image/webp') {
		const sanitizzata = stripWebpMetadata(bytes);
		if (!sanitizzata) {
			return {
				ok: false,
				errore: 'Immagine WebP corrotta o troncata: carica un file integro.'
			};
		}
		return {
			ok: true,
			bytes: sanitizzata,
			mime: rilevato.mime,
			estensione: rilevato.estensione
		};
	}

	const sanitizzata = rimuoviMetadatiImmagine(bytes, rilevato.mime);
	return {
		ok: true,
		bytes: sanitizzata,
		mime: rilevato.mime,
		estensione: rilevato.estensione
	};
}

export async function caricaFotoSegnalazione(params: {
	bytes: Uint8Array;
	mime: MimeFotoConsentito;
	estensione: EstensioneFotoConsentita;
	userId: string;
	palestraId: number;
}): Promise<{ path: string; publicUrl: string }> {
	const config = getStorageConfig();
	if (!config) {
		throw new Error('Archivio foto Supabase Storage non configurato sul server.');
	}

	const safeUserId = params.userId.replace(/[^a-zA-Z0-9_-]/g, '');
	const objectPath = `palestre/${params.palestraId}/${safeUserId}/${Date.now()}-${crypto.randomUUID()}.${params.estensione}`;
	const uploadUrl = `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}/${objectPath}`;

	const body = new Blob([Uint8Array.from(params.bytes)], { type: params.mime });
	const response = await fetch(uploadUrl, {
		method: 'POST',
		headers: creaHeadersStorage(config.secretKey, {
			'Content-Type': params.mime,
			'cache-control': 'max-age=3600',
			'x-upsert': 'false'
		}),
		body
	});

	if (!response.ok) {
		const detail = await response.text().catch(() => '');
		throw new Error(`Upload foto fallito (${response.status}): ${detail || response.statusText}`);
	}

	const publicUrl = `${config.baseUrl}/storage/v1/object/public/${encodeURIComponent(config.bucket)}/${objectPath}`;
	return { path: objectPath, publicUrl };
}

/** Estrae il path relativo nel bucket da un URL pubblico Supabase Storage (o restituisce un path già relativo). */
export function estraiPathDaFotoUrl(
	fotoUrl: string | null | undefined,
	bucketOverride?: string
): string | null {
	if (!fotoUrl) return null;
	const trimmed = fotoUrl.trim();
	if (!trimmed) return null;

	const bucket = bucketOverride ?? SUPABASE_STORAGE_BUCKET?.trim() ?? DEFAULT_BUCKET;
	const marker = `/storage/v1/object/public/${bucket}/`;
	const idx = trimmed.indexOf(marker);
	if (idx !== -1) {
		const relative = trimmed.slice(idx + marker.length).split('?')[0];
		return relative ? decodeURIComponent(relative) : null;
	}

	// Se è già un path relativo sicuro dentro il bucket (non URL esterno / data URI)
	if (!trimmed.includes('://') && !trimmed.startsWith('data:') && !trimmed.startsWith('/')) {
		return trimmed;
	}

	return null;
}

/** Elimina uno o più file da Supabase Storage (usato in SD-05 eliminazione account e UC-11 pulizia TTL). */
export async function eliminaFotoSegnalazioni(
	pathsOUrl: readonly (string | null | undefined)[]
): Promise<{ eliminate: number; errori: number }> {
	const config = getStorageConfig();
	const paths = Array.from(
		new Set(
			pathsOUrl
				.map((entry) => estraiPathDaFotoUrl(entry, config?.bucket))
				.filter((p): p is string => Boolean(p))
		)
	);

	if (paths.length === 0) {
		return { eliminate: 0, errori: 0 };
	}

	if (!config) {
		console.warn(
			`[storage] Impossibile eliminare ${paths.length} foto: SUPABASE_URL o SUPABASE_SECRET_KEY mancanti.`
		);
		return { eliminate: 0, errori: paths.length };
	}

	const endpoint = `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}`;
	let eliminate = 0;
	let errori = 0;

	// Batch da 100 oggetti per chiamata
	for (let i = 0; i < paths.length; i += 100) {
		const batch = paths.slice(i, i + 100);
		try {
			const response = await fetch(endpoint, {
				method: 'DELETE',
				headers: creaHeadersStorage(config.secretKey, {
					'Content-Type': 'application/json'
				}),
				body: JSON.stringify({ prefixes: batch })
			});

			if (response.ok || response.status === 404) {
				eliminate += batch.length;
			} else {
				errori += batch.length;
				const detail = await response.text().catch(() => '');
				console.error(
					`[storage] Eliminazione batch fallita (${response.status}): ${detail || response.statusText}`
				);
			}
		} catch (err) {
			errori += batch.length;
			console.error('[storage] Errore di rete durante eliminazione foto:', err);
		}
	}

	return { eliminate, errori };
}
