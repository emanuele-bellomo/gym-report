import type { BeforeInstallPromptEvent } from '../../app.d.ts';

export type PwaPlatform =
	| 'native'
	| 'ios'
	| 'safari-desktop'
	| 'firefox-mobile'
	| 'firefox-desktop'
	| 'chromium-manual'
	| 'generic';

const DISMISSED_KEY = 'gym-report-pwa-install-dismissed';
const DISMISS_DAYS = 14;
const FALLBACK_DELAY_MS = 700;

function detectFallbackPlatform(): Exclude<PwaPlatform, 'native'> {
	const ua = navigator.userAgent;
	const isIos =
		/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
	if (isIos) return 'ios';

	const isFirefox = /firefox|fxios/i.test(ua);
	if (isFirefox) {
		return /android|mobile|tablet/i.test(ua) ? 'firefox-mobile' : 'firefox-desktop';
	}

	const isChromium = /chrome|chromium|crios|edg|opr|brave/i.test(ua) || 'chrome' in window;
	if (isChromium) return 'chromium-manual';

	if (/safari/i.test(ua)) return 'safari-desktop';

	return 'generic';
}

function isRunningStandalone(): boolean {
	return (
		window.matchMedia('(display-mode: standalone)').matches ||
		window.matchMedia('(display-mode: minimal-ui)').matches ||
		window.matchMedia('(display-mode: window-controls-overlay)').matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true
	);
}

class PwaStore {
	deferredPrompt = $state.raw<BeforeInstallPromptEvent | null>(null);
	installed = $state(false);
	dismissed = $state(true); // prudente: visibile solo dopo init() lato client
	ready = $state(false);
	fallbackPlatform = $state<Exclude<PwaPlatform, 'native'>>('generic');

	get platform(): PwaPlatform {
		return this.deferredPrompt !== null ? 'native' : this.fallbackPlatform;
	}

	/** Mostra il pop-up ai nuovi utenti su mobile, tablet e desktop se l'app non è già installata. */
	get shouldShow(): boolean {
		return this.ready && !this.installed && !this.dismissed;
	}

	init(): () => void {
		if (typeof window === 'undefined') return () => {};

		this.fallbackPlatform = detectFallbackPlatform();
		this.installed = isRunningStandalone();

		try {
			const stored = Number(localStorage.getItem(DISMISSED_KEY));
			this.dismissed = stored > 0 && Date.now() - stored < DISMISS_DAYS * 86_400_000;
		} catch {
			this.dismissed = false;
		}

		// Recupera l'evento se il browser lo ha già emesso prima del mount di Svelte
		const earlyPrompt = window.__pwaInstallPrompt;
		if (earlyPrompt) {
			this.deferredPrompt = earlyPrompt;
			window.__pwaInstallPrompt = null;
			this.ready = true;
		}

		let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
		if (!this.ready && !this.installed && !this.dismissed) {
			// Breve attesa per dare a Chromium il tempo di emettere beforeinstallprompt senza flash
			fallbackTimer = setTimeout(() => {
				this.ready = true;
				fallbackTimer = null;
			}, FALLBACK_DELAY_MS);
		}

		const onPrompt = (event: Event) => {
			event.preventDefault();
			this.deferredPrompt = event as BeforeInstallPromptEvent;
			window.__pwaInstallPrompt = null;
			if (fallbackTimer !== null) {
				clearTimeout(fallbackTimer);
				fallbackTimer = null;
			}
			this.ready = true;
		};

		const onInstalled = () => {
			this.installed = true;
			this.deferredPrompt = null;
			window.__pwaInstallPrompt = null;
		};

		window.addEventListener('beforeinstallprompt', onPrompt);
		window.addEventListener('appinstalled', onInstalled);
		return () => {
			if (fallbackTimer !== null) clearTimeout(fallbackTimer);
			window.removeEventListener('beforeinstallprompt', onPrompt);
			window.removeEventListener('appinstalled', onInstalled);
		};
	}

	async install(): Promise<void> {
		const prompt = this.deferredPrompt;
		if (!prompt) return;
		await prompt.prompt();
		const { outcome } = await prompt.userChoice;
		this.deferredPrompt = null;
		window.__pwaInstallPrompt = null;
		if (outcome === 'dismissed') this.dismiss();
	}

	dismiss(): void {
		this.dismissed = true;
		try {
			localStorage.setItem(DISMISSED_KEY, String(Date.now()));
		} catch {
			// Ignora errori di storage in contesti ristretti
		}
	}
}

export const pwaStore = new PwaStore();
