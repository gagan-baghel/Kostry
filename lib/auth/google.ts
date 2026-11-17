import { OAuth2Client, TokenPayload } from 'google-auth-library';
import User from '@/lib/models/User';
import { buildCaseInsensitiveUsernameRegex } from '@/lib/api/user-lookup';
import { log } from '@/lib/log';

export type VerifiedGoogleUser = {
    googleId: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
    avatar?: string;
};

let googleClient: OAuth2Client | null = null;

export function getGoogleClientId() {
    const serverClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (serverClientId) {
        return serverClientId;
    }

    const publicClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
    if (publicClientId) {
        if (process.env.NODE_ENV !== 'test') {
            log.warn('auth.google_client_id_fallback', {
                note: 'GOOGLE_CLIENT_ID is not set; using NEXT_PUBLIC_GOOGLE_CLIENT_ID for server-side verification.',
            });
        }
        return publicClientId;
    }

    throw new Error('GOOGLE_CLIENT_ID must be configured in the server environment.');
}

export function isGoogleSwipeEnabled() {
    return process.env.GOOGLE_SWIPE_LOGIN === '1' && Boolean(process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export async function verifyGoogleAuthorizationCode(code: string, origin: string): Promise<VerifiedGoogleUser> {
    if (!isGoogleSwipeEnabled()) throw new Error('Google authorization-code login is disabled');
    const client = new OAuth2Client(getGoogleClientId(), process.env.GOOGLE_CLIENT_SECRET!.trim(), origin);
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) throw new Error('Google did not return an identity token');
    return verifyGoogleCredential(tokens.id_token);
}

function getGoogleClient() {
    if (!googleClient) {
        googleClient = new OAuth2Client(getGoogleClientId());
    }
    return googleClient;
}

function normalizeGooglePayload(payload: TokenPayload): VerifiedGoogleUser {
    const googleId = payload.sub;
    const email = payload.email?.trim().toLowerCase() || '';
    // Never fall back to the email: the display name is public.
    const displayName = payload.name?.trim() || payload.given_name?.trim() || 'Reader';
    const avatar = payload.picture?.trim() || undefined;

    return {
        googleId,
        email,
        emailVerified: payload.email_verified === true,
        displayName,
        avatar,
    };
}

export async function verifyGoogleCredential(credential: string): Promise<VerifiedGoogleUser> {
    const ticket = await getGoogleClient().verifyIdToken({
        idToken: credential,
        audience: getGoogleClientId(),
    });
    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
        throw new Error('Google did not return a valid identity payload.');
    }

    return normalizeGooglePayload(payload);
}

function slugifyBaseUsername(input: string) {
    const normalized = input
        .normalize('NFKD')
        .replace(/[^\w\s.-]/g, '')
        .replace(/[\s.-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toLowerCase();

    const compact = normalized.replace(/[^a-z0-9_]/g, '');
    if (compact.length >= 3) {
        return compact.slice(0, 30);
    }

    if (compact.length > 0) {
        return compact.padEnd(3, '0').slice(0, 30);
    }

    return 'user';
}

const MAX_USERNAME_PROBES = 10;

/**
 * Best-effort unique username. Two callers signing up at the same moment can
 * both clear the same probe before either inserts, so this is NOT a guarantee.
 * The probe is case-insensitive, like every username lookup; the unique index
 * on `username` is case-sensitive, so it backs up exact duplicates (E11000,
 * 409 via handleApiError) but not a simultaneous "Alice" / "alice" signup.
 * The probe loop exists to make collisions rare and to produce a readable name.
 *
 * Bounded at MAX_USERNAME_PROBES so a hot base name ("john" from John) costs
 * at most 10 round-trips instead of scanning a sequence unbounded; after that we
 * jump straight to a random suffix, which effectively cannot collide.
 */
export async function ensureUniqueUsername(baseInput: string) {
    const base = slugifyBaseUsername(baseInput);

    const withSuffix = (suffixText: string) => `${base.slice(0, Math.max(3, 30 - suffixText.length))}${suffixText}`;

    let candidate = base;
    for (let suffix = 1; suffix <= MAX_USERNAME_PROBES; suffix += 1) {
        // Case-insensitive, like every username lookup: "alice" must not be
        // handed out while "Alice" exists.
        if (!(await User.exists({ username: { $regex: buildCaseInsensitiveUsernameRegex(candidate) } }))) {
            return candidate;
        }
        candidate = withSuffix(String(suffix));
    }

    return withSuffix(Math.random().toString(36).slice(2, 8));
}
