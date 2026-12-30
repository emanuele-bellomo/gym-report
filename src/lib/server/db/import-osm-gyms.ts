import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { MICRO_AREE_DEFAULT } from '#lib/domain/constants.ts';
import { calcolaDistanzaHaversine } from '#lib/domain/geofencing.ts';
import * as schema from './schema.ts';

if (existsSync('.env')) {
	process.loadEnvFile('.env');
}

interface IstatEntry {
	code: string;
	name: string;
	province: string;
	region: string;
}

interface OverpassElement {
	type: 'node' | 'way' | 'relation';
	id: number;
	lat?: number;
	lon?: number;
	center?: { lat: number; lon: number };
	tags?: Record<string, string>;
}

interface OverpassResponse {
	elements?: OverpassElement[];
}

interface ParsedGym {
	nome: string;
	indirizzo: string;
	comune: string;
	codiceComune: string;
	regione: string;
	latitudine: number;
	longitudine: number;
	sitoUfficiale: string | null;
}

const OVERPASS_ENDPOINTS = [
	'https://overpass-api.de/api/interpreter',
	'https://overpass.kumi.systems/api/interpreter',
	'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
];

function normalizeText(value: string): string {
	return value
		.toLocaleLowerCase('it')
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

function loadIstatMunicipalities(): IstatEntry[] {
	const filePath = resolve('src/lib/data/istat-municipalities.json');
	const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as {
		municipalities: [string, string, string, string, string?][];
	};
	return parsed.municipalities.map(([code, name, province, region]) => ({
		code,
		name,
		province,
		region
	}));
}

function findMunicipality(entries: IstatEntry[], query: string): IstatEntry {
	const norm = normalizeText(query);
	const exact = entries.filter((e) => normalizeText(e.name) === norm || e.code === query.trim());
	if (exact.length === 1) return exact[0];
	if (exact.length > 1) {
		const list = exact.map((e) => `${e.name} (${e.province}, codice ${e.code})`).join(', ');
		throw new Error(`Comune ambiguo "${query}". Specifica il codice ISTAT tra: ${list}`);
	}
	throw new Error(
		`Comune "${query}" non trovato in istat-municipalities.json. Usa il nome esatto (es. "Bari") o il codice ISTAT (es. "072006").`
	);
}

function buildAddress(tags: Record<string, string>, comune: string): string {
	const street = tags['addr:street']?.trim();
	const housenumber = tags['addr:housenumber']?.trim();
	if (street) {
		return housenumber ? `${street} ${housenumber}` : street;
	}
	const full = tags['addr:full']?.trim();
	if (full) return full;

	const place = tags['addr:place']?.trim();
	if (place) {
		return housenumber ? `${place} ${housenumber}` : place;
	}

	const suburb = tags['addr:suburb']?.trim() || tags['addr:quarter']?.trim();
	const postcode = tags['addr:postcode']?.trim();
	if (suburb) {
		return postcode ? `${suburb}, ${postcode} ${comune}` : `${suburb}, ${comune}`;
	}
	if (postcode) return `${postcode} ${comune}`;

	return `${comune} (coordinate OSM)`;
}

function normalizeWebsite(tags: Record<string, string>): string | null {
	const raw = (tags.website || tags['contact:website'])?.trim();
	if (!raw) return null;
	if (/^https?:\/\//i.test(raw)) return raw;
	return `https://${raw}`;
}

async function queryOverpass(query: string): Promise<OverpassResponse> {
	let lastError: unknown;
	for (const endpoint of OVERPASS_ENDPOINTS) {
		try {
			const res = await fetch(endpoint, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
					'User-Agent': 'GymReport-Importer/1.0 (Politecnico di Bari academic project)'
				},
				body: `data=${encodeURIComponent(query)}`,
				signal: AbortSignal.timeout(45_000)
			});

			if (!res.ok) {
				lastError = new Error(`HTTP ${res.status} da ${endpoint}`);
				continue;
			}
			return (await res.json()) as OverpassResponse;
		} catch (err) {
			lastError = err;
		}
	}
	throw new Error(`Tutti gli endpoint Overpass hanno fallito: ${String(lastError)}`);
}

