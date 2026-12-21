import { AppSettings } from '../types';

export const DEFAULT_OFFICE_LOCATION_NAME = 'Branch 1 — WORLDBUILDING Office (Ongole, AP)';
export const DEFAULT_OFFICE_LAT = 15.513118;
export const DEFAULT_OFFICE_LNG = 80.03592;
export const DEFAULT_OFFICE_RADIUS_METERS = 100;
export const DEFAULT_BRANCH2_NAME = 'Branch 2 — Secondary Office';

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
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      reject(
        new Error(
          'GPS requires a secure HTTPS link. Open the live Vercel HTTPS URL directly in Chrome or Safari.'
        )
      );
      return;
    }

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
              'Location permission is blocked. Tap the Lock / Site Settings icon in your address bar -> Permissions -> Allow Location -> then tap Retry GPS.'
            )
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              'GPS signal unavailable or device Location is OFF. Turn on phone Location Services, move near a window, and tap Retry GPS.'
            )
          );
        } else {
          reject(new Error('GPS lock timed out. Move near a window or open area and tap Retry GPS.'));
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

export function isBranchConfigured(lat?: number | null, lng?: number | null): boolean {
  if (typeof lat !== 'number' || !Number.isFinite(lat)) return false;
  if (typeof lng !== 'number' || !Number.isFinite(lng)) return false;
  // Never treat blank / unset (0, 0) coordinates as an active geofence lock
  if (Math.abs(lat) < 0.000001 && Math.abs(lng) < 0.000001) return false;
  return true;
}

export function isOfficeGeofenceConfigured(settings: AppSettings): boolean {
  return (
    isBranchConfigured(settings.officeLat, settings.officeLng) ||
    isBranchConfigured(settings.branch2Lat, settings.branch2Lng)
  );
}

export function verifyInsideOfficeRadius(
  lat: number,
  lng: number,
  settings: AppSettings,
  accuracyMeters = 0
): {
  allowed: boolean;
  configured: boolean;
  distanceMeters: number;
  radiusMeters: number;
  effectiveRadiusMeters: number;
  gpsBufferMeters: number;
  branchLabel?: string;
  message: string;
} {
  const b1Configured = isBranchConfigured(settings.officeLat, settings.officeLng);
  const b2Configured = isBranchConfigured(settings.branch2Lat, settings.branch2Lng);
  const gpsBufferMeters = Math.min(Math.max(0, Math.round(accuracyMeters || 0)), 150);

  if (!b1Configured && !b2Configured) {
    const r =
      typeof settings.officeRadiusMeters === 'number' && settings.officeRadiusMeters > 0
        ? settings.officeRadiusMeters
        : 100;
    return {
      allowed: true,
      configured: false,
      distanceMeters: 0,
      radiusMeters: r,
      effectiveRadiusMeters: r + gpsBufferMeters,
      gpsBufferMeters,
      message: 'Office GPS coordinates not set yet in Settings — GPS check bypassed.',
    };
  }

  const branches: { name: string; distance: number; radius: number; effectiveRadius: number }[] = [];

  if (b1Configured) {
    const r1 =
      typeof settings.officeRadiusMeters === 'number' && settings.officeRadiusMeters > 0
        ? settings.officeRadiusMeters
        : 100;
    const d1 = calculateHaversineDistanceMeters(lat, lng, settings.officeLat!, settings.officeLng!);
    branches.push({
      name: settings.officeLocationName?.trim() || 'Branch 1 (Primary Office)',
      distance: d1,
      radius: r1,
      effectiveRadius: r1 + gpsBufferMeters,
    });
  }

  if (b2Configured) {
    const r2 =
      typeof settings.branch2RadiusMeters === 'number' && settings.branch2RadiusMeters > 0
        ? settings.branch2RadiusMeters
        : 100;
    const d2 = calculateHaversineDistanceMeters(lat, lng, settings.branch2Lat!, settings.branch2Lng!);
    branches.push({
      name: settings.branch2Name?.trim() || 'Branch 2 (Secondary Office)',
      distance: d2,
      radius: r2,
      effectiveRadius: r2 + gpsBufferMeters,
    });
  }

  // Allow attendance if user is physically inside EITHER Branch 1 OR Branch 2 (with indoor GPS accuracy drift buffer up to 150m)
  const matched = branches
    .filter((b) => b.distance <= b.effectiveRadius)
    .sort((a, b) => a.distance - b.distance)[0];
  if (matched) {
    return {
      allowed: true,
      configured: true,
      distanceMeters: matched.distance,
      radiusMeters: matched.radius,
      effectiveRadiusMeters: matched.effectiveRadius,
      gpsBufferMeters,
      branchLabel: matched.name,
      message: `Verified Inside ${matched.name} (${matched.distance}m from office • Allowed ${matched.radius}m${
        gpsBufferMeters > 0 ? ` + ${gpsBufferMeters}m GPS buffer` : ''
      })`,
    };
  }

  const nearest = [...branches].sort((a, b) => a.distance - b.distance)[0];
  const msg =
    branches.length >= 2
      ? `You are outside both office branch locations — currently ${branches[0].distance}m from ${branches[0].name} & ${branches[1].distance}m from ${branches[1].name} (Limit ${nearest.radius}m + ${gpsBufferMeters}m GPS buffer). Please reach Branch 1 or Branch 2.`
      : `You are outside the office location — currently ${nearest.distance} meters away (Allowed: ${nearest.radius}m${
          gpsBufferMeters > 0 ? ` + ${gpsBufferMeters}m GPS buffer` : ''
        }). Please reach the office to mark attendance.`;

  return {
    allowed: false,
    configured: true,
    distanceMeters: nearest.distance,
    radiusMeters: nearest.radius,
    effectiveRadiusMeters: nearest.effectiveRadius,
    gpsBufferMeters,
    message: msg,
  };
}
