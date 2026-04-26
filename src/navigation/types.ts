/**
 * types.ts
 * Navigation type definitions for the root stack.
 */

import type { CapturedMarker } from '../useMarkerDetection';

export type RootStackParamList = {
  Permission: undefined;
  Camera: undefined;
  Results: { captures: CapturedMarker[] };
};
