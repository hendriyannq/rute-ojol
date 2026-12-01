import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronUp,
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
  className = 'h-7 w-7',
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
  const [voiceOn, setVoiceOn] = useState(true);
  const [showStepsDrawer, setShowStepsDrawer] = useState(false);

  // Quick finish-pickup modal state
  const [completingStop, setCompletingStop] = useState<RouteStop | null>(null);
  const [quickTotalInput, setQuickTotalInput] = useState('');
  const [quickItemsInput, setQuickItemsInput] = useState('');
  const [quickNoteInput, setQuickNoteInput] = useState('');

  const [stepIndex, setStepIndex] = useState(0);
  const lastRerouteAtRef = useRef(0);

  const currentStop = stops[activeLegIndex] ?? null;
  const activeSteps: TurnStep[] = useMemo(
    () => route?.legSteps[activeLegIndex] ?? [],
    [route, activeLegIndex]
  );
  const activeLegCoords = useMemo(
    () => route?.legGeometries[activeLegIndex] ?? [],
    [route, activeLegIndex]
  );

  // Keep screen awake on Android during navigation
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

  // Reset step index when advancing to a new leg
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

  // Advance turn step & check off-route deviation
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

    // Check off-route (> 65m from active leg line) with 14s cooldown
    if (activeLegCoords.length >= 2 && !rerouting) {
      const offRouteDist = distanceToPolylineMeters(driverLocation, activeLegCoords);
      const now = Date.now();
      if (offRouteDist > 65 && now - lastRerouteAtRef.current > 14000) {
        lastRerouteAtRef.current = now;
        onRequestReroute();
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
        legInfo?.distanceMeters ? Math.min(legInfo.distanceMeters, haversineMeters(driverLocation, currentStop.coords) * 1.3) : 0
      )
    : 0;
  const displayLegDist = legInfo ? legInfo.distanceMeters : approxDistToStop;
  const displayLegDuration = legInfo ? legInfo.durationSeconds : Math.round((displayLegDist / 1000 / 28) * 3600);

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

  if (!currentStop) {
    return null;
  }

  const pickupNumber =
    currentStop.role === 'pickup'
      ? stops.filter((s) => s.role === 'pickup').findIndex((s) => s.id === currentStop.id) + 1
      : 0;
  const totalPickups = stops.filter((s) => s.role === 'pickup').length;

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-100 overflow-hidden">
      {/* Top Turn-by-Turn Guidance Banner */}
      <div className="z-20 bg-white border-b border-slate-200 shadow-sm pt-safe">
        <div className="px-3 py-2.5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExitNavigation}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 active:bg-slate-200"
            aria-label="Kembali ke perencana"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex flex-1 items-center gap-3 rounded-xl bg-slate-900 px-3.5 py-2.5 text-white min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <ManeuverIcon
                type={currentStep?.maneuverType ?? 'turn'}
                modifier={currentStep?.maneuverModifier}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-black tabular-nums leading-none">
                  {formatDistance(distToCurrentTurn)}
                </span>
                {rerouting && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                    <RefreshCw className="h-2.5 w-2.5 animate-spin" /> Rute Ulang
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm font-semibold leading-snug line-clamp-2">
                {currentStep?.instruction ?? `Menuju ${currentStop.name}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              voiceOn
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            }`}
            aria-label={voiceOn ? 'Matikan suara' : 'Nyalakan suara'}
          >
            {voiceOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
        </div>

        {nextStep && (
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-1.5 text-xs text-slate-600">
            <span className="truncate">
              <b className="text-slate-800">Lalu:</b> {nextStep.instruction}
            </span>
            <span className="shrink-0 ml-2 font-semibold tabular-nums">
              {formatDistance(nextStep.distanceMeters)}
            </span>
          </div>
        )}
      </div>

      {/* Map Area */}
      <div className="relative flex-1">
        <MapCanvas
          driverLocation={driverLocation}
          driverHeading={driverHeading}
          stops={stops}
          route={route}
          activeLegIndex={activeLegIndex}
          navMode
          followGps={followGps}
          onUserPanMap={() => setFollowGps(false)}
        />

        {/* Floating Map Controls */}
        <div className="absolute right-3 bottom-4 z-10 flex flex-col gap-2">
          {!followGps && (
            <button
              type="button"
              onClick={() => setFollowGps(true)}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-blue-700 shadow-md active:bg-slate-50"
            >
              <LocateFixed className="h-4 w-4" />
              Pusatkan GPS
            </button>
          )}
          <button
            type="button"
            onClick={onRequestReroute}
            disabled={rerouting}
            className="flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-md active:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${rerouting ? 'animate-spin' : ''}`} />
            Hitung Ulang
          </button>
        </div>
      </div>

      {/* Bottom Target & Action Card */}
      <div className="z-20 border-t border-slate-200 bg-white px-4 pt-3 pb-safe shadow-[0_-6px_18px_rgba(15,23,42,0.08)] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                  currentStop.role === 'pickup'
                    ? 'bg-blue-100 text-blue-800'
                    : currentStop.role === 'customer'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                {currentStop.role === 'pickup'
                  ? `Belanja ${pickupNumber} dari ${totalPickups}`
                  : currentStop.role === 'customer'
                    ? 'Rumah Pelanggan (Kasir)'
                    : 'Rute Pulang Terakhir'}
              </span>
              <span className="text-xs font-bold text-slate-600 tabular-nums">
                {formatDistance(displayLegDist)} • {formatDuration(displayLegDuration)}
              </span>
            </div>
            <h2 className="mt-1 text-base font-extrabold text-slate-900 truncate">
              {currentStop.name}
            </h2>
            <p className="text-xs text-slate-500 truncate">{currentStop.address}</p>
          </div>

          <button
            type="button"
            onClick={() => setShowStepsDrawer((v) => !v)}
            className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 active:bg-slate-200"
          >
            {showStepsDrawer ? <ChevronUp className="h-4 w-4" /> : <List className="h-4 w-4" />}
            Rincian
          </button>
        </div>

        {/* Order & Note reminder right on driver HUD */}
        {(currentStop.orderItems || currentStop.note) && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-1">
            {currentStop.orderItems && (
              <p className="text-slate-900">
                <b className="text-slate-600">Pesanan: </b>
                {currentStop.orderItems}
              </p>
            )}
            {currentStop.note && (
              <p className="text-amber-800 font-medium">
                <b>Note: </b>
                {currentStop.note}
              </p>
            )}
          </div>
        )}

        {/* Expandable Steps & Stops List */}
        {showStepsDrawer && (
          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Petunjuk Jalan Tahap Ini ({activeSteps.length} langkah)
            </p>
            <div className="space-y-1.5">
              {activeSteps.map((st, i) => (
                <div
                  key={st.id}
                  className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                    i === stepIndex ? 'bg-blue-50 border border-blue-200 font-bold text-blue-950' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate">
                    {i + 1}. {st.instruction}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {formatDistance(st.distanceMeters)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Primary Action Button */}
        {currentStop.role === 'pickup' && (
          <button
            type="button"
            onClick={() => openQuickComplete(currentStop)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm active:bg-emerald-700"
          >
            <CheckCircle2 className="h-5 w-5" />
            Selesai Pesan di Lokasi Ini
          </button>
        )}

        {currentStop.role === 'customer' && (
          <button
            type="button"
            onClick={onOpenCashier}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 py-3.5 text-sm font-bold text-white shadow-sm active:bg-amber-700"
          >
            <CheckCircle2 className="h-5 w-5" />
            Sampai di Pelanggan — Buka Kasir
          </button>
        )}

        {currentStop.role === 'home' && (
          <button
            type="button"
            onClick={onFinishHomeTrip}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm active:bg-emerald-700"
          >
            <Flag className="h-5 w-5" />
            Sudah Sampai Rumah — Selesai
          </button>
        )}
      </div>

      {/* Quick Finish Pickup Modal (Input total belanja + update note) */}
      {completingStop && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50">
          <div className="w-full max-w-lg rounded-t-2xl bg-white p-4 pb-safe shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                  Selesai di Lokasi {pickupNumber}
                </p>
                <h3 className="text-base font-extrabold text-slate-900">{completingStop.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setCompletingStop(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-600"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Total Harga Pesanan di Lokasi Ini (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={quickTotalInput}
                onChange={(e) => setQuickTotalInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Contoh: 45000"
                className="w-full rounded-xl border-2 border-emerald-500 bg-emerald-50/40 px-3.5 py-3 text-xl font-black tabular-nums text-slate-900 focus:outline-none"
              />
              {parseRupiahInput(quickTotalInput) > 0 && (
                <p className="mt-1 text-xs font-bold text-emerald-700 tabular-nums">
                  {formatRupiah(parseRupiahInput(quickTotalInput))}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pesanan (Bisa diedit jika ada tambahan)
                </label>
                <input
                  type="text"
                  value={quickItemsInput}
                  onChange={(e) => setQuickItemsInput(e.target.value)}
                  placeholder="Daftar pesanan"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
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
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmQuickComplete}
              className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm active:bg-emerald-700"
            >
              Simpan & OTW Lokasi Berikutnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
