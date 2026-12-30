<script lang="ts">
	import { resolve } from '$app/paths';
	import CrowdBadge from '#lib/components/CrowdBadge.svelte';
	import CrowdBars from '#lib/components/CrowdBars.svelte';
	import GymLeafletMap from '#lib/components/GymLeafletMap.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PlaceSearch from '#lib/components/PlaceSearch.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import { normalizzaStatoLive } from '#lib/domain/affollamento.ts';
	import {
		LIVELLI_AFFOLLAMENTO,
		LIVELLO_META_MAP,
		RAGGIO_RICERCA_KM
	} from '#lib/domain/constants.ts';
	import { filtraEOrdinaPalestre } from '#lib/domain/ricerca.ts';
	import { richiediCoordinateGPS } from '#lib/services/gps.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { formatKm, formatTempoTrascorso } from '#lib/utils.ts';
	import type {
		ComuneISTAT,
		CoordinateGPS,
		LivelloAffollamento,
		LocalitaRicerca,
		Palestra
	} from '#lib/types/domain.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let searchInput: HTMLInputElement | undefined = $state();
	let query = $state('');
	let localita = $state<LocalitaRicerca | null>(null);
	let posizione = $state<CoordinateGPS | null>(null);
	let locating = $state(false);
	let locationError = $state('');
	let filtroLivello = $state<LivelloAffollamento | 'TUTTE'>('TUTTE');
	let selectedGymId = $state<string | null>(null);

	let palestreCatalogo = $derived(data.risultati.map((r) => r.palestra));

	let placeLabel = $derived(
		localita?.kind === 'municipality' ? `${localita.name} (${localita.province})` : localita?.name
	);

	let oraMs = $derived(appStore.oraCorrente(data.timestamp));

	let risultatiAggiornati = $derived(
		data.risultati.map((item) => {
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
			ordinamento: posizione ? 'piu-vicine' : 'consigliate',
			preferitiIds: appStore.preferitiIds
		})
	);

	let selectedItem = $derived(
		selectedGymId ? (risultati.find((r) => r.palestra.id === selectedGymId) ?? null) : null
	);

	let selectedMeta = $derived(
		selectedItem && !selectedItem.stato.assenzaDatiRecenti && selectedItem.stato.livelloAttuale
			? LIVELLO_META_MAP[selectedItem.stato.livelloAttuale]
			: null
	);

	let selectedDettagliHref = $derived(
		selectedItem
			? resolve('/palestre/[id]', { id: encodeURIComponent(selectedItem.palestra.id) })
			: ''
	);

	let selectedSegnalaHref = $derived(
		selectedItem
			? resolve('/segnala/[id]', { id: encodeURIComponent(selectedItem.palestra.id) })
			: ''
	);

	let selectedPreferita = $derived(
		selectedItem ? appStore.isPreferita(selectedItem.palestra.id) : false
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
		selectedGymId = null;
	}

	function handleSelectMunicipality(place: ComuneISTAT) {
		resetLocation();
		localita = { kind: 'municipality', ...place };
		query = '';
		selectedGymId = null;
	}

	function handleSelectGymFromSearch(gym: Palestra) {
		query = '';
		localita = null;
		filtroLivello = 'TUTTE';
		resetLocation();
		selectedGymId = gym.id;
	}

	function resetAllFilters() {
		query = '';
		localita = null;
		filtroLivello = 'TUTTE';
		selectedGymId = null;
		resetLocation();
	}
</script>

<svelte:head>
	<title>Mappa palestre — Gym Report</title>
</svelte:head>

