<script lang="ts">
	import { page } from '$app/state';
	import CrowdBadge from '#lib/components/CrowdBadge.svelte';
	import CrowdBars from '#lib/components/CrowdBars.svelte';
	import CrowdTrendChart from '#lib/components/CrowdTrendChart.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import { isSegnalazioneValida, mappaLivello } from '#lib/domain/affollamento.ts';
	import {
		CAMPI_MICROCLIMA,
		LIVELLO_META_MAP,
		TTL_SEGNALAZIONE_MINUTI
	} from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { formatDateTime, formatTempoTrascorso } from '#lib/utils.ts';

	let palestraId = $derived(decodeURIComponent(page.params.id ?? ''));
	let palestra = $derived(appStore.ottieniPalestra(palestraId));
	let stato = $derived(palestra ? appStore.ottieniStatoLive(palestra) : null);
	let storicoSegnalazioni = $derived(
		palestra ? appStore.ottieniSegnalazioniPalestra(palestra.id) : []
	);
	let imgFailed = $state(false);

	function etichettaSorgente(sorgente: 'sessione' | 'gps_simulato' | 'demo' | undefined) {
		if (sorgente === 'gps_simulato') return 'GPS simulato';
		if (sorgente === 'sessione') return 'Report verificato';
		return 'Dato dimostrativo';
	}
</script>

<svelte:head>
	<title>{palestra ? `${palestra.nome} — Gym Report` : 'Palestra non trovata — Gym Report'}</title>
</svelte:head>

