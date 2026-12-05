import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import {
  Search, Download, Filter, CheckCircle2, XCircle, Clock, ArrowUpRight,
  ArrowDownRight, RefreshCw, X, ChevronLeft, ChevronRight, Ban
} from 'lucide-react';
import { ADMIN_API_URL } from '../utils/apiConfig';

const DEFAULT_FILTERS = {
  type: '',
  status: '',
  transactionType: '',
  ownerType: '',
  startDate: '',
  endDate: '',
  minAmount: '',
  maxAmount: '',
  sortBy: 'createdAt',
  sortOrder: 'desc',
};

const formatCsvCell = (val) => {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

function TransactionsList() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(true);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    creditTotal: 0,
    creditCount: 0,
    debitTotal: 0,
    debitCount: 0,
    refundTotal: 0,
    refundCount: 0,
  });
  const [availableTxTypes, setAvailableTxTypes] = useState(['TOPUP', 'VOUCHER', 'GIFT_SENT', 'GIFT_RECEIVED']);

  // Debounce search input for dynamic backend filtering
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const buildQueryParams = useCallback((extra = {}) => {
    const params = {
      page,
      limit,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      ...extra,
    };
    if (debouncedSearch) params.search = debouncedSearch;
    if (filters.type) params.type = filters.type;
    if (filters.status) params.status = filters.status;
    if (filters.transactionType) params.transactionType = filters.transactionType;
    if (filters.ownerType) params.ownerType = filters.ownerType;
    if (filters.startDate) params.startDate = filters.startDate;
    if (filters.endDate) params.endDate = filters.endDate;
    if (filters.minAmount !== '') params.minAmount = filters.minAmount;
    if (filters.maxAmount !== '') params.maxAmount = filters.maxAmount;
    return params;
  }, [page, limit, filters, debouncedSearch]);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.get(`${ADMIN_API_URL}/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
        params: buildQueryParams(),
      });
      const payload = response.data || {};
      setTransactions(payload.data || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
      if (payload.summary) setSummary(payload.summary);
      if (payload.filterOptions?.transactionTypes?.length) {
        setAvailableTxTypes(payload.filterOptions.transactionTypes);
      }
    } catch (err) {
      console.error('Error fetching transactions:', err);
      setError(err.response?.data?.message || 'Failed to load transactions.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (debouncedSearch) count += 1;
    if (filters.type) count += 1;
    if (filters.status) count += 1;
    if (filters.transactionType) count += 1;
    if (filters.ownerType) count += 1;
    if (filters.startDate || filters.endDate) count += 1;
    if (filters.minAmount !== '' || filters.maxAmount !== '') count += 1;
    if (filters.sortBy !== 'createdAt' || filters.sortOrder !== 'desc') count += 1;
    return count;
  }, [debouncedSearch, filters]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.get(`${ADMIN_API_URL}/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
        params: buildQueryParams({ export: 'true', page: 1 }),
      });
      const rows = response.data?.data || [];
      const headers = [
        'Transaction ID',
        'Account Name',
        'Account Role',
        'Email',
        'Type',
        'Category',
        'Status',
        'Amount (INR)',
        'Balance Before',
        'Balance After',
        'Description',
        'Payment/Order ID',
        'Date',
      ];
      const csvLines = [
        headers.map(formatCsvCell).join(','),
        ...rows.map((txn) => {
          const owner = txn.user || txn.expert;
          const role = txn.user ? (txn.user.role || 'USER') : (txn.expert ? 'EXPERT' : 'UNKNOWN');
          const refId = txn.razorpayPaymentId || txn.razorpayOrderId || txn.internalTransactionId || '';
          return [
            txn._id,
            owner?.name || 'Unknown',
            role,
            owner?.email || '',
            txn.type,
            txn.transactionType || '',
            txn.status || '',
            Number(txn.amount || 0).toFixed(2),
            Number(txn.balanceBefore || 0).toFixed(2),
            Number(txn.balanceAfter || 0).toFixed(2),
            txn.description || '',
            refId,
            txn.createdAt ? new Date(txn.createdAt).toISOString() : '',
          ].map(formatCsvCell).join(',');
        }),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `transactions_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
      alert('Failed to export transactions');
    } finally {
      setExporting(false);
    }
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'CREDIT':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-600"><ArrowDownRight size={14} /> Credit</span>;
      case 'DEBIT':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-600"><ArrowUpRight size={14} /> Debit</span>;
      case 'REFUND':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-600"><Clock size={14} /> Refund</span>;
      default:
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">{type}</span>;
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUCCESS':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><CheckCircle2 size={12} /> Success</span>;
      case 'PENDING':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"><Clock size={12} /> Pending</span>;
      case 'FAILED':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200"><XCircle size={12} /> Failed</span>;
      case 'CANCELLED':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200"><Ban size={12} /> Cancelled</span>;
      default:
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">{status || '—'}</span>;
    }
  };

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  return (
    <div className="flex-1 overflow-x-hidden">
      <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Transactions</h1>
            <p className="text-sm text-slate-500 mt-1">Manage and filter all wallet transactions</p>
          </div>
          <button
            onClick={fetchTransactions}
            disabled={loading}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 border border-slate-200 bg-white rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {/* Dynamic Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            onClick={() => updateFilter('type', '')}
            className={`text-left p-4 rounded-xl border transition-all ${!filters.type ? 'border-blue-500 bg-blue-50/70 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}
          >
            <p className="text-xs font-semibold text-slate-500 uppercase">Matching Records</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">{total}</p>
            <p className="text-xs text-slate-400 mt-0.5">All filtered types</p>
          </button>

          <button
            onClick={() => updateFilter('type', filters.type === 'CREDIT' ? '' : 'CREDIT')}
            className={`text-left p-4 rounded-xl border transition-all ${filters.type === 'CREDIT' ? 'border-emerald-500 bg-emerald-50/70 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}
          >
            <p className="text-xs font-semibold text-emerald-700 uppercase">Credits ({summary.creditCount})</p>
            <p className="text-xl font-extrabold text-emerald-700 mt-1">₹{Number(summary.creditTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-xs text-slate-400 mt-0.5">Click to filter</p>
          </button>

          <button
            onClick={() => updateFilter('type', filters.type === 'DEBIT' ? '' : 'DEBIT')}
            className={`text-left p-4 rounded-xl border transition-all ${filters.type === 'DEBIT' ? 'border-rose-500 bg-rose-50/70 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}
          >
            <p className="text-xs font-semibold text-rose-700 uppercase">Debits ({summary.debitCount})</p>
            <p className="text-xl font-extrabold text-rose-700 mt-1">₹{Number(summary.debitTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-xs text-slate-400 mt-0.5">Click to filter</p>
          </button>

          <button
            onClick={() => updateFilter('type', filters.type === 'REFUND' ? '' : 'REFUND')}
            className={`text-left p-4 rounded-xl border transition-all ${filters.type === 'REFUND' ? 'border-blue-500 bg-blue-50/70 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}
          >
            <p className="text-xs font-semibold text-blue-700 uppercase">Refunds ({summary.refundCount})</p>
            <p className="text-xl font-extrabold text-blue-700 mt-1">₹{Number(summary.refundTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            <p className="text-xs text-slate-400 mt-0.5">Click to filter</p>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Top Search & Action Bar */}
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-slate-50/50">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search user/expert name, email, description, order ID, amount..."
                className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  title="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowFilters((prev) => !prev)}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 border rounded-xl text-sm font-semibold transition-colors ${showFilters || activeFilterCount > 0 ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                <Filter size={16} />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-blue-600 text-white leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 border border-rose-200 bg-rose-50 text-rose-700 rounded-xl text-sm font-semibold hover:bg-rose-100 transition-colors"
                >
                  <X size={15} />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exporting || total === 0}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 bg-white rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                <Download size={16} />
                <span>{exporting ? 'Exporting...' : 'Export'}</span>
              </button>
            </div>
          </div>

          {/* Dynamic Filter Panel */}
          {showFilters && (
            <div className="p-4 border-b border-slate-200 bg-slate-50/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Transaction Type</label>
                <select
                  value={filters.type}
                  onChange={(e) => updateFilter('type', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Types</option>
                  <option value="CREDIT">Credit</option>
                  <option value="DEBIT">Debit</option>
                  <option value="REFUND">Refund</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Status</label>
                <select
                  value={filters.status}
                  onChange={(e) => updateFilter('status', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Statuses</option>
                  <option value="SUCCESS">Success</option>
                  <option value="PENDING">Pending</option>
                  <option value="FAILED">Failed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Category</label>
                <select
                  value={filters.transactionType}
                  onChange={(e) => updateFilter('transactionType', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Categories</option>
                  {availableTxTypes.map((txType) => (
                    <option key={txType} value={txType}>
                      {txType.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Account Role</label>
                <select
                  value={filters.ownerType}
                  onChange={(e) => updateFilter('ownerType', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Accounts</option>
                  <option value="USER">Users Only</option>
                  <option value="EXPERT">Experts Only</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">From Date</label>
                <input
                  type="date"
                  value={filters.startDate}
                  onChange={(e) => updateFilter('startDate', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">To Date</label>
                <input
                  type="date"
                  value={filters.endDate}
                  onChange={(e) => updateFilter('endDate', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Min ₹</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={filters.minAmount}
                    onChange={(e) => updateFilter('minAmount', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Max ₹</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={filters.maxAmount}
                    onChange={(e) => updateFilter('maxAmount', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Sort By</label>
                <select
                  value={`${filters.sortBy}:${filters.sortOrder}`}
                  onChange={(e) => {
                    const [sortBy, sortOrder] = e.target.value.split(':');
                    setFilters((prev) => ({ ...prev, sortBy, sortOrder }));
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="createdAt:desc">Newest First</option>
                  <option value="createdAt:asc">Oldest First</option>
                  <option value="amount:desc">Highest Amount</option>
                  <option value="amount:asc">Lowest Amount</option>
                </select>
              </div>
            </div>
          )}

          {/* Table */}
          {error ? (
            <div className="p-12 text-center">
              <p className="text-rose-600 font-medium mb-3">{error}</p>
              <button
                onClick={fetchTransactions}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700"
              >
                Try Again
              </button>
            </div>
          ) : loading ? (
            <div className="p-14 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-blue-600"></div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50">
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">User/Expert</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Amount</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Type</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Description</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map(txn => (
                    <tr key={txn._id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-slate-900">{txn.user?.name || txn.expert?.name || 'Unknown'}</span>
                          <span className="text-xs text-slate-500">
                            {txn.user ? 'User' : (txn.expert ? 'Expert' : 'Unknown')}
                            {(txn.user?.email || txn.expert?.email) ? ` · ${txn.user?.email || txn.expert?.email}` : ''}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-bold text-slate-900">₹{Number(txn.amount || 0).toFixed(2)}</div>
                        {txn.transactionType && (
                          <div className="text-[11px] font-medium text-slate-400 uppercase">{txn.transactionType}</div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {getTypeBadge(txn.type)}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(txn.status)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-slate-700 max-w-[240px] truncate" title={txn.description}>{txn.description || '—'}</div>
                        {(txn.razorpayPaymentId || txn.razorpayOrderId || txn.couponCode) && (
                          <div className="text-[11px] text-slate-400 max-w-[240px] truncate">
                            {txn.couponCode ? `Coupon: ${txn.couponCode}` : (txn.razorpayPaymentId || txn.razorpayOrderId)}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-600">{new Date(txn.createdAt).toLocaleDateString('en-IN')}</div>
                        <div className="text-xs text-slate-400">{new Date(txn.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan="6" className="px-6 py-12 text-center text-slate-500 font-medium">
                        No transactions found matching your filters
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <span>
                Showing <span className="font-semibold text-slate-900">{startItem}-{endItem}</span> of{' '}
                <span className="font-semibold text-slate-900">{total}</span>
              </span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none"
              >
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft size={15} />
                Prev
              </button>
              <span className="text-sm font-medium text-slate-600 px-2">
                Page <span className="font-bold text-slate-900">{page}</span> / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TransactionsList;
