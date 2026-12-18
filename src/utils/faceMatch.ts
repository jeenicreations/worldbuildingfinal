type FaceApiModule = typeof import('@vladmandic/face-api');

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsPromise: Promise<void> | null = null;
const descriptorCache = new Map<string, Float32Array>();

export const STRICT_FACE_MATCH_THRESHOLD = 0.56;

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import('@vladmandic/face-api');
  }
  return faceApiPromise;
}

export async function ensureFaceModelsLoaded(): Promise<void> {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      const faceapi = await getFaceApi();
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models'),
        faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
      ]);
    })().catch((err) => {
      modelsPromise = null;
      throw err;
    });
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

async function getReferenceDescriptor(referencePhoto: string): Promise<Float32Array | null> {
  const cacheKey = `${referencePhoto.length}:${referencePhoto.slice(0, 64)}:${referencePhoto.slice(-32)}`;
  const cached = descriptorCache.get(cacheKey);
  if (cached) return cached;

  const faceapi = await getFaceApi();
  const img = await loadImageElement(referencePhoto);
  const det = await faceapi
    .detectSingleFace(
      img,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.28 })
    )
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!det?.descriptor) return null;
  descriptorCache.set(cacheKey, det.descriptor);
  return det.descriptor;
}

export interface FaceVerifyResult {
  ok: boolean;
  reason?: 'missing-reference' | 'reference-no-face' | 'no-live-face' | 'mismatch' | 'model-error';
  distance?: number;
  message: string;
}

/**
 * Strictly verifies that a live camera frame shows a human face matching
 * the employee's uploaded HR Reference Face Photo.
 */
export async function verifyLiveFaceAgainstReference(
  livePhotoDataUrl: string,
  referencePhotoDataUrl: string | undefined,
  employeeName: string
): Promise<FaceVerifyResult> {
  if (!referencePhotoDataUrl || !referencePhotoDataUrl.trim()) {
    return {
      ok: false,
      reason: 'missing-reference',
      message: 'Please upload reference face photo in HR first',
    };
  }

  try {
    await ensureFaceModelsLoaded();
  } catch (err) {
    return {
      ok: false,
      reason: 'model-error',
      message:
        err instanceof Error
          ? `Face verification models failed to load: ${err.message}`
          : 'Face verification models failed to load.',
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
          'No clear face was detected in the HR reference photo. Please upload a clear front-facing photo in Staff Personal Details.',
      };
    }

    const liveDet = await faceapi
      .detectSingleFace(
        liveImg,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.35 })
      )
      .withFaceLandmarks(true)
      .withFaceDescriptor();

    if (!liveDet?.descriptor) {
      return {
        ok: false,
        reason: 'no-live-face',
        message:
          'No face detected in the camera frame. Please look straight into the camera (random objects/walls are blocked).',
      };
    }

    const distance = faceapi.euclideanDistance(refDesc, liveDet.descriptor);
    if (distance > STRICT_FACE_MATCH_THRESHOLD) {
      return {
        ok: false,
        reason: 'mismatch',
        distance,
        message: `Face mismatch detected! Captured face does not match ${employeeName}'s HR reference photo.`,
      };
    }

    return {
      ok: true,
      distance,
      message: `Congratulations! Your attendance is dropped. Thanks, ${employeeName}!`,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'model-error',
      message: err instanceof Error ? err.message : 'Face verification failed.',
    };
  }
}
