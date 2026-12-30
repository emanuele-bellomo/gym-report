<script lang="ts">
	import GymCatalogSection from '#lib/components/GymCatalogSection.svelte';
	import HomeHeroBanner from '#lib/components/HomeHeroBanner.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import StreamPending from '#lib/components/StreamPending.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Gym Report — Affollamento palestre in tempo reale</title>
</svelte:head>

{#await data.risultati}
	<StreamPending label="Caricamento palestre…" />
{:then risultati}
	<HomeHeroBanner />
	<GymCatalogSection risultatiIniziali={risultati} timestamp={data.timestamp} />
{:catch}
	<Card class="mx-auto my-8 max-w-lg p-6 text-center">
		<span
			class="mx-auto grid size-11 place-items-center rounded-[var(--radius-control)] border border-danger-border bg-danger-soft text-danger-text"
		>
			<Icon name="alert" size={20} />
		</span>
		<h1 class="mt-3 text-lg font-bold text-ink">Impossibile caricare le palestre</h1>
		<p class="mt-1.5 text-sm text-ink-muted">
			Controlla la connessione e riprova tra qualche istante.
		</p>
		<Button class="mt-4" onclick={() => window.location.reload()}>Riprova</Button>
	</Card>
{/await}
