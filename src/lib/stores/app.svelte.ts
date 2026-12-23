import { DEMO_PALESTRE, creaSegnalazioniDemo } from '#lib/data/demo-gyms.ts';
import { normalizeSearch } from '#lib/data/municipalities.ts';
import {
	calcolaIndiceAggregato,
	calcolaStatoPalestra,
	calcolaStoricoOrario,
	mappaLivello
} from '#lib/domain/affollamento.ts';
import {
	RAGGIO_RICERCA_KM,
	SOGLIA_GEOFENCING_METRI,
	TRUST_SCORE_INIZIALE,
	TTL_SEGNALAZIONE_MINUTI
} from '#lib/domain/constants.ts';
import {
	calcolaCooldownMs,
	calcolaLivello,
	calcolaNuovoTrustScore,
	calcolaStreakSettimanale,
	calcolaXP,
	contaSegnalazioniSettimana,
	valutaBadgeSbloccabili,
	verificaContenutoNote
} from '#lib/domain/gamification.ts';
import { calcolaDistanzaKm, verificaProssimita } from '#lib/domain/geofencing.ts';
import type {
	CoordinateGPS,
	EsitoSegnalazione,
	FasciaStorica,
	LivelloAffollamento,
	LocalitaRicerca,
	NuovaSegnalazioneInput,
	Palestra,
	RisultatoRicercaPalestra,
	Segnalazione,
	StatoPalestraLive,
	UtenteRegistrato
} from '#lib/types/domain.ts';

interface AccountInterno extends UtenteRegistrato {
	passwordVerifier?: string;
	salt?: string;
}

const DEMO_ACCOUNT: AccountInterno = {
	id: 'demo-user-1',
	username: 'AtletaDemo',
	email: 'demo@gymreport.it',
	trustScore: TRUST_SCORE_INIZIALE,
	puntiXP: 0,
	livello: 1,
	streakSettimanale: 0,
	segnalazioniSettimana: 0,
	badgeIds: [],
	notificheAttive: true
};

async function hashDemoPassword(password: string, salt: string): Promise<string> {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
		'deriveBits'
	]);
	const bits = await crypto.subtle.deriveBits(
		{ name: 'PBKDF2', hash: 'SHA-256', iterations: 100_000, salt: encoder.encode(salt) },
		key,
		256
	);
	return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Store reattivo client-side che incapsula i flussi di ControllerPalestre,
 * ControllerSegnalazioni e ControllerAuth fino al collegamento con Drizzle e Better Auth.
 */
class GymReportStore {
	palestre = $state<Palestra[]>([...DEMO_PALESTRE]);
	segnalazioni = $state<Segnalazione[]>(creaSegnalazioniDemo(Date.now()));
	accounts = $state<AccountInterno[]>([{ ...DEMO_ACCOUNT }]);
	utenteCorrenteId = $state<string | null>(null);
	oraMs = $state<number>(Date.now());
	toast = $state<string>('');
	ultimaSegnalazioneId = $state<string | null>(null);

	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	private clockTimer: ReturnType<typeof setInterval> | null = null;

	get utente(): UtenteRegistrato | null {
		if (!this.utenteCorrenteId) return null;
		const acc = this.accounts.find((a) => a.id === this.utenteCorrenteId);
		if (!acc) return null;
		return acc;
	}

	get segnalazioniPersonali(): Segnalazione[] {
		if (!this.utenteCorrenteId) return [];
		return this.segnalazioni
			.filter((s) => s.utenteId === this.utenteCorrenteId)
			.sort((a, b) => b.timestamp - a.timestamp);
	}

	avviaOrologio(): () => void {
		if (this.clockTimer) clearInterval(this.clockTimer);
		this.oraMs = Date.now();
		this.clockTimer = setInterval(() => {
			this.oraMs = Date.now();
		}, 15_000);
		return () => {
			if (this.clockTimer) {
				clearInterval(this.clockTimer);
				this.clockTimer = null;
			}
		};
	}

