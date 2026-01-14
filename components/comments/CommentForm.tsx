'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/contexts/AuthContext';
import { Send } from 'lucide-react';

interface CommentFormProps {
    targetType: 'story' | 'chapter' | 'comment';
    targetId: string;
    parentComment?: string;
    onCommentAdded?: () => void;
    placeholder?: string;
}

export function CommentForm({
    targetType,
    targetId,
    parentComment,
    onCommentAdded,
    placeholder = "Add a comment..."
}: CommentFormProps) {
    const { user, token } = useAuth();
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!token) {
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
                    Authorization: `Bearer ${token}`,
                },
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
            <div className="bg-card/30 rounded-lg p-4 text-center text-sm text-muted-foreground">
                Please log in to comment
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={placeholder}
                rows={3}
                className="bg-background/50"
                disabled={loading}
            />
            {error && (
                <p className="text-sm text-red-500">{error}</p>
            )}
            <div className="flex justify-end">
                <Button
                    type="submit"
                    disabled={loading || content.trim().length === 0}
                    className="bg-amber-500 hover:bg-amber-600 text-black"
                >
                    <Send className="h-4 w-4 mr-2" />
                    {loading ? 'Posting...' : 'Post Comment'}
                </Button>
            </div>
        </form>
    );
}
