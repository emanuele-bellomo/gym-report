import { MICRO_AREE_DEFAULT, MINUTO_MS, TTL_SEGNALAZIONE_MINUTI } from '#lib/domain/constants.ts';
import type { Palestra, Segnalazione } from '#lib/types/domain.ts';

function creaMicroAree(palestraId: string) {
	return MICRO_AREE_DEFAULT.map((area) => ({
		id: `${palestraId}:${area.tipo.toLowerCase()}`,
		nome: area.nome,
		tipo: area.tipo
	}));
}

interface DemoGymRow {
	slug: string;
	nome: string;
	codiceComune: string;
	comune: string;
	regione: string;
	indirizzo: string;
	latitudine: number;
	longitudine: number;
	sitoUfficiale: string;
}

const DEMO_GYM_ROWS: readonly DemoGymRow[] = [
	{
		slug: 'fitactive-bari-pasteur',
		nome: 'FitActive Bari Pasteur',
		codiceComune: '072006',
		comune: 'Bari',
		regione: 'Puglia',
		indirizzo: 'Viale Louis Pasteur 6',
		latitudine: 41.109176,
		longitudine: 16.850434,
		sitoUfficiale: 'https://www.fitactive.it/palestre/bari-pasteur/'
	},
	{
		slug: 'fitactive-bari-japigia',
		nome: 'FitActive Bari Japigia',
		codiceComune: '072006',
		comune: 'Bari',
		regione: 'Puglia',
		indirizzo: 'Via Arturo Toscanini 20 (Ipercoop Japigia)',
		latitudine: 41.10456,
		longitudine: 16.91224,
		sitoUfficiale: 'https://www.fitactive.it/palestre/bari-japigia/'
	},
	{
		slug: 'mcfit-bari',
		nome: 'McFIT Bari',
		codiceComune: '072006',
		comune: 'Bari',
		regione: 'Puglia',
		indirizzo: 'Via Adolfo Omodeo 45',
		latitudine: 41.1072,
		longitudine: 16.8774,
		sitoUfficiale: 'https://www.mcfit.com/it/palestre/trova-una-palestra/studiodetails/studio/bari/'
	},
	{
		slug: 'milano-isola',
		nome: 'Fit Express Milano Isola',
		codiceComune: '015146',
		comune: 'Milano',
		regione: 'Lombardia',
		indirizzo: 'Via Gustavo Fara 41/A',
		latitudine: 45.4851692,
		longitudine: 9.1984749,
		sitoUfficiale: 'https://www.fitexpress.it/club/milano-isola/'
	},
	{
		slug: 'roma-boccea',
		nome: 'Fit Express Roma Boccea',
		codiceComune: '058091',
		comune: 'Roma',
		regione: 'Lazio',
		indirizzo: 'Via di Boccea 280/288b',
		latitudine: 41.9094315,
		longitudine: 12.4016762,
		sitoUfficiale: 'https://www.fitexpress.it/club/roma-boccea/'
	},
	{
		slug: 'catania-etnapolis',
		nome: 'Fit Express Catania Etnapolis',
		codiceComune: '087007',
		comune: 'Belpasso',
		regione: 'Sicilia',
		indirizzo: 'Contrada Valcorrente 23',
		latitudine: 37.5380439,
		longitudine: 14.9635506,
		sitoUfficiale: 'https://www.fitexpress.it/club/catania-etnapolis/'
	},
	{
		slug: 'colle-di-val-d-elsa',
		nome: 'Fit Express Colle di Val d’Elsa',
		codiceComune: '052012',
		comune: "Colle di Val d'Elsa",
		regione: 'Toscana',
		indirizzo: 'Località Belvedere',
		latitudine: 43.4152732,
		longitudine: 11.1554146,
		sitoUfficiale: 'https://www.fitexpress.it/club/colle-di-val-d-elsa/'
	},
	{
		slug: 'milano-fiordaliso',
		nome: 'Fit Express Milano Fiordaliso',
		codiceComune: '015189',
		comune: 'Rozzano',
		regione: 'Lombardia',
		indirizzo: 'Via Eugenio Curiel 25',
		latitudine: 45.3892885,
		longitudine: 9.1754723,
		sitoUfficiale: 'https://www.fitexpress.it/club/milano-fiordaliso/'
	},
	{
		slug: 'acerra',
		nome: 'Fit Express Acerra',
		codiceComune: '063002',
		comune: 'Afragola',
		regione: 'Campania',
		indirizzo: 'Via Santa Maria la Nova',
		latitudine: 40.9334871,
		longitudine: 14.3514061,
		sitoUfficiale: 'https://www.fitexpress.it/club/acerra/'
	},
	{
		slug: 'avigliana',
		nome: 'Fit Express Avigliana',
		codiceComune: '001013',
		comune: 'Avigliana',
		regione: 'Piemonte',
		indirizzo: 'Corso Torino 6',
		latitudine: 45.0837028,
		longitudine: 7.4121666,
		sitoUfficiale: 'https://www.fitexpress.it/club/avigliana/'
	},
	{
		slug: 'cesena',
		nome: 'Fit Express Cesena',
		codiceComune: '040007',
		comune: 'Cesena',
		regione: 'Emilia-Romagna',
		indirizzo: 'Via Alberto Ascari 55',
		latitudine: 44.1563467,
		longitudine: 12.2403145,
		sitoUfficiale: 'https://www.fitexpress.it/club/cesena/'
	},
	{
		slug: 'firenze',
		nome: 'Fit Express Firenze',
		codiceComune: '048017',
		comune: 'Firenze',
		regione: 'Toscana',
		indirizzo: 'Via Ruggero Bardazzi 15',
		latitudine: 43.7924108,
		longitudine: 11.2168694,
		sitoUfficiale: 'https://www.fitexpress.it/club/firenze/'
	}
];

