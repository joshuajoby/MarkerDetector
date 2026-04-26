/**
 * ResultsScreen.tsx
 * Displays the 20 captured, orientation-corrected 300×300 marker images
 * in a 4-column grid. Shows timing info and offers a "Scan Again" action.
 */

import React, { useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  StatusBar,
} from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/types';
import { Colors, Spacing, Radius, Typography } from '../theme';
import type { CapturedMarker } from '../useMarkerDetection';
import { MAX_CAPTURES } from '../useMarkerDetection';

const { width: SCREEN_W } = Dimensions.get('window');
const COLS = 4;
const GRID_PADDING = Spacing.md;
const ITEM_GAP = Spacing.xs;
const ITEM_SIZE = Math.floor(
  (SCREEN_W - GRID_PADDING * 2 - ITEM_GAP * (COLS - 1)) / COLS,
);

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Results'>;
  route: RouteProp<RootStackParamList, 'Results'>;
};

export function ResultsScreen({ navigation, route }: Props) {
  const { captures } = route.params;

  const durationMs = useMemo(() => {
    if (captures.length < 2) return 0;
    return captures[captures.length - 1].capturedAt - captures[0].capturedAt;
  }, [captures]);

  const renderItem = ({ item, index }: { item: CapturedMarker; index: number }) => (
    <View style={styles.cell} key={item.id}>
      <Image
        source={{ uri: item.uri }}
        style={styles.markerImage}
        resizeMode="contain"
      />
      <Text style={styles.cellIndex}>{index + 1}</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Captured Markers</Text>
          <Text style={styles.subtitle}>
            {captures.length}/{MAX_CAPTURES} · {durationMs > 0 ? `${(durationMs / 1000).toFixed(1)}s total` : '—'}
          </Text>
        </View>
        <TouchableOpacity
          id="btn-scan-again"
          style={styles.scanAgainBtn}
          onPress={() => navigation.replace('Camera')}
          activeOpacity={0.8}>
          <Text style={styles.scanAgainText}>Scan Again</Text>
        </TouchableOpacity>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <StatChip label="FRAMES" value={`${captures.length}`} color={Colors.accent} />
        <StatChip label="RESOLUTION" value="300×300" color={Colors.success} />
        <StatChip
          label="ORIENTED"
          value="✓ All"
          color={Colors.warning}
        />
      </View>

      {/* Grid */}
      <FlatList
        data={captures}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        numColumns={COLS}
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={styles.row}
      />
    </View>
  );
}

function StatChip({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={[styles.chip, { borderColor: color + '55' }]}>
      <Text style={[styles.chipValue, { color }]}>{value}</Text>
      <Text style={styles.chipLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingTop: Spacing.xl + 8,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: Colors.border,
  },
  title: {
    fontSize: Typography.titleSize,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: Typography.captionSize,
    color: Colors.textMuted,
    fontFamily: Typography.monoFamily,
    marginTop: 2,
  },
  scanAgainBtn: {
    backgroundColor: Colors.accent,
    borderRadius: Radius.full,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
  },
  scanAgainText: {
    color: Colors.background,
    fontWeight: '700',
    fontSize: Typography.captionSize + 1,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  chip: {
    flex: 1,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
  },
  chipValue: {
    fontSize: Typography.bodySize,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  chipLabel: {
    fontSize: 9,
    fontFamily: Typography.monoFamily,
    color: Colors.textMuted,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  grid: {
    padding: GRID_PADDING,
    paddingTop: Spacing.sm,
    gap: ITEM_GAP,
  },
  row: {
    gap: ITEM_GAP,
    marginBottom: ITEM_GAP,
  },
  cell: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    backgroundColor: Colors.surface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  markerImage: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
  },
  cellIndex: {
    position: 'absolute',
    bottom: 2,
    right: 4,
    fontSize: 9,
    fontFamily: Typography.monoFamily,
    color: Colors.textMuted,
  },
});
