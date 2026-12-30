<script lang="ts">
	import LoadingScreen from './LoadingScreen.svelte';
	import { loadingStore } from '#lib/stores/loading.svelte.ts';

	interface Props {
		label?: string;
	}

	let { label = 'Caricamento in corso…' }: Props = $props();

	// Frozen at mount so SSR and initial client hydration produce identical DOM without mismatch.
	const renderInline = !loadingStore.hasClientNavigated;

	$effect(() => {
		if (renderInline) return;
		return loadingStore.beginStream(label);
	});
</script>

{#if renderInline}
	<LoadingScreen {label} fullscreen />
{/if}
