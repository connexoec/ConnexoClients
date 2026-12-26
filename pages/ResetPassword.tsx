import React, { useState } from 'react';
import { Button, Input, Card } from '../components/ui';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { supabase } from '../src/lib/supabase';

const MIN_LENGTH = 8;

interface ResetPasswordProps {
  email: string;
  onDone: () => void;
}

const ResetPassword: React.FC<ResetPasswordProps> = ({ email, onDone }) => {
  const { t } = useLanguage();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_LENGTH) { setError(t('reset_new_min')); return; }
    if (password !== confirm) { setError(t('account_password_mismatch')); return; }

    setError('');
    setIsSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSaved(true);
    } catch (err: any) {
      console.error('No se pudo guardar la contraseña nueva:', err?.message || err);
      if (err?.code === 'same_password') setError(t('reset_new_same'));
      else if (err?.code === 'weak_password') setError(err.message);
      else setError(t('account_password_update_error'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => { void supabase.auth.signOut({ scope: 'local' }); };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-md flex flex-col gap-4">
        <img src="/connexo-iso-word-o.png" alt="Connexo Logo" className="w-48 mx-auto mb-8" />
        <Card>
          <h2 className="text-2xl font-bold text-center mb-2" style={{ fontFamily: 'var(--font-heading)', fontStyle: 'italic' }}>
            {t('reset_new_title')}
          </h2>
          <p className="text-center text-[var(--text-secondary)] mb-6 break-all">{email}</p>

          {saved ? (
            <div className="space-y-4">
              <div className="text-center p-4 bg-green-900/50 border border-green-500 rounded-lg">
                <p>{t('reset_new_done')}</p>
              </div>
              <Button type="button" className="w-full" onClick={onDone}>{t('reset_new_continue')}</Button>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <Input id="new-password" label={t('account_new_password_label')} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Input id="confirm-password" label={t('account_confirm_password_label')} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              {error && <p className="text-red-400 text-sm text-center py-2" role="alert">{error}</p>}
              <Button type="submit" className="w-full !mt-6" disabled={isSaving}>
                {isSaving ? t('updating') : t('reset_new_save')}
              </Button>
              <p className="text-center text-sm">
                <button type="button" onClick={handleCancel} className="font-semibold text-[var(--primary-orange)] hover:underline">
                  {t('reset_new_cancel')}
                </button>
              </p>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
};

export default ResetPassword;
