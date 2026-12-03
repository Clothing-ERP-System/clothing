'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Layout from '@/components/Layout';
import { apiFetch } from '@/lib/apiFetch.js';
import { Landmark, Printer } from 'lucide-react';

export default function BalanceSheetPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/finance')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.message || 'Unable to load balance sheet');
        if (active) {
          setData(json.data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Error loading balance sheet');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sheet = useMemo(() => {
    const accounts = data?.accounts || [];
    const assets = accounts.filter((a) => a.type === 'Asset');
    const liabilities = accounts.filter((a) => a.type === 'Liability');
    const equity = accounts.filter((a) => a.type === 'Equity');
    const revenue = accounts.filter((a) => a.type === 'Revenue').reduce((s, a) => s + Number(a.balance || 0), 0);
    const cogs = accounts.filter((a) => a.type === 'CostOfGoodsSold').reduce((s, a) => s + Number(a.balance || 0), 0);
    const exp = accounts.filter((a) => a.type === 'OperatingExpense').reduce((s, a) => s + Number(a.balance || 0), 0);
    const netProfit = revenue - cogs - exp;

    const totalAssets = assets.reduce((s, a) => s + Number(a.balance || 0), 0);
    const totalLiabilities = liabilities.reduce((s, a) => s + Number(a.balance || 0), 0);
    const totalEquity = equity.reduce((s, a) => s + Number(a.balance || 0), 0) + netProfit;

    return { assets, liabilities, equity, netProfit, totalAssets, totalLiabilities, totalEquity };
  }, [data]);

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Landmark className="w-5 h-5 text-indigo-600" /> Balance Sheet
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">Live Assets, Liabilities, and Equity from MySQL general ledger.</p>
          </div>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">Loading balance sheet…</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900 mb-3 border-b border-slate-100 pb-2">Assets</h2>
              <div className="space-y-2 text-xs">
                {sheet.assets.length === 0 ? (
                  <p className="text-slate-400 py-4 text-center">No asset accounts configured.</p>
                ) : (
                  sheet.assets.map((a) => (
                    <div key={a._id || a.code} className="flex justify-between py-1">
                      <span className="text-slate-700">{a.code} — {a.name}</span>
                      <span className="font-mono font-semibold text-slate-900">Rs. {Number(a.balance || 0).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between text-xs font-bold text-slate-900">
                <span>Total Assets</span>
                <span className="font-mono">Rs. {sheet.totalAssets.toLocaleString()}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3 border-b border-slate-100 pb-2">Liabilities</h2>
                <div className="space-y-2 text-xs">
                  {sheet.liabilities.length === 0 ? (
                    <p className="text-slate-400 py-2 text-center">No liability accounts configured.</p>
                  ) : (
                    sheet.liabilities.map((a) => (
                      <div key={a._id || a.code} className="flex justify-between py-1">
                        <span className="text-slate-700">{a.code} — {a.name}</span>
                        <span className="font-mono font-semibold text-slate-900">Rs. {Number(a.balance || 0).toLocaleString()}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3 border-b border-slate-100 pb-2">Equity &amp; Retained Earnings</h2>
                <div className="space-y-2 text-xs">
                  {sheet.equity.map((a) => (
                    <div key={a._id || a.code} className="flex justify-between py-1">
                      <span className="text-slate-700">{a.code} — {a.name}</span>
                      <span className="font-mono font-semibold text-slate-900">Rs. {Number(a.balance || 0).toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-1 text-indigo-700 font-medium">
                    <span>Current Period Net Profit / (Loss)</span>
                    <span className="font-mono font-semibold">Rs. {sheet.netProfit.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-between text-xs font-bold text-slate-900">
                <span>Total Liabilities &amp; Equity</span>
                <span className="font-mono">Rs. {(sheet.totalLiabilities + sheet.totalEquity).toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
