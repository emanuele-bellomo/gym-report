<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CrowdBadge from '#lib/components/CrowdBadge.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import { isSegnalazioneValida, mappaLivello } from '#lib/domain/affollamento.ts';
	import { MINUTO_MS, TTL_SEGNALAZIONE_MS } from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { formatDateTime } from '#lib/utils.ts';

	let filtro = $state<'tutte' | 'attive' | 'scadute'>('tutte');
	let utente = $derived(appStore.utente);
	let appenaInviata = $derived(page.url.searchParams.get('inviata') === '1');

	let ultimaSegnalazione = $derived(
		appStore.ultimaSegnalazioneId
			? (appStore.segnalazioniPersonali.find((s) => s.id === appStore.ultimaSegnalazioneId) ?? null)
			: null
	);

	let filtrate = $derived(
		appStore.segnalazioniPersonali.filter((s) => {
			if (filtro === 'tutte') return true;
			const attiva = isSegnalazioneValida(s, appStore.oraMs);
			return filtro === 'attive' ? attiva : !attiva;
		})
	);
</script>

<svelte:head>
	<title>Storico personale — Gym Report</title>
</svelte:head>

<div class="mx-auto max-w-3xl">
	<PageHeader
		title="Storico personale"
		subtitle="Tutte le segnalazioni inviate con il tuo account (restano attive per 2 ore)."
		backHref="/profilo"
		backLabel="Torna al profilo"
	/>

	{#if !utente}
		<Card class="p-8 text-center">
			<h2 class="text-xl font-bold">Accedi per vedere il tuo storico</h2>
			<Button href="/accedi?redirect=/profilo/storico" class="mt-4">Accedi</Button>
		</Card>
	{:else}
		{#if appenaInviata && ultimaSegnalazione}
			<Card class="mb-4 flex flex-wrap items-center justify-between gap-3 border-lime/40 p-4">
				<p role="status" class="flex items-center gap-2 text-sm font-bold text-lime">
					<Icon name="check" size={19} class="shrink-0" />
					<span>
						Segnalazione inviata per {ultimaSegnalazione.palestraNome} · +{ultimaSegnalazione.xpOttenuti ??
							10} XP
					</span>
				</p>
				<Button
					variant="secondary"
					size="sm"
					href={`/palestre/${encodeURIComponent(ultimaSegnalazione.palestraId)}`}
				>
					Apri scheda palestra
				</Button>
			</Card>
		{/if}

		<div class="mb-4 flex flex-wrap gap-2">
			{#each [['tutte', 'Tutte'], ['attive', 'Attive'], ['scadute', 'Scadute']] as const as [id, label] (id)}
				<Button
					variant="secondary"
					size="sm"
					aria-pressed={filtro === id}
					class={filtro === id ? 'border-lime text-lime' : ''}
					onclick={() => (filtro = id)}
				>
					{label}
				</Button>
			{/each}
		</div>

		{#if filtrate.length === 0}
			<Card class="grid justify-items-center gap-3 p-8 text-center">
				<span
					class="grid size-12 place-items-center rounded-xl border border-lime/25 bg-accent text-lime"
				>
					<Icon name="history" size={22} />
				</span>
				<h2 class="text-xl font-bold">
					Nessuna segnalazione {filtro === 'attive'
						? 'attiva'
						: filtro === 'scadute'
							? 'scaduta'
							: 'trovata'}
				</h2>
				<p class="text-sm text-muted-foreground">
					Esplora le palestre e invia il tuo primo aggiornamento in tempo reale.
				</p>
				<Button href="/" class="mt-1">
					Esplora palestre
					<Icon name="right" size={17} />
				</Button>
			</Card>
		{:else}
			<div class="grid gap-3">
				{#each filtrate as report (report.id)}
					{@const attiva = isSegnalazioneValida(report, appStore.oraMs)}
					{@const minResidui = Math.max(
						1,
						Math.ceil((TTL_SEGNALAZIONE_MS - (appStore.oraMs - report.timestamp)) / MINUTO_MS)
					)}
					<Card class="p-4 sm:p-5">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div>
								<a
									href={resolve('/palestre/[id]', { id: encodeURIComponent(report.palestraId) })}
									class="text-lg font-bold hover:text-lime"
								>
									{report.palestraNome}
								</a>
								<p class="mt-0.5 text-xs text-muted-foreground">
									{formatDateTime(report.timestamp)}
									{#if report.sorgente === 'gps_simulato'}
										· GPS simulato
									{/if}
								</p>
							</div>
							<CrowdBadge
								livello={mappaLivello(report.affollamento)}
								indice={report.affollamento}
							/>
						</div>

						<p class="mt-3 text-xs font-semibold text-lime">
							{attiva ? `Attiva · scade tra ${minResidui} min` : 'Scaduta'}
							{#if report.xpOttenuti}
								· +{report.xpOttenuti} XP
							{/if}
						</p>

						{#if report.note}
							<p class="mt-2.5 rounded-lg bg-base/70 px-3 py-2 text-sm wrap-break-word">
								{report.note}
							</p>
						{/if}
						{#if report.fotoUrl}
							<img
								src={report.fotoUrl}
								alt="Foto allegata alla segnalazione"
								class="mt-3 h-32 w-full rounded-xl object-cover sm:w-48"
							/>
						{/if}
					</Card>
				{/each}
			</div>
		{/if}
	{/if}
</div>
