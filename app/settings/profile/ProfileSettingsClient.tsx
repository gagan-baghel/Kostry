'use client';

import { useState, useEffect } from 'react';
import type { CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
    ArrowLeft,
    AtSign,
    Cake,
    Check,
    ChevronRight,
    Link as LinkIcon,
    Loader2,
    MapPin,
    Pencil,
    Quote,
    ShieldCheck,
    Sparkles,
    User,
    X,
} from 'lucide-react';
import Link from 'next/link';
import { formatDobForInput } from '@/lib/utils/age';
import { cn } from '@/lib/utils';
import { MainLayout } from '@/components/layout/MainLayout';
import { MutedAuthors } from '@/components/settings/MutedAuthors';
import { DeleteAccount } from '@/components/settings/DeleteAccount';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { apiFetch, errorMessage } from '@/lib/client/api';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';

type FieldName = 'username' | 'displayName' | 'bio' | 'location' | 'website' | 'dob';

// The public-profile rows, in display order. `empty` invites filling a blank
// field; tapping any row opens the editor with that field focused.
const FIELDS: { name: FieldName; label: string; icon: typeof User; empty: string }[] = [
    { name: 'displayName', label: 'Display name', icon: User, empty: 'Add your name' },
    { name: 'username', label: 'Username', icon: AtSign, empty: 'Choose a username' },
    { name: 'bio', label: 'Bio', icon: Quote, empty: 'Tell readers about yourself' },
    { name: 'location', label: 'Location', icon: MapPin, empty: 'Add a location' },
    { name: 'website', label: 'Website', icon: LinkIcon, empty: 'Add a website' },
    { name: 'dob', label: 'Date of birth', icon: Cake, empty: 'Not added' },
];

