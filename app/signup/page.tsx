'use client';

import { useState, useEffect, useMemo } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useSignUp, useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Loader2 } from 'lucide-react';
import { calculateAgeFromDob, parseDobInput } from '@/lib/utils/age';

export default function SignupPage() {
    const { user } = useAuth();
    const router = useRouter();
    const { signUp, isLoaded, setActive } = useSignUp();
    const { isSignedIn, isLoaded: userLoaded } = useUser();
    const totalSteps = 3;
    const [step, setStep] = useState(0);
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [dob, setDob] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [verifying, setVerifying] = useState(false);
    const [verificationCode, setVerificationCode] = useState('');

    useEffect(() => {
        if (user) {
            router.push('/');
        }
    }, [user, router]);

    useEffect(() => {
        if (userLoaded && isSignedIn) {
            router.push('/');
        }
    }, [isSignedIn, router, userLoaded]);

    useEffect(() => {
        if (!isLoaded || !signUp) return;
        const needsEmailVerification =
            signUp.status === 'missing_requirements' &&
            Array.isArray(signUp.unverifiedFields) &&
            signUp.unverifiedFields.includes('email_address');
        if (needsEmailVerification) {
            setVerifying(true);
        }
    }, [isLoaded, signUp]);

    useEffect(() => {
        if (!isLoaded || !signUp) return;
        if (signUp.status === 'complete' && signUp.createdSessionId) {
            setActive({ session: signUp.createdSessionId })
                .then(() => router.push('/'))
                .catch(() => null);
        }
    }, [isLoaded, router, setActive, signUp]);

    const passwordError = useMemo(() => {
        if (!password) return '';
        if (password.length < 8) return 'Password must be at least 8 characters';
        return '';
    }, [password]);

    const confirmPasswordError = useMemo(() => {
        if (!confirmPassword) return '';
        if (password !== confirmPassword) return 'Passwords do not match';
        return '';
    }, [password, confirmPassword]);

    const getStepError = (currentStep: number) => {
        if (currentStep === 0) {
            if (!username.trim()) return 'Username is required';
            if (username.trim().length < 3) return 'Username must be at least 3 characters';
            if (!displayName.trim()) return 'Display name is required';
        }
        if (currentStep === 1) {
            if (dob) {
                const parsed = parseDobInput(dob);
                const calculatedAge = parsed ? calculateAgeFromDob(parsed) : null;
                if (!parsed || calculatedAge === null) {
                    return 'Date of birth must be a valid date';
                }
                if (calculatedAge < 13 || calculatedAge > 120) {
                    return 'You must be between 13 and 120 years old';
                }
            }
            if (!email.trim()) return 'Email is required';
        }
        if (currentStep === 2) {
            if (!password.trim()) return 'Password is required';
            if (passwordError) return passwordError;
            if (!confirmPassword.trim()) return 'Please confirm your password';
            if (confirmPasswordError) return confirmPasswordError;
        }
        return '';
    };

    const handleNext = () => {
        const stepError = getStepError(step);
        if (stepError) {
            setError(stepError);
            return;
        }
        setError('');
        setStep((prev) => Math.min(prev + 1, totalSteps - 1));
    };

    const handleBack = () => {
        setError('');
        setStep((prev) => Math.max(prev - 1, 0));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!isLoaded || !signUp) {
            setError('Authentication is not ready yet.');
            return;
        }

        if (isSignedIn) {
            router.push('/');
            return;
        }

        if (verifying) {
            setLoading(true);
            try {
                const result = await signUp.attemptEmailAddressVerification({
                    code: verificationCode,
                });
                if (result.status === 'complete' && result.createdSessionId) {
                    await setActive({ session: result.createdSessionId });
                    router.push('/');
                    return;
                }
                setError('Verification requires additional steps.');
            } catch (err: any) {
                const message = err?.errors?.[0]?.message || err.message || 'Verification failed.';
                if (message.includes('Session already exists')) {
                    router.push('/');
                    return;
                }
                setError(message);
            } finally {
                setLoading(false);
            }
            return;
        }

        if (step < totalSteps - 1) {
            handleNext();
            return;
        }

        if (passwordError || confirmPasswordError) {
            setError(passwordError || confirmPasswordError);
            return;
        }

        if (dob) {
            const parsed = parseDobInput(dob);
            const calculatedAge = parsed ? calculateAgeFromDob(parsed) : null;
            if (!parsed || calculatedAge === null) {
                setError('Date of birth must be a valid date');
                return;
            }
            if (calculatedAge < 13 || calculatedAge > 120) {
                setError('You must be between 13 and 120 years old');
                return;
            }
        }

        setLoading(true);

        try {
            await signUp.create({
                emailAddress: email,
                password,
                unsafeMetadata: {
                    username: username.trim(),
                    displayName: displayName.trim(),
                    dob: dob || undefined,
                },
            });

            await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
            setVerifying(true);
        } catch (err: any) {
            const message = err?.errors?.[0]?.message || err.message || 'Failed to create account. Please try again.';
            if (message.includes('Session already exists')) {
                router.push('/');
                return;
            }
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        setError('');
        if (!isLoaded || !signUp) {
            setError('Authentication is not ready yet.');
            return;
        }
        setGoogleLoading(true);
        if (dob) {
            const parsed = parseDobInput(dob);
            const calculatedAge = parsed ? calculateAgeFromDob(parsed) : null;
            if (!parsed || calculatedAge === null) {
                setError('Date of birth must be a valid date');
                setGoogleLoading(false);
                return;
            }
            if (calculatedAge < 13 || calculatedAge > 120) {
                setError('You must be between 13 and 120 years old');
                setGoogleLoading(false);
                return;
            }
        }
        const meta: Record<string, unknown> = {};
        if (username.trim()) meta.username = username.trim();
        if (displayName.trim()) meta.displayName = displayName.trim();
        if (dob) meta.dob = dob;
        if (Object.keys(meta).length > 0) {
            await signUp.update({ unsafeMetadata: meta });
        }
        await signUp.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl: '/sso-callback',
            redirectUrlComplete: '/',
        });
    };

    return (
        <MainLayout>
            <div className="flex flex-col items-center justify-center min-h-[90vh] px-3 sm:px-4 py-6 sm:py-8">
                <div className="w-full max-w-md space-y-4 sm:space-y-6">
                    <div className="text-center">
                        <Link href="/" className="inline-block">
                            <Image
                                src="/icon.svg"
                                alt="Kostry logo"
                                width={56}
                                height={56}
                                className="h-14 w-14 object-contain mx-auto mb-4"
                                priority
                            />
                        </Link>
                        <h1 className="text-3xl font-black text-foreground tracking-tight">Join Kostry</h1>
                        <p className="text-muted-foreground mt-2 text-sm">Create your account to start branching stories</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4 bg-card/30 p-4 sm:p-6 rounded-2xl border border-border backdrop-blur-sm">
                        {!verifying && (
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Step {step + 1} of {totalSteps}</span>
                                <span>
                                    {step === 0 && 'Account basics'}
                                    {step === 1 && 'Contact details'}
                                    {step === 2 && 'Secure your account'}
                                </span>
                            </div>
                        )}

                        {!verifying && step === 0 && (
                            <div className="space-y-2.5">
                                <div className="space-y-1.5">
                                    <Label htmlFor="username" className="text-sm font-bold text-foreground">Username</Label>
                                    <Input
                                        id="username"
                                        type="text"
                                        placeholder="storyteller123"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        required
                                        minLength={3}
                                        maxLength={30}
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="displayName" className="text-sm font-bold text-foreground">Display Name</Label>
                                    <Input
                                        id="displayName"
                                        type="text"
                                        placeholder="Your Name"
                                        value={displayName}
                                        onChange={(e) => setDisplayName(e.target.value)}
                                        required
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                </div>
                            </div>
                        )}

                        {!verifying && step === 1 && (
                            <div className="space-y-2.5">
                                <div className="space-y-1.5">
                                    <Label htmlFor="dob" className="text-sm font-bold text-foreground">Date of birth <span className="text-muted-foreground font-normal">(optional)</span></Label>
                                    <Input
                                        id="dob"
                                        type="date"
                                        placeholder="YYYY-MM-DD"
                                        value={dob}
                                        onChange={(e) => setDob(e.target.value)}
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="email" className="text-sm font-bold text-foreground">Email Address</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        placeholder="name@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                </div>
                            </div>
                        )}

                        {!verifying && step === 2 && (
                            <div className="space-y-2.5">
                                <div className="space-y-1.5">
                                    <Label htmlFor="password" className="text-sm font-bold text-foreground">Password</Label>
                                    <Input
                                        id="password"
                                        type="password"
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                        minLength={8}
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                    <div className="min-h-[18px] text-xs" aria-live="polite">
                                        {passwordError ? (
                                            <span className="text-destructive font-medium">{passwordError}</span>
                                        ) : (
                                            <span className="text-muted-foreground">At least 8 characters</span>
                                        )}
                                    </div>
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
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                    <div className="min-h-[18px] text-xs" aria-live="polite">
                                        {confirmPasswordError ? (
                                            <span className="text-destructive font-medium">{confirmPasswordError}</span>
                                        ) : (
                                            <span className="text-muted-foreground">Re-enter your password</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {verifying && (
                            <div className="space-y-2.5">
                                <div className="space-y-1.5">
                                    <Label htmlFor="verificationCode" className="text-sm font-bold text-foreground">Verification Code</Label>
                                    <Input
                                        id="verificationCode"
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="123456"
                                        value={verificationCode}
                                        onChange={(e) => setVerificationCode(e.target.value)}
                                        required
                                        className="bg-background border-border h-10 rounded-xl px-4"
                                    />
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    We sent a verification code to your email. Enter it to complete signup.
                                </p>
                            </div>
                        )}

                        {error && (
                            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-xl border border-destructive/20 font-medium">
                                {error}
                            </div>
                        )}

                        {!verifying && (
                            <div className="flex items-center gap-2 mt-3">
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-11 rounded-xl px-4"
                                    onClick={handleBack}
                                    disabled={step === 0}
                                >
                                    Back
                                </Button>
                                <Button
                                    type="submit"
                                    className="flex-1 h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl text-base shadow-lg shadow-primary/20"
                                    disabled={loading}
                                >
                                    {step === totalSteps - 1
                                        ? (loading ? 'Creating account...' : 'Sign Up')
                                        : 'Next'}
                                </Button>
                            </div>
                        )}

                        {verifying && (
                            <Button
                                type="submit"
                                className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl text-base shadow-lg shadow-primary/20"
                                disabled={loading || !verificationCode.trim()}
                            >
                                {loading ? 'Verifying...' : 'Verify Email'}
                            </Button>
                        )}

                        {!verifying && (
                            <>
                                {/* OR Divider */}
                                <div className="relative py-2">
                                    <div className="absolute inset-0 flex items-center">
                                        <div className="w-full border-t border-border"></div>
                                    </div>
                                    <div className="relative flex justify-center text-xs uppercase">
                                        <span className="bg-card/30 px-2 text-muted-foreground font-bold">OR</span>
                                    </div>
                                </div>

                                <Button
                                    type="button"
                                    variant="outline"
                                    className="w-full h-11 rounded-xl font-bold border-border bg-background text-foreground hover:bg-card hover:text-foreground"
                                    onClick={handleGoogle}
                                    disabled={googleLoading}
                                >
                                    {googleLoading ? (
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            Redirecting...
                                        </span>
                                    ) : (
                                        'Continue with Google'
                                    )}
                                </Button>
                            </>
                        )}
                    </form>

                    {/* Login Link */}
                    <div className="text-center text-sm text-muted-foreground bg-card/20 p-4 rounded-xl border border-border/50">
                        Already have an account?{' '}
                        <Link href="/login" className="text-primary font-bold hover:underline">
                            Log in
                        </Link>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
