import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';


if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not defined in environment variables');
}

const JWT_SECRET = process.env.JWT_SECRET!;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const DEFAULT_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function parseExpiresInToSeconds(value: string | number): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
        const asNumber = Number(trimmed);
        return Number.isFinite(asNumber) ? asNumber : null;
    }
    const match = trimmed.match(/^(\d+)\s*([smhd])$/i);
    if (!match) return null;
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isFinite(amount)) return null;
    switch (unit) {
        case 's':
            return amount;
        case 'm':
            return amount * 60;
        case 'h':
            return amount * 60 * 60;
        case 'd':
            return amount * 60 * 60 * 24;
        default:
            return null;
    }
}

export function getJwtCookieMaxAgeSeconds(): number {
    return parseExpiresInToSeconds(JWT_EXPIRES_IN) ?? DEFAULT_COOKIE_MAX_AGE_SECONDS;
}



/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
}

/**
 * Compare a plain text password with a hashed password
 */
export async function comparePassword(
    password: string,
    hashedPassword: string
): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
}

/**
 * Generate a JWT token for a user
 */
export function generateToken(userId: string): string {
    return jwt.sign({ userId }, JWT_SECRET, {
        expiresIn: JWT_EXPIRES_IN as any,
    });
}

/**
 * Verify and decode a JWT token
 */
export function verifyToken(token: string): { userId: string; iat?: number } | null {
    try {
        const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; iat?: number };
        return decoded;
    } catch (error) {
        return null;
    }
}

/**
 * Extract token from Authorization header
 */
export function extractToken(authHeader: string | null): string | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    return authHeader.substring(7);
}
