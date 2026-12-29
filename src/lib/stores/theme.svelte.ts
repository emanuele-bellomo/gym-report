export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'gym-report-theme';

class ThemeStore {
	preference = $state<ThemePreference>('system');
	systemDark = $state<boolean>(false);

	get resolved(): ResolvedTheme {
		if (this.preference === 'light') return 'light';
		if (this.preference === 'dark') return 'dark';
		return this.systemDark ? 'dark' : 'light';
	}

	init(): () => void {
		if (typeof window === 'undefined') return () => {};

		const media = window.matchMedia('(prefers-color-scheme: dark)');
		this.systemDark = media.matches;

		try {
			const stored = localStorage.getItem(STORAGE_KEY);
			if (stored === 'light' || stored === 'dark') {
				this.preference = stored;
				document.documentElement.dataset.theme = stored;
			} else {
				this.preference = 'system';
				delete document.documentElement.dataset.theme;
			}
		} catch {
			this.preference = 'system';
		}

		const handleChange = (event: MediaQueryListEvent) => {
			this.systemDark = event.matches;
		};

		media.addEventListener('change', handleChange);
		return () => media.removeEventListener('change', handleChange);
	}

	setPreference(next: ThemePreference): void {
		this.preference = next;
		if (typeof document !== 'undefined') {
			if (next === 'system') {
				delete document.documentElement.dataset.theme;
			} else {
				document.documentElement.dataset.theme = next;
			}
		}
		try {
			if (next === 'system') {
				localStorage.removeItem(STORAGE_KEY);
			} else {
				localStorage.setItem(STORAGE_KEY, next);
			}
		} catch {
			// Ignore storage errors in restricted contexts
		}
	}

	setTheme(next: ResolvedTheme): void {
		this.setPreference(next);
	}

	toggle(): void {
		this.setTheme(this.resolved === 'dark' ? 'light' : 'dark');
	}
}

export const themeStore = new ThemeStore();
