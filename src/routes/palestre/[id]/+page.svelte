<script lang="ts">
	import { page } from '$app/state';
	import CrowdBadge from '#lib/components/CrowdBadge.svelte';
	import CrowdBars from '#lib/components/CrowdBars.svelte';
	import CrowdTrendChart from '#lib/components/CrowdTrendChart.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/ui/badge/Badge.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import {
		calcolaStatoPalestra,
		isSegnalazioneValida,
		mappaLivello
	} from '#lib/domain/affollamento.ts';
	import {
		CAMPI_MICROCLIMA,
		EMIVITA_MINUTI,
		LIVELLO_META_MAP,
		MICRO_AREE_DEFAULT,
		TTL_SEGNALAZIONE_MINUTI
	} from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type { TipoMicroArea } from '#lib/types/domain.ts';
	import { formatDateTime, formatTempoTrascorso } from '#lib/utils.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let oraMs = $derived(appStore.oraCorrente(data.timestamp));
	let palestra = $derived(data.dettaglio?.palestra ?? null);
	let storicoSegnalazioni = $derived(data.dettaglio?.segnalazioniRecenti ?? []);
	let segnalazioniPerStato = $derived(
		data.dettaglio?.segnalazioniAttive ?? data.dettaglio?.segnalazioniRecenti ?? []
	);
	let stato = $derived(
		palestra ? calcolaStatoPalestra(palestra, segnalazioniPerStato, oraMs) : null
	);
	let storicoFasce = $derived(data.dettaglio?.storico ?? []);
	let preferita = $derived(palestra ? appStore.isPreferita(palestra.id) : false);
	let appenaInviata = $derived(page.url.searchParams.get('inviata') === '1');
	let ricompensa = $derived(
		appenaInviata && palestra && appStore.ultimaRicompensa?.palestraId === palestra.id
			? appStore.ultimaRicompensa
			: null
	);

	const nomeMicroAreaMap = Object.fromEntries(
		MICRO_AREE_DEFAULT.map((m) => [m.tipo, m.nome])
	) as Record<TipoMicroArea, string>;

	let nomeMicroAreaByIdMap = $derived(
		Object.fromEntries((palestra?.microAree ?? []).map((m) => [m.id, m.nome])) as Record<
			string,
			string
		>
	);

	function iconaMicroArea(tipo: TipoMicroArea): IconName {
		if (tipo === 'AREA_CARDIO') return 'pulse';
		if (tipo === 'SALE_CORSI') return 'users';
		if (tipo === 'SPOGLIATOI') return 'locker';
		return 'dumbbell';
	}
</script>

<svelte:head>
	<title>{palestra ? `${palestra.nome} — Gym Report` : 'Palestra non trovata — Gym Report'}</title>
</svelte:head>

