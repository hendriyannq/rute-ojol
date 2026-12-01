import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import type { LatLng } from '../types';

export interface GeoPosition {
  coords: LatLng;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
}

export async function requestLocationPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      const status = await Geolocation.requestPermissions();
      return status.location === 'granted' || status.coarseLocation === 'granted';
    }
    return 'geolocation' in navigator;
  } catch {
    return false;
  }
}

export async function getCurrentPositionSafe(): Promise<GeoPosition | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      await requestLocationPermission();
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
      });
      return {
        coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        heading: pos.coords.heading ?? null,
        speed: pos.coords.speed ?? null,
        accuracy: pos.coords.accuracy ?? null,
      };
    }

    if (!('geolocation' in navigator)) return null;
    return await new Promise<GeoPosition | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            heading: pos.coords.heading,
            speed: pos.coords.speed,
            accuracy: pos.coords.accuracy,
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 15000 }
      );
    });
  } catch {
    return null;
  }
}

export async function watchPositionSafe(
  onUpdate: (pos: GeoPosition) => void,
  onError?: (err: string) => void
): Promise<string | number | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      await requestLocationPermission();
      return await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 },
        (pos, err) => {
          if (err) {
            onError?.(err.message ?? 'Gagal membaca GPS');
            return;
          }
          if (pos) {
            onUpdate({
              coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
              heading: pos.coords.heading ?? null,
              speed: pos.coords.speed ?? null,
              accuracy: pos.coords.accuracy ?? null,
            });
          }
        }
      );
    }

    if (!('geolocation' in navigator)) return null;
    return navigator.geolocation.watchPosition(
      (pos) => {
        onUpdate({
          coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => onError?.(err.message),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
    );
  } catch {
    return null;
  }
}

export async function clearWatchSafe(watchId: string | number | null): Promise<void> {
  if (watchId === null) return;
  try {
    if (Capacitor.isNativePlatform() && typeof watchId === 'string') {
      await Geolocation.clearWatch({ id: watchId });
    } else if (typeof watchId === 'number' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchId);
    }
  } catch {
    // Ignore cleanup errors
  }
}
