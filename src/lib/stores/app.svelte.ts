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
	TipoMicroArea,
	UtenteRegistrato
} from '#lib/types/domain.ts';

interface AccountInterno extends UtenteRegistrato {
	passwordVerifier?: string;
	salt?: string;
}

export type OrdinamentoPalestre = 'consigliate' | 'piu-vicine' | 'meno-affollate' | 'piu-recenti';

export interface RiepilogoRicompensa {
	palestraId: string;
	palestraNome: string;
	xpOttenuti: number;
	nuovoTrustScore: number;
	nuovoLivello: number;
	nuoviBadge: string[];
}

export interface BozzaSegnalazione {
	affollamento: number | null;
	microAreaStati: Record<TipoMicroArea, LivelloAffollamento | ''>;
	clima: { aerazione: 0 | 1 | 2 | 3; igiene: 0 | 1 | 2 | 3; rumore: 0 | 1 | 2 | 3 };
	note: string;
}

interface PersistedStateV1 {
	version: 1;
	accounts: AccountInterno[];
	utenteCorrenteId: string | null;
	segnalazioniUtente: Segnalazione[];
	preferitiIds: string[];
	ultimaSegnalazioneId: string | null;
}

const STORAGE_KEY = 'gym-report-state-v1';
const DRAFT_PREFIX = 'gym-report-draft-v1:';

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

function cloneDemoAccount(): AccountInterno {
	return { ...DEMO_ACCOUNT, badgeIds: [...DEMO_ACCOUNT.badgeIds] };
}

/**
 * Store reattivo client-side che incapsula i flussi di ControllerPalestre,
 * ControllerSegnalazioni e ControllerAuth fino al collegamento con Drizzle e Better Auth.
 */
class GymReportStore {
	palestre = $state<Palestra[]>([...DEMO_PALESTRE]);
	segnalazioni = $state<Segnalazione[]>(creaSegnalazioniDemo(Date.now()));
	accounts = $state<AccountInterno[]>([cloneDemoAccount()]);
	utenteCorrenteId = $state<string | null>(null);
	preferitiIds = $state<string[]>([]);
	oraMs = $state<number>(Date.now());
	toast = $state<string>('');
	ultimaSegnalazioneId = $state<string | null>(null);
	ultimaRicompensa = $state<RiepilogoRicompensa | null>(null);
	hydrated = $state<boolean>(false);

	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	private clockTimer: ReturnType<typeof setInterval> | null = null;
	private storageLoaded = false;

	constructor() {
		if (typeof window !== 'undefined') {
			this.ripristinaDaStorage();
		}
	}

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

	get palestrePreferite(): Palestra[] {
		return this.preferitiIds
			.map((id) => this.ottieniPalestra(id))
			.filter((p): p is Palestra => Boolean(p));
	}

