<script lang="ts">
	interface Props {
		label?: string;
		fullscreen?: boolean;
	}

	let { label = 'Caricamento in corso…', fullscreen = true }: Props = $props();

	const uid = $props.id();
	const ecgPath = 'M10 64 H102 L112.8 38.8 L127.2 89.2 L138 64 H230';
</script>

<div
	role="status"
	aria-live="polite"
	aria-busy="true"
	class={[
		'ecg-loader flex flex-col items-center justify-center overflow-hidden px-6 select-none',
		fullscreen
			? 'fixed inset-0 z-50 backdrop-blur-md'
			: 'relative min-h-[60dvh] w-full rounded-[var(--radius-card)] py-12'
	]}
>
	<div aria-hidden="true" class="ecg-grid pointer-events-none absolute inset-0"></div>
	<div aria-hidden="true" class="ecg-aura pointer-events-none absolute"></div>

	<div class="relative flex flex-col items-center">
		<svg
			aria-hidden="true"
			viewBox="0 0 240 128"
			class="ecg-svg h-auto w-[228px] overflow-visible sm:w-[264px]"
			fill="none"
		>
			<defs>
				<linearGradient
					id={`${uid}-grad`}
					x1="10"
					y1="64"
					x2="230"
					y2="64"
					gradientUnits="userSpaceOnUse"
				>
					<stop offset="0%" stop-color="var(--ecg-line-start)" stop-opacity="0.18" />
					<stop offset="26%" stop-color="var(--ecg-line-start)" />
					<stop offset="56%" stop-color="var(--ecg-line-mid)" />
					<stop offset="100%" stop-color="var(--ecg-line-end)" />
				</linearGradient>

				<linearGradient
					id={`${uid}-fade-grad`}
					x1="0"
					y1="0"
					x2="240"
					y2="0"
					gradientUnits="userSpaceOnUse"
				>
					<stop offset="0%" stop-color="black" />
					<stop offset="12%" stop-color="white" />
					<stop offset="88%" stop-color="white" />
					<stop offset="100%" stop-color="black" />
				</linearGradient>

				<mask id={`${uid}-edge-mask`}>
					<rect x="0" y="0" width="240" height="128" fill={`url(#${uid}-fade-grad)`} />
				</mask>

				<filter id={`${uid}-glow`} x="-20%" y="-40%" width="140%" height="180%">
					<feGaussianBlur stdDeviation="3.4" result="blur" />
				</filter>
			</defs>

			<!-- Heartbeat pulse ring expanding from the rounded-square logo frame -->
			<g transform="translate(120 64)">
				<rect
					x="-52"
					y="-52"
					width="104"
					height="104"
					rx="28"
					class="ecg-pulse-ring"
					stroke="var(--ecg-ring)"
					stroke-width="2"
				/>
			</g>

			<!-- Rounded-square logo frame matching favicon geometry -->
			<rect
				x="68"
				y="12"
				width="104"
				height="104"
				rx="28"
				class="ecg-frame"
				fill="var(--ecg-frame-bg)"
				stroke="var(--ecg-frame-border)"
				stroke-width="1.5"
			/>

			<!-- Animated blue perimeter glint along the logo square -->
			<rect
				x="68"
				y="12"
				width="104"
				height="104"
				rx="28"
				pathLength="100"
				class="ecg-frame-trace"
				stroke="var(--ecg-line-mid)"
				stroke-width="2"
				stroke-linecap="round"
			/>

			<!-- Electrocardiogram waveform tracing the exact Gym Report pulse logo -->
			<g mask={`url(#${uid}-edge-mask)`}>
				<path
					d={ecgPath}
					stroke="var(--ecg-track)"
					stroke-width="3.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>

				<path
					d={ecgPath}
					pathLength="100"
					class="ecg-line-glow"
					stroke={`url(#${uid}-grad)`}
					stroke-width="6.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					filter={`url(#${uid}-glow)`}
				/>

				<path
					d={ecgPath}
					pathLength="100"
					class="ecg-line-core"
					stroke={`url(#${uid}-grad)`}
					stroke-width="3.6"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>

				<path
					d={ecgPath}
					pathLength="100"
					class="ecg-line-tip"
					stroke="var(--ecg-tip)"
					stroke-width="4.4"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</g>
		</svg>

		<div class="mt-4 flex flex-col items-center gap-1.5 text-center">
			<span class="text-lg font-extrabold tracking-[-0.025em] text-ink">
				Gym <span class="text-brand-text">Report</span>
			</span>
			<p class="flex items-center gap-2 text-sm font-medium text-ink-muted">
				<span aria-hidden="true" class="ecg-status-dot size-2 rounded-full bg-brand"></span>
				<span>{label}</span>
			</p>
		</div>
	</div>
