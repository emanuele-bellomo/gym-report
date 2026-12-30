<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { authClient, traduciErroreAuth } from '#lib/auth-client.ts';
	import AuthGate from '#lib/components/AuthGate.svelte';
	import CrowdBadge from '#lib/components/CrowdBadge.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import Dialog from '#lib/components/ui/dialog/Dialog.svelte';
	import { isSegnalazioneValida, normalizzaStatoLive } from '#lib/domain/affollamento.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { themeStore, type ThemePreference } from '#lib/stores/theme.svelte.ts';
	import { formatDateTime } from '#lib/utils.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let oraMs = $derived(appStore.oraCorrente(data.timestamp));
	let utente = $derived(data.utente);
	let segnalazioniPersonali = $derived(data.segnalazioniRecenti);
	let preferite = $derived(
		data.palestreCatalogo
			.filter((item) => appStore.isPreferita(item.palestra.id))
			.map((item) => {
				const stato = normalizzaStatoLive(item.stato, oraMs);
				return stato === item.stato ? item : { ...item, stato };
			})
	);

	let savingNotifiche = $state(false);
	let notificheError = $state('');
	let loggingOut = $state(false);

	let deleteOpen = $state(false);
	let confirmDelete = $state(false);
	let deletePassword = $state('');
	let deletingAccount = $state(false);
	let deleteError = $state('');

	const themeOptions: readonly { value: ThemePreference; label: string }[] = [
		{ value: 'system', label: 'Automatico' },
		{ value: 'light', label: 'Chiaro' },
		{ value: 'dark', label: 'Scuro' }
	];

	function resetDeleteDialog() {
		confirmDelete = false;
		deletePassword = '';
		deleteError = '';
		deletingAccount = false;
	}

	async function handleToggleNotifiche(attive: boolean) {
		savingNotifiche = true;
		notificheError = '';
		try {
			const response = await fetch('/api/profilo', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ notificheAttive: attive })
			});
			if (!response.ok) {
				const payload = (await response.json().catch(() => null)) as { errore?: string } | null;
				notificheError = payload?.errore ?? 'Impossibile aggiornare le preferenze.';
				await invalidateAll();
				return;
			}
			appStore.impostaNotificheLocali(attive);
			await invalidateAll();
			appStore.mostraToast(attive ? 'Notifiche di conferma attivate.' : 'Notifiche disattivate.');
		} catch {
			notificheError = 'Errore di connessione durante il salvataggio.';
			await invalidateAll();
		} finally {
			savingNotifiche = false;
		}
	}

	async function handleLogout() {
		loggingOut = true;
		try {
			const res = await authClient.signOut();
			if (res.error) {
				appStore.mostraToast(
					traduciErroreAuth(res.error, 'Impossibile effettuare la disconnessione.')
				);
				return;
			}
			appStore.pulisciSessioneLocale();
			await invalidateAll();
			appStore.mostraToast('Disconnessione effettuata.');
			await goto(resolve('/'));
		} finally {
			loggingOut = false;
		}
	}

	async function handleDeleteAccount() {
		if (!confirmDelete || !deletePassword) return;
		deletingAccount = true;
		deleteError = '';

		try {
			const res = await authClient.deleteUser({ password: deletePassword });
			if (res.error) {
				deleteError = traduciErroreAuth(res.error, 'Impossibile eliminare l’account.');
				return;
			}

			deleteOpen = false;
			resetDeleteDialog();
			appStore.pulisciSessioneLocale();
			await invalidateAll();
			appStore.mostraToast('Account e dati associati eliminati definitivamente.');
			await goto(resolve('/'));
		} catch {
			deleteError = 'Errore di connessione. Riprova tra qualche istante.';
		} finally {
			deletingAccount = false;
		}
	}
</script>

<svelte:head>
	<title>Profilo — Gym Report</title>
</svelte:head>

