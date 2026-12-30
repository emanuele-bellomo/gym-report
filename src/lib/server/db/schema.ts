import { relations, sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	check,
	date,
	doublePrecision,
	index,
	integer,
	pgEnum,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	unique,
	uniqueIndex
} from 'drizzle-orm/pg-core';
import { account, session, user, verification } from './auth.schema.ts';

// Abilita RLS anche sulle 4 tabelle gestite da Better Auth (default-deny su PostgREST/Supabase) senza toccare auth.schema.ts, che viene rigemerato con npm run auth:schema
user.enableRLS();
session.enableRLS();
account.enableRLS();
verification.enableRLS();

export * from './auth.schema.ts';

export const livelloAffollamentoEnum = pgEnum('livello_affollamento', [
	'LIBERA',
	'POCO_AFFOLLATA',
	'AFFOLLATA',
	'PIENA'
]);

export const tipoMicroAreaEnum = pgEnum('tipo_micro_area', [
	'SALA_PESI',
	'AREA_CARDIO',
	'SALE_CORSI',
	'SPOGLIATOI'
]);

export const profiloUtente = pgTable(
	'profilo_utente',
	{
		userId: text('user_id')
			.primaryKey()
			.references(() => user.id, { onDelete: 'cascade' }),
		username: text('username').notNull().unique(),
		trustScore: doublePrecision('trust_score').notNull().default(0.5),
		puntiXp: integer('punti_xp').notNull().default(0),
		livello: integer('livello').notNull().default(1),
		streakSettimanale: integer('streak_settimanale').notNull().default(0),
		segnalazioniSettimana: integer('segnalazioni_settimana').notNull().default(0),
		segnalazioniTotali: integer('segnalazioni_totali').notNull().default(0),
		ultimaSettimanaAttiva: date('ultima_settimana_attiva', { mode: 'string' }),
		notificheAttive: boolean('notifiche_attive').notNull().default(true),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		uniqueIndex('idx_profilo_utente_username_lower').on(sql`lower(${table.username})`),
		check(
			'profilo_utente_username_length_check',
			sql`length(${table.username}) BETWEEN 3 AND 30 AND ${table.username} = btrim(${table.username})`
		),
		check(
			'profilo_utente_trust_score_check',
			sql`${table.trustScore} >= 0 AND ${table.trustScore} <= 1`
		),
		check('profilo_utente_punti_xp_check', sql`${table.puntiXp} >= 0`),
		check('profilo_utente_livello_check', sql`${table.livello} >= 1`),
		check('profilo_utente_streak_check', sql`${table.streakSettimanale} >= 0`),
		check('profilo_utente_segnalazioni_settimana_check', sql`${table.segnalazioniSettimana} >= 0`),
		check('profilo_utente_segnalazioni_totali_check', sql`${table.segnalazioniTotali} >= 0`)
	]
).enableRLS();

export const badge = pgTable(
	'badge',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		codice: text('codice').notNull().unique(),
		nome: text('nome').notNull().unique(),
		descrizione: text('descrizione').notNull(),
		icona: text('icona')
			.$type<'check' | 'flag' | 'flame' | 'shield' | 'bolt'>()
			.notNull()
			.default('check'),
		sogliaXp: integer('soglia_xp'),
		sogliaStreak: integer('soglia_streak'),
		sogliaSegnalazioni: integer('soglia_segnalazioni')
	},
	(table) => [
		check('badge_icona_check', sql`${table.icona} IN ('check', 'flag', 'flame', 'shield', 'bolt')`),
		check('badge_soglia_xp_check', sql`${table.sogliaXp} IS NULL OR ${table.sogliaXp} > 0`),
		check(
			'badge_soglia_streak_check',
			sql`${table.sogliaStreak} IS NULL OR ${table.sogliaStreak} > 0`
		),
		check(
			'badge_soglia_segnalazioni_check',
			sql`${table.sogliaSegnalazioni} IS NULL OR ${table.sogliaSegnalazioni} > 0`
		),
		check(
			'badge_almeno_una_soglia_check',
			sql`${table.sogliaXp} IS NOT NULL OR ${table.sogliaStreak} IS NOT NULL OR ${table.sogliaSegnalazioni} IS NOT NULL`
		)
	]
).enableRLS();

