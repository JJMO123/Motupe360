import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Image,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Place } from '../../screen/places';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';


const TAB_BAR_HEIGHT = 70;

export default function GalleryScreen() {
  const router = useRouter();
  const [savedPlaces, setSavedPlaces] = useState<Place[]>([]);

  const getSavedPlaces = async () => {
    try {
      const savedPlacesJson = await AsyncStorage.getItem('saved_places');
      if (savedPlacesJson) {
        setSavedPlaces(JSON.parse(savedPlacesJson));
      } else {
        setSavedPlaces([]);
      }
    } catch (error) {
      console.error(error);
      setSavedPlaces([]);
    }
  };

  useFocusEffect(
    useCallback(() => {
      getSavedPlaces();
    }, [])
  );

  const removePlace = async (id: string) => {
    try {
      const newSavedPlaces = savedPlaces.filter((place: any) => place.id !== id);
      await AsyncStorage.setItem('saved_places', JSON.stringify(newSavedPlaces));
      setSavedPlaces(newSavedPlaces);
    } catch (error) {
      console.error(error);
    }
  };

  const renderItem = ({ item }: { item: Place }) => {
    return (
      <TouchableOpacity
        style={styles.itemContainer}
        activeOpacity={0.7}
        onPress={() =>
          router.push({
            pathname: '/Photo360Screen',
            params: { id: item.id },
          })
        }
      >
        <Image source={item.thumbnail} style={styles.thumbnail} resizeMode="cover" />
        <View style={styles.textContainer}>
          <Text style={styles.title}>{item.name}</Text>
        </View>
        <TouchableOpacity style={styles.removeButton} onPress={() => removePlace(item.id)}>
          <MaterialIcons name="delete-outline" size={24} color="#c44444" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  if (savedPlaces.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Ionicons name="bookmark-outline" size={64} color="#ccc" />
        <Text style={styles.emptyTitle}>No has guardado nada aún</Text>
        <Text style={styles.emptySubtitle}>Tus lugares favoritos aparecerán aquí.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        translucent
        backgroundColor="transparent"
      />
      <FlatList
        data={savedPlaces}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#faf9f8',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) + 10 : 44,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: TAB_BAR_HEIGHT + 20,
  },
  itemContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  thumbnail: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: '#eee',
  },
  textContainer: {
    flex: 1,
    marginLeft: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1d1d1d',
  },
  removeButton: {
    padding: 8,
    marginLeft: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#faf9f8',
    padding: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
  },
});
