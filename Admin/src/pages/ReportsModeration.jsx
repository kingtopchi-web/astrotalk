import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Flag,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  Eye,
  Trash2,
  SlidersHorizontal,
  Plus,
  X,
  User,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Ban,
  Save
} from 'lucide-react';
import { ADMIN_API_URL } from '../utils/apiConfig';

const STATUS_BADGES = {
  PENDING: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  UNDER_REVIEW: { label: 'Under Review', cls: 'bg-blue-50 text-blue-700 border-blue-200', icon: Eye },
  RESOLVED: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  DISMISSED: { label: 'Dismissed', cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: XCircle }
};

const SEVERITY_BADGES = {
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200'
};

export default function ReportsModeration() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState(null);
  const [stats, setStats] = useState({
    totalReports: 0,
    pendingCount: 0,
    underReviewCount: 0,
    resolvedCount: 0,
    dismissedCount: 0,
    criticalCount: 0
  });

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [directionFilter, setDirectionFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Inspect & Action Modal
  const [selectedReport, setSelectedReport] = useState(null);
  const [modalStatus, setModalStatus] = useState('UNDER_REVIEW');
  const [modalAction, setModalAction] = useState('NONE');
  const [modalNotes, setModalNotes] = useState('');
  const [suspensionDays, setSuspensionDays] = useState(7);
  const [savingAction, setSavingAction] = useState(false);

  // Dynamic Reasons Manager Modal
  const [showReasonsModal, setShowReasonsModal] = useState(false);
  const [reasonsList, setReasonsList] = useState([]);
  const [newReason, setNewReason] = useState({
    label: '',
    category: 'OTHER',
    severity: 'MEDIUM',
    forRole: 'ALL',
    isActive: true
  });
  const [savingReasons, setSavingReasons] = useState(false);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('adminToken');
      const res = await axios.get(`${ADMIN_API_URL}/reports`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          page,
          limit: 12,
          status: statusFilter,
          direction: directionFilter,
          severity: severityFilter,
          search: searchQuery.trim() || undefined
        }
      });

      if (res.data?.success) {
        setReports(res.data.reports || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
        if (res.data.stats) setStats(res.data.stats);
      }
    } catch (err) {
      console.error('Failed to fetch reports:', err);
      setActionMsg({ type: 'error', text: 'Failed to load reports.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [page, statusFilter, directionFilter, severityFilter]);

  useEffect(() => {
    const timer = setInterval(fetchReports, 30000);
    return () => clearInterval(timer);
  }, [page, statusFilter, directionFilter, severityFilter, searchQuery]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchReports();
  };

  const openInspectModal = (report) => {
    setSelectedReport(report);
    setModalStatus(report.status === 'PENDING' ? 'UNDER_REVIEW' : report.status);
    setModalAction(report.actionTaken || 'NONE');
    setModalNotes(report.adminNotes || '');
    setSuspensionDays(7);
  };

  const handleSaveReportAction = async (e) => {
    e.preventDefault();
    if (!selectedReport) return;
    try {
      setSavingAction(true);
      const token = localStorage.getItem('adminToken');
      const res = await axios.patch(
        `${ADMIN_API_URL}/reports/${selectedReport._id}`,
        {
          status: modalStatus,
          actionTaken: modalAction,
          adminNotes: modalNotes,
          suspensionDays
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data?.success) {
        setActionMsg({ type: 'success', text: 'Report updated and action applied successfully.' });
        setSelectedReport(null);
        fetchReports();
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: err.response?.data?.message || 'Failed to update report' });
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteReport = async (id) => {
    if (!window.confirm('Are you sure you want to delete this report record?')) return;
    try {
      const token = localStorage.getItem('adminToken');
      await axios.delete(`${ADMIN_API_URL}/reports/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setActionMsg({ type: 'success', text: 'Report deleted.' });
      fetchReports();
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Failed to delete report.' });
    }
  };

  const openReasonsManager = async () => {
    setShowReasonsModal(true);
    try {
      const token = localStorage.getItem('adminToken');
      const res = await axios.get(`${ADMIN_API_URL}/reports/reasons`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success) {
        setReasonsList(res.data.reasons || []);
      }
    } catch (err) {
      console.error('Failed to fetch reasons:', err);
    }
  };

  const handleAddReason = () => {
    if (!newReason.label.trim()) return;
    setReasonsList((prev) => [...prev, { ...newReason, label: newReason.label.trim() }]);
    setNewReason({ label: '', category: 'OTHER', severity: 'MEDIUM', forRole: 'ALL', isActive: true });
  };

  const handleToggleReason = (idx) => {
    setReasonsList((prev) => prev.map((r, i) => (i === idx ? { ...r, isActive: r.isActive === false } : r)));
  };

  const handleRemoveReason = (idx) => {
    setReasonsList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveReasonsList = async () => {
    try {
      setSavingReasons(true);
      const token = localStorage.getItem('adminToken');
      const res = await axios.put(
        `${ADMIN_API_URL}/reports/reasons`,
        { reasons: reasonsList },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data?.success) {
        setReasonsList(res.data.reasons || []);
        setShowReasonsModal(false);
        setActionMsg({ type: 'success', text: 'Dynamic report reasons updated! Users & Experts will see changes immediately.' });
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: err.response?.data?.message || 'Failed to update report reasons' });
    } finally {
      setSavingReasons(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Flag className="text-rose-600" size={26} />
            <span>User &amp; Expert Reports</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Review safety complaints submitted by Users and Experts, take moderation action, and configure dynamic report reasons.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={openReasonsManager}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm shadow-2xs cursor-pointer"
          >
            <SlidersHorizontal size={16} className="text-amber-600" />
            <span>Manage Dynamic Reasons</span>
          </button>

          <button
            type="button"
            onClick={fetchReports}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm shadow-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between ${
          actionMsg.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
        }`}>
          <span>{actionMsg.text}</span>
          <button onClick={() => setActionMsg(null)} className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer">✕</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Total Reports</span>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalReports}</div>
        </div>
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 shadow-2xs">
          <span className="text-xs font-bold text-amber-700 uppercase">Pending Review</span>
          <div className="text-2xl font-black text-amber-800 mt-1">{stats.pendingCount}</div>
        </div>
        <div className="bg-blue-50/70 rounded-2xl border border-blue-200 p-4 shadow-2xs">
          <span className="text-xs font-bold text-blue-700 uppercase">Under Review</span>
          <div className="text-2xl font-black text-blue-800 mt-1">{stats.underReviewCount}</div>
        </div>
        <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-2xs">
          <span className="text-xs font-bold text-emerald-700 uppercase">Resolved</span>
          <div className="text-2xl font-black text-emerald-800 mt-1">{stats.resolvedCount}</div>
        </div>
        <div className="bg-rose-50/80 rounded-2xl border border-rose-200 p-4 shadow-2xs col-span-2 lg:col-span-1">
          <span className="text-xs font-bold text-rose-700 uppercase">High / Critical Open</span>
          <div className="text-2xl font-black text-rose-700 mt-1">{stats.criticalCount}</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {['ALL', 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={directionFilter}
              onChange={(e) => { setDirectionFilter(e.target.value); setPage(1); }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="ALL">All Directions</option>
              <option value="USER_TO_EXPERT">User → Expert</option>
              <option value="EXPERT_TO_USER">Expert → User</option>
              <option value="EXPERT_TO_EXPERT">Expert → Expert</option>
            </select>

            <select
              value={severityFilter}
              onChange={(e) => { setSeverityFilter(e.target.value); setPage(1); }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by reporter name, reported account, reason, or description..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {/* Reports Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading reports...</div>
        ) : reports.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <ShieldAlert size={36} className="mx-auto text-slate-300" />
            <h3 className="font-bold text-slate-700">No Reports Found</h3>
            <p className="text-xs text-slate-400">Any reports submitted by Users or Experts will appear here in real time.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Reported By</th>
                  <th className="px-5 py-3.5">Reported Account</th>
                  <th className="px-5 py-3.5">Reason &amp; Details</th>
                  <th className="px-5 py-3.5">Severity</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {reports.map((rep) => {
                  const statusCfg = STATUS_BADGES[rep.status] || STATUS_BADGES.PENDING;
                  const StatusIcon = statusCfg.icon;
                  return (
                    <tr key={rep._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-4 align-top">
                        <div className="font-bold text-slate-900">{rep.reporterId?.name || 'Deleted Account'}</div>
                        <div className="text-[11px] text-slate-500">{rep.reporterId?.email || ''}</div>
                        <span className={`inline-flex items-center gap-1 mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          rep.reporterRole === 'EXPERT' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
                        }`}>
                          {rep.reporterRole === 'EXPERT' ? <UserCheck size={10} /> : <User size={10} />}
                          {rep.reporterRole}
                        </span>
                      </td>

                      <td className="px-5 py-4 align-top">
                        <div className="font-bold text-slate-900">{rep.reportedId?.name || 'Deleted Account'}</div>
                        <div className="text-[11px] text-slate-500">{rep.reportedId?.email || ''}</div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            rep.reportedRole === 'EXPERT' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {rep.reportedRole}
                          </span>
                          {rep.reportedId?.status && rep.reportedId.status !== 'ACTIVE' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              {rep.reportedId.status}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 align-top max-w-sm">
                        <div className="font-bold text-slate-800 text-xs">{rep.reason}</div>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{rep.description}</p>
                        <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400">
                          <span>{new Date(rep.createdAt).toLocaleString()}</span>
                          <span>•</span>
                          <span>Context: {rep.context}</span>
                        </div>
                      </td>

                      <td className="px-5 py-4 align-top">
                        <span className={`inline-block text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${SEVERITY_BADGES[rep.severity] || SEVERITY_BADGES.MEDIUM}`}>
                          {rep.severity}
                        </span>
                      </td>

                      <td className="px-5 py-4 align-top">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border ${statusCfg.cls}`}>
                          <StatusIcon size={12} />
                          {statusCfg.label}
                        </span>
                        {rep.actionTaken && rep.actionTaken !== 'NONE' && (
                          <div className="text-[10px] font-semibold text-slate-500 mt-1">
                            Action: {rep.actionTaken.replace(/_/g, ' ')}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openInspectModal(rep)}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Review &amp; Act
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReport(rep._id)}
                            className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 cursor-pointer"
                            title="Delete Report"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Showing page {page} of {totalPages} ({total} reports)</span>
            <div className="flex items-center gap-1.5">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inspect & Moderation Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setSelectedReport(null)}>
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Flag size={18} className="text-rose-600" />
                <h3 className="font-extrabold text-slate-900">Review Safety Report</h3>
              </div>
              <button onClick={() => setSelectedReport(null)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveReportAction} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Reporter ({selectedReport.reporterRole})</span>
                  <div className="font-bold text-slate-900 mt-0.5">{selectedReport.reporterId?.name || 'Unknown'}</div>
                  <div className="text-slate-500">{selectedReport.reporterId?.email}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200">
                  <span className="text-[10px] font-bold uppercase text-rose-500">Reported ({selectedReport.reportedRole})</span>
                  <div className="font-bold text-slate-900 mt-0.5">{selectedReport.reportedId?.name || 'Unknown'}</div>
                  <div className="text-slate-500">{selectedReport.reportedId?.email}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1">
                <div className="text-xs font-extrabold text-amber-900">Reason: {selectedReport.reason}</div>
                <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{selectedReport.description}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Update Status</label>
                  <select
                    value={modalStatus}
                    onChange={(e) => setModalStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold"
                  >
                    <option value="PENDING">Pending</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="DISMISSED">Dismissed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Moderation Action</label>
                  <select
                    value={modalAction}
                    onChange={(e) => setModalAction(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold"
                  >
                    <option value="NONE">No Account Penalty</option>
                    <option value="WARNING_SENT">Send Official Warning Notification</option>
                    <option value="TEMPORARY_SUSPENSION">Suspend Reported Account</option>
                    <option value="PERMANENT_BAN">Permanent Block Reported Account</option>
                    <option value="REINSTATE_ACCOUNT">Reinstate / Restore Account</option>
                    <option value="DISMISSED">Dismiss Report</option>
                  </select>
                </div>
              </div>

              {modalAction === 'TEMPORARY_SUSPENSION' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Suspension Duration (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={suspensionDays}
                    onChange={(e) => setSuspensionDays(Number(e.target.value) || 7)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Admin Notes / Official Notice Message</label>
                <textarea
                  rows={3}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder="Write investigation remarks or warning notice..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm resize-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAction}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save size={14} />
                  <span>{savingAction ? 'Saving...' : 'Save & Apply'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dynamic Report Reasons Manager Modal */}
      {showReasonsModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowReasonsModal(false)}>
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900">Manage Dynamic Report Reasons</h3>
                <p className="text-xs text-slate-500">Add, disable, or customize reasons visible to Users and Experts.</p>
              </div>
              <button onClick={() => setShowReasonsModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Add New Reason */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-700">Add New Reason</div>
                <input
                  type="text"
                  value={newReason.label}
                  onChange={(e) => setNewReason({ ...newReason, label: e.target.value })}
                  placeholder="Reason label (e.g. Rude Behavior / अभद्र व्यवहार)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={newReason.category}
                    onChange={(e) => setNewReason({ ...newReason, category: e.target.value })}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="HARASSMENT">Harassment</option>
                    <option value="FRAUD_OR_SCAM">Fraud / Scam</option>
                    <option value="INAPPROPRIATE_BEHAVIOR">Inappropriate Conduct</option>
                    <option value="NO_SHOW">No-Show</option>
                    <option value="POOR_QUALITY">Poor Quality</option>
                    <option value="PAYMENT_DISPUTE">Payment Dispute</option>
                    <option value="SPAM">Spam</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <select
                    value={newReason.severity}
                    onChange={(e) => setNewReason({ ...newReason, severity: e.target.value })}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                  <select
                    value={newReason.forRole}
                    onChange={(e) => setNewReason({ ...newReason, forRole: e.target.value })}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="ALL">Both User &amp; Expert</option>
                    <option value="USER">Users Reporting Experts</option>
                    <option value="EXPERT">Experts Reporting Users</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleAddReason}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Reason</span>
                </button>
              </div>

              {/* Existing Reasons */}
              <div className="space-y-2">
                {reasonsList.map((r, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3 bg-white">
                    <div className="min-w-0">
                      <div className={`text-xs font-bold ${r.isActive === false ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {r.label}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                        <span className="px-1.5 py-0.5 bg-slate-100 rounded">{r.category}</span>
                        <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded">{r.severity}</span>
                        <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">For: {r.forRole || 'ALL'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleReason(idx)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          r.isActive === false ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {r.isActive === false ? 'Disabled' : 'Active'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveReason(idx)}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowReasonsModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveReasonsList}
                disabled={savingReasons}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingReasons ? 'Saving...' : 'Save Reasons'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
