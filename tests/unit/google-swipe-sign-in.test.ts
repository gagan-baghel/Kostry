import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ requestCode: vi.fn(), initCodeClient: vi.fn(), googleLogin: vi.fn() }));
vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    useRef: (value: unknown) => ({ current: value }),
    useState: (value: unknown) => [value, vi.fn()],
}));
vi.mock('@/lib/contexts/AuthContext', () => ({ useAuth: () => ({ googleLogin: mocks.googleLogin }) }));
import { GoogleSwipeSignIn } from '@/components/auth/GoogleSwipeSignIn';
import { isCompletedLoginGesture } from '@/lib/client/swipe-login';

beforeEach(() => {
    vi.clearAllMocks();
    mocks.initCodeClient.mockReturnValue({ requestCode: mocks.requestCode });
    vi.stubGlobal('window', { google: { accounts: { oauth2: { initCodeClient: mocks.initCodeClient } } } });
});
afterEach(() => vi.unstubAllGlobals());

function control(ready = true, onError = vi.fn(), onSuccess = vi.fn()) {
    const tree = GoogleSwipeSignIn({ clientId: 'client', ready, onError, onSuccess });
    return tree.props.children[0].props;
}
function pointer(clientX: number, clientY = 0) {
    return {
        clientX,
        clientY,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        target: { closest: () => true },
        currentTarget: { clientWidth: 320, setPointerCapture: vi.fn() },
    };
}

describe('tap or swipe Google login', () => {
    it('opens Google once for taps and ignores concurrent attempts', () => {
        const button = control();
        button.onClick({ detail: 1 });
        button.onClick({ detail: 1 });
        expect(mocks.requestCode).toHaveBeenCalledTimes(1);
    });
    it('opens Google on a completed swipe without a second tap', () => {
        const button = control();
        button.onPointerDown(pointer(0));
        button.onPointerMove(pointer(250));
        button.onPointerUp(pointer(250));
        button.onClick({ detail: 1 });
        expect(mocks.requestCode).toHaveBeenCalledTimes(1);
    });
    it('does not log in on incomplete swipes', () => {
        const button = control();
        button.onPointerDown(pointer(0));
        button.onPointerUp(pointer(80));
        button.onClick({ detail: 1 });
        expect(mocks.requestCode).not.toHaveBeenCalled();
    });
    it('cancels scrolling gestures but still accepts keyboard activation', () => {
        const button = control();
        button.onPointerDown(pointer(0));
        button.onPointerCancel();
        button.onPointerUp(pointer(250));
        expect(mocks.requestCode).not.toHaveBeenCalled();
        button.onClick({ detail: 0 });
        expect(mocks.requestCode).toHaveBeenCalledTimes(1);
    });
    it('allows a tap on the draggable logo', () => {
        const button = control();
        button.onPointerDown(pointer(40));
        button.onPointerUp(pointer(42));
        button.onClick({ detail: 1 });
        expect(mocks.requestCode).toHaveBeenCalledTimes(1);
    });
    it('does not activate before the Google library is ready', () => {
        control(false).onClick({ detail: 0 });
        expect(mocks.requestCode).not.toHaveBeenCalled();
    });
    it('recovers from blocked or closed popups', () => {
        const onError = vi.fn();
        const button = control(true, onError);
        button.onClick({ detail: 1 });
        mocks.initCodeClient.mock.calls[0][0].error_callback({ type: 'popup_closed' });
        expect(onError).toHaveBeenLastCalledWith(expect.stringContaining('canceled'));
        button.onClick({ detail: 1 });
        expect(mocks.requestCode).toHaveBeenCalledTimes(2);
    });
    it('passes the code into the existing account/session flow', async () => {
        const onSuccess = vi.fn();
        mocks.googleLogin.mockResolvedValue({ wasCreated: false, needsOnboarding: false });
        control(true, vi.fn(), onSuccess).onClick({ detail: 0 });
        await mocks.initCodeClient.mock.calls[0][0].callback({ code: 'single-use-code' });
        expect(mocks.googleLogin).toHaveBeenCalledWith({ code: 'single-use-code' });
        expect(onSuccess).toHaveBeenCalledWith({ wasCreated: false, needsOnboarding: false });
    });
    it('rejects vertical, leftward, nonfinite, and short swipes', () => {
        expect(isCompletedLoginGesture(230, 70, 264)).toBe(false);
        expect(isCompletedLoginGesture(-250, 0, 264)).toBe(false);
        expect(isCompletedLoginGesture(100, 0, 264)).toBe(false);
        expect(isCompletedLoginGesture(NaN, 0, 264)).toBe(false);
        expect(isCompletedLoginGesture(230, 0, 264)).toBe(true);
    });
});

describe('remembered account on the slider', () => {
    const account = { name: 'Gagan Baghel', email: 'reader@example.com' };

    it('greets the returning reader and hands Google their email as a hint', () => {
        const tree = GoogleSwipeSignIn({ clientId: 'client', ready: true, account });
        const button = tree.props.children[0].props;
        expect(button['aria-label']).toBe('Continue as Gagan with Google');
        button.onClick({ detail: 0 });
        expect(mocks.initCodeClient).toHaveBeenCalledWith(
            expect.objectContaining({ login_hint: 'reader@example.com' }),
        );
    });

    it('sends no hint for a first-time visitor', () => {
        control().onClick({ detail: 0 });
        expect(mocks.initCodeClient.mock.calls[0][0]).not.toHaveProperty('login_hint');
    });
});