export const utenteBadge = pgTable(
	'utente_badge',
	{
		idUtente: text('id_utente')
			.notNull()
			.references(() => profiloUtente.userId, { onDelete: 'cascade' }),
		idBadge: bigint('id_badge', { mode: 'number' })
			.notNull()
			.references(() => badge.id, { onDelete: 'cascade' }),
		sbloccatoIl: timestamp('sbloccato_il', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		primaryKey({ columns: [table.idUtente, table.idBadge] }),
		index('idx_utente_badge_id_badge').on(table.idBadge)
	]
).enableRLS();

export const palestra = pgTable(
	'palestra',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		nome: text('nome').notNull(),
		indirizzo: text('indirizzo').notNull(),
		comune: text('comune').notNull(),
		codiceComune: text('codice_comune'),
		regione: text('regione'),
		latitudine: doublePrecision('latitudine').notNull(),
		longitudine: doublePrecision('longitudine').notNull(),
		sitoUfficiale: text('sito_ufficiale'),
		indiceAffollamento: doublePrecision('indice_affollamento'),
		livelloAttuale: livelloAffollamentoEnum('livello_attuale'),
		ultimoAggiornamento: timestamp('ultimo_aggiornamento', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		check('palestra_latitudine_check', sql`${table.latitudine} BETWEEN -90 AND 90`),
		check('palestra_longitudine_check', sql`${table.longitudine} BETWEEN -180 AND 180`),
		check(
			'palestra_indice_affollamento_check',
			sql`${table.indiceAffollamento} IS NULL OR (${table.indiceAffollamento} >= 0 AND ${table.indiceAffollamento} <= 100)`
		),
		index('idx_palestra_comune').on(table.comune),
		index('idx_palestra_coordinate').on(table.latitudine, table.longitudine)
	]
).enableRLS();

export const microArea = pgTable(
	'micro_area',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		idPalestra: bigint('id_palestra', { mode: 'number' })
			.notNull()
			.references(() => palestra.id, { onDelete: 'cascade' }),
		nome: text('nome').notNull(),
		tipo: tipoMicroAreaEnum('tipo').notNull()
	},
	(table) => [
		unique('uq_micro_area_palestra_tipo_nome').on(table.idPalestra, table.tipo, table.nome)
	]
).enableRLS();

export const fasciaStorica = pgTable(
	'fascia_storica',
	{
		idPalestra: bigint('id_palestra', { mode: 'number' })
			.notNull()
			.references(() => palestra.id, { onDelete: 'cascade' }),
		// Convenzione italySlot: 0 = Lunedì .. 6 = Domenica (in SQL usare EXTRACT(ISODOW ...) - 1)
		giornoSettimana: smallint('giorno_settimana').notNull(),
		oraInizio: smallint('ora_inizio').notNull(),
		affluenzaMedia: doublePrecision('affluenza_media').notNull().default(0),
		campioni: integer('campioni').notNull().default(0)
	},
	(table) => [
		primaryKey({ columns: [table.idPalestra, table.giornoSettimana, table.oraInizio] }),
		check('fascia_storica_giorno_check', sql`${table.giornoSettimana} BETWEEN 0 AND 6`),
		check('fascia_storica_ora_check', sql`${table.oraInizio} BETWEEN 0 AND 23`),
		check(
			'fascia_storica_affluenza_check',
			sql`${table.affluenzaMedia} >= 0 AND ${table.affluenzaMedia} <= 100`
		),
		check('fascia_storica_campioni_check', sql`${table.campioni} >= 0`)
	]
).enableRLS();

export const segnalazione = pgTable(
	'segnalazione',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		idPalestra: bigint('id_palestra', { mode: 'number' })
			.notNull()
			.references(() => palestra.id, { onDelete: 'cascade' }),
		idUtente: text('id_utente')
			.notNull()
			.references(() => profiloUtente.userId, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		ttlMinuti: smallint('ttl_minuti').notNull().default(120),
		affollamento: doublePrecision('affollamento').notNull(),
		aerazione: smallint('aerazione').$type<1 | 2 | 3>(),
		igiene: smallint('igiene').$type<1 | 2 | 3>(),
		rumore: smallint('rumore').$type<1 | 2 | 3>(),
		note: text('note'),
		fotoUrl: text('foto_url'),
		utenteTrustScore: doublePrecision('utente_trust_score').notNull(),
		xpOttenuti: integer('xp_ottenuti').notNull().default(0)
	},
	(table) => [
		check('segnalazione_ttl_check', sql`${table.ttlMinuti} > 0`),
		check(
			'segnalazione_affollamento_check',
			sql`${table.affollamento} >= 0 AND ${table.affollamento} <= 100`
		),
		check(
			'segnalazione_aerazione_check',
			sql`${table.aerazione} IS NULL OR ${table.aerazione} BETWEEN 1 AND 3`
		),
		check(
			'segnalazione_igiene_check',
			sql`${table.igiene} IS NULL OR ${table.igiene} BETWEEN 1 AND 3`
		),
		check(
			'segnalazione_rumore_check',
			sql`${table.rumore} IS NULL OR ${table.rumore} BETWEEN 1 AND 3`
		),
		check(
			'segnalazione_note_length_check',
			sql`${table.note} IS NULL OR length(${table.note}) <= 500`
		),
		check(
			'segnalazione_trust_score_check',
			sql`${table.utenteTrustScore} >= 0 AND ${table.utenteTrustScore} <= 1`
		),
		check('segnalazione_xp_check', sql`${table.xpOttenuti} >= 0`),
		index('idx_segnalazione_palestra_created_at').on(table.idPalestra, table.createdAt.desc()),
		index('idx_segnalazione_utente_palestra_created_at').on(
			table.idUtente,
			table.idPalestra,
			table.createdAt.desc()
		),
		index('idx_segnalazione_created_at').on(table.createdAt)
	]
).enableRLS();

