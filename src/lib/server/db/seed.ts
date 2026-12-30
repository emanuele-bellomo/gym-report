import { existsSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { BADGE_DISPONIBILI } from '#lib/domain/constants.ts';
import * as schema from './schema.ts';

if (existsSync('.env')) {
	process.loadEnvFile('.env');
}

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
	throw new Error('Imposta DIRECT_URL o DATABASE_URL nel file .env prima di eseguire il seed.');
}

const client = postgres(connectionString, { prepare: false, max: 1 });
const db = drizzle(client, { schema });

async function seedBadges() {
	let upserted = 0;

	for (const b of BADGE_DISPONIBILI) {
		await db
			.insert(schema.badge)
			.values({
				codice: b.id,
				nome: b.nome,
				descrizione: b.descrizione,
				icona: b.icona,
				sogliaXp: b.sogliaXP ?? null,
				sogliaStreak: b.sogliaStreak ?? null,
				sogliaSegnalazioni: b.sogliaSegnalazioni ?? null
			})
			.onConflictDoUpdate({
				target: schema.badge.codice,
				set: {
					nome: b.nome,
					descrizione: b.descrizione,
					icona: b.icona,
					sogliaXp: b.sogliaXP ?? null,
					sogliaStreak: b.sogliaStreak ?? null,
					sogliaSegnalazioni: b.sogliaSegnalazioni ?? null
				}
			});
		upserted += 1;
	}

	console.log(`✓ Seed badge completato: ${upserted} badge sincronizzati.`);
}

async function main() {
	try {
		await seedBadges();
	} finally {
		await client.end();
	}
}

main().catch((err) => {
	console.error('Errore durante il seed:', err);
	process.exit(1);
});
