<script lang="ts">
	import CrowdBadge from './CrowdBadge.svelte';
	import CrowdBars from './CrowdBars.svelte';
	import Icon from './Icon.svelte';
	import { formatKm, formatTempoTrascorso } from '#lib/utils.ts';
	import type { Palestra, StatoPalestraLive } from '#lib/types/domain.ts';

	interface Props {
		palestra: Palestra;
		stato: StatoPalestraLive;
		distanzaKm: number | null;
		oraMs: number;
		href: string;
		actionIcon?: 'chevron' | 'plus';
	}

	let { palestra, stato, distanzaKm, oraMs, href, actionIcon = 'chevron' }: Props = $props();
	let imgFailed = $state(false);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<a
	{href}
	class="surface-card group flex min-w-0 flex-col overflow-hidden text-left transition-colors hover:border-lime/65"
>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<div class="relative h-40 overflow-hidden border-b border-line bg-panel">
		{#if palestra.immagineUrl && !imgFailed}
			<img
				src={palestra.immagineUrl}
				alt=""
				loading="lazy"
				onerror={() => (imgFailed = true)}
				class="size-full object-cover object-[center_55%] transition-transform duration-500 motion-safe:group-hover:scale-[1.035]"
			/>
		{:else}
			<div class="grid size-full place-items-center text-muted-foreground">
				<span class="grid justify-items-center gap-1.5 text-xs">
					<Icon name="gym" size={28} />
					Foto non disponibile
				</span>
			</div>
		{/if}
		<div
			class="absolute inset-0 bg-linear-to-b from-[#040b13]/45 via-transparent to-[#091421]/75"
		></div>
		<div class="absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-1.5">
			<CrowdBadge livello={stato.livelloAttuale} indice={stato.indiceAggregato} />
			<span
				class="inline-flex items-center gap-1 rounded-full border border-[#a9dcff]/25 bg-[#09131d]/90 px-2.5 py-1.5 text-xs font-semibold text-foreground"
			>
				<Icon name="pin" size={13} class="text-lime" />
				{distanzaKm === null ? palestra.regione : formatKm(distanzaKm)}
			</span>
		</div>
	</div>

	<div class="flex flex-1 flex-col p-4">
		<div class="flex items-start justify-between gap-2">
			<div class="min-w-0">
				<h3 class="truncate text-lg font-extrabold tracking-[-.035em]">{palestra.nome}</h3>
				<p class="mt-0.5 text-sm text-muted-foreground">
					{palestra.indirizzo}, {palestra.comune}
				</p>
			</div>
			<span
				class="grid size-8 shrink-0 place-items-center rounded-lg border border-lime/20 bg-accent text-lime"
			>
				<Icon name={actionIcon} size={17} />
			</span>
		</div>

		{#if !stato.assenzaDatiRecenti}
			<div class="mt-3.5">
				<CrowdBars indice={stato.indiceAggregato} livello={stato.livelloAttuale} />
			</div>
		{/if}

		<p class="mt-auto flex items-center gap-1.5 pt-3 text-xs text-muted-foreground">
			<Icon name="clock" size={14} class="shrink-0" />
			<span>{formatTempoTrascorso(stato.ultimoAggiornamento, oraMs)}</span>
			{#if stato.segnalazioniValideCount > 0}
				<span class="ml-auto text-muted-foreground/80">
					{stato.segnalazioniValideCount}
					{stato.segnalazioniValideCount === 1 ? 'report' : 'report'}
				</span>
			{/if}
		</p>
	</div>
</a>
