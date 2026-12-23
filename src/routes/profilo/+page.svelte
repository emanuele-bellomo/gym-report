<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import Dialog from '#lib/components/ui/dialog/Dialog.svelte';
	import { isSegnalazioneValida } from '#lib/domain/affollamento.ts';
	import { BADGE_DISPONIBILI } from '#lib/domain/constants.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import { formatDateTime } from '#lib/utils.ts';

	let utente = $derived(appStore.utente);
	let segnalazioniPersonali = $derived(appStore.segnalazioniPersonali);
	let deleteOpen = $state(false);
	let confirmDelete = $state(false);

	async function handleLogout() {
		appStore.disconnetti();
		await goto(resolve('/'));
	}

	async function handleDeleteAccount() {
		if (!confirmDelete) return;
		deleteOpen = false;
		confirmDelete = false;
		appStore.eliminaAccount();
		await goto(resolve('/'));
	}
</script>

<svelte:head>
	<title>Profilo — Gym Report</title>
</svelte:head>

<div class="mx-auto max-w-4xl">
	<PageHeader
		title="Profilo"
		subtitle="Gestisci il tuo account, monitora il Trust Score e consulta il tuo storico segnalazioni."
	/>

	{#if !utente}
		<Card class="p-8 text-center">
			<span
				class="mx-auto grid size-12 place-items-center rounded-xl border border-lime/25 bg-accent text-lime"
			>
				<Icon name="user" size={24} />
			</span>
			<h2 class="mt-4 text-xl font-bold">Non hai ancora effettuato l’accesso</h2>
			<p class="mt-2 text-sm text-muted-foreground">
				Accedi o crea un account per salvare XP, badge, Trust Score e cronologia dei report.
			</p>
			<div class="mt-5 flex flex-wrap justify-center gap-2.5">
				<Button size="lg" href="/accedi?redirect=/profilo">Accedi o registrati</Button>
				<Button variant="secondary" size="lg" onclick={() => appStore.accediDemo()}>
					Usa profilo demo
				</Button>
			</div>
		</Card>
	{:else}
		<Card class="p-5 sm:p-6">
			<div class="flex flex-wrap items-center gap-4">
				<span
					aria-hidden="true"
					class="grid size-14 shrink-0 place-items-center rounded-full border border-lime/25 bg-accent text-lg font-bold text-lime"
				>
					{utente.username.slice(0, 2).toUpperCase()}
				</span>
				<div class="min-w-0">
					<h2 class="text-xl font-bold wrap-break-word">@{utente.username}</h2>
					<p class="text-sm break-all text-muted-foreground">{utente.email}</p>
				</div>
			</div>

			<dl class="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
				<div class="rounded-xl border border-line bg-base/85 p-3">
					<dt class="text-xs text-muted-foreground">XP totali</dt>
					<dd class="mt-1 text-lg font-bold text-lime">{utente.puntiXP} XP</dd>
				</div>
				<div class="rounded-xl border border-line bg-base/85 p-3">
					<dt class="text-xs text-muted-foreground">Livello</dt>
					<dd class="mt-1 text-lg font-bold text-lime">{utente.livello}</dd>
				</div>
				<div class="rounded-xl border border-line bg-base/85 p-3">
					<dt class="text-xs text-muted-foreground">Trust Score</dt>
					<dd class="mt-1 text-lg font-bold text-lime">
						{utente.trustScore.toLocaleString('it-IT', {
							minimumFractionDigits: 2,
							maximumFractionDigits: 2
						})}
					</dd>
				</div>
				<div class="rounded-xl border border-line bg-base/85 p-3">
					<dt class="text-xs text-muted-foreground">Streak</dt>
					<dd class="mt-1 text-lg font-bold text-lime">
						{utente.streakSettimanale}
						{utente.streakSettimanale === 1 ? 'settimana' : 'settimane'}
					</dd>
				</div>
			</dl>
		</Card>

		<div class="mt-4 grid gap-4 md:grid-cols-2">
			<Card class="p-5">
				<h2 class="flex items-center gap-2 text-lg font-bold">
					<Icon name="history" size={19} class="text-lime" />
					Storico personale
				</h2>
				{#if segnalazioniPersonali.length > 0}
					<ul class="mt-3 divide-y divide-line">
						{#each segnalazioniPersonali.slice(0, 3) as report (report.id)}
							<li class="py-2.5 text-sm">
								<p class="font-semibold">{report.palestraNome}</p>
								<p class="mt-0.5 text-xs text-muted-foreground">
									{formatDateTime(report.timestamp)} ·
									{isSegnalazioneValida(report, appStore.oraMs) ? 'Attiva' : 'Scaduta'}
								</p>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-3 text-sm text-muted-foreground">
						Non hai ancora inviato segnalazioni in questa sessione.
					</p>
				{/if}
				<Button variant="secondary" href="/profilo/storico" class="mt-4">
					Apri storico completo
					<Icon name="right" size={16} />
				</Button>
			</Card>

			<Card class="p-5">
				<h2 class="flex items-center gap-2 text-lg font-bold">
					<Icon name="flag" size={19} class="text-lime" />
					Traguardi e badge
				</h2>
				<ul class="mt-3 divide-y divide-line">
					{#each BADGE_DISPONIBILI as badge (badge.id)}
						{@const done = utente.badgeIds.includes(badge.id)}
						<li class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
							<span class="inline-flex items-center gap-2 font-semibold">
								<Icon
									name={badge.icona}
									size={16}
									class={done ? 'text-lime' : 'text-muted-foreground'}
								/>
								{badge.nome}
							</span>
							<span class={`text-xs font-semibold ${done ? 'text-lime' : 'text-muted-foreground'}`}>
								{done ? 'Sbloccato' : 'Da sbloccare'}
							</span>
						</li>
					{/each}
				</ul>
				<Button variant="secondary" href="/progressi" class="mt-4">
					Vedi progressi
					<Icon name="right" size={16} />
				</Button>
			</Card>
		</div>

		<Card class="mt-4 grid gap-4 p-5">
			<h2 class="flex items-center gap-2 text-lg font-bold">
				<Icon name="settings" size={19} class="text-lime" />
				Impostazioni account
			</h2>
			<label class="flex min-h-11 items-center justify-between gap-4 text-sm font-semibold">
				<span>Mostra notifica di conferma dopo l’invio di una segnalazione</span>
				<input
					type="checkbox"
					checked={utente.notificheAttive}
					onchange={(e) => appStore.aggiornaNotifiche(e.currentTarget.checked)}
					class="size-5 shrink-0 accent-lime"
				/>
			</label>
			<p class="text-xs leading-5 text-muted-foreground">
				I dati e le segnalazioni di questa versione demo restano salvati solo nella sessione
				corrente.
			</p>
			<div class="flex flex-wrap gap-2.5">
				<Button variant="secondary" onclick={handleLogout}>
					<Icon name="logout" size={17} />
					Disconnetti
				</Button>
				<Button
					variant="secondary"
					class="text-destructive hover:border-destructive/60"
					onclick={() => {
						confirmDelete = false;
						deleteOpen = true;
					}}
				>
					<Icon name="trash" size={17} />
					Elimina account
				</Button>
			</div>
		</Card>

		<!-- SD-05: Eliminazione Account con conferma esplicita -->
		<Dialog
			bind:open={deleteOpen}
			title="Eliminare definitivamente l’account?"
			description="Il tuo profilo, i tuoi progressi e tutte le segnalazioni associate verranno rimossi e la sessione verrà invalidata. Questa azione è irreversibile."
			onClose={() => (confirmDelete = false)}
		>
			<label class="flex min-h-11 items-center gap-3 text-sm">
				<input type="checkbox" bind:checked={confirmDelete} class="size-5 shrink-0 accent-lime" />
				Confermo di voler eliminare il mio account e i dati associati.
			</label>
			<div class="mt-5 flex flex-wrap justify-end gap-2">
				<Button variant="secondary" onclick={() => (deleteOpen = false)}>Annulla</Button>
				<Button variant="destructive" disabled={!confirmDelete} onclick={handleDeleteAccount}>
					Elimina account
				</Button>
			</div>
		</Dialog>
	{/if}
</div>