{#if !palestra || !stato}
	<div class="mx-auto max-w-xl py-10 text-center">
		<Card class="p-8">
			<h1 class="text-2xl font-extrabold">Palestra non trovata</h1>
			<p class="mt-2 text-sm text-muted-foreground">
				La struttura richiesta non è presente nel catalogo corrente.
			</p>
			<Button href="/cerca" class="mt-5">Torna alla ricerca</Button>
		</Card>
	</div>
{:else}
	<div class="mx-auto max-w-3xl">
		<PageHeader
			title={palestra.nome}
			subtitle={`${palestra.indirizzo}, ${palestra.comune} · ${palestra.regione}`}
			backHref="/cerca"
			backLabel="Torna alle palestre"
		/>

		<Card class="overflow-hidden">
			{#if palestra.immagineUrl && !imgFailed}
				<img
					src={palestra.immagineUrl}
					alt={`Foto della struttura ${palestra.nome}`}
					onerror={() => (imgFailed = true)}
					class="h-48 w-full object-cover sm:h-60"
				/>
			{/if}

			<div class="p-5 sm:p-6">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 class="text-xl font-bold">Affollamento attuale</h2>
						{#if stato.livelloAttuale}
							<p class="mt-0.5 text-xs text-muted-foreground">
								{LIVELLO_META_MAP[stato.livelloAttuale].descrizione}
							</p>
						{/if}
					</div>
					<CrowdBadge livello={stato.livelloAttuale} indice={stato.indiceAggregato} />
				</div>

				{#if stato.assenzaDatiRecenti}
					<!-- Avviso esplicito RF-12 -->
					<div
						role="status"
						class="mt-4 flex items-start gap-3 rounded-xl border border-[#ffd077]/35 bg-[#292214]/70 p-4 text-sm text-[#ffd077]"
					>
						<Icon name="alert" size={18} class="mt-0.5 shrink-0" />
						<div>
							<p class="font-bold">
								Nessuna segnalazione negli ultimi {TTL_SEGNALAZIONE_MINUTI} minuti
							</p>
							<p class="mt-1 text-xs leading-5 text-[#f0dca8]">
								Non ci sono report attivi per calcolare l’indice live. Se sei in palestra, invia tu
								il primo aggiornamento!
							</p>
						</div>
					</div>
				{:else}
					<div class="mt-4">
						<CrowdBars indice={stato.indiceAggregato} livello={stato.livelloAttuale} />
					</div>
					<p class="mt-3 text-sm text-muted-foreground">
						{formatTempoTrascorso(stato.ultimoAggiornamento, appStore.oraMs)} ·
						{stato.segnalazioniValideCount}
						{stato.segnalazioniValideCount === 1 ? 'segnalazione attiva' : 'segnalazioni attive'} ·
						{etichettaSorgente(stato.sorgenteRecente)} · Validità {TTL_SEGNALAZIONE_MINUTI} min
					</p>
				{/if}

				<div class="mt-5 flex flex-wrap items-center gap-3">
					<Button
						size="lg"
						href={appStore.utente
							? `/segnala/${encodeURIComponent(palestra.id)}`
							: `/accedi?redirect=${encodeURIComponent(`/segnala/${encodeURIComponent(palestra.id)}`)}`}
						class="w-full sm:w-auto"
					>
						<Icon name="plus" size={18} />
						{appStore.utente ? 'Invia segnalazione' : 'Accedi per segnalare'}
					</Button>

					{#if palestra.sitoUfficiale}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={palestra.sitoUfficiale}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-lime underline underline-offset-4"
						>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
							Scheda ufficiale
							<Icon name="right" size={15} />
						</a>
					{/if}
				</div>
			</div>
		</Card>

		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			<Card class="p-5 sm:p-6">
				<h2 class="mb-2 text-xl font-bold">Stato delle micro-aree</h2>
				<div class="divide-y divide-line">
					{#each stato.microAree as item (item.microArea.id)}
						<div class="flex flex-wrap items-center justify-between gap-2 py-3">
							<span class="flex items-center gap-2.5 text-sm font-semibold">
								<Icon
									name={item.microArea.tipo === 'AREA_CARDIO' ? 'pulse' : 'gym'}
									size={18}
									class="text-muted-foreground"
								/>
								{item.microArea.nome}
							</span>
							<CrowdBadge livello={item.stato} />
						</div>
					{/each}
				</div>
			</Card>

			<Card class="p-5 sm:p-6">
				<h2 class="mb-2 text-xl font-bold">Condizioni ambientali</h2>
				<dl class="divide-y divide-line">
					{#each CAMPI_MICROCLIMA as campo (campo.key)}
						{@const valore = stato.microclima[campo.key]}
						<div class="flex flex-wrap items-center justify-between gap-2 py-3">
							<dt class="text-sm font-semibold">{campo.label}</dt>
							<dd class="text-sm text-muted-foreground">
								{valore ? campo.opzioni[valore - 1] : 'Nessun dato recente'}
							</dd>
						</div>
					{/each}
				</dl>
			</Card>
		</div>

		<CrowdTrendChart
			oraMs={appStore.oraMs}
			ottieniFasce={(giorno: number) => appStore.ottieniStorico(palestra.id, giorno)}
		/>

		<Card class="mt-4 p-5 sm:p-6">
			<h2 class="text-xl font-bold">Segnalazioni recenti</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Ultimi aggiornamenti inviati dalla community, inclusi quelli meno recenti.
			</p>
			{#if storicoSegnalazioni.length > 0}
				<ul class="mt-3 divide-y divide-line">
					{#each storicoSegnalazioni as s (s.id)}
						{@const attiva = isSegnalazioneValida(s, appStore.oraMs)}
						<li class="py-3.5">
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div>
									<p class="text-sm font-semibold">{formatDateTime(s.timestamp)}</p>
									<p class="mt-0.5 text-xs text-muted-foreground">
										{etichettaSorgente(s.sorgente)} ·
										<span class={attiva ? 'font-semibold text-lime' : ''}>
											{attiva ? 'Attiva nel calcolo' : 'Scaduta (>120 min)'}
										</span>
									</p>
								</div>
								<CrowdBadge livello={mappaLivello(s.affollamento)} indice={s.affollamento} />
							</div>
							{#if s.note}
								<p class="mt-2 rounded-lg bg-base/70 px-3 py-2 text-sm text-foreground/90">
									{s.note}
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-4 text-sm text-muted-foreground">
					Non ci sono ancora segnalazioni registrate per questa palestra.
				</p>
			{/if}
		</Card>
	</div>
{/if}
