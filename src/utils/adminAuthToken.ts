import { auth } from '../firebase';

let inMemoryTeacherToken: string | null = null;

export function setTeacherAuthToken(token: string | null): void {
  inMemoryTeacherToken = token && token.trim() ? token.trim() : null;
}

export function getTeacherAuthToken(): string | null {
  return inMemoryTeacherToken;
}

export async function getAdminBearerToken(): Promise<string | null> {
  if (inMemoryTeacherToken) {
    return inMemoryTeacherToken;
  }
  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

export async function requireAdminBearerToken(): Promise<string> {
  const token = await getAdminBearerToken();
  if (!token) {
    throw new Error('Bitte melde dich mit deinem Admin- oder Lehrer-Konto an.');
  }
  return token;
}
