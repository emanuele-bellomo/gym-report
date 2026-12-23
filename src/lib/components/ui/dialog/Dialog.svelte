<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '#lib/utils.ts';

	interface Props {
		open: boolean;
		title: string;
		description?: string;
		onClose: () => void;
		class?: string;
		children?: Snippet;
	}

	let {
		open = $bindable(false),
		title,
		description,
		onClose,
		class: className = '',
		children
	}: Props = $props();

	let dialogEl: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialogEl) return;
		if (open && !dialogEl.open) {
			dialogEl.showModal();
		} else if (!open && dialogEl.open) {
			dialogEl.close();
		}
	});

	function handleCancel(event: Event) {
		event.preventDefault();
		open = false;
		onClose();
	}

	function handleBackdropClick(event: MouseEvent) {
		if (event.target === dialogEl) {
			open = false;
			onClose();
		}
	}
</script>

<dialog
	bind:this={dialogEl}
	aria-labelledby="dialog-title"
	oncancel={handleCancel}
	onclick={handleBackdropClick}
	class={cn(
		'surface-card fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md p-6 text-foreground backdrop:bg-black/75 backdrop:backdrop-blur-xs',
		className
	)}
>
	<h2 id="dialog-title" class="text-xl font-bold tracking-tight">{title}</h2>
	{#if description}
		<p class="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
	{/if}
	<div class="mt-4">
		{@render children?.()}
	</div>
</dialog>
