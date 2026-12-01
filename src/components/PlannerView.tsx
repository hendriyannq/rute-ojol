import { useState } from 'react';
import {
  ArrowDownUp,
  Bike,
  ChevronDown,
  ChevronUp,
  Droplets,
  Edit3,
  Fuel,
  Home,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Plus,
  RotateCcw,
  Route,
  ShoppingBag,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { CalculatedRoute, LatLng, RouteStop, SavedPlace, VehicleSettings } from '../types';
import { formatDistance, formatDuration, formatRupiah } from '../lib/format';
import { estimateTripFuel, getOilStatus } from '../lib/motor';
import { MapCanvas } from './MapCanvas';

interface PlannerViewProps {
  driverLocation: LatLng;
  gpsLocked: boolean;
  refreshingGps: boolean;
  onRefreshGps: () => void;
  pickups: RouteStop[];
  customerStop: RouteStop | null;
  homeStop: RouteStop | null;
  orderedStops: RouteStop[];
  route: CalculatedRoute | null;
  calculatingRoute: boolean;
  optimizing: boolean;
  savedPlaces: SavedPlace[];
  vehicleSettings: VehicleSettings;
  onOpenMotorSettings: () => void;
  onAddStop: (role: 'pickup' | 'customer' | 'home') => void;
  onEditStop: (stop: RouteStop) => void;
  onRemoveStop: (stopId: string, role: 'pickup' | 'customer' | 'home') => void;
  onMovePickup: (index: number, direction: -1 | 1) => void;
  onQuickSetHomeFromSaved: (place: SavedPlace) => void;
  onOptimizeOrder: () => void;
  onStartNavigation: () => void;
  onClearTrip: () => void;
}

export function PlannerView({
  driverLocation,
  gpsLocked,
  refreshingGps,
  onRefreshGps,
  pickups,
  customerStop,
  homeStop,
  orderedStops,
  route,
  calculatingRoute,
  optimizing,
  savedPlaces,
  vehicleSettings,
  onOpenMotorSettings,
  onAddStop,
  onEditStop,
  onRemoveStop,
  onMovePickup,
  onQuickSetHomeFromSaved,
  onOptimizeOrder,
  onStartNavigation,
  onClearTrip,
}: PlannerViewProps) {
  const [mapExpanded, setMapExpanded] = useState(false);

  const defaultHomePlace = savedPlaces.find((p) => p.isDefaultHome) ?? savedPlaces[0];
  const hasAnyStop = orderedStops.length > 0;
  const totalEstimatedOrders = pickups.reduce((sum, p) => sum + (p.orderTotal || 0), 0);
  const fuelEst = route ? estimateTripFuel(route.totalDistanceMeters, vehicleSettings) : null;
  const oilStatus = getOilStatus(vehicleSettings);

  return (
    <div className="flex h-full flex-col bg-[#f6f7f9] animate-fade-slide">
      {/* Minimalist Top Bar */}
      <header className="flex items-center justify-between bg-white/90 backdrop-blur-md border-b border-slate-200/70 px-4 py-3 pt-safe">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs">
            <Route className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900 leading-none">
              RuteOjol
            </h1>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  gpsLocked ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <p className="text-[11px] font-medium text-slate-500 truncate">
                {gpsLocked ? 'GPS aktif' : 'Ketuk GPS Saya'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMotorSettings}
            className={`pressable flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold ${
              oilStatus.status === 'overdue'
                ? 'border-red-200 bg-red-50 text-red-700'
                : oilStatus.status === 'soon'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-700'
            }`}
            aria-label="Pengaturan motor dan bensin"
          >
            <Bike className="h-3.5 w-3.5" />
            <span className="max-w-[68px] truncate">{vehicleSettings.kmPerLiter}km/L</span>
            {oilStatus.status !== 'ok' && (
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            )}
          </button>
          {hasAnyStop && (
            <button
              type="button"
              onClick={onClearTrip}
              className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500"
              aria-label="Reset rute"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onRefreshGps}
            disabled={refreshingGps}
            className={`pressable flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold border ${
              gpsLocked
                ? 'border-emerald-200 bg-emerald-50/90 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <LocateFixed className={`h-3.5 w-3.5 ${refreshingGps ? 'animate-spin' : ''}`} />
            {refreshingGps ? '...' : 'GPS'}
          </button>
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {/* Rounded Map Card */}
        <div className="px-4 pt-3">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-200 shadow-xs">
            <div
              className={`w-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                mapExpanded ? 'h-80' : 'h-44'
              }`}
            >
              <MapCanvas
                driverLocation={driverLocation}
                stops={orderedStops}
                route={route}
              />
            </div>
            <button
              type="button"
              onClick={() => setMapExpanded((v) => !v)}
              className="pressable absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1 rounded-full border border-slate-200/80 bg-white/95 backdrop-blur-sm px-3 py-1.5 text-[11px] font-bold text-slate-800 shadow-sm"
            >
              {mapExpanded ? (
                <>
                  <Minimize2 className="h-3 w-3" /> Perkecil
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3" /> Perbesar
                </>
              )}
            </button>
          </div>
        </div>

        <div className="px-4 pt-3.5 pb-28 space-y-5">
          {/* Route Stats Card */}
          {hasAnyStop && (
            <div className="card-minimal rounded-3xl p-4 space-y-2.5 animate-fade-slide">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Perjalanan
                  </p>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-2xl font-black tracking-tight text-slate-900 tabular-nums">
                      {calculatingRoute ? '...' : route ? formatDistance(route.totalDistanceMeters) : '-'}
                    </span>
                    <span className="text-xs font-bold text-blue-600 tabular-nums">
                      {calculatingRoute ? '' : route ? `• ${formatDuration(route.totalDurationSeconds)}` : ''}
                    </span>
                  </div>
                </div>

                {pickups.length >= 2 && (
                  <button
                    type="button"
                    onClick={onOptimizeOrder}
                    disabled={optimizing || calculatingRoute}
                    className="pressable flex items-center gap-1.5 rounded-2xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                    {optimizing ? 'Mengurutkan...' : 'Urutkan Terdekat'}
                  </button>
                )}
              </div>

              {route && (route.distanceReturnHomeMeters > 0 || totalEstimatedOrders > 0) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums">
                  {customerStop && (
                    <span>
                      Ke Pelanggan{' '}
                      <b className="text-slate-900">{formatDistance(route.distanceToCustomerMeters)}</b>
                    </span>
                  )}
                  {homeStop && route.distanceReturnHomeMeters > 0 && (
                    <span>
                      Pulang{' '}
                      <b className="text-slate-900">{formatDistance(route.distanceReturnHomeMeters)}</b>
                    </span>
                  )}
                  {totalEstimatedOrders > 0 && (
                    <span>
                      Pesanan <b className="text-emerald-700">{formatRupiah(totalEstimatedOrders)}</b>
                    </span>
                  )}
                </div>
              )}

              {fuelEst && route && route.totalDistanceMeters > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Fuel className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0 tabular-nums">
                      <p className="font-bold text-slate-900 truncate">
                        Bensin ~{fuelEst.litersUsed.toFixed(2)} L • Modal{' '}
                        <span className="text-emerald-700">{formatRupiah(fuelEst.estimatedCost)}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {vehicleSettings.motorName} ({vehicleSettings.kmPerLiter} km/L @{' '}
                        {formatRupiah(vehicleSettings.fuelPricePerLiter)}/L)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenMotorSettings}
                    className="pressable shrink-0 rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                  >
                    Ubah
                  </button>
                </div>
              )}

              {oilStatus.status !== 'ok' && (
                <button
                  type="button"
                  onClick={onOpenMotorSettings}
                  className={`pressable flex w-full items-center justify-between rounded-2xl px-3.5 py-2 text-xs font-bold border ${
                    oilStatus.status === 'overdue'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Droplets className="h-3.5 w-3.5" />
                    {oilStatus.status === 'overdue'
                      ? 'Sudah waktunya ganti oli motor!'
                      : `Ganti oli tinggal ${Math.round(oilStatus.remainingKm)} km lagi`}
                  </span>
                  <span className="underline">Cek</span>
                </button>
              )}

              {route?.isEstimatedFallback && (
                <p className="text-[11px] font-medium text-amber-800 bg-amber-50 rounded-2xl px-3 py-2 border border-amber-200/70">
                  Memakai estimasi jarak sementara (server rute publik sedang sibuk/offline).
                </p>
              )}
            </div>
          )}

          {/* Section 1: Pickups */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                  <ShoppingBag className="h-3.5 w-3.5" />
                </span>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Titik Belanja ({pickups.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onAddStop('pickup')}
                className="pressable flex items-center gap-1 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah
              </button>
            </div>

            {pickups.length === 0 ? (
              <button
                type="button"
                onClick={() => onAddStop('pickup')}
                className="pressable flex w-full items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300 bg-white/80 py-6 text-xs font-bold text-slate-500"
              >
                <Plus className="h-4 w-4 text-blue-600" />
                Tambah lokasi belanja / warung pertama
              </button>
            ) : (
              <div className="space-y-2.5">
                {pickups.map((stop, idx) => (
                  <div
                    key={stop.id}
                    className="card-minimal rounded-3xl p-3.5 animate-fade-slide"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                          {idx + 1}
                        </div>
                        {idx < pickups.length - 1 && (
                          <div className="mt-1.5 h-6 w-0.5 rounded-full bg-slate-200" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-slate-900 truncate">
                              {stop.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">{stop.address}</p>
                          </div>
                          {stop.orderTotal > 0 && (
                            <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                              {formatRupiah(stop.orderTotal)}
                            </span>
                          )}
                        </div>

                        {stop.orderItems && (
                          <div className="rounded-2xl bg-slate-50 px-3 py-2 text-xs text-slate-800">
                            <span className="font-bold text-slate-500">Pesanan: </span>
                            {stop.orderItems}
                          </div>
                        )}
                        {stop.note && (
                          <p className="text-xs font-medium text-amber-900 bg-amber-50/90 rounded-2xl px-3 py-1.5">
                            Note: {stop.note}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-1">
                            {pickups.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => onMovePickup(idx, -1)}
                                  className="pressable rounded-full border border-slate-200 bg-white p-1.5 text-slate-600 disabled:opacity-30"
                                  aria-label="Naikkan urutan"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === pickups.length - 1}
                                  onClick={() => onMovePickup(idx, 1)}
                                  className="pressable rounded-full border border-slate-200 bg-white p-1.5 text-slate-600 disabled:opacity-30"
                                  aria-label="Turunkan urutan"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditStop(stop)}
                              className="pressable flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveStop(stop.id, 'pickup')}
                              className="pressable flex items-center justify-center rounded-full border border-red-200/80 bg-red-50 p-1.5 text-red-600"
                              aria-label="Hapus titik"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Customer House */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 px-1">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <UserCheck className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Rumah Pelanggan (Titik Kasir)
              </h2>
            </div>

            {!customerStop ? (
              <button
                type="button"
                onClick={() => onAddStop('customer')}
                className="pressable flex w-full items-center justify-center gap-2 rounded-3xl border border-amber-200 bg-amber-50/70 py-4 text-xs font-bold text-amber-900"
              >
                <MapPin className="h-4 w-4 text-amber-700" />
                Tentukan Rumah Pelanggan
              </button>
            ) : (
              <div className="card-minimal rounded-3xl border-amber-200/80 p-3.5 animate-fade-slide">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-900 mb-1">
                      Bayar Kasir Di Sini
                    </span>
                    <p className="text-sm font-extrabold text-slate-900 truncate">
                      {customerStop.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{customerStop.address}</p>
                    {customerStop.note && (
                      <p className="mt-1.5 text-xs font-medium text-amber-900 bg-amber-50 rounded-2xl px-3 py-1.5">
                        Note: {customerStop.note}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditStop(customerStop)}
                      className="pressable rounded-full border border-slate-200 p-2 text-slate-700"
                      aria-label="Edit pelanggan"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveStop(customerStop.id, 'customer')}
                      className="pressable rounded-full border border-red-200/80 bg-red-50 p-2 text-red-600"
                      aria-label="Hapus pelanggan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Return Home */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 px-1">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Home className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Lokasi Pulang (Terakhir)
              </h2>
            </div>

            {!homeStop ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onAddStop('home')}
                  className="pressable flex flex-1 items-center justify-center gap-2 rounded-3xl border border-slate-200 bg-white py-3.5 text-xs font-bold text-slate-800 shadow-2xs"
                >
                  <Home className="h-4 w-4 text-emerald-600" />
                  Tentukan Lokasi Pulang
                </button>
                {defaultHomePlace && (
                  <button
                    type="button"
                    onClick={() => onQuickSetHomeFromSaved(defaultHomePlace)}
                    className="pressable rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-xs font-bold text-emerald-800"
                  >
                    Pakai &ldquo;{defaultHomePlace.label}&rdquo;
                  </button>
                )}
              </div>
            ) : (
              <div className="card-minimal rounded-3xl border-emerald-200/80 p-3.5 animate-fade-slide">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-900 mb-1">
                      Rute Pulang Akhir
                    </span>
                    <p className="text-sm font-extrabold text-slate-900 truncate">
                      {homeStop.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{homeStop.address}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditStop(homeStop)}
                      className="pressable rounded-full border border-slate-200 p-2 text-slate-700"
                      aria-label="Edit lokasi pulang"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveStop(homeStop.id, 'home')}
                      className="pressable rounded-full border border-red-200/80 bg-red-50 p-2 text-red-600"
                      aria-label="Hapus lokasi pulang"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Start Navigation Button inside flow above floating dock */}
          {hasAnyStop && (
            <div className="pt-1 animate-fade-slide">
              <button
                type="button"
                onClick={onStartNavigation}
                className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(5,150,105,0.28)]"
              >
                <Navigation className="h-4 w-4" />
                Mulai Navigasi ({orderedStops.length} Titik)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
