<script lang="ts">
	import GymCatalogSection from '#lib/components/GymCatalogSection.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
</script>

<svelte:head>
	<title>Cerca palestre — Gym Report</title>
</svelte:head>

<PageHeader
	title="Cerca palestre"
	subtitle="Filtra per nome, indirizzo o geolocalizzazione. La consultazione è sempre aperta anche senza account."
/>

<GymCatalogSection compactHeader />
