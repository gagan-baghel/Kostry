'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Send } from 'lucide-react';
import { apiFetch, errorMessage } from '@/lib/client/api';
import { AuthSwitch } from '@/components/auth/AuthSwitch';

interface CommentFormProps {
    targetType: 'story' | 'chapter' | 'comment';
    targetId: string;
    parentComment?: string;
    onCommentAdded?: () => void;
    placeholder?: string;
    compact?: boolean;
}

export function CommentForm({
    targetType,
    targetId,
    parentComment,
    onCommentAdded,
    placeholder = 'Add a comment...',
    compact = false,
}: CommentFormProps) {
    const { user } = useAuth();
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!user) {
            setError('You must be logged in to comment');
            return;
        }

        if (content.trim().length === 0) {
            setError('Comment cannot be empty');
            return;
        }

        setLoading(true);
        setError('');

        try {
            await apiFetch('/api/comments', {
                method: 'POST',
                json: { targetType, targetId, content, parentComment },
            });

            setContent('');
            if (onCommentAdded) {
                onCommentAdded();
            }
        } catch (err) {
            setError(errorMessage(err, 'Failed to post comment'));
        } finally {
            setLoading(false);
        }
    };

    if (!user) {
        // While the session check runs, a signed-in reader sees a disabled box, not "Please log in".
        return (
            <AuthSwitch
                signedIn={null}
                signedInPending={
                    <Textarea placeholder={placeholder} rows={compact ? 2 : 3} disabled className="bg-background/50" />
                }
                signedOut={
                    <div className="bg-card/30 rounded-lg p-3 sm:p-4 text-center text-xs sm:text-sm text-muted-foreground">
                        Please log in to comment
                    </div>
                }
            />
        );
    }

    return (
        <form onSubmit={handleSubmit} className={compact ? 'space-y-2' : 'space-y-3'}>
            <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={placeholder}
                rows={compact ? 2 : 3}
                className={compact ? 'bg-background/50 text-sm' : 'bg-background/50'}
                disabled={loading}
            />
            {error && <p className="text-xs sm:text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
                {compact && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onCommentAdded && onCommentAdded()}
                        className="text-xs"
                    >
                        Cancel
                    </Button>
                )}
                <Button
                    type="submit"
                    disabled={loading || content.trim().length === 0}
                    size={compact ? 'sm' : 'default'}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                    <Send className={compact ? 'h-3 w-3 mr-1.5' : 'h-4 w-4 mr-2'} />
                    {loading ? 'Posting...' : compact ? 'Reply' : 'Post Comment'}
                </Button>
            </div>
        </form>
    );
}
