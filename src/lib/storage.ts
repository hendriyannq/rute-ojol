import type { RouteStop, SavedPlace, WalletTransaction } from '../types';

const KEYS = {
  SAVED_PLACES: 'ruteojol_saved_places_v1',
  TRANSACTIONS: 'ruteojol_transactions_v1',
  DAILY_TARGET: 'ruteojol_daily_target_v1',
  ACTIVE_DRAFT: 'ruteojol_draft_v1',
};

export interface RouteDraft {
  pickups: RouteStop[];
  customerStop: RouteStop | null;
  homeStop: RouteStop | null;
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export function loadSavedPlaces(): SavedPlace[] {
  return safeRead<SavedPlace[]>(KEYS.SAVED_PLACES, []);
}

export function saveSavedPlaces(places: SavedPlace[]): void {
  safeWrite(KEYS.SAVED_PLACES, places);
}

export function loadTransactions(): WalletTransaction[] {
  return safeRead<WalletTransaction[]>(KEYS.TRANSACTIONS, []);
}

export function saveTransactions(txs: WalletTransaction[]): void {
  safeWrite(KEYS.TRANSACTIONS, txs);
}

export function loadDailyTarget(): number {
  return safeRead<number>(KEYS.DAILY_TARGET, 150000);
}

export function saveDailyTarget(target: number): void {
  safeWrite(KEYS.DAILY_TARGET, target);
}

export function loadRouteDraft(): RouteDraft | null {
  return safeRead<RouteDraft | null>(KEYS.ACTIVE_DRAFT, null);
}

export function saveRouteDraft(draft: RouteDraft): void {
  safeWrite(KEYS.ACTIVE_DRAFT, draft);
}
