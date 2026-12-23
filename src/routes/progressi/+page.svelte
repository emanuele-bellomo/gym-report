<script lang="ts">
	import AnimatedNumber from '#lib/components/AnimatedNumber.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/ui/badge/Badge.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import Progress from '#lib/components/ui/progress/Progress.svelte';
	import { BADGE_DISPONIBILI, XP_BASE, XP_PER_LIVELLO } from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';

	let utente = $derived(appStore.utente);
	let levelXp = $derived(utente ? utente.puntiXP % XP_PER_LIVELLO : 0);
	let trustPercent = $derived(utente ? Math.round(utente.trustScore * 100) : 50);
	let unlockedCount = $derived(
		utente ? BADGE_DISPONIBILI.filter((b) => utente.badgeIds.includes(b.id)).length : 0
	);
</script>

<svelte:head>
	<title>Progressi e Gamification — Gym Report</title>
</svelte:head>

<div class="mx-auto max-w-4xl">
	<PageHeader
		title="I tuoi progressi"
		subtitle="Guadagna XP con segnalazioni complete, mantieni la streak settimanale e fai crescere il tuo Trust Score."
	/>

	{#if !utente}
		<Card class="p-8 text-center">
			<span
				class="mx-auto grid size-12 place-items-center rounded-xl border border-lime/25 bg-accent text-lime"
			>
				<Icon name="level" size={24} />
			</span>
			<h2 class="mt-4 text-xl font-bold">Accedi per vedere i tuoi progressi</h2>
			<p class="mt-2 text-sm text-muted-foreground">
				Con un account puoi accumulare XP, salire di livello, sbloccare badge e migliorare il tuo
				Trust Score.
			</p>
			<div class="mt-5 flex flex-wrap justify-center gap-2.5">
				<Button size="lg" href="/accedi?redirect=/progressi">Accedi o registrati</Button>
				<Button variant="secondary" size="lg" onclick={() => appStore.accediDemo()}>
					Usa profilo demo
				</Button>
			</div>
		</Card>
	{:else}
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
					<Icon name="bolt" size={16} class="shrink-0 text-lime" />
					Punti totali
				</h2>
				<p class="mt-3 text-3xl font-extrabold tracking-tight text-lime">
					<AnimatedNumber value={utente.puntiXP} />
					<span class="text-sm font-bold">XP</span>
				</p>
				<p class="mt-2 text-xs text-muted-foreground">Da +{XP_BASE} a +25 XP a report</p>
			</Card>

			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
					<Icon name="level" size={16} class="shrink-0 text-lime" />
					Livello
				</h2>
				<p class="mt-3 text-3xl font-extrabold tracking-tight">{utente.livello}</p>
				<div class="mt-2.5">
					<Progress
						value={levelXp}
						max={XP_PER_LIVELLO}
						label={`Avanzamento verso il livello ${utente.livello + 1}`}
						valueText={`${levelXp} di ${XP_PER_LIVELLO} XP`}
					/>
				</div>
				<p class="mt-2 text-xs text-muted-foreground">
					{XP_PER_LIVELLO - levelXp} XP al liv. {utente.livello + 1}
				</p>
			</Card>

			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
					<Icon name="shield" size={16} class="shrink-0 text-lime" />
					Trust Score
				</h2>
				<p class="mt-3 text-3xl font-extrabold tracking-tight">
					{utente.trustScore.toLocaleString('it-IT', {
						minimumFractionDigits: 2,
						maximumFractionDigits: 2
					})}
				</p>
				<div class="mt-2.5">
					<Progress
						value={trustPercent}
						max={100}
						label="Indice di affidabilità Trust Score"
						valueText={`${trustPercent}%`}
					/>
				</div>
				<p class="mt-2 text-xs text-muted-foreground">Cresce con segnalazioni accurate</p>
			</Card>

			<Card class="p-4 sm:p-5">
				<h2 class="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
					<Icon name="flame" size={16} class="shrink-0 text-lime" />
					Streak
				</h2>
				<p class="mt-3 text-3xl font-extrabold tracking-tight">
					{utente.streakSettimanale}
					<span class="text-sm font-bold">
						{utente.streakSettimanale === 1 ? 'sett.' : 'sett.'}
					</span>
				</p>
				<p class="mt-2 text-xs text-muted-foreground">
					{utente.segnalazioniSettimana} report questa settimana
				</p>
			</Card>
		</div>

		<section class="mt-7" aria-labelledby="badges-title">
			<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
				<h2 id="badges-title" class="text-2xl font-extrabold tracking-tight">Traguardi e badge</h2>
				<p class="text-sm font-medium text-muted-foreground">
					{unlockedCount} di {BADGE_DISPONIBILI.length} sbloccati
				</p>
			</div>

			<ul class="grid gap-3 sm:grid-cols-2">
				{#each BADGE_DISPONIBILI as badge (badge.id)}
					{@const sbloccato = utente.badgeIds.includes(badge.id)}
					<li class="surface-card grid gap-2.5 p-5">
						<div class="flex items-center justify-between gap-2">
							<span
								class={`grid size-10 place-items-center rounded-xl border ${
									sbloccato
										? 'border-lime/30 bg-accent text-lime'
										: 'border-line bg-base text-muted-foreground'
								}`}
							>
								<Icon name={badge.icona} size={20} />
							</span>
							<Badge variant={sbloccato ? 'lime' : 'outline'}>
								{sbloccato ? 'Sbloccato' : 'Da sbloccare'}
							</Badge>
						</div>
						<div>
							<h3 class="text-[1rem] font-bold text-foreground">{badge.nome}</h3>
							<p class="mt-1 text-sm leading-5 text-muted-foreground">{badge.descrizione}</p>
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
