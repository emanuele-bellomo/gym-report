import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { calcolaIndiceAggregato, italySlot, mappaLivello } from '#lib/domain/affollamento.ts';
import {
	RATE_LIMIT_MS,
	SOGLIA_GEOFENCING_METRI,
	TTL_SEGNALAZIONE_MINUTI,
	TTL_SEGNALAZIONE_MS
} from '#lib/domain/constants.ts';
import {
	calcolaAggiornamentoSettimana,
	calcolaLivello,
	calcolaTrustScorePeer,
	calcolaXP
} from '#lib/domain/gamification.ts';
import { verificaProssimita } from '#lib/domain/geofencing.ts';
import { db } from '#lib/server/db/index.ts';
import {
	badge,
	fasciaStorica,
	microArea,
	palestra,
	profiloUtente,
	segnalazione,
	utenteBadge,
	valutazioneMicroArea,
	type BadgeRow,
	type MicroAreaRow
} from '#lib/server/db/schema.ts';
import { sanitizzaNota, servizioModerazione } from '#lib/server/services/moderazione.ts';
import { parsePalestraId } from '#lib/server/services/palestre.ts';
import {
	caricaFotoSegnalazione,
	eliminaFotoSegnalazioni,
	isStorageConfigurato
} from '#lib/server/services/storage.ts';
import type {
	Badge,
	EsitoSegnalazione,
	LivelloAffollamento,
	ParametriMicroclima,
	Segnalazione,
	TipoMicroArea,
	UtenteRegistrato,
	ValutazioneMicroArea
} from '#lib/types/domain.ts';

const LIVELLI_VALIDI = new Set<LivelloAffollamento>([
	'LIBERA',
	'POCO_AFFOLLATA',
	'AFFOLLATA',
	'PIENA'
]);

const TIPI_MICRO_AREA_VALIDI = new Set<TipoMicroArea>([
	'SALA_PESI',
	'AREA_CARDIO',
	'SALE_CORSI',
	'SPOGLIATOI'
]);

export interface RichiestaMicroAreaInput {
	microAreaId?: number;
	tipo?: TipoMicroArea;
	stato: LivelloAffollamento;
	note: string | null;
}

export interface PayloadSegnalazioneValidato {
	palestraId: number;
	latU: number;
	lonU: number;
	affollamento: number;
	microAree: RichiestaMicroAreaInput[];
	clima?: ParametriMicroclima;
	note: string | null;
}

export interface FotoSegnalazioneUpload {
	bytes: Uint8Array;
	mime?: string;
	consensoPrivacy: boolean;
}

export interface ValutazioneMicroAreaRisolta {
	idMicroArea: number;
	tipo: TipoMicroArea;
	stato: LivelloAffollamento;
	note: string | null;
}

export interface StatoCooldownPalestra {
	cooldownResiduoMs: number;
	prossimoInvioDisponibileIl: number | null;
	ultimaSegnalazioneIl: number | null;
}

export interface RisultatoInvioSegnalazioneServer {
	status: number;
	esito: EsitoSegnalazione;
}

