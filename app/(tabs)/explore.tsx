// app/(tabs)/explore.tsx
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { places } from '../../screen/places';

const { width } = Dimensions.get('window');
const TAB_BAR_HEIGHT = 70;

export default function ExploreScreen() {
  const router = useRouter();

  const renderItem = ({ item }: any) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.9}
      onPress={() =>
        router.push({
          pathname: '/Photo360Screen',
          params: {
            id: item.id,
            name: item.name,
            link: item.link,
            previewImage: item.previewImage,
            thumbnail: item.thumbnail,
            panoramaImage: item.panoramaImage,
          },
        })
      }
    >
      {/* Imagen local */}
      <Image source={item.thumbnail} style={styles.image} resizeMode="cover" />

      <View style={styles.cardBody}>
        <Text style={styles.title}>{item.name}</Text>
        <Text style={styles.description} numberOfLines={2}>
          Próximamente descripción breve del lugar...
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        translucent
        backgroundColor="transparent"
      />
      <FlatList
        data={places}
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
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 6,
    elevation: 5,
  },
  image: {
    width: '100%',
    height: width * 0.55,
  },
  cardBody: {
    padding: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1d1d1d',
    marginBottom: 4,
  },
  description: {
    fontSize: 14,
    color: '#666',
  },
});
