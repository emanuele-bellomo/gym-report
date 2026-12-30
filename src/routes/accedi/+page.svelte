<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import loginImage from '#lib/assets/login.webp';
	import loginMobileImage from '#lib/assets/login_mobile.webp';
	import { authClient, traduciErroreAuth } from '#lib/auth-client.ts';
	import Brand from '#lib/components/Brand.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let isRegister = $state(false);
	let username = $state('');
	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let usernameError = $state('');
	let emailError = $state('');
	let passwordError = $state('');
	let error = $state('');
	let busy = $state(false);

	let usernameInput: HTMLInputElement | undefined = $state();
	let emailInput: HTMLInputElement | undefined = $state();
	let passwordInput: HTMLInputElement | undefined = $state();

	let utente = $derived(data.utente);

	let redirectTo = $derived.by(() => {
		const target = page.url.searchParams.get('redirect');
		return target && target.startsWith('/') && !target.startsWith('//') ? target : '/';
	});

	let guestHref = $derived(
		redirectTo.startsWith('/segnala/') ? redirectTo.replace('/segnala/', '/palestre/') : '/'
	);

	function validateFields(): boolean {
		usernameError = '';
		emailError = '';
		passwordError = '';
		error = '';

		let firstInvalid: HTMLInputElement | undefined;

		if (isRegister) {
			const u = username.trim();
			if (!u) {
				usernameError = 'Inserisci uno username.';
				firstInvalid ??= usernameInput;
			} else if (!/^[\p{L}\p{N}_.-]{3,30}$/u.test(u)) {
				usernameError = 'Usa 3–30 caratteri (lettere, numeri, . _ -).';
				firstInvalid ??= usernameInput;
			}
		}

		const e = email.trim();
		if (!e) {
			emailError = 'Inserisci il tuo indirizzo email.';
			firstInvalid ??= emailInput;
		} else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
			emailError = 'Inserisci un indirizzo email valido (es. nome@esempio.it).';
			firstInvalid ??= emailInput;
		}

		if (!password) {
			passwordError = 'Inserisci la password.';
			firstInvalid ??= passwordInput;
		} else if (isRegister && password.length < 6) {
			passwordError = 'La password deve contenere almeno 6 caratteri.';
			firstInvalid ??= passwordInput;
		}

		if (firstInvalid) {
			firstInvalid.focus();
			return false;
		}
		return true;
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!validateFields()) return;
		busy = true;
		error = '';

		try {
			const emailNorm = email.trim().toLowerCase();
			if (isRegister) {
				const usernameNorm = username.trim();
				const res = await authClient.signUp.email({
					email: emailNorm,
					password,
					name: usernameNorm
				});
				if (res.error) {
					error = traduciErroreAuth(res.error, 'Impossibile completare la registrazione.');
					return;
				}
				await invalidateAll();
				appStore.mostraToast('Account creato · 0 XP · Trust Score 0,50');
			} else {
				const res = await authClient.signIn.email({
					email: emailNorm,
					password
				});
				if (res.error) {
					error = traduciErroreAuth(res.error, 'Credenziali non valide.');
					return;
				}
				await invalidateAll();
				const nome = res.data?.user?.name;
				appStore.mostraToast(nome ? `Bentornato, ${nome}.` : 'Accesso effettuato.');
			}

			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(redirectTo);
		} catch {
			error = 'Errore di connessione. Riprova tra qualche istante.';
		} finally {
			busy = false;
		}
	}

	async function handleSignOut() {
		busy = true;
		error = '';
		try {
			const res = await authClient.signOut();
			if (res.error) {
				error = traduciErroreAuth(res.error, 'Impossibile effettuare la disconnessione.');
				return;
			}
			appStore.pulisciSessioneLocale();
			await invalidateAll();
			appStore.mostraToast('Disconnessione effettuata.');
		} catch {
			error = 'Errore di connessione durante la disconnessione.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{isRegister ? 'Crea un account' : 'Accedi'} — Gym Report</title>
</svelte:head>

<div
	class="flex min-h-dvh items-center justify-center bg-canvas px-4 py-6 text-ink sm:px-6 sm:py-8"
>
	<main
		class="surface-card grid w-full max-w-[440px] overflow-hidden md:min-h-[540px] md:max-w-[900px] md:grid-cols-[minmax(0,440px)_1fr]"
	>
		<div
			aria-hidden="true"
			class="relative aspect-video max-h-52 w-full overflow-hidden border-b border-border-subtle bg-surface-subtle md:hidden"
		>
			<img
				src={loginMobileImage}
				alt=""
				decoding="async"
				fetchpriority="high"
				class="h-full w-full object-cover object-[50%_35%] select-none"
			/>
			<div
				class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent"
			></div>
		</div>
		<section aria-labelledby="auth-title" class="flex flex-col justify-center p-5 sm:p-8">
			<div class="mb-6 flex items-center justify-between gap-3">
				<a
					href={resolve('/')}
					class="inline-flex min-h-11 items-center rounded-lg"
					aria-label="Gym Report, torna alla home"
				>
					<Brand />
				</a>
				<ThemeToggle />
			</div>

			{#if utente}
				<h1 id="auth-title" class="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">
					Accesso già attivo
				</h1>
				<p class="mt-2 mb-5 text-sm leading-6 text-ink-muted">
					Hai già effettuato l’accesso come <strong class="text-ink">@{utente.username}</strong>.
				</p>
				{#if error}
					<p
						role="alert"
						class="mb-4 rounded-(--radius-control) border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger-text"
					>
						{error}
					</p>
				{/if}
				<div class="grid gap-2.5">
					<Button size="lg" href={redirectTo} class="w-full">
						Continua
						<Icon name="right" size={17} />
					</Button>
					<Button
						variant="secondary"
						size="lg"
						disabled={busy}
						class="w-full"
						onclick={handleSignOut}
					>
						<Icon name="logout" size={16} />
						{busy ? 'Disconnessione…' : 'Cambia account'}
					</Button>
				</div>
			{:else}
				<h1 id="auth-title" class="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">
					{isRegister ? 'Crea un account' : 'Accedi a Gym Report'}
				</h1>
				<p class="mt-1.5 mb-5 text-sm leading-6 text-ink-muted">
					{isRegister
						? 'Registrati per inviare report verificati, accumulare XP e far crescere il tuo Trust Score.'
						: 'Accedi per inviare segnalazioni in palestra, salvare i progressi e sbloccare badge.'}
				</p>

				<form class="grid gap-3.5" onsubmit={handleSubmit} novalidate>
					{#if isRegister}
						<div class="grid gap-1.5">
							<label for="auth-username" class="text-sm font-semibold text-ink">Username</label>
							<input
								id="auth-username"
								bind:this={usernameInput}
								bind:value={username}
								name="username"
								maxlength={30}
								autocomplete="username"
								placeholder="es. AtletaBari"
								aria-invalid={Boolean(usernameError)}
								aria-describedby={usernameError ? 'username-error' : 'username-hint'}
								oninput={() => (usernameError = '')}
								class={`min-h-11 w-full rounded-[var(--radius-control)] border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand ${
									usernameError ? 'border-danger' : 'border-border'
								}`}
							/>
							{#if usernameError}
								<p id="username-error" role="alert" class="text-xs font-semibold text-danger-text">
									{usernameError}
								</p>
							{:else}
								<p id="username-hint" class="text-xs text-ink-muted">
									3–30 caratteri (lettere, numeri, . _ -).
								</p>
							{/if}
						</div>
					{/if}

					<div class="grid gap-1.5">
						<label for="auth-email" class="text-sm font-semibold text-ink">Email</label>
						<input
							id="auth-email"
							bind:this={emailInput}
							bind:value={email}
							name="email"
							type="email"
							maxlength={100}
							autocomplete="email"
							placeholder="nome@esempio.it"
							aria-invalid={Boolean(emailError)}
							aria-describedby={emailError ? 'email-error' : undefined}
							oninput={() => (emailError = '')}
							class={`min-h-11 w-full rounded-(--radius-control) border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand ${
								emailError ? 'border-danger' : 'border-border'
							}`}
						/>
						{#if emailError}
							<p id="email-error" role="alert" class="text-xs font-semibold text-danger-text">
								{emailError}
							</p>
						{/if}
					</div>

					<div class="grid gap-1.5">
						<label for="auth-password" class="text-sm font-semibold text-ink">
							{isRegister ? 'Password (almeno 6 caratteri)' : 'Password'}
						</label>
						<div class="relative flex items-center">
							<input
								id="auth-password"
								bind:this={passwordInput}
								bind:value={password}
								name="password"
								type={showPassword ? 'text' : 'password'}
								maxlength={128}
								autocomplete={isRegister ? 'new-password' : 'current-password'}
								placeholder="••••••••"
								aria-invalid={Boolean(passwordError)}
								aria-describedby={passwordError ? 'password-error' : undefined}
								oninput={() => (passwordError = '')}
								class={`min-h-11 w-full rounded-(--radius-control) border bg-surface py-2.5 pr-12 pl-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand ${
									passwordError ? 'border-danger' : 'border-border'
								}`}
							/>
							<button
								type="button"
								aria-pressed={showPassword}
								aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
								onclick={() => (showPassword = !showPassword)}
								class="absolute right-0 grid size-11 place-items-center rounded-[var(--radius-control)] text-ink-muted hover:text-ink"
							>
								<Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
							</button>
						</div>
						{#if passwordError}
							<p id="password-error" role="alert" class="text-xs font-semibold text-danger-text">
								{passwordError}
							</p>
						{/if}
					</div>

					{#if error}
						<p
							role="alert"
							class="rounded-(--radius-control) border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger-text"
						>
							{error}
						</p>
					{/if}

					<Button type="submit" size="lg" disabled={busy} class="mt-1 w-full">
						{busy ? 'Verifica in corso…' : isRegister ? 'Registrati' : 'Accedi'}
						<Icon name="right" size={17} />
					</Button>
				</form>

				<div class="my-5 flex items-center gap-3 text-xs font-medium text-ink-muted">
					<span class="h-px flex-1 bg-border-subtle"></span>
					Oppure
					<span class="h-px flex-1 bg-border-subtle"></span>
				</div>

				<Button variant="outline" size="lg" href={guestHref} class="w-full">
					<span>
						{guestHref.startsWith('/palestre/')
							? 'Torna alla palestra come ospite'
							: 'Continua come ospite'}
					</span>
					<Icon name="right" size={16} class="shrink-0" />
				</Button>

				<div class="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 text-sm">
					<span class="text-ink-muted">
						{isRegister ? 'Hai già un account?' : 'Non hai ancora un account?'}
					</span>
					<button
						type="button"
						disabled={busy}
						onclick={() => {
							isRegister = !isRegister;
							usernameError = '';
							emailError = '';
							passwordError = '';
							error = '';
						}}
						class="min-h-11 rounded-md px-2 font-bold text-brand-text hover:underline"
					>
						{isRegister ? 'Accedi' : 'Registrati'}
					</button>
				</div>
			{/if}
		</section>

		<div
			aria-hidden="true"
			class="relative hidden border-l border-border-subtle bg-surface-subtle md:block"
		>
			<img
				src={loginImage}
				alt=""
				decoding="async"
				fetchpriority="high"
				class="absolute inset-0 h-full w-full object-cover object-[50%_22%] select-none"
			/>
			<div
				class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10"
			></div>
		</div>
	</main>
</div>