	mostraToast(messaggio: string): void {
		this.toast = messaggio;
		if (this.toastTimer) clearTimeout(this.toastTimer);
		this.toastTimer = setTimeout(() => {
			this.toast = '';
		}, 4500);
	}

	ottieniPalestra(id: string): Palestra | undefined {
		return this.palestre.find((p) => p.id === id);
	}

	ottieniStatoLive(palestra: Palestra): StatoPalestraLive {
		return calcolaStatoPalestra(palestra, this.segnalazioni, this.oraMs);
	}

	ottieniSegnalazioniPalestra(palestraId: string): Segnalazione[] {
		return this.segnalazioni
			.filter((s) => s.palestraId === palestraId)
			.sort((a, b) => b.timestamp - a.timestamp);
	}

	ottieniStorico(palestraId: string, giornoSettimana: number): FasciaStorica[] {
		return calcolaStoricoOrario(palestraId, giornoSettimana, this.segnalazioni);
	}

	cercaPalestre(opzioni: {
		query?: string;
		localita?: LocalitaRicerca | null;
		posizione?: CoordinateGPS | null;
		raggioKm?: number;
		filtroLivello?: LivelloAffollamento | 'TUTTE';
	}): RisultatoRicercaPalestra[] {
		const tokens = normalizeSearch(opzioni.query ?? '')
			.split(' ')
			.filter(Boolean);
		const localityTokens =
			opzioni.localita?.kind === 'locality'
				? normalizeSearch(opzioni.localita.name).split(' ').filter(Boolean)
				: [];
		const raggioKm = opzioni.raggioKm ?? RAGGIO_RICERCA_KM;

		const risultati: RisultatoRicercaPalestra[] = [];

		for (const palestra of this.palestre) {
			if (
				opzioni.localita?.kind === 'municipality' &&
				palestra.codiceComune !== opzioni.localita.code
			) {
				continue;
			}

			const testoGeo = normalizeSearch(
				`${palestra.comune} ${palestra.indirizzo} ${palestra.regione}`
			);
			if (!localityTokens.every((t) => testoGeo.includes(t))) continue;

			const testoCompleto = `${normalizeSearch(palestra.nome)} ${testoGeo}`;
			if (!tokens.every((t) => testoCompleto.includes(t))) continue;

			const distanzaKm = opzioni.posizione
				? calcolaDistanzaKm(opzioni.posizione, {
						latitudine: palestra.latitudine,
						longitudine: palestra.longitudine
					})
				: null;

			if (distanzaKm !== null && distanzaKm > raggioKm) continue;

			const stato = this.ottieniStatoLive(palestra);
			if (
				opzioni.filtroLivello &&
				opzioni.filtroLivello !== 'TUTTE' &&
				stato.livelloAttuale !== opzioni.filtroLivello
			) {
				continue;
			}

			risultati.push({ palestra, stato, distanzaKm });
		}

		if (opzioni.posizione) {
			risultati.sort((a, b) => (a.distanzaKm ?? Infinity) - (b.distanzaKm ?? Infinity));
		}

		return risultati;
	}

	cooldownResiduoMs(palestraId: string): number {
		if (!this.utenteCorrenteId) return 0;
		return calcolaCooldownMs(this.segnalazioni, this.utenteCorrenteId, palestraId, this.oraMs);
	}

