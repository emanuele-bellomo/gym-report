<script lang="ts">
	import Icon from './Icon.svelte';

	interface Props {
		title: string;
		subtitle?: string;
		backHref?: string;
		backLabel?: string;
	}

	let { title, subtitle, backHref, backLabel = 'Indietro' }: Props = $props();
</script>

<div class="mb-6">
	{#if backHref}
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			href={backHref}
			class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
		>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
			<Icon name="back" size={16} />
			{backLabel}
		</a>
	{/if}
	<h1 class="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">{title}</h1>
	{#if subtitle}
		<p class="mt-1.5 max-w-[68ch] text-sm leading-6 text-ink-muted">{subtitle}</p>
	{/if}
</div>
