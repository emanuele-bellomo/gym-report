import index from './istat-municipalities.json';
import type { LocalitaRicerca } from '#lib/types/domain.ts';

interface IstatIndex {
	date: string;
	municipalities: [code: string, name: string, province: string, region: string, alias?: string][];
}

const raw = index as unknown as IstatIndex;

export const istatReference = {
	date: raw.date,
	url: 'https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/',
	count: raw.municipalities.length
};

export function normalizeSearch(value: string): string {
	return value
		.toLocaleLowerCase('it')
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

const collator = new Intl.Collator('it');

const comuniIndicizzati = raw.municipalities
	.map(([code, name, province, region, alias]) => ({
		place: { kind: 'municipality' as const, code, name, province, region },
		names: [normalizeSearch(name), ...(alias ? [normalizeSearch(alias)] : [])],
		province: normalizeSearch(province)
	}))
	.sort(
		(a, b) =>
			collator.compare(a.place.name, b.place.name) ||
			collator.compare(a.place.province, b.place.province)
	);

export function suggestMunicipalities(value: string, limit = 7): LocalitaRicerca[] {
	const query = normalizeSearch(value);
	if (query.length < 2 || limit < 1) return [];
	const tokens = query.split(' ');
	const ranked: LocalitaRicerca[][] = [[], [], []];

	for (const { place, names, province } of comuniIndicizzati) {
		const rank = names.includes(query)
			? 0
			: names.some((name) => name.startsWith(query))
				? 1
				: names.some((name) => tokens.every((token) => name.includes(token) || province === token))
					? 2
					: -1;
		if (rank >= 0 && ranked[rank].length < limit) {
			ranked[rank].push(place);
		}
	}

	return ranked.flat().slice(0, limit);
}
