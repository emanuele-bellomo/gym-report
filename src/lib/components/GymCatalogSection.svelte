<script lang="ts">
	import GymCard from './GymCard.svelte';
	import Icon from './Icon.svelte';
	import PlaceSearch from './PlaceSearch.svelte';
	import Button from './ui/button/Button.svelte';
	import { LIVELLI_AFFOLLAMENTO, RAGGIO_RICERCA_KM } from '#lib/domain/constants.ts';
	import { richiediCoordinateGPS } from '#lib/services/gps.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type { CoordinateGPS, LivelloAffollamento, LocalitaRicerca } from '#lib/types/domain.ts';

	interface Props {
		mode?: 'explore' | 'pick-report';
		searchInput?: HTMLInputElement;
		compactHeader?: boolean;
	}

	let { mode = 'explore', searchInput = $bindable(), compactHeader = false }: Props = $props();

	let query = $state('');
	let localita = $state<LocalitaRicerca | null>(null);
	let posizione = $state<CoordinateGPS | null>(null);
	let locating = $state(false);
	let locationError = $state('');
	let filtroLivello = $state<LivelloAffollamento | 'TUTTE'>('TUTTE');

	let placeLabel = $derived(
		localita?.kind === 'municipality' ? `${localita.name} (${localita.province})` : localita?.name
	);

	let risultati = $derived(
		appStore.cercaPalestre({
			query,
			localita,
			posizione,
			raggioKm: RAGGIO_RICERCA_KM,
			filtroLivello
		})
	);

	function resetLocation() {
		locating = false;
		posizione = null;
		locationError = '';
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
	}

	function handlePlaceSelect(next: LocalitaRicerca) {
		resetLocation();
		localita = next;
		query = '';
	}

	function resetAllFilters() {
		query = '';
		localita = null;
		filtroLivello = 'TUTTE';
		resetLocation();
	}
</script>

<section aria-labelledby="gyms-section-title" class={compactHeader ? 'mt-3' : 'mt-7 sm:mt-8'}>
	<div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
		<div class="min-w-0">
			<div class="mb-1 flex items-center gap-2 text-sm font-semibold text-lime">
				<Icon name="pin" size={15} class="shrink-0" />
				<span class="wrap-break-word">
					{posizione ? `Entro ${RAGGIO_RICERCA_KM} km da te` : (placeLabel ?? 'Tutta Italia')}
				</span>
			</div>
			<h2
				id="gyms-section-title"
				class="text-[26px] leading-tight font-extrabold tracking-[-.045em] sm:text-[32px]"
			>
				{posizione ? 'Palestre vicino a te' : 'Palestre in Italia'}
			</h2>
		</div>

		<div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
			<PlaceSearch bind:query bind:inputEl={searchInput} onSelect={handlePlaceSelect} />
			<Button
				variant="secondary"
				size="lg"
				class={posizione ? 'border-lime text-lime' : ''}
				disabled={locating}
				onclick={posizione ? resetLocation : locateGyms}
			>
				<Icon name={posizione ? 'close' : 'gps'} size={18} />
				{locating ? 'Ricerca GPS…' : posizione ? 'Disattiva GPS' : 'Usa la mia posizione'}
			</Button>
		</div>
	</div>

	{#if placeLabel}
		<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
			<button
				type="button"
				onclick={() => {
					localita = null;
					searchInput?.focus();
				}}
				aria-label={`Rimuovi filtro località: ${placeLabel}`}
				class="inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-full border border-lime/35 bg-accent px-3 text-xs font-semibold text-lime"
			>
				<span class="min-w-0 wrap-break-word">{placeLabel}</span>
				<Icon name="close" size={14} class="shrink-0" />
			</button>
		</div>
	{/if}

	{#if locationError}
		<p
			role="alert"
			class="mt-3 flex items-center gap-2 rounded-xl border border-destructive/35 bg-[#2a1518]/80 px-3.5 py-2.5 text-sm text-destructive"
		>
			<Icon name="alert" size={16} class="shrink-0" />
			{locationError}
		</p>
	{/if}

	<div class="mt-3 mb-5 flex flex-wrap items-center gap-2" aria-label="Filtra per affollamento">
		<button
			type="button"
			aria-pressed={filtroLivello === 'TUTTE'}
			onclick={() => (filtroLivello = 'TUTTE')}
			class={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold sm:text-sm ${
				filtroLivello === 'TUTTE'
					? 'border-lime bg-lime text-base shadow-[0_4px_16px_#bcff5224]'
					: 'border-line bg-panel/80 text-muted-foreground hover:border-muted-foreground'
			}`}
		>
			Tutte
		</button>
		{#each LIVELLI_AFFOLLAMENTO as meta (meta.livello)}
			<button
				type="button"
				aria-pressed={filtroLivello === meta.livello}
				onclick={() => (filtroLivello = meta.livello)}
				class={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold sm:text-sm ${
					filtroLivello === meta.livello
						? 'border-lime bg-lime text-base shadow-[0_4px_16px_#bcff5224]'
						: 'border-line bg-panel/80 text-muted-foreground hover:border-muted-foreground'
				}`}
			>
				<span
					class="size-2 rounded-full"
					style={`background-color: ${filtroLivello === meta.livello ? '#070d15' : meta.colore}`}
				></span>
				{meta.label}
			</button>
		{/each}
		<p class="ml-auto text-sm text-muted-foreground" role="status">
			{risultati.length}
			{risultati.length === 1 ? 'palestra' : 'palestre'}
		</p>
	</div>

	{#if risultati.length > 0}
		<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{#each risultati as { palestra, stato, distanzaKm } (palestra.id)}
				<GymCard
					{palestra}
					{stato}
					{distanzaKm}
					oraMs={appStore.oraMs}
					href={mode === 'pick-report'
						? `/segnala/${encodeURIComponent(palestra.id)}`
						: `/palestre/${encodeURIComponent(palestra.id)}`}
					actionIcon={mode === 'pick-report' ? 'plus' : 'chevron'}
				/>
			{/each}
		</div>
	{:else}
		<div
			class="surface-card flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-muted-foreground"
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
