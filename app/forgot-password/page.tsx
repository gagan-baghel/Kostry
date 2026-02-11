'use client';

import { useEffect, useState } from 'react';
import { useAuth, useClerk, useSignIn, useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ForgotPasswordPage() {
    const router = useRouter();
    const { isSignedIn } = useAuth();
    const { user } = useUser();
    const { signOut } = useClerk();
    const { isLoaded, signIn, setActive } = useSignIn();

    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [successfulCreation, setSuccessfulCreation] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const persistResetIntent = (targetEmail: string) => {
        if (typeof window === 'undefined') return;
        sessionStorage.setItem('fp_reset_after_signout', '1');
        sessionStorage.setItem('fp_reset_email', targetEmail);
    };

    const consumeResetIntent = () => {
        if (typeof window === 'undefined') return null;
        const shouldReset = sessionStorage.getItem('fp_reset_after_signout') === '1';
        const storedEmail = sessionStorage.getItem('fp_reset_email') || '';
        if (shouldReset) {
            sessionStorage.removeItem('fp_reset_after_signout');
            return storedEmail;
        }
        return null;
    };

    useEffect(() => {
        if (isSignedIn && user?.primaryEmailAddress?.emailAddress) {
            setEmail(user.primaryEmailAddress.emailAddress);
            setError('');
        }
    }, [isSignedIn, user]);

    useEffect(() => {
        if (!isLoaded || !signIn || isSignedIn) return;
        const storedEmail = consumeResetIntent();
        if (!storedEmail) return;
        setEmail(storedEmail);
        void (async () => {
            await sendCode(storedEmail);
        })();
    }, [isLoaded, isSignedIn, signIn]);

    const sendCode = async (targetEmail: string) => {
        if (!signIn) {
            setError('Authentication is not ready yet.');
            return;
        }
        setLoading(true);
        setError('');
        try {
            await signIn.create({
                strategy: 'reset_password_email_code',
                identifier: targetEmail,
            });
            setSuccessfulCreation(true);
        } catch (err: any) {
            setError(err?.errors?.[0]?.message || err.message || 'Failed to send reset code.');
        } finally {
            setLoading(false);
        }
    };

    const handleSendCode = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isLoaded || !signIn) return;
        if (isSignedIn) {
            // Clerk requires no active session for reset_password_email_code
            const targetEmail = user?.primaryEmailAddress?.emailAddress || email;
            persistResetIntent(targetEmail);
            await signOut({ redirectUrl: '/forgot-password' });
            return;
        }
        await sendCode(email);
    };

    const handleReset = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isLoaded || !signIn) return;
        if (password !== confirmPassword) {
            setError("Passwords don't match.");
            return;
        }
        setLoading(true);
        setError('');
        try {
            const result = await signIn.attemptFirstFactor({
                strategy: 'reset_password_email_code',
                code,
                password,
            });
            if (result.status === 'complete' && result.createdSessionId) {
                await setActive({ session: result.createdSessionId });
                router.push('/');
                return;
            }
            setError('Reset requires additional verification.');
        } catch (err: any) {
            setError(err?.errors?.[0]?.message || err.message || 'Failed to reset password.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col items-center justify-center min-h-[85vh] px-3 sm:px-4">
                <div className="w-full max-w-md space-y-4 sm:space-y-6">
                    <div className="text-center">
                        <h1 className="text-3xl font-black text-foreground tracking-tight">Reset Password</h1>
                        <p className="text-muted-foreground mt-2 text-sm">
                            Enter your email to receive a verification code.
                        </p>
                    </div>

                    {!successfulCreation ? (
                        <form onSubmit={handleSendCode} className="space-y-4 bg-card/30 p-4 sm:p-6 rounded-2xl border border-border backdrop-blur-sm">
                            <div className="space-y-1.5">
                                <Label htmlFor="email" className="text-sm font-bold text-foreground">Email Address</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="name@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    disabled={isSignedIn}
                                    className="bg-background border-border h-11 rounded-xl px-4"
                                />
                            </div>

                            {error && (
                                <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-xl border border-destructive/20 font-medium">
                                    {error}
                                </div>
                            )}

                            <Button
                                type="submit"
                                className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl text-base shadow-lg shadow-primary/20"
                                disabled={loading}
                            >
                                {loading ? 'Sending...' : 'Send Code'}
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={handleReset} className="space-y-4 bg-card/30 p-4 sm:p-6 rounded-2xl border border-border backdrop-blur-sm">
                            <div className="space-y-1.5">
                                <Label htmlFor="code" className="text-sm font-bold text-foreground">Verification Code</Label>
                                <Input
                                    id="code"
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="123456"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    required
                                    className="bg-background border-border h-11 rounded-xl px-4"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="password" className="text-sm font-bold text-foreground">New Password</Label>
                                <Input
                                    id="password"
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    minLength={8}
                                    className="bg-background border-border h-11 rounded-xl px-4"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="confirmPassword" className="text-sm font-bold text-foreground">Confirm Password</Label>
                                <Input
                                    id="confirmPassword"
                                    type="password"
                                    placeholder="••••••••"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    required
                                    minLength={8}
                                    className="bg-background border-border h-11 rounded-xl px-4"
                                />
                            </div>

                            {error && (
                                <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-xl border border-destructive/20 font-medium">
                                    {error}
                                </div>
                            )}

                            <Button
                                type="submit"
                                className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl text-base shadow-lg shadow-primary/20"
                                disabled={loading}
                            >
                                {loading ? 'Resetting...' : 'Reset Password'}
                            </Button>
                        </form>
                    )}

                    {!isSignedIn && (
                        <div className="text-center text-sm text-muted-foreground">
                            Remembered your password?{' '}
                            <Link href="/login" className="text-primary font-bold hover:underline">
                                Log in
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </MainLayout>
    );
}
