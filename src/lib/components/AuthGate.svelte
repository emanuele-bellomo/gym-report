<script lang="ts">
	import Button from './ui/button/Button.svelte';
	import Card from './ui/card/Card.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		title: string;
		description: string;
		redirectTo: string;
	}

	let { title, description, redirectTo }: Props = $props();
</script>

<Card class="mx-auto max-w-xl p-6 sm:p-8">
	<h2 class="text-xl font-bold tracking-[-0.02em] text-ink">{title}</h2>
	<p class="mt-2 text-sm leading-6 text-ink-muted">{description}</p>
	<div class="mt-5 flex flex-wrap gap-2.5">
		<Button size="lg" href={`/accedi?redirect=${encodeURIComponent(redirectTo)}`}>
			Accedi o registrati
			<Icon name="right" size={16} />
		</Button>
	</div>
</Card>