function parseFiniteNumber(raw: unknown): number | null {
	if (typeof raw === 'number') {
		return Number.isFinite(raw) ? raw : null;
	}
	if (typeof raw === 'string' && raw.trim().length > 0) {
		const parsed = Number(raw);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

function parsePositiveInt(raw: unknown): number | null {
	if (typeof raw === 'number') {
		return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
	}
	if (typeof raw === 'string') {
		return parsePalestraId(raw);
	}
	return null;
}

function parseLivelloMicroclima(raw: unknown): 1 | 2 | 3 | null | 'INVALID' {
	if (raw === undefined || raw === null || raw === '') return null;
	const parsed = parseFiniteNumber(raw);
	if (parsed === 1 || parsed === 2 || parsed === 3) {
		return parsed;
	}
	return 'INVALID';
}

/** Valida e normalizza il payload JSON/form di una nuova segnalazione (senza toccare il DB). */
export function validaPayloadSegnalazione(
	raw: unknown
): { ok: true; data: PayloadSegnalazioneValidato } | { ok: false; errore: string } {
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
		return { ok: false, errore: 'Payload della segnalazione non valido.' };
	}

	const body = raw as Record<string, unknown>;

	const palestraId = parsePositiveInt(body.palestraId);
	if (!palestraId) {
		return { ok: false, errore: 'Identificativo palestra non valido.' };
	}

	const latU = parseFiniteNumber(body.latU);
	const lonU = parseFiniteNumber(body.lonU);
	if (latU === null || lonU === null || latU < -90 || latU > 90 || lonU < -180 || lonU > 180) {
		return {
			ok: false,
			errore: 'Coordinate GPS mancanti o non valide: attiva la geolocalizzazione per inviare.'
		};
	}

	const affollamentoRaw = parseFiniteNumber(body.affollamento);
	if (affollamentoRaw === null || affollamentoRaw < 0 || affollamentoRaw > 100) {
		return {
			ok: false,
			errore: 'Indica un livello di affollamento valido compreso tra 0 e 100.'
		};
	}
	const affollamento = Math.round(affollamentoRaw);

	// Micro-aree opzionali
	const microAree: RichiestaMicroAreaInput[] = [];
	if (body.microAree !== undefined && body.microAree !== null) {
		if (!Array.isArray(body.microAree)) {
			return { ok: false, errore: 'Il campo microAree deve essere un elenco valido.' };
		}
		if (body.microAree.length > 20) {
			return { ok: false, errore: 'Troppe micro-aree specificate nella segnalazione.' };
		}

		for (const item of body.microAree) {
			if (typeof item !== 'object' || item === null || Array.isArray(item)) {
				return { ok: false, errore: 'Valutazione micro-area non valida.' };
			}
			const entry = item as Record<string, unknown>;

			const stato = entry.stato;
			if (typeof stato !== 'string' || !LIVELLI_VALIDI.has(stato as LivelloAffollamento)) {
				return { ok: false, errore: 'Stato di affollamento della micro-area non valido.' };
			}

			let microAreaId: number | undefined;
			if (
				entry.microAreaId !== undefined &&
				entry.microAreaId !== null &&
				entry.microAreaId !== ''
			) {
				const parsedId = parsePositiveInt(entry.microAreaId);
				if (!parsedId) {
					return { ok: false, errore: 'Identificativo micro-area non valido.' };
				}
				microAreaId = parsedId;
			}

			let tipo: TipoMicroArea | undefined;
			if (entry.tipo !== undefined && entry.tipo !== null && entry.tipo !== '') {
				if (
					typeof entry.tipo !== 'string' ||
					!TIPI_MICRO_AREA_VALIDI.has(entry.tipo as TipoMicroArea)
				) {
					return { ok: false, errore: 'Tipo di micro-area non riconosciuto.' };
				}
				tipo = entry.tipo as TipoMicroArea;
			}

			if (!microAreaId && !tipo) {
				return {
					ok: false,
					errore: 'Ogni valutazione micro-area deve indicare microAreaId oppure tipo.'
				};
			}

			if (entry.note !== undefined && entry.note !== null && typeof entry.note !== 'string') {
				return { ok: false, errore: 'Le note della micro-area devono essere testo.' };
			}

			microAree.push({
				microAreaId,
				tipo,
				stato: stato as LivelloAffollamento,
				note: sanitizzaNota(typeof entry.note === 'string' ? entry.note : null)
			});
		}
	}

	// Microclima opzionale (valori 1..3)
	let clima: ParametriMicroclima | undefined;
	if (body.clima !== undefined && body.clima !== null) {
		if (typeof body.clima !== 'object' || Array.isArray(body.clima)) {
			return { ok: false, errore: 'I parametri microclima devono essere un oggetto valido.' };
		}
		const climaObj = body.clima as Record<string, unknown>;
		const aerazione = parseLivelloMicroclima(climaObj.aerazione);
		const igiene = parseLivelloMicroclima(climaObj.igiene);
		const rumore = parseLivelloMicroclima(climaObj.rumore);

		if (aerazione === 'INVALID' || igiene === 'INVALID' || rumore === 'INVALID') {
			return {
				ok: false,
				errore: 'I parametri di microclima (aerazione, igiene, rumore) devono essere tra 1 e 3.'
			};
		}

		const parsedClima: ParametriMicroclima = {};
		if (aerazione !== null) parsedClima.aerazione = aerazione;
		if (igiene !== null) parsedClima.igiene = igiene;
		if (rumore !== null) parsedClima.rumore = rumore;

		if (parsedClima.aerazione || parsedClima.igiene || parsedClima.rumore) {
			clima = parsedClima;
		}
	}

	// Nota principale opzionale
	if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
		return { ok: false, errore: 'La nota deve essere un testo valido.' };
	}
	const note = sanitizzaNota(typeof body.note === 'string' ? body.note : null);

	return {
		ok: true,
		data: {
			palestraId,
			latU,
			lonU,
			affollamento,
			microAree,
			clima,
			note
		}
	};
}

