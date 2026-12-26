/**
 * Converts raw fetch/API errors into calm, user-friendly copy.
 */
export function friendlyErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again in a moment.'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lower = raw.toLowerCase();

  if (!raw) return fallback;
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return 'Looks like you’re offline right now. Check your connection and try again.';
  }
  if (lower.includes('all 10 ai actions') || lower.includes('429') || lower.includes('rate limit') || lower.includes('quota')) {
    return 'You’ve used all 10 AI actions for today. Your quota resets tomorrow!';
  }
  if (lower.includes('please sign in') || lower.includes('401')) {
    return 'Your session expired—please sign in again to continue.';
  }
  if (lower.includes('already exists') || lower.includes('409')) {
    return 'An account with that email already exists. Try signing in instead.';
  }
  if (lower.includes('incorrect email or password')) {
    return 'That email or password didn’t match. Double-check and try again.';
  }
  if (lower.includes('gemini api error') || lower.includes('empty response') || lower.includes('502')) {
    return 'Our book-matching engine hiccuped for a second. Give it another try in a moment.';
  }
  if (lower.includes('json') || lower.includes('unexpected token')) {
    return 'We couldn’t read that response cleanly. Please try again.';
  }

  // Keep already-clean short messages
  if (raw.length <= 160 && !raw.includes('{') && !raw.includes('Error:')) {
    return raw;
  }
  return fallback;
}
