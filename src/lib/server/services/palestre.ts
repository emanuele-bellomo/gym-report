import { and, asc, between, desc, eq, gte, inArray } from 'drizzle-orm';
import { normalizeSearch } from '#lib/data/municipalities.ts';
import { calcolaStatoPalestra } from '#lib/domain/affollamento.ts';
import { RAGGIO_RICERCA_KM, TTL_SEGNALAZIONE_MS } from '#lib/domain/constants.ts';
import { calcolaDistanzaKm } from '#lib/domain/geofencing.ts';
import { db } from '#lib/server/db/index.ts';
import {
	fasciaStorica,
	microArea,
	palestra,
	segnalazione,
	valutazioneMicroArea
} from '#lib/server/db/schema.ts';
import type {
	CoordinateGPS,
	FasciaStorica,
	LivelloAffollamento,
	MicroArea,
	Palestra,
	ParametriMicroclima,
	RisultatoRicercaPalestra,
	Segnalazione,
	StatoPalestraLive,
	TipoMicroArea,
	ValutazioneMicroArea
} from '#lib/types/domain.ts';

export type OrdinamentoPalestreServer =
	'consigliate' | 'piu-vicine' | 'meno-affollate' | 'piu-recenti';

export interface CercaPalestreOpzioni {
	query?: string;
	comune?: string;
	codiceComune?: string;
	posizione?: CoordinateGPS | null;
	raggioKm?: number;
	filtroLivello?: LivelloAffollamento | 'TUTTE';
	ordinamento?: OrdinamentoPalestreServer;
	oraMs?: number;
}

export interface DettaglioPalestraServer {
	palestra: Palestra;
	stato: StatoPalestraLive;
	segnalazioniAttive: Segnalazione[];
	segnalazioniRecenti: Segnalazione[];
	storico: FasciaStorica[];
}

const MICRO_AREA_ORDER: Record<TipoMicroArea, number> = {
	SALA_PESI: 0,
	AREA_CARDIO: 1,
	SALE_CORSI: 2,
	SPOGLIATOI: 3
};

const KM_PER_DEGREE_LAT = 111.32;

export function parsePalestraId(raw: string): number | null {
	const trimmed = raw.trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const parsed = Number(trimmed);
	if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
	return parsed;
}

export function calcolaBoundingBox(
	posizione: CoordinateGPS,
	raggioKm: number
): { minLat: number; maxLat: number; minLon: number; maxLon: number } {
	const deltaLat = raggioKm / KM_PER_DEGREE_LAT;
	const cosLat = Math.max(0.01, Math.cos((posizione.latitudine * Math.PI) / 180));
	const deltaLon = raggioKm / (KM_PER_DEGREE_LAT * cosLat);

	return {
		minLat: Math.max(-90, posizione.latitudine - deltaLat),
		maxLat: Math.min(90, posizione.latitudine + deltaLat),
		minLon: Math.max(-180, posizione.longitudine - deltaLon),
		maxLon: Math.min(180, posizione.longitudine + deltaLon)
	};
}

function mappaMicroAree(
	rows: { id: number; idPalestra: number; nome: string; tipo: TipoMicroArea }[]
): Map<number, MicroArea[]> {
	const map = new Map<number, MicroArea[]>();
	for (const row of rows) {
		const list = map.get(row.idPalestra) ?? [];
		list.push({
			id: String(row.id),
			nome: row.nome,
			tipo: row.tipo
		});
		map.set(row.idPalestra, list);
	}
	for (const list of map.values()) {
		list.sort((a, b) => MICRO_AREA_ORDER[a.tipo] - MICRO_AREA_ORDER[b.tipo]);
	}
	return map;
}

