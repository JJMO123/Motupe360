import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function GalleryScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Galería de Fotos 360</Text>
      {/* Aquí más adelante puedes agregar un FlatList de imágenes o integración con panorama */}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  text: { fontSize: 18, fontWeight: '600', color: '#333' },
});
