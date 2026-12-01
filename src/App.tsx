import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigation, Wallet } from 'lucide-react';
import type {
  CalculatedRoute,
  LatLng,
  RouteStop,
  SavedPlace,
  StopRole,
  TripReceipt,
  WalletTransaction,
} from './types';
import { clearWatchSafe, getCurrentPositionSafe, watchPositionSafe } from './lib/geolocation';
import { calculateFullRoute, optimizeStopsOrder } from './lib/routing';
import {
  loadDailyTarget,
  loadRouteDraft,
  loadSavedPlaces,
  loadTransactions,
  saveDailyTarget,
  saveRouteDraft,
  saveSavedPlaces,
  saveTransactions,
} from './lib/storage';
import { uid } from './lib/format';
import { PlannerView } from './components/PlannerView';
import { LocationPickerModal } from './components/LocationPickerModal';
import { NavigationView } from './components/NavigationView';
import { CashierCheckoutModal } from './components/CashierCheckoutModal';
import { WalletView } from './components/WalletView';

const DEFAULT_FALLBACK_COORDS: LatLng = { lat: -6.175392, lng: 106.827153 };

export function App() {
  const [activeTab, setActiveTab] = useState<'planner' | 'wallet'>('planner');

  // GPS state
  const [driverLocation, setDriverLocation] = useState<LatLng>(DEFAULT_FALLBACK_COORDS);
  const [driverHeading, setDriverHeading] = useState<number | null>(null);
  const [gpsLocked, setGpsLocked] = useState(false);
  const [refreshingGps, setRefreshingGps] = useState(false);

  // Route draft state
  const initialDraft = useMemo(() => loadRouteDraft(), []);
  const [pickups, setPickups] = useState<RouteStop[]>(initialDraft?.pickups ?? []);
  const [customerStop, setCustomerStop] = useState<RouteStop | null>(
    initialDraft?.customerStop ?? null
  );
  const [homeStop, setHomeStop] = useState<RouteStop | null>(initialDraft?.homeStop ?? null);

  // Calculated route
  const [route, setRoute] = useState<CalculatedRoute | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [optimizing, setOptimizing] = useState(false);

  // Navigation mode
  const [navActive, setNavActive] = useState(false);
  const [activeLegIndex, setActiveLegIndex] = useState(0);
  const [rerouting, setRerouting] = useState(false);
  const [cashierOpen, setCashierOpen] = useState(false);

  // Picker modal
  const [pickerState, setPickerState] = useState<{
    open: boolean;
    role: StopRole;
    editingStop: RouteStop | null;
  }>({ open: false, role: 'pickup', editingStop: null });

  // Persistence: Saved places & Wallet
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => loadSavedPlaces());
  const [transactions, setTransactions] = useState<WalletTransaction[]>(() => loadTransactions());
  const [dailyTarget, setDailyTarget] = useState<number>(() => loadDailyTarget());

  // Toast message
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const orderedStops = useMemo(() => {
    const list: RouteStop[] = [...pickups];
    if (customerStop) list.push(customerStop);
    if (homeStop) list.push(homeStop);
    return list;
  }, [pickups, customerStop, homeStop]);

  // Persist route draft
  useEffect(() => {
    saveRouteDraft({ pickups, customerStop, homeStop });
  }, [pickups, customerStop, homeStop]);

  // Persist wallet & saved places
  useEffect(() => {
    saveSavedPlaces(savedPlaces);
  }, [savedPlaces]);

  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  useEffect(() => {
    saveDailyTarget(dailyTarget);
  }, [dailyTarget]);

  // Initial GPS fetch
  const refreshGps = useCallback(async () => {
    setRefreshingGps(true);
    const pos = await getCurrentPositionSafe();
    setRefreshingGps(false);
    if (pos) {
      setDriverLocation(pos.coords);
      setDriverHeading(pos.heading);
      setGpsLocked(true);
    } else {
      showToast('GPS belum aktif. Pastikan izin lokasi HP dinyalakan.');
    }
  }, [showToast]);

  useEffect(() => {
    refreshGps();
  }, [refreshGps]);

  // Watch GPS continuously while in navigation mode
  useEffect(() => {
    if (!navActive) return;
    let watchId: string | number | null = null;
    let active = true;

    watchPositionSafe((pos) => {
      if (!active) return;
      setDriverLocation(pos.coords);
      if (pos.heading !== null && !Number.isNaN(pos.heading)) {
        setDriverHeading(pos.heading);
      }
      setGpsLocked(true);
    }).then((id) => {
      watchId = id;
    });

    return () => {
      active = false;
      clearWatchSafe(watchId);
    };
  }, [navActive]);

  // Recalculate route in Planner whenever stops change (when not navigating)
  useEffect(() => {
    if (navActive) return;
    if (orderedStops.length === 0) {
      setRoute(null);
      return;
    }

    let cancelled = false;
    setCalculatingRoute(true);
    calculateFullRoute(driverLocation, orderedStops).then((res) => {
      if (!cancelled) {
        setRoute(res);
        setCalculatingRoute(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [orderedStops, driverLocation.lat, driverLocation.lng, navActive]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSavePlaceBookmark = (place: SavedPlace) => {
    setSavedPlaces((prev) => {
      const cleaned = place.isDefaultHome
        ? prev.map((p) => ({ ...p, isDefaultHome: false }))
        : prev;
      return [place, ...cleaned.filter((p) => p.label.toLowerCase() !== place.label.toLowerCase())];
    });
  };

  const handleConfirmStop = (stop: RouteStop) => {
    const isEditing = Boolean(pickerState.editingStop);
    if (stop.role === 'pickup') {
      setPickups((prev) =>
        isEditing ? prev.map((s) => (s.id === stop.id ? stop : s)) : [...prev, stop]
      );
    } else if (stop.role === 'customer') {
      setCustomerStop(stop);
    } else {
      setHomeStop(stop);
    }
    setPickerState((p) => ({ ...p, open: false, editingStop: null }));
  };

  const handleRemoveStop = (stopId: string, role: StopRole) => {
    if (role === 'pickup') {
      setPickups((prev) => prev.filter((s) => s.id !== stopId));
    } else if (role === 'customer') {
      setCustomerStop(null);
    } else {
      setHomeStop(null);
    }
  };

  const handleMovePickup = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= pickups.length) return;
    setPickups((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleQuickSetHomeFromSaved = (place: SavedPlace) => {
    setHomeStop({
      id: uid('stop'),
      role: 'home',
      name: place.label,
      address: place.address,
      coords: place.coords,
      orderItems: '',
      note: '',
      orderTotal: 0,
      completed: false,
    });
  };

  const handleOptimizeOrder = async () => {
    if (pickups.length < 2) return;
    setOptimizing(true);
    try {
      const sorted = await optimizeStopsOrder(driverLocation, pickups, customerStop, homeStop);
      setPickups(sorted);
      showToast('Urutan rute terdekat berhasil diatur!');
    } finally {
      setOptimizing(false);
    }
  };

  const handleStartNavigation = async () => {
    if (orderedStops.length === 0) return;
    // Reset completion state when starting fresh
    const resetPickups = pickups.map((p) => ({ ...p, completed: false, completedAt: undefined }));
    const resetCustomer = customerStop
      ? { ...customerStop, completed: false, completedAt: undefined }
      : null;
    const resetHome = homeStop
      ? { ...homeStop, completed: false, completedAt: undefined }
      : null;

    setPickups(resetPickups);
    setCustomerStop(resetCustomer);
    setHomeStop(resetHome);

    const freshList: RouteStop[] = [
      ...resetPickups,
      ...(resetCustomer ? [resetCustomer] : []),
      ...(resetHome ? [resetHome] : []),
    ];

    setActiveLegIndex(0);
    setNavActive(true);
    setRerouting(true);
    const freshRoute = await calculateFullRoute(driverLocation, freshList);
    setRoute(freshRoute);
    setRerouting(false);
  };

  const recalculateNavFromCurrentStop = useCallback(
    async (stopsList: RouteStop[], fromIdx: number) => {
      if (fromIdx >= stopsList.length) return;
      setRerouting(true);
      const remaining = stopsList.slice(fromIdx);
      const subRoute = await calculateFullRoute(driverLocation, remaining);

      // Stitch dummy empty legs before fromIdx so activeLegIndex remains aligned with stopsList
      const paddedRoute: CalculatedRoute = {
        ...subRoute,
        legGeometries: [
          ...Array.from({ length: fromIdx }, () => [] as [number, number][]),
          ...subRoute.legGeometries,
        ],
        legs: [
          ...Array.from({ length: fromIdx }, (_, i) => ({
            fromStopId: i === 0 ? 'start' : stopsList[i - 1].id,
            toStopId: stopsList[i].id,
            distanceMeters: 0,
            durationSeconds: 0,
          })),
          ...subRoute.legs,
        ],
        legSteps: [...Array.from({ length: fromIdx }, () => []), ...subRoute.legSteps],
      };

      setRoute(paddedRoute);
      setRerouting(false);
    },
    [driverLocation]
  );

  const handleRequestReroute = useCallback(() => {
    recalculateNavFromCurrentStop(orderedStops, activeLegIndex);
  }, [recalculateNavFromCurrentStop, orderedStops, activeLegIndex]);

  const handleCompletePickupStop = async (
    stopId: string,
    updates: { orderTotal: number; orderItems: string; note: string }
  ) => {
    const updatedPickups = pickups.map((p) =>
      p.id === stopId
        ? {
            ...p,
            orderTotal: updates.orderTotal,
            orderItems: updates.orderItems,
            note: updates.note,
            completed: true,
            completedAt: Date.now(),
          }
        : p
    );
    setPickups(updatedPickups);

    const nextStops: RouteStop[] = [
      ...updatedPickups,
      ...(customerStop ? [customerStop] : []),
      ...(homeStop ? [homeStop] : []),
    ];

    const nextIndex = activeLegIndex + 1;
    if (nextIndex < nextStops.length) {
      setActiveLegIndex(nextIndex);
      await recalculateNavFromCurrentStop(nextStops, nextIndex);
    } else {
      setCashierOpen(true);
    }
  };

  const handleUpdatePickupTotalInCashier = (stopId: string, newTotal: number) => {
    setPickups((prev) =>
      prev.map((p) => (p.id === stopId ? { ...p, orderTotal: newTotal } : p))
    );
  };

  const handleCompleteCashier = async (receipt: TripReceipt) => {
    const tx: WalletTransaction = {
      id: uid('tx'),
      type: 'ongkir',
      title: customerStop ? `Antar ke ${customerStop.name}` : 'Orderan Selesai',
      amount: receipt.ongkir,
      note:
        receipt.pickupBreakdown.length > 0
          ? `${receipt.pickupBreakdown.length} lokasi • Total tagihan ${receipt.grandTotal.toLocaleString('id-ID')}`
          : undefined,
      createdAt: Date.now(),
      tripSummary: receipt,
    };

    setTransactions((prev) => [tx, ...prev]);
    setCashierOpen(false);

    if (customerStop) {
      setCustomerStop({ ...customerStop, completed: true, completedAt: Date.now() });
    }

    if (homeStop) {
      const updatedStops: RouteStop[] = [
        ...pickups,
        ...(customerStop ? [{ ...customerStop, completed: true }] : []),
        homeStop,
      ];
      const homeIdx = updatedStops.length - 1;
      setActiveLegIndex(homeIdx);
      showToast('Ongkir dicatat ke Dompet! Sekarang arah pulang.');
      await recalculateNavFromCurrentStop(updatedStops, homeIdx);
    } else {
      setNavActive(false);
      setPickups([]);
      setCustomerStop(null);
      setRoute(null);
      setActiveTab('wallet');
      showToast('Orderan selesai & ongkir masuk ke Dompet!');
    }
  };

  const handleFinishHomeTrip = () => {
    setNavActive(false);
    setPickups([]);
    setCustomerStop(null);
    setHomeStop(null);
    setRoute(null);
    setActiveTab('wallet');
    showToast('Sudah sampai rumah! Semua penghasilan tersimpan.');
  };

  const handleClearTrip = () => {
    setPickups([]);
    setCustomerStop(null);
    setHomeStop(null);
    setRoute(null);
    showToast('Daftar rute dikosongkan.');
  };

  const totalDistanceKm = route ? route.totalDistanceMeters / 1000 : 0;

  return (
    <div className="flex h-full w-full flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {navActive ? (
          <NavigationView
            driverLocation={driverLocation}
            driverHeading={driverHeading}
            stops={orderedStops}
            route={route}
            activeLegIndex={activeLegIndex}
            rerouting={rerouting}
            onRequestReroute={handleRequestReroute}
            onCompletePickupStop={handleCompletePickupStop}
            onOpenCashier={() => setCashierOpen(true)}
            onFinishHomeTrip={handleFinishHomeTrip}
            onExitNavigation={() => setNavActive(false)}
          />
        ) : activeTab === 'planner' ? (
          <PlannerView
            driverLocation={driverLocation}
            gpsLocked={gpsLocked}
            refreshingGps={refreshingGps}
            onRefreshGps={refreshGps}
            pickups={pickups}
            customerStop={customerStop}
            homeStop={homeStop}
            orderedStops={orderedStops}
            route={route}
            calculatingRoute={calculatingRoute}
            optimizing={optimizing}
            savedPlaces={savedPlaces}
            onAddStop={(role) => setPickerState({ open: true, role, editingStop: null })}
            onEditStop={(stop) =>
              setPickerState({ open: true, role: stop.role, editingStop: stop })
            }
            onRemoveStop={handleRemoveStop}
            onMovePickup={handleMovePickup}
            onQuickSetHomeFromSaved={handleQuickSetHomeFromSaved}
            onOptimizeOrder={handleOptimizeOrder}
            onStartNavigation={handleStartNavigation}
            onClearTrip={handleClearTrip}
          />
        ) : (
          <WalletView
            transactions={transactions}
            dailyTarget={dailyTarget}
            onUpdateDailyTarget={setDailyTarget}
            onAddTransaction={(tx) => setTransactions((prev) => [tx, ...prev])}
            onDeleteTransaction={(id) =>
              setTransactions((prev) => prev.filter((t) => t.id !== id))
            }
          />
        )}
      </div>

      {/* Bottom Tab Navigation (hidden during active turn-by-turn navigation) */}
      {!navActive && (
        <nav className="grid grid-cols-2 border-t border-slate-200 bg-white pb-safe">
          <button
            type="button"
            onClick={() => setActiveTab('planner')}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-bold transition ${
              activeTab === 'planner' ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            <Navigation className="h-5 w-5" />
            Rute & Navigasi
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wallet')}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-bold transition ${
              activeTab === 'wallet' ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            <Wallet className="h-5 w-5" />
            Dompet & Bensin
          </button>
        </nav>
      )}

      {/* Location Picker Modal */}
      <LocationPickerModal
        open={pickerState.open}
        role={pickerState.role}
        initialStop={pickerState.editingStop}
        driverLocation={driverLocation}
        savedPlaces={savedPlaces}
        onSavePlaceBookmark={handleSavePlaceBookmark}
        onClose={() => setPickerState((p) => ({ ...p, open: false, editingStop: null }))}
        onConfirm={handleConfirmStop}
      />

      {/* Cashier Checkout Modal */}
      <CashierCheckoutModal
        open={cashierOpen}
        pickups={pickups}
        customerStop={customerStop}
        hasHomeStop={Boolean(homeStop)}
        totalDistanceKm={totalDistanceKm}
        onUpdatePickupTotal={handleUpdatePickupTotalInCashier}
        onClose={() => setCashierOpen(false)}
        onComplete={handleCompleteCashier}
      />

      {/* Floating Toast */}
      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