	/** Implementa il flusso SD-01 + SD-02 (Rate Limit -> Geofencing -> Moderazione -> Aggregazione -> Gamification). */
	inviaSegnalazione(input: NuovaSegnalazioneInput): EsitoSegnalazione {
		const utente = this.accounts.find((a) => a.id === this.utenteCorrenteId);
		if (!utente) {
			return {
				successo: false,
				codiceErrore: 'NON_AUTENTICATO',
				messaggio: 'Effettua l’accesso per inviare una segnalazione.'
			};
		}

		const palestra = this.ottieniPalestra(input.palestraId);
		if (!palestra) {
			return {
				successo: false,
				codiceErrore: 'VALIDAZIONE',
				messaggio: 'Palestra non trovata nel catalogo.'
			};
		}

		const ora = Date.now();
		this.oraMs = ora;

		const cooldown = calcolaCooldownMs(this.segnalazioni, utente.id, palestra.id, ora);
		if (cooldown > 0) {
			const minResidui = Math.ceil(cooldown / 60_000);
			return {
				successo: false,
				codiceErrore: 'RATE_LIMIT',
				messaggio: `Hai già segnalato questa palestra di recente. Attendi ancora ${minResidui} min.`
			};
		}

		const esitoGeo = verificaProssimita(input.latU, input.lonU, {
			latitudine: palestra.latitudine,
			longitudine: palestra.longitudine
		});
		if (!esitoGeo.valido) {
			return {
				successo: false,
				codiceErrore: 'FUORI_RAGGIO',
				messaggio: `Ti trovi a ${Math.round(esitoGeo.distanzaMetri)} m dalla palestra (devi essere entro ${SOGLIA_GEOFENCING_METRI} m).`
			};
		}

		if (input.note && !verificaContenutoNote(input.note)) {
			return {
				successo: false,
				codiceErrore: 'MODERAZIONE',
				messaggio:
					'Contenuto non consentito: rimuovi link, contatti personali o linguaggio offensivo.'
			};
		}

		const dettaglioXP = calcolaXP({
			microAree: input.microAree,
			clima: input.clima,
			note: input.note,
			fotoUrl: input.fotoUrl
		});

		const nuovaSegnalazione: Segnalazione = {
			id: crypto.randomUUID(),
			palestraId: palestra.id,
			palestraNome: palestra.nome,
			utenteId: utente.id,
			utenteTrustScore: utente.trustScore,
			timestamp: ora,
			affollamento: Math.round(Math.min(100, Math.max(0, input.affollamento))),
			microAree: input.microAree,
			clima: input.clima,
			note: input.note?.trim() || undefined,
			fotoUrl: input.fotoUrl,
			ttlMinuti: TTL_SEGNALAZIONE_MINUTI,
			xpOttenuti: dettaglioXP.xpTotali,
			sorgente: input.gpsSimulato ? 'gps_simulato' : 'sessione'
		};

		this.segnalazioni = [nuovaSegnalazione, ...this.segnalazioni];

		const segnalazioniPalestra = this.segnalazioni.filter((s) => s.palestraId === palestra.id);
		const cAgg =
			calcolaIndiceAggregato(segnalazioniPalestra, ora) ?? nuovaSegnalazione.affollamento;
		const livelloAggregato = mappaLivello(cAgg);

		palestra.indiceAffollamento = cAgg;
		palestra.livelloAttuale = livelloAggregato;

		// SD-02: aggiornamento Trust Score, XP, livello, streak e badge
		const segnalazioniUtente = this.segnalazioni.filter((s) => s.utenteId === utente.id);
		utente.trustScore = calcolaNuovoTrustScore(
			utente.trustScore,
			nuovaSegnalazione.affollamento,
			cAgg
		);
		utente.puntiXP += dettaglioXP.xpTotali;
		utente.livello = calcolaLivello(utente.puntiXP);
		utente.streakSettimanale = calcolaStreakSettimanale(segnalazioniUtente, ora);
		utente.segnalazioniSettimana = contaSegnalazioniSettimana(segnalazioniUtente, ora);

		const nuoviBadge = valutaBadgeSbloccabili(utente, segnalazioniUtente.length);
		if (nuoviBadge.length > 0) {
			utente.badgeIds = [...utente.badgeIds, ...nuoviBadge.map((b) => b.id)];
		}

		this.ultimaSegnalazioneId = nuovaSegnalazione.id;

		if (utente.notificheAttive) {
			const badgeSuffix = nuoviBadge.length > 0 ? ` · Nuovo badge: ${nuoviBadge[0].nome}` : '';
			this.mostraToast(`Segnalazione pubblicata · +${dettaglioXP.xpTotali} XP${badgeSuffix}`);
		}

		return {
			successo: true,
			messaggio: 'Segnalazione inviata con successo.',
			segnalazione: nuovaSegnalazione,
			indiceAggregato: cAgg,
			livelloAggregato,
			ricompense: {
				xpOttenuti: dettaglioXP.xpTotali,
				nuovoTrustScore: utente.trustScore,
				nuovoLivello: utente.livello,
				nuoviBadge
			}
		};
	}