export const DEMO_PALESTRE: readonly Palestra[] = DEMO_GYM_ROWS.map((row) => {
	const id = `demo:${row.slug}`;
	return {
		id,
		nome: row.nome,
		indirizzo: row.indirizzo,
		comune: row.comune,
		codiceComune: row.codiceComune,
		regione: row.regione,
		latitudine: row.latitudine,
		longitudine: row.longitudine,
		sitoUfficiale: row.sitoUfficiale,
		microAree: creaMicroAree(id),
		indiceAffollamento: null,
		livelloAttuale: null
	};
});

/** Crea segnalazioni iniziali con timestamp relativi all'avvio per dimostrare TTL, decadimento e RF-12. */
export function creaSegnalazioniDemo(riferimentoMs: number): Segnalazione[] {
	const mk = (
		id: string,
		slug: string,
		palestraNome: string,
		minutiFa: number,
		affollamento: number,
		trust: number,
		microAree: {
			tipo: 'SALA_PESI' | 'AREA_CARDIO' | 'SALE_CORSI' | 'SPOGLIATOI';
			stato: 'LIBERA' | 'POCO_AFFOLLATA' | 'AFFOLLATA' | 'PIENA';
		}[],
		clima?: { aerazione?: 1 | 2 | 3; igiene?: 1 | 2 | 3; rumore?: 1 | 2 | 3 },
		note?: string
	): Segnalazione => {
		const palestraId = `demo:${slug}`;
		return {
			id,
			palestraId,
			palestraNome,
			utenteId: 'community-seed',
			utenteTrustScore: trust,
			timestamp: riferimentoMs - minutiFa * MINUTO_MS,
			affollamento,
			microAree: microAree.map((m) => ({
				microAreaId: `${palestraId}:${m.tipo.toLowerCase()}`,
				tipo: m.tipo,
				stato: m.stato
			})),
			clima,
			note,
			ttlMinuti: TTL_SEGNALAZIONE_MINUTI,
			sorgente: 'demo'
		};
	};

	return [
		mk(
			'seed-bari-1',
			'fitactive-bari-pasteur',
			'FitActive Bari Pasteur',
			6,
			38,
			0.81,
			[
				{ tipo: 'SALA_PESI', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'AREA_CARDIO', stato: 'LIBERA' },
				{ tipo: 'SALE_CORSI', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'SPOGLIATOI', stato: 'LIBERA' }
			],
			{ aerazione: 3, igiene: 3, rumore: 2 },
			'Zona pesi scorrevole, macchinari isotonici quasi tutti liberi.'
		),
		mk('seed-bari-2', 'fitactive-bari-pasteur', 'FitActive Bari Pasteur', 42, 52, 0.68, [
			{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' }
		]),
		mk(
			'seed-bari-3',
			'fitactive-bari-japigia',
			'FitActive Bari Japigia',
			12,
			21,
			0.79,
			[
				{ tipo: 'SALA_PESI', stato: 'LIBERA' },
				{ tipo: 'AREA_CARDIO', stato: 'LIBERA' },
				{ tipo: 'SALE_CORSI', stato: 'LIBERA' },
				{ tipo: 'SPOGLIATOI', stato: 'POCO_AFFOLLATA' }
			],
			{ aerazione: 3, igiene: 3, rumore: 1 },
			'Sala ampia e molto tranquilla, nessuna attesa su rack e panche.'
		),
		mk(
			'seed-bari-4',
			'mcfit-bari',
			'McFIT Bari',
			9,
			68,
			0.84,
			[
				{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' },
				{ tipo: 'AREA_CARDIO', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'SALE_CORSI', stato: 'AFFOLLATA' },
				{ tipo: 'SPOGLIATOI', stato: 'POCO_AFFOLLATA' }
			],
			{ aerazione: 2, igiene: 2, rumore: 2 },
			'Un po’ di coda nella zona pesi liberi, area cardio ben disponibile.'
		),
		mk('seed-bari-5', 'mcfit-bari', 'McFIT Bari', 55, 58, 0.7, [
			{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' }
		]),
		mk(
			'seed-1',
			'milano-isola',
			'Fit Express Milano Isola',
			8,
			22,
			0.82,
			[
				{ tipo: 'SALA_PESI', stato: 'LIBERA' },
				{ tipo: 'AREA_CARDIO', stato: 'LIBERA' },
				{ tipo: 'SALE_CORSI', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'SPOGLIATOI', stato: 'LIBERA' }
			],
			{ aerazione: 3, igiene: 3, rumore: 1 },
			'Tutti i rack squat liberi, ottima temperatura in sala.'
		),
		mk('seed-2', 'milano-isola', 'Fit Express Milano Isola', 48, 36, 0.65, [
			{ tipo: 'SALA_PESI', stato: 'POCO_AFFOLLATA' },
			{ tipo: 'AREA_CARDIO', stato: 'LIBERA' }
		]),
		mk('seed-3', 'milano-isola', 'Fit Express Milano Isola', 146, 64, 0.7, [
			{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' }
		]),
		mk(
			'seed-4',
			'roma-boccea',
			'Fit Express Roma Boccea',
			14,
			62,
			0.78,
			[
				{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' },
				{ tipo: 'AREA_CARDIO', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'SALE_CORSI', stato: 'AFFOLLATA' },
				{ tipo: 'SPOGLIATOI', stato: 'POCO_AFFOLLATA' }
			],
			{ aerazione: 2, igiene: 2, rumore: 2 }
		),
		mk('seed-5', 'roma-boccea', 'Fit Express Roma Boccea', 52, 44, 0.6, [
			{ tipo: 'SALA_PESI', stato: 'POCO_AFFOLLATA' }
		]),
		mk(
			'seed-6',
			'catania-etnapolis',
			'Fit Express Catania Etnapolis',
			5,
			88,
			0.86,
			[
				{ tipo: 'SALA_PESI', stato: 'PIENA' },
				{ tipo: 'AREA_CARDIO', stato: 'AFFOLLATA' },
				{ tipo: 'SALE_CORSI', stato: 'PIENA' },
				{ tipo: 'SPOGLIATOI', stato: 'AFFOLLATA' }
			],
			{ aerazione: 2, igiene: 3, rumore: 3 },
			'Fascia di punta molto intensa, 10 min di attesa per le panche.'
		),
		mk(
			'seed-7',
			'milano-fiordaliso',
			'Fit Express Milano Fiordaliso',
			18,
			46,
			0.72,
			[
				{ tipo: 'SALA_PESI', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'AREA_CARDIO', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'SPOGLIATOI', stato: 'LIBERA' }
			],
			{ aerazione: 2, igiene: 3, rumore: 2 }
		),
		mk(
			'seed-8',
			'cesena',
			'Fit Express Cesena',
			24,
			19,
			0.75,
			[
				{ tipo: 'SALA_PESI', stato: 'LIBERA' },
				{ tipo: 'AREA_CARDIO', stato: 'LIBERA' }
			],
			{ aerazione: 3, igiene: 3, rumore: 1 }
		),
		// Segnalazione > 120 min: dimostra lo stato RF-12 "Nessuna segnalazione recente"
		mk('seed-9', 'colle-di-val-d-elsa', 'Fit Express Colle di Val d’Elsa', 165, 58, 0.68, [
			{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' }
		]),
		mk(
			'seed-10',
			'firenze',
			'Fit Express Firenze',
			11,
			56,
			0.8,
			[
				{ tipo: 'SALA_PESI', stato: 'AFFOLLATA' },
				{ tipo: 'AREA_CARDIO', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'SALE_CORSI', stato: 'AFFOLLATA' },
				{ tipo: 'SPOGLIATOI', stato: 'LIBERA' }
			],
			{ aerazione: 2, igiene: 3, rumore: 2 }
		),
		mk(
			'seed-11',
			'avigliana',
			'Fit Express Avigliana',
			21,
			34,
			0.74,
			[
				{ tipo: 'SALA_PESI', stato: 'POCO_AFFOLLATA' },
				{ tipo: 'AREA_CARDIO', stato: 'LIBERA' }
			],
			{ aerazione: 3, igiene: 3, rumore: 1 }
		)
	];
}
