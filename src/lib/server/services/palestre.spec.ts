import { describe, expect, it } from 'vitest';
import { filtraEOrdinaPalestre, suggerisciPalestreDaElenco } from '#lib/domain/ricerca.ts';
import type { Palestra, RisultatoRicercaPalestra } from '#lib/types/domain.ts';
import {
	calcolaBoundingBox,
	normalizzaFasceStoriche,
	parsePalestraId,
	separaSegnalazioniDettaglio
} from './palestre.ts';

function creaRisultato(
	overrides: Partial<Palestra>,
	indice: number | null
): RisultatoRicercaPalestra {
	const palestra: Palestra = {
		id: '1',
		nome: 'Palestra Alfa',
		indirizzo: 'Via Sparano 10',
		comune: 'Bari',
		codiceComune: '072006',
		regione: 'Puglia',
		latitudine: 41.1253,
		longitudine: 16.8661,
		microAree: [],
		indiceAffollamento: indice,
		livelloAttuale: indice === null ? null : indice <= 25 ? 'LIBERA' : 'AFFOLLATA',
		...overrides
	};
	return {
		palestra,
		stato: {
			indiceAggregato: indice,
			livelloAttuale: palestra.livelloAttuale,
			ultimoAggiornamento: indice !== null ? 1_750_000_000_000 : null,
			segnalazioniValideCount: indice !== null ? 1 : 0,
			assenzaDatiRecenti: indice === null,
			microAree: [],
			microclima: {}
		},
		distanzaKm: null
	};
}

describe('palestre helper (parsePalestraId, boundingBox, fasce storiche)', () => {
	it('valida gli ID numerici positivi e scarta input malformati', () => {
		expect(parsePalestraId('12')).toBe(12);
		expect(parsePalestraId(' 5 ')).toBe(5);
		expect(parsePalestraId('0')).toBeNull();
		expect(parsePalestraId('-3')).toBeNull();
		expect(parsePalestraId('12abc')).toBeNull();
		expect(parsePalestraId('1.5')).toBeNull();
	});

	it('calcola correttamente la bounding box intorno a una coordinata', () => {
		const bbox = calcolaBoundingBox({ latitudine: 41.1253, longitudine: 16.8661 }, 25);
		expect(bbox.minLat).toBeLessThan(41.1253);
		expect(bbox.maxLat).toBeGreaterThan(41.1253);
		expect(bbox.minLon).toBeLessThan(16.8661);
		expect(bbox.maxLon).toBeGreaterThan(16.8661);
	});

	it('normalizza lo storico settimanale (168 fasce) e giornaliero (24 fasce)', () => {
		const rows = [
			{ giornoSettimana: 0, oraInizio: 18, affluenzaMedia: 67.6, campioni: 4 },
			{ giornoSettimana: 0, oraInizio: 19, affluenzaMedia: 0, campioni: 0 }
		];

		const settimana = normalizzaFasceStoriche(rows);
		expect(settimana).toHaveLength(168);

		const lunedi = normalizzaFasceStoriche(rows, 0);
		expect(lunedi).toHaveLength(24);
		expect(lunedi[18]).toEqual({
			giornoSettimana: 0,
			oraInizio: 18,
			affluenzaMedia: 68,
			campioni: 4
		});
		expect(lunedi[19]).toEqual({
			giornoSettimana: 0,
			oraInizio: 19,
			affluenzaMedia: null,
			campioni: 0
		});
	});

	it('separa tutte le segnalazioni attive (>30) senza troncare il calcolo C_agg(t) limitando a 30 la lista UI', () => {
		const base = 1_750_000_000_000;
		const attive45 = Array.from({ length: 45 }, (_, idx) => ({
			id: 100 + idx,
			createdAt: new Date(base + idx * 60_000)
		}));
		const recenti30 = attive45.slice(-30).reverse();

		const { tutteUniche, recentiIds } = separaSegnalazioniDettaglio(attive45, recenti30, 30);
		expect(tutteUniche).toHaveLength(45);
		expect(recentiIds).toHaveLength(30);
		expect(recentiIds[0]).toBe(144);
		expect(recentiIds[29]).toBe(115);

		// Con poche attive + vecchie scadute: deduplica mantenendo ordine cronologico decrescente
		const mix = separaSegnalazioniDettaglio(
			[{ id: 20, createdAt: new Date(base + 10_000) }],
			[
				{ id: 20, createdAt: new Date(base + 10_000) },
				{ id: 10, createdAt: new Date(base - 9_000_000) }
			],
			30
		);
		expect(mix.tutteUniche.map((r) => r.id)).toEqual([20, 10]);
		expect(mix.recentiIds).toEqual([20, 10]);
	});
});

describe('ricerca palestre client-side su catalogo Postgres', () => {
	const elenco = [
		creaRisultato(
			{ id: '1', nome: 'Virgin Active Bari', comune: 'Bari', codiceComune: '072006' },
			70
		),
		creaRisultato(
			{ id: '2', nome: 'Fit Express Poggiofranco', comune: 'Bari', codiceComune: '072006' },
			20
		),
		creaRisultato(
			{
				id: '3',
				nome: 'CrossFit Lecce',
				comune: 'Lecce',
				codiceComune: '075035',
				latitudine: 40.3515,
				longitudine: 18.175
			},
			null
		)
	];

	it('suggerisce palestre ignorando maiuscole/accenti e ordina per preferite o affollamento', () => {
		const sugg = suggerisciPalestreDaElenco(
			elenco.map((e) => e.palestra),
			'poggiofranco'
		);
		expect(sugg.map((p) => p.id)).toEqual(['2']);

		const menoAffollate = filtraEOrdinaPalestre(elenco, { ordinamento: 'meno-affollate' });
		expect(menoAffollate.map((r) => r.palestra.id)).toEqual(['2', '1', '3']);

		const preferitePrima = filtraEOrdinaPalestre(elenco, {
			ordinamento: 'consigliate',
			preferitiIds: ['3']
		});
		expect(preferitePrima[0].palestra.id).toBe('3');

		const soloBariLibere = filtraEOrdinaPalestre(elenco, {
			localita: {
				kind: 'municipality',
				code: '072006',
				name: 'Bari',
				province: 'BA',
				region: 'Puglia'
			},
			filtroLivello: 'LIBERA'
		});
		expect(soloBariLibere.map((r) => r.palestra.id)).toEqual(['2']);
	});
});
