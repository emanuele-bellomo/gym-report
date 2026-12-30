<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import 'leaflet/dist/leaflet.css';
	import type * as Leaflet from 'leaflet';
	import Icon from './Icon.svelte';
	import { LIVELLO_META_MAP, RAGGIO_RICERCA_KM } from '#lib/domain/constants.ts';
	import { themeStore } from '#lib/stores/theme.svelte.ts';
	import type { CoordinateGPS, RisultatoRicercaPalestra } from '#lib/types/domain.ts';

	interface Props {
		risultati: RisultatoRicercaPalestra[];
		selectedId: string | null;
		posizione?: CoordinateGPS | null;
		onSelect: (palestraId: string) => void;
	}

	let { risultati, selectedId, posizione = null, onSelect }: Props = $props();

	const ITALY_CENTER: [number, number] = [42.5, 12.5];
	const ITALY_ZOOM = 6;

	const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
	const OSM_ATTRIBUTION =
		'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

	let leafletModule: typeof Leaflet | null = $state.raw(null);
	let mapInstance: Leaflet.Map | null = $state.raw(null);

	let markersLayer: Leaflet.LayerGroup | null = null;
	let userLayer: Leaflet.LayerGroup | null = null;
	let lastBoundsSignature = '';
	let lastFocusedId: string | null = null;
	let hadPosizione = false;

	function prefersReducedMotion(): boolean {
		return (
			typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
		);
	}

	function createPinIcon(
		L: typeof Leaflet,
		item: RisultatoRicercaPalestra,
		isSelected: boolean
	): Leaflet.DivIcon {
		const meta =
			!item.stato.assenzaDatiRecenti && item.stato.livelloAttuale
				? LIVELLO_META_MAP[item.stato.livelloAttuale]
				: null;
		const fill = meta?.colore ?? 'var(--crowd-none)';
		const label =
			!item.stato.assenzaDatiRecenti && item.stato.indiceAggregato !== null
				? `${item.stato.indiceAggregato}%`
				: '—';

		return L.divIcon({
			className: 'gym-pin-wrapper',
			html: `<div class="gym-pin${isSelected ? ' gym-pin-selected' : ''}" style="--pin-color:${fill}"><span>${label}</span></div>`,
			iconSize: isSelected ? [46, 46] : [40, 40],
			iconAnchor: isSelected ? [23, 44] : [20, 38],
			tooltipAnchor: [0, -38]
		});
	}

	function buildTooltipContent(item: RisultatoRicercaPalestra): HTMLElement {
		const wrapper = document.createElement('div');
		wrapper.className = 'gym-map-tooltip-body';

		const title = document.createElement('strong');
		title.textContent = item.palestra.nome;
		wrapper.append(title);

		const sub = document.createElement('span');
		const meta =
			!item.stato.assenzaDatiRecenti && item.stato.livelloAttuale
				? LIVELLO_META_MAP[item.stato.livelloAttuale]
				: null;
		sub.textContent =
			meta && item.stato.indiceAggregato !== null
				? `${item.stato.indiceAggregato}% · ${meta.label}`
				: 'Nessun dato recente';
		wrapper.append(sub);

		return wrapper;
	}

	function fitAllMarkers(animate = true) {
		if (!mapInstance || !leafletModule) return;
		const L = leafletModule;
		const points: [number, number][] = risultati.map((r) => [
			r.palestra.latitudine,
			r.palestra.longitudine
		]);
		if (posizione) {
			points.push([posizione.latitudine, posizione.longitudine]);
		}

		if (points.length === 0) {
			mapInstance.setView(ITALY_CENTER, ITALY_ZOOM, {
				animate: animate && !prefersReducedMotion()
			});
			return;
		}

		if (points.length === 1) {
			mapInstance.setView(points[0], 13, {
				animate: animate && !prefersReducedMotion()
			});
			return;
		}

		const bounds = L.latLngBounds(points);
		mapInstance.fitBounds(bounds, {
			padding: [42, 42],
			maxZoom: 13,
			animate: animate && !prefersReducedMotion()
		});
	}

	const attachMap: Attachment<HTMLDivElement> = (element) => {
		let cancelled = false;
		let localMap: Leaflet.Map | null = null;

		void import('leaflet').then((mod) => {
			if (cancelled) return;
			const L = mod.default ?? mod;

			localMap = L.map(element, {
				center: ITALY_CENTER,
				zoom: ITALY_ZOOM,
				zoomControl: true,
				scrollWheelZoom: true
			});

			L.tileLayer(OSM_TILE_URL, {
				attribution: OSM_ATTRIBUTION,
				maxZoom: 19
			}).addTo(localMap);

			markersLayer = L.layerGroup().addTo(localMap);
			userLayer = L.layerGroup().addTo(localMap);

			leafletModule = L;
			mapInstance = localMap;
		});

		return () => {
			cancelled = true;
			markersLayer = null;
			userLayer = null;
			lastBoundsSignature = '';
			lastFocusedId = null;
			hadPosizione = false;
			if (localMap) {
				localMap.remove();
			}
			mapInstance = null;
			leafletModule = null;
		};
	};

	// Sync gym markers and fit bounds when filtered results change
	$effect(() => {
		const L = leafletModule;
		const map = mapInstance;
		const layer = markersLayer;
		const items = risultati;
		const activeId = selectedId;
		if (!L || !map || !layer) return;

		layer.clearLayers();

		for (const item of items) {
			const isSelected = item.palestra.id === activeId;
			const marker = L.marker([item.palestra.latitudine, item.palestra.longitudine], {
				icon: createPinIcon(L, item, isSelected),
				zIndexOffset: isSelected ? 500 : 0,
				title: item.palestra.nome,
				keyboard: true
			});

			marker.bindTooltip(buildTooltipContent(item), {
				direction: 'top',
				opacity: 1,
				className: 'gym-map-tooltip'
			});

			marker.on('click', () => {
				onSelect(item.palestra.id);
			});

			marker.addTo(layer);
		}

		const signature = items.map((r) => r.palestra.id).join('|');
		if (signature !== lastBoundsSignature) {
			const isInitial = lastBoundsSignature === '';
			lastBoundsSignature = signature;
			if (!activeId || !items.some((r) => r.palestra.id === activeId)) {
				fitAllMarkers(!isInitial);
			}
		}
	});

	// Smoothly pan/zoom to the selected gym
	$effect(() => {
		const map = mapInstance;
		const activeId = selectedId;
		if (!map) return;
		if (!activeId) {
			lastFocusedId = null;
			return;
		}
		if (activeId === lastFocusedId) return;

		const target = risultati.find((r) => r.palestra.id === activeId);
		if (!target) return;

		lastFocusedId = activeId;
		const nextZoom = Math.max(map.getZoom(), 13);
		const coords: [number, number] = [target.palestra.latitudine, target.palestra.longitudine];

		if (prefersReducedMotion()) {
			map.setView(coords, nextZoom, { animate: false });
		} else {
			map.flyTo(coords, nextZoom, { duration: 0.55 });
		}
	});

	// Sync user GPS marker and search radius circle
	$effect(() => {
		const L = leafletModule;
		const map = mapInstance;
		const layer = userLayer;
		const pos = posizione;
		if (!L || !map || !layer) return;

		layer.clearLayers();
		if (!pos) {
			if (hadPosizione) {
				hadPosizione = false;
				untrack(() => fitAllMarkers(true));
			}
			return;
		}

		hadPosizione = true;
		const latlng: [number, number] = [pos.latitudine, pos.longitudine];

		L.circle(latlng, {
			radius: RAGGIO_RICERCA_KM * 1000,
			color: '#2563eb',
			weight: 1.5,
			opacity: 0.45,
			fillColor: '#2563eb',
			fillOpacity: 0.08,
			interactive: false
		}).addTo(layer);

		L.circleMarker(latlng, {
			radius: 7,
			color: '#ffffff',
			weight: 2.5,
			fillColor: '#2563eb',
			fillOpacity: 1
		})
			.bindTooltip('La tua posizione', { direction: 'top', className: 'gym-map-tooltip' })
			.addTo(layer);

		untrack(() => fitAllMarkers(true));
	});
