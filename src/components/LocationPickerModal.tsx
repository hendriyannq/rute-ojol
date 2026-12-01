import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Crosshair,
  Link2,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { LatLng, RouteStop, SavedPlace, SearchPlaceResult, StopRole } from '../types';
import {
  extractGoogleMapsShortUrl,
  parseCoordsFromInput,
  reverseGeocode,
  searchPlaces,
} from '../lib/geo';
import { formatRupiah, parseRupiahInput, uid } from '../lib/format';
import { MapCanvas } from './MapCanvas';

interface LocationPickerModalProps {
  open: boolean;
  role: StopRole;
  initialStop?: RouteStop | null;
  driverLocation: LatLng;
  savedPlaces: SavedPlace[];
  onSavePlaceBookmark: (place: SavedPlace) => void;
  onClose: () => void;
  onConfirm: (stop: RouteStop) => void;
}

const ROLE_TITLES: Record<StopRole, string> = {
  pickup: 'Lokasi Belanja / Ambil',
  customer: 'Rumah Pelanggan (Kasir)',
  home: 'Lokasi Pulang Terakhir',
};

export function LocationPickerModal({
  open,
  role,
  initialStop,
  driverLocation,
  savedPlaces,
  onSavePlaceBookmark,
  onClose,
  onConfirm,
}: LocationPickerModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchPlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [selectedName, setSelectedName] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [selectedCoords, setSelectedCoords] = useState<LatLng | null>(null);

  const [orderItems, setOrderItems] = useState('');
  const [note, setNote] = useState('');
  const [orderTotalInput, setOrderTotalInput] = useState('');
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);

  const [mapPicking, setMapPicking] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setMapPicking(false);
    setResults([]);
    setHasSearched(false);
    setSaveAsFavorite(false);

    if (initialStop) {
      setSelectedName(initialStop.name);
      setSelectedAddress(initialStop.address);
      setSelectedCoords(initialStop.coords);
      setOrderItems(initialStop.orderItems);
      setNote(initialStop.note);
      setOrderTotalInput(initialStop.orderTotal > 0 ? String(initialStop.orderTotal) : '');
      setQuery('');
    } else {
      setSelectedName(role === 'customer' ? 'Rumah Pelanggan' : role === 'home' ? 'Rumah' : '');
      setSelectedAddress('');
      setSelectedCoords(null);
      setOrderItems('');
      setNote('');
      setOrderTotalInput('');
      setQuery('');
    }
  }, [open, initialStop, role]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setHasSearched(false);
      return;
    }

    const directCoords = parseCoordsFromInput(trimmed);
    if (directCoords && !extractGoogleMapsShortUrl(trimmed)) {
      setResults([
        {
          id: 'direct_coords',
          name:
            role === 'customer'
              ? 'Rumah Pelanggan'
              : role === 'home'
                ? 'Rumah'
                : 'Titik Koordinat / Maps',
          address: `${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`,
          coords: directCoords,
          source: 'parsed',
        },
      ]);
      setSearching(false);
      setHasSearched(true);
      return;
    }

    const isGmapsLink =
      Boolean(extractGoogleMapsShortUrl(trimmed)) || trimmed.includes('google.com/maps');

    const timer = setTimeout(
      async () => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setSearching(true);
        try {
          const list = await searchPlaces(trimmed, driverLocation, controller.signal);
          setResults(list);
          setHasSearched(true);

          // Auto-fill seamlessly when user pastes a Google Maps link and it resolves cleanly
          if (isGmapsLink && list.length === 1) {
            const item = list[0];
            setSelectedName((prev) =>
              role === 'pickup' || !prev || prev === 'Rumah Pelanggan' || prev === 'Rumah'
                ? item.name
                : prev
            );
            setSelectedAddress(item.address);
            setSelectedCoords(item.coords);
          }
        } catch {
          // Ignore aborted requests
        } finally {
          setSearching(false);
        }
      },
      isGmapsLink ? 120 : 350
    );

    return () => clearTimeout(timer);
  }, [query, open, driverLocation, role]);

  if (!open) return null;

  const handleSelectResult = (item: SearchPlaceResult) => {
    setSelectedName((prev) =>
      role === 'pickup' || !prev || prev === 'Rumah Pelanggan' || prev === 'Rumah'
        ? item.name
        : prev
    );
    setSelectedAddress(item.address);
    setSelectedCoords(item.coords);
    setResults([]);
    setHasSearched(false);
    setQuery('');
  };

  const handleSelectSaved = (place: SavedPlace) => {
    setSelectedName(place.label);
    setSelectedAddress(place.address);
    setSelectedCoords(place.coords);
    setResults([]);
    setHasSearched(false);
  };

  const handleMapPick = async (coords: LatLng) => {
    setSelectedCoords(coords);
    setResolvingPin(true);
    const rev = await reverseGeocode(coords);
    setSelectedName((prev) => prev || rev.name);
    setSelectedAddress(rev.address);
    setResolvingPin(false);
  };

  const openMapPickerCentered = () => {
    const centerTarget = selectedCoords ?? results[0]?.coords ?? driverLocation;
    setSelectedCoords(centerTarget);
    setMapPicking(true);
  };

  const canConfirm = Boolean(selectedCoords && (selectedName.trim() || selectedAddress.trim()));
  const isPastingShortlink = Boolean(extractGoogleMapsShortUrl(query));

  const handleSubmit = () => {
    if (!selectedCoords) return;
    const cleanName =
      selectedName.trim() ||
      (role === 'customer' ? 'Rumah Pelanggan' : role === 'home' ? 'Rumah' : 'Lokasi Tujuan');
    const cleanAddress =
      selectedAddress.trim() ||
      `${selectedCoords.lat.toFixed(5)}, ${selectedCoords.lng.toFixed(5)}`;

    if (saveAsFavorite) {
      onSavePlaceBookmark({
        id: uid('fav'),
        label: cleanName,
        address: cleanAddress,
        coords: selectedCoords,
        isDefaultHome: role === 'home',
      });
    }

    onConfirm({
      id: initialStop?.id ?? uid('stop'),
      role,
      name: cleanName,
      address: cleanAddress,
      coords: selectedCoords,
      orderItems: orderItems.trim(),
      note: note.trim(),
      orderTotal: parseRupiahInput(orderTotalInput),
      completed: initialStop?.completed ?? false,
      completedAt: initialStop?.completedAt,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f6f7f9] animate-sheet-up">
      {/* Minimalist Header */}
      <div className="flex items-center justify-between border-b border-slate-200/70 bg-white/95 backdrop-blur-md px-4 py-3 pt-safe">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {initialStop ? 'Edit Titik' : 'Tambah Titik'}
          </p>
          <h2 className="text-base font-extrabold tracking-tight text-slate-900">
            {ROLE_TITLES[role]}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"
          aria-label="Tutup"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mapPicking ? (
        <div className="relative flex-1 flex flex-col">
          <MapCanvas
            driverLocation={selectedCoords ?? driverLocation}
            stops={[]}
            route={null}
            pickMode
            pickedCoords={selectedCoords ?? driverLocation}
            onMapPick={handleMapPick}
            className="flex-1"
          />
          <div className="border-t border-slate-200/80 bg-white rounded-t-3xl -mt-4 z-10 p-4 pb-safe shadow-[0_-8px_30px_rgba(15,23,42,0.08)] space-y-3 animate-sheet-up">
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {resolvingPin
                    ? 'Membaca nama jalan...'
                    : selectedName || 'Ketuk peta untuk pilih titik'}
                </p>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {selectedAddress || 'Ketuk langsung di lokasi tujuan pada peta'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMapPicking(false)}
              disabled={!selectedCoords}
              className="pressable w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-40"
            >
              Gunakan Titik Peta Ini
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
          {/* Search Bar Card */}
          <div className="card-minimal rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">
                Cari Alamat atau Tempel Link Maps
              </label>
              <button
                type="button"
                onClick={openMapPickerCentered}
                className="pressable inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Pilih di Peta
              </button>
            </div>

            <div className="relative">
              {isPastingShortlink ? (
                <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
              ) : (
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              )}
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ketik alamat atau paste link maps.app.goo.gl..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-200/80 p-1 text-slate-600"
                  aria-label="Bersihkan pencarian"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {searching && (
              <div className="flex items-center gap-2 rounded-2xl bg-blue-50/80 px-3.5 py-2.5 text-xs font-semibold text-blue-800 animate-fade-slide">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {isPastingShortlink
                  ? 'Membuka link Google Maps & mengambil koordinat...'
                  : 'Mencari alamat yang paling cocok...'}
              </div>
            )}

            {results.length > 0 && (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden animate-fade-slide">
                {results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectResult(item)}
                    className="pressable flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-slate-50"
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                        item.source === 'gmaps'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      {item.source === 'gmaps' ? (
                        <Sparkles className="h-3.5 w-3.5" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                        {item.isApproxArea && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Area Terdekat
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{item.address}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {!searching && hasSearched && results.length === 0 && (
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 space-y-2 animate-fade-slide">
                <p className="text-xs font-medium text-amber-900">
                  Alamat spesifik belum ada di peta publik. Coba ketik nama desa/kecamatan saja, atau langsung tandai di peta.
                </p>
                <button
                  type="button"
                  onClick={openMapPickerCentered}
                  className="pressable inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Tandai Langsung di Peta
                </button>
              </div>
            )}
          </div>

          {/* Saved Places Chips */}
          {savedPlaces.length > 0 && (
            <div className="space-y-2 px-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Lokasi Tersimpan
              </p>
              <div className="flex flex-wrap gap-2">
                {savedPlaces.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectSaved(place)}
                    className="pressable flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs"
                  >
                    <Bookmark className="h-3.5 w-3.5 text-emerald-600" />
                    {place.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Location Card */}
          <div className="card-minimal rounded-3xl p-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Nama Tempat / Label
              </label>
              <input
                type="text"
                value={selectedName}
                onChange={(e) => setSelectedName(e.target.value)}
                placeholder={
                  role === 'customer'
                    ? 'Contoh: Rumah Pak Budi'
                    : role === 'home'
                      ? 'Rumah'
                      : 'Contoh: Warung Ayam Geprek'
                }
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm font-semibold text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            {selectedCoords ? (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50/90 border border-emerald-200/80 px-3.5 py-2.5 text-xs text-emerald-950 animate-fade-slide">
                <div className="min-w-0">
                  <p className="font-bold text-emerald-800">Titik Terkunci</p>
                  <p className="truncate text-emerald-700 mt-0.5">
                    {selectedAddress ||
                      `${selectedCoords.lat.toFixed(5)}, ${selectedCoords.lng.toFixed(5)}`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={openMapPickerCentered}
                    className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200"
                  >
                    Geser Pin
                  </button>
                  <Check className="h-4 w-4 text-emerald-700" />
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-100/80 px-3.5 py-2.5 text-xs text-slate-500">
                Belum ada titik dipilih — cari alamat, tempel link Maps, atau ketuk <b>Pilih di Peta</b>.
              </div>
            )}

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-600 pt-0.5">
              <input
                type="checkbox"
                checked={saveAsFavorite}
                onChange={(e) => setSaveAsFavorite(e.target.checked)}
                className="h-4 w-4 rounded-md border-slate-300 text-emerald-600"
              />
              Simpan ke daftar favorit biar gampang dipakai lagi
            </label>
          </div>

          {/* Order & Note Fields */}
          {role === 'pickup' ? (
            <div className="card-minimal rounded-3xl p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Pesanan di Lokasi Ini
                </label>
                <textarea
                  rows={2}
                  value={orderItems}
                  onChange={(e) => setOrderItems(e.target.value)}
                  placeholder="Contoh: 2x Bakso Urat, 1x Es Jeruk"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Catatan / Note
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Sambal dipisah, tidak pakai seledri"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Total Harga Pesanan (Bisa diisi nanti saat sudah beli)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={orderTotalInput}
                  onChange={(e) => setOrderTotalInput(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-base font-extrabold tabular-nums text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                {parseRupiahInput(orderTotalInput) > 0 && (
                  <p className="mt-1.5 text-xs font-bold text-emerald-700 tabular-nums">
                    {formatRupiah(parseRupiahInput(orderTotalInput))}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="card-minimal rounded-3xl p-4">
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Catatan Lokasi (Opsional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  role === 'customer'
                    ? 'Contoh: Pagar hitam depan mushola'
                    : 'Catatan pulang'
                }
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {!mapPicking && (
        <div className="border-t border-slate-200/70 bg-white/95 backdrop-blur-md p-4 pb-safe">
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleSubmit}
            className="pressable w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-40"
          >
            Simpan Lokasi Ini
          </button>
        </div>
      )}
    </div>
  );
}
