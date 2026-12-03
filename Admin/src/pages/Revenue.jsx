import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { IndianRupee, TrendingUp, Users, CheckCircle } from 'lucide-react';
import { ADMIN_API_URL } from '../utils/apiConfig';

function Revenue() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRevenue();
  }, []);

  const fetchRevenue = async () => {
    try {
      const token = localStorage.getItem('adminToken');
      const response = await axios.get(`${ADMIN_API_URL}/revenue`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching revenue:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !stats) {
    return (
      <div className="flex-1 p-4 md:p-8 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-blue-600"></div>
      </div>
    );
  }

  const { data } = stats;

  return (
    <div className="flex-1 overflow-x-hidden">
      <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Revenue Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">Overview of platform earnings and financial metrics</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500 mb-1">Total Platform Fee</p>
              <h3 className="text-2xl font-bold text-slate-900">₹{Number(data.totalPlatformFee || 0).toFixed(2)}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <TrendingUp size={20} />
            </div>
          </div>
          
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500 mb-1">Total Gross Revenue</p>
              <h3 className="text-2xl font-bold text-slate-900">₹{Number(data.totalRevenue || 0).toFixed(2)}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <IndianRupee size={20} />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500 mb-1">Total Expert Earnings</p>
              <h3 className="text-2xl font-bold text-slate-900">₹{Number(data.totalExpertEarnings || 0).toFixed(2)}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
              <Users size={20} />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500 mb-1">Completed Consultations</p>
              <h3 className="text-2xl font-bold text-slate-900">{data.totalConsultations || 0}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <CheckCircle size={20} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Monthly Platform Fee</h2>
              <p className="text-xs text-slate-500">Month-by-month platform commission summary</p>
            </div>
            {stats.monthly && stats.monthly.length > 0 && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-bold w-fit">
                <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                <span>{stats.monthly.length} Active {stats.monthly.length === 1 ? 'Month' : 'Months'}</span>
              </div>
            )}
          </div>

          {stats.monthly && stats.monthly.length > 0 ? (() => {
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const maxFee = Math.max(...stats.monthly.map(x => Number(x.platformFee) || 0), 1);
            const barPalettes = [
              'from-indigo-600 to-violet-500 shadow-indigo-500/20',
              'from-emerald-600 to-teal-400 shadow-emerald-500/20',
              'from-amber-500 to-orange-500 shadow-amber-500/20',
              'from-cyan-600 to-sky-400 shadow-cyan-500/20',
            ];

            return (
              <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 px-4 pt-6 pb-3">
                <div className="h-36 flex items-end justify-around gap-3 sm:gap-6">
                  {stats.monthly.map((m, idx) => {
                    const fee = Number(m.platformFee) || 0;
                    const rev = Number(m.totalRevenue) || 0;
                    const heightPct = fee > 0 ? Math.max(14, Math.round((fee / maxFee) * 100)) : 8;
                    const palette = barPalettes[idx % barPalettes.length];

                    return (
                      <div key={idx} className="flex-1 max-w-[96px] h-full flex flex-col items-center justify-end gap-1.5 group">
                        <span className="text-[11px] font-extrabold text-slate-800 whitespace-nowrap bg-white px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
                          ₹{fee.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </span>

                        <div className="w-full flex-1 flex items-end justify-center">
                          <div
                            title={`${monthNames[(m._id || 1) - 1]} • Fee: ₹${fee.toFixed(2)} | Gross: ₹${rev.toFixed(2)}`}
                            className={`w-full max-w-[52px] rounded-t-xl bg-gradient-to-t ${palette} shadow-md transition-all duration-300 group-hover:brightness-110 group-hover:scale-[1.03] relative`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>

                        <div className="text-center leading-tight pt-1 border-t border-slate-200/80 w-full">
                          <span className="text-xs font-bold text-slate-700 block">
                            {monthNames[(m._id || 1) - 1] || `M${m._id}`}
                          </span>
                          <span className="text-[10px] font-medium text-slate-400 block">
                            Gross ₹{rev.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })() : (
            <div className="py-8 text-center text-xs font-medium text-slate-500 bg-slate-50 rounded-xl border border-slate-200/70">
              No monthly revenue data available yet
            </div>
          )}
        </div>

        {/* Revenue Details Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-lg font-bold text-slate-900">Revenue Details (Recent Consultations)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50">
                  <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Duration</th>
                  <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Gross</th>
                  <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Expert Cut</th>
                  <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Platform Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recentConsultations && stats.recentConsultations.length > 0 ? (
                  stats.recentConsultations.map((cons) => (
                    <tr key={cons._id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-500">{new Date(cons.createdAt).toLocaleDateString()}</td>
                      <td className="px-6 py-4 text-sm font-semibold text-slate-900 capitalize">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{cons.type}</span>
                          {cons.isFree && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-full">
                              🎁 FREE
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">{cons.durationInMinutes || 0} min</td>
                      <td className="px-6 py-4 text-sm font-bold text-slate-900">
                        {cons.isFree ? (
                          <span className="text-emerald-600 font-bold">₹0.00</span>
                        ) : (
                          `₹${Number(cons.cost || 0).toFixed(2)}`
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-purple-600 font-semibold">
                        {cons.isFree ? '₹0.00' : `₹${Number(cons.expertEarning || 0).toFixed(2)}`}
                      </td>
                      <td className="px-6 py-4 text-sm text-blue-600 font-bold text-right">
                        {cons.isFree ? '₹0.00' : `+ ₹${Number(cons.platformFee || 0).toFixed(2)}`}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="px-6 py-8 text-center text-slate-500">No recent revenue details found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Revenue;
