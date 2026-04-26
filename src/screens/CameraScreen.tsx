/**
 * CameraScreen.tsx
 * Full-screen live camera feed with real-time marker detection overlay.
 *
 * Layout:
 *  - VisionCamera taking the full screen
 *  - Semi-transparent reticle guide (square target box)
 *  - Animated green border when marker detected
 *  - "X / 20" counter badge at the top
 *  - Auto-navigates to Results when 20 captures done
 */

import React, {
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  StatusBar,
  TouchableOpacity,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
} from 'react-native-vision-camera';
import Animated, {
  useAnimatedStyle,
  withTiming,
  useSharedValue,
} from 'react-native-reanimated';
import { useMarkerFrameProcessor } from '../MarkerFrameProcessor';
import { useMarkerDetection, MAX_CAPTURES } from '../useMarkerDetection';
import { Colors, Spacing, Radius, Typography } from '../theme';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

const { width: SCREEN_W } = Dimensions.get('window');
const RETICLE_SIZE = SCREEN_W * 0.72;

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Camera'>;
};

export function CameraScreen({ navigation }: Props) {
  const device = useCameraDevice('back');
  const format = useCameraFormat(device, [
    { videoResolution: { width: 1920, height: 1080 } },
    { fps: 30 },
  ]);

  const { frameProcessor, lastResult } = useMarkerFrameProcessor();
  const { captures, isDone, addCapture, count } = useMarkerDetection();

  // Animated border opacity/scale for detection highlight
  const detectedOpacity = useSharedValue(0);
  const lastTimestamp = useRef(0);

  // Poll lastResult (shared value) on JS thread via a scheduled effect
  useEffect(() => {
    const interval = setInterval(() => {
      const result = lastResult.value;
      if (!result.found) {
        detectedOpacity.value = withTiming(0, { duration: 200 });
        return;
      }
      detectedOpacity.value = withTiming(1, { duration: 80 });

      // Capture if new frame (timestamp different) and we have pixel data
      if (
        result.timestamp !== lastTimestamp.current &&
        result.croppedGray &&
        result.croppedGray.length === 300 * 300
      ) {
        lastTimestamp.current = result.timestamp;
        addCapture(new Uint8Array(result.croppedGray));
      }
    }, 100); // Check 10× per second

    return () => clearInterval(interval);
  }, [addCapture, detectedOpacity, lastResult]);

  // Navigate to results when done
  useEffect(() => {
    if (isDone) {
      navigation.replace('Results', { captures });
    }
  }, [isDone, captures, navigation]);

  const reticleAnimStyle = useAnimatedStyle(() => ({
    borderColor:
      detectedOpacity.value > 0.5 ? Colors.success : Colors.accent,
    opacity: 0.9,
    shadowOpacity: detectedOpacity.value * 0.8,
  }));

  const detectedBadgeStyle = useAnimatedStyle(() => ({
    opacity: detectedOpacity.value,
    transform: [{ scale: 1 + detectedOpacity.value * 0.04 }],
  }));

  if (!device) {
    return (
      <View style={styles.noCamera}>
        <Text style={styles.noCameraText}>No camera device found</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        format={format}
        isActive={true}
        frameProcessor={frameProcessor}
        pixelFormat="bgra-8888"
        enableZoomGesture
      />

      {/* Dark vignette overlay to focus attention on the reticle */}
      <View style={styles.vignette} pointerEvents="none" />

      {/* Header bar */}
      <View style={styles.header}>
        <View style={styles.counterWrap}>
          <Text style={styles.counterLabel}>CAPTURED</Text>
          <Text style={styles.counterValue}>
            {count}
            <Text style={styles.counterTotal}>/{MAX_CAPTURES}</Text>
          </Text>
        </View>

        <Animated.View style={[styles.detectedBadge, detectedBadgeStyle]}>
          <View style={styles.detectedDot} />
          <Text style={styles.detectedText}>MARKER DETECTED</Text>
        </Animated.View>
      </View>

      {/* Reticle */}
      <View style={styles.reticleWrap} pointerEvents="none">
        <Animated.View style={[styles.reticle, reticleAnimStyle]}>
          {/* Corner decorations */}
          <View style={[styles.corner, styles.cornerTL]} />
          <View style={[styles.corner, styles.cornerTR]} />
          <View style={[styles.corner, styles.cornerBL]} />
          <View style={[styles.corner, styles.cornerBR]} />
        </Animated.View>

        <Text style={styles.reticleHint}>
          Point at the Marker 1 square
        </Text>
      </View>

      {/* Progress bar at bottom */}
      <View style={styles.footer}>
        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              { width: `${(count / MAX_CAPTURES) * 100}%` },
            ]}
          />
        </View>
        <Text style={styles.progressText}>
          {MAX_CAPTURES - count} more capture{MAX_CAPTURES - count !== 1 ? 's' : ''} needed
        </Text>
      </View>
    </View>
  );
}

