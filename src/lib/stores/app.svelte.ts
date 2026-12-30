import type { LivelloAffollamento, UtenteRegistrato } from '#lib/types/domain.ts';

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
	microAreaStati: Record<string, LivelloAffollamento | ''>;
	clima: { aerazione: 0 | 1 | 2 | 3; igiene: 0 | 1 | 2 | 3; rumore: 0 | 1 | 2 | 3 };
	note: string;
}

interface PersistedUiStateV3 {
	version: 3;
	preferitiIds: string[];
	ultimaSegnalazioneId: string | null;
}

const STORAGE_KEY = 'gym-report-ui-v3';
const LEGACY_KEYS = ['gym-report-state-v1', 'gym-report-state-v2'];
const DRAFT_PREFIX = 'gym-report-draft-v1:';

/**
 * Store reattivo esclusivamente per stato UI client-side:
 * toast, orologio locale, preferiti locali, bozza segnalazione e riepilogo ultima ricompensa.
 */
class GymReportUiStore {
	utente = $state<UtenteRegistrato | null>(null);
	preferitiIds = $state<string[]>([]);
	oraMs = $state<number>(Date.now());
	clockStarted = $state<boolean>(false);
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

	sincronizzaUtente(utente: UtenteRegistrato | null): void {
		this.utente = utente ? { ...utente, badgeIds: [...utente.badgeIds] } : null;
		this.hydrated = true;
	}

	impostaNotificheLocali(attive: boolean): void {
		if (this.utente) {
			this.utente = { ...this.utente, notificheAttive: attive };
		}
	}

	registraRicompensa(segnalazioneId: string, ricompensa: RiepilogoRicompensa): void {
		this.ultimaSegnalazioneId = segnalazioneId;
		this.ultimaRicompensa = { ...ricompensa, nuoviBadge: [...ricompensa.nuoviBadge] };
		this.salvaStato();
	}

	pulisciSessioneLocale(): void {
		this.utente = null;
		this.ultimaSegnalazioneId = null;
		this.ultimaRicompensa = null;
		this.salvaStato();
	}

	private salvaStato(): void {
		if (typeof window === 'undefined') return;
		const payload: PersistedUiStateV3 = {
			version: 3,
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
			for (const legacyKey of LEGACY_KEYS) {
				localStorage.removeItem(legacyKey);
			}
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw) as Partial<PersistedUiStateV3>;
			if (parsed.version !== 3) return;

			if (Array.isArray(parsed.preferitiIds)) {
				this.preferitiIds = parsed.preferitiIds.filter(
					(id): id is string => typeof id === 'string' && /^\d+$/.test(id)
				);
			}
			if (typeof parsed.ultimaSegnalazioneId === 'string' || parsed.ultimaSegnalazioneId === null) {
				this.ultimaSegnalazioneId = parsed.ultimaSegnalazioneId;
			}
		} catch {
			// Ignore malformed storage payload
		}
	}

	oraCorrente(fallbackMs: number): number {
		return this.clockStarted ? Math.max(this.oraMs, fallbackMs) : fallbackMs;
	}

	aggiornaOrologio(minMs?: number): void {
		if (typeof window === 'undefined') return;
		const now = Date.now();
		this.oraMs = Math.max(this.oraMs, now, minMs ?? now);
		this.clockStarted = true;
	}

	avviaOrologio(): () => void {
		this.ripristinaDaStorage();
		if (this.clockTimer) clearInterval(this.clockTimer);
		this.oraMs = Date.now();
		this.clockStarted = true;
		this.clockTimer = setInterval(() => {
			this.oraMs = Math.max(this.oraMs, Date.now());
		}, 15_000);
		const handleVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				this.oraMs = Math.max(this.oraMs, Date.now());
			}
		};
		document.addEventListener('visibilitychange', handleVisibilityChange);
		return () => {
			if (this.clockTimer) {
				clearInterval(this.clockTimer);
				this.clockTimer = null;
			}
			document.removeEventListener('visibilitychange', handleVisibilityChange);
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
}

export const appStore = new GymReportUiStore();
