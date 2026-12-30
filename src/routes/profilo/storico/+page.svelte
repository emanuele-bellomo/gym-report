<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AuthGate from '#lib/components/AuthGate.svelte';
	import CrowdBadge from '#lib/components/CrowdBadge.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/ui/badge/Badge.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import { isSegnalazioneValida, mappaLivello } from '#lib/domain/affollamento.ts';
	import {
		CAMPI_MICROCLIMA,
		LIVELLO_META_MAP,
		MICRO_AREE_DEFAULT,
		MINUTO_MS,
		TTL_SEGNALAZIONE_MS
	} from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type { TipoMicroArea } from '#lib/types/domain.ts';
	import { formatDateTime } from '#lib/utils.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const nomeMicroAreaMap = Object.fromEntries(
		MICRO_AREE_DEFAULT.map((m) => [m.tipo, m.nome])
	) as Record<TipoMicroArea, string>;

	let oraMs = $derived(appStore.oraCorrente(data.timestamp));
	let filtro = $state<'tutte' | 'attive' | 'scadute'>('tutte');
	let utente = $derived(data.utente);
	let appenaInviata = $derived(page.url.searchParams.get('inviata') === '1');
	let tutte = $derived(data.segnalazioni);
	let attiveCount = $derived(tutte.filter((s) => isSegnalazioneValida(s, oraMs)).length);
	let scaduteCount = $derived(tutte.length - attiveCount);

	let ultimaSegnalazione = $derived(
		appStore.ultimaSegnalazioneId
			? (tutte.find((s) => s.id === appStore.ultimaSegnalazioneId) ?? null)
			: null
	);

	let filtrate = $derived(
		tutte.filter((s) => {
			if (filtro === 'tutte') return true;
			const attiva = isSegnalazioneValida(s, oraMs);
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
		subtitle="Segnalazioni inviate con il tuo account (restano attive per 2 ore; quelle scadute vengono rimosse automaticamente ogni 15 minuti)."
		backHref="/profilo"
		backLabel="Torna al profilo"
	/>

	{#if !utente}
		<AuthGate
			title="Accedi per vedere il tuo storico"
			description="Effettua l’accesso o crea un account per consultare le segnalazioni inviate."
			redirectTo="/profilo/storico"
		/>
	{:else}
		{#if appenaInviata && ultimaSegnalazione}
			<div
				class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-success-border bg-success-soft p-4"
			>
				<div role="status" class="flex items-start gap-2 text-sm text-success-text">
					<Icon name="check" size={18} class="mt-0.5 shrink-0" />
					<div>
						<p class="font-bold">
							Segnalazione inviata per {ultimaSegnalazione.palestraNome} · +{ultimaSegnalazione.xpOttenuti ??
								10} XP
						</p>
						{#if appStore.ultimaRicompensa}
							<p class="mt-0.5 text-xs tabular-nums opacity-90">
								Livello {appStore.ultimaRicompensa.nuovoLivello} · Trust Score
								{appStore.ultimaRicompensa.nuovoTrustScore.toLocaleString('it-IT', {
									minimumFractionDigits: 2,
									maximumFractionDigits: 2
								})} / 1,00
								{#if appStore.ultimaRicompensa.nuoviBadge.length > 0}
									· Nuovo badge: {appStore.ultimaRicompensa.nuoviBadge.join(', ')}
								{/if}
							</p>
						{/if}
					</div>
				</div>
				<Button
					variant="secondary"
					size="sm"
					href={`/palestre/${encodeURIComponent(ultimaSegnalazione.palestraId)}`}
				>
					Apri scheda palestra
				</Button>
			</div>
		{/if}

		<div class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtra segnalazioni">
			{#each [['tutte', 'Tutte', tutte.length], ['attive', 'Attive', attiveCount], ['scadute', 'Scadute', scaduteCount]] as const as [id, label, count] (id)}
				<Button
					variant={filtro === id ? 'default' : 'secondary'}
					size="sm"
					aria-pressed={filtro === id}
					onclick={() => (filtro = id)}
					class="tabular-nums"
				>
					{label} ({count})
				</Button>
			{/each}
		</div>

		{#if filtrate.length === 0}
			<Card class="p-6 sm:p-8">
				<h2 class="text-lg font-bold text-ink">
					Nessuna segnalazione {filtro === 'attive'
						? 'attiva'
						: filtro === 'scadute'
							? 'scaduta'
							: 'trovata'}
				</h2>
				<p class="mt-1.5 text-sm text-ink-muted">
					{#if filtro !== 'tutte' && tutte.length > 0}
						Hai {tutte.length}
						{tutte.length === 1 ? 'segnalazione registrata' : 'segnalazioni registrate'} in totale.
					{:else}
						Esplora le palestre e invia il tuo primo aggiornamento in tempo reale.
					{/if}
				</p>
				<div class="mt-4 flex flex-wrap gap-2">
					{#if filtro !== 'tutte' && tutte.length > 0}
						<Button variant="secondary" onclick={() => (filtro = 'tutte')}>
							Mostra tutte le segnalazioni
						</Button>
					{/if}
					<Button href="/">
						Esplora palestre
						<Icon name="right" size={16} />
					</Button>
				</div>
			</Card>
		{:else}
			<div class="grid gap-3">
				{#each filtrate as report (report.id)}
					{@const attiva = isSegnalazioneValida(report, oraMs)}
					{@const ttlMs = (report.ttlMinuti || TTL_SEGNALAZIONE_MS / MINUTO_MS) * MINUTO_MS}
					{@const minResidui = Math.max(
						1,
						Math.ceil((ttlMs - Math.max(0, oraMs - report.timestamp)) / MINUTO_MS)
					)}
					<Card class="p-4 sm:p-5">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div>
								<a
									href={resolve('/palestre/[id]', { id: encodeURIComponent(report.palestraId) })}
									class="-my-2 inline-flex min-h-11 items-center text-base font-bold text-ink hover:text-brand-text"
								>
									{report.palestraNome}
								</a>
								<p class="mt-1 text-xs text-ink-muted">
									{formatDateTime(report.timestamp)}
								</p>
							</div>
							<CrowdBadge
								livello={mappaLivello(report.affollamento)}
								indice={report.affollamento}
							/>
						</div>

						<p
							class={`mt-2.5 text-xs font-semibold tabular-nums ${
								attiva ? 'text-success-text' : 'text-ink-muted'
							}`}
						>
							{attiva ? `Attiva · scade tra ${minResidui} min` : 'Scaduta'}
							{#if report.xpOttenuti}
								· +{report.xpOttenuti} XP
							{/if}
						</p>

						{#if report.microAree.length > 0 || report.clima}
							<div class="mt-2.5 flex flex-wrap gap-1.5">
								{#each report.microAree as ma (ma.microAreaId)}
									<Badge variant="outline">
										{nomeMicroAreaMap[ma.tipo]}: {LIVELLO_META_MAP[ma.stato].label}
									</Badge>
								{/each}
								{#if report.clima}
									{#each CAMPI_MICROCLIMA as campo (campo.key)}
										{@const val = report.clima[campo.key]}
										{#if val}
											<Badge variant="secondary">
												{campo.label}: {campo.opzioni[val - 1]}
											</Badge>
										{/if}
									{/each}
								{/if}
							</div>
						{/if}

						{#if report.note}
							<p
								class="mt-2.5 rounded-[var(--radius-control)] bg-surface-subtle px-3 py-2 text-sm wrap-break-word text-ink-secondary"
							>
								{report.note}
							</p>
						{/if}
						{#if report.fotoUrl}
							<img
								src={report.fotoUrl}
								alt="Foto allegata alla segnalazione"
								class="mt-3 h-32 w-full rounded-[var(--radius-control)] object-cover sm:w-48"
							/>
						{/if}
					</Card>
				{/each}
			</div>
		{/if}
	{/if}
</div>
