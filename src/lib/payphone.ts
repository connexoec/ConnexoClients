import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { PaymentGatewaysConfig } from '../../types';

/** Datos del cobro en curso, para mostrarlos al volver de PayPhone. */
export const PAYPHONE_PENDING_KEY = 'cx_payphone';

/** Mensaje que devuelve la función cuando responde con error. */
export const functionErrorMessage = async (error: any, data?: any): Promise<string | null> => {
  if (data?.error) return String(data.error);
  try {
    const body = await error?.context?.json?.();
    return body?.error ? String(body.error) : null;
  } catch {
    return null;
  }
};

/** Prepara el cobro y lleva al cliente a la pantalla de pago de PayPhone. */
export const startPayphonePayment = async (opts: {
  profileId: string;
  amount: number;
  code: string;
  reference: string;
}) => {
  // Sin parámetros: PayPhone añade los suyos al volver.
  const returnUrl = window.location.origin + window.location.pathname;
  const { data, error } = await supabase.functions.invoke('payphone-process', {
    body: {
      profile_id: opts.profileId,
      amount: opts.amount,
      orderId: opts.code,
      reference: opts.reference,
      responseUrl: returnUrl,
      cancellationUrl: returnUrl,
    },
  });
  if (error || !data?.payUrl) throw new Error((await functionErrorMessage(error, data)) || 'No pudimos iniciar el pago.');
  try {
    sessionStorage.setItem(PAYPHONE_PENDING_KEY, JSON.stringify({ path: window.location.pathname, code: opts.code }));
  } catch { /* sin almacenamiento: el pago sigue igual */ }
  window.location.assign(data.payUrl);
};

/**
 * Credenciales de PayPhone del panel. Viven en `payment_secrets` (solo las ve el
 * dueño); en `profiles.payment_gateways` queda únicamente lo que ve el visitante.
 */
export const usePayphoneGateways = (userId: string | undefined, initial: PaymentGatewaysConfig) => {
  const [token, setToken] = useState(initial.payphone?.token ?? '');
  const [storeId, setStoreId] = useState(initial.payphone?.storeId ?? '');
  const [hasRow, setHasRow] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    supabase.from('payment_secrets').select('payphone_token, payphone_client_id').eq('profile_id', userId).maybeSingle()
      .then(({ data }) => {
        if (!alive || !data) return;
        setHasRow(true);
        setToken(data.payphone_token || '');
        setStoreId(data.payphone_client_id || '');
      });
    return () => { alive = false; };
  }, [userId]);

  /** Guarda todo y devuelve la configuración pública que quedó en el perfil. */
  const save = async (config: PaymentGatewaysConfig): Promise<PaymentGatewaysConfig> => {
    const enabled = !!config.payphone?.enabled;
    if (enabled && (!token.trim() || !storeId.trim())) {
      throw new Error('Para activar PayPhone completa el token y el Store ID.');
    }
    // Primero las credenciales: si fallan, el perfil se queda como estaba.
    if (hasRow || token.trim() || storeId.trim()) {
      const { error } = await supabase.from('payment_secrets').upsert(
        { profile_id: userId, payphone_token: token.trim() || null, payphone_client_id: storeId.trim() || null, updated_at: new Date().toISOString() },
        { onConflict: 'profile_id' },
      );
      if (error) throw new Error(`No se pudieron guardar las credenciales de PayPhone: ${error.message}`);
      setHasRow(true);
    }
    const publicConfig: PaymentGatewaysConfig = { ...config, payphone: { enabled } };
    const { error } = await supabase.from('profiles').update({ payment_gateways: publicConfig }).eq('id', userId);
    if (error) throw error;
    return publicConfig;
  };

  return { token, setToken, storeId, setStoreId, save };
};
