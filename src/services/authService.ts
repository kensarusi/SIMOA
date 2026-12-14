import { UserRole, Usuario } from '../types/iot';

export type BackendRole = 'Superadministrador' | 'Administrador' | 'Operador';
export type BackendUserStatus = 'activo' | 'inactivo';
export type UserThemePreference = 'light' | 'dark' | 'auto';

export interface UserPreferences {
  tema: UserThemePreference;
  zona_preferida_id: string | null;
  preferencias_visualizacion: Record<string, unknown>;
  fecha_actualizacion?: string | null;
}

export interface BackendUserProfile {
  id_usuario: number;
  nombre: string;
  correo: string;
  rol: BackendRole;
  plataforma_activa?: boolean;
  estado: BackendUserStatus;
  fecha_creacion?: string | null;
  fecha_actualizacion?: string | null;
}

export interface CreateUserPayload {
  nombre: string;
  correo: string;
  password: string;
  rol: BackendRole;
  estado: BackendUserStatus;
}

export interface UpdateUserPayload {
  nombre: string;
  correo: string;
  rol: BackendRole;
  estado: BackendUserStatus;
  password?: string;
}

export interface LoginResult {
  user: Usuario;
  backendRole: BackendRole;
  message: string;
}

const ROLE_MAP: Record<BackendRole, UserRole> = {
  Superadministrador: 'superadmin',
  Administrador: 'admin',
  Operador: 'cliente',
};

const ROLE_CARGO: Record<BackendRole, string> = {
  Superadministrador: 'Superadministradora de Plataforma',
  Administrador: 'Administrador del Sistema',
  Operador: 'Operador de Monitoreo',
};

export function mapBackendUser(profile: BackendUserProfile): Usuario {
  if (!Object.hasOwn(ROLE_MAP, profile.rol)) throw new Error("Perfil de usuario desconocido.");
  return {
    id_usuario: String(profile.id_usuario),
    nombre: profile.nombre,
    correo: profile.correo,
    rol: ROLE_MAP[profile.rol],
    platformEnabled: profile.plataforma_activa === true,
    cargo: ROLE_CARGO[profile.rol] || profile.rol,
    empresa: 'SIMOA · Plataforma IoT',
    fecha_registro: profile.fecha_creacion || new Date().toISOString(),
  };
}

function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1] || '') : '';
}

export const ROLE_ALLOWED_TABS: Record<UserRole, readonly string[]> = {
  superadmin: ['platform'],
  admin: ['dashboard', 'devices', 'locations', 'sensors', 'alerts', 'analytics', 'ai', 'users', 'settings', 'help', 'simulator'],
  cliente: ['dashboard', 'alerts', 'analytics', 'help'],
};

export function canAccessTab(role: UserRole, tab: string): boolean {
  return ROLE_ALLOWED_TABS[role]?.includes(tab) ?? false;
}

export function getDefaultTabForRole(role: UserRole): string {
  return role === 'superadmin' ? 'platform' : 'dashboard';
}

export async function loginWithCredentials(
  correo: string,
  password: string
): Promise<LoginResult> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo: correo.trim(), password }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || 'No fue posible iniciar sesión.');
  }

  return {
    user: mapBackendUser(data.user as BackendUserProfile),
    backendRole: (data.user as BackendUserProfile).rol,
    message: data.message || 'Autenticación exitosa',
  };
}

export async function fetchCurrentUser(): Promise<Usuario | null> {
  try {
    const response = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) {
      return null;
    }
    const profile = (await response.json()) as BackendUserProfile;
    return mapBackendUser(profile);
  } catch {
    return null;
  }
}

export async function logoutSession(): Promise<void> {
  const csrfToken = getCookie('simoa_csrf');
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
  }).catch(() => {});
}

export function buildJsonAuthHeaders(): Record<string, string> {
  const csrfToken = getCookie('simoa_csrf');
  return csrfToken
    ? { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }
    : { 'Content-Type': 'application/json' };
}

async function parseAuthJsonResponse<T>(response: Response, fallbackError: string): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data as { detail?: string }).detail || fallbackError);
  }
  return data as T;
}

export async function fetchUsers(): Promise<BackendUserProfile[]> {
  const response = await fetch('/api/auth/users', {
    method: 'GET',
    credentials: 'include',
  });
  return parseAuthJsonResponse<BackendUserProfile[]>(response, 'No fue posible consultar los usuarios.');
}

export async function createUserAccount(payload: CreateUserPayload): Promise<BackendUserProfile> {
  const response = await fetch('/api/auth/users', {
    method: 'POST',
    credentials: 'include',
    headers: buildJsonAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseAuthJsonResponse<BackendUserProfile>(response, 'No fue posible registrar el usuario.');
}

export async function updateUserAccount(
  idUsuario: number,
  payload: UpdateUserPayload
): Promise<BackendUserProfile> {
  const response = await fetch(`/api/auth/users/${idUsuario}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildJsonAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseAuthJsonResponse<BackendUserProfile>(response, 'No fue posible actualizar el usuario.');
}

export async function updateUserRole(
  idUsuario: number,
  rol: BackendRole
): Promise<BackendUserProfile> {
  const response = await fetch(`/api/auth/users/${idUsuario}/rol`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildJsonAuthHeaders(),
    body: JSON.stringify({ rol }),
  });
  return parseAuthJsonResponse<BackendUserProfile>(response, 'No fue posible actualizar el rol.');
}

export async function updateUserStatus(
  idUsuario: number,
  estado: BackendUserStatus
): Promise<BackendUserProfile> {
  const response = await fetch(`/api/auth/users/${idUsuario}/estado`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildJsonAuthHeaders(),
    body: JSON.stringify({ estado }),
  });
  return parseAuthJsonResponse<BackendUserProfile>(response, 'No fue posible cambiar el estado del usuario.');
}

export async function fetchUserPreferences(): Promise<UserPreferences | null> {
  try {
    const response = await fetch('/api/auth/preferences', {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) return null;
    return (await response.json()) as UserPreferences;
  } catch {
    return null;
  }
}

export async function saveUserPreferences(payload: {
  tema: UserThemePreference;
  zona_preferida_id?: string | null;
  preferencias_visualizacion?: Record<string, unknown>;
}): Promise<UserPreferences> {
  const response = await fetch('/api/auth/preferences', {
    method: 'PUT',
    credentials: 'include',
    headers: buildJsonAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return parseAuthJsonResponse<UserPreferences>(response, 'No fue posible guardar las preferencias.');
}
