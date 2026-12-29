<script lang="ts">
	import { cn } from '#lib/utils.ts';

	interface Props {
		value: number;
		max?: number;
		label: string;
		valueText?: string;
		class?: string;
		barClass?: string;
	}

	let {
		value,
		max = 100,
		label,
		valueText,
		class: className = '',
		barClass = ''
	}: Props = $props();

	let percentage = $derived(max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0);
</script>

<div
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={max}
	aria-valuenow={value}
	aria-valuetext={valueText}
	class={cn('h-2 w-full overflow-hidden rounded-full bg-surface-subtle', className)}
>
	<div
		class={cn(
			'h-full origin-left rounded-full bg-brand motion-safe:transition-[width] motion-safe:duration-300',
			barClass
		)}
		style={`width: ${percentage}%`}
	></div>
</div>
