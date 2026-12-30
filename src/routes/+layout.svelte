<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import './layout.css';
	import Brand from '#lib/components/Brand.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import InstallPrompt from '#lib/components/InstallPrompt.svelte';
	import LoadingScreen from '#lib/components/LoadingScreen.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { pwaStore } from '#lib/stores/pwa.svelte.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { etichettaCaricamentoDaPercorso, loadingStore } from '#lib/stores/loading.svelte.ts';
	import { themeStore } from '#lib/stores/theme.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const navItems: readonly {
		href: string;
		match: (p: string) => boolean;
		icon: IconName;
		label: string;
	}[] = [
		{
			href: resolve('/'),
			match: (p) => p === '/' || p.startsWith('/palestre') || p.startsWith('/segnala'),
			icon: 'compass',
			label: 'Palestre'
		},
		{
			href: resolve('/mappa'),
			match: (p) => p.startsWith('/mappa'),
			icon: 'map',
			label: 'Mappa'
		},
		{
			href: resolve('/progressi'),
			match: (p) => p.startsWith('/progressi'),
			icon: 'level',
			label: 'Progressi'
		},
		{
			href: resolve('/profilo'),
			match: (p) => p.startsWith('/profilo'),
			icon: 'user',
			label: 'Profilo'
		}
	];

	let pathname = $derived(page.url.pathname);
	let isAuthRoute = $derived(pathname.startsWith('/accedi'));
	let utente = $derived(data.utente);
	let desktopNavItems = $derived(
		utente ? navItems.filter((item) => item.label !== 'Profilo') : navItems
	);
	let isProfiloActive = $derived(pathname.startsWith('/profilo'));
	let isBusy = $derived(navigating.to !== null || loadingStore.isStreaming);
	let currentLoadingLabel = $derived(
		loadingStore.activeLabel ?? etichettaCaricamentoDaPercorso(navigating.to?.url.pathname)
	);

	let showLoadingOverlay = $state(false);
	let displayedLoadingLabel = $state('Caricamento in corso…');
	let overlayShown = false;
	let shownAtMs = 0;
	let showTimer: ReturnType<typeof setTimeout> | null = null;
	let hideTimer: ReturnType<typeof setTimeout> | null = null;

	beforeNavigate(() => {
		loadingStore.markClientNavigated();
	});

	$effect(() => {
		appStore.sincronizzaUtente(data.utente);
	});

	$effect(() => {
		if (isBusy) {
			displayedLoadingLabel = currentLoadingLabel;
			if (hideTimer) {
				clearTimeout(hideTimer);
				hideTimer = null;
			}
			if (!overlayShown && !showTimer) {
				showTimer = setTimeout(() => {
					showTimer = null;
					shownAtMs = Date.now();
					overlayShown = true;
					showLoadingOverlay = true;
				}, 140);
			}
			return;
		}

		if (showTimer) {
			clearTimeout(showTimer);
			showTimer = null;
		}
		if (overlayShown && !hideTimer) {
			const remaining = Math.max(0, 480 - (Date.now() - shownAtMs));
			hideTimer = setTimeout(() => {
				hideTimer = null;
				overlayShown = false;
				showLoadingOverlay = false;
			}, remaining);
		}
	});

	onMount(() => {
		const stopClock = appStore.avviaOrologio();
		const stopTheme = themeStore.init();
		const stopPwa = pwaStore.init();
		return () => {
			if (showTimer) clearTimeout(showTimer);
			if (hideTimer) clearTimeout(hideTimer);
			stopClock();
			stopTheme();
			stopPwa();
		};
	});
</script>

<svelte:head>
	<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
	<link rel="icon" type="image/png" sizes="192x192" href="/favicon.png" />
	<link rel="apple-touch-icon" href="/pwa-192.png" />
	<title>Gym Report — Affollamento palestre in tempo reale</title>
</svelte:head>

