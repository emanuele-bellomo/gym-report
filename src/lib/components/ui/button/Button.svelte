<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.ts';

	type Variant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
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
			'bg-lime text-base font-bold shadow-[0_4px_20px_#bcff5228] hover:bg-[#d0ff83] disabled:bg-line disabled:text-muted-foreground disabled:shadow-none',
		secondary:
			'border border-line bg-panel/80 text-foreground font-semibold hover:border-muted-foreground disabled:opacity-50',
		outline:
			'border border-line bg-transparent text-muted-foreground font-semibold hover:border-muted-foreground hover:text-foreground disabled:opacity-50',
		ghost:
			'bg-transparent text-muted-foreground font-semibold hover:bg-panel hover:text-foreground',
		destructive:
			'bg-destructive text-destructive-foreground font-bold hover:bg-[#ffa89f] disabled:bg-line disabled:text-muted-foreground'
	};

	const sizeClasses: Record<Size, string> = {
		default: 'min-h-11 px-4 py-2.5 text-sm rounded-xl',
		sm: 'min-h-9 px-3 py-1.5 text-xs rounded-lg',
		lg: 'min-h-12 px-5 py-3 text-sm rounded-xl',
		icon: 'size-11 rounded-xl'
	};

	let classes = $derived(
		cn(
			'inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:cursor-not-allowed',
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
