'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Send } from 'lucide-react';
import { withCsrf } from '@/lib/utils/csrf';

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
    placeholder = "Add a comment...",
    compact = false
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
            const response = await fetch('/api/comments', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...withCsrf(),
                },
                credentials: 'include',
                body: JSON.stringify({
                    targetType,
                    targetId,
                    content,
                    parentComment,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to post comment');
            }

            setContent('');
            if (onCommentAdded) {
                onCommentAdded();
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (!user) {
        return (
            <div className="bg-card/30 rounded-lg p-3 sm:p-4 text-center text-xs sm:text-sm text-muted-foreground">
                Please log in to comment
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className={compact ? "space-y-2" : "space-y-3"}>
            <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={placeholder}
                rows={compact ? 2 : 3}
                className={compact ? "bg-background/50 text-sm" : "bg-background/50"}
                disabled={loading}
            />
            {error && (
                <p className="text-xs sm:text-sm text-destructive">{error}</p>
            )}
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
                    size={compact ? "sm" : "default"}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                    <Send className={compact ? "h-3 w-3 mr-1.5" : "h-4 w-4 mr-2"} />
                    {loading ? 'Posting...' : compact ? 'Reply' : 'Post Comment'}
                </Button>
            </div>
        </form>
    );
}
