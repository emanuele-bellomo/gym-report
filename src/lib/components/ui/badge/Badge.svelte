<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.ts';

	type Variant =
		'default' | 'brand' | 'secondary' | 'outline' | 'destructive' | 'success' | 'warning';

	interface Props extends HTMLAttributes<HTMLSpanElement> {
		variant?: Variant;
		class?: string;
		children?: Snippet;
	}

	let { variant = 'default', class: className = '', children, ...rest }: Props = $props();

	const variants: Record<Variant, string> = {
		default: 'border-border bg-surface-subtle text-ink',
		brand: 'border-brand-soft-border bg-brand-soft text-brand-text',
		secondary: 'border-border bg-surface text-ink-secondary',
		outline: 'border-border bg-transparent text-ink-muted',
		destructive: 'border-danger-border bg-danger-soft text-danger-text',
		success: 'border-success-border bg-success-soft text-success-text',
		warning: 'border-warning-border bg-warning-soft text-warning-text'
	};
</script>

<span
	class={cn(
		'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
		variants[variant],
		className
	)}
	{...rest}
>
	{@render children?.()}
</span>
