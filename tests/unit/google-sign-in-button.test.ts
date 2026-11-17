import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    effects: [] as Array<() => void | (() => void)>,
    container: { clientWidth: 260, innerHTML: '' },
    stateIndex: 0,
    resize: () => {},
    disconnect: vi.fn(),
    renderButton: vi.fn(),
}));
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useEffect: (effect: () => void | (() => void)) => state.effects.push(effect),
    useEffectEvent: (callback: unknown) => callback,
    useRef: () => ({ current: state.container }),
    useState: () => [state.stateIndex++ === 0, vi.fn()],
}));
vi.mock('@/lib/contexts/AuthContext', () => ({ useAuth: () => ({ googleLogin: vi.fn() }) }));
vi.mock('next/script', () => ({ default: () => null }));
vi.mock('next/link', () => ({ default: () => null }));

import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';

beforeEach(() => {
    vi.clearAllMocks();
    state.effects = [];
    state.stateIndex = 0;
    state.container = { clientWidth: 260, innerHTML: '' };
    vi.stubGlobal('window', {
        google: { accounts: { id: { initialize: vi.fn(), renderButton: state.renderButton } } },
    });
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(callback: () => void) {
                state.resize = callback;
            }
            observe() {
                return;
            }
            disconnect() {
                state.disconnect();
            }
        },
    );
});
afterEach(() => vi.unstubAllGlobals());

type TreeNode = { props?: { style?: { colorScheme?: string }; children?: unknown } } | null;

function findContainer(node: unknown): TreeNode {
    if (!node || typeof node !== 'object') return null;
    const element = node as NonNullable<TreeNode>;
    if (element.props?.style?.colorScheme) return element;
    for (const child of [element.props?.children].flat()) {
        const match = findContainer(child);
        if (match) return match;
    }
    return null;
}

describe('Google sign-in presentation', () => {
    it('isolates the iframe color scheme and uses the supported dark theme', () => {
        const tree = GoogleSignInButton({ clientId: 'test-client' });
        expect(findContainer(tree)?.props?.style?.colorScheme).toBe('light');
        state.effects[0]();
        expect(state.renderButton).toHaveBeenCalledWith(
            state.container,
            expect.objectContaining({ theme: 'filled_black', shape: 'pill', width: 260 }),
        );
    });

    it('resizes only when necessary, caps width, and cleans up on unmount', () => {
        GoogleSignInButton({ clientId: 'test-client' });
        const cleanup = state.effects[0]();
        state.resize();
        expect(state.renderButton).toHaveBeenCalledTimes(1);
        state.container.clientWidth = 500;
        state.resize();
        expect(state.renderButton).toHaveBeenLastCalledWith(state.container, expect.objectContaining({ width: 320 }));
        if (cleanup) cleanup();
        expect(state.disconnect).toHaveBeenCalledOnce();
        expect(state.container.innerHTML).toBe('');
    });

    it('does not initialize Google without a configured client', () => {
        expect(GoogleSignInButton({ clientId: null })).toBeNull();
        state.effects[0]();
        expect(state.renderButton).not.toHaveBeenCalled();
    });
});
