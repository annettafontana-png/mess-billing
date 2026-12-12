export const TOKEN_KEY = 'messflow_access_token';
export const ROLE_KEY = 'messflow_user_role';
export const NAME_KEY = 'messflow_user_name';
export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

export type Role = 'PLATFORM_ADMIN' | 'MESS_MANAGER' | 'STAFF' | 'STUDENT' | 'WARDEN' | '';

export const getToken = () => (typeof window === 'undefined' ? '' : window.localStorage.getItem(TOKEN_KEY) || '');
export const getRole = () => (typeof window === 'undefined' ? '' : (window.localStorage.getItem(ROLE_KEY) || '')) as Role;
export const getName = () => (typeof window === 'undefined' ? '' : window.localStorage.getItem(NAME_KEY) || '');

export function saveSession(token: string, role: string, name?: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(ROLE_KEY, role);
  if (name) window.localStorage.setItem(NAME_KEY, name);
  window.dispatchEvent(new Event('pu:session'));
}

export function signOut() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(ROLE_KEY);
  window.localStorage.removeItem(NAME_KEY);
  window.dispatchEvent(new Event('pu:session'));
  window.location.href = '/login';
}

export const homeFor = (role: Role) => (role === 'STUDENT' ? '/student' : role === 'WARDEN' ? '/warden' : '/');

export const money = (v: unknown) =>
  '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
