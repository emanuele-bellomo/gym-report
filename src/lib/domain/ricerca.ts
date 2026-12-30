import { normalizeSearch } from '#lib/data/municipalities.ts';
import { RAGGIO_RICERCA_KM } from '#lib/domain/constants.ts';
import { calcolaDistanzaKm } from '#lib/domain/geofencing.ts';
import type { OrdinamentoPalestre } from '#lib/stores/app.svelte.ts';
import type {
	CoordinateGPS,
	LivelloAffollamento,
	LocalitaRicerca,
	Palestra,
	RisultatoRicercaPalestra
} from '#lib/types/domain.ts';

export function suggerisciPalestreDaElenco(
	palestre: readonly Palestra[],
	query: string,
	limit = 3
): Palestra[] {
	const tokens = normalizeSearch(query).split(' ').filter(Boolean);
	if (tokens.length === 0) return [];
	return palestre
		.filter((p) => {
			const testo = normalizeSearch(`${p.nome} ${p.comune} ${p.indirizzo} ${p.regione}`);
			return tokens.every((t) => testo.includes(t));
		})
		.slice(0, limit);
}

export function filtraEOrdinaPalestre(
	sorgente: readonly RisultatoRicercaPalestra[],
	opzioni: {
		query?: string;
		localita?: LocalitaRicerca | null;
		posizione?: CoordinateGPS | null;
		raggioKm?: number;
		filtroLivello?: LivelloAffollamento | 'TUTTE';
		ordinamento?: OrdinamentoPalestre;
		preferitiIds?: readonly string[];
	}
): RisultatoRicercaPalestra[] {
	const tokens = normalizeSearch(opzioni.query ?? '')
		.split(' ')
		.filter(Boolean);
	const localityTokens =
		opzioni.localita?.kind === 'locality'
			? normalizeSearch(opzioni.localita.name).split(' ').filter(Boolean)
			: [];
	const raggioKm = opzioni.raggioKm ?? RAGGIO_RICERCA_KM;

	const risultati: RisultatoRicercaPalestra[] = [];

	for (const item of sorgente) {
		const { palestra, stato } = item;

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
	const preferitiSet = new Set(opzioni.preferitiIds ?? []);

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

		return a.palestra.nome.localeCompare(b.palestra.nome, 'it');
	});

	return risultati;
}