<section aria-labelledby="map-page-title">
	<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
		<h1 id="map-page-title" class="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">
			{posizione ? 'Mappa vicino a te' : 'Mappa delle palestre'}
		</h1>
		<p class="text-sm font-medium text-ink-muted tabular-nums" role="status">
			{risultati.length}
			{risultati.length === 1 ? 'palestra' : 'palestre'}
			{#if posizione}
				· entro {RAGGIO_RICERCA_KM} km
			{/if}
		</p>
	</div>

	<!-- Barra ricerca + GPS -->
	<div class="mt-3.5 flex items-center gap-2">
		<PlaceSearch
			bind:query
			palestre={palestreCatalogo}
			bind:inputEl={searchInput}
			onSelectGym={handleSelectGymFromSearch}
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

	<!-- Filtri affollamento -->
	<div class="relative -mx-4 mt-3 mb-4 sm:mx-0">
		<div
			class="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto px-4 sm:gap-1.5 sm:px-0"
			role="group"
			aria-label="Filtra palestre sulla mappa per affollamento"
		>
			<button
				type="button"
				aria-pressed={filtroLivello === 'TUTTE'}
				onclick={() => (filtroLivello = 'TUTTE')}
				class={[
					'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:text-sm',
					filtroLivello === 'TUTTE'
						? 'border-brand bg-brand text-brand-fg'
						: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
				]}
			>
				Tutte
			</button>
			{#each LIVELLI_AFFOLLAMENTO as meta (meta.livello)}
				<button
					type="button"
					aria-pressed={filtroLivello === meta.livello}
					onclick={() => (filtroLivello = meta.livello)}
					class={[
						'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:text-sm',
						filtroLivello === meta.livello
							? 'border-brand bg-brand text-brand-fg'
							: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
					]}
				>
					<span
						class="size-1.5 shrink-0 rounded-full sm:size-2"
						style:background-color={filtroLivello === meta.livello
							? 'var(--brand-primary-fg)'
							: meta.colore}
					></span>
					{meta.label}
				</button>
			{/each}
		</div>
	</div>

	<!-- Griglia Mappa + Pannello selezione -->
	<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
		<div class="h-[52dvh] min-h-[340px] sm:h-[58dvh] lg:h-[620px]">
			<GymLeafletMap
				{risultati}
				selectedId={selectedGymId}
				{posizione}
				onSelect={(id: string) => {
					selectedGymId = id;
				}}
			/>
		</div>

		<aside aria-label="Palestra selezionata ed elenco" class="flex flex-col gap-3 lg:h-[620px]">
			{#if selectedItem}
				<article
					class="selected-gym-card surface-card p-4"
					style:--selected-border={selectedMeta?.bordo ?? 'var(--crowd-none-border)'}
				>
					<div class="flex items-start justify-between gap-2">
						<div class="flex flex-wrap items-center gap-1.5">
							<CrowdBadge
								livello={selectedItem.stato.livelloAttuale}
								indice={selectedItem.stato.indiceAggregato}
							/>
							<span
								class="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary"
							>
								<Icon name="pin" size={12} class="text-ink-muted" />
								{selectedItem.distanzaKm === null
									? selectedItem.palestra.regione
									: formatKm(selectedItem.distanzaKm)}
							</span>
						</div>

						<div class="-mt-1.5 -mr-1.5 flex items-center">
							<button
								type="button"
								aria-pressed={selectedPreferita}
								aria-label={selectedPreferita
									? `Rimuovi ${selectedItem.palestra.nome} dai preferiti`
									: `Salva ${selectedItem.palestra.nome} nei preferiti`}
								onclick={() => appStore.togglePreferita(selectedItem.palestra.id)}
								class={[
									'grid size-10 place-items-center rounded-[var(--radius-control)]',
									selectedPreferita
										? 'text-brand-text hover:bg-brand-soft'
										: 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
								]}
							>
								<Icon name={selectedPreferita ? 'starFilled' : 'star'} size={17} />
							</button>
							<button
								type="button"
								aria-label="Chiudi anteprima palestra"
								onclick={() => (selectedGymId = null)}
								class="grid size-10 place-items-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-subtle hover:text-ink"
							>
								<Icon name="close" size={16} />
							</button>
						</div>
					</div>

					<h2 class="mt-2 text-base font-bold tracking-[-0.015em] text-ink">
						{selectedItem.palestra.nome}
					</h2>
					<p class="mt-0.5 text-sm text-ink-muted">
						{selectedItem.palestra.indirizzo}, {selectedItem.palestra.comune}
					</p>

					{#if !selectedItem.stato.assenzaDatiRecenti}
						<div class="mt-3">
							<CrowdBars
								indice={selectedItem.stato.indiceAggregato}
								livello={selectedItem.stato.livelloAttuale}
							/>
						</div>
						<p class="mt-2.5 flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
							<Icon name="clock" size={13} class="shrink-0" />
							<span>
								{formatTempoTrascorso(selectedItem.stato.ultimoAggiornamento, oraMs)}
							</span>
							{#if selectedItem.stato.segnalazioniValideCount > 0}
								<span class="ml-auto">
									{selectedItem.stato.segnalazioniValideCount}
									{selectedItem.stato.segnalazioniValideCount === 1
										? 'segnalazione'
										: 'segnalazioni'}
								</span>
							{/if}
						</p>
					{:else}
						<p class="mt-2.5 text-xs text-ink-muted">
							Nessuna segnalazione negli ultimi 120 min · Sii il primo ad aggiornare
						</p>
					{/if}

					<div class="mt-3.5 flex items-center gap-2 border-t border-border-subtle pt-3">
						<Button variant="secondary" size="sm" href={selectedDettagliHref} class="flex-1">
							Dettagli
							<Icon name="chevron" size={14} />
						</Button>
						<Button variant="default" size="sm" href={selectedSegnalaHref} class="flex-1">
							<Icon name="plus" size={14} />
							Segnala
						</Button>
					</div>
				</article>
			{:else}
				<div
					class="surface-card flex items-center gap-3 px-4 py-3 text-xs font-medium text-ink-muted"
				>
					<Icon name="map" size={18} class="shrink-0 text-brand-text" />
					<p>Tocca un pin sulla mappa o scegli una palestra dall'elenco per visualizzarla.</p>
				</div>
			{/if}

			{#if risultati.length > 0}
				<div class="surface-card flex min-h-0 flex-1 flex-col overflow-hidden">
					<div class="border-b border-border-subtle px-3.5 py-2.5">
						<p class="text-xs font-bold tracking-wide text-ink-muted uppercase">
							Palestre visibili ({risultati.length})
						</p>
					</div>
					<ul class="divide-y divide-border-subtle overflow-y-auto">
						{#each risultati as { palestra, stato, distanzaKm } (palestra.id)}
							{@const active = palestra.id === selectedGymId}
							{@const meta =
								!stato.assenzaDatiRecenti && stato.livelloAttuale
									? LIVELLO_META_MAP[stato.livelloAttuale]
									: null}
							<li>
								<button
									type="button"
									aria-pressed={active}
									onclick={() => (selectedGymId = palestra.id)}
									class={[
										'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors',
										active ? 'bg-brand-soft' : 'hover:bg-surface-subtle'
									]}
								>
									<span
										aria-hidden="true"
										class="size-2.5 shrink-0 rounded-full"
										style:background-color={meta?.colore ?? 'var(--crowd-none)'}
									></span>
									<span class="min-w-0 flex-1">
										<span
											class={[
												'block truncate text-sm font-semibold',
												active ? 'text-brand-text' : 'text-ink'
											]}
										>
											{palestra.nome}
										</span>
										<span class="block truncate text-xs text-ink-muted">
											{palestra.comune} · {distanzaKm === null
												? palestra.regione
												: formatKm(distanzaKm)}
										</span>
									</span>
									<span class="shrink-0 text-xs font-bold text-ink-secondary tabular-nums">
										{!stato.assenzaDatiRecenti && stato.indiceAggregato !== null
											? `${stato.indiceAggregato}%`
											: '—'}
									</span>
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{:else}
				<div class="surface-card flex flex-col items-start gap-3 p-4 text-sm text-ink-muted">
					<p>Nessuna palestra corrisponde ai filtri selezionati.</p>
					<Button variant="secondary" size="sm" onclick={resetAllFilters}>
						{posizione || localita ? 'Mostra tutta Italia' : 'Azzera i filtri'}
					</Button>
				</div>
			{/if}
		</aside>
	</div>
</section>

<style>
	.selected-gym-card {
		border-width: 2px;
		border-color: var(--selected-border);
	}
</style>
