<script lang="ts">
	import Icon from './Icon.svelte';
	import Card from './ui/card/Card.svelte';
	import { italySlot, mappaLivello } from '#lib/domain/affollamento.ts';
	import { GIORNI_BREVI, GIORNI_SETTIMANA, LIVELLO_META_MAP } from '#lib/domain/constants.ts';
	import { formatOra } from '#lib/utils.ts';
	import type { FasciaStorica } from '#lib/types/domain.ts';

	interface Props {
		oraMs: number;
		storico: readonly FasciaStorica[];
	}

	let { oraMs, storico }: Props = $props();

	const uid = $props.id();
	let currentSlot = $derived(italySlot(oraMs));
	let giornoOverride = $state<number | null>(null);
	let giornoSelezionato = $derived(giornoOverride ?? currentSlot.day);
	let oraIspezionata = $state<number | null>(null);

	let fasce = $derived(
		storico
			.filter((f) => f.giornoSettimana === giornoSelezionato)
			.sort((a, b) => a.oraInizio - b.oraInizio)
	);
	let oraAttiva = $derived(
		oraIspezionata ?? (giornoSelezionato === currentSlot.day ? currentSlot.hour : 18)
	);
	let fasciaAttiva = $derived(fasce[oraAttiva] ?? null);

	function coloreBarra(valore: number): string {
		return LIVELLO_META_MAP[mappaLivello(valore)].colore;
	}

	function spostaOra(delta: number) {
		oraIspezionata = (oraAttiva + delta + 24) % 24;
	}

	function handleBarKeyDown(event: KeyboardEvent, ora: number) {
		let next: number;
		if (event.key === 'ArrowRight') {
			next = (ora + 1) % 24;
		} else if (event.key === 'ArrowLeft') {
			next = (ora + 23) % 24;
		} else if (event.key === 'Home') {
			next = 0;
		} else if (event.key === 'End') {
			next = 23;
		} else {
			return;
		}
		event.preventDefault();
		oraIspezionata = next;
		document.getElementById(`${uid}-bar-${next}`)?.focus();
	}

	function handleTabKeyDown(event: KeyboardEvent, index: number) {
		let next: number;
		if (event.key === 'ArrowRight') {
			next = (index + 1) % GIORNI_SETTIMANA.length;
		} else if (event.key === 'ArrowLeft') {
			next = (index - 1 + GIORNI_SETTIMANA.length) % GIORNI_SETTIMANA.length;
		} else if (event.key === 'Home') {
			next = 0;
		} else if (event.key === 'End') {
			next = GIORNI_SETTIMANA.length - 1;
		} else {
			return;
		}
		event.preventDefault();
		giornoOverride = next;
		oraIspezionata = null;
		document.getElementById(`${uid}-tab-${next}`)?.focus();
	}
</script>

