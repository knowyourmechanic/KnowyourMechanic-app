import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { deleteMyAccount } from '../lib/data';
import { errorMessage } from '../lib/errors';
import { useI18n } from '../i18n';

// Permanent in-app account deletion (App Store 5.1.1(v)). Two steps: a danger
// button, then a confirmation modal that spells out that it can't be undone.
export default function DeleteAccountSection() {
    const [open, setOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const { logout } = useAuth();
    const navigate = useNavigate();
    const { t } = useI18n();

    const handleDelete = async () => {
        setError('');
        setDeleting(true);
        try {
            await deleteMyAccount();
            await logout();
            navigate('/auth', { replace: true });
        } catch (e) {
            setError(errorMessage(e));
            setDeleting(false);
        }
    };

    return (
        <>
            <button
                onClick={() => setOpen(true)}
                className="w-full py-3 rounded-2xl font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-center justify-center gap-2"
            >
                <Trash2 className="w-4 h-4" /> {t('account.delete')}
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6 z-50"
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                            className="bg-white dark:bg-[var(--app-surface)] rounded-3xl p-6 w-full max-w-xs shadow-2xl"
                        >
                            <div className="text-center mb-5">
                                <div className="w-16 h-16 bg-red-100 dark:bg-red-900/40 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <AlertTriangle className="w-8 h-8 text-red-600" />
                                </div>
                                <h3 className="text-xl font-black text-slate-900 dark:text-[var(--app-text)] mb-2">{t('account.deleteTitle')}</h3>
                                <p className="text-slate-500 dark:text-[var(--app-muted)] text-sm">{t('account.deleteWarn')}</p>
                            </div>
                            {error && <p className="mb-3 text-sm text-red-600 bg-red-100/60 dark:bg-red-950/50 rounded-lg px-3 py-2">{error}</p>}
                            <div className="space-y-2">
                                <button
                                    onClick={handleDelete}
                                    disabled={deleting}
                                    className="w-full bg-red-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                                >
                                    {deleting ? (<><Loader2 className="w-5 h-5 animate-spin" /> {t('account.deleting')}</>) : t('account.deleteConfirm')}
                                </button>
                                <button
                                    onClick={() => { if (!deleting) setOpen(false); }}
                                    className="w-full bg-slate-100 dark:bg-[var(--app-surface-2)] text-slate-600 dark:text-[var(--app-muted)] py-3 rounded-xl font-medium"
                                >
                                    {t('common.cancel')}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
