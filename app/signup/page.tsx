'use client';

import { useState, useEffect, useMemo } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Flame } from 'lucide-react';

export default function SignupPage() {
    const { signup, user } = useAuth();
    const router = useRouter();
    const totalSteps = 3;
    const [step, setStep] = useState(0);
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [age, setAge] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (user) {
            router.push('/');
        }
    }, [user, router]);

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
            if (age && (parseInt(age) < 13 || parseInt(age) > 120)) {
                return 'Age must be between 13 and 120';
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

        if (step < totalSteps - 1) {
            handleNext();
            return;
        }

        if (passwordError || confirmPasswordError) {
            setError(passwordError || confirmPasswordError);
            return;
        }

        if (age && (parseInt(age) < 13 || parseInt(age) > 120)) {
            setError('Age must be between 13 and 120');
            return;
        }

        setLoading(true);

        try {
            await signup(username, email, password, displayName, age ? parseInt(age) : undefined);
            router.push('/');
        } catch (err: any) {
            setError(err.message || 'Failed to create account. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col items-center justify-center min-h-[90vh] px-3 sm:px-4 py-6 sm:py-8">
                <div className="w-full max-w-md space-y-4 sm:space-y-6">
                    <div className="text-center">
                        <Link href="/" className="inline-block">
                            <Flame className="h-12 w-12 text-primary mx-auto mb-4" />
                        </Link>
                        <h1 className="text-3xl font-black text-foreground tracking-tight">Join Kostry</h1>
                        <p className="text-muted-foreground mt-2 text-sm">Create your account to start branching stories</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4 bg-card/30 p-4 sm:p-6 rounded-2xl border border-border backdrop-blur-sm">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>Step {step + 1} of {totalSteps}</span>
                            <span>
                                {step === 0 && 'Account basics'}
                                {step === 1 && 'Contact details'}
                                {step === 2 && 'Secure your account'}
                            </span>
                        </div>

                        {step === 0 && (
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

                        {step === 1 && (
                            <div className="space-y-2.5">
                                <div className="space-y-1.5">
                                    <Label htmlFor="age" className="text-sm font-bold text-foreground">Age <span className="text-muted-foreground font-normal">(optional)</span></Label>
                                    <Input
                                        id="age"
                                        type="number"
                                        placeholder="18"
                                        value={age}
                                        onChange={(e) => setAge(e.target.value)}
                                        min={13}
                                        max={120}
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

                        {step === 2 && (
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

                        {error && (
                            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-xl border border-destructive/20 font-medium">
                                {error}
                            </div>
                        )}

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

                        {/* OR Divider */}
                        <div className="relative py-2">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-border"></div>
                            </div>
                            <div className="relative flex justify-center text-xs uppercase">
                                <span className="bg-card/30 px-2 text-muted-foreground font-bold">OR</span>
                            </div>
                        </div>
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