function mappaPalestraRow(row: typeof palestra.$inferSelect, microAree: MicroArea[]): Palestra {
	return {
		id: String(row.id),
		nome: row.nome,
		indirizzo: row.indirizzo,
		comune: row.comune,
		codiceComune: row.codiceComune ?? '',
		regione: row.regione ?? '',
		latitudine: row.latitudine,
		longitudine: row.longitudine,
		sitoUfficiale: row.sitoUfficiale ?? undefined,
		microAree,
		indiceAffollamento: row.indiceAffollamento,
		livelloAttuale: row.livelloAttuale
	};
}

async function caricaValutazioniPerSegnalazioni(
	segnalazioneIds: number[]
): Promise<Map<number, ValutazioneMicroArea[]>> {
	const map = new Map<number, ValutazioneMicroArea[]>();
	if (segnalazioneIds.length === 0) return map;

	const rows = await db
		.select({
			idSegnalazione: valutazioneMicroArea.idSegnalazione,
			idMicroArea: valutazioneMicroArea.idMicroArea,
			tipo: microArea.tipo,
			stato: valutazioneMicroArea.stato,
			note: valutazioneMicroArea.note
		})
		.from(valutazioneMicroArea)
		.innerJoin(microArea, eq(valutazioneMicroArea.idMicroArea, microArea.id))
		.where(inArray(valutazioneMicroArea.idSegnalazione, segnalazioneIds));

	for (const row of rows) {
		const list = map.get(row.idSegnalazione) ?? [];
		list.push({
			microAreaId: String(row.idMicroArea),
			tipo: row.tipo,
			stato: row.stato,
			note: row.note ?? undefined
		});
		map.set(row.idSegnalazione, list);
	}

	return map;
}

function mappaSegnalazioneRow(
	row: typeof segnalazione.$inferSelect,
	palestraNome: string,
	microAree: ValutazioneMicroArea[]
): Segnalazione {
	const clima: ParametriMicroclima = {};
	if (row.aerazione) clima.aerazione = row.aerazione;
	if (row.igiene) clima.igiene = row.igiene;
	if (row.rumore) clima.rumore = row.rumore;
	const hasClima = Boolean(clima.aerazione || clima.igiene || clima.rumore);

	return {
		id: String(row.id),
		palestraId: String(row.idPalestra),
		palestraNome,
		utenteId: row.idUtente,
		utenteTrustScore: row.utenteTrustScore,
		timestamp: row.createdAt.getTime(),
		affollamento: Math.round(row.affollamento),
		microAree,
		clima: hasClima ? clima : undefined,
		note: row.note ?? undefined,
		fotoUrl: row.fotoUrl ?? undefined,
		ttlMinuti: row.ttlMinuti,
		xpOttenuti: row.xpOttenuti,
		sorgente: 'sessione'
	};
}

export function normalizzaFasceStoriche(
	rows: {
		giornoSettimana: number;
		oraInizio: number;
		affluenzaMedia: number;
		campioni: number;
	}[],
	giornoFiltro?: number
): FasciaStorica[] {
	const byKey = new Map<string, { affluenzaMedia: number; campioni: number }>();
	for (const r of rows) {
		byKey.set(`${r.giornoSettimana}:${r.oraInizio}`, {
			affluenzaMedia: r.affluenzaMedia,
			campioni: r.campioni
		});
	}

	const giorni = giornoFiltro !== undefined ? [giornoFiltro] : [0, 1, 2, 3, 4, 5, 6];
	const fasce: FasciaStorica[] = [];

	for (const giorno of giorni) {
		for (let ora = 0; ora < 24; ora += 1) {
			const hit = byKey.get(`${giorno}:${ora}`);
			fasce.push({
				giornoSettimana: giorno,
				oraInizio: ora,
				affluenzaMedia: hit && hit.campioni > 0 ? Math.round(hit.affluenzaMedia) : null,
				campioni: hit?.campioni ?? 0
			});
		}
	}

	return fasce;
}

/**
 * Ricerca palestre reali da PostgreSQL con filtri testuali, comune ISTAT,
 * geofiltro bounding-box + distanza Haversine esatta e calcolo live di C_agg(t).
 */
