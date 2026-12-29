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
	}
});
