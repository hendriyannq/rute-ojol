import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import {
  ArrowLeft,
  ArrowUp,
  BellRing,
  CheckCircle2,
  ChevronUp,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  List,
  LocateFixed,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CalculatedRoute, LatLng, RouteStop, TurnStep } from '../types';
import { distanceToPolylineMeters, haversineMeters } from '../lib/geo';
import { formatDistance, formatDuration, formatRupiah, parseRupiahInput } from '../lib/format';
import { resetSpeechHistory, speakNav } from '../lib/tts';
import { triggerArrivalFeedback } from '../lib/haptics';
import { MapCanvas } from './MapCanvas';

interface NavigationViewProps {
  driverLocation: LatLng;
  driverHeading: number | null;
  stops: RouteStop[];
  route: CalculatedRoute | null;
  activeLegIndex: number;
  rerouting: boolean;
  onRequestReroute: () => void;
  onCompletePickupStop: (
    stopId: string,
    updates: { orderTotal: number; orderItems: string; note: string }
  ) => void;
  onOpenCashier: () => void;
  onFinishHomeTrip: () => void;
  onExitNavigation: () => void;
}

function ManeuverIcon({
  type,
  modifier,
  className = 'h-6 w-6',
}: {
  type: string;
  modifier?: string;
  className?: string;
}) {
  if (type === 'arrive') return <Flag className={className} />;
  if (modifier === 'uturn') return <RotateCcw className={className} />;
  if (modifier?.includes('left')) return <CornerUpLeft className={className} />;
  if (modifier?.includes('right')) return <CornerUpRight className={className} />;
  return <ArrowUp className={className} />;
}

