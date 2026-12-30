import { auth } from './firebase';

export async function getApiHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (!user) return headers;
  try {
    const token = await user.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Allow fallback when token refresh fails transiently; server verifies token strictly when provided.
  }
  return headers;
}
