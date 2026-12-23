<script lang="ts">
	import GymCatalogSection from '#lib/components/GymCatalogSection.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Badge from '#lib/components/ui/badge/Badge.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';

	let searchInput: HTMLInputElement | undefined = $state();

	function focusSearch() {
		searchInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		searchInput?.focus({ preventScroll: true });
	}
</script>

<svelte:head>
	<title>Gym Report — Allenati al momento giusto</title>
</svelte:head>

<section
	class="surface-card relative isolate flex min-h-[310px] items-center overflow-hidden px-5 py-7 sm:px-9 lg:min-h-[350px] xl:px-10"
>
	<img
		src="/images/gym-hero.webp"
		alt=""
		class="absolute inset-0 -z-30 size-full object-cover object-[62%_45%] sm:object-[center_47%]"
	/>
	<div
		class="absolute inset-0 -z-20 bg-linear-to-r from-[#07111d] via-[#0a1e2c]/82 to-[#123241]/25 sm:via-[#0a1e2c]/58"
	></div>
	<div class="absolute inset-0 -z-10 bg-linear-to-t from-[#07111d]/70 to-transparent"></div>

	<div class="max-w-xl">
		<Badge variant="lime" class="mb-4 px-3 py-1.5 tracking-[.12em]">
			<span class="size-1.5 rounded-full bg-lime shadow-[0_0_10px_#bcff5280]"></span>
			MONITORAGGIO LIVE
		</Badge>
		<h1 class="text-[clamp(2.3rem,6.4vw,4.1rem)] leading-[.99] font-black tracking-[-.065em]">
			Allenati al<br />
			<span class="text-lime">momento giusto.</span>
		</h1>
		<p class="mt-4 max-w-[400px] text-sm leading-6 text-[#d5e4ed] sm:text-[15px]">
			Consulta in tempo reale affollamento, micro-aree e condizioni ambientali delle palestre in
			tutta Italia grazie ai report verificati dalla community.
		</p>
		<div class="mt-5 flex flex-wrap gap-2.5">
			<Button size="lg" onclick={focusSearch}>
				Esplora palestre
				<Icon name="right" size={18} />
			</Button>
			<Button variant="secondary" size="lg" href="/segnala">
				<Icon name="plus" size={18} />
				Invia un report
			</Button>
		</div>
	</div>
</section>

<GymCatalogSection bind:searchInput />