/** Risolve e valida le micro-aree richieste rispetto a quelle realmente registrate per la palestra. */
export function risolviValutazioniMicroAree(
	richieste: readonly RichiestaMicroAreaInput[],
	microAreePalestra: readonly Pick<MicroAreaRow, 'id' | 'tipo'>[]
): { ok: true; valutazioni: ValutazioneMicroAreaRisolta[] } | { ok: false; errore: string } {
	if (richieste.length === 0) {
		return { ok: true, valutazioni: [] };
	}

	const byId = new Map<number, Pick<MicroAreaRow, 'id' | 'tipo'>>();
	const byTipo = new Map<TipoMicroArea, Pick<MicroAreaRow, 'id' | 'tipo'>[]>();

	for (const area of microAreePalestra) {
		byId.set(area.id, area);
		const list = byTipo.get(area.tipo) ?? [];
		list.push(area);
		byTipo.set(area.tipo, list);
	}

	const seen = new Set<number>();
	const valutazioni: ValutazioneMicroAreaRisolta[] = [];

	for (const req of richieste) {
		let target: Pick<MicroAreaRow, 'id' | 'tipo'> | undefined;

		if (req.microAreaId !== undefined) {
			target = byId.get(req.microAreaId);
			if (!target) {
				return {
					ok: false,
					errore: 'Una o più micro-aree selezionate non appartengono a questa palestra.'
				};
			}
			if (req.tipo && req.tipo !== target.tipo) {
				return {
					ok: false,
					errore: 'Incoerenza tra identificativo e tipo di una micro-area selezionata.'
				};
			}
		} else if (req.tipo) {
			const matches = byTipo.get(req.tipo) ?? [];
			if (matches.length !== 1) {
				return {
					ok: false,
					errore: 'Specifica un identificativo micro-area valido per questa palestra.'
				};
			}
			target = matches[0];
		}

		if (!target) {
			return { ok: false, errore: 'Micro-area non valida per questa palestra.' };
		}
		if (seen.has(target.id)) {
			return { ok: false, errore: 'Valutazione duplicata per la stessa micro-area.' };
		}
		seen.add(target.id);

		valutazioni.push({
			idMicroArea: target.id,
			tipo: target.tipo,
			stato: req.stato,
			note: req.note
		});
	}

	return { ok: true, valutazioni };
}

export function mappaBadgeRow(row: BadgeRow): Badge {
	return {
		id: row.codice,
		nome: row.nome,
		descrizione: row.descrizione,
		icona: row.icona,
		sogliaXP: row.sogliaXp ?? undefined,
		sogliaStreak: row.sogliaStreak ?? undefined,
		sogliaSegnalazioni: row.sogliaSegnalazioni ?? undefined
	};
}