export async function cercaPalestreServer(
	opzioni: CercaPalestreOpzioni = {}
): Promise<RisultatoRicercaPalestra[]> {
	const oraMs = opzioni.oraMs ?? Date.now();
	const raggioKm = Math.min(200, Math.max(1, opzioni.raggioKm ?? RAGGIO_RICERCA_KM));
	const conditions = [];

	if (opzioni.codiceComune?.trim()) {
		conditions.push(eq(palestra.codiceComune, opzioni.codiceComune.trim()));
	}

	if (opzioni.posizione) {
		const bbox = calcolaBoundingBox(opzioni.posizione, raggioKm);
		conditions.push(between(palestra.latitudine, bbox.minLat, bbox.maxLat));
		conditions.push(between(palestra.longitudine, bbox.minLon, bbox.maxLon));
	}

	const palestreRows = await db
		.select()
		.from(palestra)
		.where(conditions.length > 0 ? and(...conditions) : undefined)
		.orderBy(asc(palestra.nome));

	if (palestreRows.length === 0) return [];

	const queryTokens = normalizeSearch(opzioni.query ?? '')
		.split(' ')
		.filter(Boolean);
	const comuneTokens = normalizeSearch(opzioni.comune ?? '')
		.split(' ')
		.filter(Boolean);

	const candidateRows = palestreRows.filter((row) => {
		if (comuneTokens.length > 0) {
			const comuneNorm = normalizeSearch(`${row.comune} ${row.regione ?? ''}`);
			if (!comuneTokens.every((t) => comuneNorm.includes(t))) return false;
		}
		if (queryTokens.length > 0) {
			const testo = normalizeSearch(
				`${row.nome} ${row.indirizzo} ${row.comune} ${row.regione ?? ''}`
			);
			if (!queryTokens.every((t) => testo.includes(t))) return false;
		}
		if (opzioni.posizione) {
			const dist = calcolaDistanzaKm(opzioni.posizione, {
				latitudine: row.latitudine,
				longitudine: row.longitudine
			});
			if (dist > raggioKm) return false;
		}
		return true;
	});

	if (candidateRows.length === 0) return [];

	const candidateIds = candidateRows.map((r) => r.id);
	const cutoffDate = new Date(oraMs - TTL_SEGNALAZIONE_MS);

	const [microAreeRows, segnalazioniRows] = await Promise.all([
		db.select().from(microArea).where(inArray(microArea.idPalestra, candidateIds)),
		db
			.select()
			.from(segnalazione)
			.where(
				and(inArray(segnalazione.idPalestra, candidateIds), gte(segnalazione.createdAt, cutoffDate))
			)
			.orderBy(desc(segnalazione.createdAt))
	]);

	const microAreeByPalestra = mappaMicroAree(microAreeRows);
	const valutazioniBySegnalazione = await caricaValutazioniPerSegnalazioni(
		segnalazioniRows.map((s) => s.id)
	);

	const nomeByPalestraId = new Map(candidateRows.map((p) => [p.id, p.nome]));
	const segnalazioniByPalestra = new Map<number, Segnalazione[]>();

	for (const sRow of segnalazioniRows) {
		const list = segnalazioniByPalestra.get(sRow.idPalestra) ?? [];
		list.push(
			mappaSegnalazioneRow(
				sRow,
				nomeByPalestraId.get(sRow.idPalestra) ?? '',
				valutazioniBySegnalazione.get(sRow.id) ?? []
			)
		);
		segnalazioniByPalestra.set(sRow.idPalestra, list);
	}

	const risultati: RisultatoRicercaPalestra[] = [];

	for (const row of candidateRows) {
		const palestraModel = mappaPalestraRow(row, microAreeByPalestra.get(row.id) ?? []);
		const segnalazioniPalestra = segnalazioniByPalestra.get(row.id) ?? [];
		const stato = calcolaStatoPalestra(palestraModel, segnalazioniPalestra, oraMs);

		palestraModel.indiceAffollamento = stato.indiceAggregato;
		palestraModel.livelloAttuale = stato.livelloAttuale;

		if (
			opzioni.filtroLivello &&
			opzioni.filtroLivello !== 'TUTTE' &&
			stato.livelloAttuale !== opzioni.filtroLivello
		) {
			continue;
		}

		const distanzaKm = opzioni.posizione
			? calcolaDistanzaKm(opzioni.posizione, {
					latitudine: row.latitudine,
					longitudine: row.longitudine
				})
			: null;

		risultati.push({ palestra: palestraModel, stato, distanzaKm });
	}

	const ordinamento = opzioni.ordinamento ?? 'consigliate';
	risultati.sort((a, b) => {
		if (ordinamento === 'meno-affollate') {
			const aVal = a.stato.indiceAggregato ?? 999;
			const bVal = b.stato.indiceAggregato ?? 999;
			if (aVal !== bVal) return aVal - bVal;
		} else if (ordinamento === 'piu-recenti') {
			const aTime = a.stato.ultimoAggiornamento ?? -1;
			const bTime = b.stato.ultimoAggiornamento ?? -1;
			if (aTime !== bTime) return bTime - aTime;
		} else if (
			(ordinamento === 'piu-vicine' || ordinamento === 'consigliate') &&
			opzioni.posizione
		) {
			const distDiff = (a.distanzaKm ?? Infinity) - (b.distanzaKm ?? Infinity);
			if (distDiff !== 0) return distDiff;
		}

		return a.palestra.nome.localeCompare(b.palestra.nome, 'it');
	});

	return risultati;
}

