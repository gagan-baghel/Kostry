import { describe, expect, it } from 'vitest';
import { AUTH_HINT_SCRIPT, AUTH_HINT_STYLE_ID } from '@/lib/client/auth-hint';

/** Runs the real inline script against a minimal document and returns the CSS it injected. */
function runHintScript(cookie: string) {
    const appended: { id?: string; textContent?: string }[] = [];
    const document = {
        cookie,
        createElement: () => ({}) as { id?: string; textContent?: string },
        head: { appendChild: (node: { id?: string; textContent?: string }) => appended.push(node) },
    };
    new Function('document', AUTH_HINT_SCRIPT)(document);
    return appended;
}

describe('pre-paint auth hint script', () => {
    it('hides the signed-out variants when the hint says signed in', () => {
        const [style] = runHintScript('theme=dark; kostry_signed_in=1');
        expect(style).toMatchObject({ id: AUTH_HINT_STYLE_ID, textContent: '.auth-out{display:none!important}' });
    });
    it('hides the signed-in variants otherwise', () => {
        for (const cookie of ['', 'kostry_signed_in=', 'kostry_signed_in=10', 'x_kostry_signed_in=1']) {
            expect(runHintScript(cookie)[0].textContent).toBe('.auth-in{display:none!important}');
        }
    });
});
