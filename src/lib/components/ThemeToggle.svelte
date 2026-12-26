<script lang="ts">
	import Icon from './Icon.svelte';
	import { themeStore } from '#lib/stores/theme.svelte.ts';

	interface Props {
		class?: string;
	}

	let { class: className = '' }: Props = $props();

	let isDark = $derived(themeStore.resolved === 'dark');
	let label = $derived(isDark ? 'Passa al tema chiaro' : 'Passa al tema scuro');
</script>

<button
	type="button"
	onclick={() => themeStore.toggle()}
	aria-label={label}
	title={label}
	class={`grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-subtle hover:text-ink ${className}`}
>
	<Icon name={isDark ? 'sun' : 'moon'} size={19} />
</button>