<div class="mx-auto max-w-4xl">
	<PageHeader
		title="Profilo"
		subtitle="Gestisci il tuo account, le palestre preferite, lo storico personale e le preferenze."
	/>

	{#if !utente}
		<AuthGate
			title="Non hai ancora effettuato l’accesso"
			description="Accedi o crea un account per salvare segnalazioni, progressi, badge e preferenze."
			redirectTo="/profilo"
		/>
	{:else}
		<Card class="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
			<div class="flex min-w-0 items-center gap-4">
				<span
					aria-hidden="true"
					class="grid size-14 shrink-0 place-items-center rounded-full border border-brand-soft-border bg-brand-soft text-lg font-bold text-brand-text"
				>
					{utente.username.slice(0, 2).toUpperCase()}
				</span>
				<div class="min-w-0">
					<h2 class="text-xl font-bold wrap-break-word text-ink">@{utente.username}</h2>
					<p class="text-sm break-all text-ink-muted">{utente.email}</p>
					<p class="mt-1 text-xs font-semibold text-ink-secondary tabular-nums">
						Livello {utente.livello} · {utente.puntiXP} XP · Trust {utente.trustScore.toLocaleString(
							'it-IT',
							{ minimumFractionDigits: 2, maximumFractionDigits: 2 }
						)}
					</p>
				</div>
			</div>
			<Button variant="secondary" href="/progressi">
				Apri progressi
				<Icon name="right" size={16} />
			</Button>
		</Card>

		<div class="mt-4 grid gap-4 md:grid-cols-2">
			<Card class="flex flex-col p-5">
				<h2 class="flex items-center gap-2 text-lg font-bold text-ink">
					<Icon name="starFilled" size={18} class="text-brand-text" />
					Palestre preferite
				</h2>
				{#if preferite.length > 0}
					<ul class="mt-3 divide-y divide-border-subtle">
						{#each preferite as { palestra, stato } (palestra.id)}
							<li class="flex items-center justify-between gap-2 py-1.5 text-sm">
								<a
									href={resolve('/palestre/[id]', { id: encodeURIComponent(palestra.id) })}
									class="flex min-h-11 min-w-0 flex-1 flex-col justify-center font-semibold text-ink hover:text-brand-text"
								>
									<span class="block truncate">{palestra.nome}</span>
									<span class="block text-xs font-normal text-ink-muted">{palestra.comune}</span>
								</a>
								<div class="flex shrink-0 items-center gap-1">
									<CrowdBadge livello={stato.livelloAttuale} indice={stato.indiceAggregato} />
									<button
										type="button"
										onclick={() => appStore.togglePreferita(palestra.id)}
										aria-label={`Rimuovi ${palestra.nome} dai preferiti`}
										title="Rimuovi dai preferiti"
										class="-mr-2 grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-subtle hover:text-ink"
									>
										<Icon name="close" size={16} />
									</button>
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-3 text-sm text-ink-muted">
						Non hai ancora salvato palestre preferite. Tocca la stella su una palestra per fissarla
						in cima al catalogo.
					</p>
				{/if}
				<div class="mt-auto pt-4">
					<Button variant="secondary" href="/">
						Esplora palestre
						<Icon name="right" size={16} />
					</Button>
				</div>
			</Card>

			<Card class="flex flex-col p-5">
				<h2 class="flex items-center gap-2 text-lg font-bold text-ink">
					<Icon name="history" size={18} class="text-brand-text" />
					Storico personale
				</h2>
				{#if segnalazioniPersonali.length > 0}
					<ul class="mt-3 divide-y divide-border-subtle">
						{#each segnalazioniPersonali.slice(0, 3) as report (report.id)}
							<li class="py-2.5 text-sm">
								<p class="font-semibold text-ink">{report.palestraNome}</p>
								<p class="mt-0.5 text-xs text-ink-muted">
									{formatDateTime(report.timestamp)} ·
									{isSegnalazioneValida(report, oraMs) ? 'Attiva' : 'Scaduta'}
								</p>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-3 text-sm text-ink-muted">
						Non hai segnalazioni attive recenti con questo account.
					</p>
				{/if}
				<div class="mt-auto pt-4">
					<Button variant="secondary" href="/profilo/storico">
						Apri storico completo
						<Icon name="right" size={16} />
					</Button>
				</div>
			</Card>
		</div>

		<Card class="mt-4 grid gap-4 p-5">
			<h2 class="flex items-center gap-2 text-lg font-bold text-ink">
				<Icon name="settings" size={18} class="text-brand-text" />
				Impostazioni account
			</h2>
			<label
				class="flex min-h-11 items-center justify-between gap-4 text-sm font-semibold text-ink"
			>
				<span>Mostra notifica di conferma dopo l’invio di una segnalazione</span>
				<input
					type="checkbox"
					checked={utente.notificheAttive}
					disabled={savingNotifiche}
					onchange={(e) => handleToggleNotifiche(e.currentTarget.checked)}
					class="size-5 shrink-0 accent-[var(--brand-primary)] disabled:opacity-50"
				/>
			</label>
			{#if notificheError}
				<p role="alert" class="text-xs font-semibold text-danger-text">{notificheError}</p>
			{/if}
			<div class="grid gap-1.5">
				<span class="text-sm font-semibold text-ink">Aspetto dell’interfaccia</span>
				<div class="grid grid-cols-3 gap-2 sm:max-w-sm" role="group" aria-label="Preferenza tema">
					{#each themeOptions as opt (opt.value)}
						{@const active = themeStore.preference === opt.value}
						<button
							type="button"
							aria-pressed={active}
							onclick={() => themeStore.setPreference(opt.value)}
							class={`min-h-11 rounded-[var(--radius-control)] border px-3 text-xs font-semibold sm:min-h-9 sm:text-sm ${
								active
									? 'border-brand bg-brand-soft text-brand-text'
									: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
							}`}
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>
			<div class="flex flex-wrap gap-2.5 border-t border-border-subtle pt-4">
				<Button variant="secondary" disabled={loggingOut} onclick={handleLogout}>
					<Icon name="logout" size={16} />
					{loggingOut ? 'Disconnessione…' : 'Disconnetti'}
				</Button>
				<Button
					variant="outline"
					class="border-danger-border text-danger-text hover:bg-danger-soft hover:text-danger-text"
					onclick={() => {
						resetDeleteDialog();
						deleteOpen = true;
					}}
				>
					<Icon name="trash" size={16} />
					Elimina account
				</Button>
			</div>
		</Card>

		<!-- SD-05: Eliminazione Account con conferma esplicita e verifica password -->
		<Dialog
			bind:open={deleteOpen}
			title="Eliminare definitivamente l’account?"
			description="Il tuo profilo, i tuoi progressi e tutte le segnalazioni associate verranno rimossi e la sessione verrà invalidata. Questa azione è irreversibile."
			onClose={resetDeleteDialog}
		>
			<div class="grid gap-3">
				<div class="grid gap-1.5">
					<label for="delete-account-password" class="text-sm font-semibold text-ink">
						Inserisci la tua password per confermare
					</label>
					<input
						id="delete-account-password"
						type="password"
						bind:value={deletePassword}
						autocomplete="current-password"
						placeholder="••••••••"
						disabled={deletingAccount}
						oninput={() => (deleteError = '')}
						class="min-h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
					/>
				</div>
				<label class="flex min-h-11 items-center gap-3 text-sm text-ink">
					<input
						type="checkbox"
						bind:checked={confirmDelete}
						disabled={deletingAccount}
						class="size-5 shrink-0 accent-[var(--brand-primary)]"
					/>
					Confermo di voler eliminare il mio account e i dati associati.
				</label>
				{#if deleteError}
					<p
						role="alert"
						class="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-text"
					>
						{deleteError}
					</p>
				{/if}
			</div>
			<div class="mt-5 flex flex-wrap justify-end gap-2">
				<Button
					variant="secondary"
					disabled={deletingAccount}
					onclick={() => {
						deleteOpen = false;
						resetDeleteDialog();
					}}
				>
					Annulla
				</Button>
				<Button
					variant="destructive"
					disabled={!confirmDelete || !deletePassword || deletingAccount}
					onclick={handleDeleteAccount}
				>
					{deletingAccount ? 'Eliminazione…' : 'Elimina account'}
				</Button>
			</div>
		</Dialog>
	{/if}
</div>