async function fetchGymsForMunicipality(comune: IstatEntry): Promise<ParsedGym[]> {
	const safeName = comune.name.replace(/"/g, '\\"');
	// Preferisce il confine amministrativo con ref:ISTAT esatto, con fallback su nome + Italia
	const overpassQuery = `
[out:json][timeout:60];
(
  area["boundary"="administrative"]["admin_level"="8"]["ref:ISTAT"="${comune.code}"];
)->.byIstat;
area["ISO3166-1"="IT"]->.italy;
(
  area["boundary"="administrative"]["admin_level"="8"]["name"="${safeName}"](area.italy);
)->.byName;
(.byIstat; .byName;)->.target;
(
  nwr["leisure"="fitness_centre"](area.target);
  nwr["amenity"="gym"](area.target);
);
out center tags;
`.trim();

	const data = await queryOverpass(overpassQuery);
	const elements = data.elements ?? [];
	const gyms: ParsedGym[] = [];

	for (const el of elements) {
		const tags = el.tags ?? {};
		const nome = tags.name?.trim();
		if (!nome) continue;
		if (tags.access === 'private') continue;

		const lat = el.lat ?? el.center?.lat;
		const lon = el.lon ?? el.center?.lon;
		if (typeof lat !== 'number' || typeof lon !== 'number') continue;

		const candidate: ParsedGym = {
			nome,
			indirizzo: buildAddress(tags, comune.name),
			comune: comune.name,
			codiceComune: comune.code,
			regione: comune.region,
			latitudine: Number(lat.toFixed(6)),
			longitudine: Number(lon.toFixed(6)),
			sitoUfficiale: normalizeWebsite(tags)
		};

		// Deduplica eventuali coppie node+way sullo stesso edificio in OSM
		const dupIndex = gyms.findIndex((existing) => {
			const sameName = normalizeText(existing.nome) === normalizeText(candidate.nome);
			const dist = calcolaDistanzaHaversine(
				existing.latitudine,
				existing.longitudine,
				candidate.latitudine,
				candidate.longitudine
			);
			return sameName && dist < 120;
		});

		if (dupIndex >= 0) {
			// Mantieni la versione più ricca (con indirizzo stradale o sito)
			const prev = gyms[dupIndex];
			const prevHasRealAddr = !prev.indirizzo.includes('(coordinate OSM)');
			const candHasRealAddr = !candidate.indirizzo.includes('(coordinate OSM)');
			if (
				(!prevHasRealAddr && candHasRealAddr) ||
				(!prev.sitoUfficiale && candidate.sitoUfficiale)
			) {
				gyms[dupIndex] = {
					...prev,
					indirizzo: candHasRealAddr ? candidate.indirizzo : prev.indirizzo,
					sitoUfficiale: prev.sitoUfficiale ?? candidate.sitoUfficiale
				};
			}
			continue;
		}

		gyms.push(candidate);
	}

	return gyms.sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
}

async function main() {
	const rawArgs = process.argv.slice(2);
	const dryRun = rawArgs.includes('--dry-run');
	const comuniArgs = rawArgs.filter((a) => !a.startsWith('--'));

	if (comuniArgs.length === 0) {
		console.log('Uso: npm run db:import-gyms -- <Comune1> [Comune2 ...] [--dry-run]');
		console.log('Esempi:');
		console.log('  npm run db:import-gyms -- Bari');
		console.log('  npm run db:import-gyms -- Bari --dry-run');
		console.log('  npm run db:import-gyms -- Bari Taranto Lecce');
		process.exit(1);
	}

	const istatEntries = loadIstatMunicipalities();
	const targets = comuniArgs.map((arg) => findMunicipality(istatEntries, arg));

	const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
	if (!dryRun && !connectionString) {
		throw new Error('Imposta DIRECT_URL o DATABASE_URL nel file .env prima di importare.');
	}

	const client = dryRun ? null : postgres(connectionString!, { prepare: false, max: 1 });
	const db = client ? drizzle(client, { schema }) : null;

	try {
		for (const target of targets) {
			console.log(
				`\n→ Interrogazione OpenStreetMap per ${target.name} (${target.province}, ISTAT ${target.code})...`
			);
			const gyms = await fetchGymsForMunicipality(target);
			console.log(`  Trovate ${gyms.length} palestre con nome su OpenStreetMap.`);

			if (dryRun) {
				for (const g of gyms) {
					console.log(`  [dry-run] ${g.nome} — ${g.indirizzo} (${g.latitudine}, ${g.longitudine})`);
				}
				continue;
			}

			const existingRows = await db!
				.select({
					id: schema.palestra.id,
					nome: schema.palestra.nome,
					latitudine: schema.palestra.latitudine,
					longitudine: schema.palestra.longitudine
				})
				.from(schema.palestra)
				.where(eq(schema.palestra.comune, target.name));

			let inserted = 0;
			let skipped = 0;

			for (const g of gyms) {
				const existing = existingRows.find((row) => {
					const sameName = normalizeText(row.nome) === normalizeText(g.nome);
					if (sameName) return true;
					const dist = calcolaDistanzaHaversine(
						row.latitudine,
						row.longitudine,
						g.latitudine,
						g.longitudine
					);
					return dist < 25;
				});

				if (existing) {
					// Assicura comunque che le 4 micro-aree di default esistano
					await db!
						.insert(schema.microArea)
						.values(
							MICRO_AREE_DEFAULT.map((area) => ({
								idPalestra: existing.id,
								nome: area.nome,
								tipo: area.tipo
							}))
						)
						.onConflictDoNothing();
					skipped += 1;
					continue;
				}

				await db!.transaction(async (tx) => {
					const [created] = await tx
						.insert(schema.palestra)
						.values({
							nome: g.nome,
							indirizzo: g.indirizzo,
							comune: g.comune,
							codiceComune: g.codiceComune,
							regione: g.regione,
							latitudine: g.latitudine,
							longitudine: g.longitudine,
							sitoUfficiale: g.sitoUfficiale
						})
						.returning({ id: schema.palestra.id });

					await tx
						.insert(schema.microArea)
						.values(
							MICRO_AREE_DEFAULT.map((area) => ({
								idPalestra: created.id,
								nome: area.nome,
								tipo: area.tipo
							}))
						)
						.onConflictDoNothing();

					existingRows.push({
						id: created.id,
						nome: g.nome,
						latitudine: g.latitudine,
						longitudine: g.longitudine
					});
				});

				inserted += 1;
			}

			console.log(
				`✓ ${target.name}: ${inserted} nuove palestre inserite (+ ${inserted * MICRO_AREE_DEFAULT.length} micro-aree), ${skipped} già presenti.`
			);
		}
	} finally {
		if (client) await client.end();
	}
}

main().catch((err) => {
	console.error('Errore durante l’import da OpenStreetMap:', err);
	process.exit(1);
});