	private salvaStato(): void {
		if (typeof window === 'undefined') return;
		const payload: PersistedStateV1 = {
			version: 1,
			accounts: this.accounts,
			utenteCorrenteId: this.utenteCorrenteId,
			segnalazioniUtente: this.segnalazioni.filter((s) => s.sorgente !== 'demo'),
			preferitiIds: this.preferitiIds,
			ultimaSegnalazioneId: this.ultimaSegnalazioneId
		};
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
		} catch {
			// Ignore quota/private-mode storage errors
		}
	}

	private ripristinaDaStorage(): void {
		if (this.storageLoaded || typeof window === 'undefined') return;
		this.storageLoaded = true;
		this.hydrated = true;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw) as Partial<PersistedStateV1>;
			if (parsed.version !== 1) return;

			if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
				this.accounts = parsed.accounts;
			}
			if (typeof parsed.utenteCorrenteId === 'string' || parsed.utenteCorrenteId === null) {
				const exists = parsed.utenteCorrenteId
					? this.accounts.some((a) => a.id === parsed.utenteCorrenteId)
					: false;
				this.utenteCorrenteId = exists ? parsed.utenteCorrenteId : null;
			}
			if (Array.isArray(parsed.preferitiIds)) {
				this.preferitiIds = parsed.preferitiIds.filter((id) =>
					this.palestre.some((p) => p.id === id)
				);
			}
			if (Array.isArray(parsed.segnalazioniUtente) && parsed.segnalazioniUtente.length > 0) {
				const demoSeed = creaSegnalazioniDemo(Date.now());
				this.segnalazioni = [...parsed.segnalazioniUtente, ...demoSeed];
			}
			if (typeof parsed.ultimaSegnalazioneId === 'string' || parsed.ultimaSegnalazioneId === null) {
				this.ultimaSegnalazioneId = parsed.ultimaSegnalazioneId;
			}
		} catch {
			// Ignore malformed storage payload
		}
	}

	avviaOrologio(): () => void {
		this.ripristinaDaStorage();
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

	chiudiToast(): void {
		if (this.toastTimer) {
			clearTimeout(this.toastTimer);
			this.toastTimer = null;
		}
		this.toast = '';
	}

	isPreferita(palestraId: string): boolean {
		return this.preferitiIds.includes(palestraId);
	}

	togglePreferita(palestraId: string): boolean {
		if (this.preferitiIds.includes(palestraId)) {
			this.preferitiIds = this.preferitiIds.filter((id) => id !== palestraId);
			this.salvaStato();
			this.mostraToast('Palestra rimossa dai preferiti.');
			return false;
		}
		this.preferitiIds = [palestraId, ...this.preferitiIds];
		this.salvaStato();
		this.mostraToast('Palestra salvata nei preferiti.');
		return true;
	}

	leggiBozzaSegnalazione(palestraId: string): BozzaSegnalazione | null {
		if (typeof window === 'undefined') return null;
		try {
			const raw = sessionStorage.getItem(`${DRAFT_PREFIX}${palestraId}`);
			return raw ? (JSON.parse(raw) as BozzaSegnalazione) : null;
		} catch {
			return null;
		}
	}

	salvaBozzaSegnalazione(palestraId: string, bozza: BozzaSegnalazione): void {
		if (typeof window === 'undefined') return;
		try {
			sessionStorage.setItem(`${DRAFT_PREFIX}${palestraId}`, JSON.stringify(bozza));
		} catch {
			// Ignore sessionStorage errors
		}
	}

	cancellaBozzaSegnalazione(palestraId: string): void {
		if (typeof window === 'undefined') return;
		try {
			sessionStorage.removeItem(`${DRAFT_PREFIX}${palestraId}`);
		} catch {
			// Ignore sessionStorage errors
		}
	}

	ripristinaDemo(): void {
		const eraDemo = this.utenteCorrenteId === DEMO_ACCOUNT.id;
		this.accounts = [cloneDemoAccount()];
		this.utenteCorrenteId = eraDemo ? DEMO_ACCOUNT.id : null;
		this.segnalazioni = creaSegnalazioniDemo(Date.now());
		this.preferitiIds = [];
		this.ultimaSegnalazioneId = null;
		this.ultimaRicompensa = null;
		if (typeof window !== 'undefined') {
			try {
				localStorage.removeItem(STORAGE_KEY);
			} catch {
				// Ignore storage errors
			}
		}
		this.salvaStato();
		this.mostraToast('Dati dimostrativi ripristinati.');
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

	suggerisciPalestre(query: string, limit = 3): Palestra[] {
		const tokens = normalizeSearch(query).split(' ').filter(Boolean);
		if (tokens.length === 0) return [];
		return this.palestre
			.filter((p) => {
				const testo = normalizeSearch(`${p.nome} ${p.comune} ${p.indirizzo} ${p.regione}`);
				return tokens.every((t) => testo.includes(t));
			})
			.slice(0, limit);
	}

	cercaPalestre(opzioni: {
		query?: string;
		localita?: LocalitaRicerca | null;
		posizione?: CoordinateGPS | null;
		raggioKm?: number;
		filtroLivello?: LivelloAffollamento | 'TUTTE';
		ordinamento?: OrdinamentoPalestre;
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
			const testoCompleto = `${normalizeSearch(palestra.nome)} ${testoGeo}`;
			if (!localityTokens.every((t) => testoCompleto.includes(t))) continue;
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

		const ordinamento = opzioni.ordinamento ?? 'consigliate';
		const preferitiSet = new Set(this.preferitiIds);

		risultati.sort((a, b) => {
			const aFav = preferitiSet.has(a.palestra.id) ? 0 : 1;
			const bFav = preferitiSet.has(b.palestra.id) ? 0 : 1;

			if (ordinamento === 'meno-affollate') {
				const aVal = a.stato.indiceAggregato ?? 999;
				const bVal = b.stato.indiceAggregato ?? 999;
				if (aVal !== bVal) return aVal - bVal;
				return aFav - bFav;
			}

			if (ordinamento === 'piu-recenti') {
				const aTime = a.stato.ultimoAggiornamento ?? -1;
				const bTime = b.stato.ultimoAggiornamento ?? -1;
				if (aTime !== bTime) return bTime - aTime;
				return aFav - bFav;
			}

			if (ordinamento === 'piu-vicine' && opzioni.posizione) {
				const distDiff = (a.distanzaKm ?? Infinity) - (b.distanzaKm ?? Infinity);
				if (distDiff !== 0) return distDiff;
				return aFav - bFav;
			}

			if (aFav !== bFav) return aFav - bFav;

			if (opzioni.posizione) {
				const distDiff = (a.distanzaKm ?? Infinity) - (b.distanzaKm ?? Infinity);
				if (distDiff !== 0) return distDiff;
			}

			return 0;
		});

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
		this.ultimaRicompensa = {
			palestraId: palestra.id,
			palestraNome: palestra.nome,
			xpOttenuti: dettaglioXP.xpTotali,
			nuovoTrustScore: utente.trustScore,
			nuovoLivello: utente.livello,
			nuoviBadge: nuoviBadge.map((b) => b.nome)
		};
		this.cancellaBozzaSegnalazione(palestra.id);
		this.salvaStato();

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
			this.accounts = [...this.accounts, cloneDemoAccount()];
		}
		this.utenteCorrenteId = DEMO_ACCOUNT.id;
		this.salvaStato();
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
		this.salvaStato();
		this.mostraToast('Account creato · 0 XP · Trust Score 0,50');
		return { ok: true };
	}

	async accedi(email: string, password: string): Promise<{ ok: boolean; errore?: string }> {
		const emailNorm = email.trim().toLowerCase();
		const account = this.accounts.find((a) => a.email === emailNorm);
		if (!account || !account.salt || !account.passwordVerifier) {
			return {
				ok: false,
				errore: 'Account non trovato. Registrati oppure usa il profilo demo.'
			};
		}

		const verifier = await hashDemoPassword(password, account.salt);
		if (verifier !== account.passwordVerifier) {
			return { ok: false, errore: 'Credenziali non valide.' };
		}

		this.utenteCorrenteId = account.id;
		this.salvaStato();
		this.mostraToast(`Bentornato, ${account.username}.`);
		return { ok: true };
	}

	aggiornaNotifiche(attive: boolean): void {
		const account = this.accounts.find((a) => a.id === this.utenteCorrenteId);
		if (account) {
			account.notificheAttive = attive;
			this.salvaStato();
		}
	}

	disconnetti(): void {
		this.utenteCorrenteId = null;
		this.ultimaSegnalazioneId = null;
		this.ultimaRicompensa = null;
		this.salvaStato();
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
		this.ultimaRicompensa = null;
		this.salvaStato();
		this.mostraToast('Account e dati associati eliminati definitivamente.');
		return true;
	}
}

export const appStore = new GymReportStore();
