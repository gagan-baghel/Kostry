'use client';

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useFollow } from '@/lib/contexts/FollowContext';

interface UserPreview {
    _id: string;
    username: string;
    displayName: string;
    avatar?: string;
    bio?: string;
}

interface UserListModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    users: UserPreview[];
    loading?: boolean;
}

export function UserListModal({ isOpen, onClose, title, users, loading }: UserListModalProps) {
    const { user: currentUser } = useAuth();
    const { isFollowing, toggleFollow } = useFollow();

    const handleFollow = async (userId: string, username: string) => {
        if (!currentUser) return;
        await toggleFollow(userId, username);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="bg-background border border-white/10 text-white sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="text-lg font-medium tracking-tight text-white/90">{title}</DialogTitle>
                </DialogHeader>

                <div className="max-h-[60vh] overflow-y-auto py-2 space-y-4 pr-2">
                    {loading ? (
                        <p className="text-center text-white/40 text-sm py-8 animate-pulse">Loading users...</p>
                    ) : users.length > 0 ? (
                        users.map((user) => {
                            const isOwnProfile = currentUser?.username === user.username;

                            return (
                                <div key={user._id} className="flex items-center justify-between group">
                                    <Link href={`/profile/${user.username}`} onClick={onClose} className="flex items-center gap-3 flex-1">
                                        <div className="h-10 w-10 rounded-full bg-white/5 flex items-center justify-center text-white/60 font-bold text-sm border border-white/10 group-hover:border-white/20 transition-colors">
                                            {user.displayName.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <div className="font-medium text-sm text-white/90 group-hover:text-primary transition-colors">
                                                {user.displayName}
                                            </div>
                                            <div className="text-xs text-white/40">@{user.username}</div>
                                        </div>
                                    </Link>
                                    {!isOwnProfile && currentUser && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleFollow(user._id, user.username)}
                                            className={
                                                isFollowing(user._id)
                                                    ? "h-8 text-xs bg-transparent border-white/10 text-white/60 hover:text-white hover:bg-white/5 rounded-full"
                                                    : "h-8 text-xs bg-white/10 border-white/20 text-white hover:bg-white/20 rounded-full"
                                            }
                                        >
                                            {isFollowing(user._id) ? 'Following' : 'Follow'}
                                        </Button>
                                    )}
                                </div>
                            );
                        })
                    ) : (
                        <p className="text-center text-white/40 text-sm py-8">No users found.</p>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
