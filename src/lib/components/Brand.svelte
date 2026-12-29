<script lang="ts">
	import Icon from './Icon.svelte';

	interface Props {
		compact?: boolean;
	}

	let { compact = false }: Props = $props();
</script>

<span class="inline-flex items-center gap-2.5">
	<span
		class="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] bg-brand text-brand-fg"
	>
		<Icon name="pulse" size={20} />
	</span>
	{#if !compact}
		<span class="text-lg font-extrabold tracking-[-0.025em] whitespace-nowrap text-ink">
			Gym <span class="text-brand-text">Report</span>
		</span>
	{/if}
</span>
