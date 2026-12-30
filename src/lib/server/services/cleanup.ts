import { createHash, timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { calcolaIndiceAggregato, mappaLivello } from '#lib/domain/affollamento.ts';
import { MINUTO_MS, TTL_SEGNALAZIONE_MINUTI, TTL_SEGNALAZIONE_MS } from '#lib/domain/constants.ts';
import { db } from '#lib/server/db/index.ts';
import { palestra, segnalazione } from '#lib/server/db/schema.ts';
import { eliminaFotoSegnalazioni } from '#lib/server/services/storage.ts';
import type { LivelloAffollamento } from '#lib/types/domain.ts';

export interface EsitoCleanupSegnalazioni {
	eseguitoIl: string;
	segnalazioniScaduteTrovate: number;
	segnalazioniEliminate: number;
	fotoEliminate: number;
	fotoErrori: number;
	palestreRicalcolate: number;
	palestreAzzerate: number;
}

export interface AggiornamentoCachePalestra {
	idPalestra: number;
	indiceAffollamento: number;
	livelloAttuale: LivelloAffollamento;
	ultimoAggiornamento: Date;
}

export interface SegnalazioneCacheRow {
	idPalestra: number;
	createdAt: Date;
	ttlMinuti: number;
	affollamento: number;
	utenteTrustScore: number;
}

/** Verifica in tempo costante l'header `Authorization: Bearer <CRON_SECRET>`. */
export function verificaAutorizzazioneCron(
	authHeader: string | null,
	expectedSecret: string | undefined
): { ok: true } | { ok: false; status: 401 | 503; errore: string } {
	const secret = expectedSecret?.trim();
	if (!secret) {
		return {
			ok: false,
			status: 503,
			errore: 'CRON_SECRET non configurato sul server.'
		};
	}

	if (!authHeader) {
		return {
			ok: false,
			status: 401,
			errore: 'Header Authorization Bearer mancante.'
		};
	}

	const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
	if (!match) {
		return {
			ok: false,
			status: 401,
			errore: 'Formato Authorization non valido: usa Bearer <token>.'
		};
	}

	const providedDigest = createHash('sha256').update(match[1]).digest();
	const expectedDigest = createHash('sha256').update(secret).digest();

	if (!timingSafeEqual(providedDigest, expectedDigest)) {
		return {
			ok: false,
			status: 401,
			errore: 'Token cron non valido.'
		};
	}

	return { ok: true };
}

/** Restituisce true se la segnalazione ha raggiunto o superato il proprio TTL (default 120 min). */
export function isSegnalazioneScaduta(
	row: { createdAt: Date; ttlMinuti: number },
	oraMs: number
): boolean {
	const ttlMinuti = row.ttlMinuti > 0 ? row.ttlMinuti : TTL_SEGNALAZIONE_MINUTI;
	return oraMs - row.createdAt.getTime() >= ttlMinuti * MINUTO_MS;
}

/**
 * Calcola quali palestre devono avere la cache azzerata (nessuna segnalazione valida residua)
 * e quali devono essere ricalcolate sulle segnalazioni ancora attive (< TTL).
 */
export function calcolaAggiornamentiCachePalestre(
	palestraIds: readonly number[],
	segnalazioniValide: readonly SegnalazioneCacheRow[],
	oraMs: number
): {
	daAzzerare: number[];
	daRicalcolare: AggiornamentoCachePalestra[];
} {
	const byPalestra = new Map<number, SegnalazioneCacheRow[]>();
	for (const s of segnalazioniValide) {
		const list = byPalestra.get(s.idPalestra) ?? [];
		list.push(s);
		byPalestra.set(s.idPalestra, list);
	}

	const daAzzerare: number[] = [];
	const daRicalcolare: AggiornamentoCachePalestra[] = [];

	for (const idPalestra of palestraIds) {
		const rows = byPalestra.get(idPalestra) ?? [];
		if (rows.length === 0) {
			daAzzerare.push(idPalestra);
			continue;
		}

		const mapped = rows.map((r) => ({
			timestamp: r.createdAt.getTime(),
			ttlMinuti: r.ttlMinuti,
			affollamento: r.affollamento,
			utenteTrustScore: r.utenteTrustScore
		}));

		const cAgg = calcolaIndiceAggregato(mapped, oraMs);
		if (cAgg === null) {
			daAzzerare.push(idPalestra);
			continue;
		}

		let ultimoTs = 0;
		for (const item of mapped) {
			if (item.timestamp <= oraMs && item.timestamp > ultimoTs) {
				ultimoTs = item.timestamp;
			}
		}

		daRicalcolare.push({
			idPalestra,
			indiceAffollamento: cAgg,
			livelloAttuale: mappaLivello(cAgg),
			ultimoAggiornamento: new Date(ultimoTs || oraMs)
		});
	}

	return { daAzzerare, daRicalcolare };
}

/**
 * Ricalcola o azzera la cache (`indice_affollamento`, `livello_attuale`, `ultimo_aggiornamento`)
 * sulle palestre indicate a partire dalle segnalazioni ancora valide in DB (usato da cleanup TTL e SD-05).
 */
export async function ricalcolaCachePalestre(
	palestraIds: readonly number[],
	oraMs = Date.now()
): Promise<{ palestreRicalcolate: number; palestreAzzerate: number }> {
	const uniqueIds = Array.from(new Set(palestraIds));
	if (uniqueIds.length === 0) {
		return { palestreRicalcolate: 0, palestreAzzerate: 0 };
	}

	const nowIso = new Date(oraMs).toISOString();
	return db.transaction(async (tx) => {
		const rimanentiValide = await tx
			.select({
				idPalestra: segnalazione.idPalestra,
				createdAt: segnalazione.createdAt,
				ttlMinuti: segnalazione.ttlMinuti,
				affollamento: segnalazione.affollamento,
				utenteTrustScore: segnalazione.utenteTrustScore
			})
			.from(segnalazione)
			.where(
				and(
					inArray(segnalazione.idPalestra, uniqueIds),
					sql`${segnalazione.createdAt} + (${segnalazione.ttlMinuti}::integer * interval '1 minute') > ${nowIso}::timestamptz`
				)
			);

		const { daAzzerare, daRicalcolare } = calcolaAggiornamentiCachePalestre(
			uniqueIds,
			rimanentiValide,
			oraMs
		);

		if (daAzzerare.length > 0) {
			await tx
				.update(palestra)
				.set({
					indiceAffollamento: null,
					livelloAttuale: null,
					ultimoAggiornamento: null
				})
				.where(inArray(palestra.id, daAzzerare));
		}

		for (const update of daRicalcolare) {
			await tx
				.update(palestra)
				.set({
					indiceAffollamento: update.indiceAffollamento,
					livelloAttuale: update.livelloAttuale,
					ultimoAggiornamento: update.ultimoAggiornamento
				})
				.where(eq(palestra.id, update.idPalestra));
		}

		return {
			palestreRicalcolate: daRicalcolare.length,
			palestreAzzerate: daAzzerare.length
		};
	});
}

/**
 * Pulizia automatica segnalazioni scadute oltre `ttl_minuti` (RF-11, UC-11):
 * 1. Individua tutte le segnalazioni con `created_at + ttl_minuti <= ora`
 * 2. Rimuove eventuali foto allegate da Supabase Storage (fuori dalla transazione DB)
 * 3. Elimina i record scaduti (ON DELETE CASCADE rimuove `valutazione_micro_area`)
 * 4. Ricalcola o azzera i campi cache stale su `palestra` (`indice_affollamento`, `livello_attuale`, `ultimo_aggiornamento`).
 */
export async function rimuoviSegnalazioniScadute(
	oraMs = Date.now()
): Promise<EsitoCleanupSegnalazioni> {
	const nowDate = new Date(oraMs);
	const nowIso = nowDate.toISOString();
	const cutoffDate = new Date(oraMs - TTL_SEGNALAZIONE_MS);

	// 1. Individua segnalazioni scadute rispetto al proprio ttl_minuti
	const scadute = await db
		.select({
			id: segnalazione.id,
			idPalestra: segnalazione.idPalestra,
			fotoUrl: segnalazione.fotoUrl
		})
		.from(segnalazione)
		.where(
			sql`${segnalazione.createdAt} + (${segnalazione.ttlMinuti}::integer * interval '1 minute') <= ${nowIso}::timestamptz`
		);

	// 2. Rimuove eventuali foto da Supabase Storage prima della transazione DB
	const fotoUrls = scadute.map((s) => s.fotoUrl).filter((url): url is string => Boolean(url));
	const esitoFoto = await eliminaFotoSegnalazioni(fotoUrls);

	// 3. Eliminazione atomica dei record scaduti e aggiornamento/azzeramento cache stale su palestra
	const expiredIds = scadute.map((s) => s.id);
	const txResult = await db.transaction(async (tx) => {
		let segnalazioniEliminate = 0;
		const affectedIdsSet = new Set<number>();

		if (expiredIds.length > 0) {
			const deleted = await tx
				.delete(segnalazione)
				.where(inArray(segnalazione.id, expiredIds))
				.returning({ id: segnalazione.id, idPalestra: segnalazione.idPalestra });

			segnalazioniEliminate = deleted.length;
			for (const row of deleted) {
				affectedIdsSet.add(row.idPalestra);
			}
		}

		// Intercetta anche palestre la cui cache è rimasta non-null ma stale o senza report validi (es. dopo eliminazione account CASCADE)
		const palestreStale = await tx
			.select({ id: palestra.id })
			.from(palestra)
			.where(
				and(
					or(
						isNotNull(palestra.indiceAffollamento),
						isNotNull(palestra.livelloAttuale),
						isNotNull(palestra.ultimoAggiornamento)
					),
					or(
						isNull(palestra.ultimoAggiornamento),
						lte(palestra.ultimoAggiornamento, cutoffDate),
						sql`NOT EXISTS (
							SELECT 1 FROM ${segnalazione}
							WHERE ${segnalazione.idPalestra} = ${palestra.id}
							AND ${segnalazione.createdAt} + (${segnalazione.ttlMinuti}::integer * interval '1 minute') > ${nowIso}::timestamptz
						)`
					)
				)
			);

		for (const row of palestreStale) {
			affectedIdsSet.add(row.id);
		}

		const affectedIds = Array.from(affectedIdsSet);
		if (affectedIds.length === 0) {
			return {
				segnalazioniEliminate,
				palestreRicalcolate: 0,
				palestreAzzerate: 0
			};
		}

		const rimanentiValide = await tx
			.select({
				idPalestra: segnalazione.idPalestra,
				createdAt: segnalazione.createdAt,
				ttlMinuti: segnalazione.ttlMinuti,
				affollamento: segnalazione.affollamento,
				utenteTrustScore: segnalazione.utenteTrustScore
			})
			.from(segnalazione)
			.where(
				and(
					inArray(segnalazione.idPalestra, affectedIds),
					sql`${segnalazione.createdAt} + (${segnalazione.ttlMinuti}::integer * interval '1 minute') > ${nowIso}::timestamptz`
				)
			);

		const { daAzzerare, daRicalcolare } = calcolaAggiornamentiCachePalestre(
			affectedIds,
			rimanentiValide,
			oraMs
		);

		if (daAzzerare.length > 0) {
			await tx
				.update(palestra)
				.set({
					indiceAffollamento: null,
					livelloAttuale: null,
					ultimoAggiornamento: null
				})
				.where(inArray(palestra.id, daAzzerare));
		}

		for (const update of daRicalcolare) {
			await tx
				.update(palestra)
				.set({
					indiceAffollamento: update.indiceAffollamento,
					livelloAttuale: update.livelloAttuale,
					ultimoAggiornamento: update.ultimoAggiornamento
				})
				.where(eq(palestra.id, update.idPalestra));
		}

		return {
			segnalazioniEliminate,
			palestreRicalcolate: daRicalcolare.length,
			palestreAzzerate: daAzzerare.length
		};
	});

	return {
		eseguitoIl: nowDate.toISOString(),
		segnalazioniScaduteTrovate: scadute.length,
		segnalazioniEliminate: txResult.segnalazioniEliminate,
		fotoEliminate: esitoFoto.eliminate,
		fotoErrori: esitoFoto.errori,
		palestreRicalcolate: txResult.palestreRicalcolate,
		palestreAzzerate: txResult.palestreAzzerate
	};
}