</script>

<div class="surface-card relative isolate z-0 h-full w-full overflow-hidden">
	<div
		{@attach attachMap}
		data-map-theme={themeStore.resolved}
		class="gym-leaflet-canvas h-full w-full"
		role="region"
		aria-label="Mappa interattiva delle palestre"
	></div>

	{#if !mapInstance}
		<div
			class="pointer-events-none absolute inset-0 flex items-center justify-center bg-surface-subtle/80 text-sm font-medium text-ink-muted"
		>
			Caricamento mappa…
		</div>
	{/if}

	<button
		type="button"
		onclick={() => fitAllMarkers(true)}
		aria-label="Inquadra tutte le palestre sulla mappa"
		title="Inquadra tutte le palestre"
		class="absolute top-3 right-3 z-[450] inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface/95 px-3 text-xs font-semibold text-ink shadow-sm backdrop-blur-sm hover:border-border-strong hover:bg-surface-subtle"
	>
		<Icon name="compass" size={15} class="text-brand-text" />
		<span>Inquadra tutte</span>
	</button>
</div>

<style>
	.gym-leaflet-canvas {
		background-color: var(--bg-surface-subtle);
		font-family: var(--font-ui);
	}

	.gym-leaflet-canvas[data-map-theme='dark'] :global(.leaflet-tile-pane) {
		filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(92%) saturate(75%);
	}

	.gym-leaflet-canvas :global(.gym-pin-wrapper) {
		background: transparent;
		border: none;
	}

	.gym-leaflet-canvas :global(.gym-pin) {
		position: relative;
		display: grid;
		place-items: center;
		width: 40px;
		height: 32px;
		border-radius: 9999px;
		background-color: var(--pin-color);
		border: 2.5px solid #ffffff;
		color: #ffffff;
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		line-height: 1;
		box-shadow: 0 4px 12px rgb(0 0 0 / 0.28);
		transition:
			transform 150ms ease-out,
			box-shadow 150ms ease-out;
	}

	.gym-leaflet-canvas :global(.gym-pin::after) {
		content: '';
		position: absolute;
		bottom: -6px;
		left: 50%;
		transform: translateX(-50%);
		border-left: 5px solid transparent;
		border-right: 5px solid transparent;
		border-top: 6px solid var(--pin-color);
	}

	.gym-leaflet-canvas :global(.gym-pin:hover) {
		transform: translateY(-2px) scale(1.06);
	}

	.gym-leaflet-canvas :global(.gym-pin-selected) {
		width: 46px;
		height: 36px;
		font-size: 12px;
		transform: scale(1.08);
		box-shadow:
			0 0 0 3px var(--focus-ring),
			0 8px 18px rgb(0 0 0 / 0.36);
	}

	.gym-leaflet-canvas :global(.gym-map-tooltip) {
		border-radius: var(--radius-control);
		border: 1px solid var(--border-default);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		box-shadow: var(--shadow-elevated);
		padding: 6px 10px;
	}

	.gym-leaflet-canvas :global(.gym-map-tooltip::before) {
		border-top-color: var(--bg-surface);
	}

	.gym-leaflet-canvas :global(.gym-map-tooltip-body) {
		display: flex;
		flex-direction: column;
		gap: 1px;
		font-family: var(--font-ui);
	}

	.gym-leaflet-canvas :global(.gym-map-tooltip-body strong) {
		font-size: 12px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.gym-leaflet-canvas :global(.gym-map-tooltip-body span) {
		font-size: 11px;
		font-weight: 500;
		color: var(--text-muted);
	}

	.gym-leaflet-canvas :global(.leaflet-control-zoom) {
		border: 1px solid var(--border-default) !important;
		border-radius: var(--radius-control) !important;
		overflow: hidden;
		box-shadow: var(--shadow-card) !important;
	}

	.gym-leaflet-canvas :global(.leaflet-control-zoom a) {
		background-color: var(--bg-surface) !important;
		color: var(--text-primary) !important;
		border-bottom-color: var(--border-subtle) !important;
	}

	.gym-leaflet-canvas :global(.leaflet-control-zoom a:hover) {
		background-color: var(--bg-surface-subtle) !important;
	}

	.gym-leaflet-canvas :global(.leaflet-control-attribution) {
		background-color: color-mix(in srgb, var(--bg-surface) 82%, transparent) !important;
		color: var(--text-muted) !important;
		font-size: 10px;
	}

	.gym-leaflet-canvas :global(.leaflet-control-attribution a) {
		color: var(--brand-text) !important;
	}
</style>
