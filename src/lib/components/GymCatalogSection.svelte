<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import GymCard from './GymCard.svelte';
	import Icon from './Icon.svelte';
	import PlaceSearch from './PlaceSearch.svelte';
	import Button from './ui/button/Button.svelte';
	import { normalizzaStatoLive } from '#lib/domain/affollamento.ts';
	import { LIVELLI_AFFOLLAMENTO, RAGGIO_RICERCA_KM } from '#lib/domain/constants.ts';
	import { filtraEOrdinaPalestre } from '#lib/domain/ricerca.ts';
	import { richiediCoordinateGPS } from '#lib/services/gps.ts';
	import { appStore, type OrdinamentoPalestre } from '#lib/stores/app.svelte.ts';
	import type {
		ComuneISTAT,
		CoordinateGPS,
		LivelloAffollamento,
		LocalitaRicerca,
		Palestra,
		RisultatoRicercaPalestra
	} from '#lib/types/domain.ts';

	interface Props {
		risultatiIniziali: readonly RisultatoRicercaPalestra[];
		timestamp: number;
	}

	let { risultatiIniziali, timestamp }: Props = $props();

	let searchInput: HTMLInputElement | undefined = $state();
	let query = $state('');
	let localita = $state<LocalitaRicerca | null>(null);
	let posizione = $state<CoordinateGPS | null>(null);
	let locating = $state(false);
	let locationError = $state('');
	let filtroLivello = $state<LivelloAffollamento | 'TUTTE'>('TUTTE');
	let ordinamento = $state<OrdinamentoPalestre>('consigliate');

	let palestreCatalogo = $derived(risultatiIniziali.map((r) => r.palestra));

	let placeLabel = $derived(
		localita?.kind === 'municipality' ? `${localita.name} (${localita.province})` : localita?.name
	);

	let oraMs = $derived(appStore.oraCorrente(timestamp));

	let risultatiAggiornati = $derived(
		risultatiIniziali.map((item) => {
			const stato = normalizzaStatoLive(item.stato, oraMs);
			return stato === item.stato ? item : { ...item, stato };
		})
	);

	let risultati = $derived(
		filtraEOrdinaPalestre(risultatiAggiornati, {
			query,
			localita,
			posizione,
			raggioKm: RAGGIO_RICERCA_KM,
			filtroLivello,
			ordinamento,
			preferitiIds: appStore.preferitiIds
		})
	);

	let preferiteNeiRisultati = $derived(
		ordinamento === 'consigliate'
			? risultati.filter((r) => appStore.isPreferita(r.palestra.id))
			: []
	);
	let altreNeiRisultati = $derived(
		ordinamento === 'consigliate'
			? risultati.filter((r) => !appStore.isPreferita(r.palestra.id))
			: risultati
	);
	let mostraSezionePreferite = $derived(
		preferiteNeiRisultati.length > 0 && altreNeiRisultati.length > 0
	);

	onMount(() => {
		function handleKey(event: KeyboardEvent) {
			if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
			const tag = (event.target as HTMLElement | null)?.tagName;
			if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
			event.preventDefault();
			searchInput?.focus();
		}
		window.addEventListener('keydown', handleKey);
		return () => window.removeEventListener('keydown', handleKey);
	});

	function resetLocation() {
		locating = false;
		posizione = null;
		locationError = '';
		if (ordinamento === 'piu-vicine') {
			ordinamento = 'consigliate';
		}
	}

	async function locateGyms() {
		locating = true;
		locationError = '';
		const esito = await richiediCoordinateGPS();
		locating = false;
		if (!esito.ok || !esito.coordinate) {
			locationError =
				esito.errore ?? 'Posizione non disponibile. Puoi cercare manualmente per città o nome.';
			return;
		}
		localita = null;
		posizione = esito.coordinate;
		ordinamento = 'piu-vicine';
	}

	function handleSelectMunicipality(place: ComuneISTAT) {
		resetLocation();
		localita = { kind: 'municipality', ...place };
		query = '';
	}

	async function handleSelectGym(gym: Palestra) {
		await goto(resolve('/palestre/[id]', { id: encodeURIComponent(gym.id) }));
	}

	function resetAllFilters() {
		query = '';
		localita = null;
		filtroLivello = 'TUTTE';
		ordinamento = 'consigliate';
		resetLocation();
	}
</script>