export const valutazioneMicroArea = pgTable(
	'valutazione_micro_area',
	{
		idSegnalazione: bigint('id_segnalazione', { mode: 'number' })
			.notNull()
			.references(() => segnalazione.id, { onDelete: 'cascade' }),
		idMicroArea: bigint('id_micro_area', { mode: 'number' })
			.notNull()
			.references(() => microArea.id, { onDelete: 'cascade' }),
		stato: livelloAffollamentoEnum('stato').notNull(),
		note: text('note')
	},
	(table) => [
		primaryKey({ columns: [table.idSegnalazione, table.idMicroArea] }),
		check(
			'valutazione_micro_area_note_length_check',
			sql`${table.note} IS NULL OR length(${table.note}) <= 500`
		),
		index('idx_valutazione_micro_area_id_micro_area').on(table.idMicroArea)
	]
).enableRLS();

// Relazioni Drizzle (abilitano `db.query.*.findMany({ with: ... })`)
export const profiloUtenteRelations = relations(profiloUtente, ({ one, many }) => ({
	user: one(user, {
		fields: [profiloUtente.userId],
		references: [user.id]
	}),
	badges: many(utenteBadge),
	segnalazioni: many(segnalazione)
}));

export const badgeRelations = relations(badge, ({ many }) => ({
	utenti: many(utenteBadge)
}));

export const utenteBadgeRelations = relations(utenteBadge, ({ one }) => ({
	utente: one(profiloUtente, {
		fields: [utenteBadge.idUtente],
		references: [profiloUtente.userId]
	}),
	badge: one(badge, {
		fields: [utenteBadge.idBadge],
		references: [badge.id]
	})
}));

export const palestraRelations = relations(palestra, ({ many }) => ({
	microAree: many(microArea),
	fasceStoriche: many(fasciaStorica),
	segnalazioni: many(segnalazione)
}));

export const microAreaRelations = relations(microArea, ({ one, many }) => ({
	palestra: one(palestra, {
		fields: [microArea.idPalestra],
		references: [palestra.id]
	}),
	valutazioni: many(valutazioneMicroArea)
}));

export const fasciaStoricaRelations = relations(fasciaStorica, ({ one }) => ({
	palestra: one(palestra, {
		fields: [fasciaStorica.idPalestra],
		references: [palestra.id]
	})
}));

export const segnalazioneRelations = relations(segnalazione, ({ one, many }) => ({
	palestra: one(palestra, {
		fields: [segnalazione.idPalestra],
		references: [palestra.id]
	}),
	utente: one(profiloUtente, {
		fields: [segnalazione.idUtente],
		references: [profiloUtente.userId]
	}),
	valutazioniMicroAree: many(valutazioneMicroArea)
}));

export const valutazioneMicroAreaRelations = relations(valutazioneMicroArea, ({ one }) => ({
	segnalazione: one(segnalazione, {
		fields: [valutazioneMicroArea.idSegnalazione],
		references: [segnalazione.id]
	}),
	microArea: one(microArea, {
		fields: [valutazioneMicroArea.idMicroArea],
		references: [microArea.id]
	})
}));

// Tipi "inferred" da Drizzle
export type ProfiloUtenteRow = typeof profiloUtente.$inferSelect;
export type NewProfiloUtenteRow = typeof profiloUtente.$inferInsert;
export type BadgeRow = typeof badge.$inferSelect;
export type NewBadgeRow = typeof badge.$inferInsert;
export type PalestraRow = typeof palestra.$inferSelect;
export type NewPalestraRow = typeof palestra.$inferInsert;
export type MicroAreaRow = typeof microArea.$inferSelect;
export type NewMicroAreaRow = typeof microArea.$inferInsert;
export type FasciaStoricaRow = typeof fasciaStorica.$inferSelect;
export type NewFasciaStoricaRow = typeof fasciaStorica.$inferInsert;
export type SegnalazioneRow = typeof segnalazione.$inferSelect;
export type NewSegnalazioneRow = typeof segnalazione.$inferInsert;
export type ValutazioneMicroAreaRow = typeof valutazioneMicroArea.$inferSelect;
export type NewValutazioneMicroAreaRow = typeof valutazioneMicroArea.$inferInsert;