function displayValue(name: FieldName, value: string) {
    if (!value) return '';
    if (name === 'username') return `@${value}`;
    if (name === 'website') return value.replace(/^https?:\/\//, '');
    if (name === 'dob') {
        // Local midnight, so the day never slips back across a timezone.
        const date = new Date(`${value}T00:00:00`);
        return Number.isNaN(date.getTime())
            ? value
            : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    }
    return value;
}

const FIELD_INPUT = 'h-11 rounded-xl border-border bg-background/60 transition-colors focus:border-primary/50';

type ProfileSettingsClientProps = {
    onboardingMode: boolean;
    nextUrl: string;
};

export default function ProfileSettingsClient({ onboardingMode, nextUrl }: ProfileSettingsClientProps) {
    const router = useRouter();
    const { user, loading: authLoading, refreshUser } = useAuth();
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
    const [focusField, setFocusField] = useState<FieldName | null>(null);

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

    const { checking: usernameChecking, status: usernameStatus } = useUsernameAvailability(
        formData.username,
        initialFormData.username,
    );

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            await apiFetch('/api/auth/me', {
                method: 'PUT',
                json: { ...formData, dob: formData.dob === '' ? null : formData.dob },
            });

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
        } catch (err) {
            setError(errorMessage(err, 'Failed to update profile'));
        } finally {
            setLoading(false);
        }
    };

    const startEditing = (field: FieldName = 'displayName') => {
        setIsEditing(true);
        setFocusField(field);
        setSuccess('');
        setError('');
    };

    const cancelEditing = () => {
        setFormData(initialFormData);
        setIsEditing(false);
        setError('');
        setSuccess('');
    };

    // Opening the editor from a row puts the cursor in that field.
    useEffect(() => {
        if (isEditing && focusField) document.getElementById(focusField)?.focus();
    }, [isEditing, focusField]);

    // The save confirmation tidies itself away.
    useEffect(() => {
        if (!success) return;
        const timer = setTimeout(() => setSuccess(''), 2600);
        return () => clearTimeout(timer);
    }, [success]);

    const header = (
        <header className="sticky top-0 z-[70] flex items-center gap-3 border-b border-border bg-background/80 px-3 py-2 backdrop-blur-md sm:px-4">
            <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={() => router.back()}
                aria-label="Go back"
            >
                <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
                <h1 className="text-lg font-bold leading-tight text-foreground">
                    {onboardingMode ? 'Finish your profile' : 'Settings'}
                </h1>
                <p className="truncate text-xs text-muted-foreground">
                    {onboardingMode ? 'One step left to finish Google sign-in' : 'Your profile, sign-in and feed'}
                </p>
            </div>
        </header>
    );

    if (!user) {
        return (
            <MainLayout>
                {header}
                {authLoading ? (
                    // The session check is still running: hold the layout, don't
                    // tell a signed-in reader to log in.
                    <div className="space-y-7 px-4 pt-5 sm:px-5">
                        <Skeleton className="h-44 rounded-3xl" />
                        <Skeleton className="h-72 rounded-2xl" />
                    </div>
                ) : (
                    <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-6 p-8 text-center animate-rise">
                        <p className="text-muted-foreground">Please log in to manage your settings.</p>
                        <Button asChild className="rounded-full px-8 font-bold">
                            <Link href="/login">Log in</Link>
                        </Button>
                    </div>
                )}
            </MainLayout>
        );
    }

    // Staff and system accounts have no public profile page to link to.
    const canViewProfile = !(
        user.role === 'admin' ||
        user.visibility === 'staff-private' ||
        user.visibility === 'system'
    );
    const initial = (formData.displayName || formData.username || '?').charAt(0).toUpperCase();

    return (
        <MainLayout>
            <div className="flex min-h-screen flex-col">
                {header}

                <div className="space-y-7 px-4 pb-28 pt-5 sm:px-5 sm:pb-12">
                    {onboardingMode && (
                        <div className="animate-rise flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/10 p-4 text-sm text-foreground">
                            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <p>
                                Your Google account is connected. Review your username and add any extra profile details
                                before continuing.
                            </p>
                        </div>
                    )}

                    {/* The card readers see, updating live as you edit. */}
                    <section
                        className="stagger-item relative isolate overflow-hidden rounded-3xl border border-border bg-card/40 p-5"
                        style={{ '--i': 0 } as CSSProperties}
                        aria-label="Profile preview"
                    >
                        <div className="aurora -z-10 opacity-70" aria-hidden="true" />
                        {success && (
                            <span
                                role="status"
                                className="animate-pop absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400"
                            >
                                <Check className="h-3.5 w-3.5" />
                                {success}
                            </span>
                        )}
                        <div className="flex items-center gap-4">
                            <Avatar className="h-16 w-16 shrink-0 ring-2 ring-primary/40 ring-offset-2 ring-offset-background animate-[pop_0.7s_var(--ease-bounce)_backwards]">
                                <AvatarImage src={user.avatar || undefined} alt="" />
                                <AvatarFallback className="bg-primary/15 text-2xl font-black text-primary">
                                    {initial}
                                </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-lg font-black leading-tight text-foreground">
                                    {formData.displayName || 'Your name'}
                                </p>
                                <p className="truncate text-sm text-muted-foreground">
                                    @{formData.username || 'username'}
                                </p>
                            </div>
                        </div>
                        {formData.bio && (
                            <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/80">
                                {formData.bio}
                            </p>
                        )}
                        {!onboardingMode && !isEditing && (
                            <div className="mt-4 flex gap-2 animate-[fade_0.4s_var(--ease-out-expo)_backwards]">
                                <Button onClick={() => startEditing()} className="h-10 flex-1 rounded-full font-bold">
                                    <Pencil className="h-4 w-4" />
                                    Edit profile
                                </Button>
                                {canViewProfile && (
                                    <Button asChild variant="outline" className="h-10 flex-1 rounded-full font-bold">
                                        <Link href={`/profile/${initialFormData.username}`}>View profile</Link>
                                    </Button>
                                )}
                            </div>
                        )}
                    </section>

                    <SettingsSection title={onboardingMode ? 'Your profile' : 'Public profile'} index={1}>
                        {isEditing ? (
                            <form
                                onSubmit={handleSubmit}
                                className="space-y-4 p-4 animate-[rise_0.4s_var(--ease-out-expo)_backwards]"
                            >
                                <div className="space-y-1.5">
                                    <Label htmlFor="displayName" className="text-sm font-semibold">
                                        Display name
                                    </Label>
                                    <Input
                                        id="displayName"
                                        name="displayName"
                                        placeholder="Display name"
                                        value={formData.displayName}
                                        onChange={handleChange}
                                        required
                                        className={FIELD_INPUT}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="username" className="text-sm font-semibold">
                                        Username
                                    </Label>
                                    <div className="relative">
                                        <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            id="username"
                                            name="username"
                                            placeholder="username"
                                            value={formData.username}
                                            onChange={handleChange}
                                            required
                                            minLength={3}
                                            maxLength={30}
                                            aria-describedby="username-status"
                                            className={cn(FIELD_INPUT, 'pl-9 pr-10')}
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2" aria-hidden="true">
                                            {usernameChecking ? (
                                                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                                            ) : usernameStatus.available === true ? (
                                                <Check className="h-4 w-4 text-emerald-400 animate-pop" />
                                            ) : usernameStatus.available === false ? (
                                                <X className="h-4 w-4 text-destructive animate-pop" />
                                            ) : null}
                                        </span>
                                    </div>
                                    <div id="username-status" aria-live="polite" className="space-y-1.5">
                                        {usernameStatus.message && (
                                            <p
                                                className={cn(
                                                    'text-xs animate-fade',
                                                    usernameStatus.available ? 'text-emerald-400' : 'text-destructive',
                                                )}
                                            >
                                                {usernameStatus.message}
                                            </p>
                                        )}
                                        {!usernameStatus.available && usernameStatus.suggestions.length > 0 && (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-xs text-muted-foreground">Try:</span>
                                                {usernameStatus.suggestions.map((suggestion, i) => (
                                                    <button
                                                        key={suggestion}
                                                        type="button"
                                                        onClick={() =>
                                                            setFormData((prev) => ({ ...prev, username: suggestion }))
                                                        }
                                                        className="animate-pop rounded-full border border-border px-2.5 py-0.5 text-xs text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                                                        style={{ animationDelay: `${i * 50}ms` }}
                                                    >
                                                        @{suggestion}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <div className="flex items-baseline justify-between">
                                        <Label htmlFor="bio" className="text-sm font-semibold">
                                            Bio
                                        </Label>
                                        <span className="text-[11px] tabular-nums text-muted-foreground">
                                            {formData.bio.length}/500
                                        </span>
                                    </div>
                                    <Textarea
                                        id="bio"
                                        name="bio"
                                        placeholder="Tell readers about yourself..."
                                        value={formData.bio}
                                        onChange={handleChange}
                                        rows={3}
                                        maxLength={500}
                                        className="resize-none rounded-xl border-border bg-background/60 transition-colors focus:border-primary/50"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="location" className="text-sm font-semibold">
                                        Location
                                    </Label>
                                    <Input
                                        id="location"
                                        name="location"
                                        placeholder="City, Country"
                                        value={formData.location}
                                        onChange={handleChange}
                                        className={FIELD_INPUT}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="website" className="text-sm font-semibold">
                                        Website
                                    </Label>
                                    <Input
                                        id="website"
                                        name="website"
                                        placeholder="https://example.com"
                                        value={formData.website}
                                        onChange={handleChange}
                                        className={FIELD_INPUT}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="dob" className="text-sm font-semibold">
                                        Date of birth{' '}
                                        <span className="font-normal text-muted-foreground">(optional)</span>
                                    </Label>
                                    <Input
                                        id="dob"
                                        name="dob"
                                        type="date"
                                        placeholder="YYYY-MM-DD"
                                        value={formData.dob}
                                        onChange={handleChange}
                                        className={FIELD_INPUT}
                                    />
                                </div>

                                {error && (
                                    <div
                                        role="alert"
                                        className="animate-rise rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm font-medium text-destructive"
                                    >
                                        {error}
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    {!onboardingMode && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-11 rounded-full font-bold"
                                            onClick={cancelEditing}
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                    <Button
                                        type="submit"
                                        // Onboarding completes on any save, so keeping the suggested details must be allowed.
                                        disabled={
                                            loading ||
                                            (!onboardingMode && !isDirty) ||
                                            usernameStatus.available === false
                                        }
                                        className={cn('h-11 rounded-full font-bold', onboardingMode && 'col-span-2')}
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                Saving…
                                            </>
                                        ) : onboardingMode ? (
                                            'Finish setup'
                                        ) : (
                                            'Save changes'
                                        )}
                                    </Button>
                                </div>
                            </form>
                        ) : (
                            <ul className="divide-y divide-border/60 animate-[fade_0.4s_var(--ease-out-expo)_backwards]">
                                {FIELDS.map(({ name, label, icon: Icon, empty }) => {
                                    const value = displayValue(name, formData[name]);
                                    return (
                                        <li key={name}>
                                            <button
                                                type="button"
                                                onClick={() => startEditing(name)}
                                                className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-card/60 active:bg-card/80"
                                            >
                                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted/40 text-muted-foreground transition-[color,scale] duration-500 ease-spring group-hover:scale-105 group-hover:text-primary">
                                                    <Icon className="h-4 w-4" />
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block text-xs text-muted-foreground">{label}</span>
                                                    <span
                                                        className={cn(
                                                            'block text-sm',
                                                            name === 'bio'
                                                                ? 'line-clamp-2 whitespace-pre-wrap'
                                                                : 'truncate',
                                                            value
                                                                ? 'font-medium text-foreground'
                                                                : 'text-muted-foreground/60',
                                                        )}
                                                    >
                                                        {value || empty}
                                                    </span>
                                                </span>
                                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-[translate,color] duration-300 ease-spring group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </SettingsSection>

                    <SettingsSection title="Sign-in" index={2}>
                        <div className="flex items-center gap-3 p-4">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                                <ShieldCheck className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-foreground">Google account</p>
                                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                                <span className="relative flex h-1.5 w-1.5">
                                    <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ripple [animation-iteration-count:3]" />
                                    <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                </span>
                                Connected
                            </span>
                        </div>
                        <p className="border-t border-border/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                            You sign in with Google, so there&rsquo;s no Kostry password to manage.
                        </p>
                    </SettingsSection>

                    {!onboardingMode && <MutedAuthors index={3} />}
                    {!onboardingMode && <DeleteAccount index={4} />}
                </div>
            </div>
        </MainLayout>
    );
}
