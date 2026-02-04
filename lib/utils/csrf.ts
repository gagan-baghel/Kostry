export function getCsrfToken(): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(/(?:^|; )kostry_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

export function withCsrf(headers: HeadersInit = {}): HeadersInit {
    const token = getCsrfToken();
    if (!token) return headers;
    return {
        ...headers,
        'x-csrf-token': token,
    };
}
