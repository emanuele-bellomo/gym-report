<script lang="ts">
	import { fly } from 'svelte/transition';
	import Icon from '#lib/components/Icon.svelte';
	import { pwaStore } from '#lib/stores/pwa.svelte.ts';

	let platform = $derived(pwaStore.platform);
	let canPromptNatively = $derived(platform === 'native');

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && pwaStore.shouldShow) {
			pwaStore.dismiss();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if pwaStore.shouldShow}
	<div
		role="dialog"
		aria-modal="false"
		aria-labelledby="pwa-install-title"
		aria-describedby="pwa-install-desc"
		transition:fly={{ y: 24, duration: 200 }}
		class="fixed inset-x-3 bottom-20 z-30 mx-auto max-w-md md:inset-x-auto md:right-6 md:bottom-6 md:mx-0 md:w-96"
	>
		<div class="surface-elevated relative p-4 pr-3">
			<button
				type="button"
				onclick={() => pwaStore.dismiss()}
				aria-label="Chiudi suggerimento di installazione"
				class="absolute top-1 right-1 grid size-11 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
			>
				<Icon name="close" size={16} />
			</button>

			<div class="flex items-start gap-3 pr-10">
				<span
					aria-hidden="true"
					class="grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] bg-brand text-brand-fg"
				>
					<Icon name="pulse" size={22} />
				</span>
				<div class="min-w-0">
					<h2 id="pwa-install-title" class="text-base font-bold text-ink">Installa Gym Report</h2>
					<p id="pwa-install-desc" class="mt-1 text-sm leading-relaxed text-ink-secondary">
						{#if platform === 'native'}
							Aggiungila al dispositivo: si apre più veloce, come un'app a schermo intero.
						{:else if platform === 'ios'}
							Tocca <strong>Condividi</strong> nella barra del browser e poi
							<strong>Aggiungi a schermata Home</strong>.
						{:else if platform === 'safari-desktop'}
							Apri <strong>File → Aggiungi al Dock</strong> (o il pulsante
							<strong>Condividi</strong>) per installarla come app.
						{:else if platform === 'firefox-mobile'}
							Apri il menu <strong>⋮</strong> del browser e seleziona <strong>Installa</strong> per aggiungerla
							alla Home.
						{:else if platform === 'firefox-desktop'}
							Gym Report è installabile come app: Firefox desktop non supporta l'installazione
							diretta, ma puoi installarla da <strong>Chrome</strong>, <strong>Edge</strong> o da
							<strong>smartphone</strong>.
						{:else if platform === 'chromium-manual'}
							Clicca l'icona <strong>Installa</strong> nella barra degli indirizzi (o apri il menu del
							browser) per installarla come app.
						{:else}
							Usa il menu del browser per installare Gym Report o aggiungerla alla schermata Home.
						{/if}
					</p>
				</div>
			</div>

			<div class="mt-3 flex flex-col gap-2 sm:flex-row-reverse">
				{#if canPromptNatively}
					<button
						type="button"
						onclick={() => pwaStore.install()}
						class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
					>
						<Icon name="plus" size={16} />
						Installa
					</button>
				{/if}
				<button
					type="button"
					onclick={() => pwaStore.dismiss()}
					class="inline-flex min-h-11 flex-1 items-center justify-center rounded-[var(--radius-control)] border border-border px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle"
				>
					{canPromptNatively ? 'Non ora' : 'Ho capito'}
				</button>
			</div>
		</div>
	</div>
{/if}
