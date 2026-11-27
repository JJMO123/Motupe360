import { StyleSheet, Text } from 'react-native';

type IconProps = {
  name: string;
  size?: number;
  color?: string;
};

export default function IconSymbolIOS({ name, size = 24, color = '#000' }: IconProps) {
  return <Text style={[styles.icon, { fontSize: size, color }]}>{name}</Text>;
}

const styles = StyleSheet.create({
  icon: { fontFamily: 'MaterialSymbolsOutlined', textAlign: 'center' }
});