/** Valuta quali badge del catalogo DB risultano appena sbloccati per le metriche aggiornate (SD-02). */
export function selezionaNuoviBadgeDaCatalogo(
	catalogoBadge: readonly BadgeRow[],
	giaSbloccatiDbIds: ReadonlySet<number>,
	metriche: {
		puntiXP: number;
		streakSettimanale: number;
		segnalazioniTotali: number;
	}
): BadgeRow[] {
	return catalogoBadge.filter((b) => {
		if (giaSbloccatiDbIds.has(b.id)) return false;

		const haAlmenoUnaSoglia =
			b.sogliaXp !== null || b.sogliaStreak !== null || b.sogliaSegnalazioni !== null;
		if (!haAlmenoUnaSoglia) return false;

		if (b.sogliaXp !== null && metriche.puntiXP < b.sogliaXp) return false;
		if (b.sogliaStreak !== null && metriche.streakSettimanale < b.sogliaStreak) return false;
		if (b.sogliaSegnalazioni !== null && metriche.segnalazioniTotali < b.sogliaSegnalazioni) {
			return false;
		}

		return true;
	});
}

function calcolaCooldownDaUltimaData(
	ultimaCreatedAt: Date | null | undefined,
	oraMs: number
): StatoCooldownPalestra {
	if (!ultimaCreatedAt) {
		return {
			cooldownResiduoMs: 0,
			prossimoInvioDisponibileIl: null,
			ultimaSegnalazioneIl: null
		};
	}

	const ultimaMs = ultimaCreatedAt.getTime();
	const disponibileIl = ultimaMs + RATE_LIMIT_MS;
	const residuo = Math.max(0, disponibileIl - oraMs);

	return {
		cooldownResiduoMs: residuo,
		prossimoInvioDisponibileIl: residuo > 0 ? disponibileIl : null,
		ultimaSegnalazioneIl: ultimaMs
	};
}

/** Restituisce il cooldown anti-spam residuo (RF-17: 30 min) per una coppia (utente, palestra). */
export async function ottieniCooldownPalestraServer(
	userId: string,
	palestraId: number,
	oraMs = Date.now()
): Promise<StatoCooldownPalestra> {
	const [ultima] = await db
		.select({ createdAt: segnalazione.createdAt })
		.from(segnalazione)
		.where(and(eq(segnalazione.idUtente, userId), eq(segnalazione.idPalestra, palestraId)))
		.orderBy(desc(segnalazione.createdAt))
		.limit(1);

	return calcolaCooldownDaUltimaData(ultima?.createdAt, oraMs);
}

/**
 * Flusso completo SD-01 + SD-02 lato server:
 * 1. Validazione input e micro-aree della palestra
 * 2. Pre-check rate-limit 30 min (RF-17)
 * 3. Geofencing Haversine <= 100 m (RF-14, RF-15) senza persistere latU/lonU (RNF-10)
 * 4. Moderazione testi/foto (UC-08, RNF-11) e upload sanitizzato su Supabase Storage
 * 5. Transazione atomica Drizzle: lock profilo, verifica rate-limit, insert segnalazione + micro-aree,
 *    ricalcolo C_agg(t) e cache palestra, upsert media incrementale fascia_storica,
 *    motore gamification (XP, Trust Score alfa=0.85, livello, streak settimanale, badge).
 *    In caso di errore/rollback elimina automaticamente l'eventuale foto già caricata.
 */
