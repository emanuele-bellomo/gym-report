<script lang="ts">
	export type IconName =
		| 'pulse'
		| 'compass'
		| 'map'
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
		| 'dumbbell'
		| 'sun'
		| 'moon'
		| 'star'
		| 'starFilled'
		| 'users'
		| 'locker'
		| 'refresh'
		| 'external'
		| 'circle'
		| 'eye'
		| 'eyeOff'
		| 'chevronLeft'
		| 'chevronUp'
		| 'chevronDown';

	interface Props {
		name: IconName;
		size?: number;
		class?: string;
	}

	let { name, size = 20, class: className = '' }: Props = $props();

	const paths: Record<Exclude<IconName, 'dumbbell' | 'starFilled'>, string> = {
		pulse: 'M2 12h5l3-7 4 14 3-7h5',
		compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4-14-2 6-6 2 2-6 6-2Z',
		map: 'M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Zm6-2.5v13.5m6-11v13.5',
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
		info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-10v4m0-8h.01',
		sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41',
		moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z',
		star: 'm12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z',
		users:
			'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m7-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm13 14v-2a4 4 0 0 0-3-3.87m-4-12a4 4 0 0 1 0 7.75',
		locker: 'M4 4h16v16H4V4Zm8 0v16M7 8h2m6 0h2M7 12h2m6 0h2',
		refresh: 'M21 12a9 9 0 1 1-2.64-6.36L21 8m0-5v5h-5',
		external: 'M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
		circle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
		eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
		eyeOff:
			'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-3.2 4.3M6.6 6.6A18.7 18.7 0 0 0 2 12s3.5 7 10 7c1.6 0 3.1-.4 4.4-1',
		chevronLeft: 'm15 18-6-6 6-6',
		chevronUp: 'm18 15-6-6-6 6',
		chevronDown: 'm6 9 6 6 6-6'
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
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M2 12h2m16 0h2M8 12h8" />
		<rect x="4" y="6" width="4" height="12" rx="1.35" />
		<rect x="16" y="6" width="4" height="12" rx="1.35" />
	</svg>
{:else if name === 'starFilled'}
	<svg
		class={className}
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="currentColor"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path
			d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z"
		/>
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
