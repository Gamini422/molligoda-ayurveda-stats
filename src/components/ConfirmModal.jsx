
export default function ConfirmModal({
  open,
  title = 'තහවුරු කරන්න (Confirm Action)',
  message = 'ඔබට මෙය සිදු කිරීමට අවශ්‍ය බව විශ්වාසද?',
  confirmLabel = 'ඔව්, තහවුරු කරමි',
  cancelLabel = 'නැත (Cancel)',
  variant = 'danger', // 'danger' | 'warning' | 'primary'
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  const btnStyles = {
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    warning: 'bg-amber-600 hover:bg-amber-700 text-white',
    primary: 'bg-teal-800 hover:bg-teal-900 text-white',
  };

  const iconStyles = {
    danger: 'text-rose-600 bg-rose-100',
    warning: 'text-amber-600 bg-amber-100',
    primary: 'text-teal-700 bg-teal-100',
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${
              iconStyles[variant] || iconStyles.danger
            }`}
          >
            <i className="fa-solid fa-triangle-exclamation" />
          </div>
          <h3 className="font-extrabold text-base text-slate-900">{title}</h3>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">{message}</p>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 ${
              btnStyles[variant] || btnStyles.danger
            }`}
          >
            {loading && <i className="fa-solid fa-spinner animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
