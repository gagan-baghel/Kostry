/**
 * The sign-in hint's CSS: while the session check is in flight, auth-dependent
 * UI renders a signed-in (`.auth-in`) and a signed-out (`.auth-out`) variant,
 * and this rule hides the one that does not match.
 *
 * It lives in a <style id="auth-hint"> in <head>, not in an attribute on
 * <html>: whenever React client-renders the root (instead of hydrating it), it
 * strips every attribute from <html>, which wiped the old `data-auth` marker
 * and painted the signed-out page for a signed-in reader. React leaves <style>
 * and <script> in <head> alone, so this survives any re-render.
 *
 * app/layout.tsx inlines the same logic (AUTH_HINT_SCRIPT) to run before first
 * paint; this module updates it once the session check has answered.
 */

export const AUTH_HINT_STYLE_ID = 'auth-hint';
export const AUTH_HINT_COOKIE = 'kostry_signed_in';

export const hintCss = (signedIn: boolean) =>
    signedIn ? '.auth-out{display:none!important}' : '.auth-in{display:none!important}';

/** Runs inline in <head> before first paint: reads the hint cookie and writes the rule. */
export const AUTH_HINT_SCRIPT = `try{var s=document.createElement('style');s.id='${AUTH_HINT_STYLE_ID}';s.textContent=/(?:^|;\\s*)${AUTH_HINT_COOKIE}=1(?:;|$)/.test(document.cookie)?'${hintCss(true)}':'${hintCss(false)}';document.head.appendChild(s)}catch(e){}`;

/** Point the hint at the answered session (after sign-in, sign-out, or a stale hint). */
export function applyAuthHint(signedIn: boolean) {
    let style = document.getElementById(AUTH_HINT_STYLE_ID);
    if (!style) {
        style = document.createElement('style');
        style.id = AUTH_HINT_STYLE_ID;
        document.head.appendChild(style);
    }
    style.textContent = hintCss(signedIn);
}