	accediDemo(): void {
		if (!this.accounts.some((a) => a.id === DEMO_ACCOUNT.id)) {
			this.accounts = [...this.accounts, { ...DEMO_ACCOUNT }];
		}
		this.utenteCorrenteId = DEMO_ACCOUNT.id;
		this.mostraToast('Accesso effettuato con il profilo demo.');
	}

	async registra(
		email: string,
		username: string,
		password: string
	): Promise<{ ok: boolean; errore?: string }> {
		const emailNorm = email.trim().toLowerCase();
		const usernameNorm = username.trim();

		if (!/^[\p{L}\p{N}_.-]{3,24}$/u.test(usernameNorm)) {
			return {
				ok: false,
				errore: 'Lo username deve avere tra 3 e 24 caratteri (lettere, numeri, . _ -).'
			};
		}
		if (password.length < 6) {
			return { ok: false, errore: 'La password deve contenere almeno 6 caratteri.' };
		}
		if (this.accounts.some((a) => a.email === emailNorm)) {
			return { ok: false, errore: 'Esiste già un account registrato con questa email.' };
		}
		if (this.accounts.some((a) => a.username.toLowerCase() === usernameNorm.toLowerCase())) {
			return { ok: false, errore: 'Questo username è già in uso.' };
		}

		const salt = crypto.randomUUID();
		const passwordVerifier = await hashDemoPassword(password, salt);

		const nuovoUtente: AccountInterno = {
			id: crypto.randomUUID(),
			username: usernameNorm,
			email: emailNorm,
			trustScore: TRUST_SCORE_INIZIALE,
			puntiXP: 0,
			livello: 1,
			streakSettimanale: 0,
			segnalazioniSettimana: 0,
			badgeIds: [],
			notificheAttive: true,
			salt,
			passwordVerifier
		};

		this.accounts = [...this.accounts, nuovoUtente];
		this.utenteCorrenteId = nuovoUtente.id;
		this.mostraToast('Account creato · 0 XP · Trust Score 0,5');
		return { ok: true };
	}

	async accedi(email: string, password: string): Promise<{ ok: boolean; errore?: string }> {
		const emailNorm = email.trim().toLowerCase();
		const account = this.accounts.find((a) => a.email === emailNorm);
		if (!account || !account.salt || !account.passwordVerifier) {
			return {
				ok: false,
				errore: 'Account non trovato in questa sessione. Registrati oppure usa il profilo demo.'
			};
		}

		const verifier = await hashDemoPassword(password, account.salt);
		if (verifier !== account.passwordVerifier) {
			return { ok: false, errore: 'Credenziali non valide.' };
		}

		this.utenteCorrenteId = account.id;
		this.mostraToast(`Bentornato, ${account.username}.`);
		return { ok: true };
	}

	aggiornaNotifiche(attive: boolean): void {
		const account = this.accounts.find((a) => a.id === this.utenteCorrenteId);
		if (account) {
			account.notificheAttive = attive;
		}
	}

	disconnetti(): void {
		this.utenteCorrenteId = null;
		this.ultimaSegnalazioneId = null;
		this.mostraToast('Disconnessione effettuata.');
	}

	/** Implementa SD-05: eliminazione account, rimozione segnalazioni associate e invalidazione sessione. */
	eliminaAccount(): boolean {
		const id = this.utenteCorrenteId;
		if (!id) return false;
		this.segnalazioni = this.segnalazioni.filter((s) => s.utenteId !== id);
		this.accounts = this.accounts.filter((a) => a.id !== id);
		this.utenteCorrenteId = null;
		this.ultimaSegnalazioneId = null;
		this.mostraToast('Account e dati associati eliminati definitivamente.');
		return true;
	}
}

export const appStore = new GymReportStore();
