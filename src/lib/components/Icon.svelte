<script lang="ts">
	export type IconName =
		| 'pulse'
		| 'compass'
		| 'history'
		| 'user'
		| 'pin'
		| 'search'
		| 'right'
		| 'back'
		| 'chevron'
		| 'clock'
		| 'plus'
		| 'flame'
		| 'camera'
		| 'gps'
		| 'check'
		| 'gym'
		| 'bolt'
		| 'level'
		| 'flag'
		| 'settings'
		| 'logout'
		| 'trash'
		| 'close'
		| 'shield'
		| 'alert'
		| 'info'
		| 'dumbbell';

	interface Props {
		name: IconName;
		size?: number;
		class?: string;
	}

	let { name, size = 20, class: className = '' }: Props = $props();

	const paths: Record<Exclude<IconName, 'dumbbell'>, string> = {
		pulse: 'M2 12h5l3-7 4 14 3-7h5',
		compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4-14-2 6-6 2 2-6 6-2Z',
		history: 'M3 12a9 9 0 1 1 2.5 6.2M3 4v8h8m1-5v5l3 2',
		user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
		pin: 'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
		search: 'm21 21-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
		right: 'M4 12h15m-6-6 6 6-6 6',
		back: 'M20 12H5m6 6-6-6 6-6',
		chevron: 'm9 18 6-6-6-6',
		clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-5v5l3 2',
		plus: 'M12 5v14M5 12h14',
		flame: 'M12 22a7 7 0 0 0 7-7c0-4-2-7-4-9 0 4-2 4-2 4 0-4-2-7-3-8 0 4-1 6-3 8a7 7 0 0 0 5 12Z',
		camera: 'M3 6h4l2-3h6l2 3h4v15H3V6Zm13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
		gps: 'M12 2v4m0 12v4M2 12h4m12 0h4m-3 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-7 0h.01',
		check: 'm4 12 5 5L20 6',
		gym: 'm6 7-3 3 11 11 3-3L6 7Zm4-4L7 6l11 11 3-3L10 3Zm-1 12 6-6',
		bolt: 'm13 2-9 12h7l-1 8 10-12h-7l1-8Z',
		level: 'M4 19h5v-5h5V9h6M16 5h4v4',
		flag: 'M5 22V3m0 1c5-4 9 4 15 0v11c-6 4-10-4-15 0',
		settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
		logout: 'M10 4H4v16h6m4-13 5 5-5 5m-6-5h11',
		trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
		close: 'm6 6 12 12M18 6 6 18',
		shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
		alert:
			'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
		info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-10v4m0-8h.01'
	};
</script>

{#if name === 'dumbbell'}
	<svg
		class={className}
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.65"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M2 12h2m16 0h2M8 12h8" />
		<rect x="4" y="6" width="4" height="12" rx="1.35" />
		<rect x="16" y="6" width="4" height="12" rx="1.35" />
	</svg>
{:else}
	<svg
		class={className}
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d={paths[name]} />
	</svg>
{/if}
