<script lang="ts">
	import { onMount } from 'svelte';
	import heroImage from '#lib/assets/background.webp';
	import Icon from '#lib/components/Icon.svelte';
	import { heroStore } from '#lib/stores/hero.svelte.ts';

	onMount(() => heroStore.init());
</script>

{#if heroStore.hidden}
	<div class="-mt-2.5 mb-1 flex justify-end sm:-mt-4 sm:mb-1.5">
		<button
			type="button"
			onclick={() => heroStore.setHidden(false)}
			aria-label="Mostra banner"
			title="Mostra banner"
			class="relative grid size-6 place-items-center rounded-full border border-border/60 bg-surface/60 text-ink-muted/75 transition-colors after:absolute after:-inset-2 after:content-[''] hover:border-border-strong hover:bg-surface hover:text-ink"
		>
			<Icon name="chevronDown" size={13} />
		</button>
	</div>
{:else}
	<section
		aria-labelledby="home-hero-title"
		class="hero-banner surface-card relative mb-6 overflow-hidden sm:mb-8"
	>
		<img
			src={heroImage}
			alt=""
			aria-hidden="true"
			decoding="async"
			fetchpriority="high"
			class="hero-image pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover object-[78%_26%] select-none"
		/>
		<div aria-hidden="true" class="hero-scrim pointer-events-none absolute inset-0"></div>

		<button
			type="button"
			onclick={() => heroStore.setHidden(true)}
			aria-label="Nascondi banner"
			title="Nascondi banner"
			class="absolute top-2.5 right-2.5 z-20 grid size-7 place-items-center rounded-full border border-border/50 bg-surface/45 text-ink-muted/80 backdrop-blur-sm transition-colors after:absolute after:-inset-2 after:content-[''] hover:border-border-strong hover:bg-surface/85 hover:text-ink"
		>
			<Icon name="chevronUp" size={14} />
		</button>

		<div
			class="relative z-10 flex min-h-56 flex-col justify-center px-5 py-7 sm:min-h-0 sm:px-7 sm:py-6 lg:px-8 lg:py-7"
		>
			<div class="max-w-lg">
				<div
					class="inline-flex items-center gap-2 rounded-full border border-danger-border bg-danger-soft px-3 py-1 text-[11px] font-bold tracking-[0.08em] text-danger-text uppercase"
				>
					<span class="relative flex size-2 shrink-0" aria-hidden="true">
						<span
							class="absolute inline-flex h-full w-full rounded-full bg-danger opacity-70 motion-safe:animate-ping"
						></span>
						<span class="relative inline-flex size-2 rounded-full bg-danger"></span>
					</span>
					Monitoraggio live
				</div>

				<h1
					id="home-hero-title"
					class="mt-4 text-3xl leading-[1.06] font-extrabold tracking-[-0.03em] sm:text-4xl lg:text-[2.75rem]"
				>
					<span class="block text-ink">Allenati al</span>
					<span class="block text-brand-text">momento giusto.</span>
				</h1>

				<p
					class="mt-3 max-w-md text-sm leading-relaxed font-medium text-ink-secondary sm:mt-3.5 sm:text-base"
				>
					Scopri quanto sono affollate le palestre in tutta Italia e scegli quando allenarti.
				</p>
			</div>
		</div>
	</section>
{/if}

<style>
	.hero-banner {
		background-color: var(--hero-surface);
	}

	.hero-image {
		filter: var(--hero-image-filter);
	}

	.hero-scrim {
		background: var(--hero-scrim-mobile);
	}

	@media (min-width: 640px) {
		.hero-image {
			top: auto;
			bottom: 0;
			right: 0;
			width: auto;
			max-width: none;
			height: 122%;
			object-position: right bottom;
			-webkit-mask-image: linear-gradient(
				to right,
				transparent 0%,
				rgb(0 0 0 / 0.25) 14%,
				rgb(0 0 0 / 0.85) 30%,
				#000000 44%
			);
			mask-image: linear-gradient(
				to right,
				transparent 0%,
				rgb(0 0 0 / 0.25) 14%,
				rgb(0 0 0 / 0.85) 30%,
				#000000 44%
			);
		}

		.hero-scrim {
			background: var(--hero-scrim-desktop);
		}
	}
</style>
