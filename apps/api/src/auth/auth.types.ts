export type AuthUser = { userId: string; messId: string | null; hostelId?: string | null; role: 'PLATFORM_ADMIN' | 'MESS_MANAGER' | 'STAFF' | 'STUDENT' | 'WARDEN' };
