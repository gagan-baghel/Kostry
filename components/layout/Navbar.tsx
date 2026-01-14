'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/contexts/AuthContext';
import { LoginModal } from '@/components/auth/LoginModal';
import { SignupModal } from '@/components/auth/SignupModal';
import { BookOpen, PenTool, User, LogOut, Menu, X, GitBranch } from 'lucide-react';

export function Navbar() {
    const { user, logout } = useAuth();
    const [showLogin, setShowLogin] = useState(false);
    const [showSignup, setShowSignup] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    return (
        <>
            <nav className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
                <div className="container mx-auto px-4">
                    <div className="flex items-center justify-between h-14">
                        {/* Logo */}
                        <Link href="/" className="flex items-center gap-2 group">
                            <div className="text-xl font-bold text-foreground">
                                Kostry
                            </div>
                        </Link>

                        {/* Desktop Navigation */}
                        <div className="hidden md:flex items-center gap-4">
                            <Link href="/explore">
                                <Button variant="ghost" size="sm" className="gap-2 text-foreground hover:text-primary">
                                    <BookOpen className="h-4 w-4" />
                                    Explore
                                </Button>
                            </Link>

                            {user && (
                                <>
                                    <Link href="/create">
                                        <Button variant="ghost" size="sm" className="gap-2 text-foreground hover:text-primary">
                                            <PenTool className="h-4 w-4" />
                                            Create
                                        </Button>
                                    </Link>
                                    <Link href="/dashboard/merge-requests">
                                        <Button variant="ghost" size="sm" className="gap-2 text-foreground hover:text-primary">
                                            <GitBranch className="h-4 w-4" />
                                            Dashboard
                                        </Button>
                                    </Link>
                                </>
                            )}

                            {user ? (
                                <>
                                    <Link href={`/profile/${user.username}`}>
                                        <Button variant="ghost" size="sm" className="gap-2 text-foreground hover:text-primary">
                                            <User className="h-4 w-4" />
                                            {user.displayName}
                                        </Button>
                                    </Link>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={logout}
                                        className="gap-2 text-muted-foreground hover:text-destructive"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        Logout
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setShowLogin(true)}
                                        className="text-foreground"
                                    >
                                        Log In
                                    </Button>
                                    <Button
                                        size="sm"
                                        className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                                        onClick={() => setShowSignup(true)}
                                    >
                                        Sign Up
                                    </Button>
                                </>
                            )}
                        </div>

                        {/* Mobile Menu Button */}
                        <button
                            className="md:hidden text-foreground"
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        >
                            {mobileMenuOpen ? (
                                <X className="h-5 w-5" />
                            ) : (
                                <Menu className="h-5 w-5" />
                            )}
                        </button>
                    </div>

                    {/* Mobile Menu */}
                    {mobileMenuOpen && (
                        <div className="md:hidden py-4 space-y-2 border-t border-border">
                            <Link href="/explore" onClick={() => setMobileMenuOpen(false)}>
                                <Button variant="ghost" size="sm" className="w-full justify-start gap-2">
                                    <BookOpen className="h-4 w-4" />
                                    Explore
                                </Button>
                            </Link>

                            {user && (
                                <>
                                    <Link href="/create" onClick={() => setMobileMenuOpen(false)}>
                                        <Button variant="ghost" size="sm" className="w-full justify-start gap-2">
                                            <PenTool className="h-4 w-4" />
                                            Create
                                        </Button>
                                    </Link>
                                    <Link href="/dashboard/merge-requests" onClick={() => setMobileMenuOpen(false)}>
                                        <Button variant="ghost" size="sm" className="w-full justify-start gap-2">
                                            <GitBranch className="h-4 w-4" />
                                            Dashboard
                                        </Button>
                                    </Link>
                                </>
                            )}

                            {user ? (
                                <>
                                    <Link href={`/profile/${user.username}`} onClick={() => setMobileMenuOpen(false)}>
                                        <Button variant="ghost" size="sm" className="w-full justify-start gap-2">
                                            <User className="h-4 w-4" />
                                            {user.displayName}
                                        </Button>
                                    </Link>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            logout();
                                            setMobileMenuOpen(false);
                                        }}
                                        className="w-full justify-start gap-2"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        Logout
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setShowLogin(true);
                                            setMobileMenuOpen(false);
                                        }}
                                        className="w-full"
                                    >
                                        Log In
                                    </Button>
                                    <Button
                                        size="sm"
                                        className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                                        onClick={() => {
                                            setShowSignup(true);
                                            setMobileMenuOpen(false);
                                        }}
                                    >
                                        Sign Up
                                    </Button>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </nav>

            <LoginModal
                isOpen={showLogin}
                onClose={() => setShowLogin(false)}
                onSwitchToSignup={() => {
                    setShowLogin(false);
                    setShowSignup(true);
                }}
            />
            <SignupModal
                isOpen={showSignup}
                onClose={() => setShowSignup(false)}
                onSwitchToLogin={() => {
                    setShowSignup(false);
                    setShowLogin(true);
                }}
            />
        </>
    );
}
