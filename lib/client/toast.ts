/**
 * One-line confirmation ("Link copied") without a toast library or a provider.
 * ponytail: single message, fixed style. Reach for a real toast component when
 * the app needs queues, actions or variants.
 */
export function toast(message: string) {
    document.getElementById('kostry-toast')?.remove();
    const el = document.createElement('div');
    el.id = 'kostry-toast';
    el.setAttribute('role', 'status');
    el.textContent = message;
    el.className =
        'fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] rounded-full bg-foreground text-background px-4 py-2 text-sm font-medium shadow-lg pointer-events-none';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2200);
}
