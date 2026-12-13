import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface StatCardProps {
  label: string;
  value: string;
  accentColor?: string;
}

export function StatCard({ label, value, accentColor = '#0F172A' }: StatCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color: accentColor }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  value: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: '800',
  },
});
