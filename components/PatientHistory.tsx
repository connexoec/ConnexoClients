import React, { useState } from 'react';
import { supabase } from '../src/lib/supabase';

/**
 * Historia del paciente dentro del carnet (plantillas médica y veterinaria).
 * Para abrirla se piden el código (ya está en el carnet) y el teléfono o correo
 * de la ficha.
 */
interface PatientHistoryProps {
  ownerId: string | null;
  memberCode: string;
  kind: 'medical' | 'petcare';
  /** Color base de la plantilla (#rrggbb) para bordes y detalles. */
  tone: string;
  accent: string;
  isMobilePreview?: boolean;
  allowDownload?: boolean;
  clinicName?: string;
  patientName?: string;
}

const formatDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });

export const PatientHistory: React.FC<PatientHistoryProps> = ({
  ownerId, memberCode, kind, tone, accent, isMobilePreview, allowDownload = false, clinicName, patientName,
}) => {
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState('');
  const [records, setRecords] = useState<any[] | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const icon = kind === 'medical' ? '🩺' : '🐾';

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact.trim() || loading) return;
    setMessage('');
    if (isMobilePreview) { setRecords([]); return; }
    if (!ownerId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc(kind === 'medical' ? 'get_medical_records' : 'get_petcare_records', {
        p_restaurant_id: ownerId, p_member_code: memberCode, p_contact: contact.trim(),
      });
      if (error) throw error;
      if (data?.status === 'ok') setRecords(Array.isArray(data.records) ? data.records : []);
      else if (data?.status === 'blocked') setMessage('Demasiados intentos. Vuelve a probar más tarde.');
      else setMessage('Ese dato no coincide con tu ficha. Si no registraste teléfono ni correo, pídelo en la clínica.');
    } catch (err) {
      console.error('patient history error:', err);
      setMessage('No pudimos abrir tu historia. Intenta de nuevo más tarde.');
    } finally { setLoading(false); }
  };

  const downloadPDF = async () => {
    if (pdfBusy || !records || records.length === 0) return;
    setPdfBusy(true);
    try {
      const { default: jsPDF } = await import('jspdf');
      const autoTable = (await import('jspdf-autotable')).default;
      const doc = new jsPDF();
      doc.setFontSize(18); doc.setTextColor(20, 20, 20);
      doc.text(clinicName || 'Historia Clínica', 14, 18);
      doc.setFontSize(11); doc.setTextColor(120, 120, 120);
      doc.text(`Paciente: ${patientName || '-'} · ${memberCode}`, 14, 25);
      doc.text(`Generado: ${new Date().toLocaleString('es-EC')}`, 14, 31);
      doc.setDrawColor(37, 99, 235); doc.setLineWidth(0.6); doc.line(14, 35, 196, 35);
      autoTable(doc, {
        startY: 42,
        head: [['Fecha', 'Tipo', 'Diagnóstico', 'Tratamiento', 'Medicación', 'Próx. visita']],
        body: records.map((r: any) => [
          r.record_date || '', r.record_type || '', r.diagnosis || '', r.treatment || '', r.medications || '', r.next_visit_date || '',
        ]),
        theme: 'striped',
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 2.5, valign: 'top' },
      });
      doc.save(`historia-${memberCode || 'paciente'}.pdf`);
    } catch (e) { console.error('pdf error:', e); alert('No se pudo generar el PDF. Intenta de nuevo.'); }
    finally { setPdfBusy(false); }
  };

  return (
    <div className="mt-3">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full text-left text-[10px] font-black uppercase tracking-widest flex items-center justify-between py-1" style={{ color: `${accent}cc` }}>
        <span>📋 Historial médico{records ? ` (${records.length} registro${records.length !== 1 ? 's' : ''})` : ''}</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>

      {open && records === null && (
        <form onSubmit={handleOpen} className="mt-2 space-y-2">
          <p className="text-[11px] text-gray-400 leading-snug">Por tu privacidad, escribe el teléfono o correo con el que te registraste.</p>
          <input type="text" value={contact} onChange={(e) => { setContact(e.target.value); setMessage(''); }} placeholder="Teléfono o correo" autoComplete="off"
            className="w-full bg-black/40 border text-white text-sm rounded-xl px-4 py-3 focus:outline-none placeholder-gray-600" style={{ borderColor: `${tone}33` }} />
          <button type="submit" disabled={loading || !contact.trim()} style={{ backgroundColor: accent }} className="w-full py-3 rounded-xl text-white font-black text-xs uppercase tracking-wider disabled:opacity-50 transition-all hover:brightness-110">
            {loading ? 'Comprobando...' : 'Ver mi historia'}
          </button>
          {message && <p role="alert" className="text-[11px] text-amber-200 text-center leading-snug">{message}</p>}
        </form>
      )}

      {open && records !== null && (
        <div className="mt-2 space-y-2 max-h-64 overflow-y-auto pr-1">
          {records.length === 0 && <p className="text-xs text-gray-400 text-center py-2">Todavía no hay registros en tu historia.</p>}
          {allowDownload && records.length > 0 && (
            <button type="button" onClick={downloadPDF} disabled={pdfBusy}
              className="w-full py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider disabled:opacity-50 transition flex items-center justify-center gap-2" style={{ color: accent, backgroundColor: `${tone}26`, borderColor: `${tone}4d` }}>
              📄 {pdfBusy ? 'Generando...' : 'Descargar mi historia (PDF)'}
            </button>
          )}
          {records.map((rec: any, i: number) => (
            <div key={rec.id ?? i} className="bg-black/40 border rounded-xl p-3 text-xs" style={{ borderColor: `${tone}26` }}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-black text-white/90">{rec.record_type}</span>
                <span className="text-gray-400 text-[10px]">{formatDate(rec.record_date)}</span>
              </div>
              {rec.pet_name && <div className="text-[10px] mb-1" style={{ color: `${tone}cc` }}>{icon} {rec.pet_name}</div>}
              {rec.diagnosis && <div className="text-white/75"><span className="text-gray-400 font-bold">Dx: </span>{rec.diagnosis}</div>}
              {rec.treatment && <div className="text-white/75"><span className="text-gray-400 font-bold">Tto: </span>{rec.treatment}</div>}
              {rec.medications && <div className="text-white/75"><span className="text-gray-400 font-bold">Med: </span>{rec.medications}</div>}
              {rec.next_visit_date && <div className="mt-1 text-amber-300 text-[10px] font-bold">📅 Próxima: {formatDate(rec.next_visit_date)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
