'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { User, MapPin, Link as LinkIcon, ArrowLeft, Pencil, Shield } from 'lucide-react';
import Link from 'next/link';
import { formatDobForInput } from '@/lib/utils/age';
import { cn } from '@/lib/utils';
import { MainLayout } from '@/components/layout/MainLayout';
import { MutedAuthors } from '@/components/settings/MutedAuthors';
import { DeleteAccount } from '@/components/settings/DeleteAccount';

type ProfileSettingsClientProps = {
    onboardingMode: boolean;
    nextUrl: string;
};

export default function ProfileSettingsClient({
    onboardingMode,
    nextUrl,
}: ProfileSettingsClientProps) {
    const router = useRouter();
    const { user, refreshUser } = useAuth();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    const [formData, setFormData] = useState({
        username: '',
        displayName: '',
        bio: '',
        location: '',
        website: '',
        dob: '',
    });

    const [initialFormData, setInitialFormData] = useState({
        username: '',
        displayName: '',
        bio: '',
        location: '',
        website: '',
        dob: '',
    });

    const [isEditing, setIsEditing] = useState(onboardingMode);

    useEffect(() => {
        if (user) {
            const nextData = {
                username: user.username || '',
                displayName: user.displayName || '',
                bio: user.bio || '',
                location: user.location || '',
                website: user.website || '',
                dob: formatDobForInput(user.dob),
            };
            setFormData(nextData);
            setInitialFormData(nextData);
        }
    }, [user]);

    useEffect(() => {
        if (onboardingMode) {
            setIsEditing(true);
        }
    }, [onboardingMode]);

    const isDirty =
        formData.username !== initialFormData.username ||
        formData.displayName !== initialFormData.displayName ||
        formData.bio !== initialFormData.bio ||
        formData.location !== initialFormData.location ||
        formData.website !== initialFormData.website ||
        formData.dob !== initialFormData.dob;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const usernameCache = useRef<Map<string, { available: boolean; suggestions: string[] }>>(new Map());
    const [usernameChecking, setUsernameChecking] = useState(false);
    const [usernameStatus, setUsernameStatus] = useState<{ available: boolean | null; suggestions: string[]; message: string }>({
        available: null,
        suggestions: [],
        message: '',
    });

    const normalizedUsername = useMemo(() => formData.username.trim(), [formData.username]);

    useEffect(() => {
        const value = normalizedUsername;
        if (!value || value.length < 3 || value === initialFormData.username) {
            setUsernameStatus({ available: null, suggestions: [], message: '' });
            return;
        }

        const cached = usernameCache.current.get(value.toLowerCase());
        if (cached) {
            setUsernameStatus({
                available: cached.available,
                suggestions: cached.suggestions,
                message: cached.available ? 'Username available.' : 'Username already taken.',
            });
            return;
        }

        setUsernameChecking(true);
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`/api/users/username-check?username=${encodeURIComponent(value)}`);
                if (!res.ok) {
                    setUsernameStatus({ available: null, suggestions: [], message: '' });
                    return;
                }
                const data = await res.json();
                usernameCache.current.set(value.toLowerCase(), data);
                setUsernameStatus({
                    available: data.available,
                    suggestions: data.suggestions || [],
                    message: data.available ? 'Username available.' : 'Username already taken.',
                });
            } catch {
                setUsernameStatus({ available: null, suggestions: [], message: '' });
            } finally {
                setUsernameChecking(false);
            }
        }, 450);

        return () => clearTimeout(timer);
    }, [initialFormData.username, normalizedUsername]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/auth/me', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    ...formData,
                    dob: formData.dob === '' ? null : formData.dob,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to update profile');
            }

            await refreshUser();
            setSuccess(onboardingMode ? 'Profile completed' : 'Changes saved');
            setInitialFormData(formData);
            setIsEditing(false);

            if (onboardingMode) {
                router.replace(nextUrl);
                return;
            }

            setTimeout(() => {
                router.refresh();
            }, 1000);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (!user) {
        return (
            <MainLayout>
                <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-6 p-8 text-center">
                    <p className="text-muted-foreground">Please log in to manage your settings.</p>
                    <div className="flex gap-4">
                        <Link href="/login">
                            <Button className="rounded-full px-8 font-bold">Log in</Button>
                        </Link>
                    </div>
                </div>
            </MainLayout>
        );
    }

    return (
        <MainLayout>
            <div className="flex min-h-screen flex-col">
                <header className="sticky top-0 z-[70] flex items-center gap-4 border-b border-border bg-background/80 px-3 py-2 backdrop-blur-md sm:gap-8 sm:px-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-full"
                        onClick={() => router.back()}
                        aria-label="Go back"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-bold leading-tight text-foreground">Profile Settings</h1>
                        <p className="text-xs text-muted-foreground">
                            {onboardingMode ? 'Complete your profile to finish Google sign-in' : 'Manage your public info'}
                        </p>
                    </div>
                    <div className="ml-auto" />
                </header>

                <div className="space-y-3 p-0 sm:space-y-6 sm:p-4">
                    {onboardingMode && (
                        <div className="rounded-2xl border border-primary/20 bg-primary/10 p-4 text-sm text-foreground">
                            Your Google account is connected. Review your username and add any extra profile details before continuing.
                        </div>
                    )}

                    <div className="space-y-6">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="rounded-full border border-primary/20 bg-primary/10 p-2">
                                    <User className="h-4 w-4 text-primary" />
                                </div>
                                <h2 className="text-xl font-bold text-foreground">
                                    {onboardingMode ? 'Finish Profile Setup' : 'Profile'}
                                </h2>
                            </div>
                            {!onboardingMode && (
                                <Button
                                    type="button"
                                    onClick={() => {
                                        setIsEditing(true);
                                        setSuccess('');
                                        setError('');
                                    }}
                                    disabled={isEditing}
                                    aria-label="Edit profile"
                                    className="h-9 w-9 rounded-full bg-orange-500 text-white hover:bg-orange-500/90 disabled:opacity-60"
                                >
                                    <Pencil className="h-4 w-4" />
                                </Button>
                            )}
                        </div>

                        <form
                            onSubmit={handleSubmit}
                            className={cn(
                                'w-full space-y-3 p-4 sm:space-y-6 sm:p-6',
                                isEditing
                                    ? 'rounded-none border-y border-border bg-card/30'
                                    : 'rounded-2xl border border-border bg-card/30'
                            )}
                        >
                            {isEditing ? (
                                <>
                                    <div className="space-y-2">
                                        <Label htmlFor="username" className="text-sm font-semibold">Username</Label>
                                        <Input
                                            id="username"
                                            name="username"
                                            placeholder="username"
                                            value={formData.username}
                                            onChange={handleChange}
                                            required
                                            minLength={3}
                                            maxLength={30}
                                            className="border-border bg-background/50 transition-colors focus:border-primary/50"
                                        />
                                        {usernameChecking && (
                                            <div className="text-xs text-muted-foreground">Checking availability...</div>
                                        )}
                                        {usernameStatus.message && (
                                            <div className={`text-xs ${usernameStatus.available ? 'text-emerald-500' : 'text-destructive'}`}>
                                                {usernameStatus.message}
                                            </div>
                                        )}
                                        {!usernameStatus.available && usernameStatus.suggestions.length > 0 && (
                                            <div className="text-xs text-muted-foreground">
                                                Similar: {usernameStatus.suggestions.join(', ')}
                                            </div>
                                        )}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="displayName" className="text-sm font-semibold">Display Name</Label>
                                        <Input
                                            id="displayName"
                                            name="displayName"
                                            placeholder="Display name"
                                            value={formData.displayName}
                                            onChange={handleChange}
                                            required
                                            className="border-border bg-background/50 transition-colors focus:border-primary/50"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="bio" className="text-sm font-semibold">Bio</Label>
                                        <Textarea
                                            id="bio"
                                            name="bio"
                                            placeholder="Tell us about yourself..."
                                            value={formData.bio}
                                            onChange={handleChange}
                                            rows={4}
                                            maxLength={500}
                                            className="mb-1 resize-none border-border bg-background/50 transition-colors focus:border-primary/50"
                                        />
                                        <div className="text-right text-[10px] text-muted-foreground">
                                            {formData.bio.length}/500
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 sm:gap-6">
                                        <div className="space-y-2">
                                            <Label htmlFor="location" className="flex items-center gap-1.5 text-sm font-semibold">
                                                <MapPin className="h-3 w-3" />
                                                Location
                                            </Label>
                                            <Input
                                                id="location"
                                                name="location"
                                                placeholder="City, Country"
                                                value={formData.location}
                                                onChange={handleChange}
                                                className="border-border bg-background/50 transition-colors focus:border-primary/50"
                                            />
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="dob" className="text-sm font-semibold">Date of birth <span className="font-normal text-muted-foreground">(optional)</span></Label>
                                            <Input
                                                id="dob"
                                                name="dob"
                                                type="date"
                                                placeholder="YYYY-MM-DD"
                                                value={formData.dob}
                                                onChange={handleChange}
                                                className="border-border bg-background/50 transition-colors focus:border-primary/50"
                                            />
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="website" className="flex items-center gap-1.5 text-sm font-semibold">
                                                <LinkIcon className="h-3 w-3" />
                                                Website
                                            </Label>
                                            <Input
                                                id="website"
                                                name="website"
                                                placeholder="https://example.com"
                                                value={formData.website}
                                                onChange={handleChange}
                                                className="border-border bg-background/50 transition-colors focus:border-primary/50"
                                            />
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-4">
                                    <div>
                                        <div className="mb-1 text-xs text-muted-foreground">Username</div>
                                        <div className="text-sm font-semibold text-foreground">
                                            {formData.username || 'Not set'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="mb-1 text-xs text-muted-foreground">Display Name</div>
                                        <div className="text-sm font-semibold text-foreground">
                                            {formData.displayName || 'Not set'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="mb-1 text-xs text-muted-foreground">Bio</div>
                                        <div className="whitespace-pre-wrap text-sm text-foreground">
                                            {formData.bio || 'Not set'}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 sm:gap-6">
                                        <div>
                                            <div className="mb-1 text-xs text-muted-foreground">Location</div>
                                            <div className="text-sm text-foreground">
                                                {formData.location || 'Not set'}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="mb-1 text-xs text-muted-foreground">Date of birth</div>
                                            <div className="text-sm text-foreground">
                                                {formData.dob || 'Not set'}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="mb-1 text-xs text-muted-foreground">Website</div>
                                            <div className="break-all text-sm text-foreground">
                                                {formData.website || 'Not set'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm font-medium text-destructive">
                                    {error}
                                </div>
                            )}

                            {success && (
                                <div className="rounded-lg border border-primary/20 bg-primary/10 p-3 text-sm font-medium text-primary">
                                    {success}
                                </div>
                            )}

                            {isEditing && (
                                <div className="flex flex-col gap-2 sm:flex-row">
                                    <Button
                                        type="submit"
                                        disabled={loading || !isDirty || usernameStatus.available === false}
                                        className="h-11 w-full rounded-full bg-primary font-bold text-primary-foreground hover:bg-primary/90"
                                    >
                                        {loading ? 'Saving...' : onboardingMode ? 'Finish Setup' : 'Save Changes'}
                                    </Button>
                                    {!onboardingMode && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-11 w-full rounded-full"
                                            onClick={() => {
                                                setFormData(initialFormData);
                                                setIsEditing(false);
                                                setError('');
                                                setSuccess('');
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                </div>
                            )}
                        </form>
                    </div>

                    <div className="space-y-3 pb-10 sm:space-y-6">
                        <div className="flex items-center gap-3">
                            <div className="rounded-full border border-primary/20 bg-primary/10 p-2">
                                <Shield className="h-4 w-4 text-primary" />
                            </div>
                            <h2 className="text-xl font-bold text-foreground">Security</h2>
                        </div>
                        <div className="rounded-2xl border border-border bg-card/30 p-4 text-sm text-muted-foreground sm:p-6">
                            Your account is authenticated with Google. Sign in with the same Google account whenever you want to access Kostry.
                        </div>
                    </div>

                    {!onboardingMode && <MutedAuthors />}
                    {!onboardingMode && <DeleteAccount />}
                </div>
            </div>
        </MainLayout>
    );
}
