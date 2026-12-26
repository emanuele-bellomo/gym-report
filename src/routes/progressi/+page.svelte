<script lang="ts">
	import AnimatedNumber from '#lib/components/AnimatedNumber.svelte';
	import AuthGate from '#lib/components/AuthGate.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/ui/badge/Badge.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import Progress from '#lib/components/ui/progress/Progress.svelte';
	import { BADGE_DISPONIBILI, XP_BASE, XP_PER_LIVELLO } from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type { Badge as BadgeModel } from '#lib/types/domain.ts';

	let utente = $derived(appStore.utente);
	let totaleSegnalazioni = $derived(appStore.segnalazioniPersonali.length);
	let levelXp = $derived(utente ? utente.puntiXP % XP_PER_LIVELLO : 0);
	let trustPercent = $derived(utente ? Math.round(utente.trustScore * 100) : 50);
	let unlockedCount = $derived(
		utente ? BADGE_DISPONIBILI.filter((b) => utente.badgeIds.includes(b.id)).length : 0
	);
	let regoleAperte = $state(false);

	function progressoBadge(
		badge: BadgeModel
	): { current: number; max: number; label: string } | null {
		if (!utente) return null;
		if (badge.sogliaSegnalazioni !== undefined) {
			const c = Math.min(totaleSegnalazioni, badge.sogliaSegnalazioni);
			return {
				current: c,
				max: badge.sogliaSegnalazioni,
				label: `${c} / ${badge.sogliaSegnalazioni} segnalazione`
			};
		}
		if (badge.sogliaXP !== undefined) {
			const c = Math.min(utente.puntiXP, badge.sogliaXP);
			return { current: c, max: badge.sogliaXP, label: `${c} / ${badge.sogliaXP} XP` };
		}
		if (badge.sogliaStreak !== undefined) {
			const c = Math.min(utente.streakSettimanale, badge.sogliaStreak);
			return {
				current: c,
				max: badge.sogliaStreak,
				label: `${c} / ${badge.sogliaStreak} settimane`
			};
		}
		return null;
	}

	let trustLabel = $derived.by(() => {
		if (!utente) return 'Iniziale';
		if (utente.trustScore >= 0.75) return 'Alta affidabilità';
		if (utente.trustScore >= 0.55) return 'Buona affidabilità';
		if (utente.trustScore >= 0.4) return 'Affidabilità standard';
		return 'In verifica';
	});
</script>

<svelte:head>
	<title>Progressi e Gamification — Gym Report</title>
</svelte:head>

