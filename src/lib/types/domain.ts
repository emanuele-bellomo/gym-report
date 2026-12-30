export type LivelloAffollamento = 'LIBERA' | 'POCO_AFFOLLATA' | 'AFFOLLATA' | 'PIENA';

export type TipoMicroArea = 'SALA_PESI' | 'AREA_CARDIO' | 'SALE_CORSI' | 'SPOGLIATOI';

export interface CoordinateGPS {
	latitudine: number;
	longitudine: number;
}

export interface MicroArea {
	id: string;
	nome: string;
	tipo: TipoMicroArea;
}

export interface ValutazioneMicroArea {
	microAreaId: string;
	tipo: TipoMicroArea;
	stato: LivelloAffollamento;
	note?: string;
}

export interface ParametriMicroclima {
	aerazione?: 1 | 2 | 3;
	igiene?: 1 | 2 | 3;
	rumore?: 1 | 2 | 3;
}

export interface Segnalazione {
	id: string;
	palestraId: string;
	palestraNome: string;
	utenteId: string;
	utenteTrustScore: number;
	timestamp: number;
	affollamento: number; // 0..100
	microAree: ValutazioneMicroArea[];
	clima?: ParametriMicroclima;
	note?: string;
	fotoUrl?: string;
	ttlMinuti: number;
	xpOttenuti?: number;
	sorgente: 'sessione';
}

export interface FasciaStorica {
	giornoSettimana: number; // 0 = Lunedì .. 6 = Domenica
	oraInizio: number; // 0..23
	affluenzaMedia: number | null;
	campioni: number;
}

export interface Palestra {
	id: string;
	nome: string;
	indirizzo: string;
	comune: string;
	codiceComune: string;
	regione: string;
	latitudine: number;
	longitudine: number;
	sitoUfficiale?: string;
	microAree: MicroArea[];
	indiceAffollamento: number | null;
	livelloAttuale: LivelloAffollamento | null;
}

export interface Badge {
	id: string;
	nome: string;
	descrizione: string;
	icona: 'check' | 'flag' | 'flame' | 'shield' | 'bolt';
	sogliaXP?: number;
	sogliaStreak?: number;
	sogliaSegnalazioni?: number;
}

export interface UtenteRegistrato {
	id: string;
	username: string;
	email: string;
	trustScore: number;
	puntiXP: number;
	livello: number;
	streakSettimanale: number;
	segnalazioniSettimana: number;
	segnalazioniTotali: number;
	badgeIds: string[];
	notificheAttive: boolean;
}

export interface StatoMicroAreaLive {
	microArea: MicroArea;
	stato: LivelloAffollamento | null;
	note?: string;
}

export interface StatoPalestraLive {
	indiceAggregato: number | null;
	livelloAttuale: LivelloAffollamento | null;
	ultimoAggiornamento: number | null;
	segnalazioniValideCount: number;
	assenzaDatiRecenti: boolean;
	sorgenteRecente?: Segnalazione['sorgente'];
	microAree: StatoMicroAreaLive[];
	microclima: ParametriMicroclima;
}

export interface NuovaSegnalazioneInput {
	palestraId: string;
	latU: number;
	lonU: number;
	affollamento: number;
	microAree: ValutazioneMicroArea[];
	clima?: ParametriMicroclima;
	note?: string;
	fotoUrl?: string;
}

export interface EsitoRicompense {
	xpOttenuti: number;
	nuovoTrustScore: number;
	nuovoLivello: number;
	nuoviBadge: Badge[];
}

export interface EsitoSegnalazione {
	successo: boolean;
	messaggio: string;
	codiceErrore?:
		| 'NON_AUTENTICATO'
		| 'RATE_LIMIT'
		| 'FUORI_RAGGIO'
		| 'MODERAZIONE'
		| 'VALIDAZIONE'
		| 'NON_TROVATA'
		| 'ERRORE_SERVER';
	cooldownResiduoMs?: number;
	distanzaMetri?: number;
	segnalazione?: Segnalazione;
	indiceAggregato?: number;
	livelloAggregato?: LivelloAffollamento;
	ricompense?: EsitoRicompense;
	utente?: UtenteRegistrato;
}

export interface ComuneISTAT {
	code: string;
	name: string;
	province: string;
	region: string;
}

export type LocalitaRicerca =
	({ kind: 'municipality' } & ComuneISTAT) | { kind: 'locality'; name: string };

export interface RisultatoRicercaPalestra {
	palestra: Palestra;
	stato: StatoPalestraLive;
	distanzaKm: number | null;
}
