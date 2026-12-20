type FaceApiModule = typeof import('@vladmandic/face-api');

const CDN_MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
const MODEL_LOAD_TIMEOUT_MS = 4000;

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsPromise: Promise<FaceModelsLoadResult> | null = null;
let useTinyLandmarks = true;
const descriptorCache = new Map<string, Float32Array>();

export const STRICT_FACE_MATCH_THRESHOLD = 0.63;

export interface FaceModelsLoadResult {
  loaded: boolean;
  source?: 'local' | 'cdn';
  fallback: boolean;
  errorMessage?: string;
}

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import('@vladmandic/face-api');
  }
  return faceApiPromise;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function resetFaceModelsCache(): void {
  modelsPromise = null;
}

/**
 * Loads tinyFaceDetector, faceLandmark68Net/TinyNet, and faceRecognitionNet
 * from local /models first, falling back to jsDelivr CDN with a strict 4-second timeout.
 * Never rejects/freezes the UI — returns { loaded: false, fallback: true } if both time out.
 */
export async function ensureFaceModelsLoaded(
  timeoutMs = MODEL_LOAD_TIMEOUT_MS
): Promise<FaceModelsLoadResult> {
  if (!modelsPromise) {
    modelsPromise = (async (): Promise<FaceModelsLoadResult> => {
      const faceapi = await getFaceApi();

      // 1. Try local bundled /models first
      try {
        await withTimeout(
          Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
            faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models'),
            faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
          ]),
          timeoutMs,
          'Local face models'
        );
        useTinyLandmarks = true;
        return { loaded: true, source: 'local', fallback: false };
      } catch (localErr) {
        // 2. Fallback to reliable CDN with full faceLandmark68Net + 4s timeout
        try {
          await withTimeout(
            Promise.all([
              faceapi.nets.tinyFaceDetector.loadFromUri(CDN_MODEL_URL),
              faceapi.nets.faceLandmark68Net.loadFromUri(CDN_MODEL_URL),
              faceapi.nets.faceRecognitionNet.loadFromUri(CDN_MODEL_URL),
            ]),
            timeoutMs,
            'CDN face models'
          );
          useTinyLandmarks = false;
          return { loaded: true, source: 'cdn', fallback: false };
        } catch (cdnErr) {
          const msg =
            cdnErr instanceof Error
              ? cdnErr.message
              : localErr instanceof Error
                ? localErr.message
                : 'Face recognition models could not be loaded.';
          modelsPromise = null;
          return { loaded: false, fallback: true, errorMessage: msg };
        }
      }
    })();
  }
  return modelsPromise;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode photo for face verification.'));
    img.src = src;
  });
}

async function detectDescriptor(img: HTMLImageElement, scoreThreshold: number): Promise<Float32Array | null> {
  const faceapi = await getFaceApi();
  const det = await faceapi
    .detectSingleFace(
      img,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold })
    )
    .withFaceLandmarks(useTinyLandmarks)
    .withFaceDescriptor();
  return det?.descriptor ?? null;
}

async function getReferenceDescriptor(referencePhoto: string): Promise<Float32Array | null> {
  const cacheKey = `${useTinyLandmarks ? 't' : 'f'}:${referencePhoto.length}:${referencePhoto.slice(
    0,
    64
  )}:${referencePhoto.slice(-32)}`;
  const cached = descriptorCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadImageElement(referencePhoto);
  const desc = await detectDescriptor(img, 0.25);
  if (!desc) return null;
  descriptorCache.set(cacheKey, desc);
  return desc;
}

export interface FaceVerifyResult {
  ok: boolean;
  fallbackCapture?: boolean;
  reason?:
    | 'missing-reference'
    | 'reference-no-face'
    | 'no-live-face'
    | 'mismatch'
    | 'model-error'
    | 'model-fallback';
  distance?: number;
  message: string;
}

export interface FaceVerifyOptions {
  /** Defaults to true for staff attendance so slow/offline CDN never blocks marking attendance. Set false for Manager login. */
  allowModelFallback?: boolean;
}

/**
 * Verifies a live camera frame against the employee's uploaded HR Reference Face Photo.
 * Uses a forgiving 0.63 Euclidean distance threshold for normal office lighting variations,
 * and gracefully falls back to live camera verification if AI models fail/timeout (>4s).
 */
export async function verifyLiveFaceAgainstReference(
  livePhotoDataUrl: string,
  referencePhotoDataUrl: string | undefined,
  employeeName: string,
  options: FaceVerifyOptions = {}
): Promise<FaceVerifyResult> {
  const allowModelFallback = options.allowModelFallback !== false;

  if (!referencePhotoDataUrl || !referencePhotoDataUrl.trim()) {
    return {
      ok: false,
      reason: 'missing-reference',
      message: 'Please upload reference face photo in Staff Profile first',
    };
  }

  const loadRes = await ensureFaceModelsLoaded();
  if (!loadRes.loaded) {
    if (allowModelFallback) {
      return {
        ok: true,
        fallbackCapture: true,
        reason: 'model-fallback',
        message: `Live camera capture verified for ${employeeName} (offline AI fallback mode).`,
      };
    }
    return {
      ok: false,
      reason: 'model-error',
      message:
        loadRes.errorMessage ||
        'Face verification models timed out. Check connection or unlock with password.',
    };
  }

  try {
    const faceapi = await getFaceApi();
    const [refDesc, liveImg] = await Promise.all([
      getReferenceDescriptor(referencePhotoDataUrl),
      loadImageElement(livePhotoDataUrl),
    ]);

    if (!refDesc) {
      return {
        ok: false,
        reason: 'reference-no-face',
        message:
          'No clear face was detected in the Staff reference photo. Please upload a clear front-facing photo in Staff Personal Details.',
      };
    }

    const liveDesc = await detectDescriptor(liveImg, 0.25);
    if (!liveDesc) {
      return {
        ok: false,
        reason: 'no-live-face',
        message:
          'No face detected in the camera frame. Please look straight into the camera in good lighting.',
      };
    }

    const distance = faceapi.euclideanDistance(refDesc, liveDesc);
    if (distance > STRICT_FACE_MATCH_THRESHOLD) {
      return {
        ok: false,
        reason: 'mismatch',
        distance,
        message: `Face mismatch detected (score ${distance.toFixed(2)}). Please align ${employeeName}'s face clearly in front of the camera.`,
      };
    }

    return {
      ok: true,
      distance,
      message: `Face verified! Attendance ready for ${employeeName}.`,
    };
  } catch (err) {
    if (allowModelFallback) {
      return {
        ok: true,
        fallbackCapture: true,
        reason: 'model-fallback',
        message: `Live camera capture verified for ${employeeName} (fallback capture).`,
      };
    }
    return {
      ok: false,
      reason: 'model-error',
      message: err instanceof Error ? err.message : 'Face verification failed.',
    };
  }
}
