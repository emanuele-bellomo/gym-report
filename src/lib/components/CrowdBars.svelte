<script lang="ts">
	import { LIVELLO_META_MAP } from '#lib/domain/constants.ts';
	import type { LivelloAffollamento } from '#lib/types/domain.ts';

	interface Props {
		indice: number | null;
		livello: LivelloAffollamento | null;
	}

	let { indice, livello }: Props = $props();

	const totalSegments = 8;
	let color = $derived(livello ? LIVELLO_META_MAP[livello].colore : '#a8bccb');
	let filled = $derived(
		indice !== null
			? Math.min(totalSegments, Math.max(1, Math.ceil((indice / 100) * totalSegments)))
			: livello
				? LIVELLO_META_MAP[livello].segmenti
				: 0
	);
</script>

<div class="flex gap-1.5" aria-hidden="true">
	{#each Array.from({ length: totalSegments }, (_, i) => i) as i (i)}
		<span class="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
			{#if i < filled}
				<span
					class="block h-full origin-left rounded-full motion-safe:animate-[fill-across_.25s_ease-out_backwards]"
					style={`background-color: ${color}; animation-delay: ${i * 28}ms`}
				></span>
			{/if}
		</span>
	{/each}
</div>
