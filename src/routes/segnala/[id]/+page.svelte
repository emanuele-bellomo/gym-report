<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import AuthGate from '#lib/components/AuthGate.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/ui/badge/Badge.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Card from '#lib/components/ui/card/Card.svelte';
	import { mappaLivello } from '#lib/domain/affollamento.ts';
	import {
		CAMPI_MICROCLIMA,
		LIVELLI_AFFOLLAMENTO,
		LIVELLO_META_MAP,
		MINUTO_MS,
		RATE_LIMIT_MINUTI,
		SOGLIA_GEOFENCING_METRI,
		TTL_SEGNALAZIONE_MINUTI
	} from '#lib/domain/constants.ts';
	import { calcolaXP, motivoModerazioneNote } from '#lib/domain/gamification.ts';
	import { verificaProssimita } from '#lib/domain/geofencing.ts';
	import { richiediCoordinateGPS } from '#lib/services/gps.ts';
	import { comprimiImmagineClient } from '#lib/services/image.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type {
		CoordinateGPS,
		EsitoSegnalazione,
		LivelloAffollamento,
		ParametriMicroclima,
		ValutazioneMicroArea
	} from '#lib/types/domain.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let palestra = $derived(data.palestra);
	let palestraId = $derived(palestra?.id ?? '');
	let utente = $derived(data.utente);

	let affollamento = $state<number | null>(null);
	let microAreaStati = $state<Record<string, LivelloAffollamento | ''>>({});
	let clima = $state<{ aerazione: 0 | 1 | 2 | 3; igiene: 0 | 1 | 2 | 3; rumore: 0 | 1 | 2 | 3 }>({
		aerazione: 0,
		igiene: 0,
		rumore: 0
	});
	let note = $state('');
	let fotoBlob = $state<Blob | null>(null);
	let fotoPreviewUrl = $state('');
	let fotoNome = $state('');
	let fotoInfoSize = $state('');
	let fotoPending = $state(false);
	let fotoApprovata = $state(false);
	let dettagliAperti = $state(false);
	let affinaAperto = $state(false);
	let bozzaRipristinata = $state(false);
	let submitting = $state(false);
	let cooldownOverrideUntil = $state<number | null>(null);
	let fileInput: HTMLInputElement | undefined = $state();
	let fotoConsentInput: HTMLInputElement | undefined = $state();
	let crowdSection: HTMLFieldSetElement | undefined = $state();
	let gpsSection: HTMLDivElement | undefined = $state();
	let noteInput: HTMLTextAreaElement | undefined = $state();

	type GpsStatus = 'idle' | 'checking' | 'ok' | 'error';
	let gpsStatus = $state<GpsStatus>('idle');
	let gpsMessage = $state('');
	let gpsCoord = $state<CoordinateGPS | null>(null);
	let gpsDistanza = $state<number | null>(null);

	let crowdError = $state('');
	let gpsError = $state('');
	let fotoError = $state('');
	let formError = $state('');
	let loadedDraftFor = $state('');

	onDestroy(() => {
		if (fotoPreviewUrl) {
			URL.revokeObjectURL(fotoPreviewUrl);
		}
	});

	function creaMicroAreaStatiVuoti(): Record<string, LivelloAffollamento | ''> {
		return Object.fromEntries((palestra?.microAree ?? []).map((area) => [area.id, '']));
	}

	function resetStatoFormPerPalestra() {
		cooldownOverrideUntil = null;
		affollamento = null;
		microAreaStati = creaMicroAreaStatiVuoti();
		clima = { aerazione: 0, igiene: 0, rumore: 0 };
		note = '';
		rimuoviFoto();
		fotoPending = false;
		dettagliAperti = false;
		affinaAperto = false;
		bozzaRipristinata = false;
		gpsStatus = 'idle';
		gpsMessage = '';
		gpsCoord = null;
		gpsDistanza = null;
		crowdError = '';
		gpsError = '';
		fotoError = '';
		formError = '';
	}

	$effect(() => {
		const id = palestraId;
		if (!id) return;
		untrack(() => {
			if (loadedDraftFor === id) return;
			loadedDraftFor = id;
			resetStatoFormPerPalestra();
			const bozza = appStore.leggiBozzaSegnalazione(id);
			if (bozza) {
				const statiRipristinati: Record<string, LivelloAffollamento | ''> = Object.fromEntries(
					(palestra?.microAree ?? []).map((area) => [
						area.id,
						bozza.microAreaStati[area.id] ?? bozza.microAreaStati[area.tipo] ?? ''
					])
				);
				const hasMicroAree = Object.values(statiRipristinati).some(Boolean);
				const hasContent =
					bozza.affollamento !== null ||
					hasMicroAree ||
					bozza.clima.aerazione > 0 ||
					bozza.clima.igiene > 0 ||
					bozza.clima.rumore > 0 ||
					bozza.note.trim().length > 0;
				affollamento = bozza.affollamento;
				microAreaStati = statiRipristinati;
				clima = { ...bozza.clima };
				note = bozza.note;
				bozzaRipristinata = hasContent;
				if (
					hasMicroAree ||
					bozza.clima.aerazione > 0 ||
					bozza.clima.igiene > 0 ||
					bozza.clima.rumore > 0 ||
					bozza.note.trim().length > 0
				) {
					dettagliAperti = true;
				}
			}
		});
	});

	$effect(() => {
		if (!palestraId || loadedDraftFor !== palestraId) return;
		const hasContent =
			affollamento !== null ||
			Object.values(microAreaStati).some(Boolean) ||
			clima.aerazione > 0 ||
			clima.igiene > 0 ||
			clima.rumore > 0 ||
			note.trim().length > 0;
		if (!hasContent) {
			appStore.cancellaBozzaSegnalazione(palestraId);
			return;
		}
		appStore.salvaBozzaSegnalazione(palestraId, {
			affollamento,
			microAreaStati: { ...microAreaStati },
			clima: { ...clima },
			note
		});
	});

	let oraMs = $derived(appStore.oraCorrente(data.timestamp));
	let cooldownUntil = $derived(
		cooldownOverrideUntil ?? data.cooldown?.prossimoInvioDisponibileIl ?? null
	);
	let cooldownMs = $derived(cooldownUntil ? Math.max(0, cooldownUntil - oraMs) : 0);
	let livelloSelezionato = $derived(affollamento !== null ? mappaLivello(affollamento) : null);
	let motivoNota = $derived(motivoModerazioneNote(note));
	let noteNonConsentite = $derived(Boolean(motivoNota));
	let gpsVerificato = $derived(gpsStatus === 'ok' && Boolean(gpsCoord));

	let valutazioniMicroAree = $derived.by<ValutazioneMicroArea[]>(() => {
		if (!palestra) return [];
		return palestra.microAree.flatMap((area) => {
			const stato = microAreaStati[area.id];
			return stato ? [{ microAreaId: area.id, tipo: area.tipo, stato }] : [];
		});
	});

	let parametriClima = $derived.by<ParametriMicroclima | undefined>(() => {
		const res: ParametriMicroclima = {};
		if (clima.aerazione > 0) res.aerazione = clima.aerazione as 1 | 2 | 3;
		if (clima.igiene > 0) res.igiene = clima.igiene as 1 | 2 | 3;
		if (clima.rumore > 0) res.rumore = clima.rumore as 1 | 2 | 3;
		return res.aerazione || res.igiene || res.rumore ? res : undefined;
	});

	let xpPreview = $derived(
		calcolaXP({
			microAree: valutazioniMicroAree,
			clima: parametriClima,
			note,
			fotoUrl: fotoBlob ? 'allegata' : undefined
		})
	);

	let xpSummaryLine = $derived(
		[
			`Base ${xpPreview.xpBase} XP`,
			...xpPreview.vociBonus.map((v) => `+${v.xp} XP ${v.label}`),
			`1 segnalazione ogni ${RATE_LIMIT_MINUTI} min per palestra`,
			`validità ${TTL_SEGNALAZIONE_MINUTI} min`
		].join(' · ')
	);

	function formatSizeKb(bytes: number): string {
		if (bytes < 1024 * 1024) {
			return `${Math.max(1, Math.round(bytes / 1024))} KB`;
		}
		return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
	}

	function azzeraBozza() {
		affollamento = null;
		affinaAperto = false;
		microAreaStati = creaMicroAreaStatiVuoti();
		clima = { aerazione: 0, igiene: 0, rumore: 0 };
		note = '';
		rimuoviFoto();
		bozzaRipristinata = false;
		crowdError = '';
		formError = '';
		if (palestraId) {
			appStore.cancellaBozzaSegnalazione(palestraId);
		}
	}

	function selezionaLivelloRapido(livello: LivelloAffollamento) {
		affollamento = LIVELLO_META_MAP[livello].valoreDefault;
		crowdError = '';
		formError = '';
	}

	async function verificaPosizioneReale() {
		if (!palestra) return;
		const targetPalestraId = palestra.id;
		const targetLat = palestra.latitudine;
		const targetLon = palestra.longitudine;
		gpsStatus = 'checking';
		gpsMessage = 'Acquisizione coordinate GPS in corso…';
		gpsCoord = null;
		gpsDistanza = null;
		gpsError = '';
		formError = '';

		const esito = await richiediCoordinateGPS();
		if (palestraId !== targetPalestraId) return;
		if (!esito.ok || !esito.coordinate) {
			gpsStatus = 'error';
			gpsMessage = esito.errore ?? 'GPS non disponibile. Puoi comunque consultare i dati.';
			return;
		}

		if (esito.accuratezzaMetri && esito.accuratezzaMetri > SOGLIA_GEOFENCING_METRI) {
			gpsStatus = 'error';
			gpsMessage = `Segnale GPS troppo impreciso (±${Math.round(esito.accuratezzaMetri)} m). Riprova all’aperto.`;
			return;
		}

		const geo = verificaProssimita(esito.coordinate.latitudine, esito.coordinate.longitudine, {
			latitudine: targetLat,
			longitudine: targetLon
		});
		gpsDistanza = Math.round(geo.distanzaMetri);

		if (!geo.valido) {
			gpsStatus = 'error';
			gpsMessage = `Sei a ${gpsDistanza} m dalla palestra (devi essere entro ${SOGLIA_GEOFENCING_METRI} m).`;
			return;
		}

		gpsCoord = esito.coordinate;
		gpsStatus = 'ok';
		gpsMessage = `Posizione verificata (${gpsDistanza} m dalla struttura, entro ${SOGLIA_GEOFENCING_METRI} m).`;
	}

	async function handlePhotoChange(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const file = target.files?.[0];

		if (fotoPreviewUrl) {
			URL.revokeObjectURL(fotoPreviewUrl);
		}
		fotoBlob = null;
		fotoPreviewUrl = '';
		fotoNome = '';
		fotoInfoSize = '';
		fotoApprovata = false;
		fotoPending = false;
		fotoError = '';

		if (!file) return;

		const targetPalestraId = palestraId;
		fotoPending = true;
		const esito = await comprimiImmagineClient(file);
		if (palestraId !== targetPalestraId) {
			if (esito.ok) {
				URL.revokeObjectURL(esito.previewUrl);
			}
			return;
		}
		fotoPending = false;

		if (!esito.ok) {
			fotoError = esito.errore;
			target.value = '';
			return;
		}

		fotoBlob = esito.blob;
		fotoPreviewUrl = esito.previewUrl;
		fotoNome = esito.filename;
		fotoInfoSize =
			esito.dimensioneFinale < esito.dimensioneOriginale
				? `ottimizzata da ${formatSizeKb(esito.dimensioneOriginale)} a ${formatSizeKb(esito.dimensioneFinale)}`
				: formatSizeKb(esito.dimensioneFinale);
	}

	function rimuoviFoto() {
		if (fotoPreviewUrl) {
			URL.revokeObjectURL(fotoPreviewUrl);
		}
		fotoBlob = null;
		fotoPreviewUrl = '';
		fotoNome = '';
		fotoInfoSize = '';
		fotoApprovata = false;
		fotoError = '';
		if (fileInput) {
			fileInput.value = '';
		}
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!palestra || !utente || submitting) return;

		crowdError = '';
		gpsError = '';
		fotoError = '';
		formError = '';

		if (cooldownMs > 0) {
			formError = `Hai già segnalato questa palestra di recente. Attendi ${RATE_LIMIT_MINUTI} minuti tra un invio e l’altro.`;
			return;
		}
		if (affollamento === null) {
			crowdError = 'Seleziona il livello di affollamento complessivo.';
			crowdSection?.scrollIntoView({ behavior: 'smooth', block: 'center' });
			crowdSection?.querySelector('button')?.focus();
			return;
		}
		if (!gpsVerificato || !gpsCoord) {
			gpsError =
				gpsStatus === 'error'
					? gpsMessage
					: 'Verifica la posizione GPS entro 100 m prima di inviare.';
			gpsSection?.scrollIntoView({ behavior: 'smooth', block: 'center' });
			gpsSection?.querySelector('button')?.focus();
			return;
		}
		if (noteNonConsentite) {
			dettagliAperti = true;
			formError = motivoNota ?? 'Contenuto non consentito nelle note.';
			requestAnimationFrame(() => noteInput?.focus());
			return;
		}
		if (fotoPending) {
			dettagliAperti = true;
			fotoError = 'Attendi il completamento dell’ottimizzazione foto.';
			return;
		}
		if (fotoBlob && !fotoApprovata) {
			dettagliAperti = true;
			fotoError = 'Conferma che la foto rispetta la privacy degli altri frequentatori.';
			requestAnimationFrame(() => {
				fotoConsentInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
				fotoConsentInput?.focus();
			});
			return;
		}

		submitting = true;
		try {
			const formData = new FormData();
			formData.set(
				'payload',
				JSON.stringify({
					palestraId: palestra.id,
					latU: gpsCoord.latitudine,
					lonU: gpsCoord.longitudine,
					affollamento,
					microAree: valutazioniMicroAree,
					clima: parametriClima,
					note: note.trim() || undefined
				})
			);
			if (fotoBlob) {
				formData.set('foto', fotoBlob, fotoNome || 'segnalazione.webp');
				formData.set('fotoConsensoPrivacy', fotoApprovata ? 'true' : 'false');
			}

			const response = await fetch('/api/segnalazioni', {
				method: 'POST',
				body: formData
			});

			const esito = (await response.json().catch(() => null)) as EsitoSegnalazione | null;

			if (!response.ok || !esito?.successo) {
				const messaggio =
					esito?.messaggio ?? 'Impossibile inviare la segnalazione in questo momento.';

				if (esito?.codiceErrore === 'RATE_LIMIT' && esito.cooldownResiduoMs) {
					appStore.aggiornaOrologio();
					cooldownOverrideUntil = appStore.oraMs + esito.cooldownResiduoMs;
				} else if (esito?.codiceErrore === 'FUORI_RAGGIO') {
					gpsStatus = 'error';
					gpsDistanza = esito.distanzaMetri ?? gpsDistanza;
					gpsMessage = messaggio;
					gpsError = messaggio;
					gpsSection?.scrollIntoView({ behavior: 'smooth', block: 'center' });
				} else if (esito?.codiceErrore === 'MODERAZIONE') {
					dettagliAperti = true;
				}

				formError = messaggio;
				return;
			}

			appStore.aggiornaOrologio(esito.segnalazione?.timestamp);

			if (esito.utente) {
				appStore.sincronizzaUtente(esito.utente);
			}

			if (esito.segnalazione && esito.ricompense) {
				const badgeNomi = esito.ricompense.nuoviBadge.map((b) => b.nome);
				appStore.registraRicompensa(esito.segnalazione.id, {
					palestraId: palestra.id,
					palestraNome: palestra.nome,
					xpOttenuti: esito.ricompense.xpOttenuti,
					nuovoTrustScore: esito.ricompense.nuovoTrustScore,
					nuovoLivello: esito.ricompense.nuovoLivello,
					nuoviBadge: badgeNomi
				});

				if (utente.notificheAttive) {
					const badgeSuffix = badgeNomi.length > 0 ? ` · Nuovo badge: ${badgeNomi[0]}` : '';
					appStore.mostraToast(
						`Segnalazione pubblicata · +${esito.ricompense.xpOttenuti} XP${badgeSuffix}`
					);
				}
			}

			appStore.cancellaBozzaSegnalazione(palestra.id);
			await invalidateAll();

			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(`${resolve('/palestre/[id]', { id: encodeURIComponent(palestra.id) })}?inviata=1`);
		} catch {
			formError = 'Errore di connessione durante l’invio della segnalazione. Riprova tra poco.';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>{palestra ? `Segnala · ${palestra.nome}` : 'Segnala'} — Gym Report</title>
</svelte:head>

{#if !palestra}
	<Card class="mx-auto max-w-xl p-6 sm:p-8">
		<h1 class="text-2xl font-bold text-ink">Palestra non trovata</h1>
		<Button href="/" class="mt-4">Torna alle palestre</Button>
	</Card>
{:else if !utente}
	<div class="mx-auto max-w-2xl">
		<PageHeader
			title="Nuova segnalazione"
			subtitle={`${palestra.nome} · ${palestra.indirizzo}, ${palestra.comune}`}
			backHref={`/palestre/${encodeURIComponent(palestra.id)}`}
			backLabel="Torna alla palestra"
		/>
		<AuthGate
			title="Accesso richiesto per segnalare"
			description={`Accedi o crea un account per inviare una segnalazione verificata per ${palestra.nome}.`}
			redirectTo={`/segnala/${encodeURIComponent(palestra.id)}`}
		/>
	</div>
{:else}
	<div class="mx-auto max-w-2xl">
		<PageHeader
			title="Nuova segnalazione"
			subtitle={`${palestra.nome} · ${palestra.indirizzo}, ${palestra.comune}`}
			backHref={`/palestre/${encodeURIComponent(palestra.id)}`}
			backLabel="Torna alla palestra"
		/>

		{#if bozzaRipristinata}
			<div
				class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-2 text-xs text-ink-secondary"
			>
				<span>Bozza ripristinata da questa sessione.</span>
				<button
					type="button"
					onclick={azzeraBozza}
					class="min-h-11 rounded-md px-2 font-semibold text-brand-text hover:underline sm:min-h-8"
				>
					Azzera bozza
				</button>
			</div>
		{/if}

		{#if cooldownMs > 0}
			<div
				role="status"
				class="mb-4 rounded-[var(--radius-card)] border border-warning-border bg-warning-soft p-4 text-sm font-semibold text-warning-text"
			>
				<div class="flex items-start gap-2.5">
					<Icon name="clock" size={18} class="mt-0.5 shrink-0" />
					<span>
						Hai già segnalato questa palestra di recente. Potrai inviare un nuovo aggiornamento tra {Math.ceil(
							cooldownMs / MINUTO_MS
						)} min.
					</span>
				</div>
				<div class="mt-3 flex flex-wrap gap-2">
					<Button
						variant="secondary"
						size="sm"
						href={`/palestre/${encodeURIComponent(palestra.id)}`}
					>
						Torna alla palestra
					</Button>
					<Button variant="secondary" size="sm" href="/profilo/storico">Apri il tuo storico</Button>
				</div>
			</div>
		{/if}

		<form class="grid gap-4" onsubmit={handleSubmit} novalidate>
			<fieldset disabled={cooldownMs > 0 || submitting} class="grid gap-4 disabled:opacity-60">
				<div class="surface-card divide-y divide-border-subtle overflow-hidden">
					<!-- PASSO 1: Affollamento complessivo (obbligatorio, RF-16) -->
					<fieldset
						bind:this={crowdSection}
						aria-describedby={crowdError ? 'crowd-error' : undefined}
						class="px-5 pt-3 pb-5 sm:px-6 sm:pt-3 sm:pb-6"
					>
						<legend class="pt-5 text-base font-bold text-ink sm:pt-6">
							1. Affollamento complessivo
							<span class="font-medium text-ink-muted">(obbligatorio)</span>
						</legend>
						<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
							{#each LIVELLI_AFFOLLAMENTO as meta (meta.livello)}
								{@const active = livelloSelezionato === meta.livello}
								<button
									type="button"
									aria-pressed={active}
									onclick={() => selezionaLivelloRapido(meta.livello)}
									style={active
										? `border-color: ${meta.bordo}; background-color: ${meta.bg}; color: ${meta.testo}`
										: undefined}
									class={`flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-left text-sm font-semibold ${
										active
											? ''
											: 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-subtle'
									}`}
								>
									<span class="flex items-center gap-2">
										<span
											class="size-2.5 shrink-0 rounded-full"
											style={`background-color: ${meta.colore}`}
										></span>
										{meta.label}
									</span>
									<span
										class={`text-xs font-normal tabular-nums ${active ? 'opacity-85' : 'text-ink-muted'}`}
									>
										~{meta.valoreDefault}%
									</span>
								</button>
							{/each}
						</div>

						{#if affollamento !== null && livelloSelezionato}
							<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
								<span
									class="font-semibold tabular-nums"
									style={`color: ${LIVELLO_META_MAP[livelloSelezionato].testo}`}
								>
									Valore selezionato: {affollamento}% · {LIVELLO_META_MAP[livelloSelezionato].label}
								</span>
								<button
									type="button"
									aria-expanded={affinaAperto}
									onclick={() => (affinaAperto = !affinaAperto)}
									class="inline-flex min-h-11 items-center rounded-md px-2 font-semibold text-brand-text hover:underline sm:min-h-8"
								>
									{affinaAperto ? 'Nascondi cursore' : 'Affina %'}
								</button>
							</div>
							{#if affinaAperto}
								<div class="mt-2 border-t border-border-subtle pt-2.5">
									<div class="flex min-h-11 items-center">
										<input
											type="range"
											min="0"
											max="100"
											step="1"
											bind:value={affollamento}
											aria-label="Percentuale affollamento complessivo"
											class="w-full accent-[var(--brand-primary)]"
										/>
									</div>
									<div class="flex justify-between text-xs text-ink-muted tabular-nums">
										<span>0% Libera</span>
										<span>50%</span>
										<span>100% Piena</span>
									</div>
								</div>
							{/if}
						{/if}

						{#if crowdError}
							<p id="crowd-error" role="alert" class="mt-2 text-sm font-semibold text-danger-text">
								{crowdError}
							</p>
						{/if}
					</fieldset>

					<!-- PASSO 2: Verifica Geofencing (obbligatorio, UC-07 / RF-13..15 / RNF-10) -->
					<div
						bind:this={gpsSection}
						class={`p-5 sm:p-6 ${
							gpsError ? 'bg-danger-soft/35' : gpsVerificato ? 'bg-success-soft/35' : ''
						}`}
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<p class="flex items-center gap-2 text-base font-bold text-ink">
								<Icon
									name="gps"
									size={18}
									class={gpsVerificato ? 'text-success-text' : 'text-brand-text'}
								/>
								2. Verifica posizione (entro {SOGLIA_GEOFENCING_METRI} m)
							</p>
							{#if gpsDistanza !== null}
								<Badge variant={gpsStatus === 'error' ? 'destructive' : 'success'}>
									{gpsDistanza} m
								</Badge>
							{/if}
						</div>

						<p
							role={gpsStatus === 'error' ? 'alert' : 'status'}
							class={`my-2 text-sm ${
								gpsStatus === 'error'
									? 'font-medium text-danger-text'
									: gpsVerificato
										? 'font-medium text-success-text'
										: 'text-ink-muted'
							}`}
						>
							{gpsMessage ||
								'Conferma che ti trovi in palestra. Le coordinate GPS non vengono mai memorizzate.'}
						</p>

						<div class="flex flex-wrap gap-2">
							<Button
								variant={gpsVerificato ? 'secondary' : 'default'}
								disabled={gpsStatus === 'checking'}
								onclick={verificaPosizioneReale}
							>
								{#if gpsStatus === 'ok'}
									<Icon name="check" size={16} class="text-success-text" />
								{:else}
									<Icon name="gps" size={16} />
								{/if}
								{gpsStatus === 'checking' ? 'Verifica GPS…' : 'Verifica posizione GPS'}
							</Button>
						</div>

						{#if gpsError}
							<p role="alert" class="mt-2 text-sm font-semibold text-danger-text">{gpsError}</p>
						{/if}
					</div>

					<!-- INVIO RAPIDO SUBITO RAGGIUNGIBILE + RIEPILOGO STATO -->
					<div class="grid gap-3 bg-surface-subtle/45 p-5 sm:p-6">
						<div class="flex flex-wrap items-center justify-between gap-2 text-sm">
							<div class="flex flex-wrap items-center gap-3 text-xs font-semibold">
								<span
									class={`inline-flex items-center gap-1.5 ${affollamento !== null ? 'text-success-text' : 'text-ink-muted'}`}
								>
									<Icon name={affollamento !== null ? 'check' : 'circle'} size={14} />
									<span>Affollamento</span>
									<span class="sr-only">
										{affollamento !== null ? 'completato' : 'da completare'}
									</span>
								</span>
								<span
									class={`inline-flex items-center gap-1.5 ${gpsVerificato ? 'text-success-text' : 'text-ink-muted'}`}
								>
									<Icon name={gpsVerificato ? 'check' : 'circle'} size={14} />
									<span>Posizione ≤100 m</span>
									<span class="sr-only">
										{gpsVerificato ? 'completata' : 'da completare'}
									</span>
								</span>
							</div>
							<span class="font-bold text-brand-text tabular-nums">
								+{xpPreview.xpTotali} XP
								<span class="text-xs font-medium text-ink-muted">
									({xpPreview.moltiplicatore.toFixed(1)}×)
								</span>
							</span>
						</div>

						{#if formError}
							<p role="alert" class="text-sm font-semibold text-danger-text">{formError}</p>
						{/if}

						<Button type="submit" size="lg" disabled={cooldownMs > 0 || submitting} class="w-full">
							<Icon name="right" size={17} />
							{submitting
								? 'Invio segnalazione…'
								: `Invia segnalazione (+${xpPreview.xpTotali} XP)`}
						</Button>

						<p class="text-xs text-ink-muted">{xpSummaryLine}.</p>
					</div>
				</div>

				<!-- DETTAGLI FACOLTATIVI COLLASSATI (+15 XP EXTRA) -->
				<details bind:open={dettagliAperti} class="surface-card p-5 sm:p-6">
					<summary
						class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-ink"
					>
						<span class="flex flex-wrap items-center gap-2">
							Aggiungi dettagli facoltativi
							<Badge variant="brand">fino a +15 XP extra</Badge>
						</span>
						<Icon
							name="chevron"
							size={17}
							class={`shrink-0 text-ink-muted transition-transform ${dettagliAperti ? 'rotate-90' : ''}`}
						/>
					</summary>

					<div class="mt-4 grid gap-5 border-t border-border-subtle pt-4">
						<!-- Micro-aree facoltative -->
						<fieldset>
							<legend class="mb-2.5 flex items-center gap-2 text-sm font-bold text-ink">
								Micro-aree
								<Badge variant="brand">+5 XP</Badge>
							</legend>
							<div class="grid gap-3 sm:grid-cols-2">
								{#each palestra.microAree as area (area.id)}
									<label class="grid gap-1.5 text-sm font-semibold text-ink">
										{area.nome}
										<select
											value={microAreaStati[area.id] ?? ''}
											onchange={(e) => {
												microAreaStati[area.id] = e.currentTarget.value as LivelloAffollamento | '';
											}}
											class="min-h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-sm text-ink"
										>
											<option value="">Non indicato</option>
											{#each LIVELLI_AFFOLLAMENTO as meta (meta.livello)}
												<option value={meta.livello}>{meta.label}</option>
											{/each}
										</select>
									</label>
								{/each}
							</div>
						</fieldset>

						<!-- Microclima facoltativo (pillole 1-tap) -->
						<fieldset>
							<legend class="mb-2.5 flex items-center gap-2 text-sm font-bold text-ink">
								Condizioni ambientali
								<Badge variant="brand">+5 XP</Badge>
							</legend>
							<div class="grid gap-3">
								{#each CAMPI_MICROCLIMA as campo (campo.key)}
									<div class="grid gap-1.5">
										<span class="text-sm font-semibold text-ink">{campo.label}</span>
										<div class="grid grid-cols-3 gap-2" role="group" aria-label={campo.label}>
											{#each campo.opzioni as opzione, idx (opzione)}
												{@const val = (idx + 1) as 1 | 2 | 3}
												{@const active = clima[campo.key] === val}
												<button
													type="button"
													aria-pressed={active}
													onclick={() => (clima[campo.key] = active ? 0 : val)}
													class={`min-h-11 rounded-[var(--radius-control)] border px-2.5 text-xs font-semibold sm:text-sm ${
														active
															? 'border-brand bg-brand-soft text-brand-text'
															: 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
													}`}
												>
													{opzione}
												</button>
											{/each}
										</div>
									</div>
								{/each}
							</div>
						</fieldset>

						<!-- Note facoltative (UC-08 moderazione) -->
						<div>
							<label class="grid gap-1.5 text-sm font-semibold text-ink">
								<span class="flex flex-wrap items-center gap-2">
									Note
									<Badge variant="secondary">+2 XP se ≥8 caratteri (senza foto)</Badge>
								</span>
								<textarea
									bind:this={noteInput}
									bind:value={note}
									maxlength={300}
									aria-invalid={noteNonConsentite}
									aria-describedby={noteNonConsentite ? 'note-error' : undefined}
									placeholder="Es. Panche libere, climatizzazione ottima, corso in sala 2…"
									class="min-h-24 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted"
								></textarea>
							</label>
							<div class="mt-1.5 flex items-center justify-between text-xs text-ink-muted">
								<span>Non inserire link, dati personali o linguaggio offensivo.</span>
								<span class="tabular-nums">{note.length}/300</span>
							</div>
							{#if noteNonConsentite}
								<p
									id="note-error"
									role="alert"
									class="mt-1.5 text-xs font-semibold text-danger-text"
								>
									{motivoNota}
								</p>
							{/if}
						</div>

						<!-- Foto facoltativa (RNF-11) — compressione client-side + strip EXIF server-side -->
						<div class="grid gap-2.5">
							<div class="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
								<span>Foto dell’ambiente</span>
								<Badge variant="brand">+5 XP</Badge>
							</div>

							<div class="flex flex-wrap items-center gap-3">
								<label
									class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-(--radius-control) border border-border bg-surface px-4 text-sm font-semibold text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:border-border-strong hover:bg-surface-subtle"
								>
									<Icon name="camera" size={17} class="text-brand-text" />
									<span>{fotoPreviewUrl ? 'Cambia foto' : 'Scegli foto'}</span>
									<input
										bind:this={fileInput}
										type="file"
										accept="image/jpeg,image/png,image/webp"
										onchange={handlePhotoChange}
										class="sr-only"
									/>
								</label>
								<span class="text-xs text-ink-muted">
									{#if fotoNome}
										{fotoNome}{fotoInfoSize ? ` (${fotoInfoSize})` : ''}
									{:else}
										Nessuna foto selezionata (JPEG, PNG o WebP, ottimizzata automaticamente)
									{/if}
								</span>
							</div>

							{#if fotoPending}
								<p role="status" class="text-sm text-ink-muted">Ottimizzazione foto in corso…</p>
							{/if}

							{#if fotoError}
								<p id="foto-error" role="alert" class="text-sm font-semibold text-danger-text">
									{fotoError}
								</p>
							{/if}

							{#if fotoPreviewUrl}
								<div class="grid gap-2.5 border-t border-border-subtle pt-3">
									<img
										src={fotoPreviewUrl}
										alt="Anteprima foto allegata"
										class="h-36 w-full rounded-[var(--radius-control)] object-cover"
									/>
									<label class="flex min-h-11 items-center gap-2.5 text-xs text-ink sm:text-sm">
										<input
											bind:this={fotoConsentInput}
											type="checkbox"
											bind:checked={fotoApprovata}
											aria-invalid={Boolean(fotoError && !fotoApprovata)}
											aria-describedby={fotoError ? 'foto-error' : undefined}
											class="size-5 shrink-0 accent-[var(--brand-primary)]"
										/>
										Confermo che la foto non ritrae persone riconoscibili o dati personali.
									</label>
									<Button
										variant="secondary"
										size="sm"
										class="justify-self-start"
										onclick={rimuoviFoto}
									>
										<Icon name="close" size={15} />
										Rimuovi foto
									</Button>
								</div>
							{/if}
						</div>

						<!-- Invio raggiungibile anche in fondo ai dettagli facoltativi -->
						<div class="grid gap-2 border-t border-border-subtle pt-4">
							{#if formError}
								<p role="alert" class="text-sm font-semibold text-danger-text">{formError}</p>
							{/if}
							<Button
								type="submit"
								size="lg"
								disabled={cooldownMs > 0 || submitting}
								class="w-full"
							>
								<Icon name="right" size={17} />
								{submitting
									? 'Invio segnalazione…'
									: `Invia segnalazione (+${xpPreview.xpTotali} XP)`}
							</Button>
						</div>
					</div>
				</details>
			</fieldset>
		</form>
	</div>
{/if}