const CORNER_SIZE = 22;
const CORNER_THICKNESS = 3;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  noCamera: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noCameraText: { color: Colors.textSecondary, fontSize: Typography.bodySize },

  vignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    // Simulate vignette with shadow rings — we just darken edges via a gradient-ish border trick
    borderWidth: 80,
    borderColor: 'rgba(0,0,0,0.45)',
  },

  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 52,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  counterWrap: {
    backgroundColor: Colors.overlayDark,
    borderRadius: Radius.md,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  counterLabel: {
    fontSize: 9,
    fontFamily: Typography.monoFamily,
    color: Colors.textMuted,
    letterSpacing: 2,
  },
  counterValue: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 32,
  },
  counterTotal: {
    fontSize: 14,
    fontWeight: '400',
    color: Colors.textSecondary,
  },
  detectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.overlayDark,
    borderRadius: Radius.full,
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.success,
    gap: 6,
  },
  detectedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  detectedText: {
    fontSize: 11,
    fontFamily: Typography.monoFamily,
    color: Colors.success,
    letterSpacing: 1.5,
    fontWeight: '700',
  },

  reticleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: RETICLE_SIZE,
    height: RETICLE_SIZE,
    borderWidth: 2,
    borderColor: Colors.accent,
    borderRadius: Radius.md,
    shadowColor: Colors.accent,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
  },
  cornerTL: {
    top: -CORNER_THICKNESS,
    left: -CORNER_THICKNESS,
    borderTopWidth: CORNER_THICKNESS * 2,
    borderLeftWidth: CORNER_THICKNESS * 2,
    borderColor: Colors.accent,
  },
  cornerTR: {
    top: -CORNER_THICKNESS,
    right: -CORNER_THICKNESS,
    borderTopWidth: CORNER_THICKNESS * 2,
    borderRightWidth: CORNER_THICKNESS * 2,
    borderColor: Colors.accent,
  },
  cornerBL: {
    bottom: -CORNER_THICKNESS,
    left: -CORNER_THICKNESS,
    borderBottomWidth: CORNER_THICKNESS * 2,
    borderLeftWidth: CORNER_THICKNESS * 2,
    borderColor: Colors.accent,
  },
  cornerBR: {
    bottom: -CORNER_THICKNESS,
    right: -CORNER_THICKNESS,
    borderBottomWidth: CORNER_THICKNESS * 2,
    borderRightWidth: CORNER_THICKNESS * 2,
    borderColor: Colors.accent,
  },
  reticleHint: {
    marginTop: Spacing.lg,
    fontSize: Typography.captionSize,
    color: Colors.textSecondary,
    textAlign: 'center',
    letterSpacing: 0.5,
  },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 36,
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: Colors.overlayDark,
    borderRadius: Radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.success,
    borderRadius: Radius.full,
  },
  progressText: {
    fontSize: Typography.captionSize,
    color: Colors.textSecondary,
    fontFamily: Typography.monoFamily,
  },
});