{#if !isAuthRoute}
	<InstallPrompt />
{/if}

{#if isAuthRoute}
	{@render children()}
{:else}
	<div class="flex min-h-dvh flex-col bg-canvas text-ink">
		<a
			href="#main-content"
			class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[var(--radius-control)] focus:bg-brand focus:px-4 focus:text-sm focus:font-semibold focus:text-brand-fg focus:shadow-lg"
		>
			Salta al contenuto principale
		</a>
		<header class="sticky top-0 z-20 border-b border-border bg-header backdrop-blur-md">
			<div
				class="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
			>
				<a
					href={resolve('/')}
					class="inline-flex min-h-11 items-center rounded-lg"
					aria-label="Gym Report, home"
				>
					<Brand />
				</a>

				<!-- Desktop navigation -->
				<nav aria-label="Navigazione principale" class="hidden items-center gap-1 md:flex">
					{#each desktopNavItems as item (item.href)}
						{@const active = item.match(pathname)}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={item.href}
							aria-current={active ? 'page' : undefined}
							class={`inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3.5 text-sm font-semibold transition-colors ${
								active
									? 'bg-brand-soft text-brand-text'
									: 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
							}`}
						>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
							<Icon name={item.icon} size={17} />
							{item.label}
						</a>
					{/each}
				</nav>

				<div class="flex items-center gap-2">
					<ThemeToggle />

					{#if utente}
						<a
							href={resolve('/profilo')}
							aria-current={isProfiloActive ? 'page' : undefined}
							aria-label={`Profilo di ${utente.username}`}
							class={`hidden min-h-11 items-center gap-2 rounded-[var(--radius-control)] border px-2.5 text-sm font-semibold transition-colors md:inline-flex ${
								isProfiloActive
									? 'border-brand-soft-border bg-brand-soft text-brand-text'
									: 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-subtle'
							}`}
						>
							<span
								aria-hidden="true"
								class="grid size-7 place-items-center rounded-full border border-brand-soft-border bg-brand-soft text-xs font-bold text-brand-text"
							>
								{utente.username.slice(0, 2).toUpperCase()}
							</span>
							<span class="max-w-28 truncate">{utente.username}</span>
						</a>
					{:else}
						<a
							href={resolve('/accedi')}
							class="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] bg-brand px-3.5 text-sm font-semibold text-brand-fg hover:bg-brand-hover"
						>
							<Icon name="user" size={16} />
							Accedi
						</a>
					{/if}
				</div>
			</div>
		</header>

		<main
			id="main-content"
			tabindex="-1"
			class="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 focus:outline-none sm:px-6 sm:pt-7 md:pb-12 lg:px-8"
		>
			{@render children()}
		</main>

		<!-- Mobile bottom navigation -->
		<nav
			aria-label="Navigazione inferiore"
			class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border bg-header px-2 pt-1 pb-[max(.35rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
		>
			{#each navItems as item (item.href)}
				{@const active = item.match(pathname)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-semibold ${
						active ? 'text-brand-text' : 'text-ink-muted'
					}`}
				>
					<Icon name={item.icon} size={19} />
					{item.label}
				</a>
			{/each}
		</nav>
	</div>
{/if}

<div
	role="status"
	aria-live="polite"
	class={`pointer-events-none fixed inset-x-4 z-40 flex justify-center md:inset-x-auto md:right-6 md:justify-end ${
		isAuthRoute ? 'bottom-5 md:top-5 md:bottom-auto' : 'bottom-20 md:top-20 md:bottom-auto'
	}`}
>
	{#if appStore.toast}
		<div
			class="surface-elevated pointer-events-auto flex max-w-md items-center gap-3 px-4 py-2 text-sm font-semibold text-ink"
		>
			<Icon name="check" size={17} class="shrink-0 text-success-text" />
			<span class="py-1">{appStore.toast}</span>
			<button
				type="button"
				onclick={() => appStore.chiudiToast()}
				aria-label="Chiudi notifica"
				class="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
			>
				<Icon name="close" size={16} />
			</button>
		</div>
	{/if}
</div>

{#if showLoadingOverlay}
	<div transition:fade={{ duration: 180 }} class="fixed inset-0 z-50">
		<LoadingScreen label={displayedLoadingLabel} fullscreen />
	</div>
{/if}
