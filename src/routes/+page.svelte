<script lang="ts">
	import GymCatalogSection from '#lib/components/GymCatalogSection.svelte';
	import HomeHeroBanner from '#lib/components/HomeHeroBanner.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Gym Report — Affollamento palestre in tempo reale</title>
</svelte:head>

<HomeHeroBanner />
<GymCatalogSection risultatiIniziali={data.risultati} timestamp={data.timestamp} />
