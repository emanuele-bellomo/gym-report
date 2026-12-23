<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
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
	import { calcolaXP, verificaContenutoNote } from '#lib/domain/gamification.ts';
	import { verificaProssimita } from '#lib/domain/geofencing.ts';
	import { richiediCoordinateGPS } from '#lib/services/gps.ts';
	import { appStore } from '#lib/stores/app.svelte.ts';
	import type {
		CoordinateGPS,
		LivelloAffollamento,
		ParametriMicroclima,
		TipoMicroArea,
		ValutazioneMicroArea
	} from '#lib/types/domain.ts';

	let palestraId = $derived(decodeURIComponent(page.params.id ?? ''));
	let palestra = $derived(appStore.ottieniPalestra(palestraId));
	let utente = $derived(appStore.utente);

	let affollamento = $state<number | null>(null);
	let microAreaStati = $state<Record<TipoMicroArea, LivelloAffollamento | ''>>({
		SALA_PESI: '',
		AREA_CARDIO: '',
		SALE_CORSI: '',
		SPOGLIATOI: ''
	});
	let clima = $state<{ aerazione: 0 | 1 | 2 | 3; igiene: 0 | 1 | 2 | 3; rumore: 0 | 1 | 2 | 3 }>({
		aerazione: 0,
		igiene: 0,
		rumore: 0
	});
	let note = $state('');
	let fotoUrl = $state('');
	let fotoPending = $state(false);
	let fotoApprovata = $state(false);
	let fileInput: HTMLInputElement | undefined = $state();

	type GpsStatus = 'idle' | 'checking' | 'ok' | 'demo' | 'error';
	let gpsStatus = $state<GpsStatus>('idle');
	let gpsMessage = $state('');
	let gpsCoord = $state<CoordinateGPS | null>(null);
	let gpsDistanza = $state<number | null>(null);
	let formError = $state('');

	let cooldownMs = $derived(palestra ? appStore.cooldownResiduoMs(palestra.id) : 0);
	let livelloSelezionato = $derived(affollamento !== null ? mappaLivello(affollamento) : null);
	let noteNonConsentite = $derived(note.trim().length > 0 && !verificaContenutoNote(note));

	let valutazioniMicroAree = $derived.by<ValutazioneMicroArea[]>(() => {
		if (!palestra) return [];
		return palestra.microAree.flatMap((area) => {
			const stato = microAreaStati[area.tipo];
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
			fotoUrl: fotoUrl || undefined
		})
	);

	function selezionaLivelloRapido(livello: LivelloAffollamento) {
		affollamento = LIVELLO_META_MAP[livello].valoreDefault;
		formError = '';
	}

	async function verificaPosizioneReale() {
		if (!palestra) return;
		gpsStatus = 'checking';
		gpsMessage = 'Acquisizione coordinate GPS in corso…';
		gpsCoord = null;
		gpsDistanza = null;
		formError = '';

		const esito = await richiediCoordinateGPS();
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
			latitudine: palestra.latitudine,
			longitudine: palestra.longitudine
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

	function simulaPosizione(esito: 'near' | 'far' | 'unavailable') {
		if (!palestra) return;
		formError = '';
		if (esito === 'near') {
			// Spostamento simulato di ~32 metri rispetto alle coordinate della palestra
			const coord: CoordinateGPS = {
				latitudine: palestra.latitudine + 0.00025,
				longitudine: palestra.longitudine + 0.0002
			};
			const geo = verificaProssimita(coord.latitudine, coord.longitudine, {
				latitudine: palestra.latitudine,
				longitudine: palestra.longitudine
			});
			gpsCoord = coord;
			gpsDistanza = Math.round(geo.distanzaMetri);
			gpsStatus = 'demo';
			gpsMessage = `Posizione simulata entro ${SOGLIA_GEOFENCING_METRI} m (${gpsDistanza} m dalla palestra).`;
		} else if (esito === 'far') {
			gpsCoord = null;
			gpsDistanza = 155;
			gpsStatus = 'error';
			gpsMessage = `Simulazione: distanza di 155 m dalla palestra, oltre il limite di ${SOGLIA_GEOFENCING_METRI} m.`;
		} else {
			gpsCoord = null;
			gpsDistanza = null;
			gpsStatus = 'error';
			gpsMessage =
				'Simulazione: GPS non disponibile. L’invio resta bloccato, ma puoi continuare a consultare le palestre.';
		}
	}

	function handlePhotoChange(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		fotoUrl = '';
		fotoApprovata = false;
		fotoPending = false;
		if (!file) return;

		if (
			!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
			file.size > 5 * 1024 * 1024
		) {
			formError = 'Formato foto non valido: usa JPEG, PNG o WebP fino a 5 MB.';
			target.value = '';
			return;
		}

		formError = '';
		fotoPending = true;
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === 'string') {
				fotoUrl = reader.result;
			}
			fotoPending = false;
		};
		reader.onerror = () => {
			formError = 'Impossibile leggere il file selezionato.';
			fotoPending = false;
		};
		reader.readAsDataURL(file);
	}

	function rimuoviFoto() {
		fotoUrl = '';
		fotoApprovata = false;
		formError = '';
		if (fileInput) {
			fileInput.value = '';
			fileInput.focus();
		}
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!palestra || !utente) return;

		if (cooldownMs > 0) {
			formError = `Hai già segnalato questa palestra di recente. Attendi ${RATE_LIMIT_MINUTI} minuti tra un invio e l’altro.`;
			return;
		}
		if (affollamento === null) {
			formError = 'Seleziona il livello di affollamento complessivo (obbligatorio).';
			return;
		}
		if (noteNonConsentite) {
			formError =
				'Contenuto non consentito nelle note: rimuovi link, contatti o termini offensivi.';
			return;
		}
		if (fotoPending) {
			formError = 'Attendi il completamento del caricamento foto.';
			return;
		}
		if (fotoUrl && !fotoApprovata) {
			formError = 'Conferma che la foto rispetta la privacy degli altri frequentatori.';
			return;
		}
		if ((gpsStatus !== 'ok' && gpsStatus !== 'demo') || !gpsCoord) {
			formError =
				gpsStatus === 'error' ? gpsMessage : 'Verifica la posizione GPS prima di inviare.';
			return;
		}

		const esito = appStore.inviaSegnalazione({
			palestraId: palestra.id,
			latU: gpsCoord.latitudine,
			lonU: gpsCoord.longitudine,
			affollamento,
			microAree: valutazioniMicroAree,
			clima: parametriClima,
			note: note.trim() || undefined,
			fotoUrl: fotoUrl || undefined,
			gpsSimulato: gpsStatus === 'demo'
		});

		if (!esito.successo) {
			formError = esito.messaggio;
			return;
		}

		// eslint-disable-next-line svelte/no-navigation-without-resolve
		await goto(`${resolve('/profilo/storico')}?inviata=1`);
	}
