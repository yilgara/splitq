export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

const TOKEN_KEY = "splitq_token";
const USER_KEY = "splitq_user";

export type User = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
};

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as User) : null;
}

function store(token: string, user: User) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (data as { detail?: string }).detail || `request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function signup(
  email: string,
  password: string,
  displayName?: string,
): Promise<User> {
  const data = await postJson<{ token: string; user: User }>(
    "/api/auth/signup",
    { email, password, display_name: displayName },
  );
  store(data.token, data.user);
  return data.user;
}

export async function signin(email: string, password: string): Promise<User> {
  const data = await postJson<{ token: string; user: User }>(
    "/api/auth/signin",
    { email, password },
  );
  store(data.token, data.user);
  return data.user;
}

export async function fetchMe(): Promise<User | null> {
  const token = getToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    clearAuth();
    return null;
  }
  return (await res.json()) as User;
}

export async function updateProfile(patch: {
  display_name?: string;
  email?: string;
}): Promise<User> {
  const token = getToken();
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { detail?: string }).detail || `request failed (${res.status})`,
    );
  }
  const user = data as User;
  const t = getToken();
  if (t) localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export async function deleteAccount(): Promise<void> {
  const token = getToken();
  if (!token) {
    clearAuth();
    return;
  }
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok && res.status !== 204) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      (data as { detail?: string }).detail || `request failed (${res.status})`,
    );
  }
  clearAuth();
}

export async function signout(): Promise<void> {
  const token = getToken();
  if (token) {
    await fetch(`${API_BASE}/api/auth/signout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  clearAuth();
}
