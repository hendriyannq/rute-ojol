export interface LatLng {
  lat: number;
  lng: number;
}

export type StopRole = 'pickup' | 'customer' | 'home';

export interface RouteStop {
  id: string;
  role: StopRole;
  name: string;
  address: string;
  coords: LatLng;
  orderItems: string;
  note: string;
  orderTotal: number;
  completed: boolean;
  completedAt?: number;
}

export interface SavedPlace {
  id: string;
  label: string;
  address: string;
  coords: LatLng;
  isDefaultHome?: boolean;
}

export interface OtherFee {
  id: string;
  label: string;
  amount: number;
}

export interface TurnStep {
  id: string;
  instruction: string;
  roadName: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuverType: string;
  maneuverModifier?: string;
  location: LatLng;
}

export interface RouteLeg {
  fromStopId: string;
  toStopId: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface CalculatedRoute {
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  distanceToCustomerMeters: number;
  distanceReturnHomeMeters: number;
  geometry: [number, number][];
  legGeometries: [number, number][][];
  legs: RouteLeg[];
  legSteps: TurnStep[][];
  isEstimatedFallback?: boolean;
}

export interface PickupBreakdownItem {
  stopId: string;
  name: string;
  orderItems: string;
  orderTotal: number;
}

export interface TripReceipt {
  id: string;
  createdAt: number;
  pickupBreakdown: PickupBreakdownItem[];
  subtotalOrders: number;
  ongkir: number;
  otherFees: OtherFee[];
  totalOtherFees: number;
  grandTotal: number;
  paymentMethod: 'exact' | 'change';
  customerPaid: number;
  changeAmount: number;
  totalDistanceKm: number;
  customerName?: string;
}

export type WalletTransactionType = 'ongkir' | 'tips' | 'bensin' | 'pengeluaran';

export interface WalletTransaction {
  id: string;
  type: WalletTransactionType;
  title: string;
  amount: number;
  note?: string;
  createdAt: number;
  tripSummary?: TripReceipt;
}

export interface SearchPlaceResult {
  id: string;
  name: string;
  address: string;
  coords: LatLng;
  source: 'photon' | 'nominatim' | 'parsed' | 'gmaps' | 'map';
  isApproxArea?: boolean;
}

export interface MotorPreset {
  id: string;
  name: string;
  kmPerLiter: number;
  category: string;
}

export interface VehicleSettings {
  motorPresetId: string;
  motorName: string;
  kmPerLiter: number;
  fuelPricePerLiter: number;
  oilIntervalKm: number;
  kmSinceOilChange: number;
  todayDistanceKm: number;
  todayDistanceDate: string;
}
