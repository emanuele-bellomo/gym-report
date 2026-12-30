<script lang="ts">
	import Icon from './Icon.svelte';
	import { normalizeSearch, suggestMunicipalities } from '#lib/data/municipalities.ts';
	import { suggerisciPalestreDaElenco } from '#lib/domain/ricerca.ts';
	import type { ComuneISTAT, Palestra } from '#lib/types/domain.ts';

	export type SearchSuggestion =
		{ kind: 'gym'; gym: Palestra } | { kind: 'municipality'; place: ComuneISTAT };

	interface Props {
		query: string;
		palestre: readonly Palestra[];
		inputEl?: HTMLInputElement;
		onSelectGym: (gym: Palestra) => void;
		onSelectMunicipality: (place: ComuneISTAT) => void;
	}

	let {
		query = $bindable(''),
		palestre,
		inputEl = $bindable(),
		onSelectGym,
		onSelectMunicipality
	}: Props = $props();

	let open = $state(false);
	let highlight = $state(-1);

	let options = $derived.by<SearchSuggestion[]>(() => {
		if (normalizeSearch(query).length < 2) return [];
		const gyms: SearchSuggestion[] = suggerisciPalestreDaElenco(palestre, query, 3).map((gym) => ({
			kind: 'gym',
			gym
		}));
		const remaining = Math.max(1, 5 - gyms.length);
		const municipalities: SearchSuggestion[] = suggestMunicipalities(query, remaining).flatMap(
			(place) => (place.kind === 'municipality' ? [{ kind: 'municipality', place }] : [])
		);
		return [...gyms, ...municipalities];
	});

	let firstMunicipalityIndex = $derived(options.findIndex((o) => o.kind === 'municipality'));
	let hasGymOptions = $derived(options.some((o) => o.kind === 'gym'));
	let expanded = $derived(open && options.length > 0);

	function select(item: SearchSuggestion) {
		open = false;
		highlight = -1;
		if (item.kind === 'gym') {
			onSelectGym(item.gym);
		} else {
			onSelectMunicipality(item.place);
		}
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Escape' && expanded) {
			event.preventDefault();
			open = false;
			highlight = -1;
			return;
		}
		if (event.key === 'Enter' && expanded) {
			event.preventDefault();
			if (options[highlight]) {
				select(options[highlight]);
			} else if (options.length === 1) {
				select(options[0]);
			} else {
				open = false;
				highlight = -1;
			}
			return;
		}
		if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || options.length === 0) return;
		event.preventDefault();
		open = true;
		const next =
			event.key === 'ArrowDown'
				? (highlight + 1) % options.length
				: highlight <= 0
					? options.length - 1
					: highlight - 1;
		highlight = next;
		requestAnimationFrame(() => {
			document.getElementById(`place-option-${next}`)?.scrollIntoView({ block: 'nearest' });
		});
	}
</script>

<div class="relative min-w-0 flex-1">
	<div
		class="flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-ink-muted focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20"
	>
		<Icon name="search" size={17} class="shrink-0" />
		<input
			bind:this={inputEl}
			bind:value={query}
			type="search"
			role="combobox"
			maxlength={140}
			autocomplete="off"
			aria-autocomplete="list"
			aria-expanded={expanded}
			aria-controls={expanded ? 'place-suggestions' : undefined}
			aria-activedescendant={expanded && highlight >= 0 ? `place-option-${highlight}` : undefined}
			aria-label="Cerca palestra per nome, comune o indirizzo"
			placeholder="Cerca palestra, comune o indirizzo…"
			class="min-h-11 w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
			onfocus={() => (open = true)}
			onblur={() => {
				open = false;
				highlight = -1;
			}}
			oninput={() => {
				open = true;
				highlight = -1;
			}}
			onkeydown={handleKeyDown}
		/>
		{#if query}
			<button
				type="button"
				onclick={() => {
					query = '';
					inputEl?.focus();
				}}
				aria-label="Cancella ricerca"
				class="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
			>
				<Icon name="close" size={16} />
			</button>
		{:else}
			<kbd
				aria-hidden="true"
				class="hidden shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-sans text-xs font-semibold text-ink-muted sm:inline-flex"
			>
				/
			</kbd>
		{/if}
	</div>

	{#if expanded}
		<ul
			id="place-suggestions"
			role="listbox"
			aria-label="Suggerimenti di palestre e comuni"
			class="surface-elevated absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-auto p-1.5"
		>
			{#each options as option, i (option.kind === 'gym' ? `g:${option.gym.id}` : `m:${option.place.code}`)}
				{#if i === 0 && hasGymOptions}
					<li role="presentation" class="px-3 pt-1 pb-1 text-xs font-semibold text-ink-muted">
						Palestre
					</li>
				{/if}
				{#if i === firstMunicipalityIndex}
					<li
						role="presentation"
						class={`px-3 pb-1 text-xs font-semibold text-ink-muted ${hasGymOptions ? 'mt-1 border-t border-border-subtle pt-2' : 'pt-1'}`}
					>
						Comuni
					</li>
				{/if}
				<li id={`place-option-${i}`} role="option" aria-selected={highlight === i}>
					<button
						type="button"
						tabindex={-1}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => select(option)}
						class={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm ${
							highlight === i ? 'bg-brand-soft text-brand-text' : 'text-ink hover:bg-surface-subtle'
						}`}
					>
						<Icon
							name={option.kind === 'gym' ? 'dumbbell' : 'pin'}
							size={16}
							class="shrink-0 text-brand-text"
						/>
						<span class="min-w-0 flex-1">
							{#if option.kind === 'gym'}
								<strong class="block truncate font-semibold">{option.gym.nome}</strong>
								<span class="block truncate text-xs text-ink-muted">
									Palestra · {option.gym.comune} ({option.gym.regione})
								</span>
							{:else}
								<strong class="block truncate font-semibold">{option.place.name}</strong>
								<span class="block truncate text-xs text-ink-muted">
									Comune · {option.place.province} · {option.place.region}
								</span>
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
