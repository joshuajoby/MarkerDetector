/**
 * App.tsx
 * Root application component.
 *
 * Navigation flow:
 *  Permission → Camera → Results
 *
 * VisionCamera permission is checked at the app level; if not granted,
 * the user is shown PermissionScreen. Otherwise Camera is the default entry.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Camera } from 'react-native-vision-camera';

import { PermissionScreen } from './src/screens/PermissionScreen';
import { CameraScreen } from './src/screens/CameraScreen';
import { ResultsScreen } from './src/screens/ResultsScreen';
import type { RootStackParamList } from './src/navigation/types';
import { Colors } from './src/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  const [cameraPermission, setCameraPermission] = useState<
    'granted' | 'denied' | 'not-determined'
  >('not-determined');

  const checkPermission = useCallback(async () => {
    const status = await Camera.getCameraPermissionStatus();
    if (status === 'granted') {
      setCameraPermission('granted');
    } else if (status === 'denied') {
      setCameraPermission('denied');
    } else {
      setCameraPermission('not-determined');
    }
  }, []);

  useEffect(() => {
    checkPermission();
  }, [checkPermission]);

  const requestPermission = useCallback(async () => {
    const status = await Camera.requestCameraPermission();
    setCameraPermission(status === 'granted' ? 'granted' : 'denied');
  }, []);

  // Show permission screen if not granted
  if (cameraPermission !== 'granted') {
    return (
      <SafeAreaProvider>
        <PermissionScreen onRequest={requestPermission} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Camera"
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
            animation: 'fade',
          }}>
          <Stack.Screen name="Camera" component={CameraScreen} />
          <Stack.Screen name="Results" component={ResultsScreen} />
          <Stack.Screen name="Permission" component={PermissionPlaceholder} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

// Placeholder so the stack type is satisfied — never actually shown via navigation
function PermissionPlaceholder() {
  return null;
}

const _styles = StyleSheet.create({});
