import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { DATABASE_URL } from '$app/env/private';

// postgres.js apre la connessione solo alla prima query, evitando crash in build senza .env
const client = postgres(DATABASE_URL ?? 'postgres://localhost:5432/gym_report');

export const db = drizzle(client, { schema });
