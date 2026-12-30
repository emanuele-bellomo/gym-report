import { defineEnvVars } from '@sveltejs/kit/env';

const optionalString = (value: string | undefined) => (value && value.trim() ? value : undefined);

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'The database connection string.',
		schema: optionalString
	},
	ORIGIN: {
		description: 'The app origin (base URL), e.g. `http://localhost:5173`.',
		schema: optionalString
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret used to sign tokens. For production use 32 characters generated with high entropy.',
		schema: optionalString
	},
	SUPABASE_URL: {
		description: 'Supabase project URL, e.g. `https://<project-ref>.supabase.co`.',
		schema: optionalString
	},
	SUPABASE_SECRET_KEY: {
		description:
			'Server-only Supabase secret key (`sb_secret_...` or legacy `service_role`) used for Supabase Storage uploads and cleanup.',
		schema: optionalString
	},
	SUPABASE_STORAGE_BUCKET: {
		description: 'Supabase Storage bucket name for user report photos (default: `segnalazioni`).',
		schema: optionalString
	},
	CRON_SECRET: {
		description:
			'Secret Bearer token protecting scheduled cleanup endpoints (`/api/cron/cleanup-segnalazioni`).',
		schema: optionalString
	}
});
