import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { DATABASE_URL, BETTER_AUTH_SECRET } from '$app/env/private';

// Better Auth si attiva automaticamente appena .env contiene DATABASE_URL e BETTER_AUTH_SECRET
const handleBetterAuth: Handle = async ({ event, resolve }) => {
	if (!DATABASE_URL || !BETTER_AUTH_SECRET) {
		return resolve(event);
	}

	const [{ auth }, { svelteKitHandler }] = await Promise.all([
		import('#lib/server/auth.ts'),
		import('better-auth/svelte-kit')
	]);

	const session = await auth.api.getSession({ headers: event.request.headers });
	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}

	return svelteKitHandler({ event, resolve, auth, building });
};

export const handle: Handle = handleBetterAuth;
