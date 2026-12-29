<script lang="ts">
	import { LIVELLO_META_MAP } from '#lib/domain/constants.ts';
	import type { LivelloAffollamento } from '#lib/types/domain.ts';

	interface Props {
		livello: LivelloAffollamento | null;
		indice?: number | null;
	}

	let { livello, indice = null }: Props = $props();

	let meta = $derived(livello ? LIVELLO_META_MAP[livello] : null);
	let dotColor = $derived(meta?.colore ?? 'var(--crowd-none)');
	let bgColor = $derived(meta?.bg ?? 'var(--crowd-none-bg)');
	let textColor = $derived(meta?.testo ?? 'var(--crowd-none-text)');
	let borderColor = $derived(meta?.bordo ?? 'var(--crowd-none-border)');
	let label = $derived(
		meta ? (indice !== null ? `${indice}% · ${meta.label}` : meta.label) : 'Nessun dato'
	);
</script>

<span
	style={`background-color: ${bgColor}; color: ${textColor}; border-color: ${borderColor}`}
	class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap tabular-nums"
>
	<span class="size-2 shrink-0 rounded-full" style={`background-color: ${dotColor}`}></span>
	{label}
</span>
