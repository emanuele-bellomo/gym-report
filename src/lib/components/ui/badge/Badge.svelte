<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.ts';

	type Variant = 'default' | 'lime' | 'secondary' | 'outline' | 'destructive';

	interface Props extends HTMLAttributes<HTMLSpanElement> {
		variant?: Variant;
		class?: string;
		children?: Snippet;
	}

	let { variant = 'default', class: className = '', children, ...rest }: Props = $props();

	const variants: Record<Variant, string> = {
		default: 'border-line bg-panel text-foreground',
		lime: 'border-lime/35 bg-[#18291f] text-lime',
		secondary: 'border-[#a9dcff]/25 bg-[#09131d] text-foreground',
		outline: 'border-line bg-transparent text-muted-foreground',
		destructive: 'border-destructive/40 bg-[#2a1518] text-destructive'
	};
</script>

<span
	class={cn(
		'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold',
		variants[variant],
		className
	)}
	{...rest}
>
	{@render children?.()}
</span>
