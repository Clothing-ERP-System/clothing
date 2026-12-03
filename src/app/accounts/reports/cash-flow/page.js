'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Layout from '@/components/Layout';
import { apiFetch } from '@/lib/apiFetch.js';
import { ArrowDownUp, Printer } from 'lucide-react';

export default function CashFlowPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/finance')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.message || 'Unable to load cash flow');
        if (active) {
          setData(json.data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Error loading cash flow');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cashFlow = useMemo(() => {
    const incomes = data?.incomes || [];
    const expenses = data?.expenses || [];
    const accounts = data?.accounts || [];

    const totalInflow = incomes.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalOutflow = expenses.reduce((s, r) => s + Number(r.amount || 0), 0);
    const netCashFlow = totalInflow - totalOutflow;
    const cashAndBankAccounts = accounts.filter(
      (a) => a.type === 'Asset' && (a.isBank || /bank|cash/i.test(a.name || ''))
    );
    const closingLiquidity = cashAndBankAccounts.reduce((s, a) => s + Number(a.balance || 0), 0);

    return { totalInflow, totalOutflow, netCashFlow, cashAndBankAccounts, closingLiquidity };
  }, [data]);

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <ArrowDownUp className="w-5 h-5 text-indigo-600" /> Cash Flow Statement
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">Live operating inflows, outflows, and cash/bank liquidity from MySQL.</p>
          </div>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">Loading cash flow…</div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Operating Cash Inflows</p>
                <p className="mt-1 text-xl font-bold text-emerald-600 font-mono">Rs. {cashFlow.totalInflow.toLocaleString()}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Operating Cash Outflows</p>
                <p className="mt-1 text-xl font-bold text-rose-600 font-mono">Rs. {cashFlow.totalOutflow.toLocaleString()}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs text-slate-500">Net Operating Cash Flow</p>
                <p className="mt-1 text-xl font-bold text-slate-900 font-mono">Rs. {cashFlow.netCashFlow.toLocaleString()}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900 mb-3 border-b border-slate-100 pb-2">Cash &amp; Bank Accounts</h2>
              <div className="space-y-2 text-xs">
                {cashFlow.cashAndBankAccounts.length === 0 ? (
                  <p className="text-slate-400 py-4 text-center">No cash or bank accounts configured.</p>
                ) : (
                  cashFlow.cashAndBankAccounts.map((a) => (
                    <div key={a._id || a.code} className="flex justify-between py-1">
                      <span className="text-slate-700">{a.code} — {a.name}</span>
                      <span className="font-mono font-semibold text-slate-900">Rs. {Number(a.balance || 0).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between text-xs font-bold text-slate-900">
                <span>Closing Cash &amp; Bank Balance</span>
                <span className="font-mono">Rs. {cashFlow.closingLiquidity.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
