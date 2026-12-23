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
			class="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
		>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
			<Icon name="back" size={17} />
			{backLabel}
		</a>
	{/if}
	<h1 class="text-3xl font-extrabold tracking-[-.05em] sm:text-4xl">{title}</h1>
	{#if subtitle}
		<p class="mt-2 text-sm leading-6 text-muted-foreground">{subtitle}</p>
	{/if}
</div>
