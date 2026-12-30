import { createAuthClient } from 'better-auth/svelte';

export const authClient = createAuthClient();

interface AuthErrorLike {
	code?: string;
	message?: string;
	status?: number;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
	USER_ALREADY_EXISTS: 'Esiste già un account registrato con questa email.',
	USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Esiste già un account registrato con questa email.',
	INVALID_EMAIL_OR_PASSWORD: 'Email o password non valide.',
	INVALID_EMAIL: 'Inserisci un indirizzo email valido.',
	INVALID_PASSWORD: 'Password non corretta.',
	PASSWORD_TOO_SHORT: 'La password deve contenere almeno 6 caratteri.',
	PASSWORD_TOO_LONG: 'La password supera la lunghezza massima consentita.',
	SESSION_EXPIRED: 'Sessione scaduta. Effettua nuovamente l’accesso e riprova.',
	CREDENTIAL_ACCOUNT_NOT_FOUND: 'Account con credenziali email/password non trovato.',
	FAILED_TO_CREATE_USER: 'Impossibile creare l’account. Riprova tra qualche istante.',
	FAILED_TO_DELETE_USER: 'Impossibile eliminare l’account. Riprova tra qualche istante.',
	TOO_MANY_REQUESTS: 'Troppi tentativi ravvicinati. Attendi qualche istante e riprova.'
};

export function traduciErroreAuth(
	error: AuthErrorLike | null | undefined,
	fallback = 'Si è verificato un errore durante l’autenticazione.'
): string {
	if (!error) return fallback;
	if (error.code && AUTH_ERROR_MESSAGES[error.code]) {
		return AUTH_ERROR_MESSAGES[error.code];
	}
	if (error.message && error.message.trim()) {
		return error.message;
	}
	return fallback;
}
