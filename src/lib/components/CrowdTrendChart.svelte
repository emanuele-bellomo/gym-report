<script lang="ts">
	import Card from './ui/card/Card.svelte';
	import { italySlot, mappaLivello } from '#lib/domain/affollamento.ts';
	import { GIORNI_BREVI, GIORNI_SETTIMANA, LIVELLO_META_MAP } from '#lib/domain/constants.ts';
	import { formatOra } from '#lib/utils.ts';
	import type { FasciaStorica } from '#lib/types/domain.ts';

	interface Props {
		oraMs: number;
		ottieniFasce: (giornoSettimana: number) => FasciaStorica[];
	}

	let { oraMs, ottieniFasce }: Props = $props();

	let currentSlot = $derived(italySlot(oraMs));
	let giornoSelezionato = $state(italySlot(Date.now()).day);
	let oraIspezionata = $state<number | null>(null);

	let fasce = $derived(ottieniFasce(giornoSelezionato));
	let fasciaAttiva = $derived(
		oraIspezionata !== null
			? fasce[oraIspezionata]
			: giornoSelezionato === currentSlot.day
				? fasce[currentSlot.hour]
				: null
	);

	function coloreBarra(valore: number): string {
		return LIVELLO_META_MAP[mappaLivello(valore)].colore;
	}
</script>

<Card class="mt-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="trend-title" class="text-xl font-bold">Storico affluenza oraria</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Affluenza media per fascia oraria · Ora italiana
			</p>
		</div>
		{#if fasciaAttiva}
			<div class="rounded-xl border border-line bg-base/80 px-3 py-2 text-right">
				<p class="text-xs text-muted-foreground">
					{GIORNI_SETTIMANA[giornoSelezionato]} · {formatOra(fasciaAttiva.oraInizio)}–{formatOra(
						fasciaAttiva.oraInizio + 1
					)}
				</p>
				<p class="text-sm font-bold text-foreground">
					{#if fasciaAttiva.affluenzaMedia !== null}
						{fasciaAttiva.affluenzaMedia}% · {LIVELLO_META_MAP[
							mappaLivello(fasciaAttiva.affluenzaMedia)
						].label}
					{:else}
						Nessun dato storico
					{/if}
				</p>
			</div>
		{/if}
	</div>

	<div class="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Giorno della settimana">
		{#each GIORNI_SETTIMANA as nome, index (nome)}
			<button
				type="button"
				role="tab"
				aria-selected={giornoSelezionato === index}
				onclick={() => {
					giornoSelezionato = index;
					oraIspezionata = null;
				}}
				class={`min-h-9 rounded-lg border px-3 text-xs font-semibold ${
					giornoSelezionato === index
						? 'border-lime bg-lime text-base'
						: 'border-line bg-base/70 text-muted-foreground hover:border-muted-foreground hover:text-foreground'
				}`}
			>
				<span class="sm:hidden">{GIORNI_BREVI[index]}</span>
				<span class="hidden sm:inline">{nome}</span>
			</button>
		{/each}
	</div>

	<div class="mt-5">
		<div
			class="relative h-40 border-b border-line bg-[repeating-linear-gradient(to_top,transparent_0%,transparent_24.5%,#2b4050_24.5%,#2b4050_25%)] px-1"
		>
			<div class="grid h-full grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-0.5 sm:gap-1">
				{#each fasce as fascia (fascia.oraInizio)}
					{@const isNow =
						giornoSelezionato === currentSlot.day && fascia.oraInizio === currentSlot.hour}
					{@const isSelected = oraIspezionata === fascia.oraInizio}
					<button
						type="button"
						aria-label={`${formatOra(fascia.oraInizio)}–${formatOra(fascia.oraInizio + 1)}: ${
							fascia.affluenzaMedia !== null ? `${fascia.affluenzaMedia}%` : 'Nessun dato'
						}`}
						onmouseenter={() => (oraIspezionata = fascia.oraInizio)}
						onfocus={() => (oraIspezionata = fascia.oraInizio)}
						onclick={() => (oraIspezionata = fascia.oraInizio)}
						class="group flex h-full items-end rounded-t-xs focus-visible:outline-1"
					>
						{#if fascia.affluenzaMedia === null}
							<span class="mb-1 h-0.5 w-full bg-muted-foreground/45"></span>
						{:else}
							<span
								class={`w-full origin-bottom rounded-t-sm motion-safe:animate-[draw-column_.4s_ease-out_backwards] motion-safe:transition-[height,opacity] motion-safe:duration-300 ${
									isSelected || isNow
										? 'ring-1 ring-white/80'
										: 'opacity-85 group-hover:opacity-100'
								}`}
								style={`height: ${Math.max(6, fascia.affluenzaMedia)}%; background-color: ${coloreBarra(
									fascia.affluenzaMedia
								)}; animation-delay: ${fascia.oraInizio * 9}ms`}
							></span>
						{/if}
					</button>
				{/each}
			</div>
		</div>
		<div class="mt-2 grid grid-cols-6 text-xs text-muted-foreground">
			{#each [0, 4, 8, 12, 16, 20] as ora (ora)}
				<span>{formatOra(ora)}</span>
			{/each}
		</div>
	</div>

	<p class="mt-3 text-xs text-muted-foreground">
		Tocca o passa su una barra per il dettaglio orario. Il trattino indica una fascia senza campioni
		storici, non affollamento zero.
	</p>

	<details class="mt-2 rounded-lg">
		<summary class="min-h-10 cursor-pointer py-2 text-sm font-semibold text-lime">
			Consulta tabella completa ({GIORNI_SETTIMANA[giornoSelezionato]})
		</summary>
		<div class="mt-2 max-h-64 overflow-auto">
			<table class="w-full text-left text-sm">
				<caption class="sr-only">
					Affluenza media oraria di {GIORNI_SETTIMANA[giornoSelezionato]}
				</caption>
				<thead>
					<tr class="text-muted-foreground">
						<th scope="col" class="py-2">Fascia oraria</th>
						<th scope="col" class="py-2">Affluenza media</th>
						<th scope="col" class="py-2">Livello</th>
					</tr>
				</thead>
				<tbody>
					{#each fasce as fascia (fascia.oraInizio)}
						<tr class="border-t border-line">
							<th scope="row" class="py-2 font-medium">
								{formatOra(fascia.oraInizio)}–{formatOra(fascia.oraInizio + 1)}
							</th>
							<td class="py-2 text-muted-foreground">
								{fascia.affluenzaMedia !== null ? `${fascia.affluenzaMedia}%` : 'Nessun dato'}
							</td>
							<td class="py-2 text-muted-foreground">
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
