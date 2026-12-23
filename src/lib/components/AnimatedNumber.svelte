<script lang="ts">
	interface Props {
		value: number;
		duration?: number;
	}

	let { value, duration = 450 }: Props = $props();

	let display = $state(0);
	let lastShown = 0;

	$effect(() => {
		const target = value;
		if (typeof window === 'undefined') {
			display = target;
			lastShown = target;
			return;
		}

		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduced || target <= lastShown) {
			display = target;
			lastShown = target;
			return;
		}

		const startValue = lastShown;
		const startTime = performance.now();
		let rafId = 0;

		function tick(now: number) {
			const progress = Math.min(1, Math.max(0, (now - startTime) / duration));
			const eased = 1 - (1 - progress) ** 3;
			const next = Math.round(startValue + (target - startValue) * eased);
			display = next;
			lastShown = next;
			if (progress < 1) {
				rafId = requestAnimationFrame(tick);
			}
		}

		rafId = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(rafId);
	});
</script>

<span aria-hidden="true" class="tabular-nums">{display}</span>
<span class="sr-only">{value}</span>
