<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import './layout.css';
	import AnimatedNumber from '#lib/components/AnimatedNumber.svelte';
	import Brand from '#lib/components/Brand.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const navItems: readonly {
		href: string;
		match: (p: string) => boolean;
		icon: IconName;
		label: string;
	}[] = [
		{ href: resolve('/'), match: (p) => p === '/', icon: 'compass', label: 'Home' },
		{
			href: resolve('/cerca'),
			match: (p) => p.startsWith('/cerca') || p.startsWith('/palestre'),
			icon: 'search',
			label: 'Cerca'
		},
		{
			href: resolve('/segnala'),
			match: (p) => p.startsWith('/segnala'),
			icon: 'plus',
			label: 'Segnala'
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
	let utente = $derived(appStore.utente);

	onMount(() => appStore.avviaOrologio());
</script>

<svelte:head>
	<link rel="icon" href="/favicon.png" />
	<title>Gym Report — Affollamento palestre in tempo reale</title>
</svelte:head>

{#if isAuthRoute}
	{@render children()}
{:else}
	<div
		class="min-h-dvh bg-[radial-gradient(ellipse_at_top_right,#163442_0%,#0d1c2b_28rem,transparent_65rem),linear-gradient(150deg,#070c14,#0a1723_65%,#10262d)]"
	>
		<!-- Sidebar desktop -->
		<aside
			class="fixed inset-y-0 left-0 z-20 hidden w-[236px] flex-col border-r border-line bg-sidebar/90 px-5 pt-7 pb-6 backdrop-blur-xl lg:flex xl:w-[248px]"
		>
			<a
				href={resolve('/')}
				class="ml-2 flex min-h-11 items-center self-start"
				aria-label="Gym Report, home"
			>
				<Brand />
			</a>

			<p class="mt-11 mb-3 ml-3 text-xs font-bold tracking-[.16em] text-muted-foreground">MENU</p>
			<nav aria-label="Menu principale" class="grid gap-1.5">
				{#each navItems as item (item.href)}
					{@const active = item.match(pathname)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a
						href={item.href}
						aria-current={active ? 'page' : undefined}
						class={`flex min-h-12 items-center gap-3 rounded-xl border px-3 text-sm font-semibold transition-colors ${
							active
								? 'border-lime/25 bg-accent text-lime'
								: 'border-transparent text-muted-foreground hover:bg-panel hover:text-foreground'
						}`}
					>
						<Icon name={item.icon} />
						{item.label}
						{#if active}
							<span class="ml-auto size-1.5 rounded-full bg-lime shadow-[0_0_10px_#bcff5290]"
							></span>
						{/if}
					</a>
				{/each}
			</nav>

			<div class="mt-auto">
				<a
					href={utente ? resolve('/progressi') : resolve('/accedi')}
					class="surface-card flex min-h-16 w-full items-center gap-3 px-3 text-left transition-colors hover:border-muted-foreground"
				>
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg border border-lime/20 bg-accent text-lime"
					>
						<Icon name={utente ? 'bolt' : 'user'} size={18} />
					</span>
					<span class="min-w-0 grow">
						<span class="block truncate text-sm font-bold">
							{utente ? `Livello ${utente.livello}` : 'Accedi'}
						</span>
						<span class="block text-xs text-muted-foreground">
							{#if utente}
								<AnimatedNumber value={utente.puntiXP} /> XP · Trust {utente.trustScore.toLocaleString(
									'it-IT',
									{ maximumFractionDigits: 2 }
								)}
							{:else}
								Area personale e report
							{/if}
						</span>
					</span>
					<Icon name="chevron" size={16} class="shrink-0 text-muted-foreground" />
				</a>
				<p class="mt-4 ml-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
					<span class="size-1.5 rounded-full bg-lime"></span>
					Modalità demo
				</p>
			</div>
		</aside>

		<div class="lg:ml-[236px] xl:ml-[248px]">
			<header class="sticky top-0 z-10 border-b border-line bg-sidebar/70 backdrop-blur-xl">
				<div
					class="mx-auto flex min-h-[68px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8 xl:px-10"
				>
					<a
						href={resolve('/')}
						class="flex min-h-11 items-center lg:hidden"
						aria-label="Gym Report, home"
					>
						<Brand />
					</a>
					<div
						class="hidden items-center gap-2 text-sm font-semibold text-muted-foreground lg:flex"
					>
						<Icon name="pin" size={18} class="text-lime" />
						Italia
					</div>

					<div class="flex items-center gap-3">
						{#if utente}
							<span class="hidden text-sm font-medium text-muted-foreground sm:inline">
								Ciao, <strong class="text-foreground">{utente.username}</strong>
							</span>
						{:else}
							<a
								href={resolve('/accedi')}
								class="hidden rounded-lg px-3 py-1.5 text-sm font-semibold text-lime hover:underline sm:inline-flex"
							>
								Accedi
							</a>
						{/if}
						<a
							href={utente ? resolve('/profilo') : resolve('/accedi')}
							aria-label={utente ? 'Apri profilo' : 'Accedi al profilo'}
							class="grid size-11 place-items-center rounded-full border border-lime/25 bg-accent text-sm font-bold text-lime hover:border-lime"
						>
							{#if utente}
								{utente.username.slice(0, 2).toUpperCase()}
							{:else}
								<Icon name="user" size={19} />
							{/if}
						</a>
					</div>
				</div>
			</header>

			<main
				class="mx-auto max-w-[1440px] px-4 pt-5 pb-28 outline-none motion-safe:animate-[page-enter_.22s_ease-out] sm:px-8 sm:pt-7 lg:pb-12 xl:px-10"
			>
				{@render children()}
			</main>
		</div>

		<!-- Bottom navigation mobile -->
		<nav
			aria-label="Navigazione inferiore"
			class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-sidebar/95 px-1 pt-1 pb-[max(.3rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
		>
			{#each navItems as item (item.href)}
				{@const active = item.match(pathname)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
						active ? 'text-lime' : 'text-muted-foreground'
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
	class={`pointer-events-none fixed inset-x-4 z-40 flex justify-center ${
		isAuthRoute ? 'bottom-5' : 'bottom-20 lg:bottom-5'
	}`}
>
	{#if appStore.toast}
		<span
			class="rounded-xl border border-lime/30 bg-[#192b24]/95 px-4 py-3 text-sm font-bold text-lime shadow-lg backdrop-blur-md"
		>
			{appStore.toast}
		</span>
	{/if}
</div>