<Card class="mt-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="trend-title" class="text-lg font-bold tracking-[-0.015em] text-ink">
				Storico affluenza oraria
			</h2>
			<p class="mt-0.5 text-sm text-ink-muted">Affluenza media per fascia oraria · Ora italiana</p>
		</div>
		<div class="flex items-center gap-1.5">
			<button
				type="button"
				onclick={() => spostaOra(-1)}
				aria-label="Ora precedente"
				class="grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-subtle hover:text-ink sm:size-9"
			>
				<Icon name="chevronLeft" size={16} />
			</button>
			<div
				aria-live="polite"
				class="min-w-40 rounded-[var(--radius-control)] border border-border-subtle bg-surface-subtle px-3 py-1.5 text-center tabular-nums sm:text-right"
			>
				{#if fasciaAttiva}
					<p class="text-xs text-ink-muted">
						{GIORNI_SETTIMANA[giornoSelezionato]} · {formatOra(fasciaAttiva.oraInizio)}–{formatOra(
							fasciaAttiva.oraInizio + 1
						)}{giornoSelezionato === currentSlot.day && fasciaAttiva.oraInizio === currentSlot.hour
							? ' · Ora'
							: ''}
					</p>
					<p class="text-sm font-bold text-ink">
						{#if fasciaAttiva.affluenzaMedia !== null}
							{fasciaAttiva.affluenzaMedia}% · {LIVELLO_META_MAP[
								mappaLivello(fasciaAttiva.affluenzaMedia)
							].label}
						{:else}
							Nessun dato storico
						{/if}
					</p>
				{/if}
			</div>
			<button
				type="button"
				onclick={() => spostaOra(1)}
				aria-label="Ora successiva"
				class="grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-subtle hover:text-ink sm:size-9"
			>
				<Icon name="chevron" size={16} />
			</button>
		</div>
	</div>

	<div
		class="mt-4 grid grid-cols-7 gap-1 sm:flex sm:flex-wrap sm:gap-1.5"
		role="tablist"
		aria-label="Giorno della settimana"
	>
		{#each GIORNI_SETTIMANA as nome, index (nome)}
			{@const selected = giornoSelezionato === index}
			<button
				id={`${uid}-tab-${index}`}
				type="button"
				role="tab"
				aria-selected={selected}
				aria-controls={`${uid}-panel`}
				tabindex={selected ? 0 : -1}
				onclick={() => {
					giornoOverride = index;
					oraIspezionata = null;
				}}
				onkeydown={(e) => handleTabKeyDown(e, index)}
				class={`min-h-11 rounded-[var(--radius-control)] border px-1 text-xs font-semibold sm:min-h-9 sm:px-3 ${
					selected
						? 'border-brand bg-brand text-brand-fg'
						: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
				}`}
			>
				<span class="sm:hidden">{GIORNI_BREVI[index]}</span>
				<span class="hidden sm:inline">{nome}</span>
			</button>
		{/each}
	</div>

	<div
		id={`${uid}-panel`}
		role="tabpanel"
		aria-labelledby={`${uid}-tab-${giornoSelezionato}`}
		class="mt-5"
	>
		<div class="flex items-stretch gap-2">
			<div
				aria-hidden="true"
				class="flex h-40 shrink-0 flex-col justify-between text-right text-xs font-medium text-ink-muted tabular-nums"
			>
				<span>100%</span>
				<span>50%</span>
				<span>0%</span>
			</div>
			<div class="min-w-0 flex-1">
				<div
					class="chart-grid-surface relative h-40 border-b border-border px-1"
					role="group"
					aria-label="Fasce orarie dalle 00:00 alle 23:00 (usa le frecce per scorrere)"
				>
					<div class="grid h-full grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-0.5 sm:gap-1">
						{#each fasce as fascia (fascia.oraInizio)}
							{@const isNow =
								giornoSelezionato === currentSlot.day && fascia.oraInizio === currentSlot.hour}
							{@const isSelected = oraAttiva === fascia.oraInizio}
							<button
								id={`${uid}-bar-${fascia.oraInizio}`}
								type="button"
								tabindex={isSelected ? 0 : -1}
								aria-pressed={isSelected}
								aria-label={`${formatOra(fascia.oraInizio)}–${formatOra(fascia.oraInizio + 1)}${isNow ? ' (Ora attuale)' : ''}: ${
									fascia.affluenzaMedia !== null ? `${fascia.affluenzaMedia}%` : 'Nessun dato'
								}`}
								onmouseenter={() => (oraIspezionata = fascia.oraInizio)}
								onfocus={() => (oraIspezionata = fascia.oraInizio)}
								onclick={() => (oraIspezionata = fascia.oraInizio)}
								onkeydown={(e) => handleBarKeyDown(e, fascia.oraInizio)}
								class="group relative flex h-full items-end rounded-t-xs focus-visible:outline-1"
							>
								{#if fascia.affluenzaMedia === null}
									<span class={`mb-1 h-0.5 w-full ${isSelected ? 'bg-ink' : 'bg-border-strong'}`}
									></span>
								{:else}
									<span
										class={`w-full origin-bottom rounded-t-sm motion-safe:animate-[draw-column_.18s_ease-out] motion-safe:transition-[height,opacity] motion-safe:duration-150 ${
											isSelected ? 'ring-2 ring-ink' : 'opacity-85 group-hover:opacity-100'
										}`}
										style={`height: ${Math.max(6, fascia.affluenzaMedia)}%; background-color: ${coloreBarra(
											fascia.affluenzaMedia
										)}`}
									></span>
								{/if}
								{#if isNow}
									<span
										aria-hidden="true"
										class="absolute -bottom-1.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-brand"
									></span>
								{/if}
							</button>
						{/each}
					</div>
				</div>
				<div class="mt-2.5 grid grid-cols-6 text-xs text-ink-muted tabular-nums">
					{#each [0, 4, 8, 12, 16, 20] as ora (ora)}
						<span>{formatOra(ora)}</span>
					{/each}
				</div>
			</div>
		</div>
	</div>

	<p class="mt-3 text-xs text-ink-muted">
		Usa le frecce, tocca una barra o scorri con la tastiera per il dettaglio orario. Il puntino blu
		indica l’ora attuale; il trattino indica assenza di campioni storici, non affollamento zero.
	</p>

	<details class="mt-2 rounded-lg">
		<summary class="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-brand-text">
			Consulta tabella completa ({GIORNI_SETTIMANA[giornoSelezionato]})
		</summary>
		<div class="mt-2 max-h-64 overflow-auto">
			<table class="w-full text-left text-sm">
				<caption class="sr-only">
					Affluenza media oraria di {GIORNI_SETTIMANA[giornoSelezionato]}
				</caption>
				<thead>
					<tr class="text-ink-muted">
						<th scope="col" class="py-2 font-semibold">Fascia oraria</th>
						<th scope="col" class="py-2 font-semibold">Affluenza media</th>
						<th scope="col" class="py-2 font-semibold">Livello</th>
					</tr>
				</thead>
				<tbody>
					{#each fasce as fascia (fascia.oraInizio)}
						<tr class="border-t border-border-subtle">
							<th scope="row" class="py-2 font-medium text-ink tabular-nums">
								{formatOra(fascia.oraInizio)}–{formatOra(fascia.oraInizio + 1)}
							</th>
							<td class="py-2 text-ink-secondary tabular-nums">
								{fascia.affluenzaMedia !== null ? `${fascia.affluenzaMedia}%` : 'Nessun dato'}
							</td>
							<td class="py-2 text-ink-muted">
								{fascia.affluenzaMedia !== null
									? LIVELLO_META_MAP[mappaLivello(fascia.affluenzaMedia)].label
									: '—'}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</details>
</Card>
