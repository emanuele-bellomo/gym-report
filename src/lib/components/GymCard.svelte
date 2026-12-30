<script lang="ts">
	import { resolve } from '$app/paths';
	import CrowdBadge from './CrowdBadge.svelte';
	import CrowdBars from './CrowdBars.svelte';
	import Icon from './Icon.svelte';
	import Button from './ui/button/Button.svelte';
	import { normalizzaStatoLive } from '#lib/domain/affollamento.ts';
	import { LIVELLO_META_MAP } from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { formatKm, formatTempoTrascorso } from '#lib/utils.ts';
	import type { Palestra, StatoPalestraLive } from '#lib/types/domain.ts';

	interface Props {
		palestra: Palestra;
		stato: StatoPalestraLive;
		distanzaKm: number | null;
		oraMs: number;
	}

	let { palestra, stato, distanzaKm, oraMs }: Props = $props();

	let statoLive = $derived(normalizzaStatoLive(stato, oraMs));
	let dettagliHref = $derived(resolve('/palestre/[id]', { id: encodeURIComponent(palestra.id) }));
	let segnalaHref = $derived(resolve('/segnala/[id]', { id: encodeURIComponent(palestra.id) }));
	let preferita = $derived(appStore.isPreferita(palestra.id));
	let vicinaPerSegnalare = $derived(distanzaKm !== null && distanzaKm <= 0.15);
	let livelloMeta = $derived(
		!statoLive.assenzaDatiRecenti && statoLive.livelloAttuale
			? LIVELLO_META_MAP[statoLive.livelloAttuale]
			: null
	);
	let borderColor = $derived(livelloMeta?.bordo ?? 'var(--crowd-none-border)');
	let hoverBorderColor = $derived(livelloMeta?.colore ?? 'var(--border-strong)');
</script>

<article
	style:--card-border={borderColor}
	style:--card-border-hover={hoverBorderColor}
	class={[
		'gym-card surface-card relative flex min-w-0 flex-col p-4 text-left transition-colors',
		statoLive.assenzaDatiRecenti && 'gym-card-stale'
	]}
>
	<div class="flex items-start justify-between gap-2">
		<div class="flex flex-wrap items-center gap-1.5">
			<CrowdBadge livello={statoLive.livelloAttuale} indice={statoLive.indiceAggregato} />
			<span
				class="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary"
			>
				<Icon name="pin" size={12} class="text-ink-muted" />
				{distanzaKm === null ? palestra.regione : formatKm(distanzaKm)}
			</span>
		</div>

		<button
			type="button"
			aria-pressed={preferita}
			aria-label={preferita
				? `Rimuovi ${palestra.nome} dai preferiti`
				: `Salva ${palestra.nome} nei preferiti`}
			title={preferita ? 'Rimuovi dai preferiti' : 'Salva nei preferiti'}
			onclick={() => appStore.togglePreferita(palestra.id)}
			class={`relative z-10 -mt-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] ${
				preferita
					? 'text-brand-text hover:bg-brand-soft'
					: 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
			}`}
		>
			<Icon name={preferita ? 'starFilled' : 'star'} size={18} />
		</button>
	</div>

	<div class="mt-2.5 min-w-0">
		<h2 class="line-clamp-2 text-base font-bold tracking-[-0.015em] text-ink">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a
				href={dettagliHref}
				class="inline-block py-0.5 after:absolute after:inset-0 hover:text-brand-text"
			>
				{palestra.nome}
			</a>
		</h2>
		<p class="mt-0.5 text-sm text-ink-muted">
			{palestra.indirizzo}, {palestra.comune}
		</p>
	</div>

	{#if !statoLive.assenzaDatiRecenti}
		<div class="mt-3.5">
			<CrowdBars indice={statoLive.indiceAggregato} livello={statoLive.livelloAttuale} />
		</div>
		<p class="mt-auto flex items-center gap-1.5 pt-3 text-xs text-ink-muted tabular-nums">
			<Icon name="clock" size={14} class="shrink-0" />
			<span>{formatTempoTrascorso(statoLive.ultimoAggiornamento, oraMs)}</span>
			{#if statoLive.segnalazioniValideCount > 0}
				<span class="ml-auto">
					{statoLive.segnalazioniValideCount}
					{statoLive.segnalazioniValideCount === 1 ? 'segnalazione attiva' : 'segnalazioni attive'}
				</span>
			{/if}
		</p>
	{:else}
		<p class="mt-auto pt-3 text-xs text-ink-muted">
			Nessuna segnalazione negli ultimi 120 min · Sii il primo ad aggiornare
		</p>
	{/if}

	<div class="relative z-10 mt-3.5 flex items-center gap-2 border-t border-border-subtle pt-3">
		<Button variant="secondary" size="sm" href={dettagliHref} class="flex-1">
			Dettagli
			<Icon name="chevron" size={14} />
		</Button>
		<Button
			variant={vicinaPerSegnalare ? 'default' : 'soft'}
			size="sm"
			href={segnalaHref}
			class="flex-1"
		>
			<Icon name="plus" size={14} />
			Segnala
		</Button>
	</div>
</article>

<style>
	.gym-card {
		border-width: 2px;
		border-color: var(--card-border);
	}

	.gym-card:hover {
		border-color: var(--card-border-hover);
	}

	.gym-card-stale {
		border-style: dashed;
		background-color: color-mix(in srgb, var(--bg-surface-subtle) 55%, var(--bg-surface));
	}
</style>
