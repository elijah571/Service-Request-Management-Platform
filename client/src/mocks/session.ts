const KEY = "srm-mock-session";

export function getSessionUserId(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setSession(userId: string) {
  try {
    sessionStorage.setItem(KEY, userId);
  } catch {
    /* ignore */
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
