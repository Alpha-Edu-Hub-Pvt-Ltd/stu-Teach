import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar } from 'lucide-react-native';
import { haptics } from '@/utils/haptics';

export interface DatePreset {
  label: string;
  daysFromToday: number;
}

const DEFAULT_PRESETS: DatePreset[] = [
  { label: 'Today', daysFromToday: 0 },
  { label: 'Tomorrow', daysFromToday: 1 },
  { label: '+3 Days', daysFromToday: 3 },
  { label: '+1 Week', daysFromToday: 7 },
];

export function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDate(iso?: string): Date {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) {
    const [y, m, d] = iso.trim().split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

export function formatReadableDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) {
    return 'Select date';
  }
  const date = parseIsoDate(iso);
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface DatePickerFieldProps {
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
  minimumDate?: Date;
  presets?: DatePreset[];
  showPresets?: boolean;
  accentColor?: string;
}

export function DatePickerField({
  label,
  value,
  onChange,
  minimumDate,
  presets = DEFAULT_PRESETS,
  showPresets = true,
  accentColor = '#0066FF',
}: DatePickerFieldProps) {
  const [showPicker, setShowPicker] = useState(false);

  const selectedDate = useMemo(() => parseIsoDate(value), [value]);

  const handleNativeChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowPicker(false);
    }
    if (event.type === 'dismissed' || !date) return;
    void haptics.selection();
    onChange(toIsoDateString(date));
  };

  const applyPreset = (daysFromToday: number) => {
    void haptics.selection();
    const d = new Date();
    d.setDate(d.getDate() + daysFromToday);
    onChange(toIsoDateString(d));
  };

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <Pressable
        onPress={() => {
          void haptics.selection();
          setShowPicker(true);
        }}
        style={styles.triggerBtn}
        accessibilityRole="button"
        accessibilityLabel={label || 'Select date'}
      >
        <Calendar size={15} color={accentColor} strokeWidth={2.2} />
        <Text style={[styles.triggerText, !value && styles.placeholderText]} numberOfLines={1}>
          {formatReadableDate(value)}
        </Text>
      </Pressable>

      {showPresets && (
        <View style={styles.presetsRow}>
          {presets.map((preset) => {
            const targetDate = new Date();
            targetDate.setDate(targetDate.getDate() + preset.daysFromToday);
            const targetIso = toIsoDateString(targetDate);
            const isSelected = value === targetIso;
            return (
              <Pressable
                key={preset.label}
                onPress={() => applyPreset(preset.daysFromToday)}
                style={[
                  styles.presetChip,
                  isSelected && { backgroundColor: accentColor, borderColor: accentColor },
                ]}
              >
                <Text style={[styles.presetText, isSelected && styles.presetTextActive]}>
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {showPicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="default"
          minimumDate={minimumDate}
          onChange={handleNativeChange}
        />
      )}

      {showPicker && Platform.OS === 'ios' && (
        <Modal
          visible={showPicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowPicker(false)}
        >
          <View style={styles.iosOverlay}>
            <View style={styles.iosSheet}>
              <View style={styles.iosHeader}>
                <Text style={styles.iosTitle}>{label || 'Choose Date'}</Text>
                <Pressable onPress={() => setShowPicker(false)} style={styles.iosDoneBtn}>
                  <Text style={[styles.iosDoneText, { color: accentColor }]}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display="spinner"
                minimumDate={minimumDate}
                onChange={handleNativeChange}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 2,
  },
  triggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  triggerText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  placeholderText: {
    color: '#94A3B8',
    fontWeight: '500',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  presetTextActive: {
    color: '#FFFFFF',
  },
  iosOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  iosSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
  },
  iosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  iosTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  iosDoneBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  iosDoneText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
