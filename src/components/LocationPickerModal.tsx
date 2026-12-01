import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Crosshair, MapPin, Search, X } from 'lucide-react';
import type { LatLng, RouteStop, SavedPlace, SearchPlaceResult, StopRole } from '../types';
import { parseCoordsFromInput, reverseGeocode, searchPlaces } from '../lib/geo';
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
  pickup: 'Lokasi Belanja / Pesanan',
  customer: 'Rumah Pelanggan (Titik Kasir)',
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
      return;
    }

    const directCoords = parseCoordsFromInput(trimmed);
    if (directCoords) {
      setResults([
        {
          id: 'direct_coords',
          name:
            role === 'customer'
              ? 'Rumah Pelanggan'
              : role === 'home'
                ? 'Rumah'
                : 'Lokasi Link/Koordinat',
          address: `${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`,
          coords: directCoords,
          source: 'parsed',
        },
      ]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      try {
        const list = await searchPlaces(trimmed, driverLocation, controller.signal);
        setResults(list);
      } catch {
        // Ignore aborted requests
      } finally {
        setSearching(false);
      }
    }, 350);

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
    setQuery('');
  };

  const handleSelectSaved = (place: SavedPlace) => {
    setSelectedName(place.label);
    setSelectedAddress(place.address);
    setSelectedCoords(place.coords);
    setResults([]);
  };

  const handleMapPick = async (coords: LatLng) => {
    setSelectedCoords(coords);
    setResolvingPin(true);
    const rev = await reverseGeocode(coords);
    setSelectedName((prev) => prev || rev.name);
    setSelectedAddress(rev.address);
    setResolvingPin(false);
  };

  const canConfirm = Boolean(selectedCoords && (selectedName.trim() || selectedAddress.trim()));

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
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 pt-safe">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {initialStop ? 'Edit Titik' : 'Tambah Titik'}
          </p>
          <h2 className="text-base font-bold text-slate-900">{ROLE_TITLES[role]}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 active:bg-slate-200"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {mapPicking ? (
        <div className="relative flex-1 flex flex-col">
          <MapCanvas
            driverLocation={driverLocation}
            stops={[]}
            route={null}
            pickMode
            pickedCoords={selectedCoords ?? driverLocation}
            onMapPick={handleMapPick}
            className="flex-1"
          />
          <div className="border-t border-slate-200 bg-white p-4 pb-safe space-y-3">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {resolvingPin
                    ? 'Membaca nama jalan...'
                    : selectedName || 'Ketuk peta untuk pilih titik'}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {selectedAddress || 'Geser atau ketuk langsung di lokasi tujuan'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMapPicking(false)}
              disabled={!selectedCoords}
              className="w-full rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-40 active:bg-blue-700"
            >
              Gunakan Titik Peta Ini
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Search Input */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              Cari Alamat / Tempel Link Maps / Koordinat
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Contoh: Bakso Solo Jl. Sudirman / link WA"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!selectedCoords) setSelectedCoords(driverLocation);
                  setMapPicking(true);
                }}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs font-bold text-slate-800 active:bg-slate-100"
              >
                <Crosshair className="h-4 w-4 text-blue-600" />
                Pilih di Peta
              </button>
            </div>

            {searching && (
              <p className="text-xs text-slate-500 px-1">Mencari lokasi...</p>
            )}

            {results.length > 0 && (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                {results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectResult(item)}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left active:bg-slate-50"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                      <p className="text-xs text-slate-500 line-clamp-2">{item.address}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Saved Places Chips */}
          {savedPlaces.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-600">Lokasi Tersimpan</p>
              <div className="flex flex-wrap gap-2">
                {savedPlaces.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectSaved(place)}
                    className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-100"
                  >
                    <Bookmark className="h-3.5 w-3.5 text-emerald-600" />
                    {place.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Location Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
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
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            {selectedCoords ? (
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                <span className="truncate font-medium">
                  Koordinat terkunci: {selectedAddress || `${selectedCoords.lat.toFixed(5)}, ${selectedCoords.lng.toFixed(5)}`}
                </span>
                <Check className="h-4 w-4 shrink-0 text-emerald-700 ml-2" />
              </div>
            ) : (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                Pilih alamat dari pencarian, lokasi tersimpan, atau ketuk tombol <b>Pilih di Peta</b>.
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={saveAsFavorite}
                onChange={(e) => setSaveAsFavorite(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              Simpan lokasi ini ke daftar favorit
            </label>
          </div>

          {/* Order & Note Fields */}
          {role === 'pickup' && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pesanan di Lokasi Ini (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={orderItems}
                  onChange={(e) => setOrderItems(e.target.value)}
                  placeholder="Contoh: 2x Bakso Urat, 1x Es Jeruk"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Catatan / Note (Opsional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Sambal dipisah, jangan pakai seledri"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Total Harga Pesanan (Bisa diisi nanti saat sudah pesan)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={orderTotalInput}
                  onChange={(e) => setOrderTotalInput(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-bold tabular-nums text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                {parseRupiahInput(orderTotalInput) > 0 && (
                  <p className="mt-1 text-xs font-semibold text-emerald-700 tabular-nums">
                    {formatRupiah(parseRupiahInput(orderTotalInput))}
                  </p>
                )}
              </div>
            </div>
          )}

          {role !== 'pickup' && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Catatan Lokasi (Opsional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  role === 'customer'
                    ? 'Contoh: Rumah pagar hitam sebelah mushola'
                    : 'Catatan pulang'
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {!mapPicking && (
        <div className="border-t border-slate-200 bg-white p-4 pb-safe">
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleSubmit}
            className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-40 active:bg-emerald-700"
          >
            Simpan Lokasi Ini
          </button>
        </div>
      )}
    </div>
  );
}
