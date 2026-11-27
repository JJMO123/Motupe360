import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { places } from '@/screen/places';
import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';

const viewerHtmlAsset = Asset.fromModule(require('../assets/viewer.html'));

// Helper function to extract coordinates from the iframe
const getCoordinates = (iframe: string | undefined) => {
  if (!iframe) return null;
  const match = iframe.match(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/);
  if (match && match[1] && match[2]) {
    return {
      latitude: parseFloat(match[1]),
      longitude: parseFloat(match[2]),
    };
  }
  return null;
};

const createLeafletMapHtml = (coords: { latitude: number; longitude: number }) => `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin=""/>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
    <style>
      html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      var map = L.map('map', { scrollWheelZoom: false }).setView([${coords.latitude}, ${coords.longitude}], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);
      L.marker([${coords.latitude}, ${coords.longitude}]).addTo(map);
    </script>
  </body>
  </html>
`;

export default function Photo360Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const place = useMemo(() => places.find(p => p.id === id), [id]);
  const webViewRef = useRef<WebView>(null);

  const router = useRouter();
  const [isSaved, setIsSaved] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [note, setNote] = useState('');
  const [isNoteLoading, setIsNoteLoading] = useState(true);
  const [viewerHtml, setViewerHtml] = useState<string | null>(null);

  // State to hold the base64 version of the panorama image
  const [panoramaData, setPanoramaData] = useState<string | null>(null);

  const coordinates = useMemo(() => getCoordinates(place?.link), [place]);
  
  useFocusEffect(
    useCallback(() => {
      const loadAssets = async () => {
        // Viewer HTML
        if (!viewerHtmlAsset.downloaded) {
          await viewerHtmlAsset.downloadAsync();
        }
        if (viewerHtmlAsset.localUri) {
          const html = await FileSystem.readAsStringAsync(viewerHtmlAsset.localUri);
          setViewerHtml(html);
        }

        // Panorama Image
        if (!place) return;
        const asset = Asset.fromModule(place.panoramaImage);
        if (!asset.downloaded) {
          await asset.downloadAsync();
        }
        if (asset.localUri) {
          const base64 = await FileSystem.readAsStringAsync(asset.localUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          setPanoramaData(`data:image/jpeg;base64,${base64}`);
        }
      };
      loadAssets().catch(console.error);
    }, [place])
  );

  useEffect(() => {
    if (!place) return;
    const noteKey = `@MyNote:place_${place.id}`;
    const loadNote = async () => {
      try {
        const savedNote = await AsyncStorage.getItem(noteKey);
        if (savedNote !== null) {
          setNote(savedNote);
        }
      } catch (e) {
        console.error('Failed to load note.', e);
      } finally {
        setIsNoteLoading(false);
      }
    };
    loadNote();
  }, [place]);

  useEffect(() => {
    const checkSavedStatus = async () => {
      if (!place) return;
      const savedPlaces = await AsyncStorage.getItem('saved_places');
      const savedPlacesArray = savedPlaces ? JSON.parse(savedPlaces) : [];
      const isPlaceSaved = savedPlacesArray.some((p: any) => p.id === place.id);
      setIsSaved(isPlaceSaved);
    };
    checkSavedStatus();
  }, [place]);

  const onShare = async () => {
    if (!place) return;
    try {
      await Share.share({
        message: `¡Mira este increíble lugar en Motupe: ${place.name}!`,
      });
    } catch (error) {
      Alert.alert('Error', 'No se pudo compartir el lugar.');
    }
  };

  const onSave = useCallback(async () => {
    if (!place) return;
    try {
      const savedPlaces = await AsyncStorage.getItem('saved_places');
      let savedPlacesArray = savedPlaces ? JSON.parse(savedPlaces) : [];
      
      if (isSaved) {
        savedPlacesArray = savedPlacesArray.filter((p: any) => p.id !== place.id);
        Alert.alert('Eliminado', 'Este lugar ha sido eliminado de tus favoritos.');
      } else {
        savedPlacesArray.push({ id: place.id, name: place.name, thumbnail: place.thumbnail });
        Alert.alert('Guardado', '¡Este lugar ha sido guardado en tus favoritos!');
      }
      
      await AsyncStorage.setItem('saved_places', JSON.stringify(savedPlacesArray));
      setIsSaved(!isSaved);

    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'No se pudo guardar o eliminar el lugar.');
    }
  }, [place, isSaved]);

  const handleSaveNote = useCallback(async () => {
    if (!place) return;
    const noteKey = `@MyNote:place_${place.id}`;
    try {
      await AsyncStorage.setItem(noteKey, note);
      Alert.alert('Nota Guardada', 'Tus notas personales han sido guardadas.');
    } catch (e) {
      console.error('Failed to save note.', e);
      Alert.alert('Error', 'No se pudo guardar la nota.');
    }
  }, [place, note]);

  if (!place || !coordinates) {
    return (
      <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText}>Lugar no encontrado.</ThemedText>
      </ThemedView>
    );
  }

  if (!panoramaData || !viewerHtml) {
    return (
     <ThemedView style={styles.errorContainer}>
       <ActivityIndicator size="large" color="#ef8606" />
       <ThemedText style={{...styles.errorText, marginTop: 10}}>Cargando...</ThemedText>
     </ThemedView>
   );
 }

  return (
    <ThemedView style={styles.container}>
      <View style={isFullscreen ? styles.fullscreenWebViewContainer : styles.webViewContainer}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: viewerHtml!, baseUrl: '' }}
          style={styles.webview}
          startInLoadingState={true}
          renderLoading={() => <ActivityIndicator color="#ef8606" style={StyleSheet.absoluteFill} />}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess={true}
          onMessage={(event) => {
            const { type } = JSON.parse(event.nativeEvent.data);
            if (type === 'ready' && webViewRef.current && panoramaData) {
              const message = JSON.stringify({ type: 'loadImage', payload: panoramaData });
              webViewRef.current.postMessage(message);
            }
          }}
          onError={(syntheticEvent) => console.error('WebView Error:', syntheticEvent.nativeEvent)}
        />
        
        <View style={styles.headerContainer}>
            <View style={styles.headerLeft}>
                <Image 
                    source={require('../assets/logo_junior_mattos.png')}
                    style={styles.avatar}
                />
                <View>
                    <ThemedText style={styles.headerName}>{place.author || 'JUNIOR MATTOS'}</ThemedText>
                    </View>
            </View>
            <View style={styles.headerRight}>
                <TouchableOpacity style={styles.headerButton}>
                    <MaterialIcons name="more-vert" size={24} color="white" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
                    <MaterialIcons name="close" size={24} color="white" />
                </TouchableOpacity>
            </View>
        </View>

        {/* Bottom container for fullscreen mode */}
        {isFullscreen && (
          <View style={styles.fullscreenBottomContainer}>
            <View style={styles.fullscreenInfoBox}>
              <ThemedText style={styles.fullscreenTitle}>{place.name}</ThemedText>
              <ThemedText style={styles.fullscreenSubtitle}>Motupe, Lambayeque</ThemedText>
            </View>
            <TouchableOpacity style={styles.fullscreenButton} onPress={() => setIsFullscreen(!isFullscreen)}>
              <MaterialIcons name={"fullscreen-exit"} size={28} color="white" />
            </TouchableOpacity>
          </View>
        )}

        {/* Fullscreen button for non-fullscreen mode */}
        {!isFullscreen && (
          <TouchableOpacity style={styles.fullscreenButton} onPress={() => setIsFullscreen(!isFullscreen)}>
              <MaterialIcons name={"fullscreen"} size={28} color="white" />
          </TouchableOpacity>
        )}
      </View>

      {!isFullscreen && (
        <ScrollView style={styles.scrollContainer}>
          <View style={styles.infoContainer}>
            <ThemedText style={styles.title}>{place.name}</ThemedText>
            <View style={styles.actionsContainer}>
              <TouchableOpacity style={styles.actionButton} onPress={onSave}>
                <MaterialIcons name={isSaved ? 'favorite' : 'favorite-outline'} size={28} color="#ef8606" />
                <ThemedText style={styles.actionText}>{isSaved ? 'Guardado' : 'Guardar'}</ThemedText>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={onShare}>
                <MaterialIcons name="share" size={28} color="#ef8606" />
                <ThemedText style={styles.actionText}>Compartir</ThemedText>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.contentContainer}>
            <ThemedText style={styles.sectionTitle}>Descripción</ThemedText>
            <ThemedText style={styles.longDescription}>{place.description_long}</ThemedText>

            <ThemedText style={styles.sectionTitle}>Ubicación</ThemedText>
            <View style={styles.mapViewContainer}>
              <WebView
                originWhitelist={['*']}
                source={{ html: createLeafletMapHtml(coordinates!) }}
                style={styles.webview}
                scrollEnabled={false}
                javaScriptEnabled
                domStorageEnabled
              />
            </View>

            <ThemedText style={styles.sectionTitle}>Mis Notas</ThemedText>
            {isNoteLoading ? (
              <ActivityIndicator color="#ef8606" />
            ) : (
              <TextInput
                style={styles.notesInput}
                placeholder="Escribe tus notas personales aquí..."
                multiline
                value={note}
                onChangeText={setNote}
                placeholderTextColor="#999"
              />
            )}
            <TouchableOpacity style={styles.saveNoteButton} onPress={handleSaveNote}>
              <ThemedText style={styles.saveNoteButtonText}>Guardar Nota</ThemedText>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
    color: 'white',
  },
  webViewContainer: {
    height: '55%',
  },
  fullscreenWebViewContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },
  webview: {
    flex: 1,
    backgroundColor: '#000',
  },
  headerContainer: {
    position: 'absolute',
    top: 50,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 20,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 99,
    paddingRight: 12,
    paddingVertical: 4,
    paddingLeft: 4,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 8,
  },
  headerName: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerButton: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 99,
    padding: 8,
    marginLeft: 8,
  },
  fullscreenBottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  fullscreenInfoBox: {
    flex: 1,
  },
  fullscreenTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  fullscreenSubtitle: { color: 'white', fontSize: 14 },
  fullscreenButton: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  infoContainer: {
    padding: 20,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
    color: '#000000',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  actionButton: {
    alignItems: 'center',
    gap: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
  },
  contentContainer: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  longDescription: {
    fontSize: 16,
    lineHeight: 24,
    color: '#555',
    marginBottom: 20,
  },
  mapViewContainer: {
    height: 200,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 20,
  },
  notesInput: {
    height: 120,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    padding: 12,
    textAlignVertical: 'top',
    fontSize: 16,
    marginBottom: 12,
  },
  saveNoteButton: {
    backgroundColor: '#ef8606',
    paddingVertical: 12,
    borderRadius: 24,
    alignItems: 'center',
  },
  saveNoteButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
