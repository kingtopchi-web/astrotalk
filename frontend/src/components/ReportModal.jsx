import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Flag, X, ShieldAlert, CheckCircle2, Loader2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getApiUrl } from '../utils/apiConfig';

const FALLBACK_REASONS = [
  { label: 'Abusive or Harassing Behavior / अभद्र व्यवहार', category: 'HARASSMENT', severity: 'HIGH' },
  { label: 'Fraud, Scam or Asking Money Outside Platform / धोखाधड़ी या बाहर पैसे मांगना', category: 'FRAUD_OR_SCAM', severity: 'CRITICAL' },
  { label: 'Inappropriate Conduct During Call or Chat / कॉल या चैट में गलत आचरण', category: 'INAPPROPRIATE_BEHAVIOR', severity: 'HIGH' },
  { label: 'No-Show / Did Not Join Session / समय पर सेशन में नहीं आए', category: 'NO_SHOW', severity: 'MEDIUM' },
  { label: 'Billing / Payment / Refund Issue / पेमेंट या बिलिंग समस्या', category: 'PAYMENT_DISPUTE', severity: 'MEDIUM' },
  { label: 'Other Issue / अन्य समस्या', category: 'OTHER', severity: 'LOW' }
];

export default function ReportModal({
  isOpen,
  onClose,
  reportedId,
  reportedName,
  reportedRole = 'EXPERT',
  consultationId = null,
  conversationId = null,
  context = 'GENERAL',
  onSuccess
}) {
  const { user } = useAuth();
  const [reasons, setReasons] = useState(FALLBACK_REASONS);
  const [loadingReasons, setLoadingReasons] = useState(false);
  const [selectedReason, setSelectedReason] = useState(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedReport, setSubmittedReport] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedReason(null);
    setDescription('');
    setError('');
    setSubmittedReport(null);

    const fetchDynamicReasons = async () => {
      try {
        setLoadingReasons(true);
        const roleQuery = user?.role ? `?role=${encodeURIComponent(user.role)}` : '';
        const res = await axios.get(getApiUrl(`/reports/reasons${roleQuery}`));
        if (res.data?.success && Array.isArray(res.data.reasons) && res.data.reasons.length > 0) {
          setReasons(res.data.reasons);
        }
      } catch (err) {
        // Keep fallback reasons silently if network hiccups
      } finally {
        setLoadingReasons(false);
      }
    };
    fetchDynamicReasons();
  }, [isOpen, user?.role]);

  if (!isOpen || !reportedId) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!selectedReason) {
      setError('Please select a reason for reporting / कृपया रिपोर्ट करने का कारण चुनें।');
      return;
    }
    if (!description.trim() || description.trim().length < 5) {
      setError('Please describe what happened (at least 5 characters) / कृपया समस्या के बारे में कम से कम 5 अक्षर लिखें।');
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      setError('Please login first to submit a report.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await axios.post(
        getApiUrl('/reports'),
        {
          reportedId,
          reportedRole,
          consultationId,
          conversationId,
          context,
          reason: selectedReason.label,
          category: selectedReason.category || 'OTHER',
          severity: selectedReason.severity || 'MEDIUM',
          description: description.trim()
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setSubmittedReport(res.data?.report || { reason: selectedReason.label });
      if (typeof onSuccess === 'function') {
        onSuccess(res.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-rose-50/80 dark:bg-rose-950/30 border-b border-rose-100 dark:border-rose-900/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Flag size={20} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                Report {reportedRole === 'EXPERT' ? 'Expert' : 'User / Client'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {reportedName ? `Reporting: ${reportedName}` : 'Submit a safety or conduct report to Admin'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        {submittedReport ? (
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <div>
              <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">Report Submitted Successfully</h4>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Aapki report Admin Safety Team ke paas bhej di gayi hai. Janch ke baad uchit karwayi ki jayegi aur aapko notification milega.
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 font-medium">
              Reason: <strong className="text-slate-900 dark:text-white">{submittedReport.reason}</strong>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm hover:opacity-90 transition cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                1. Select Reason / रिपोर्ट का कारण चुनें *
              </label>
              {loadingReasons ? (
                <div className="flex items-center gap-2 text-xs text-slate-400 py-3">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Loading reasons...</span>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {reasons.map((item, idx) => {
                    const isSelected = selectedReason?.label === item.label;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedReason(item)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-800 dark:text-rose-200 ring-1 ring-rose-400'
                            : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <span>{item.label}</span>
                        {isSelected && <CheckCircle2 size={15} className="text-rose-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                2. Describe Issue in Detail / पूरी जानकारी लिखें *
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                placeholder="Please explain what happened during the session or chat..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 resize-none"
                required
              />
              <div className="flex justify-between items-center mt-1 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <ShieldAlert size={12} className="text-amber-500" />
                  Directly reviewed by Platform Admin
                </span>
                <span>{description.length}/2000</span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs sm:text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <Flag size={15} />}
                <span>{submitting ? 'Submitting...' : 'Submit Report'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
