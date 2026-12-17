import { AppSettings } from '../types';

export const DEFAULT_OFFICE_LOCATION_NAME = 'WORLDBUILDING Office (Ongole, AP)';
export const DEFAULT_OFFICE_LAT = 15.513118;
export const DEFAULT_OFFICE_LNG = 80.03592;
export const DEFAULT_OFFICE_RADIUS_METERS = 100;

export interface CoordinatesResult {
  lat: number;
  lng: number;
  accuracy: number;
}

/**
 * Computes exact surface distance between two WGS-84 GPS coordinates in meters using the Haversine formula.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth mean radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function getCurrentPositionPromise(
  timeoutMs = 12000
): Promise<CoordinatesResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(
        new Error(
          'GPS Geolocation is unavailable in this browser. Open via HTTPS (Vercel) or enable Location.'
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Location permission was denied. Please enable GPS Location access for this site in Chrome/Safari settings.'
            )
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(new Error('GPS signal unavailable. Please move near a window or turn on Location.'));
        } else {
          reject(new Error('GPS location timed out. Please retry in an open area.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 15000,
      }
    );
  });
}

export function isOfficeGeofenceConfigured(settings: AppSettings): boolean {
  return (
    typeof settings.officeLat === 'number' &&
    Number.isFinite(settings.officeLat) &&
    typeof settings.officeLng === 'number' &&
    Number.isFinite(settings.officeLng)
  );
}

export function verifyInsideOfficeRadius(
  lat: number,
  lng: number,
  settings: AppSettings
): {
  allowed: boolean;
  configured: boolean;
  distanceMeters: number;
  radiusMeters: number;
  message: string;
} {
  const radiusMeters =
    typeof settings.officeRadiusMeters === 'number' && settings.officeRadiusMeters > 0
      ? settings.officeRadiusMeters
      : 100;

  if (!isOfficeGeofenceConfigured(settings)) {
    return {
      allowed: true,
      configured: false,
      distanceMeters: 0,
      radiusMeters,
      message: 'Office GPS coordinates not locked yet in Settings — GPS ping recorded.',
    };
  }

  const distanceMeters = calculateHaversineDistanceMeters(
    lat,
    lng,
    settings.officeLat!,
    settings.officeLng!
  );

  if (distanceMeters <= radiusMeters) {
    return {
      allowed: true,
      configured: true,
      distanceMeters,
      radiusMeters,
      message: `Verified Inside Office (${distanceMeters}m from office • Limit ${radiusMeters}m)`,
    };
  }

  return {
    allowed: false,
    configured: true,
    distanceMeters,
    radiusMeters,
    message: `You are outside the office location — currently ${distanceMeters} meters away (Allowed: ${radiusMeters}m). Please reach the office to mark attendance.`,
  };
}
