const STORAGE_KEY = 'gym-report-hero-hidden';

class HeroStore {
	hidden = $state(false);

	init(): void {
		if (typeof window === 'undefined') return;
		try {
			this.hidden = localStorage.getItem(STORAGE_KEY) === '1';
		} catch {
			this.hidden = false;
		}
	}

	setHidden(next: boolean): void {
		this.hidden = next;
		try {
			if (next) localStorage.setItem(STORAGE_KEY, '1');
			else localStorage.removeItem(STORAGE_KEY);
		} catch {
			// Ignora errori di storage in contesti ristretti
		}
	}
}

export const heroStore = new HeroStore();
