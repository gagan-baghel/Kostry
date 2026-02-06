'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { User, MapPin, Link as LinkIcon, ArrowLeft, Lock } from 'lucide-react';
import Link from 'next/link';
import { withCsrf } from '@/lib/utils/csrf';

import { MainLayout } from '@/components/layout/MainLayout';

// Force dynamic rendering to prevent build-time prerendering
export const dynamic = 'force-dynamic';

export default function ProfileSettingsPage() {
    const router = useRouter();
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    const [formData, setFormData] = useState({
        displayName: '',
        bio: '',
        location: '',
        website: '',
    });

    const [initialFormData, setInitialFormData] = useState({
        displayName: '',
        bio: '',
        location: '',
        website: '',
    });

    const [isEditing, setIsEditing] = useState(false);

    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });

    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordError, setPasswordError] = useState('');
    const [passwordSuccess, setPasswordSuccess] = useState('');

    useEffect(() => {
        if (user) {
            const nextData = {
                displayName: user.displayName || '',
                bio: user.bio || '',
                location: user.location || '',
                website: user.website || '',
            };
            setFormData(nextData);
            setInitialFormData(nextData);
        }
    }, [user]);

    const isDirty =
        formData.displayName !== initialFormData.displayName ||
        formData.bio !== initialFormData.bio ||
        formData.location !== initialFormData.location ||
        formData.website !== initialFormData.website;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setPasswordData(prev => ({ ...prev, [name]: value }));
    };

    const handlePasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordLoading(true);
        setPasswordError('');
        setPasswordSuccess('');

        if (passwordData.newPassword !== passwordData.confirmPassword) {
            setPasswordError("Passwords don't match");
            setPasswordLoading(false);
            return;
        }

        try {
            const response = await fetch('/api/auth/password', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify({
                    currentPassword: passwordData.currentPassword,
                    newPassword: passwordData.newPassword,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to update password');
            }

            setPasswordSuccess('Password updated');
            setPasswordData({
                currentPassword: '',
                newPassword: '',
                confirmPassword: '',
            });

        } catch (err: any) {
            setPasswordError(err.message);
        } finally {
            setPasswordLoading(false);
        }
    };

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
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify(formData),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to update profile');
            }

            setSuccess('Changes saved');
            setInitialFormData(formData);
            setIsEditing(false);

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
                <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center space-y-6">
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
            <div className="flex flex-col min-h-screen">
                {/* Sticky Header */}
                <header className="sticky top-0 z-[70] bg-background/80 backdrop-blur-md border-b border-border flex items-center px-3 sm:px-4 py-2 gap-4 sm:gap-8">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full h-9 w-9"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-bold text-foreground leading-tight">Profile Settings</h1>
                        <p className="text-xs text-muted-foreground">Manage your public info</p>
                    </div>
                    <div className="ml-auto">
                        <Button
                            variant="outline"
                            className="rounded-full"
                            onClick={() => {
                                setIsEditing(true);
                                setSuccess('');
                                setError('');
                            }}
                            disabled={isEditing}
                        >
                            Edit Profile
                        </Button>
                    </div>
                </header>

                <div className="p-3 sm:p-4 space-y-3 sm:space-y-6">
                    {/* Profile Information Section */}
                    <div className="space-y-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-primary/10 border border-primary/20">
                                <User className="h-4 w-4 text-primary" />
                            </div>
                            <h2 className="text-xl font-bold text-foreground">Profile</h2>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-6 bg-card/30 border border-border p-4 sm:p-6 rounded-2xl">
                            {isEditing ? (
                                <>
                                    <div className="space-y-2">
                                        <Label htmlFor="displayName" className="text-sm font-semibold">Display Name</Label>
                                        <Input
                                            id="displayName"
                                            name="displayName"
                                            placeholder="Display name"
                                            value={formData.displayName}
                                            onChange={handleChange}
                                            required
                                            className="bg-background/50 border-border focus:border-primary/50 transition-colors"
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
                                            className="bg-background/50 border-border focus:border-primary/50 transition-colors resize-none mb-1"
                                        />
                                        <div className="text-right text-[10px] text-muted-foreground">
                                            {formData.bio.length}/500
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
                                        <div className="space-y-2">
                                            <Label htmlFor="location" className="text-sm font-semibold flex items-center gap-1.5">
                                                <MapPin className="h-3 w-3" />
                                                Location
                                            </Label>
                                            <Input
                                                id="location"
                                                name="location"
                                                placeholder="City, Country"
                                                value={formData.location}
                                                onChange={handleChange}
                                                className="bg-background/50 border-border focus:border-primary/50 transition-colors"
                                            />
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="website" className="text-sm font-semibold flex items-center gap-1.5">
                                                <LinkIcon className="h-3 w-3" />
                                                Website
                                            </Label>
                                            <Input
                                                id="website"
                                                name="website"
                                                placeholder="https://example.com"
                                                value={formData.website}
                                                onChange={handleChange}
                                                className="bg-background/50 border-border focus:border-primary/50 transition-colors"
                                            />
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-4">
                                    <div>
                                        <div className="text-xs text-muted-foreground mb-1">Display Name</div>
                                        <div className="text-sm font-semibold text-foreground">
                                            {formData.displayName || 'Not set'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-muted-foreground mb-1">Bio</div>
                                        <div className="text-sm text-foreground whitespace-pre-wrap">
                                            {formData.bio || 'Not set'}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
                                        <div>
                                            <div className="text-xs text-muted-foreground mb-1">Location</div>
                                            <div className="text-sm text-foreground">
                                                {formData.location || 'Not set'}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted-foreground mb-1">Website</div>
                                            <div className="text-sm text-foreground break-all">
                                                {formData.website || 'Not set'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 text-destructive text-sm font-medium">
                                    {error}
                                </div>
                            )}

                            {success && (
                                <div className="bg-primary/10 border border-primary/20 rounded-lg p-3 text-primary text-sm font-medium">
                                    {success}
                                </div>
                            )}

                            {isEditing && (
                                <div className="flex flex-col sm:flex-row gap-2">
                                    <Button
                                        type="submit"
                                        disabled={loading || !isDirty}
                                        className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-full h-11"
                                    >
                                        {loading ? 'Saving...' : 'Save Changes'}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="w-full rounded-full h-11"
                                        onClick={() => {
                                            setFormData(initialFormData);
                                            setIsEditing(false);
                                            setError('');
                                            setSuccess('');
                                        }}
                                    >
                                        Cancel
                                    </Button>
                                </div>
                            )}
                        </form>
                    </div>

                    {/* Password Section */}
                    <div className="space-y-6 pb-10">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-primary/10 border border-primary/20">
                                <Lock className="h-4 w-4 text-primary" />
                            </div>
                            <h2 className="text-xl font-bold text-foreground">Security</h2>
                        </div>

                        <form onSubmit={handlePasswordSubmit} className="space-y-3 sm:space-y-6 bg-card/30 border border-border p-4 sm:p-6 rounded-2xl">
                            <div className="space-y-2">
                                <Label htmlFor="currentPassword" className="text-sm font-semibold">Current Password</Label>
                                <Input
                                    id="currentPassword"
                                    name="currentPassword"
                                    type="password"
                                    placeholder="••••••••"
                                    value={passwordData.currentPassword}
                                    onChange={handlePasswordChange}
                                    required
                                    className="bg-background/50 border-border focus:border-primary/50 transition-colors"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
                                <div className="space-y-2">
                                    <Label htmlFor="newPassword" className="text-sm font-semibold">New Password</Label>
                                    <Input
                                        id="newPassword"
                                        name="newPassword"
                                        type="password"
                                        placeholder="••••••••"
                                        value={passwordData.newPassword}
                                        onChange={handlePasswordChange}
                                        required
                                        className="bg-background/50 border-border focus:border-primary/50 transition-colors"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="confirmPassword" className="text-sm font-semibold">Confirm Password</Label>
                                    <Input
                                        id="confirmPassword"
                                        name="confirmPassword"
                                        type="password"
                                        placeholder="••••••••"
                                        value={passwordData.confirmPassword}
                                        onChange={handlePasswordChange}
                                        required
                                        className="bg-background/50 border-border focus:border-primary/50 transition-colors"
                                    />
                                </div>
                            </div>

                            {passwordError && (
                                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 text-destructive text-sm font-medium">
                                    {passwordError}
                                </div>
                            )}

                            {passwordSuccess && (
                                <div className="bg-primary/10 border border-primary/20 rounded-lg p-3 text-primary text-sm font-medium">
                                    {passwordSuccess}
                                </div>
                            )}

                            <Button
                                type="submit"
                                disabled={passwordLoading}
                                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-full h-11"
                            >
                                {passwordLoading ? 'Updating...' : 'Update Password'}
                            </Button>
                        </form>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
