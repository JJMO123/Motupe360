import { useRouter } from 'expo-router';
import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator, Image } from 'react-native';
import { Asset } from 'expo-asset';
import * as Font from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';

import { places } from '../screen/places';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

function cacheImages(images: (string | number)[]) {
  return images.map(image => {
    if (typeof image === 'string') {
      return Image.prefetch(image);
    }
    return Asset.fromModule(image).downloadAsync();
  });
}

async function loadAssetsAsync() {
  // Preload fonts and essential images
  const imageAssets = cacheImages([
    require('../assets/logo-grande.png'),
  ]);

  const fontAssets = Font.loadAsync({
    ...MaterialIcons.font,
    ...Ionicons.font,
  });

  await Promise.all([...imageAssets, fontAssets]);
}

export default function AppLoadingScreen() {
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    async function prepare() {
      try {
        await loadAssetsAsync();
        // No artificial delay, launch as soon as assets are loaded
      } catch (e) {
        console.warn(e);
      } finally {
        setIsReady(true);
      }
    }

    prepare();
  }, []);

  const onLayoutRootView = useCallback(async () => {
    if (isReady) {
      // This tells the splash screen to hide immediately!
      await SplashScreen.hideAsync();
      router.replace('/WelcomeScreen');
    }
  }, [isReady, router]);

  if (!isReady) {
    return null; // Render nothing while loading
  }

  return (
    <View style={{ flex: 1 }} onLayout={onLayoutRootView} />
  );
}