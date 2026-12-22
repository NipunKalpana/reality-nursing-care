import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  CloudOff,
  Eye,
  FileSignature,
  History,
  LineChart as LineChartIcon,
  LogOut,
  MapPin,
  PhoneCall,
  RefreshCw,
  Ruler,
  Stethoscope,
  Trash2,
  UploadCloud,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import axiosClient, { API_ORIGIN } from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';
import WoundHealingChart from '../components/WoundHealingChart';

export const OFFLINE_WOUND_QUEUE_KEY = 'reality_offline_wound_queue';
const CACHED_VISITS_KEY = 'reality_cached_nurse_visits';
const CACHED_INVENTORY_KEY = 'reality_cached_inventory';
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

/**
 * Reads queued offline wound assessments safely from localStorage.
 *
 * @returns {Array<object>} Queued offline assessment payloads.
 */
const readOfflineQueue = () => {
  try {
    const raw = localStorage.getItem(OFFLINE_WOUND_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeOfflineQueue = (queue) => {
  localStorage.setItem(OFFLINE_WOUND_QUEUE_KEY, JSON.stringify(queue));
};

/**
 * Compresses an uploaded wound image into a JPEG DataURL to preserve
 * localStorage capacity during offline caching.
 *
 * @param {File} file - Selected image file.
 * @returns {Promise<{ dataUrl: string, fileName: string }>} Compressed image payload.
 */
const compressImageToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file for offline cache'));
    reader.onload = () => {
      const originalDataUrl = reader.result;
      const img = new Image();
      img.onerror = () =>
        resolve({ dataUrl: String(originalDataUrl), fileName: file.name || 'wound.jpg' });
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(originalDataUrl), fileName: file.name || 'wound.jpg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.78);
        const baseName = (file.name || 'wound').replace(/\.[^.]+$/, '');
        resolve({ dataUrl: compressedUrl, fileName: `${baseName}.jpg` });
      };
      img.src = String(originalDataUrl);
    };
    reader.readAsDataURL(file);
  });

/**
 * Converts a stored DataURL back into a binary Blob for multipart FormData sync.
 *
 * @param {string} dataUrl - Base64 encoded image DataURL.
 * @returns {Blob} Binary image Blob.
 */
const dataUrlToBlob = (dataUrl) => {
  const [header, base64Data] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
};

const buildAssessmentFormData = (fields, photoSource = null, fileName = 'wound.jpg') => {
  const formData = new FormData();
  formData.append('appointmentId', fields.appointmentId);
  formData.append('length', String(fields.length));
  formData.append('width', String(fields.width));
  formData.append('clinicalNotes', fields.clinicalNotes || '');
  formData.append('digitalSignature', fields.digitalSignature);
  if (fields.recordedAt) {
    formData.append('recordedAt', fields.recordedAt);
  }
  if (fields.routeCharge !== undefined && fields.routeCharge !== null) {
    formData.append('routeCharge', String(fields.routeCharge));
  }
  if (Array.isArray(fields.consumablesUsed) && fields.consumablesUsed.length > 0) {
    formData.append('consumablesUsed', JSON.stringify(fields.consumablesUsed));
  }
  if (photoSource) {
    formData.append('woundPhoto', photoSource, fileName);
  }
  return formData;
};