</div>

<style>
	.ecg-loader {
		background-color: var(--ecg-backdrop);
	}

	.ecg-grid {
		background-image:
			linear-gradient(to right, var(--ecg-grid) 1px, transparent 1px),
			linear-gradient(to bottom, var(--ecg-grid) 1px, transparent 1px);
		background-size: 24px 24px;
		background-position: center;
		mask-image: radial-gradient(circle at center, black 0%, rgb(0 0 0 / 0.45) 38%, transparent 72%);
	}

	.ecg-aura {
		width: 220px;
		height: 220px;
		border-radius: 9999px;
		background: radial-gradient(circle, var(--ecg-aura) 0%, transparent 70%);
		animation: ecg-aura-breathe 1.75s cubic-bezier(0.4, 0, 0.2, 1) infinite;
	}

	.ecg-frame {
		filter: drop-shadow(0 14px 28px rgb(37 99 235 / 0.16));
	}

	.ecg-frame-trace {
		stroke-dasharray: 20 80;
		stroke-dashoffset: 0;
		opacity: 0.55;
		animation: ecg-border-orbit 3.5s linear infinite;
	}

	.ecg-pulse-ring {
		opacity: 0;
		transform: scale(1);
		animation: ecg-heartbeat-ring 1.75s cubic-bezier(0.22, 1, 0.36, 1) infinite;
	}

	.ecg-line-glow {
		stroke-dasharray: 44 120;
		stroke-dashoffset: 44;
		opacity: 0.72;
		animation: ecg-sweep-trace 1.75s cubic-bezier(0.37, 0, 0.63, 1) infinite;
	}

	.ecg-line-core {
		stroke-dasharray: 44 120;
		stroke-dashoffset: 44;
		animation: ecg-sweep-trace 1.75s cubic-bezier(0.37, 0, 0.63, 1) infinite;
	}

	.ecg-line-tip {
		stroke-dasharray: 2 162;
		stroke-dashoffset: 2;
		animation: ecg-sweep-tip 1.75s cubic-bezier(0.37, 0, 0.63, 1) infinite;
	}

	.ecg-status-dot {
		animation: ecg-dot-pulse 1.75s ease-in-out infinite;
	}

	@keyframes ecg-sweep-trace {
		0% {
			stroke-dashoffset: 44;
		}
		100% {
			stroke-dashoffset: -102;
		}
	}

	@keyframes ecg-sweep-tip {
		0% {
			stroke-dashoffset: 2;
		}
		100% {
			stroke-dashoffset: -144;
		}
	}

	@keyframes ecg-heartbeat-ring {
		0%,
		34% {
			opacity: 0;
			transform: scale(1);
		}
		42% {
			opacity: 0.65;
			transform: scale(1.03);
		}
		88%,
		100% {
			opacity: 0;
			transform: scale(1.24);
		}
	}

	@keyframes ecg-aura-breathe {
		0%,
		34%,
		100% {
			opacity: 0.65;
			transform: scale(0.95);
		}
		46% {
			opacity: 1;
			transform: scale(1.08);
		}
	}

	@keyframes ecg-border-orbit {
		from {
			stroke-dashoffset: 100;
		}
		to {
			stroke-dashoffset: 0;
		}
	}

	@keyframes ecg-dot-pulse {
		0%,
		34%,
		100% {
			opacity: 0.45;
			transform: scale(0.85);
		}
		46% {
			opacity: 1;
			transform: scale(1.2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ecg-line-core,
		.ecg-line-glow {
			stroke-dasharray: none;
			stroke-dashoffset: 0;
		}

		.ecg-line-tip,
		.ecg-pulse-ring,
		.ecg-frame-trace {
			opacity: 0;
		}

		.ecg-aura,
		.ecg-status-dot {
			opacity: 0.85;
			transform: none;
		}
	}
</style>
