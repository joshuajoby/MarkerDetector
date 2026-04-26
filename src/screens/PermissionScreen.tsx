/**
 * PermissionScreen.tsx
 * Shown when camera permission is denied or not yet granted.
 * Guides the user to grant the permission with a clean UI.
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';

interface Props {
  onRequest: () => void;
}

export function PermissionScreen({ onRequest }: Props) {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />

      {/* Camera icon made with pure View shapes */}
      <View style={styles.iconWrap}>
        <View style={styles.cameraBody}>
          <View style={styles.cameraLens} />
          <View style={styles.cameraFlash} />
        </View>
      </View>

      <Text style={styles.title}>Camera Access Required</Text>
      <Text style={styles.subtitle}>
        This app needs your camera to detect and extract the visual marker in
        real-time. Your camera feed is processed{' '}
        <Text style={styles.highlight}>entirely on-device</Text> — no data
        leaves your phone.
      </Text>

      <TouchableOpacity
        id="btn-grant-camera"
        style={styles.button}
        onPress={onRequest}
        activeOpacity={0.8}>
        <Text style={styles.buttonText}>Grant Camera Permission</Text>
      </TouchableOpacity>

      <Text style={styles.note}>
        You can revoke this at any time from your device settings.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  iconWrap: {
    width: 100,
    height: 100,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  cameraBody: {
    width: 54,
    height: 40,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraLens: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: Colors.accent,
  },
  cameraFlash: {
    position: 'absolute',
    top: -8,
    left: 8,
    width: 10,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.accent,
  },
  title: {
    fontSize: Typography.displaySize,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.md,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: Typography.bodySize,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.xxl,
  },
  highlight: {
    color: Colors.accent,
    fontWeight: '600',
  },
  button: {
    backgroundColor: Colors.accent,
    borderRadius: Radius.full,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    shadowColor: Colors.accent,
    shadowOpacity: 0.45,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  buttonText: {
    color: Colors.background,
    fontWeight: '700',
    fontSize: Typography.bodySize,
    letterSpacing: 0.3,
  },
  note: {
    fontSize: Typography.captionSize,
    color: Colors.textMuted,
    textAlign: 'center',
  },
});
