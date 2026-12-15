import { useCallback, useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  FileImage,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import axiosClient, { API_ORIGIN } from '../api/axiosClient';

const formatChartDate = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export default function WoundHealingChart({
  patientId,
  rootCaseId = null,
  showPhotoLog = true,
}) {
  const [assessments, setAssessments] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const url = rootCaseId
        ? `/wounds/patient/${patientId}?rootCaseId=${encodeURIComponent(rootCaseId)}`
        : `/wounds/patient/${patientId}`;
      const response = await axiosClient.get(url);
      setAssessments(response.data?.data?.assessments || []);
      setMetrics(response.data?.data?.metrics || null);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load wound healing progress data.'
      );
    } finally {
      setLoading(false);
    }
  }, [patientId, rootCaseId]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
        <p className="mt-3 text-xs font-medium text-slate-600">
          Loading clinical wound measurements...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-emergency-200 bg-emergency-50 p-4 text-xs text-emergency-700"
      >
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>{error}</span>
      </div>
    );
  }

  if (assessments.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
        <Activity className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-800">
          No wound assessments recorded yet
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Measurements and healing trends will appear here after the first nurse visit.
        </p>
      </div>
    );
  }

  const delta = metrics?.healingDeltaPercent ?? 0;
  const isImproving = delta >= 0;

  const chartData = assessments.map((item, idx) => ({
    label: formatChartDate(item.recordedAt || item.createdAt) || `#${idx + 1}`,
    fullDate: new Date(item.recordedAt || item.createdAt).toLocaleString(),
    surfaceArea: Number(item.surfaceArea),
    dimensions: `${item.length} × ${item.width} cm`,
  }));

  return (
    <div className="space-y-5">
      {/* Summary Reduction Stats */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Baseline Area
          </p>
          <p className="mt-1 text-base font-bold text-slate-900">
            {metrics?.baselineSurfaceArea} <span className="text-xs font-normal">cm²</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Latest Area
          </p>
          <p className="mt-1 text-base font-bold text-primary-700">
            {metrics?.latestSurfaceArea} <span className="text-xs font-normal">cm²</span>
          </p>
        </div>

        <div
          className={`rounded-xl border p-3 ${
            isImproving
              ? 'border-primary-200 bg-primary-50'
              : 'border-emergency-200 bg-emergency-50'
          }`}
        >
          <p
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              isImproving ? 'text-primary-700' : 'text-emergency-700'
            }`}
          >
            Healing Delta
          </p>
          <p
            className={`mt-1 inline-flex items-center gap-1 text-base font-bold ${
              isImproving ? 'text-primary-800' : 'text-emergency-700'
            }`}
          >
            {isImproving ? (
              <TrendingDown className="h-4 w-4 shrink-0" />
            ) : (
              <TrendingUp className="h-4 w-4 shrink-0" />
            )}
            {isImproving ? `-${delta}%` : `+${Math.abs(delta)}%`}
          </p>
        </div>
      </div>

      {/* Recharts LineChart */}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <p className="mb-2 text-xs font-semibold text-slate-700">
          Wound Surface Area Progression (cm²)
        </p>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#CBD5E1' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#CBD5E1' }}
                unit=" cm²"
              />
              <Tooltip
                formatter={(value) => [`${value} cm²`, 'Surface Area']}
                labelFormatter={(_label, payload) =>
                  payload?.[0]?.payload?.fullDate || ''
                }
                contentStyle={{
                  borderRadius: '0.75rem',
                  borderColor: '#E2E8F0',
                  fontSize: '12px',
                }}
              />
              <Line
                type="monotone"
                dataKey="surfaceArea"
                stroke="#0D9488"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#0D9488', strokeWidth: 2, stroke: '#FFFFFF' }}
                activeDot={{ r: 6, fill: '#0F766E' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chronological Assessment Log */}
      {showPhotoLog && (
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Assessment Timeline ({assessments.length})
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {assessments.map((entry) => {
              const photoSrc = entry.woundPhotoUrl?.startsWith('http')
                ? entry.woundPhotoUrl
                : `${API_ORIGIN}${entry.woundPhotoUrl || ''}`;

              return (
                <div
                  key={entry._id}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                >
                  {entry.woundPhotoUrl ? (
                    <img
                      src={photoSrc}
                      alt="Recorded wound"
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover bg-white"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                      <FileImage className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {entry.surfaceArea} cm² ({entry.length} × {entry.width} cm)
                      </span>
                      <span className="text-[11px] font-medium text-primary-700">
                        {entry.healingDeltaFromBaselinePercent >= 0
                          ? `-${entry.healingDeltaFromBaselinePercent}%`
                          : `+${Math.abs(entry.healingDeltaFromBaselinePercent)}%`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {new Date(entry.recordedAt || entry.createdAt).toLocaleString()}
                      {entry.nurseId?.name ? ` • ${entry.nurseId.name}` : ''}
                    </p>
                    {entry.clinicalNotes && (
                      <p className="mt-0.5 text-[11px] text-slate-600 truncate">
                        {entry.clinicalNotes}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
