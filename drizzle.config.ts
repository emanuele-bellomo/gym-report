import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

if (existsSync('.env')) {
	process.loadEnvFile('.env');
}

// Per le migrazioni (`db:migrate`, `db:push`, `db:studio`) su Supabase si usa il Session Pooler (porta 5432)
// tramite DIRECT_URL, con fallback a DATABASE_URL (es. Postgres locale).
const migrationUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
const isGenerate = process.argv.includes('generate');

if (!migrationUrl && !isGenerate) {
	throw new Error(
		'Imposta DIRECT_URL (o DATABASE_URL) nel file .env prima di eseguire questo comando.'
	);
}

export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	dbCredentials: {
		url: migrationUrl ?? 'postgres://localhost:5432/gym_report'
	},
	verbose: true,
	strict: true
});
