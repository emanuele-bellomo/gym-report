import { ORIGIN, BETTER_AUTH_SECRET } from '$app/env/private';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';

// I fallback servono solo a non bloccare `vite build` finché `.env` non è configurato:
// in `hooks.server.ts` Better Auth resta disattivato senza DATABASE_URL e BETTER_AUTH_SECRET.
export const auth = betterAuth({
	baseURL: ORIGIN ?? 'http://localhost:5173',
	secret: BETTER_AUTH_SECRET ?? 'dev-only-placeholder-secret-set-env-before-use',
	database: drizzleAdapter(db, { provider: 'pg' }),
	emailAndPassword: { enabled: true },
	plugins: [sveltekitCookies(getRequestEvent)]
});
