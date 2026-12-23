<script lang="ts">
	import { LIVELLO_META_MAP } from '#lib/domain/constants.ts';
	import type { LivelloAffollamento } from '#lib/types/domain.ts';

	interface Props {
		livello: LivelloAffollamento | null;
		indice?: number | null;
	}

	let { livello, indice = null }: Props = $props();

	let meta = $derived(livello ? LIVELLO_META_MAP[livello] : null);
	let color = $derived(meta?.colore ?? '#a8bccb');
	let label = $derived(
		meta ? (indice !== null ? `${indice}% · ${meta.label}` : meta.label) : 'Nessun dato'
	);
</script>

<span
	style={`color: ${color}`}
	class="inline-flex items-center gap-2 rounded-full border border-current/35 bg-[#09131d]/95 px-2.5 py-1.5 text-xs font-bold whitespace-nowrap"
>
	<span class="size-1.5 shrink-0 rounded-full bg-current"></span>
	{label}
</span>
