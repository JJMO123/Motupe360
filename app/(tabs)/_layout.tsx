// app/(tabs)/_layout.tsx
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import React from 'react';
import { Animated, Easing } from 'react-native';

export default function TabsLayout() {
  return (
    <Tabs
      initialRouteName="explore"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#ef8606', // naranja
        tabBarInactiveTintColor: '#9e9e9e', // gris
        tabBarStyle: {
          height: 70,
          paddingBottom: 10,
          paddingTop: 6,
          backgroundColor: '#ffffff',
          borderTopWidth: 0,
          elevation: 10,
          shadowColor: '#000',
          shadowOpacity: 0.06,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explorar',
          tabBarIcon: ({ focused, color, size }) => (
            <AnimatedIcon name="compass-outline" color={color} size={size} focused={focused} />
          ),
        }}
      />

      <Tabs.Screen
        name="gallery"
        options={{
          title: 'Guardados',
          tabBarIcon: ({ focused, color, size }) => (
            <AnimatedIcon name="bookmark-outline" color={color} size={size} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

function AnimatedIcon({ name, color, size, focused }: any) {
  const scale = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    Animated.timing(scale, {
      toValue: focused ? 1.15 : 1,
      duration: 160,
      useNativeDriver: true,
      easing: Easing.out(Easing.ease),
    }).start();
  }, [focused]);

  const handlePressIn = () => {
    Haptics.selectionAsync();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Ionicons name={name as any} color={color} size={size} onPressIn={handlePressIn} />
    </Animated.View>
  );
}
