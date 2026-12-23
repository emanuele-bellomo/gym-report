<script lang="ts">
	import GymCatalogSection from '#lib/components/GymCatalogSection.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import { appStore } from '#lib/stores/app.svelte.ts';
</script>

<svelte:head>
	<title>Segnala — Gym Report</title>
</svelte:head>

<PageHeader
	title="Invia una segnalazione"
	subtitle="Scegli la palestra in cui ti trovi per aggiornare l’affollamento in tempo reale e guadagnare XP."
/>

{#if !appStore.utente}
	<Card class="mx-auto max-w-xl p-6 text-center sm:p-8">
		<span
			class="mx-auto grid size-12 place-items-center rounded-xl border border-lime/25 bg-accent text-lime"
		>
			<Icon name="gps" size={24} />
		</span>
		<h2 class="mt-4 text-xl font-bold">Accedi per inviare un report</h2>
		<p class="mt-2 text-sm leading-6 text-muted-foreground">
			La consultazione delle palestre è libera per tutti, mentre l’invio di segnalazioni
			geolocalizzate richiede un account per calcolare Trust Score, XP e streak settimanali.
		</p>
		<div class="mt-5 flex flex-wrap justify-center gap-2.5">
			<Button size="lg" href="/accedi?redirect=/segnala">
				Accedi o registrati
				<Icon name="right" size={18} />
			</Button>
			<Button variant="secondary" size="lg" onclick={() => appStore.accediDemo()}>
				<Icon name="bolt" size={17} class="text-lime" />
				Usa profilo demo
			</Button>
		</div>
	</Card>
{:else}
	<GymCatalogSection mode="pick-report" compactHeader />
{/if}
