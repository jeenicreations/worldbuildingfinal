import { AppDataStore } from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function isExpressBackendExpected(): boolean {
  if (API_BASE) return true;
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

export interface BackendHealth {
  ok: boolean;
  service?: string;
  activeBackend?: 'firebase' | 'mongodb' | 'none';
  firebaseConfigured?: boolean;
  firebaseConnected?: boolean;
  firebaseAdminConfigured?: boolean;
  firebaseProjectId?: string;
  firebaseMode?: 'admin' | 'client-sdk' | string;
  firebaseError?: string | null;
  mongoConfigured: boolean;
  mongoConnected: boolean;
  dbName: string | null;
  error: string | null;
  timestamp?: string;
}

export async function fetchBackendHealth(): Promise<BackendHealth | null> {
  try {
    const res = await fetch(`${API_BASE}/api/health`, { method: 'GET' });
    if (!res.ok) return null;
    return (await res.json()) as BackendHealth;
  } catch {
    return null;
  }
}

export async function fetchStoreFromBackend(): Promise<{
  ok: boolean;
  backend?: string;
  projectId?: string;
  store?: AppDataStore;
  code?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_BASE}/api/store`, { method: 'GET' });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, code: data.code, error: data.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      backend: data.backend,
      projectId: data.projectId,
      store: data.store as AppDataStore,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function pushStoreToBackend(store: AppDataStore): Promise<{
  ok: boolean;
  backend?: string;
  syncedAt?: string;
  code?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_BASE}/api/store`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(store),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, code: data.code, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, backend: data.backend, syncedAt: data.syncedAt };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}
