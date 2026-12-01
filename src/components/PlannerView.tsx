import { useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  ChevronUp,
  Edit3,
  Home,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Plus,
  Route,
  ShoppingBag,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { CalculatedRoute, LatLng, RouteStop, SavedPlace } from '../types';
import { formatDistance, formatDuration, formatRupiah } from '../lib/format';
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

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* Top GPS & Header Bar */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 pt-safe">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Route className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 leading-tight">RuteOjol</h1>
            <p className="text-[11px] font-medium text-slate-500 truncate">
              {gpsLocked ? 'GPS aktif & siap jalan' : 'GPS belum terkunci — ketuk Perbarui'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {hasAnyStop && (
            <button
              type="button"
              onClick={onClearTrip}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-100"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onRefreshGps}
            disabled={refreshingGps}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold active:scale-[0.98] ${
              gpsLocked
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-300 bg-amber-50 text-amber-800'
            }`}
          >
            <LocateFixed className={`h-3.5 w-3.5 ${refreshingGps ? 'animate-spin' : ''}`} />
            {refreshingGps ? 'Mencari...' : 'GPS Saya'}
          </button>
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Map Preview Card */}
        <div className="relative border-b border-slate-200 bg-slate-200">
          <div className={`w-full transition-all duration-200 ${mapExpanded ? 'h-80' : 'h-44'}`}>
            <MapCanvas
              driverLocation={driverLocation}
              stops={orderedStops}
              route={route}
            />
          </div>
          <button
            type="button"
            onClick={() => setMapExpanded((v) => !v)}
            className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-sm active:bg-slate-100"
          >
            {mapExpanded ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" /> Perkecil Peta
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" /> Perbesar Peta
              </>
            )}
          </button>
        </div>

        <div className="p-4 space-y-5 pb-8">
          {/* Route Stats Banner */}
          {hasAnyStop && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Total Jarak & Estimasi
                  </p>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                      {calculatingRoute ? '...' : route ? formatDistance(route.totalDistanceMeters) : '-'}
                    </span>
                    <span className="text-sm font-semibold text-blue-700 tabular-nums">
                      {calculatingRoute ? '' : route ? `• ${formatDuration(route.totalDurationSeconds)}` : ''}
                    </span>
                  </div>
                </div>

                {pickups.length >= 2 && (
                  <button
                    type="button"
                    onClick={onOptimizeOrder}
                    disabled={optimizing || calculatingRoute}
                    className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs disabled:opacity-50 active:bg-blue-700"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                    {optimizing ? 'Mengurutkan...' : 'Urutkan Terdekat'}
                  </button>
                )}
              </div>

              {route && (route.distanceReturnHomeMeters > 0 || totalEstimatedOrders > 0) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600 tabular-nums">
                  {customerStop && (
                    <span>
                      Ke Pelanggan: <b className="text-slate-900">{formatDistance(route.distanceToCustomerMeters)}</b>
                    </span>
                  )}
                  {homeStop && route.distanceReturnHomeMeters > 0 && (
                    <span>
                      Pulang: <b className="text-slate-900">{formatDistance(route.distanceReturnHomeMeters)}</b>
                    </span>
                  )}
                  {totalEstimatedOrders > 0 && (
                    <span>
                      Pesanan tercatat: <b className="text-emerald-700">{formatRupiah(totalEstimatedOrders)}</b>
                    </span>
                  )}
                </div>
              )}

              {route?.isEstimatedFallback && (
                <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 border border-amber-200">
                  Sedang memakai estimasi jarak garis jalan (server rute publik lambat/offline).
                </p>
              )}
            </div>
          )}

          {/* Section 1: Pickups */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  1. Lokasi Belanja / Ambil ({pickups.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onAddStop('pickup')}
                className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white active:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Lokasi
              </button>
            </div>

            {pickups.length === 0 ? (
              <button
                type="button"
                onClick={() => onAddStop('pickup')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white py-5 text-sm font-semibold text-slate-500 active:bg-slate-50"
              >
                <Plus className="h-4 w-4 text-blue-600" />
                Masukkan lokasi belanja / warung pertama
              </button>
            ) : (
              <div className="space-y-2.5">
                {pickups.map((stop, idx) => (
                  <div
                    key={stop.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white mt-0.5">
                        {idx + 1}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{stop.name}</p>
                            <p className="text-xs text-slate-500 truncate">{stop.address}</p>
                          </div>
                          {stop.orderTotal > 0 && (
                            <span className="shrink-0 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-bold text-emerald-800 tabular-nums">
                              {formatRupiah(stop.orderTotal)}
                            </span>
                          )}
                        </div>

                        {stop.orderItems && (
                          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 text-xs text-slate-800">
                            <span className="font-semibold text-slate-500">Pesanan: </span>
                            {stop.orderItems}
                          </div>
                        )}
                        {stop.note && (
                          <p className="text-xs text-amber-800 bg-amber-50 rounded-md px-2 py-1 border border-amber-200/70">
                            Note: {stop.note}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1.5">
                          <div className="flex items-center gap-1">
                            {pickups.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => onMovePickup(idx, -1)}
                                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 disabled:opacity-30 active:bg-slate-100"
                                  aria-label="Naikkan urutan"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === pickups.length - 1}
                                  onClick={() => onMovePickup(idx, 1)}
                                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 disabled:opacity-30 active:bg-slate-100"
                                  aria-label="Turunkan urutan"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onEditStop(stop)}
                              className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 active:bg-slate-100"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveStop(stop.id, 'pickup')}
                              className="flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 active:bg-red-100"
                            >
                              <Trash2 className="h-3 w-3" />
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
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-amber-600" />
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                2. Rumah Pelanggan (Titik Kasir)
              </h2>
            </div>

            {!customerStop ? (
              <button
                type="button"
                onClick={() => onAddStop('customer')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50/70 py-3.5 text-sm font-bold text-amber-900 active:bg-amber-100"
              >
                <MapPin className="h-4 w-4 text-amber-700" />
                Tentukan Rumah Pelanggan
              </button>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-white p-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900 mb-1">
                      Bayar Kasir Di Sini
                    </span>
                    <p className="text-sm font-bold text-slate-900 truncate">{customerStop.name}</p>
                    <p className="text-xs text-slate-500 truncate">{customerStop.address}</p>
                    {customerStop.note && (
                      <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 rounded-md px-2 py-1 border border-amber-200/70">
                        Note: {customerStop.note}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditStop(customerStop)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-700 active:bg-slate-100"
                      aria-label="Edit pelanggan"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveStop(customerStop.id, 'customer')}
                      className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 active:bg-red-100"
                      aria-label="Hapus pelanggan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Return Home */}
          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <Home className="h-4 w-4 text-emerald-600" />
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                3. Lokasi Pulang (Titik Terakhir)
              </h2>
            </div>

            {!homeStop ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onAddStop('home')}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-3.5 text-sm font-bold text-slate-800 active:bg-slate-100"
                >
                  <Home className="h-4 w-4 text-emerald-600" />
                  Tentukan Lokasi Pulang
                </button>
                {defaultHomePlace && (
                  <button
                    type="button"
                    onClick={() => onQuickSetHomeFromSaved(defaultHomePlace)}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3.5 text-xs font-bold text-emerald-800 active:bg-emerald-100"
                  >
                    Pakai &ldquo;{defaultHomePlace.label}&rdquo;
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-900 mb-1">
                      Rute Pulang Akhir
                    </span>
                    <p className="text-sm font-bold text-slate-900 truncate">{homeStop.name}</p>
                    <p className="text-xs text-slate-500 truncate">{homeStop.address}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditStop(homeStop)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-700 active:bg-slate-100"
                      aria-label="Edit lokasi pulang"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveStop(homeStop.id, 'home')}
                      className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 active:bg-red-100"
                      aria-label="Hapus lokasi pulang"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Bottom Start Navigation Bar */}
      {hasAnyStop && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(15,23,42,0.05)]">
          <button
            type="button"
            onClick={onStartNavigation}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow-sm active:bg-emerald-700"
          >
            <Navigation className="h-5 w-5" />
            Mulai Navigasi ({orderedStops.length} Titik)
          </button>
        </div>
      )}
    </div>
  );
}
