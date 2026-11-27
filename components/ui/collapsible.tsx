import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../../constants/colors';

type CollapsibleProps = {
  title: string;
  children: React.ReactNode;
};

export default function Collapsible({ title, children }: CollapsibleProps) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.icon}>{open ? '-' : '+'}</Text>
      </TouchableOpacity>
      {open && <View style={styles.content}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 12 },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    padding: 12, 
    backgroundColor: Colors.gray, 
    borderRadius: 8 
  },
  title: { fontSize: 16, fontWeight: '600', color: Colors.white },
  icon: { fontSize: 18, fontWeight: '600', color: Colors.white },
  content: { padding: 12, backgroundColor: Colors.white, borderRadius: 8, marginTop: 4 }
});