{#if !palestra || !stato}
	<div class="mx-auto max-w-xl py-8">
		<Card class="p-6 sm:p-8">
			<h1 class="text-2xl font-bold text-ink">Palestra non trovata</h1>
			<p class="mt-2 text-sm text-ink-muted">
				La struttura richiesta non è presente nel catalogo corrente.
			</p>
			<Button href="/" class="mt-5">Torna alle palestre</Button>
		</Card>
	</div>
{:else}
	<div class="mx-auto max-w-3xl">
		<PageHeader
			title={palestra.nome}
			subtitle={`${palestra.indirizzo}, ${palestra.comune} · ${palestra.regione}`}
			backHref="/"
			backLabel="Torna alle palestre"
		/>

		{#if ricompensa}
			<div
				role="status"
				class="mb-4 rounded-[var(--radius-card)] border border-success-border bg-success-soft p-4 text-success-text sm:p-5"
			>
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div class="flex items-start gap-2.5">
						<Icon name="check" size={19} class="mt-0.5 shrink-0" />
						<div>
							<p class="text-sm font-bold">
								Segnalazione pubblicata · +{ricompensa.xpOttenuti} XP
							</p>
							<p class="mt-1 text-xs leading-5 tabular-nums opacity-90">
								Livello {ricompensa.nuovoLivello} · Trust Score
								{ricompensa.nuovoTrustScore.toLocaleString('it-IT', {
									minimumFractionDigits: 2,
									maximumFractionDigits: 2
								})} / 1,00
								{#if ricompensa.nuoviBadge.length > 0}
									· Nuovo badge: <strong>{ricompensa.nuoviBadge.join(', ')}</strong>
								{/if}
							</p>
						</div>
					</div>
					<div class="flex flex-wrap gap-2">
						<Button variant="secondary" size="sm" href="/profilo/storico">Storico</Button>
						<Button variant="secondary" size="sm" href="/progressi">Progressi</Button>
					</div>
				</div>
			</div>
		{/if}

		<Card class="p-5 sm:p-6">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 class="text-lg font-bold tracking-[-0.015em] text-ink">Affollamento attuale</h2>
					{#if stato.livelloAttuale}
						<p class="mt-0.5 text-sm text-ink-muted">
							{LIVELLO_META_MAP[stato.livelloAttuale].descrizione}
						</p>
					{/if}
				</div>
				<CrowdBadge livello={stato.livelloAttuale} indice={stato.indiceAggregato} />
			</div>

			{#if stato.assenzaDatiRecenti}
				<div
					role="status"
					class="mt-4 flex items-start gap-3 rounded-[var(--radius-control)] border border-warning-border bg-warning-soft p-4 text-sm text-warning-text"
				>
					<Icon name="alert" size={18} class="mt-0.5 shrink-0" />
					<div>
						<p class="font-bold">
							Nessuna segnalazione negli ultimi {TTL_SEGNALAZIONE_MINUTI} minuti
						</p>
						<p class="mt-1 text-xs leading-5 opacity-90">
							Non ci sono report attivi per calcolare l’indice live. Se sei in palestra, invia tu il
							primo aggiornamento.
						</p>
					</div>
				</div>
			{:else}
				<div class="mt-4">
					<CrowdBars indice={stato.indiceAggregato} livello={stato.livelloAttuale} />
				</div>
				<p class="mt-3 text-xs leading-5 text-ink-muted tabular-nums sm:text-sm">
					{formatTempoTrascorso(stato.ultimoAggiornamento, oraMs)} ·
					{stato.segnalazioniValideCount}
					{stato.segnalazioniValideCount === 1 ? 'segnalazione attiva' : 'segnalazioni attive'} · Report
					verificato · Validità {TTL_SEGNALAZIONE_MINUTI} min
				</p>
				<p class="mt-1 text-xs text-ink-muted">
					Media ponderata: i report più recenti (peso dimezzato ogni {EMIVITA_MINUTI} min) e degli utenti
					con Trust Score più alto incidono di più sull’indice live.
				</p>
			{/if}

			<div class="mt-5 flex flex-wrap items-center gap-2.5">
				<Button
					size="lg"
					href={`/segnala/${encodeURIComponent(palestra.id)}`}
					class="w-full sm:w-auto"
				>
					<Icon name="plus" size={17} />
					Invia segnalazione
				</Button>

				<Button
					variant="secondary"
					size="lg"
					aria-pressed={preferita}
					onclick={() => appStore.togglePreferita(palestra.id)}
					class="w-full sm:w-auto"
				>
					<Icon
						name={preferita ? 'starFilled' : 'star'}
						size={17}
						class={preferita ? 'text-brand-text' : ''}
					/>
					{preferita ? 'Salvata nei preferiti' : 'Salva nei preferiti'}
				</Button>

				{#if palestra.sitoUfficiale}
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a
						href={palestra.sitoUfficiale}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-brand-text underline underline-offset-4"
					>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
						Sito ufficiale
						<span class="sr-only">(si apre in una nuova scheda)</span>
						<Icon name="external" size={14} />
					</a>
				{/if}
			</div>
		</Card>

		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			<Card class="p-5 sm:p-6">
				<h2 class="mb-2 text-lg font-bold tracking-[-0.015em] text-ink">Stato delle micro-aree</h2>
				<div class="divide-y divide-border-subtle">
					{#each stato.microAree as item (item.microArea.id)}
						<div class="flex flex-wrap items-center justify-between gap-2 py-3">
							<span class="flex items-center gap-2.5 text-sm font-semibold text-ink">
								<Icon name={iconaMicroArea(item.microArea.tipo)} size={17} class="text-ink-muted" />
								{item.microArea.nome}
							</span>
							<CrowdBadge livello={item.stato} />
						</div>
					{/each}
				</div>
			</Card>

			<Card class="p-5 sm:p-6">
				<h2 class="mb-2 text-lg font-bold tracking-[-0.015em] text-ink">Condizioni ambientali</h2>
				<dl class="divide-y divide-border-subtle">
					{#each CAMPI_MICROCLIMA as campo (campo.key)}
						{@const valore = stato.microclima[campo.key]}
						<div class="flex flex-wrap items-center justify-between gap-2 py-3">
							<dt class="text-sm font-semibold text-ink">{campo.label}</dt>
							<dd class="text-sm text-ink-muted">
								{valore ? campo.opzioni[valore - 1] : 'Nessun dato recente'}
							</dd>
						</div>
					{/each}
				</dl>
			</Card>
		</div>

		<CrowdTrendChart {oraMs} storico={storicoFasce} />

		<Card class="mt-4 p-5 sm:p-6">
			<h2 class="text-lg font-bold tracking-[-0.015em] text-ink">Segnalazioni recenti</h2>
			<p class="mt-0.5 text-sm text-ink-muted">
				Ultimi aggiornamenti inviati dalla community, inclusi quelli meno recenti.
			</p>
			{#if storicoSegnalazioni.length > 0}
				<ul class="mt-3 divide-y divide-border-subtle">
					{#each storicoSegnalazioni as s (s.id)}
						{@const attiva = isSegnalazioneValida(s, oraMs)}
						<li class="py-3.5">
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div>
									<p class="text-sm font-semibold text-ink">{formatDateTime(s.timestamp)}</p>
									<p class="mt-0.5 text-xs text-ink-muted">
										Report verificato ·
										<span class={attiva ? 'font-semibold text-success-text' : ''}>
											{attiva ? 'Attiva nel calcolo' : 'Scaduta (>120 min)'}
										</span>
									</p>
								</div>
								<CrowdBadge livello={mappaLivello(s.affollamento)} indice={s.affollamento} />
							</div>
							{#if s.microAree.length > 0 || s.clima}
								<div class="mt-2 flex flex-wrap gap-1.5">
									{#each s.microAree as ma (ma.microAreaId)}
										<Badge variant="outline">
											{nomeMicroAreaByIdMap[ma.microAreaId] ?? nomeMicroAreaMap[ma.tipo]}: {LIVELLO_META_MAP[
												ma.stato
											].label}
										</Badge>
									{/each}
									{#if s.clima}
										{#each CAMPI_MICROCLIMA as campo (campo.key)}
											{@const val = s.clima[campo.key]}
											{#if val}
												<Badge variant="secondary">
													{campo.label}: {campo.opzioni[val - 1]}
												</Badge>
											{/if}
										{/each}
									{/if}
								</div>
							{/if}
							{#if s.note}
								<p
									class="mt-2 rounded-[var(--radius-control)] bg-surface-subtle px-3 py-2 text-sm wrap-break-word text-ink-secondary"
								>
									{s.note}
								</p>
							{/if}
							{#if s.fotoUrl}
								<img
									src={s.fotoUrl}
									alt="Foto allegata alla segnalazione"
									class="mt-2.5 h-32 w-full rounded-[var(--radius-control)] object-cover sm:w-48"
								/>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-4 text-sm text-ink-muted">
					Non ci sono ancora segnalazioni registrate per questa palestra.
				</p>
			{/if}
		</Card>
	</div>
{/if}
