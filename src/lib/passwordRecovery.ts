import { useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

const STORAGE_KEY = 'cnx_password_recovery';

const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const queryParams = new URLSearchParams(window.location.search);
const urlParam = (name: string) => hashParams.get(name) ?? queryParams.get(name);

const arrivedByRecoveryLink = urlParam('type') === 'recovery';

export const authLinkFailed = !!(urlParam('error_code') || urlParam('error_description'));

const readStored = (): string | null => {
  try { return sessionStorage.getItem(STORAGE_KEY); } catch { return null; }
};

let recoveryUserId: string | null = readStored();
let settling = arrivedByRecoveryLink;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const setRecoveryUser = (id: string | null) => {
  recoveryUserId = id;
  try {
    if (id) sessionStorage.setItem(STORAGE_KEY, id);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {}
  notify();
};

export const watchPasswordRecovery = (client: SupabaseClient) => {
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && arrivedByRecoveryLink && session) setRecoveryUser(session.user.id);
    else if (event === 'SIGNED_OUT') setRecoveryUser(null);
  });

  if (arrivedByRecoveryLink) {
    client.auth.initialize().finally(() => setTimeout(() => { settling = false; notify(); }, 0));
  }
};

export const finishPasswordRecovery = () => setRecoveryUser(null);
export const useRecoveryUserId = () => useSyncExternalStore(subscribe, () => recoveryUserId);
export const useRecoverySettling = () => useSyncExternalStore(subscribe, () => settling);