const LIMITE_SEGNALAZIONI_RECENTI_UI = 30;

/**
 * Unisce le segnalazioni attive (senza limite di riga, per calcolare C_agg(t) coerente con Home/Mappa)
 * e le ultime segnalazioni recenti (per la lista UI troncata a `limiteRecenti`).
 */
export function separaSegnalazioniDettaglio<T extends { id: number; createdAt: Date }>(
	attiveRows: readonly T[],
	recentiRows: readonly T[],
	limiteRecenti = LIMITE_SEGNALAZIONI_RECENTI_UI
): { tutteUniche: T[]; recentiIds: number[] } {
	const byId = new Map<number, T>();
	for (const row of attiveRows) {
		byId.set(row.id, row);
	}
	for (const row of recentiRows) {
		if (!byId.has(row.id)) {
			byId.set(row.id, row);
		}
	}

	const ordinate = Array.from(byId.values()).sort(
		(a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id
	);

	return {
		tutteUniche: ordinate,
		recentiIds: ordinate.slice(0, limiteRecenti).map((r) => r.id)
	};
}

/**
 * Carica solo anagrafica e micro-aree di una palestra (leggero, senza segnalazioni o storico,
 * usato dalla route `/segnala/[id]`).
 */
export async function ottieniPalestraConMicroAreeServer(
	palestraId: number
): Promise<Palestra | null> {
	const [row] = await db.select().from(palestra).where(eq(palestra.id, palestraId)).limit(1);
	if (!row) return null;

	const microAreeRows = await db
		.select()
		.from(microArea)
		.where(eq(microArea.idPalestra, palestraId));
	const microAreeByPalestra = mappaMicroAree(microAreeRows);
	return mappaPalestraRow(row, microAreeByPalestra.get(palestraId) ?? []);
}

/**
 * Dettaglio completo singola palestra: anagrafica, micro-aree, calcolo live C_agg(t),
 * segnalazioni recenti e fasce storiche settimanali (SD-03).
 */
export async function ottieniDettaglioPalestraServer(
	palestraId: number,
	oraMs?: number
): Promise<DettaglioPalestraServer | null> {
	const [row] = await db.select().from(palestra).where(eq(palestra.id, palestraId)).limit(1);
	if (!row) return null;

	const queryNowMs = oraMs ?? Date.now();
	const cutoffDate = new Date(queryNowMs - TTL_SEGNALAZIONE_MS);

	const [microAreeRows, segnalazioniAttiveRows, segnalazioniRecentiRows, fasceRows] =
		await Promise.all([
			db.select().from(microArea).where(eq(microArea.idPalestra, palestraId)),
			db
				.select()
				.from(segnalazione)
				.where(
					and(eq(segnalazione.idPalestra, palestraId), gte(segnalazione.createdAt, cutoffDate))
				)
				.orderBy(desc(segnalazione.createdAt)),
			db
				.select()
				.from(segnalazione)
				.where(eq(segnalazione.idPalestra, palestraId))
				.orderBy(desc(segnalazione.createdAt))
				.limit(LIMITE_SEGNALAZIONI_RECENTI_UI),
			db
				.select({
					giornoSettimana: fasciaStorica.giornoSettimana,
					oraInizio: fasciaStorica.oraInizio,
					affluenzaMedia: fasciaStorica.affluenzaMedia,
					campioni: fasciaStorica.campioni
				})
				.from(fasciaStorica)
				.where(eq(fasciaStorica.idPalestra, palestraId))
		]);

	const riferimentoMs = oraMs ?? Date.now();
	const microAreeByPalestra = mappaMicroAree(microAreeRows);
	const palestraModel = mappaPalestraRow(row, microAreeByPalestra.get(palestraId) ?? []);

	const { tutteUniche, recentiIds } = separaSegnalazioniDettaglio(
		segnalazioniAttiveRows,
		segnalazioniRecentiRows
	);
	const valutazioniBySegnalazione = await caricaValutazioniPerSegnalazioni(
		tutteUniche.map((s) => s.id)
	);
	const mappateById = new Map<number, Segnalazione>();
	for (const sRow of tutteUniche) {
		mappateById.set(
			sRow.id,
			mappaSegnalazioneRow(sRow, row.nome, valutazioniBySegnalazione.get(sRow.id) ?? [])
		);
	}

	const segnalazioniAttive = segnalazioniAttiveRows
		.map((sRow) => mappateById.get(sRow.id))
		.filter((s): s is Segnalazione => Boolean(s));
	const segnalazioniRecenti = recentiIds
		.map((id) => mappateById.get(id))
		.filter((s): s is Segnalazione => Boolean(s));

	const stato = calcolaStatoPalestra(palestraModel, segnalazioniAttive, riferimentoMs);
	palestraModel.indiceAffollamento = stato.indiceAggregato;
	palestraModel.livelloAttuale = stato.livelloAttuale;

	const storico = normalizzaFasceStoriche(fasceRows);

	return {
		palestra: palestraModel,
		stato,
		segnalazioniAttive,
		segnalazioniRecenti,
		storico
	};
}

/**
 * Restituisce lo storico orario (tabella `fascia_storica`) per una palestra,
 * opzionalmente filtrato su un giorno della settimana (0 = Lunedì .. 6 = Domenica).
 */
export async function ottieniStoricoPalestraServer(
	palestraId: number,
	giornoSettimana?: number
): Promise<FasciaStorica[] | null> {
	const [exists] = await db
		.select({ id: palestra.id })
		.from(palestra)
		.where(eq(palestra.id, palestraId))
		.limit(1);
	if (!exists) return null;

	const whereClause =
		giornoSettimana !== undefined
			? and(
					eq(fasciaStorica.idPalestra, palestraId),
					eq(fasciaStorica.giornoSettimana, giornoSettimana)
				)
			: eq(fasciaStorica.idPalestra, palestraId);

	const rows = await db
		.select({
			giornoSettimana: fasciaStorica.giornoSettimana,
			oraInizio: fasciaStorica.oraInizio,
			affluenzaMedia: fasciaStorica.affluenzaMedia,
			campioni: fasciaStorica.campioni
		})
		.from(fasciaStorica)
		.where(whereClause);

	return normalizzaFasceStoriche(rows, giornoSettimana);
}
