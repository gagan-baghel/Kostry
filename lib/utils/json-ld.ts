/**
 * Safely serialize a JSON-LD object for embedding inside a
 * <script type="application/ld+json"> tag via dangerouslySetInnerHTML.
 *
 * SECURITY: JSON.stringify alone does NOT escape the characters that can break
 * out of a <script> element ("<", ">", "&", U+2028, U+2029). Because story and
 * chapter titles/descriptions are user-controlled and the app's CSP allows
 * 'unsafe-inline' scripts, an unescaped payload such as
 *   </script><img src=x onerror=alert(1)>
 * embedded in a title would execute as stored XSS. Escaping these characters as
 * unicode escape sequences keeps the JSON valid while making script breakout
 * impossible.
 */
export function safeJsonLd(data: unknown): string {
    return JSON.stringify(data)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}