<div class="mx-auto max-w-4xl">
	<PageHeader
		title="I tuoi progressi"
		subtitle="Guadagna XP con segnalazioni complete, mantieni la streak settimanale e fai crescere il tuo Trust Score."
	/>

	{#if !appStore.hydrated}
		<Card class="p-6 text-sm text-ink-muted">Caricamento progressi…</Card>
	{:else if !utente}
		<AuthGate
			title="Accedi per vedere i tuoi progressi"
			description="Con un account puoi accumulare XP, salire di livello, sbloccare badge e monitorare il tuo Trust Score."
			redirectTo="/progressi"
		/>
	{:else}
		{#if utente.puntiXP === 0}
			<Card class="mb-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
				<div>
					<p class="text-sm font-bold text-ink">Inizia a costruire il tuo profilo</p>
					<p class="mt-0.5 text-xs text-ink-muted sm:text-sm">
						Invia la tua prima segnalazione in palestra per guadagnare da +{XP_BASE} a +25 XP e sbloccare
						il primo badge.
					</p>
				</div>
				<Button href="/" size="sm">
					Esplora palestre
					<Icon name="right" size={15} />
				</Button>
			</Card>
		{/if}
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-1.5 text-xs font-semibold text-ink-muted sm:text-sm">
					<Icon name="bolt" size={15} class="shrink-0 text-brand-text" />
					Punti totali
				</h2>
				<p
					class="mt-2.5 text-2xl font-extrabold tracking-tight text-brand-text tabular-nums sm:text-3xl"
				>
					<AnimatedNumber value={utente.puntiXP} />
					<span class="text-sm font-bold">XP</span>
				</p>
				<p class="mt-2 text-xs text-ink-muted">Da +{XP_BASE} a +25 XP a report</p>
			</Card>

			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-1.5 text-xs font-semibold text-ink-muted sm:text-sm">
					<Icon name="level" size={15} class="shrink-0 text-brand-text" />
					Livello
				</h2>
				<p class="mt-2.5 text-2xl font-extrabold tracking-tight text-ink tabular-nums sm:text-3xl">
					{utente.livello}
				</p>
				<div class="mt-2.5">
					<Progress
						value={levelXp}
						max={XP_PER_LIVELLO}
						label={`Avanzamento verso il livello ${utente.livello + 1}`}
						valueText={`${levelXp} di ${XP_PER_LIVELLO} XP`}
					/>
				</div>
				<p class="mt-2 text-xs text-ink-muted tabular-nums">
					{XP_PER_LIVELLO - levelXp} XP al liv. {utente.livello + 1}
				</p>
			</Card>

			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-1.5 text-xs font-semibold text-ink-muted sm:text-sm">
					<Icon name="shield" size={15} class="shrink-0 text-brand-text" />
					Trust Score
				</h2>
				<p class="mt-2.5 text-2xl font-extrabold tracking-tight text-ink tabular-nums sm:text-3xl">
					{utente.trustScore.toLocaleString('it-IT', {
						minimumFractionDigits: 2,
						maximumFractionDigits: 2
					})}
					<span class="text-xs font-semibold text-ink-muted">/ 1,00</span>
				</p>
				<div class="mt-2.5">
					<Progress
						value={trustPercent}
						max={100}
						label="Indice di affidabilità Trust Score"
						valueText={`${trustPercent}%`}
					/>
				</div>
				<p class="mt-2 text-xs text-ink-muted">{trustLabel} · Peso dei tuoi report</p>
			</Card>

			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-1.5 text-xs font-semibold text-ink-muted sm:text-sm">
					<Icon name="flame" size={15} class="shrink-0 text-brand-text" />
					Streak
				</h2>
				<p class="mt-2.5 text-2xl font-extrabold tracking-tight text-ink tabular-nums sm:text-3xl">
					{utente.streakSettimanale}
					<span class="text-sm font-semibold text-ink-secondary">
						{utente.streakSettimanale === 1 ? 'settimana' : 'settimane'}
					</span>
				</p>
				<p class="mt-2 text-xs text-ink-muted tabular-nums">
					{utente.segnalazioniSettimana}
					{utente.segnalazioniSettimana === 1 ? 'segnalazione' : 'segnalazioni'} questa settimana
				</p>
			</Card>
		</div>

		<details bind:open={regoleAperte} class="surface-card mt-4 p-4 sm:p-5">
			<summary
				class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-ink"
			>
				<span class="flex items-center gap-2">
					<Icon name="info" size={17} class="shrink-0 text-brand-text" />
					Come funzionano XP, Trust Score e Streak?
				</span>
				<Icon
					name="chevron"
					size={17}
					class={`shrink-0 text-ink-muted transition-transform ${regoleAperte ? 'rotate-90' : ''}`}
				/>
			</summary>
			<div
				class="mt-3 grid gap-2 border-t border-border-subtle pt-3 text-sm leading-6 text-ink-secondary"
			>
				<p>
					<strong>XP e bonus:</strong> ogni segnalazione verificata assegna {XP_BASE} XP base. Aggiungere
					micro-aree vale +5 XP, condizioni ambientali +5 XP, foto +5 XP (oppure +2 XP per note di almeno
					8 caratteri senza foto), fino a 25 XP (2,5×) per report completo.
				</p>
				<p>
					<strong>Trust Score (0,10 – 1,00):</strong> parte da 0,50 e si aggiorna gradualmente dopo ogni
					invio confrontando la tua stima con la media della community, così un singolo scostamento non
					penalizza chi è costante. Più il punteggio è alto, maggiore è il peso dei tuoi report nel calcolo
					live.
				</p>
				<p>
					<strong>Streak settimanale:</strong> invia almeno 1 segnalazione a settimana per mantenere attiva
					la serie consecutiva e sbloccare il badge dedicato.
				</p>
			</div>
		</details>

		<section class="mt-7" aria-labelledby="badges-title">
			<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
				<h2 id="badges-title" class="text-xl font-bold tracking-[-0.02em] text-ink">
					Traguardi e badge
				</h2>
				<p class="text-sm font-medium text-ink-muted tabular-nums">
					{unlockedCount} di {BADGE_DISPONIBILI.length} sbloccati
				</p>
			</div>

			<ul class="grid gap-3 sm:grid-cols-2">
				{#each BADGE_DISPONIBILI as badge (badge.id)}
					{@const sbloccato = utente.badgeIds.includes(badge.id)}
					{@const prog = progressoBadge(badge)}
					<li class="surface-card grid gap-2.5 p-5">
						<div class="flex items-center justify-between gap-2">
							<span
								class={`grid size-10 place-items-center rounded-[var(--radius-control)] border ${
									sbloccato
										? 'border-brand-soft-border bg-brand-soft text-brand-text'
										: 'border-border-subtle bg-surface-subtle text-ink-muted'
								}`}
							>
								<Icon name={badge.icona} size={19} />
							</span>
							<Badge variant={sbloccato ? 'success' : 'outline'}>
								{sbloccato ? 'Sbloccato' : 'Da sbloccare'}
							</Badge>
						</div>
						<div>
							<h3 class="text-base font-bold text-ink">{badge.nome}</h3>
							<p class="mt-1 text-sm leading-5 text-ink-muted">{badge.descrizione}</p>
						</div>
						{#if !sbloccato && prog}
							<div class="mt-1 grid gap-1.5">
								<Progress
									value={prog.current}
									max={prog.max}
									label={`Avanzamento badge ${badge.nome}`}
									valueText={prog.label}
								/>
								<p class="text-xs font-medium text-ink-muted tabular-nums">{prog.label}</p>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
