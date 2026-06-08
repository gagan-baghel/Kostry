import { describe, it, expect } from 'vitest';
import { safeJsonLd } from '@/lib/utils/json-ld';

describe('safeJsonLd', () => {
    it('escapes script-breakout characters in user-controlled fields', () => {
        const out = safeJsonLd({ name: '</script><img src=x onerror=alert(1)>' });
        expect(out).not.toContain('</script>');
        expect(out).not.toContain('<img');
        expect(out).toContain('\\u003c');
        expect(out).toContain('\\u003e');
    });

    it('escapes ampersands and line/paragraph separators', () => {
        const out = safeJsonLd({ a: 'x & y', b: '  ' });
        expect(out).toContain('\\u0026');
        expect(out).toContain('\\u2028');
        expect(out).toContain('\\u2029');
    });

    it('still parses back to the original object', () => {
        const obj = { name: 'A </script> title', nested: { x: 1 } };
        expect(JSON.parse(safeJsonLd(obj))).toEqual(obj);
    });
});
