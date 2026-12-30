export function etichettaCaricamentoDaPercorso(pathname: string | null | undefined): string {
	if (!pathname || pathname === '/') return 'Caricamento palestre…';
	if (pathname.startsWith('/mappa')) return 'Caricamento mappa…';
	if (pathname.startsWith('/palestre/')) return 'Caricamento palestra…';
	if (pathname.startsWith('/segnala/')) return 'Preparazione segnalazione…';
	if (pathname.startsWith('/progressi')) return 'Caricamento progressi…';
	if (pathname.startsWith('/profilo/storico')) return 'Caricamento storico…';
	if (pathname.startsWith('/profilo')) return 'Caricamento profilo…';
	if (pathname.startsWith('/accedi')) return 'Apertura accesso…';
	return 'Caricamento in corso…';
}

class LoadingStore {
	private streamCount = $state(0);
	private streamLabel = $state<string | null>(null);
	hasClientNavigated = $state(false);

	get isStreaming(): boolean {
		return this.streamCount > 0;
	}

	get activeLabel(): string | null {
		return this.streamLabel;
	}

	markClientNavigated(): void {
		this.hasClientNavigated = true;
	}

	beginStream(label?: string): () => void {
		this.streamCount += 1;
		if (label) {
			this.streamLabel = label;
		}
		let ended = false;
		return () => {
			if (ended) return;
			ended = true;
			this.streamCount = Math.max(0, this.streamCount - 1);
			if (this.streamCount === 0) {
				this.streamLabel = null;
			}
		};
	}
}

export const loadingStore = new LoadingStore();
