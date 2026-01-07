const KEY = "projectIII_admin_auth_v1";

export function loadAdminAuth() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.userId || !data?.email || data?.role !== "admin") return null;
    return data;
  } catch {
    return null;
  }
}

export function saveAdminAuth(user) {
  const data = {
    userId: user.id,
    email: user.email,
    role: user.role,
    displayName: user.displayName ?? null,
  };
  localStorage.setItem(KEY, JSON.stringify(data));
  return data;
}

export function clearAdminAuth() {
  localStorage.removeItem(KEY);
}
