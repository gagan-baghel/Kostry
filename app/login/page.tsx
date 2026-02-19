'use client';

import { useState, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useSignIn } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Loader2 } from 'lucide-react';

export default function LoginPage() {
    const { login, user } = useAuth();
    const router = useRouter();
    const { signIn, isLoaded } = useSignIn();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);

    useEffect(() => {
        if (user) {
            router.push('/');
        }
    }, [user, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            await login(email, password);
            router.push('/');
        } catch (err: any) {
            setError(err.message || 'Failed to login. Please check your credentials.');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        setError('');
        if (!isLoaded || !signIn) {
            setError('Authentication is not ready yet.');
            return;
        }
        setGoogleLoading(true);
        await signIn.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl: '/sso-callback',
            redirectUrlComplete: '/',
        });
    };

    return (
        <MainLayout>
            <div className="flex flex-col items-center justify-center min-h-[85vh] px-3 sm:px-4">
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
                        <h1 className="text-3xl font-black text-foreground tracking-tight">Welcome Back</h1>
                        <p className="text-muted-foreground mt-2 text-sm">Log in to your account to continue</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4 bg-card/30 p-4 sm:p-6 rounded-2xl border border-border backdrop-blur-sm">
                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="email" className="text-sm font-bold text-foreground">Email Address</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="name@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    className="bg-background border-border h-11 rounded-xl px-4"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="password" className="text-sm font-bold text-foreground">Password</Label>
                                <Input
                                    id="password"
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    className="bg-background border-border h-11 rounded-xl px-4"
                                />
                            </div>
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
                            {loading ? 'Logging in...' : 'Log In'}
                        </Button>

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

                        {/* Forgot Password Link */}
                        <div className="text-center">
                            <Link href="/forgot-password" className="text-sm text-foreground hover:text-primary font-medium transition-colors">
                                Forgot password?
                            </Link>
                            <p className="text-xs text-muted-foreground mt-2">
                                Signed up with Google? Use Forgot password to set a password before email login.
                            </p>
                        </div>
                    </form>

                    {/* Sign Up Link */}
                    <div className="text-center text-sm text-muted-foreground bg-card/20 p-4 rounded-xl border border-border/50">
                        Don't have an account?{' '}
                        <Link href="/signup" className="text-primary font-bold hover:underline">
                            Sign up
                        </Link>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