export async function inviaSegnalazioneServer(params: {
	userId: string;
	email: string;
	payload: unknown;
	foto?: FotoSegnalazioneUpload | null;
	oraMs?: number;
}): Promise<RisultatoInvioSegnalazioneServer> {
	// 1. Validazione input base
	const validazione = validaPayloadSegnalazione(params.payload);
	if (!validazione.ok) {
		return {
			status: 400,
			esito: {
				successo: false,
				codiceErrore: 'VALIDAZIONE',
				messaggio: validazione.errore
			}
		};
	}

	const input = validazione.data;
	const oraPreCheck = params.oraMs ?? Date.now();

	// Carica palestra, micro-aree e verifica esistenza profilo utente
	const [palestreRows, microAreeRows, profiliRows] = await Promise.all([
		db.select().from(palestra).where(eq(palestra.id, input.palestraId)).limit(1),
		db
			.select({ id: microArea.id, tipo: microArea.tipo })
			.from(microArea)
			.where(eq(microArea.idPalestra, input.palestraId)),
		db
			.select({ userId: profiloUtente.userId })
			.from(profiloUtente)
			.where(eq(profiloUtente.userId, params.userId))
			.limit(1)
	]);

	const palestraRow = palestreRows[0];
	if (!palestraRow) {
		return {
			status: 404,
			esito: {
				successo: false,
				codiceErrore: 'NON_TROVATA',
				messaggio: 'Palestra non trovata nel catalogo.'
			}
		};
	}

	if (profiliRows.length === 0) {
		return {
			status: 404,
			esito: {
				successo: false,
				codiceErrore: 'NON_AUTENTICATO',
				messaggio: 'Profilo utente non trovato. Effettua nuovamente l’accesso.'
			}
		};
	}

	const microAreeRisolte = risolviValutazioniMicroAree(input.microAree, microAreeRows);
	if (!microAreeRisolte.ok) {
		return {
			status: 400,
			esito: {
				successo: false,
				codiceErrore: 'VALIDAZIONE',
				messaggio: microAreeRisolte.errore
			}
		};
	}
	const valutazioni = microAreeRisolte.valutazioni;

	// 2. Pre-check rate-limit (RF-17) prima di eseguire upload esterni su Storage
	const preCooldown = await ottieniCooldownPalestraServer(
		params.userId,
		palestraRow.id,
		oraPreCheck
	);
	if (preCooldown.cooldownResiduoMs > 0) {
		const minResidui = Math.ceil(preCooldown.cooldownResiduoMs / 60_000);
		return {
			status: 429,
			esito: {
				successo: false,
				codiceErrore: 'RATE_LIMIT',
				cooldownResiduoMs: preCooldown.cooldownResiduoMs,
				messaggio: `Hai già segnalato questa palestra di recente. Attendi ancora ${minResidui} min.`
			}
		};
	}

	// 3. Geofencing Haversine <= 100 m lato server (RF-14, RF-15, RNF-10: latU/lonU mai salvate)
	const esitoGeo = verificaProssimita(input.latU, input.lonU, {
		latitudine: palestraRow.latitudine,
		longitudine: palestraRow.longitudine
	});
	if (!esitoGeo.valido) {
		const distanzaMetri = Math.round(esitoGeo.distanzaMetri);
		return {
			status: 422,
			esito: {
				successo: false,
				codiceErrore: 'FUORI_RAGGIO',
				distanzaMetri,
				messaggio: `Ti trovi a ${distanzaMetri} m dalla palestra (devi essere entro ${SOGLIA_GEOFENCING_METRI} m).`
			}
		};
	}

	// 4. Moderazione contenuti opzionali (UC-08, RNF-11) e upload foto sanitizzata
	const noteMicroAree = valutazioni
		.map((v) => v.note)
		.filter((n): n is string => Boolean(n && n.length > 0));
	const haContenutiDaModerare =
		input.note !== null || noteMicroAree.length > 0 || Boolean(params.foto);

	let immagineSanitizzata:
		| {
				bytes: Uint8Array;
				mime: 'image/jpeg' | 'image/png' | 'image/webp';
				estensione: 'jpg' | 'png' | 'webp';
		  }
		| undefined;

	if (haContenutiDaModerare) {
		const esitoMod = await servizioModerazione.verificaContenuto({
			note: input.note,
			noteMicroAree,
			foto: params.foto ?? null
		});
		if (!esitoMod.idoneo) {
			return {
				status: 422,
				esito: {
					successo: false,
					codiceErrore: 'MODERAZIONE',
					messaggio:
						esitoMod.motivo ?? 'Contenuto non consentito: verifica note e foto prima di riprovare.'
				}
			};
		}
		immagineSanitizzata = esitoMod.immagineSanitizzata;
	}

	let uploadedPhotoPath: string | null = null;
	let fotoPublicUrl: string | null = null;

	if (immagineSanitizzata) {
		if (!isStorageConfigurato()) {
			return {
				status: 503,
				esito: {
					successo: false,
					codiceErrore: 'ERRORE_SERVER',
					messaggio:
						'Archivio foto non configurato sul server. Puoi comunque inviare la segnalazione senza foto.'
				}
			};
		}

		try {
			const upload = await caricaFotoSegnalazione({
				bytes: immagineSanitizzata.bytes,
				mime: immagineSanitizzata.mime,
				estensione: immagineSanitizzata.estensione,
				userId: params.userId,
				palestraId: palestraRow.id
			});
			uploadedPhotoPath = upload.path;
			fotoPublicUrl = upload.publicUrl;
		} catch (err) {
			console.error('[segnalazioni] Errore upload foto su Supabase Storage:', err);
			return {
				status: 503,
				esito: {
					successo: false,
					codiceErrore: 'ERRORE_SERVER',
					messaggio: 'Impossibile caricare la foto in questo momento. Riprova tra poco.'
				}
			};
		}
	}

	// 5. Transazione atomica Drizzle (con cleanup automatico della foto su errore/rifiuto)
	try {
		const txResult = await db.transaction(async (tx) => {
			// Lock della riga profilo per serializzare invii concorrenti dello stesso utente
			const [profilo] = await tx
				.select()
				.from(profiloUtente)
				.where(eq(profiloUtente.userId, params.userId))
				.for('update');

			if (!profilo) {
				return { kind: 'missing_profile' as const };
			}

			const oraMs = params.oraMs ?? Date.now();
			const nowDate = new Date(oraMs);

			// Verifica atomica rate-limit 30 min (RF-17) sotto lock
			const [ultima] = await tx
				.select({ createdAt: segnalazione.createdAt })
				.from(segnalazione)
				.where(
					and(eq(segnalazione.idUtente, params.userId), eq(segnalazione.idPalestra, palestraRow.id))
				)
				.orderBy(desc(segnalazione.createdAt))
				.limit(1);

			const cooldown = calcolaCooldownDaUltimaData(ultima?.createdAt, oraMs);
			if (cooldown.cooldownResiduoMs > 0) {
				return { kind: 'rate_limit' as const, cooldownResiduoMs: cooldown.cooldownResiduoMs };
			}

			const valutazioniDomain: ValutazioneMicroArea[] = valutazioni.map((v) => ({
				microAreaId: String(v.idMicroArea),
				tipo: v.tipo,
				stato: v.stato,
				note: v.note ?? undefined
			}));

			// Calcolo XP con moltiplicatori (RF-18, RF-19)
			const dettaglioXP = calcolaXP({
				microAree: valutazioniDomain,
				clima: input.clima,
				note: input.note ?? undefined,
				fotoUrl: fotoPublicUrl ?? undefined
			});

			// Inserimento segnalazione
			const [inserted] = await tx
				.insert(segnalazione)
				.values({
					idPalestra: palestraRow.id,
					idUtente: params.userId,
					createdAt: nowDate,
					ttlMinuti: TTL_SEGNALAZIONE_MINUTI,
					affollamento: input.affollamento,
					aerazione: input.clima?.aerazione ?? null,
					igiene: input.clima?.igiene ?? null,
					rumore: input.clima?.rumore ?? null,
					note: input.note,
					fotoUrl: fotoPublicUrl,
					utenteTrustScore: profilo.trustScore,
					xpOttenuti: dettaglioXP.xpTotali
				})
				.returning();

			if (valutazioni.length > 0) {
				await tx.insert(valutazioneMicroArea).values(
					valutazioni.map((v) => ({
						idSegnalazione: inserted.id,
						idMicroArea: v.idMicroArea,
						stato: v.stato,
						note: v.note
					}))
				);
			}

			// Ricalcolo C_agg(t) sulle segnalazioni valide (< 120 min) e aggiornamento cache palestra
			const cutoffDate = new Date(oraMs - TTL_SEGNALAZIONE_MS);
			const segnalazioniValideRows = await tx
				.select({
					idUtente: segnalazione.idUtente,
					createdAt: segnalazione.createdAt,
					ttlMinuti: segnalazione.ttlMinuti,
					affollamento: segnalazione.affollamento,
					utenteTrustScore: segnalazione.utenteTrustScore
				})
				.from(segnalazione)
				.where(
					and(eq(segnalazione.idPalestra, palestraRow.id), gte(segnalazione.createdAt, cutoffDate))
				);

			const segnalazioniValideDomain = segnalazioniValideRows.map((r) => ({
				utenteId: r.idUtente,
				timestamp: r.createdAt.getTime(),
				ttlMinuti: r.ttlMinuti,
				affollamento: r.affollamento,
				utenteTrustScore: r.utenteTrustScore
			}));

			const cAgg = calcolaIndiceAggregato(segnalazioniValideDomain, oraMs) ?? input.affollamento;
			const livelloAggregato = mappaLivello(cAgg);

			await tx
				.update(palestra)
				.set({
					indiceAffollamento: cAgg,
					livelloAttuale: livelloAggregato,
					ultimoAggiornamento: nowDate
				})
				.where(eq(palestra.id, palestraRow.id));

			// Upsert media incrementale in fascia_storica (slot ora italiana Europe/Rome)
			const slot = italySlot(oraMs);
			await tx
				.insert(fasciaStorica)
				.values({
					idPalestra: palestraRow.id,
					giornoSettimana: slot.day,
					oraInizio: slot.hour,
					affluenzaMedia: input.affollamento,
					campioni: 1
				})
				.onConflictDoUpdate({
					target: [
						fasciaStorica.idPalestra,
						fasciaStorica.giornoSettimana,
						fasciaStorica.oraInizio
					],
					set: {
						affluenzaMedia: sql`LEAST(100, GREATEST(0, (${fasciaStorica.affluenzaMedia} * ${fasciaStorica.campioni} + ${input.affollamento}) / (${fasciaStorica.campioni} + 1)))`,
						campioni: sql`${fasciaStorica.campioni} + 1`
					}
				});

			// SD-02: Motore Gamification & Trust Score (peer cross-validation senza self-bias, alfa = 0.85)
			const { nuovoTrustScore } = calcolaTrustScorePeer(
				profilo.trustScore,
				input.affollamento,
				params.userId,
				segnalazioniValideDomain,
				oraMs
			);
			const nuoviPuntiXp = profilo.puntiXp + dettaglioXP.xpTotali;
			const nuovoLivello = calcolaLivello(nuoviPuntiXp);
			const nuoveSegnalazioniTotali = profilo.segnalazioniTotali + 1;
			const settimana = calcolaAggiornamentoSettimana(
				{
					ultimaSettimanaAttiva: profilo.ultimaSettimanaAttiva,
					streakSettimanale: profilo.streakSettimanale,
					segnalazioniSettimana: profilo.segnalazioniSettimana
				},
				oraMs
			);

			await tx
				.update(profiloUtente)
				.set({
					trustScore: nuovoTrustScore,
					puntiXp: nuoviPuntiXp,
					livello: nuovoLivello,
					streakSettimanale: settimana.streakSettimanale,
					segnalazioniSettimana: settimana.segnalazioniSettimana,
					segnalazioniTotali: nuoveSegnalazioniTotali,
					ultimaSettimanaAttiva: settimana.ultimaSettimanaAttiva
				})
				.where(eq(profiloUtente.userId, params.userId));

			// Sblocco e persistenza nuovi badge leggendo il catalogo `badge`
			const [catalogoBadge, badgeUtenteRows] = await Promise.all([
				tx.select().from(badge),
				tx
					.select({ idBadge: utenteBadge.idBadge })
					.from(utenteBadge)
					.where(eq(utenteBadge.idUtente, params.userId))
			]);

			const giaSbloccatiDbIds = new Set(badgeUtenteRows.map((b) => b.idBadge));
			const nuoviBadgeRows = selezionaNuoviBadgeDaCatalogo(catalogoBadge, giaSbloccatiDbIds, {
				puntiXP: nuoviPuntiXp,
				streakSettimanale: settimana.streakSettimanale,
				segnalazioniTotali: nuoveSegnalazioniTotali
			});

			if (nuoviBadgeRows.length > 0) {
				await tx
					.insert(utenteBadge)
					.values(
						nuoviBadgeRows.map((b) => ({
							idUtente: params.userId,
							idBadge: b.id,
							sbloccatoIl: nowDate
						}))
					)
					.onConflictDoNothing();
			}

			const nuoviBadge = nuoviBadgeRows.map(mappaBadgeRow);
			const tuttiBadgeSbloccatiIds = new Set(giaSbloccatiDbIds);
			for (const b of nuoviBadgeRows) {
				tuttiBadgeSbloccatiIds.add(b.id);
			}
			const badgeIdsAggiornati = catalogoBadge
				.filter((b) => tuttiBadgeSbloccatiIds.has(b.id))
				.map((b) => b.codice);

			const segnalazioneCreata: Segnalazione = {
				id: String(inserted.id),
				palestraId: String(palestraRow.id),
				palestraNome: palestraRow.nome,
				utenteId: params.userId,
				utenteTrustScore: profilo.trustScore,
				timestamp: inserted.createdAt.getTime(),
				affollamento: Math.round(inserted.affollamento),
				microAree: valutazioniDomain,
				clima: input.clima,
				note: inserted.note ?? undefined,
				fotoUrl: inserted.fotoUrl ?? undefined,
				ttlMinuti: inserted.ttlMinuti,
				xpOttenuti: inserted.xpOttenuti,
				sorgente: 'sessione'
			};

			const utenteAggiornato: UtenteRegistrato = {
				id: profilo.userId,
				username: profilo.username,
				email: params.email,
				trustScore: nuovoTrustScore,
				puntiXP: nuoviPuntiXp,
				livello: nuovoLivello,
				streakSettimanale: settimana.streakSettimanale,
				segnalazioniSettimana: settimana.segnalazioniSettimana,
				segnalazioniTotali: nuoveSegnalazioniTotali,
				badgeIds: badgeIdsAggiornati,
				notificheAttive: profilo.notificheAttive
			};

			return {
				kind: 'ok' as const,
				esito: {
					successo: true,
					messaggio: 'Segnalazione inviata con successo.',
					segnalazione: segnalazioneCreata,
					indiceAggregato: cAgg,
					livelloAggregato,
					cooldownResiduoMs: RATE_LIMIT_MS,
					ricompense: {
						xpOttenuti: dettaglioXP.xpTotali,
						nuovoTrustScore,
						nuovoLivello,
						nuoviBadge
					},
					utente: utenteAggiornato
				} satisfies EsitoSegnalazione
			};
		});

		if (txResult.kind === 'missing_profile') {
			if (uploadedPhotoPath) await eliminaFotoSegnalazioni([uploadedPhotoPath]);
			return {
				status: 404,
				esito: {
					successo: false,
					codiceErrore: 'NON_AUTENTICATO',
					messaggio: 'Profilo utente non trovato. Effettua nuovamente l’accesso.'
				}
			};
		}

		if (txResult.kind === 'rate_limit') {
			if (uploadedPhotoPath) await eliminaFotoSegnalazioni([uploadedPhotoPath]);
			const minResidui = Math.ceil(txResult.cooldownResiduoMs / 60_000);
			return {
				status: 429,
				esito: {
					successo: false,
					codiceErrore: 'RATE_LIMIT',
					cooldownResiduoMs: txResult.cooldownResiduoMs,
					messaggio: `Hai già segnalato questa palestra di recente. Attendi ancora ${minResidui} min.`
				}
			};
		}

		return {
			status: 201,
			esito: txResult.esito
		};
	} catch (err) {
		if (uploadedPhotoPath) {
			await eliminaFotoSegnalazioni([uploadedPhotoPath]);
		}
		console.error('[segnalazioni] Errore transazione invio segnalazione:', err);
		return {
			status: 500,
			esito: {
				successo: false,
				codiceErrore: 'ERRORE_SERVER',
				messaggio: 'Errore interno durante il salvataggio della segnalazione. Riprova tra poco.'
			}
		};
	}
}
