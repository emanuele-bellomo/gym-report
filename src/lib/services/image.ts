const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_RAW_INPUT_BYTES = 15 * 1024 * 1024;
const DEFAULT_MAX_SIDE = 1600;
const DEFAULT_QUALITY = 0.82;

export type EsitoCompressioneFoto =
	| {
			ok: true;
			blob: Blob;
			filename: string;
			mime: 'image/jpeg' | 'image/png' | 'image/webp';
			previewUrl: string;
			dimensioneOriginale: number;
			dimensioneFinale: number;
	  }
	| {
			ok: false;
			errore: string;
	  };

function estensionePerMime(mime: 'image/jpeg' | 'image/png' | 'image/webp'): string {
	if (mime === 'image/webp') return 'webp';
	if (mime === 'image/png') return 'png';
	return 'jpg';
}

function cambiaEstensione(nomeOriginale: string, nuovaExt: string): string {
	const base = nomeOriginale.replace(/\.[^.]+$/, '') || 'segnalazione';
	return `${base}.${nuovaExt}`;
}

function caricaImmagineHtml(file: Blob): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Immagine non leggibile'));
		};
		img.src = url;
	});
}

function canvasToBlob(
	canvas: HTMLCanvasElement,
	mime: string,
	quality: number
): Promise<Blob | null> {
	return new Promise((resolve) => {
		canvas.toBlob((blob) => resolve(blob), mime, quality);
	});
}

/**
 * Ridimensiona e comprime lato client una foto (max 1600px, WebP/JPEG qualità 0.82)
 * prima dell'invio multipart a `POST /api/segnalazioni`, riducendo banda e rimuovendo
 * già lato client eventuali metadati EXIF (oltre allo stripping garantito lato server).
 */
export async function comprimiImmagineClient(
	file: File,
	opzioni?: { maxLato?: number; quality?: number }
): Promise<EsitoCompressioneFoto> {
	if (!ALLOWED_MIME_TYPES.has(file.type)) {
		return {
			ok: false,
			errore: 'Formato foto non valido: usa un file JPEG, PNG o WebP.'
		};
	}

	if (file.size === 0) {
		return { ok: false, errore: 'Il file immagine selezionato è vuoto.' };
	}

	if (file.size > MAX_RAW_INPUT_BYTES) {
		return {
			ok: false,
			errore: 'La foto originale supera i 15 MB: seleziona un’immagine più leggera.'
		};
	}

	const maxLato = opzioni?.maxLato ?? DEFAULT_MAX_SIDE;
	const quality = opzioni?.quality ?? DEFAULT_QUALITY;

	try {
		const img = await caricaImmagineHtml(file);
		const origW = img.naturalWidth || img.width;
		const origH = img.naturalHeight || img.height;
		if (!origW || !origH) {
			return { ok: false, errore: 'Impossibile leggere le dimensioni dell’immagine selezionata.' };
		}

		const scale = Math.min(1, maxLato / Math.max(origW, origH));
		const targetW = Math.max(1, Math.round(origW * scale));
		const targetH = Math.max(1, Math.round(origH * scale));

		const canvas = document.createElement('canvas');
		canvas.width = targetW;
		canvas.height = targetH;
		const ctx = canvas.getContext('2d');
		if (!ctx) {
			throw new Error('Canvas 2D non disponibile');
		}
		ctx.drawImage(img, 0, 0, targetW, targetH);

		// Prova WebP prima (più leggero), poi fallback a JPEG
		let blob = await canvasToBlob(canvas, 'image/webp', quality);
		let mime: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/webp';

		if (!blob || blob.type !== 'image/webp') {
			blob = await canvasToBlob(canvas, 'image/jpeg', quality);
			mime = 'image/jpeg';
		}

		if (!blob) {
			throw new Error('Codifica immagine fallita');
		}

		// Se ancora sopra 5 MB, prova una compressione più spinta
		if (blob.size > MAX_UPLOAD_BYTES) {
			const retry = await canvasToBlob(canvas, 'image/jpeg', 0.65);
			if (retry) {
				blob = retry;
				mime = 'image/jpeg';
			}
		}

		if (blob.size > MAX_UPLOAD_BYTES) {
			return {
				ok: false,
				errore: 'La foto supera comunque i 5 MB dopo la compressione. Scegli un’altra immagine.'
			};
		}

		return {
			ok: true,
			blob,
			filename: cambiaEstensione(file.name, estensionePerMime(mime)),
			mime,
			previewUrl: URL.createObjectURL(blob),
			dimensioneOriginale: file.size,
			dimensioneFinale: blob.size
		};
	} catch {
		// Fallback al file originale se già <= 5 MB (verrà comunque ripulito da EXIF lato server)
		if (file.size <= MAX_UPLOAD_BYTES) {
			const mime = file.type as 'image/jpeg' | 'image/png' | 'image/webp';
			return {
				ok: true,
				blob: file,
				filename: file.name,
				mime,
				previewUrl: URL.createObjectURL(file),
				dimensioneOriginale: file.size,
				dimensioneFinale: file.size
			};
		}
		return {
			ok: false,
			errore:
				'Impossibile elaborare la foto selezionata. Prova con un’immagine più leggera (max 5 MB).'
		};
	}
}