export default function NurseMobileView() {
  const { user, logout } = useAuth();

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState(() => readOfflineQueue());
  const [isSyncing, setIsSyncing] = useState(false);

  const [visits, setVisits] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(true);
  const [statusBanner, setStatusBanner] = useState(null);
  const [errorBanner, setErrorBanner] = useState('');

  // Capture Drawer state
  const [selectedVisit, setSelectedVisit] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [routeChargeLkr, setRouteChargeLkr] = useState('0');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [selectedConsumables, setSelectedConsumables] = useState({});
  const [digitalSignature, setDigitalSignature] = useState('');
  const [signatureConfirmed, setSignatureConfirmed] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Healing Chart & Photo Preview Modal states
  const [chartPatient, setChartPatient] = useState(null);
  const [expandedCaseKeys, setExpandedCaseKeys] = useState({});
  const [photoPreviewModal, setPhotoPreviewModal] = useState(null);

  const fileInputRef = useRef(null);
  const submitLockRef = useRef(false);
  const syncLockRef = useRef(false);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const fetchAssignedVisits = useCallback(async () => {
    setLoadingVisits(true);
    setErrorBanner('');
    try {
      const [apptRes, invRes] = await Promise.all([
        axiosClient.get('/appointments'),
        axiosClient.get('/inventory').catch(() => null),
      ]);

      const list = apptRes.data?.data?.appointments || [];
      setVisits(list);
      localStorage.setItem(CACHED_VISITS_KEY, JSON.stringify(list));

      if (invRes?.data?.data?.items) {
        const items = invRes.data.data.items;
        setInventoryItems(items);
        localStorage.setItem(CACHED_INVENTORY_KEY, JSON.stringify(items));
      }
    } catch (error) {
      if (!navigator.onLine || !error.response) {
        try {
          const cached = JSON.parse(localStorage.getItem(CACHED_VISITS_KEY) || '[]');
          setVisits(Array.isArray(cached) ? cached : []);
        } catch {
          setVisits([]);
        }
        try {
          const cachedInv = JSON.parse(
            localStorage.getItem(CACHED_INVENTORY_KEY) || '[]'
          );
          setInventoryItems(Array.isArray(cachedInv) ? cachedInv : []);
        } catch {
          setInventoryItems([]);
        }
        setStatusBanner({
          type: 'offline',
          message: 'Offline mode active — displaying cached assigned visits.',
        });
      } else {
        setErrorBanner(
          error.response?.data?.message || 'Unable to load assigned nursing visits.'
        );
      }
    } finally {
      setLoadingVisits(false);
    }
  }, []);

  useEffect(() => {
    fetchAssignedVisits();
  }, [fetchAssignedVisits]);

  /**
   * Synchronizes queued offline wound assessments sequentially to POST /api/wounds.
   */
  const syncOfflineQueue = useCallback(async () => {
    if (syncLockRef.current || !navigator.onLine) {
      return;
    }

    const currentQueue = readOfflineQueue();
    if (currentQueue.length === 0) {
      return;
    }

    syncLockRef.current = true;
    setIsSyncing(true);
    setErrorBanner('');

    const remainingQueue = [];
    let syncedCount = 0;

    for (const item of currentQueue) {
      try {
        const blob = item.photoDataUrl ? dataUrlToBlob(item.photoDataUrl) : null;
        const formData = buildAssessmentFormData(
          item,
          blob,
          item.fileName || 'offline-wound.jpg'
        );
        await axiosClient.post('/wounds', formData);
        syncedCount += 1;
      } catch (err) {
        // Keep item in queue if network failed or transient server error
        if (!err.response || err.response.status >= 500) {
          remainingQueue.push(item);
        } else {
          // Drop permanently invalid payload only after surfacing reason
          setErrorBanner(
            `Sync skipped item for ${item.patientName || 'visit'}: ${
              err.response?.data?.message || 'Validation error'
            }`
          );
        }
      }
    }

    writeOfflineQueue(remainingQueue);
    setOfflineQueue(remainingQueue);

    if (syncedCount > 0) {
      setStatusBanner({
        type: 'success',
        message: `Synced ${syncedCount} offline wound assessment(s) to server.`,
      });
      await fetchAssignedVisits();
    }

    syncLockRef.current = false;
    setIsSyncing(false);
  }, [fetchAssignedVisits]);

  // Listen to browser online/offline transitions & auto-sync when online
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setStatusBanner({
        type: 'offline',
        message: 'Connection lost. Assessments will save locally and auto-sync.',
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Attempt initial sync if already online with queued items
    if (navigator.onLine && readOfflineQueue().length > 0) {
      syncOfflineQueue();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncOfflineQueue]);

  const queuedAppointmentIds = useMemo(
    () => new Set(offlineQueue.map((item) => item.appointmentId)),
    [offlineQueue]
  );

  // Consolidate assigned appointments into Unified Case Cards per root wound case
  const consolidatedCaseCards = useMemo(() => {
    const groups = new Map();

    const chronological = [...visits].sort(
      (a, b) =>
        new Date(a.appointmentDateTime || a.createdAt).getTime() -
        new Date(b.appointmentDateTime || b.createdAt).getTime()
    );

    for (const visit of chronological) {
      const rootId =
        visit.rootCaseId?._id ||
        visit.rootCaseId ||
        visit.triageTicketId?._id ||
        visit.triageTicketId ||
        null;
      const caseKey = rootId || visit._id;

      if (!groups.has(caseKey)) {
        groups.set(caseKey, {
          caseKey,
          rootCaseId: rootId,
          visits: [visit],
        });
      } else {
        groups.get(caseKey).visits.push(visit);
      }
    }

    return Array.from(groups.values())
      .map((group) => {
        const list = group.visits;
        const pendingVisits = list.filter(
          (v) => !['Completed', 'Cancelled'].includes(v.status)
        );
        const activeVisit =
          pendingVisits.length > 0
            ? pendingVisits[pendingVisits.length - 1]
            : list[list.length - 1];
        const previousVisits = list
          .filter((v) => v._id !== activeVisit._id)
          .sort(
            (a, b) =>
              new Date(b.appointmentDateTime || b.createdAt).getTime() -
              new Date(a.appointmentDateTime || a.createdAt).getTime()
          );
        const hasFollowUp =
          list.length > 1 ||
          Boolean(
            activeVisit?.triageTicketId?.isFollowUp ||
              activeVisit?.rootCaseId?.isFollowUp
          );
        const isActiveFollowUp =
          hasFollowUp && !['Completed', 'Cancelled'].includes(activeVisit?.status);
        const woundLabel =
          activeVisit?.woundLabel ||
          activeVisit?.rootCaseId?.woundLabel ||
          activeVisit?.triageTicketId?.woundLabel ||
          'Wound Care Case';

        return {
          ...group,
          activeVisit,
          previousVisits,
          hasFollowUp,
          isActiveFollowUp,
          woundLabel,
        };
      })
      .sort((a, b) => {
        const aPending = !['Completed', 'Cancelled'].includes(a.activeVisit?.status);
        const bPending = !['Completed', 'Cancelled'].includes(b.activeVisit?.status);
        if (aPending !== bPending) return aPending ? -1 : 1;
        return (
          new Date(b.activeVisit?.appointmentDateTime || 0).getTime() -
          new Date(a.activeVisit?.appointmentDateTime || 0).getTime()
        );
      });
  }, [visits]);

  const toggleCaseThread = (caseKey) => {
    setExpandedCaseKeys((prev) => ({
      ...prev,
      [caseKey]: !prev[caseKey],
    }));
  };

  const computedSurfaceArea = useMemo(() => {
    const len = parseFloat(lengthCm);
    const wid = parseFloat(widthCm);
    if (!Number.isFinite(len) || !Number.isFinite(wid) || len <= 0 || wid <= 0) {
      return null;
    }
    return (len * wid).toFixed(2);
  }, [lengthCm, widthCm]);

  const resetCaptureDrawer = () => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setSelectedVisit(null);
    setPhotoFile(null);
    setPhotoPreviewUrl('');
    setLengthCm('');
    setWidthCm('');
    setRouteChargeLkr('0');
    setClinicalNotes('');
    setSelectedConsumables({});
    setDigitalSignature('');
    setSignatureConfirmed(false);
    setFormError('');
    setIsSubmitting(false);
    submitLockRef.current = false;
  };

  const openCaptureForVisit = (visit) => {
    resetCaptureDrawer();
    setSelectedVisit(visit);
    setDigitalSignature(user?.name || '');
  };

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    const validExt = /\.(jpe?g|png)$/i.test(file.name || '');

    if (!ALLOWED_MIME_TYPES.has(mime) || !validExt) {
      setFormError('Invalid photo format. Capture or select a .jpg or .png image.');
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setFormError('Photo exceeds 5MB limit. Please capture a smaller image.');
      return;
    }

    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setFormError('');
  };

  const toggleConsumableItem = (item) => {
    setSelectedConsumables((prev) => {
      const next = { ...prev };
      if (next[item._id]) {
        delete next[item._id];
      } else if (item.globalStockCount > 0) {
        next[item._id] = 1;
      }
      return next;
    });
  };

  const updateConsumableQty = (item, delta) => {
    setSelectedConsumables((prev) => {
      const current = prev[item._id] || 0;
      const updated = current + delta;
      const next = { ...prev };
      if (updated <= 0) {
        delete next[item._id];
      } else if (updated <= item.globalStockCount) {
        next[item._id] = updated;
      }
      return next;
    });
  };

  const consumablesPayload = useMemo(
    () =>
      Object.entries(selectedConsumables)
        .filter(([, qty]) => qty > 0)
        .map(([itemId, quantity]) => ({ itemId, quantity })),
    [selectedConsumables]
  );

  const saveAssessmentOffline = async (payloadFields) => {
    let dataUrl = null;
    let fileName = null;
    if (photoFile) {
      const compressed = await compressImageToDataUrl(photoFile);
      dataUrl = compressed.dataUrl;
      fileName = compressed.fileName;
    }

    const offlineRecord = {
      localId: `offline-${Date.now()}`,
      appointmentId: payloadFields.appointmentId,
      rootCaseId:
        selectedVisit.rootCaseId?._id ||
        selectedVisit.rootCaseId ||
        selectedVisit.triageTicketId?._id ||
        null,
      patientId: selectedVisit.patientId?._id || selectedVisit.patientId,
      patientName: selectedVisit.patientId?.name || 'Patient',
      length: payloadFields.length,
      width: payloadFields.width,
      clinicalNotes: payloadFields.clinicalNotes,
      digitalSignature: payloadFields.digitalSignature,
      recordedAt: payloadFields.recordedAt,
      routeCharge: payloadFields.routeCharge ?? 0,
      consumablesUsed: payloadFields.consumablesUsed || [],
      fileName,
      photoDataUrl: dataUrl,
    };

    const updatedQueue = [...readOfflineQueue(), offlineRecord];
    writeOfflineQueue(updatedQueue);
    setOfflineQueue(updatedQueue);

    resetCaptureDrawer();
    setStatusBanner({
      type: 'offline',
      message: 'Offline Saved - Will Auto-Sync when network connectivity returns.',
    });
  };

  const handleSubmitAssessment = async (event) => {
    event.preventDefault();

    // Prevent duplicate submissions while request is in flight
    if (submitLockRef.current || isSubmitting) {
      return;
    }

    setFormError('');

    const parsedLength = parseFloat(lengthCm);
    const parsedWidth = parseFloat(widthCm);
    if (
      !Number.isFinite(parsedLength) ||
      parsedLength < 0.1 ||
      !Number.isFinite(parsedWidth) ||
      parsedWidth < 0.1
    ) {
      setFormError('Enter valid Length and Width measurements (minimum 0.1 cm each).');
      return;
    }

    const parsedRouteCharge =
      routeChargeLkr.trim() === '' ? 0 : parseFloat(routeChargeLkr);
    if (!Number.isFinite(parsedRouteCharge) || parsedRouteCharge < 0) {
      setFormError('Route / Travel Charge must be a non-negative amount (LKR).');
      return;
    }

    if (!digitalSignature.trim() || !signatureConfirmed) {
      setFormError(
        'Enter your nurse signature and check the clinical confirmation box.'
      );
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    const fields = {
      appointmentId: selectedVisit._id,
      length: parsedLength,
      width: parsedWidth,
      routeCharge: Number(parsedRouteCharge.toFixed(2)),
      clinicalNotes: clinicalNotes.trim(),
      digitalSignature: digitalSignature.trim(),
      recordedAt: new Date().toISOString(),
      consumablesUsed: consumablesPayload,
    };

    try {
      if (!navigator.onLine) {
        await saveAssessmentOffline(fields);
        return;
      }

      const formData = buildAssessmentFormData(fields, photoFile, photoFile.name);
      await axiosClient.post('/wounds', formData);

      resetCaptureDrawer();
      setStatusBanner({
        type: 'success',
        message: 'Wound assessment submitted and visit marked Completed.',
      });
      await fetchAssignedVisits();
    } catch (error) {
      // Fall back to local offline queue if network error occurs mid-submit
      if (!navigator.onLine || !error.response || error.code === 'ERR_NETWORK') {
        try {
          await saveAssessmentOffline(fields);
          return;
        } catch (cacheErr) {
          setFormError(cacheErr.message || 'Failed to save assessment offline.');
        }
      } else {
        setFormError(
          error.response?.data?.message || 'Unable to submit wound assessment.'
        );
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const getPhoneForVisit = (visit) => {
    if (visit.triageTicketId?.mobileNumber) return visit.triageTicketId.mobileNumber;
    const match = (visit.patientId?.email || '').match(/^(\d{10})@patient\.realitycare\.lk$/);
    return match ? match[1] : '';
  };

  return (
    <div className="min-h-screen bg-slate-200/75 flex justify-center sm:py-4">
      {/* 393 x 852 Mobile Viewport Frame */}
      <div className="w-full max-w-[393px] min-h-screen sm:min-h-[852px] sm:max-h-[92vh] sm:rounded-[32px] sm:border sm:border-slate-300 sm:shadow-2xl bg-slate-50 flex flex-col overflow-hidden">
        {/* Sticky Mobile Clinical Header */}
        <header className="bg-gradient-to-r from-primary-700 to-primary-600 text-white px-4 pt-4 pb-3.5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-0.5 shadow-sm">
                <BrandLogo sizeClass="h-8 w-8" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary-100 truncate">
                  Reality Nursing Care Center • Nurse
                </div>
                <h1 className="mt-0.5 text-base font-bold truncate">
                  {user?.name || 'Registered Nurse'}
                </h1>
                <p className="text-[11px] text-primary-100 flex items-center gap-1">
                  <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
                  {user?.registrationNumber || 'SLNC-RN'} •{' '}
                  {user?.currentRegion || 'Active Duty'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-2 text-xs font-semibold text-white backdrop-blur-sm active:scale-95 hover:bg-white/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              Exit
            </button>
          </div>

          {/* Live Network & Offline Queue Status Bar */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-slate-900/20 px-3 py-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isOnline
                  ? 'bg-emerald-400/20 text-emerald-100'
                  : 'bg-emergency-600 text-white'
              }`}
            >
              {isOnline ? (
                <>
                  <Wifi className="h-3 w-3" />
                  Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3" />
                  Offline Mode
                </>
              )}
            </span>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                <CloudOff className="h-3 w-3" />
                {offlineQueue.length} Queued
              </span>

              <button
                type="button"
                disabled={!isOnline || offlineQueue.length === 0 || isSyncing}
                onClick={syncOfflineQueue}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-primary-700 transition hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing' : 'Sync Now'}
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content Feed */}
        <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {/* Status / Offline Saved Alert */}
          {statusBanner && (
            <div
              role="status"
              className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs font-medium ${
                statusBanner.type === 'offline'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-primary-200 bg-primary-50 text-primary-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {statusBanner.type === 'offline' ? (
                  <CloudOff className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary-700 mt-0.5" />
                )}
                <span>{statusBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-slate-500"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-xl border border-emergency-200 bg-emergency-50 p-3 text-xs text-emergency-700"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorBanner}</span>
              </div>
              <button type="button" onClick={() => setErrorBanner('')}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Assigned Wound Cases Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Assigned Wound Cases ({consolidatedCaseCards.length})
            </h2>
            <button
              type="button"
              onClick={fetchAssignedVisits}
              disabled={loadingVisits}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingVisits ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {loadingVisits ? (
            <div className="py-12 text-center">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
              <p className="mt-3 text-xs text-slate-600">Loading assigned cases...</p>
            </div>
          ) : consolidatedCaseCards.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <Activity className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                No wound cases currently assigned
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Dispatched appointments from the Admin Grid will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {consolidatedCaseCards.map((caseGroup) => {
                const visit = caseGroup.activeVisit;
                const phone = getPhoneForVisit(visit);
                const address =
                  visit.triageTicketId?.homeAddress ||
                  visit.routeRegion ||
                  'Address on file';
                const patientId = visit.patientId?._id || visit.patientId;
                const isQueuedOffline = queuedAppointmentIds.has(visit._id);
                const isCompleted = visit.status === 'Completed' || isQueuedOffline;
                const isThreadExpanded = Boolean(expandedCaseKeys[caseGroup.caseKey]);
                const patientPhotoUrl = visit.triageTicketId?.initialWoundPhotoUrl
                  ? visit.triageTicketId.initialWoundPhotoUrl.startsWith('http')
                    ? visit.triageTicketId.initialWoundPhotoUrl
                    : `${API_ORIGIN}${visit.triageTicketId.initialWoundPhotoUrl}`
                  : '';

                return (
                  <article
                    key={caseGroup.caseKey}
                    className={`rounded-2xl border bg-white p-4 shadow-sm space-y-3 ${
                      caseGroup.isActiveFollowUp
                        ? 'border-primary-400 ring-1 ring-primary-100'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-base font-bold text-slate-900 truncate">
                            {visit.patientId?.name || 'Assigned Patient'}
                          </h3>
                          {caseGroup.isActiveFollowUp && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Active Follow-Up
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-primary-700">
                          {caseGroup.woundLabel}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3.5 w-3.5 text-primary-600" />
                          {new Date(visit.appointmentDateTime).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isQueuedOffline
                              ? 'bg-amber-100 text-amber-800'
                              : visit.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-primary-100 text-primary-800'
                          }`}
                        >
                          {isQueuedOffline ? 'Offline Saved' : visit.status}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500">
                          {visit.visitType}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-600">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
                        <span>{address}</span>
                      </p>

                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-50 px-2.5 py-1.5 font-semibold text-primary-700 active:bg-primary-100"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          Call {phone}
                        </a>
                      )}
                    </div>

                    {/* Expandable Follow-Up Thread & Visit History inside Unified Case Card */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleCaseThread(caseGroup.caseKey)}
                        className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5 text-primary-600" />
                          {caseGroup.hasFollowUp
                            ? `Follow-Up Details & History (${caseGroup.previousVisits.length} prior)`
                            : 'Patient Triage Notes & Details'}
                        </span>
                        {isThreadExpanded ? (
                          <ChevronUp className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        )}
                      </button>

                      {isThreadExpanded && (
                        <div className="border-t border-slate-200 bg-white p-3 space-y-2.5 text-xs">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-primary-700">
                              {caseGroup.hasFollowUp
                                ? 'Latest Follow-Up Update'
                                : 'Initial Intake Notes'}
                            </p>
                            <p className="mt-1 text-slate-700 leading-relaxed">
                              {visit.triageTicketId?.description ||
                                visit.notes ||
                                'No additional patient notes provided.'}
                            </p>
                            {patientPhotoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPhotoPreviewModal({
                                    title: `${visit.patientId?.name || 'Patient'} — ${
                                      caseGroup.woundLabel
                                    }`,
                                    url: patientPhotoUrl,
                                  })
                                }
                                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-[11px] font-semibold text-primary-700 hover:bg-primary-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View Patient Photo
                              </button>
                            )}
                          </div>

                          {caseGroup.previousVisits.length > 0 && (
                            <div className="border-t border-slate-100 pt-2 space-y-1.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Previous Visit History
                              </p>
                              {caseGroup.previousVisits.map((prevVisit) => (
                                <div
                                  key={prevVisit._id}
                                  className="rounded-lg border border-slate-100 bg-slate-50 p-2 text-[11px]"
                                >
                                  <div className="flex justify-between font-semibold text-slate-800">
                                    <span>
                                      {new Date(
                                        prevVisit.appointmentDateTime
                                      ).toLocaleDateString()}
                                    </span>
                                    <span className="text-primary-700">
                                      {prevVisit.status}
                                    </span>
                                  </div>
                                  {prevVisit.notes && (
                                    <p className="mt-0.5 text-slate-600 line-clamp-2">
                                      {prevVisit.notes}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {isQueuedOffline && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                        Offline Saved - Will Auto-Sync
                      </div>
                    )}

                    {/* Touch-Optimized Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isCompleted}
                        onClick={() => openCaptureForVisit(visit)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        {isCompleted ? 'Assessed' : 'Assess Wound'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setChartPatient({
                            id: patientId,
                            rootCaseId: caseGroup.rootCaseId,
                            woundLabel: caseGroup.woundLabel,
                            name: visit.patientId?.name || 'Patient',
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 active:scale-95 hover:border-primary-500 hover:text-primary-700"
                      >
                        <LineChartIcon className="h-4 w-4 text-primary-600" />
                        View Healing Chart
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>

        {/* Wound Assessment Capture Drawer / Full-Screen Sheet */}
        {selectedVisit && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="capture-drawer-title"
          >
            <div className="w-full max-w-[393px] max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl flex flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-primary-700 text-white">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-100">
                    Wound Capture
                  </p>
                  <h2 id="capture-drawer-title" className="text-base font-bold truncate">
                    {selectedVisit.patientId?.name || 'Patient Visit'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={resetCaptureDrawer}
                  className="rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/25"
                  aria-label="Close capture form"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                onSubmit={handleSubmitAssessment}
                className="flex-1 overflow-y-auto p-5 space-y-4"
              >
                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-emergency-200 bg-emergency-50 p-3 text-xs font-medium text-emergency-700"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Native Camera / Gallery Image Capture (Optional) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Clinical Wound Photo{' '}
                    <span className="font-normal text-slate-500">(Optional)</span>
                  </label>

                  {!photoPreviewUrl ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary-300 bg-primary-50/60 px-4 py-5 text-center active:bg-primary-100"
                    >
                      <Camera className="h-7 w-7 text-primary-600" />
                      <span className="mt-2 text-xs font-bold text-primary-800">
                        Tap to Capture Camera or Choose Gallery Photo
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500">
                        Optional JPEG or PNG (max 5MB)
                      </span>
                    </button>
                  ) : (
                    <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
                      <img
                        src={photoPreviewUrl}
                        alt="Captured wound preview"
                        className="h-36 w-full rounded-xl object-cover"
                      />
                      <div className="mt-2 flex flex-wrap justify-between items-center gap-2 px-1">
                        <span className="text-[11px] text-slate-600 truncate max-w-[150px]">
                          {photoFile?.name}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoPreviewModal({
                                title: photoFile?.name || 'Captured Wound Photo',
                                url: photoPreviewUrl,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-[11px] font-semibold text-primary-700"
                          >
                            <Eye className="h-3 w-3" />
                            View Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                          >
                            <UploadCloud className="h-3 w-3" />
                            Retake
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
                              setPhotoFile(null);
                              setPhotoPreviewUrl('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-emergency-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emergency-600"
                          >
                            <Trash2 className="h-3 w-3" />
                            Clear
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </div>

                {/* Length & Width Inputs */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="woundLength"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Length (cm) <span className="text-emergency-600">*</span>
                    </label>
                    <input
                      id="woundLength"
                      type="number"
                      step="0.1"
                      min="0.1"
                      required
                      value={lengthCm}
                      onChange={(e) => setLengthCm(e.target.value)}
                      placeholder="4.5"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="woundWidth"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Width (cm) <span className="text-emergency-600">*</span>
                    </label>
                    <input
                      id="woundWidth"
                      type="number"
                      step="0.1"
                      min="0.1"
                      required
                      value={widthCm}
                      onChange={(e) => setWidthCm(e.target.value)}
                      placeholder="3.2"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </div>
                </div>

                {/* Live Surface Area Preview Box */}
                <div className="flex items-center justify-between rounded-xl border border-primary-200 bg-primary-50 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary-800">
                    <Ruler className="h-4 w-4 text-primary-600" />
                    <span>Surface Area = Length × Width</span>
                  </div>
                  <span className="text-base font-extrabold text-primary-900">
                    {computedSurfaceArea ? `${computedSurfaceArea} cm²` : '-- cm²'}
                  </span>
                </div>

                {/* Medical Consumables Used Checklist */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Medical Consumables Used
                    </span>
                    <span className="text-[11px] font-semibold text-primary-700">
                      {consumablesPayload.length} selected
                    </span>
                  </div>

                  {inventoryItems.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      No inventory supplies loaded.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto pr-0.5">
                      {inventoryItems.map((item) => {
                        const qty = selectedConsumables[item._id] || 0;
                        const isChecked = qty > 0;
                        const outOfStock = item.globalStockCount <= 0;

                        return (
                          <div
                            key={item._id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                              isChecked
                                ? 'border-primary-300 bg-primary-50/70'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <label className="flex items-start gap-2 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={outOfStock}
                                checked={isChecked}
                                onChange={() => toggleConsumableItem(item)}
                                className="mt-0.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 disabled:opacity-40"
                              />
                              <span className="min-w-0">
                                <span className="block font-semibold text-slate-900 truncate">
                                  {item.itemName}
                                </span>
                                <span className="block text-[10px] text-slate-500">
                                  LKR {item.unitPrice} / {item.unit} • Stock:{' '}
                                  {item.globalStockCount}
                                </span>
                              </span>
                            </label>

                            {isChecked && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => updateConsumableQty(item, -1)}
                                  className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700"
                                >
                                  -
                                </button>
                                <span className="w-6 text-center font-bold text-slate-900">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  disabled={qty >= item.globalStockCount}
                                  onClick={() => updateConsumableQty(item, 1)}
                                  className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Route / Travel Charge (LKR) */}
                <div>
                  <label
                    htmlFor="routeChargeLkr"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Route / Travel Charge (LKR)
                  </label>
                  <input
                    id="routeChargeLkr"
                    type="number"
                    min="0"
                    step="1"
                    value={routeChargeLkr}
                    onChange={(e) => setRouteChargeLkr(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Enter applicable visit travel charge based on distance (0 for in-center
                    or waived).
                  </p>
                </div>

                {/* Clinical Notes */}
                <div>
                  <label
                    htmlFor="clinicalNotes"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Clinical Notes
                  </label>
                  <textarea
                    id="clinicalNotes"
                    rows={2}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="Exudate level, granulation tissue, dressing applied..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>

                {/* Digital Signature */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <label
                    htmlFor="digitalSignature"
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-700"
                  >
                    <FileSignature className="h-4 w-4 text-primary-600" />
                    Digital Signature <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    id="digitalSignature"
                    type="text"
                    required
                    value={digitalSignature}
                    onChange={(e) => setDigitalSignature(e.target.value)}
                    placeholder="Full Name / SLNC Sign-off"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={signatureConfirmed}
                      onChange={(e) => setSignatureConfirmed(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span>
                      I attest these wound measurements and photo were captured accurately
                      during this clinical visit.
                    </span>
                  </label>
                </div>

                {/* Submit with Double-Submit Prevention */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-primary-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                >
                  {isSubmitting
                    ? 'Processing Assessment...'
                    : isOnline
                      ? 'Submit & Complete Visit'
                      : 'Save Offline (Auto-Sync Later)'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Healing Progress Chart Modal */}
        {chartPatient && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 p-0 sm:p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="healing-chart-title"
          >
            <div className="w-full max-w-[393px] max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl flex flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-700">
                    {chartPatient.woundLabel || 'Clinical Healing Progress'}
                  </p>
                  <h2 id="healing-chart-title" className="text-base font-bold text-slate-900">
                    {chartPatient.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setChartPatient(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close healing chart"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5">
                <WoundHealingChart
                  patientId={chartPatient.id}
                  rootCaseId={chartPatient.rootCaseId}
                />
              </div>
            </div>
          </div>
        )}

        {/* Photo Verification Modal */}
        {photoPreviewModal && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            onClick={() => setPhotoPreviewModal(null)}
          >
            <div
              className="w-full max-w-[360px] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="text-xs font-bold text-slate-900 truncate pr-2">
                  {photoPreviewModal.title}
                </span>
                <button
                  type="button"
                  onClick={() => setPhotoPreviewModal(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="bg-slate-950 p-3 flex justify-center">
                <img
                  src={photoPreviewModal.url}
                  alt={photoPreviewModal.title}
                  className="max-h-[60vh] w-auto rounded-lg object-contain"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
