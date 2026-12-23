<script lang="ts">
	import Icon from './Icon.svelte';
	import { normalizeSearch, suggestMunicipalities } from '#lib/data/municipalities.ts';
	import type { LocalitaRicerca } from '#lib/types/domain.ts';

	interface Props {
		query: string;
		inputEl?: HTMLInputElement;
		onSelect: (place: LocalitaRicerca) => void;
	}

	let { query = $bindable(''), inputEl = $bindable(), onSelect }: Props = $props();

	let open = $state(false);
	let highlight = $state(-1);

	let options = $derived.by<LocalitaRicerca[]>(() => {
		if (normalizeSearch(query).length < 2) return [];
		return [...suggestMunicipalities(query), { kind: 'locality', name: query.trim() }];
	});

	let expanded = $derived(open && options.length > 0);

	function select(place: LocalitaRicerca) {
		open = false;
		highlight = -1;
		onSelect(place);
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Escape' && expanded) {
			event.preventDefault();
			open = false;
			highlight = -1;
			return;
		}
		if (event.key === 'Enter' && expanded && options[highlight]) {
			event.preventDefault();
			select(options[highlight]);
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

<div class="relative min-w-0 flex-[1_0_100%] sm:w-[270px] sm:flex-none">
	<div
		class="flex min-h-12 items-center gap-2.5 rounded-xl border border-line bg-panel px-3.5 text-muted-foreground focus-within:border-lime"
	>
		<Icon name="search" size={18} class="shrink-0" />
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
			aria-label="Cerca per nome, comune o indirizzo"
			placeholder="Nome, comune o indirizzo"
			class="min-h-11 w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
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
	</div>

	{#if expanded}
		<ul
			id="place-suggestions"
			role="listbox"
			aria-label="Suggerimenti di comuni e località"
			class="surface-card absolute inset-x-0 top-full z-20 mt-1.5 max-h-64 overflow-auto border-[#425d6e] bg-panel p-1.5"
		>
			{#each options as option, i (option.kind === 'municipality' ? option.code : 'locality')}
				<li id={`place-option-${i}`} role="option" aria-selected={highlight === i}>
					<button
						type="button"
						tabindex={-1}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => select(option)}
						class={`flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-base ${
							highlight === i ? 'bg-base text-lime' : 'text-foreground'
						}`}
					>
						<Icon
							name={option.kind === 'municipality' ? 'pin' : 'search'}
							size={16}
							class="shrink-0 text-lime"
						/>
						<span class="min-w-0 wrap-break-word">
							{#if option.kind === 'municipality'}
								<strong class="font-semibold">{option.name}</strong>
								<span class="block text-xs text-muted-foreground">
									{option.province} · {option.region}
								</span>
							{:else}
								Cerca «{option.name}» come località
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
