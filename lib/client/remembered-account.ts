/**
 * The last Google account that signed in on this device, kept so the login
 * control can greet it ("Continue as Gagan") and hand Google the email as a
 * hint. Google's own personalised button does this from inside its iframe;
 * a custom control cannot read that, so it remembers for itself.
 *
 * Display data only, never a credential, and it never leaves the browser.
 */
export type RememberedAccount = { name: string; email: string };

const KEY = 'kostry:last-account';

export function getRememberedAccount(): RememberedAccount | null {
    try {
        const value = JSON.parse(window.localStorage.getItem(KEY) || 'null');
        return value && typeof value.email === 'string' && typeof value.name === 'string'
            ? { name: value.name, email: value.email }
            : null;
    } catch {
        return null;
    }
}

export function rememberAccount(user: { displayName?: string; email?: string } | null) {
    if (!user?.email) return;
    try {
        window.localStorage.setItem(KEY, JSON.stringify({ name: user.displayName || '', email: user.email }));
    } catch {
        // Private mode or storage disabled: the control just stays generic.
    }
}

export function forgetAccount() {
    try {
        window.localStorage.removeItem(KEY);
    } catch {
        return;
    }
}