export function NavigationView({
  driverLocation,
  driverHeading,
  stops,
  route,
  activeLegIndex,
  rerouting,
  onRequestReroute,
  onCompletePickupStop,
  onOpenCashier,
  onFinishHomeTrip,
  onExitNavigation,
}: NavigationViewProps) {
  const [followGps, setFollowGps] = useState(true);
  const [rotateWithHeading, setRotateWithHeading] = useState(true);
  const [recenterCountdown, setRecenterCountdown] = useState(0);
  const [voiceOn, setVoiceOn] = useState(true);
  const [showStepsDrawer, setShowStepsDrawer] = useState(false);

  const [completingStop, setCompletingStop] = useState<RouteStop | null>(null);
  const [quickTotalInput, setQuickTotalInput] = useState('');
  const [quickItemsInput, setQuickItemsInput] = useState('');
  const [quickNoteInput, setQuickNoteInput] = useState('');

  const [stepIndex, setStepIndex] = useState(0);
  const lastRerouteAtRef = useRef(0);
  const notifiedArrivalIdsRef = useRef<Set<string>>(new Set());
  const [arrivedStopPromptId, setArrivedStopPromptId] = useState<string | null>(null);

  // Auto-recenter back to driver POV 5 seconds after manual map pan
  useEffect(() => {
    if (followGps) {
      setRecenterCountdown(0);
      return;
    }
    setRecenterCountdown(5);
    const interval = window.setInterval(() => {
      setRecenterCountdown((prev) => {
        if (prev <= 1) {
          setFollowGps(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [followGps]);

  const currentStop = stops[activeLegIndex] ?? null;
  const activeSteps: TurnStep[] = useMemo(
    () => route?.legSteps[activeLegIndex] ?? [],
    [route, activeLegIndex]
  );
  const activeLegCoords = useMemo(
    () => route?.legGeometries[activeLegIndex] ?? [],
    [route, activeLegIndex]
  );

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      KeepAwake.keepAwake().catch(() => {});
    }
    return () => {
      resetSpeechHistory();
      if (Capacitor.isNativePlatform()) {
        KeepAwake.allowSleep().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    setStepIndex(0);
    if (voiceOn && currentStop) {
      const prefix =
        currentStop.role === 'customer'
          ? 'Menuju rumah pelanggan'
          : currentStop.role === 'home'
            ? 'Menuju lokasi pulang'
            : `Menuju ${currentStop.name}`;
      speakNav(prefix, `leg_${currentStop.id}`);
    }
  }, [activeLegIndex, currentStop?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!route || !currentStop) return;

    if (activeSteps.length > 1) {
      const nextIdx = Math.min(stepIndex + 1, activeSteps.length - 1);
      const upcomingStep = activeSteps[nextIdx];
      if (upcomingStep) {
        const distToNext = haversineMeters(driverLocation, upcomingStep.location);
        if (distToNext < 35 && stepIndex < activeSteps.length - 1) {
          setStepIndex(nextIdx);
        } else if (voiceOn && distToNext <= 110 && distToNext >= 40) {
          speakNav(
            `Dalam ${Math.round(distToNext / 10) * 10} meter, ${upcomingStep.instruction}`,
            `step_${activeLegIndex}_${nextIdx}`
          );
        }
      }
    }

    if (activeLegCoords.length >= 2 && !rerouting) {
      const offRouteDist = distanceToPolylineMeters(driverLocation, activeLegCoords);
      const now = Date.now();
      if (offRouteDist > 65 && now - lastRerouteAtRef.current > 14000) {
        lastRerouteAtRef.current = now;
        onRequestReroute();
      }
    }

    // Arrival detection (< 40m radius from current stop)
    const distToStop = haversineMeters(driverLocation, currentStop.coords);
    if (distToStop <= 40 && !notifiedArrivalIdsRef.current.has(currentStop.id)) {
      notifiedArrivalIdsRef.current.add(currentStop.id);
      setArrivedStopPromptId(currentStop.id);
      triggerArrivalFeedback();
      if (voiceOn) {
        const arriveMsg =
          currentStop.role === 'customer'
            ? 'Anda sudah sampai di rumah pelanggan. Silakan buka kasir.'
            : currentStop.role === 'home'
              ? 'Anda sudah sampai di lokasi pulang.'
              : `Anda sudah sampai di ${currentStop.name}.`;
        speakNav(arriveMsg, `arrive_${currentStop.id}`);
      }
    } else if (distToStop > 85 && notifiedArrivalIdsRef.current.has(currentStop.id)) {
      notifiedArrivalIdsRef.current.delete(currentStop.id);
      if (arrivedStopPromptId === currentStop.id) {
        setArrivedStopPromptId(null);
      }
    }
  }, [
    driverLocation,
    route,
    currentStop,
    activeSteps,
    activeLegCoords,
    stepIndex,
    activeLegIndex,
    voiceOn,
    rerouting,
    onRequestReroute,
    arrivedStopPromptId,
  ]);

  const currentStep = activeSteps[stepIndex] ?? activeSteps[0];
  const nextStep = activeSteps[stepIndex + 1];

  const distToCurrentTurn = currentStep
    ? stepIndex === 0 && activeSteps.length > 1
      ? currentStep.distanceMeters
      : haversineMeters(driverLocation, currentStep.location)
    : 0;

  const legInfo = route?.legs[activeLegIndex];
  const approxDistToStop = currentStop
    ? Math.max(
        haversineMeters(driverLocation, currentStop.coords),
        legInfo?.distanceMeters
          ? Math.min(legInfo.distanceMeters, haversineMeters(driverLocation, currentStop.coords) * 1.3)
          : 0
      )
    : 0;
  const displayLegDist = legInfo ? legInfo.distanceMeters : approxDistToStop;
  const displayLegDuration = legInfo
    ? legInfo.durationSeconds
    : Math.round((displayLegDist / 1000 / 28) * 3600);

  const openQuickComplete = (stop: RouteStop) => {
    setCompletingStop(stop);
    setQuickTotalInput(stop.orderTotal > 0 ? String(stop.orderTotal) : '');
    setQuickItemsInput(stop.orderItems);
    setQuickNoteInput(stop.note);
  };

  const handleConfirmQuickComplete = () => {
    if (!completingStop) return;
    onCompletePickupStop(completingStop.id, {
      orderTotal: parseRupiahInput(quickTotalInput),
      orderItems: quickItemsInput.trim(),
      note: quickNoteInput.trim(),
    });
    setCompletingStop(null);
  };

  if (!currentStop) return null;

  const pickupNumber =
    currentStop.role === 'pickup'
      ? stops.filter((s) => s.role === 'pickup').findIndex((s) => s.id === currentStop.id) + 1
      : 0;
  const totalPickups = stops.filter((s) => s.role === 'pickup').length;

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-200 overflow-hidden animate-fade-slide">
      {/* Full-bleed Map */}
      <MapCanvas
        driverLocation={driverLocation}
        driverHeading={driverHeading}
        stops={stops}
        route={route}
        activeLegIndex={activeLegIndex}
        navMode
        followGps={followGps}
        rotateWithHeading={rotateWithHeading}
        onUserPanMap={() => setFollowGps(false)}
        className="flex-1"
      />

      {/* Floating Top Navigation HUD */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-3 pt-safe space-y-2">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onExitNavigation}
            className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/95 backdrop-blur-md text-slate-800 shadow-md border border-slate-200/80"
            aria-label="Kembali ke perencana"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex flex-1 items-center gap-3 rounded-2xl bg-slate-900/95 backdrop-blur-md px-3.5 py-2.5 text-white shadow-lg min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ManeuverIcon
                type={currentStep?.maneuverType ?? 'turn'}
                modifier={currentStep?.maneuverModifier}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-black tracking-tight tabular-nums leading-none">
                  {formatDistance(distToCurrentTurn)}
                </span>
                {rerouting && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                    <RefreshCw className="h-2.5 w-2.5 animate-spin" /> Rute Ulang
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-semibold text-slate-100 leading-snug line-clamp-2">
                {currentStep?.instruction ?? `Menuju ${currentStop.name}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            className={`pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl backdrop-blur-md shadow-md border ${
              voiceOn
                ? 'border-blue-200 bg-white/95 text-blue-600'
                : 'border-slate-200 bg-white/90 text-slate-400'
            }`}
            aria-label={voiceOn ? 'Matikan suara' : 'Nyalakan suara'}
          >
            {voiceOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
        </div>

        {nextStep && (
          <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-full bg-white/95 backdrop-blur-md border border-slate-200/80 px-4 py-1.5 text-xs text-slate-600 shadow-sm">
            <span className="truncate">
              <b className="text-slate-900">Lalu:</b> {nextStep.instruction}
            </span>
            <span className="shrink-0 ml-2 font-bold text-slate-800 tabular-nums">
              {formatDistance(nextStep.distanceMeters)}
            </span>
          </div>
        )}
      </div>

      {/* Floating Map Controls above bottom sheet */}
      <div className="absolute right-3 bottom-52 z-10 flex flex-col items-end gap-2">
        {!followGps && (
          <button
            type="button"
            onClick={() => setFollowGps(true)}
            className="pressable flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/95 backdrop-blur-md px-3.5 py-2.5 text-xs font-bold text-blue-700 shadow-md animate-modal-pop tabular-nums"
          >
            <LocateFixed className="h-4 w-4" />
            Pusatkan {recenterCountdown > 0 ? `(${recenterCountdown}d)` : ''}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setRotateWithHeading((v) => !v);
            setFollowGps(true);
          }}
          className={`pressable flex items-center gap-1.5 rounded-full border backdrop-blur-md px-3.5 py-2.5 text-xs font-bold shadow-md ${
            rotateWithHeading
              ? 'border-blue-200 bg-white/95 text-blue-700'
              : 'border-slate-200/80 bg-white/95 text-slate-700'
          }`}
        >
          <Compass className="h-4 w-4" />
          {rotateWithHeading ? 'POV Arah' : 'Utara Atas'}
        </button>
        <button
          type="button"
          onClick={onRequestReroute}
          disabled={rerouting}
          className="pressable flex items-center justify-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 backdrop-blur-md px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-md"
        >
          <RefreshCw className={`h-4 w-4 ${rerouting ? 'animate-spin' : ''}`} />
          Hitung Ulang
        </button>
      </div>

      {/* Bottom Driver Sheet */}
      <div className="z-20 rounded-t-3xl border-t border-slate-200/80 bg-white px-4 pt-3 pb-safe shadow-[0_-10px_30px_rgba(15,23,42,0.1)] space-y-3 animate-sheet-up">
        <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                  currentStop.role === 'pickup'
                    ? 'bg-blue-50 text-blue-700'
                    : currentStop.role === 'customer'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                {currentStop.role === 'pickup'
                  ? `Belanja ${pickupNumber}/${totalPickups}`
                  : currentStop.role === 'customer'
                    ? 'Rumah Pelanggan'
                    : 'Pulang Terakhir'}
              </span>
              <span className="text-xs font-bold text-slate-600 tabular-nums">
                {formatDistance(displayLegDist)} • {formatDuration(displayLegDuration)}
              </span>
            </div>
            <h2 className="mt-1 text-base font-extrabold tracking-tight text-slate-900 truncate">
              {currentStop.name}
            </h2>
            <p className="text-xs text-slate-500 truncate">{currentStop.address}</p>
          </div>

          <button
            type="button"
            onClick={() => setShowStepsDrawer((v) => !v)}
            className="pressable flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
          >
            {showStepsDrawer ? <ChevronUp className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
            Rincian
          </button>
        </div>

        {(currentStop.orderItems || currentStop.note) && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs space-y-1">
            {currentStop.orderItems && (
              <p className="text-slate-900">
                <b className="text-slate-500">Pesanan: </b>
                {currentStop.orderItems}
              </p>
            )}
            {currentStop.note && (
              <p className="text-amber-800 font-semibold">
                <b>Note: </b>
                {currentStop.note}
              </p>
            )}
          </div>
        )}

        {showStepsDrawer && (
          <div className="max-h-44 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50 p-3 space-y-1.5 animate-fade-slide">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Petunjuk Jalan ({activeSteps.length} langkah)
            </p>
            {activeSteps.map((st, i) => (
              <div
                key={st.id}
                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs ${
                  i === stepIndex
                    ? 'bg-blue-50 border border-blue-200 font-bold text-blue-950'
                    : 'text-slate-600'
                }`}
              >
                <span className="truncate">
                  {i + 1}. {st.instruction}
                </span>
                <span className="shrink-0 tabular-nums text-slate-400">
                  {formatDistance(st.distanceMeters)}
                </span>
              </div>
            ))}
          </div>
        )}

        {currentStop.role === 'pickup' && (
          <button
            type="button"
            onClick={() => openQuickComplete(currentStop)}
            className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm"
          >
            <CheckCircle2 className="h-5 w-5" />
            Selesai Pesan di Lokasi Ini
          </button>
        )}

        {currentStop.role === 'customer' && (
          <button
            type="button"
            onClick={onOpenCashier}
            className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 py-3.5 text-sm font-extrabold text-white shadow-sm"
          >
            <CheckCircle2 className="h-5 w-5" />
            Sampai di Pelanggan — Buka Kasir
          </button>
        )}

        {currentStop.role === 'home' && (
          <button
            type="button"
            onClick={onFinishHomeTrip}
            className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm"
          >
            <Flag className="h-5 w-5" />
            Sudah Sampai Rumah — Selesai
          </button>
        )}
      </div>

      {/* Auto-Arrival Big Action Overlay (< 40m radius) */}
      {arrivedStopPromptId === currentStop.id && !completingStop && (
        <div className="fixed inset-x-4 bottom-6 z-40 mx-auto max-w-md rounded-3xl border-2 border-emerald-500 bg-white p-4 shadow-2xl space-y-3 animate-modal-pop">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 animate-pulse">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  Sudah Sampai (&lt; 40 m)
                </p>
                <h3 className="text-base font-black text-slate-900">{currentStop.name}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setArrivedStopPromptId(null)}
              className="pressable rounded-full bg-slate-100 p-2 text-slate-500"
              aria-label="Tutup notifikasi sampai"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {currentStop.orderItems && (
            <p className="rounded-2xl bg-slate-50 px-3 py-2 text-xs text-slate-800">
              <b>Pesanan: </b>
              {currentStop.orderItems}
            </p>
          )}

          {currentStop.role === 'pickup' && (
            <button
              type="button"
              onClick={() => {
                setArrivedStopPromptId(null);
                openQuickComplete(currentStop);
              }}
              className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-sm font-black text-white shadow-md"
            >
              <CheckCircle2 className="h-5 w-5" />
              Catat Harga & Lanjut ke Titik Berikutnya
            </button>
          )}

          {currentStop.role === 'customer' && (
            <button
              type="button"
              onClick={() => {
                setArrivedStopPromptId(null);
                onOpenCashier();
              }}
              className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 py-4 text-sm font-black text-white shadow-md"
            >
              <CheckCircle2 className="h-5 w-5" />
              Buka Kasir Pelanggan Sekarang
            </button>
          )}

          {currentStop.role === 'home' && (
            <button
              type="button"
              onClick={() => {
                setArrivedStopPromptId(null);
                onFinishHomeTrip();
              }}
              className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-sm font-black text-white shadow-md"
            >
              <Flag className="h-5 w-5" />
              Selesaikan Perjalanan
            </button>
          )}
        </div>
      )}

      {/* Quick Finish Pickup Sheet */}
      {completingStop && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-t-3xl bg-white p-5 pb-safe shadow-2xl space-y-4 animate-sheet-up">
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Selesai Lokasi {pickupNumber}
                </p>
                <h3 className="text-base font-extrabold text-slate-900">{completingStop.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setCompletingStop(null)}
                className="pressable rounded-full bg-slate-100 p-2 text-slate-600"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Total Harga Pesanan di Lokasi Ini (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={quickTotalInput}
                onChange={(e) => setQuickTotalInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Contoh: 45000"
                className="w-full rounded-2xl border-2 border-emerald-500 bg-emerald-50/40 px-4 py-3 text-xl font-black tabular-nums text-slate-900 focus:outline-none"
              />
              {parseRupiahInput(quickTotalInput) > 0 && (
                <p className="mt-1.5 text-xs font-bold text-emerald-700 tabular-nums">
                  {formatRupiah(parseRupiahInput(quickTotalInput))}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pesanan (Bisa diedit jika ada perubahan)
                </label>
                <input
                  type="text"
                  value={quickItemsInput}
                  onChange={(e) => setQuickItemsInput(e.target.value)}
                  placeholder="Daftar pesanan"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Catatan / Note
                </label>
                <input
                  type="text"
                  value={quickNoteInput}
                  onChange={(e) => setQuickNoteInput(e.target.value)}
                  placeholder="Catatan tambahan"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmQuickComplete}
              className="pressable w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm"
            >
              Simpan & OTW Lokasi Berikutnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
