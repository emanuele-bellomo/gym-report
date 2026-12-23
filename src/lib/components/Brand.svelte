<script lang="ts">
	import Icon from './Icon.svelte';

	interface Props {
		compact?: boolean;
	}

	let { compact = false }: Props = $props();
</script>

<span class="flex items-center gap-3">
	<span
		class="grid size-10 shrink-0 place-items-center rounded-[11px] bg-lime text-base shadow-[0_0_20px_#bcff5240]"
	>
		<Icon name="pulse" size={23} />
	</span>
	{#if !compact}
		<span class="text-xl font-black tracking-[-.06em] whitespace-nowrap">
			GYM<span class="text-lime">REPORT</span>
		</span>
	{/if}
</span>
