export function isCompletedLoginGesture(deltaX: number, deltaY: number, travel: number): boolean {
    if (![deltaX, deltaY, travel].every(Number.isFinite) || travel <= 0) return false;
    if (Math.hypot(deltaX, deltaY) <= 8) return true;
    return Math.abs(deltaY) <= 48 && deltaX >= travel * 0.8;
}
