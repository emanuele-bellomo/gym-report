import { ORIGIN, BETTER_AUTH_SECRET } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { betterAuth } from 'better-auth/minimal';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { eq, sql } from 'drizzle-orm';
import { TRUST_SCORE_INIZIALE } from '#lib/domain/constants.ts';
import { db } from '#lib/server/db/index.ts';
import * as schema from '#lib/server/db/schema.ts';
import { ricalcolaCachePalestre } from '#lib/server/services/cleanup.ts';
import { eliminaFotoSegnalazioni } from '#lib/server/services/storage.ts';

const baseURL = ORIGIN ?? 'http://localhost:5173';
const USERNAME_REGEX = /^[\p{L}\p{N}_.-]{3,30}$/u;
const pendingDeletedUserGyms = new Map<string, number[]>();

/** Estrae il codice errore PostgreSQL (es. '23505') risalendo eventuali wrapper Drizzle (`err.cause`). */
export function estraiCodiceErrorePostgres(err: unknown): string | undefined {
	let current: unknown = err;
	const visited = new Set<unknown>();
	for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth += 1) {
		if (visited.has(current)) break;
		visited.add(current);
		if ('code' in current && typeof (current as { code?: unknown }).code === 'string') {
			return (current as { code: string }).code;
		}
		current = 'cause' in current ? (current as { cause?: unknown }).cause : undefined;
	}
	return undefined;
}

// I fallback servono solo a non bloccare vite build finché .env non è configurato:
// in `hooks.server.ts` Better Auth resta disattivato senza DATABASE_URL e BETTER_AUTH_SECRET.
export const auth = betterAuth({
	appName: 'Gym Report',
	baseURL,
	secret: BETTER_AUTH_SECRET ?? 'dev-only-placeholder-secret-set-env-before-use',
	trustedOrigins: ORIGIN ? [ORIGIN] : ['http://localhost:5173', 'http://localhost:4173'],
	database: drizzleAdapter(db, {
		provider: 'pg',
		schema
	}),
	emailAndPassword: {
		enabled: true,
		minPasswordLength: 6
	},
	user: {
		deleteUser: {
			enabled: true,
			beforeDelete: async (deletedUser) => {
				// SD-05: memorizza le palestre impattate (per riallineare la cache in afterDelete)
				// ed elimina le foto allegate alle segnalazioni dell'utente su Supabase Storage
				const userReports = await db
					.select({
						idPalestra: schema.segnalazione.idPalestra,
						fotoUrl: schema.segnalazione.fotoUrl
					})
					.from(schema.segnalazione)
					.where(eq(schema.segnalazione.idUtente, deletedUser.id));

				const affectedPalestraIds = Array.from(new Set(userReports.map((r) => r.idPalestra)));
				if (affectedPalestraIds.length > 0) {
					pendingDeletedUserGyms.set(deletedUser.id, affectedPalestraIds);
				}

				const fotoUrls = userReports
					.map((r) => r.fotoUrl)
					.filter((url): url is string => Boolean(url));
				if (fotoUrls.length > 0) {
					await eliminaFotoSegnalazioni(fotoUrls);
				}
			},
			afterDelete: async (deletedUser) => {
				const affectedPalestraIds = pendingDeletedUserGyms.get(deletedUser.id) ?? [];
				pendingDeletedUserGyms.delete(deletedUser.id);
				if (affectedPalestraIds.length > 0) {
					await ricalcolaCachePalestre(affectedPalestraIds);
				}
			}
		}
	},
	databaseHooks: {
		user: {
			create: {
				before: async (newUser) => {
					const username = newUser.name.trim();
					if (!USERNAME_REGEX.test(username)) {
						throw new APIError('BAD_REQUEST', {
							message: 'Username non valido: usa 3–30 caratteri (lettere, numeri, . _ -).'
						});
					}

					const [esistente] = await db
						.select({ userId: schema.profiloUtente.userId })
						.from(schema.profiloUtente)
						.where(sql`lower(${schema.profiloUtente.username}) = lower(${username})`)
						.limit(1);

					if (esistente) {
						throw new APIError('CONFLICT', {
							message: 'Questo username è già in uso.'
						});
					}

					return {
						data: {
							...newUser,
							name: username
						}
					};
				},
				after: async (createdUser) => {
					try {
						await db
							.insert(schema.profiloUtente)
							.values({
								userId: createdUser.id,
								username: createdUser.name.trim(),
								trustScore: TRUST_SCORE_INIZIALE,
								puntiXp: 0,
								livello: 1,
								streakSettimanale: 0,
								segnalazioniSettimana: 0,
								segnalazioniTotali: 0,
								notificheAttive: true
							})
							.onConflictDoNothing({ target: schema.profiloUtente.userId });
					} catch (err) {
						// Rollback dell'utente appena creato se fallisce la creazione del profilo
						await db.delete(schema.user).where(eq(schema.user.id, createdUser.id));
						if (estraiCodiceErrorePostgres(err) === '23505') {
							throw new APIError('CONFLICT', {
								message: 'Questo username è già in uso.'
							});
						}
						throw err;
					}
				}
			}
		}
	},
	plugins: [sveltekitCookies(getRequestEvent)]
});

export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = typeof auth.$Infer.Session.user;
