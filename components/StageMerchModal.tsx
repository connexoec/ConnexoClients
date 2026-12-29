import React, { useState } from 'react';
import { FaTimes, FaWhatsapp } from 'react-icons/fa';
import { KitProvider, readableOn, shade, waDigits } from './PublicKit';
import { PaymentOptions, hasPaymentMethod } from './PaymentOptions';
import { SubscriptionPricePicker } from './SubscriptionPricePicker';
import { PERIOD_LABEL, defaultPeriod, isSubscription, tierUnitPrice } from '../src/lib/memberPlans';

/** Producto de merch de la plantilla Artista, con las formas de cobro del artista. */

/** Monto de un precio escrito como texto, solo si es una cifra única («$25», «12,50 USD»). Si no, 0. */
const exactAmount = (raw: unknown) => {
  const s = String(raw ?? '').replace(/\s/g, '').replace(/^(US)?\$/i, '').replace(/(USD|\$)$/i, '');
  if (/^\d+([.,]\d{1,2})?$/.test(s)) return Number(s.replace(',', '.'));
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) return Number(s.replace(/,/g, ''));
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
  return 0;
};

/** Con pedido mínimo o adicionales obligatorios con costo, el precio base no es el total: se coordina por chat. */
const priceIsTotal = (p: any) =>
  !(Number(p?.minQty) > 1) && !(p?.extras || []).some((g: any) => g?.required && (g.options || []).some((o: any) => Number(o?.price) > 0));

const newReference = () => `M-${Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, 'X')}`;

interface Props {
  profile: any;
  ownerId?: string | null;
  product: any;
  onClose: () => void;
}

export const StageMerchModal: React.FC<Props> = ({ profile, ownerId, product, onClose }) => {
  const accent: string = profile?.borderColor || profile?.buttonColor || '#22d3ee';
  const onAccent = readableOn(accent, '#06060c');
  const font = profile?.fontFamily || "'Space Grotesk', sans-serif";
  const subscription = isSubscription(product);
  const [period, setPeriod] = useState(() => defaultPeriod(product?.subscription));
  const [reference] = useState(newReference);

  const soldOut = product?.available === false || product?.stock === 0;
  const amount = soldOut || !priceIsTotal(product) ? 0 : subscription ? tierUnitPrice(product.subscription, period) : exactAmount(product?.price);
  const payable = amount > 0 && hasPaymentMethod(profile, ownerId);
  const concept = subscription ? `«${product.name}» (plan ${PERIOD_LABEL[period].toLowerCase()})` : `«${product.name}»`;
  const whatsapp = waDigits(profile?.whatsapp);
  const description = product.longDescription || product.shortDescription;

  return (
    <KitProvider theme={{
      accent, accentLight: shade(accent, 0.25), accentDark: shade(accent, -0.25),
      bg: profile?.backgroundColor || '#06060c', surface: '#0b0b14', text: '#ffffff', onAccent,
      titleFont: font, bodyFont: font, heading: 'slash', logo: 'round',
    }}>
      <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true">
        <div className="bg-gray-900 w-full max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl relative max-h-full flex flex-col overflow-hidden border border-white/10" style={{ fontFamily: font }} onClick={e => e.stopPropagation()}>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center">
            <FaTimes />
          </button>
          <div className="min-h-0 overflow-y-auto">
            {product.imageURL && <img src={product.imageURL} alt={product.name} className="w-full h-64 object-cover" />}
            <div className="p-6">
              <h3 className={`text-2xl font-black text-white ${product.imageURL ? '' : 'pr-10'}`}>{product.name}</h3>
              {subscription ? (
                <div className="mt-3"><SubscriptionPricePicker subscription={product.subscription} accent={accent} period={period} onPeriodChange={setPeriod} /></div>
              ) : product.price && <p className="text-xl font-black mt-1" style={{ color: accent }}>{product.price}</p>}
              {description && <p className="text-white/60 text-sm mt-3 whitespace-pre-wrap">{description}</p>}

              {payable && (
                <div className="mt-5">
                  <PaymentOptions profile={profile} ownerId={ownerId} amount={amount} reference={reference} concept={concept} />
                </div>
              )}

              {whatsapp && (
                <a
                  href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola! Quiero comprar: ${product.name}`)}`}
                  target="_blank" rel="noopener noreferrer"
                  className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-black uppercase tracking-wider ${payable ? 'mt-3 border border-white/15 text-white' : 'mt-5'}`}
                  style={payable ? undefined : { background: accent, color: onAccent }}
                >
                  {payable ? <><FaWhatsapp className="text-[#25D366]" /> Consultar por WhatsApp</> : 'Comprar por WhatsApp'}
                </a>
              )}
              {product.linkURL && (
                <a href={product.linkURL} target="_blank" rel="noopener noreferrer"
                  className="mt-2 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border border-white/15 text-white">
                  Ver más
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </KitProvider>
  );
};

export default StageMerchModal;
