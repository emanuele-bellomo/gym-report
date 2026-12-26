<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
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

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const descId = `${uid}-desc`;

	let dialogEl: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialogEl) return;
		if (open && !dialogEl.open) {
			dialogEl.showModal();
		} else if (!open && dialogEl.open) {
			dialogEl.close();
		}
	});

	function closeDialog() {
		open = false;
		onClose();
	}

	function handleCancel(event: Event) {
		event.preventDefault();
		closeDialog();
	}

	function handleBackdropClick(event: MouseEvent) {
		if (event.target === dialogEl) {
			closeDialog();
		}
	}
</script>

<dialog
	bind:this={dialogEl}
	aria-labelledby={open ? titleId : undefined}
	aria-describedby={open && description ? descId : undefined}
	oncancel={handleCancel}
	onclick={handleBackdropClick}
	class={cn(
		'surface-elevated fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md p-6 text-ink backdrop:bg-[var(--bg-overlay)] backdrop:backdrop-blur-xs',
		className
	)}
>
	{#if open}
		<div class="flex items-start justify-between gap-3">
			<h2 id={titleId} class="text-lg font-bold tracking-[-0.02em] text-ink">{title}</h2>
			<button
				type="button"
				onclick={closeDialog}
				aria-label="Chiudi finestra"
				class="-mt-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-subtle hover:text-ink"
			>
				<Icon name="close" size={18} />
			</button>
		</div>
		{#if description}
			<p id={descId} class="mt-2 text-sm leading-6 text-ink-muted">{description}</p>
		{/if}
		<div class="mt-4">
			{@render children?.()}
		</div>
	{/if}
</dialog>
