import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';
import { DATABASE_URL } from '$app/env/private';

// postgres.js apre la connessione solo alla prima query, evitando crash in build senza .env
const client = postgres(DATABASE_URL ?? 'postgres://localhost:5432/gym_report', {
	// prepare: false è obbligatorio con il Transaction Pooler di Supabase (porta 6543) su Vercel Serverless
	prepare: false,
	// max: 5 mantiene basso il pool lato funzione per non saturare le connessioni del pooler
	max: 5
});

export const db = drizzle(client, { schema });
