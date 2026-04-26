/**
 * MarkerFrameProcessor.ts
 * Wires the VisionCamera v4 frame processor to the detection engine.
 *
 * Returns a `useFrameProcessor` hook plus a shared value for the detection result.
 */

import { useFrameProcessor } from 'react-native-vision-camera';
import { useSharedValue } from 'react-native-reanimated';
import { detectMarker, DetectionResult } from './detection/markerDetector';
import { ImageBuffer } from './detection/imageUtils';

export interface FrameResult {
  found: boolean;
  corners?: DetectionResult['corners'];
  croppedGray?: number[]; // Serialised as plain array so it crosses the JSI bridge
  orientation?: DetectionResult['orientation'];
  timestamp: number;
}

const EMPTY_RESULT: FrameResult = { found: false, timestamp: 0 };

/**
 * Hook that returns:
 *  - `frameProcessor` — plug this into <Camera frameProcessor={...} />
 *  - `lastResult`     — Reanimated SharedValue updated every detected frame
 */
export function useMarkerFrameProcessor() {
  const lastResult = useSharedValue<FrameResult>(EMPTY_RESULT);

  const frameProcessor = useFrameProcessor(frame => {
    'worklet';

    // VisionCamera v4 exposes frame as a FrameInternal with toArrayBuffer()
    // Frame format is typically BGRA_8888 or YUV; we request BGRA via camera format.
    // Build our ImageBuffer wrapper:
    const buf: ImageBuffer = {
      // @ts-ignore — VisionCamera v4 frame buffer access
      data: new Uint8Array(frame.toArrayBuffer()),
      width: frame.width,
      height: frame.height,
    };

    const result = detectMarker(buf);

    if (result.found && result.croppedGray) {
      lastResult.value = {
        found: true,
        corners: result.corners,
        // Convert Uint8Array → plain number[] so it can leave the worklet
        croppedGray: Array.from(result.croppedGray),
        orientation: result.orientation,
        timestamp: Date.now(),
      };
    } else {
      lastResult.value = { found: false, timestamp: Date.now() };
    }
  }, []);

  return { frameProcessor, lastResult };
}