</script>

<svelte:head>
	<title>{palestra ? `Segnala · ${palestra.nome}` : 'Segnala'} — Gym Report</title>
</svelte:head>

{#if !palestra}
	<Card class="mx-auto max-w-xl p-8 text-center">
		<h1 class="text-2xl font-extrabold">Palestra non trovata</h1>
		<Button href="/segnala" class="mt-4">Scegli una palestra</Button>
	</Card>
{:else if !utente}
	<Card class="mx-auto max-w-xl p-8 text-center">
		<h1 class="text-2xl font-extrabold">Accesso richiesto</h1>
		<p class="mt-2 text-sm text-muted-foreground">
			Accedi per inviare una segnalazione per {palestra.nome}.
		</p>
		<div class="mt-5 flex flex-wrap justify-center gap-2.5">
			<Button
				href={`/accedi?redirect=${encodeURIComponent(`/segnala/${encodeURIComponent(palestra.id)}`)}`}
			>
				Accedi o registrati
			</Button>
			<Button variant="secondary" onclick={() => appStore.accediDemo()}>Usa profilo demo</Button>
		</div>
	</Card>
{:else}
	<div class="mx-auto max-w-2xl">
		<PageHeader
			title="Nuova segnalazione"
			subtitle={`${palestra.nome} · ${palestra.indirizzo}, ${palestra.comune}`}
			backHref={`/palestre/${encodeURIComponent(palestra.id)}`}
			backLabel="Torna alla palestra"
		/>

		{#if cooldownMs > 0}
			<Card class="mb-4 border-[#ffd077]/40 p-4 text-sm font-semibold text-[#ffd077]">
				Hai già segnalato questa palestra di recente. Potrai inviare un nuovo aggiornamento tra {Math.ceil(
					cooldownMs / MINUTO_MS
				)} min.
			</Card>
		{/if}

		<form class="surface-card grid gap-6 p-5 sm:p-6" onsubmit={handleSubmit}>
			<!-- Affollamento complessivo (obbligatorio, RF-16) -->
			<fieldset>
				<legend class="mb-2.5 text-lg font-bold">
					Affollamento complessivo
					<span class="text-sm font-medium text-muted-foreground">(obbligatorio)</span>
				</legend>
				<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
					{#each LIVELLI_AFFOLLAMENTO as meta (meta.livello)}
						{@const active = livelloSelezionato === meta.livello}
						<button
							type="button"
							aria-pressed={active}
							onclick={() => selezionaLivelloRapido(meta.livello)}
							class={`flex min-h-14 flex-col items-start justify-center gap-1 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold ${
								active
									? 'border-lime bg-accent text-lime'
									: 'border-line bg-base/75 text-foreground hover:border-muted-foreground'
							}`}
						>
							<span class="flex items-center gap-2">
								<span class="size-2 rounded-full" style={`background-color: ${meta.colore}`}></span>
								{meta.label}
							</span>
							<span class="text-xs font-normal text-muted-foreground">~{meta.valoreDefault}%</span>
						</button>
					{/each}
				</div>

				{#if affollamento !== null && livelloSelezionato}
					<div class="mt-3 rounded-xl border border-line bg-base/70 px-4 py-3">
						<div class="flex items-center justify-between text-xs font-semibold">
							<span class="text-muted-foreground">Affina stima percentuale</span>
							<span style={`color: ${LIVELLO_META_MAP[livelloSelezionato].colore}`}>
								{affollamento}% · {LIVELLO_META_MAP[livelloSelezionato].label}
							</span>
						</div>
						<input
							type="range"
							min="0"
							max="100"
							step="1"
							bind:value={affollamento}
							aria-label="Percentuale affollamento complessivo"
							class="mt-2 w-full accent-lime"
						/>
					</div>
				{/if}
			</fieldset>

			<!-- Micro-aree facoltative -->
			<fieldset>
				<legend class="mb-2.5 flex items-center gap-2 text-sm font-bold">
					Micro-aree (facoltative)
					<Badge variant="lime">+5 XP</Badge>
				</legend>
				<div class="grid gap-3 sm:grid-cols-2">
					{#each palestra.microAree as area (area.id)}
						<label class="grid gap-1.5 text-sm font-semibold">
							{area.nome}
							<select
								bind:value={microAreaStati[area.tipo]}
								class="min-h-12 w-full rounded-xl border border-line bg-base/85 px-3.5 py-2.5 text-sm text-foreground"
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

			<!-- Microclima facoltativo -->
			<fieldset>
				<legend class="mb-2.5 flex items-center gap-2 text-sm font-bold">
					Condizioni ambientali (facoltative)
					<Badge variant="lime">+5 XP</Badge>
				</legend>
				<div class="grid gap-3 sm:grid-cols-3">
					{#each CAMPI_MICROCLIMA as campo (campo.key)}
						<label class="grid gap-1.5 text-sm font-semibold">
							{campo.label}
							<select
								bind:value={clima[campo.key]}
								class="min-h-12 w-full rounded-xl border border-line bg-base/85 px-3.5 py-2.5 text-sm text-foreground"
							>
								<option value={0}>Non indicato</option>
								{#each campo.opzioni as opzione, idx (opzione)}
									<option value={idx + 1}>{opzione}</option>
								{/each}
							</select>
						</label>
					{/each}
				</div>
			</fieldset>

			<!-- Note facoltative (UC-08 moderazione) -->
			<div>
				<label class="grid gap-1.5 text-sm font-semibold">
					Note (facoltative)
					<textarea
						bind:value={note}
						maxlength={300}
						placeholder="Es. Panche libere, climatizzazione ottima, corso in sala 2…"
						class="min-h-24 w-full rounded-xl border border-line bg-base/85 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground"
					></textarea>
				</label>
				<div class="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
					<span>Non inserire link, dati personali o linguaggio offensivo.</span>
					<span>{note.length}/300</span>
				</div>
				{#if noteNonConsentite}
					<p role="alert" class="mt-1.5 text-xs font-semibold text-destructive">
						Rilevato contenuto non consentito dal filtro di moderazione.
					</p>
				{/if}
			</div>

			<!-- Foto facoltativa (RNF-11) -->
			<div class="grid gap-2.5">
				<label class="grid gap-1.5 text-sm font-semibold">
					<span class="flex items-center gap-2">
						Foto dell’ambiente (facoltativa)
						<Badge variant="lime">+5 XP</Badge>
					</span>
					<input
						bind:this={fileInput}
						type="file"
						accept="image/jpeg,image/png,image/webp"
						onchange={handlePhotoChange}
						class="min-h-12 w-full rounded-xl border border-line bg-base/85 px-3.5 py-2.5 text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-accent file:px-3 file:py-1 file:text-xs file:font-bold file:text-lime"
					/>
				</label>

				{#if fotoPending}
					<p role="status" class="text-sm text-muted-foreground">Caricamento anteprima…</p>
				{/if}

				{#if fotoUrl}
					<div class="grid gap-2.5 rounded-xl border border-line bg-base/70 p-3">
						<img
							src={fotoUrl}
							alt="Anteprima foto allegata"
							class="h-36 w-full rounded-lg object-cover"
						/>
						<label class="flex min-h-10 items-center gap-2.5 text-xs sm:text-sm">
							<input
								type="checkbox"
								bind:checked={fotoApprovata}
								class="size-5 shrink-0 accent-lime"
							/>
							Confermo che la foto non ritrae persone riconoscibili o dati personali.
						</label>
						<Button variant="secondary" size="sm" class="justify-self-start" onclick={rimuoviFoto}>
							<Icon name="close" size={15} />
							Rimuovi foto
						</Button>
					</div>
				{/if}
			</div>

			<!-- Verifica Geofencing (UC-07 / RF-13..15 / RNF-10) -->
			<div class="rounded-xl border border-line bg-base/85 p-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<p class="flex items-center gap-2 text-sm font-bold">
						<Icon name="gps" size={18} class="text-lime" />
						Verifica della posizione (entro {SOGLIA_GEOFENCING_METRI} m)
					</p>
					{#if gpsDistanza !== null}
						<Badge variant={gpsStatus === 'error' ? 'destructive' : 'lime'}>
							{gpsDistanza} m
						</Badge>
					{/if}
				</div>

				<p
					role={gpsStatus === 'error' ? 'alert' : 'status'}
					class={`my-2.5 text-sm ${
						gpsStatus === 'error'
							? 'text-destructive'
							: gpsStatus === 'ok' || gpsStatus === 'demo'
								? 'text-lime'
								: 'text-muted-foreground'
					}`}
				>
					{gpsMessage ||
						'Per confermare che sei in palestra, verifica la tua posizione. Le tue coordinate non vengono salvate.'}
				</p>

				<div class="flex flex-wrap gap-2">
					<Button
						variant="secondary"
						disabled={gpsStatus === 'checking'}
						onclick={verificaPosizioneReale}
					>
						{#if gpsStatus === 'ok'}
							<Icon name="check" size={16} class="text-lime" />
						{:else}
							<Icon name="gps" size={16} />
						{/if}
						Verifica GPS reale
					</Button>
					<Button
						variant="ghost"
						class="text-lime underline"
						onclick={() => simulaPosizione('near')}
					>
						Simula entro 100 m
					</Button>
				</div>

				<details class="mt-2">
					<summary
						class="min-h-9 cursor-pointer py-1.5 text-xs font-semibold text-muted-foreground"
					>
						Simula scenari di errore GPS (per test)
					</summary>
					<div class="mt-2 flex flex-wrap gap-2">
						<Button variant="outline" size="sm" onclick={() => simulaPosizione('far')}>
							Simula fuori raggio (155 m)
						</Button>
						<Button variant="outline" size="sm" onclick={() => simulaPosizione('unavailable')}>
							Simula GPS non disponibile
						</Button>
					</div>
				</details>
			</div>

			<!-- Anteprima ricompensa XP (RF-18 / RF-19) -->
			<div class="rounded-xl border border-lime/25 bg-accent/60 p-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="flex items-center gap-2 text-sm font-bold text-lime">
						<Icon name="bolt" size={17} />
						Ricompensa stimata
					</span>
					<span class="text-lg font-extrabold text-lime">
						+{xpPreview.xpTotali} XP
						<span class="text-xs font-semibold text-muted-foreground">
							({xpPreview.moltiplicatore.toFixed(1)}×)
						</span>
					</span>
				</div>
				<p class="mt-1.5 text-xs text-muted-foreground">
					Base {xpPreview.xpBase} XP
					{#each xpPreview.vociBonus as voce (voce.label)}
						· +{voce.xp} XP {voce.label}
					{/each}
				</p>
			</div>

			<p class="text-xs text-muted-foreground">
				Puoi inviare 1 segnalazione ogni {RATE_LIMIT_MINUTI} minuti per la stessa palestra. Ogni segnalazione
				resta valida per {TTL_SEGNALAZIONE_MINUTI} minuti.
			</p>

			{#if formError}
				<p role="alert" class="text-sm font-semibold text-destructive">{formError}</p>
			{/if}

			<Button type="submit" size="lg" disabled={cooldownMs > 0} class="w-full">
				<Icon name="right" size={18} />
				Invia segnalazione (+{xpPreview.xpTotali} XP)
			</Button>
		</form>
	</div>
{/if}