<section aria-labelledby="gyms-section-title">
	<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
		<h2 id="gyms-section-title" class="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">
			{posizione ? 'Palestre vicino a te' : 'Palestre in Italia'}
		</h2>
		<p class="text-sm font-medium text-ink-muted tabular-nums" role="status">
			{risultati.length}
			{risultati.length === 1 ? 'palestra' : 'palestre'}
			{#if posizione}
				· entro {RAGGIO_RICERCA_KM} km
			{/if}
		</p>
	</div>

	<!-- Barra ricerca + GPS compatta -->
	<div class="mt-3.5 flex items-center gap-2">
		<PlaceSearch
			bind:query
			palestre={palestreCatalogo}
			bind:inputEl={searchInput}
			onSelectGym={handleSelectGym}
			onSelectMunicipality={handleSelectMunicipality}
		/>
		<Button
			variant={posizione ? 'default' : 'secondary'}
			size="default"
			disabled={locating}
			onclick={posizione ? resetLocation : locateGyms}
			aria-label={posizione ? 'Disattiva filtro GPS' : 'Usa la mia posizione GPS'}
			class="shrink-0 px-3 sm:px-4"
		>
			<Icon name={posizione ? 'close' : 'gps'} size={17} />
			<span class="sm:hidden">
				{locating ? '…' : posizione ? `${RAGGIO_RICERCA_KM} km` : 'GPS'}
			</span>
			<span class="hidden sm:inline">
				{locating ? 'Ricerca…' : posizione ? 'Disattiva GPS' : 'Vicino a me'}
			</span>
		</Button>
	</div>

	{#if placeLabel || posizione}
		<div class="mt-2.5 flex flex-wrap items-center gap-2">
			{#if placeLabel}
				<button
					type="button"
					onclick={() => {
						localita = null;
						searchInput?.focus();
					}}
					aria-label={`Rimuovi filtro località: ${placeLabel}`}
					class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brand-soft-border bg-brand-soft px-3.5 text-xs font-semibold text-brand-text sm:min-h-9"
				>
					<Icon name="pin" size={13} />
					<span>{placeLabel}</span>
					<Icon name="close" size={14} class="shrink-0" />
				</button>
			{/if}
			{#if posizione}
				<button
					type="button"
					onclick={resetLocation}
					aria-label="Rimuovi filtro posizione GPS"
					class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brand-soft-border bg-brand-soft px-3.5 text-xs font-semibold text-brand-text sm:min-h-9"
				>
					<Icon name="gps" size={13} />
					<span>Vicino a me · entro {RAGGIO_RICERCA_KM} km</span>
					<Icon name="close" size={14} class="shrink-0" />
				</button>
			{/if}
		</div>
	{/if}

	{#if locationError}
		<p
			role="alert"
			class="mt-3 flex items-center gap-2 rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
		>
			<Icon name="alert" size={16} class="shrink-0" />
			{locationError}
		</p>
	{/if}

	<!-- Filtri affollamento + ordinamento -->
	<div class="mt-3 mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
		<div class="relative -mx-4 sm:mx-0">
			<div
				class="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto px-4 sm:gap-1.5 sm:px-0"
				role="group"
				aria-label="Filtra per affollamento"
			>
				<button
					type="button"
					aria-pressed={filtroLivello === 'TUTTE'}
					onclick={() => (filtroLivello = 'TUTTE')}
					class={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-semibold sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:text-sm ${
						filtroLivello === 'TUTTE'
							? 'border-brand bg-brand text-brand-fg'
							: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
					}`}
				>
					Tutte
				</button>
				{#each LIVELLI_AFFOLLAMENTO as meta (meta.livello)}
					<button
						type="button"
						aria-pressed={filtroLivello === meta.livello}
						onclick={() => (filtroLivello = meta.livello)}
						class={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-semibold sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:text-sm ${
							filtroLivello === meta.livello
								? 'border-brand bg-brand text-brand-fg'
								: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
						}`}
					>
						<span
							class="size-1.5 shrink-0 rounded-full sm:size-2"
							style={`background-color: ${filtroLivello === meta.livello ? 'var(--brand-primary-fg)' : meta.colore}`}
						></span>
						{meta.label}
					</button>
				{/each}
			</div>
		</div>

		<label class="flex shrink-0 items-center gap-2 text-xs font-semibold text-ink-muted">
			<span class="whitespace-nowrap">Ordina:</span>
			<span class="relative inline-flex items-center">
				<select
					bind:value={ordinamento}
					aria-label="Ordina le palestre"
					class="min-h-11 appearance-none rounded-[var(--radius-control)] border border-border bg-surface py-2.5 pr-9 pl-3 text-xs leading-snug font-semibold text-ink sm:min-h-9 sm:py-1.5 sm:text-sm"
				>
					<option value="consigliate">Preferite prima</option>
					{#if posizione}
						<option value="piu-vicine">Più vicine</option>
					{/if}
					<option value="meno-affollate">Meno affollate</option>
					<option value="piu-recenti">Aggiornate di recente</option>
				</select>
				<Icon
					name="chevron"
					size={14}
					class="pointer-events-none absolute right-2.5 rotate-90 text-ink-muted"
				/>
			</span>
		</label>
	</div>

	{#if risultati.length > 0}
		{#if mostraSezionePreferite}
			<div class="mb-6">
				<h2 class="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-ink-secondary">
					<Icon name="starFilled" size={14} class="text-brand-text" />
					Le tue preferite ({preferiteNeiRisultati.length})
				</h2>
				<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{#each preferiteNeiRisultati as { palestra, stato, distanzaKm } (palestra.id)}
						<GymCard {palestra} {stato} {distanzaKm} {oraMs} />
					{/each}
				</div>
			</div>
			<div>
				<h2 class="mb-2.5 text-sm font-bold text-ink-secondary">
					Altre palestre ({altreNeiRisultati.length})
				</h2>
				<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{#each altreNeiRisultati as { palestra, stato, distanzaKm } (palestra.id)}
						<GymCard {palestra} {stato} {distanzaKm} {oraMs} />
					{/each}
				</div>
			</div>
		{:else}
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each risultati as { palestra, stato, distanzaKm } (palestra.id)}
					<GymCard {palestra} {stato} {distanzaKm} {oraMs} />
				{/each}
			</div>
		{/if}
	{:else}
		<div
			class="surface-card flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-ink-muted"
		>
			<p>
				Nessuna corrispondenza nel catalogo{posizione ? ` entro ${RAGGIO_RICERCA_KM} km` : ''}.
				Prova a modificare la ricerca o a rimuovere i filtri.
			</p>
			<Button variant="secondary" size="sm" onclick={resetAllFilters}>
				{posizione || localita ? 'Cerca in tutta Italia' : 'Azzera i filtri'}
			</Button>
		</div>
	{/if}
</section>
