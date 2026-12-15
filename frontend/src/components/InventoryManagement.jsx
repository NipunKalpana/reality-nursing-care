import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Package,
  PackagePlus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

const COMMON_NURSING_SUPPLIES = [
  'Hydrocolloid Dressing 10x10cm',
  'Sterile Gauze Pads',
  'Normal Saline 500ml',
  'Betadine Solution 100ml',
  'Insulin Vial 100IU',
  'Surgical Sutures 3-0',
  'Elastic Compression Bandage',
  'Sterile Disposable Gloves',
];

const SUPPLY_UNITS = ['pcs', 'pack', 'box', 'vial', 'bottle', 'roll', 'ml'];

const generateSupplySku = (itemName, isCustom = false) => {
  const trimmed = (itemName || '').trim();
  if (!trimmed) return '';
  if (isCustom) return 'SKU-CUS-01';
  const letters = trimmed.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  return `SKU-${letters || 'SUP'}-01`;
};

const INITIAL_NEW_ITEM_STATE = {
  selectedPreset: '',
  customItemName: '',
  sku: '',
  unit: 'pcs',
  globalStockCount: '',
  safetyThresholdLimit: '',
  unitPrice: '',
};

export default function InventoryManagement() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  // Inline restock quantities keyed by item ID
  const [restockAmounts, setRestockAmounts] = useState({});
  const [adjustingId, setAdjustingId] = useState(null);

  // "+ Add Supply Item" modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newItem, setNewItem] = useState(INITIAL_NEW_ITEM_STATE);

  const fetchInventory = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage('');

    try {
      const response = await axiosClient.get('/inventory');
      const fetched = response.data?.data?.items || [];
      setItems(fetched);
      setRestockAmounts((prev) => {
        const next = { ...prev };
        fetched.forEach((item) => {
          if (next[item._id] === undefined) {
            next[item._id] = '10';
          }
        });
        return next;
      });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to load inventory supplies.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const kpiStats = useMemo(() => {
    const totalSkus = items.length;
    const lowStockCount = items.filter((item) => Boolean(item.isLowStock)).length;
    return { totalSkus, lowStockCount };
  }, [items]);

  const handleRestock = async (item) => {
    const qty = Number(restockAmounts[item._id]);
    setErrorMessage('');
    setFeedback('');

    if (!Number.isInteger(qty) || qty <= 0) {
      setErrorMessage(`Enter a positive restock quantity for ${item.itemName}.`);
      return;
    }

    setAdjustingId(item._id);
    try {
      const response = await axiosClient.patch(`/inventory/${item._id}/adjust`, {
        adjustment: qty,
      });
      setFeedback(
        response.data?.message || `Restocked ${qty} ${item.unit} of ${item.itemName}.`
      );
      await fetchInventory({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Failed to adjust inventory stock.'
      );
    } finally {
      setAdjustingId(null);
    }
  };

  const handlePresetChange = (presetName) => {
    setNewItem((prev) => ({
      ...prev,
      selectedPreset: presetName,
      customItemName: presetName ? '' : prev.customItemName,
      sku: presetName ? generateSupplySku(presetName, false) : prev.sku,
    }));
  };

  const handleCustomNameChange = (customName) => {
    setNewItem((prev) => ({
      ...prev,
      customItemName: customName,
      selectedPreset: customName.trim() ? '' : prev.selectedPreset,
      sku: customName.trim()
        ? generateSupplySku(customName, true)
        : prev.selectedPreset
          ? generateSupplySku(prev.selectedPreset, false)
          : '',
    }));
  };

  const handleAddItem = async (event) => {
    event.preventDefault();
    setCreateError('');
    setErrorMessage('');
    setFeedback('');

    const resolvedItemName =
      newItem.customItemName.trim() || newItem.selectedPreset.trim();

    if (
      !resolvedItemName ||
      newItem.globalStockCount === '' ||
      newItem.safetyThresholdLimit === '' ||
      newItem.unitPrice === ''
    ) {
      setCreateError(
        'Select a supply item or enter a custom item name, and fill in all stock and price fields.'
      );
      return;
    }

    setCreating(true);
    try {
      const response = await axiosClient.post('/inventory', {
        itemName: resolvedItemName,
        sku: newItem.sku.trim() || generateSupplySku(resolvedItemName, Boolean(newItem.customItemName.trim())),
        unit: newItem.unit || 'pcs',
        globalStockCount: Number(newItem.globalStockCount),
        safetyThresholdLimit: Number(newItem.safetyThresholdLimit),
        unitPrice: Number(newItem.unitPrice),
      });

      setFeedback(
        response.data?.message || `Added ${resolvedItemName} to inventory.`
      );
      setAddModalOpen(false);
      setNewItem(INITIAL_NEW_ITEM_STATE);
      await fetchInventory({ silent: true });
    } catch (error) {
      setCreateError(
        error.response?.data?.message || 'Unable to add new supply item.'
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total SKUs
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Package className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{kpiStats.totalSkus}</p>
          <p className="mt-1 text-xs text-slate-500">
            Active medical consumables synced with nurse field bags
          </p>
        </div>

        <div
          className={`rounded-2xl border p-6 shadow-sm ${
            kpiStats.lowStockCount > 0
              ? 'border-emergency-300 bg-emergency-50/70'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-xs font-semibold uppercase tracking-wider ${
                kpiStats.lowStockCount > 0 ? 'text-emergency-700' : 'text-slate-500'
              }`}
            >
              Low-Stock Alerts Count
            </p>
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                kpiStats.lowStockCount > 0
                  ? 'bg-emergency-600 text-white'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </span>
          </div>
          <p
            className={`mt-3 text-3xl font-bold ${
              kpiStats.lowStockCount > 0 ? 'text-emergency-700' : 'text-slate-900'
            }`}
          >
            {kpiStats.lowStockCount}
          </p>
          <p
            className={`mt-1 text-xs ${
              kpiStats.lowStockCount > 0
                ? 'font-medium text-emergency-700'
                : 'text-slate-500'
            }`}
          >
            {kpiStats.lowStockCount > 0
              ? 'Items at or below safety threshold limit — restock recommended'
              : 'All stock levels are above safety thresholds'}
          </p>
        </div>
      </section>

      {/* Feedback & Error Alerts */}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm font-medium text-primary-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary-700" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-emergency-200 bg-emergency-50 p-4 text-sm text-emergency-700"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorMessage}
          </span>
          <button type="button" onClick={() => setErrorMessage('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Inventory Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Medical Supply &amp; Field Bag Inventory
            </h2>
            <p className="text-xs text-slate-500">
              Low-stock supplies are prioritized at the top for immediate restocking
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchInventory({ silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setCreateError('');
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-700"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              + Add Supply Item
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
            <p className="mt-3 text-sm text-slate-600">Loading inventory catalog...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center px-6">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              No supply items in inventory
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Add a supply item or run POST /api/auth/seed to populate default supplies.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Supply Item &amp; SKU</th>
                  <th className="px-6 py-3.5">Unit Price</th>
                  <th className="px-6 py-3.5">Global Stock</th>
                  <th className="px-6 py-3.5">Safety Threshold</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Quick Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((item) => {
                  const isBusy = adjustingId === item._id;
                  const lowStock = Boolean(item.isLowStock);

                  return (
                    <tr
                      key={item._id}
                      className={
                        lowStock
                          ? 'bg-emergency-50/50 hover:bg-emergency-50/80'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900">{item.itemName}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {item.sku || 'NO-SKU'} • Unit: {item.unit}
                        </p>
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-800 whitespace-nowrap">
                        LKR {Number(item.unitPrice).toLocaleString()}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`text-base font-bold ${
                            lowStock ? 'text-emergency-600' : 'text-slate-900'
                          }`}
                        >
                          {item.globalStockCount}
                        </span>{' '}
                        <span className="text-xs text-slate-500">{item.unit}</span>
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.safetyThresholdLimit} {item.unit}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        {lowStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emergency-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                            <AlertTriangle className="h-3 w-3" />
                            LOW STOCK
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-[11px] font-semibold text-primary-800">
                            Healthy
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            aria-label={`Restock quantity for ${item.itemName}`}
                            value={restockAmounts[item._id] ?? '10'}
                            onChange={(e) =>
                              setRestockAmounts((prev) => ({
                                ...prev,
                                [item._id]: e.target.value,
                              }))
                            }
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-primary-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRestock(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-700 disabled:opacity-60"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {isBusy ? 'Saving...' : 'Restock'}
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
      </section>

      {/* + Add Supply Item Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-supply-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 id="add-supply-title" className="text-base font-bold text-slate-900">
                  Add Medical Supply Item
                </h2>
                <p className="text-xs text-slate-500">
                  Register a new consumable in global inventory
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddItem} className="p-6 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-emergency-200 bg-emergency-50 p-3 text-xs text-emergency-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="presetSupplyName"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Common Supply <span className="text-emergency-600">*</span>
                  </label>
                  <select
                    id="presetSupplyName"
                    value={newItem.selectedPreset}
                    onChange={(e) => handlePresetChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  >
                    <option value="">-- Select Common Supply --</option>
                    {COMMON_NURSING_SUPPLIES.map((supply) => (
                      <option key={supply} value={supply}>
                        {supply}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="customSupplyName"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Custom Item Name
                  </label>
                  <input
                    id="customSupplyName"
                    type="text"
                    value={newItem.customItemName}
                    onChange={(e) => handleCustomNameChange(e.target.value)}
                    placeholder="Or type unlisted supply..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="supplySku"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    SKU (Auto-Generated)
                  </label>
                  <input
                    id="supplySku"
                    type="text"
                    value={newItem.sku}
                    onChange={(e) =>
                      setNewItem((prev) => ({ ...prev, sku: e.target.value }))
                    }
                    placeholder="SKU-HYD-01"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-primary-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="supplyUnit"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Unit
                  </label>
                  <select
                    id="supplyUnit"
                    value={newItem.unit}
                    onChange={(e) =>
                      setNewItem((prev) => ({ ...prev, unit: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  >
                    {SUPPLY_UNITS.map((unitOption) => (
                      <option key={unitOption} value={unitOption}>
                        {unitOption}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Initial Stock <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newItem.globalStockCount}
                    onChange={(e) =>
                      setNewItem((prev) => ({
                        ...prev,
                        globalStockCount: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Threshold <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newItem.safetyThresholdLimit}
                    onChange={(e) =>
                      setNewItem((prev) => ({
                        ...prev,
                        safetyThresholdLimit: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Price (LKR) <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={newItem.unitPrice}
                    onChange={(e) =>
                      setNewItem((prev) => ({ ...prev, unitPrice: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  {creating ? 'Adding...' : 'Add Supply Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
