<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.ts';

	type Variant = 'default' | 'soft' | 'secondary' | 'outline' | 'ghost' | 'destructive';
	type Size = 'default' | 'sm' | 'lg' | 'icon';

	interface BaseProps {
		variant?: Variant;
		size?: Size;
		class?: string;
		children?: Snippet;
	}

	type Props =
		| (BaseProps & HTMLButtonAttributes & { href?: undefined })
		| (BaseProps & HTMLAnchorAttributes & { href: string });

	let {
		variant = 'default',
		size = 'default',
		class: className = '',
		href,
		children,
		...rest
	}: Props = $props();

	const variantClasses: Record<Variant, string> = {
		default:
			'bg-brand text-brand-fg font-semibold hover:bg-brand-hover disabled:bg-surface-subtle disabled:text-ink-muted',
		soft: 'border border-brand-soft-border bg-brand-soft text-brand-text font-semibold hover:border-brand-text/60 hover:bg-brand/25 disabled:opacity-50',
		secondary:
			'border border-border bg-surface text-ink font-semibold hover:border-border-strong hover:bg-surface-subtle disabled:opacity-50',
		outline:
			'border border-border bg-transparent text-ink-secondary font-semibold hover:border-border-strong hover:bg-surface-subtle hover:text-ink disabled:opacity-50',
		ghost:
			'bg-transparent text-ink-secondary font-semibold hover:bg-surface-subtle hover:text-ink disabled:opacity-50',
		destructive:
			'bg-danger text-danger-fg font-semibold hover:bg-danger-hover disabled:bg-surface-subtle disabled:text-ink-muted'
	};

	const sizeClasses: Record<Size, string> = {
		default: 'min-h-11 px-4 py-2.5 text-sm rounded-[var(--radius-control)]',
		sm: 'min-h-11 sm:min-h-9 px-3.5 py-2 sm:py-1.5 text-xs rounded-[var(--radius-control)]',
		lg: 'min-h-12 px-5 py-3 text-sm rounded-[var(--radius-control)]',
		icon: 'size-11 rounded-[var(--radius-control)]'
	};

	let classes = $derived(
		cn(
			'inline-flex items-center justify-center gap-2 whitespace-normal text-center leading-snug transition-colors disabled:cursor-not-allowed',
			variantClasses[variant],
			sizeClasses[size],
			className
		)
	);
</script>

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a {href} class={classes} {...rest as HTMLAnchorAttributes}>
		{@render children?.()}
	</a>
{:else}
	<button
		type={(rest as HTMLButtonAttributes).type ?? 'button'}
		class={classes}
		{...rest as HTMLButtonAttributes}
	>
		{@render children?.()}
	</button>
{/if}
