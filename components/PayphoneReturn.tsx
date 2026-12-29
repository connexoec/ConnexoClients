import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../src/lib/supabase';
import { decodeProfileKey, findProfileByUsername } from '../src/lib/profileLookup';
import { PAYPHONE_PENDING_KEY, functionErrorMessage } from '../src/lib/payphone';

/**
 * Pantalla que aparece cuando el cliente vuelve de PayPhone: confirma el cobro
 * y le muestra el resultado. Sirve a todas las plantillas del perfil público.
 */

const readReturnParams = () => {
  const query = window.location.search + window.location.hash;
  const id = /[?&]id=(\d+)/i.exec(query)?.[1];
  const clientTxId = /[?&]clientTransactionId=([\w-]+)/i.exec(query)?.[1];
  return id && clientTxId ? { id: Number(id), clientTxId } : null;
};

const readPending = (): { path?: string; code?: string } => {
  try { return JSON.parse(sessionStorage.getItem(PAYPHONE_PENDING_KEY) || '{}') || {}; } catch { return {}; }
};

/** El cobro ya tiene respuesta: la dirección vuelve a quedar limpia. */
const clearReturnParams = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete('id');
  url.searchParams.delete('clientTransactionId');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  try { sessionStorage.removeItem(PAYPHONE_PENDING_KEY); } catch { /* sin almacenamiento */ }
};

type Result =
  | { state: 'confirming' }
  | { state: 'approved'; amount: number | null; transactionId: number | string }
  | { state: 'rejected' }
  | { state: 'error'; message: string };

const PayphoneReturn: React.FC = () => {
  const [params] = useState(readReturnParams);
  const [pending] = useState(readPending);
  const [result, setResult] = useState<Result>({ state: 'confirming' });
  const [business, setBusiness] = useState<any>(null);
  const [closed, setClosed] = useState(false);
  const started = useRef(false);

  const confirm = useCallback(async () => {
    if (!params) return;
    setResult({ state: 'confirming' });
    try {
      const lookup = await findProfileByUsername(supabase, decodeProfileKey(window.location.pathname));
      if (!lookup.data) throw new Error('No pudimos identificar el negocio.');
      setBusiness(lookup.data);
      const { data, error } = await supabase.functions.invoke('payphone-process', {
        body: { action: 'confirm', profile_id: lookup.data.id, id: params.id, clientTxId: params.clientTxId },
      });
      if (error || typeof data?.approved !== 'boolean') {
        throw new Error((await functionErrorMessage(error, data)) || 'No pudimos confirmar el pago.');
      }
      clearReturnParams();
      setResult(data.approved
        ? { state: 'approved', amount: data.amount ?? null, transactionId: data.transactionId ?? params.id }
        : { state: 'rejected' });
    } catch (e: any) {
      setResult({ state: 'error', message: e?.message || 'No pudimos confirmar el pago.' });
    }
  }, [params]);

  useEffect(() => {
    if (!params || started.current) return;
    started.current = true;
    confirm();
  }, [params, confirm]);

  if (!params || closed) return null;

  const code = pending.path === window.location.pathname ? pending.code : undefined;
  const waNumber = String(business?.payment_gateways?.whatsapp?.phone || business?.whatsapp || business?.phone || '')
    .replace(/\D/g, '')
    .replace(/^0/, '593');
  const waLink = (text: string) => `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
  const approvedText = result.state === 'approved'
    ? `Hola, pagué con PayPhone${result.amount != null ? ` $${result.amount.toFixed(2)}` : ''}${code ? ` mi pedido #${code}` : ''}. Transacción ${result.transactionId}.`
    : '';
  const helpText = `Hola, intenté pagar con PayPhone${code ? ` mi pedido #${code}` : ''} y no pude ver la confirmación. Transacción ${params.id}.`;

  const primary = 'w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider transition active:scale-95';
  const whatsapp = `${primary} block text-white bg-[#25D366] hover:bg-[#1ebe5d]`;
  const ghost = `${primary} text-white/70 bg-white/5 border border-white/10 hover:text-white`;

  return (
    <div className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-black/90" role="dialog" aria-modal="true" aria-label="Resultado del pago">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b1219] p-6 text-center space-y-4 text-white">
        {result.state === 'confirming' && (
          <>
            <div className="mx-auto animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-white" />
            <h2 className="text-lg font-black">Confirmando tu pago…</h2>
            <p className="text-sm text-white/60">No cierres esta ventana.</p>
          </>
        )}

        {result.state === 'approved' && (
          <>
            <div className="text-5xl">✅</div>
            <h2 className="text-lg font-black">Pago aprobado</h2>
            {result.amount != null && <p className="text-3xl font-black font-mono">${result.amount.toFixed(2)}</p>}
            <p className="text-sm text-white/60">
              {code && <>Pedido <span className="font-bold text-white">#{code}</span> · </>}
              Transacción {result.transactionId}
            </p>
            {waNumber && <a href={waLink(approvedText)} target="_blank" rel="noopener noreferrer" className={whatsapp}>Avisar por WhatsApp</a>}
            {code && (
              <button type="button" onClick={() => window.location.assign(`${window.location.pathname}?pedido=${code}`)} className={ghost}>
                Rastrear mi pedido
              </button>
            )}
          </>
        )}

        {result.state === 'rejected' && (
          <>
            <div className="text-5xl">❌</div>
            <h2 className="text-lg font-black">El pago no se completó</h2>
            <p className="text-sm text-white/60">{code ? `Tu pedido #${code} sigue registrado. ` : ''}Puedes coordinar el pago con el negocio.</p>
            {waNumber && <a href={waLink(helpText)} target="_blank" rel="noopener noreferrer" className={whatsapp}>Escribir por WhatsApp</a>}
          </>
        )}

        {result.state === 'error' && (
          <>
            <div className="text-5xl">⚠️</div>
            <h2 className="text-lg font-black">Falta confirmar tu pago</h2>
            <p className="text-sm text-white/60">{result.message} Reintenta ahora: si no se confirma en 5 minutos, PayPhone devuelve el cobro.</p>
            <button type="button" onClick={confirm} className={`${primary} bg-white text-black`}>Reintentar</button>
            {waNumber && <a href={waLink(helpText)} target="_blank" rel="noopener noreferrer" className={whatsapp}>Escribir por WhatsApp</a>}
          </>
        )}

        {result.state !== 'confirming' && (
          <button type="button" onClick={() => setClosed(true)} className={ghost}>Volver al perfil</button>
        )}
      </div>
    </div>
  );
};

export default PayphoneReturn;
