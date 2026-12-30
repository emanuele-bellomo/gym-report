import { asc, desc, eq, inArray } from 'drizzle-orm';
import { normalizzaStreakPerLettura } from '#lib/domain/gamification.ts';
import { db } from '#lib/server/db/index.ts';
import {
	badge,
	microArea,
	palestra,
	profiloUtente,
	segnalazione,
	utenteBadge,
	valutazioneMicroArea
} from '#lib/server/db/schema.ts';
import type {
	Badge,
	ParametriMicroclima,
	Segnalazione,
	UtenteRegistrato,
	ValutazioneMicroArea
} from '#lib/types/domain.ts';

export async function caricaCatalogoBadgeServer(): Promise<Badge[]> {
	const rows = await db.select().from(badge).orderBy(asc(badge.id));
	return rows.map((row) => ({
		id: row.codice,
		nome: row.nome,
		descrizione: row.descrizione,
		icona: row.icona,
		sogliaXP: row.sogliaXp ?? undefined,
		sogliaStreak: row.sogliaStreak ?? undefined,
		sogliaSegnalazioni: row.sogliaSegnalazioni ?? undefined
	}));
}

export async function caricaProfiloUtente(
	userId: string,
	email: string,
	oraMs = Date.now()
): Promise<UtenteRegistrato | null> {
	const [profili, badges] = await Promise.all([
		db.select().from(profiloUtente).where(eq(profiloUtente.userId, userId)).limit(1),
		db
			.select({ codice: badge.codice })
			.from(utenteBadge)
			.innerJoin(badge, eq(utenteBadge.idBadge, badge.id))
			.where(eq(utenteBadge.idUtente, userId))
	]);

	const row = profili[0];
	if (!row) return null;

	const { streakSettimanale, segnalazioniSettimana } = normalizzaStreakPerLettura(
		{
			ultimaSettimanaAttiva: row.ultimaSettimanaAttiva,
			streakSettimanale: row.streakSettimanale,
			segnalazioniSettimana: row.segnalazioniSettimana
		},
		oraMs
	);

	return {
		id: row.userId,
		username: row.username,
		email,
		trustScore: row.trustScore,
		puntiXP: row.puntiXp,
		livello: row.livello,
		streakSettimanale,
		segnalazioniSettimana,
		segnalazioniTotali: row.segnalazioniTotali,
		badgeIds: badges.map((b) => b.codice),
		notificheAttive: row.notificheAttive
	};
}

export async function aggiornaPreferenzeProfilo(
	userId: string,
	input: { notificheAttive: boolean }
): Promise<boolean> {
	const updated = await db
		.update(profiloUtente)
		.set({ notificheAttive: input.notificheAttive })
		.where(eq(profiloUtente.userId, userId))
		.returning({ userId: profiloUtente.userId });

	return updated.length > 0;
}

export async function caricaSegnalazioniUtente(
	userId: string,
	limit = 50
): Promise<Segnalazione[]> {
	const rows = await db
		.select({
			id: segnalazione.id,
			idPalestra: segnalazione.idPalestra,
			palestraNome: palestra.nome,
			idUtente: segnalazione.idUtente,
			utenteTrustScore: segnalazione.utenteTrustScore,
			createdAt: segnalazione.createdAt,
			ttlMinuti: segnalazione.ttlMinuti,
			affollamento: segnalazione.affollamento,
			aerazione: segnalazione.aerazione,
			igiene: segnalazione.igiene,
			rumore: segnalazione.rumore,
			note: segnalazione.note,
			fotoUrl: segnalazione.fotoUrl,
			xpOttenuti: segnalazione.xpOttenuti
		})
		.from(segnalazione)
		.innerJoin(palestra, eq(segnalazione.idPalestra, palestra.id))
		.where(eq(segnalazione.idUtente, userId))
		.orderBy(desc(segnalazione.createdAt))
		.limit(limit);

	if (rows.length === 0) return [];

	const ids = rows.map((r) => r.id);
	const valutazioni = await db
		.select({
			idSegnalazione: valutazioneMicroArea.idSegnalazione,
			idMicroArea: valutazioneMicroArea.idMicroArea,
			tipo: microArea.tipo,
			stato: valutazioneMicroArea.stato,
			note: valutazioneMicroArea.note
		})
		.from(valutazioneMicroArea)
		.innerJoin(microArea, eq(valutazioneMicroArea.idMicroArea, microArea.id))
		.where(inArray(valutazioneMicroArea.idSegnalazione, ids));

	const valutazioniBySegnalazione = new Map<number, ValutazioneMicroArea[]>();
	for (const v of valutazioni) {
		const list = valutazioniBySegnalazione.get(v.idSegnalazione) ?? [];
		list.push({
			microAreaId: String(v.idMicroArea),
			tipo: v.tipo,
			stato: v.stato,
			note: v.note ?? undefined
		});
		valutazioniBySegnalazione.set(v.idSegnalazione, list);
	}

	return rows.map((r) => {
		const clima: ParametriMicroclima = {};
		if (r.aerazione) clima.aerazione = r.aerazione;
		if (r.igiene) clima.igiene = r.igiene;
		if (r.rumore) clima.rumore = r.rumore;
		const hasClima = Boolean(clima.aerazione || clima.igiene || clima.rumore);

		return {
			id: String(r.id),
			palestraId: String(r.idPalestra),
			palestraNome: r.palestraNome,
			utenteId: r.idUtente,
			utenteTrustScore: r.utenteTrustScore,
			timestamp: r.createdAt.getTime(),
			affollamento: Math.round(r.affollamento),
			microAree: valutazioniBySegnalazione.get(r.id) ?? [],
			clima: hasClima ? clima : undefined,
			note: r.note ?? undefined,
			fotoUrl: r.fotoUrl ?? undefined,
			ttlMinuti: r.ttlMinuti,
			xpOttenuti: r.xpOttenuti,
			sorgente: 'sessione'
		};
	});
}
