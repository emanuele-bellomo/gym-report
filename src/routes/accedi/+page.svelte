<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import { appStore } from '#lib/stores/app.svelte.ts';

	let isRegister = $state(false);
	let username = $state('');
	let email = $state('');
	let password = $state('');
	let error = $state('');
	let busy = $state(false);

	let redirectTo = $derived.by(() => {
		const target = page.url.searchParams.get('redirect');
		return target && target.startsWith('/') && !target.startsWith('//') ? target : '/';
	});

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		error = '';
		busy = true;
		try {
			const res = isRegister
				? await appStore.registra(email, username, password)
				: await appStore.accedi(email, password);
			if (!res.ok) {
				error = res.errore ?? 'Impossibile completare l’operazione.';
				return;
			}
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(redirectTo);
		} finally {
			busy = false;
		}
	}

	async function enterDemo() {
		appStore.accediDemo();
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		await goto(redirectTo);
	}
</script>

<svelte:head>
	<title>{isRegister ? 'Crea un account' : 'Accedi'} — Gym Report</title>
</svelte:head>

<div class="min-h-dvh bg-[#09111c] lg:grid lg:grid-cols-[minmax(440px,0.92fr)_minmax(0,1.08fr)]">
	<div
		class="relative isolate h-[clamp(180px,26svh,250px)] overflow-hidden bg-[#09111c] lg:order-2 lg:h-full lg:min-h-dvh lg:border-l lg:border-line"
	>
		<img
			src="/images/gym-login-athlete.png"
			alt=""
			class="absolute inset-0 size-full object-cover object-[center_18%] lg:object-top"
		/>
		<div
			class="absolute inset-0 bg-linear-to-t from-[#09111c] via-transparent to-transparent lg:hidden"
		></div>
	</div>

	<main class="flex min-w-0 items-center justify-center px-5 pt-3 pb-10 sm:px-10 lg:py-10">
		<section aria-labelledby="auth-title" class="w-full max-w-[400px]">
			<a
				href={resolve('/')}
				class="mb-5 inline-flex min-h-11 items-center gap-2.5 rounded-lg text-[1rem] font-extrabold tracking-[.14em] text-foreground"
			>
				<span class="grid size-9 place-items-center rounded-[10px] bg-[#192923] text-lime">
					<Icon name="dumbbell" size={22} />
				</span>
				GYM REPORT
			</a>

			<h1
				id="auth-title"
				class="text-[clamp(2rem,5vw,2.65rem)] leading-tight font-bold tracking-[-.055em]"
			>
				{isRegister ? 'Crea un account' : 'Accedi a Gym Report'}
			</h1>
			<p class="mt-2 mb-5 text-sm leading-6 text-muted-foreground">
				{isRegister
					? 'Registrati per inviare report verificati, accumulare XP e far crescere il tuo Trust Score.'
					: 'Accedi per inviare segnalazioni in palestra, sbloccare badge e monitorare la tua streak.'}
			</p>

			<form class="grid gap-3.5" onsubmit={handleSubmit}>
				{#if isRegister}
					<label class="grid gap-1.5 text-sm font-semibold">
						Username
						<input
							bind:value={username}
							name="username"
							required
							minlength={3}
							maxlength={24}
							autocomplete="username"
							placeholder="es. AtletaVerde"
							class="min-h-12 w-full rounded-xl border border-line bg-base/85 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground"
						/>
					</label>
				{/if}

				<label class="grid gap-1.5 text-sm font-semibold">
					Email
					<input
						bind:value={email}
						name="email"
						type="email"
						required
						maxlength={100}
						autocomplete="email"
						placeholder="nome@esempio.it"
						class="min-h-12 w-full rounded-xl border border-line bg-base/85 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground"
					/>
				</label>

				<label class="grid gap-1.5 text-sm font-semibold">
					Password (almeno 6 caratteri)
					<input
						bind:value={password}
						name="password"
						type="password"
						required
						minlength={6}
						maxlength={128}
						autocomplete={isRegister ? 'new-password' : 'current-password'}
						placeholder="••••••••"
						class="min-h-12 w-full rounded-xl border border-line bg-base/85 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground"
					/>
				</label>

				{#if error}
					<p role="alert" class="text-sm text-destructive">{error}</p>
				{/if}

				<Button type="submit" size="lg" disabled={busy} class="mt-1 w-full">
					{busy ? 'Verifica in corso…' : isRegister ? 'Registrati' : 'Accedi'}
					<Icon name="right" size={18} />
				</Button>
			</form>

			<div class="my-4 flex items-center gap-3 text-xs text-muted-foreground">
				<span class="h-px flex-1 bg-line"></span>
				Accesso rapido sviluppo
				<span class="h-px flex-1 bg-line"></span>
			</div>

			<div class="grid gap-2.5">
				<Button variant="secondary" size="lg" disabled={busy} class="w-full" onclick={enterDemo}>
					<Icon name="bolt" size={17} class="text-lime" />
					Entra con profilo demo (@AtletaDemo)
				</Button>

				<Button variant="outline" size="lg" href="/" class="w-full">
					Continua come ospite (sola consultazione)
					<Icon name="right" size={16} />
				</Button>
			</div>

			<div class="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 text-sm">
				<span class="text-muted-foreground">
					{isRegister ? 'Hai già un account?' : 'Non hai ancora un account?'}
				</span>
				<button
					type="button"
					disabled={busy}
					onclick={() => {
						isRegister = !isRegister;
						error = '';
					}}
					class="min-h-10 rounded-md px-1 font-bold text-lime hover:underline"
				>
					{isRegister ? 'Accedi' : 'Registrati'}
				</button>
			</div>
		</section>
	</main>
</div>
