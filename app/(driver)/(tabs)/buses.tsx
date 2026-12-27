import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar, setStatusBarStyle } from 'expo-status-bar';
import { useQuery } from '@tanstack/react-query';
import {
  Bus,
  CheckCircle2,
  ChevronRight,
  MapPin,
  Phone,
  RotateCcw,
  User,
  Users,
  X,
} from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useBrandTheme } from '@/components/ui/BrandTheme';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { transportService } from '@/services/transport';
import { useAuthStore } from '@/store/authStore';
import { useDriverStore } from '@/store/driverStore';
import { showSuccessToast } from '@/store/toastStore';
import { DriverBusItem } from '@/types/api';
import { haptics } from '@/utils/haptics';

function displayValue(val: string | number | null | undefined, fallback = 'Not set'): string {
  if (val === null || val === undefined) return fallback;
  const str = String(val).trim();
  return str.length > 0 ? str : fallback;
}

export default function DriverBusesScreen() {
  const theme = useBrandTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const selectedBusId = useDriverStore((s) => s.selectedBusId);
  const hydrateSelection = useDriverStore((s) => s.hydrateSelection);
  const selectBus = useDriverStore((s) => s.selectBus);

  const [profileBus, setProfileBus] = useState<DriverBusItem | null>(null);

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('dark', true);
    }, [])
  );

  useEffect(() => {
    void hydrateSelection();
  }, [hydrateSelection]);

  const busesQuery = useQuery({
    queryKey: ['driver-conductor-buses', user?.tenantId, user?.userId],
    queryFn: () => transportService.getConductorData(),
    enabled: Boolean(user?.userId),
    staleTime: 15_000,
  });

  const buses = Array.isArray(busesQuery.data?.buses) ? busesQuery.data.buses : [];

  const handleSelectBusFromProfile = async (bus: DriverBusItem) => {
    void haptics.success();
    await selectBus(bus.id, bus.routes[0]?.id ?? null);
    setProfileBus(null);
    showSuccessToast(`Selected ${bus.bus_number}`);
    router.replace('/(driver)/(tabs)/home' as never);
  };

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <BrandScreenBackground role="DRIVER" />

      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: headerTopPadding, borderBottomColor: theme.driverBorder },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>School Buses</Text>
          <Text style={styles.headerSubtitle}>
            Tap any bus to view its profile & select it
          </Text>
        </View>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            void busesQuery.refetch();
          }}
          style={styles.iconBtn}
          accessibilityLabel="Refresh buses"
        >
          {busesQuery.isRefetching ? (
            <ActivityIndicator size="small" color={theme.driverDark} />
          ) : (
            <RotateCcw size={18} color={theme.driverDark} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 104, 124) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={busesQuery.isRefetching}
            onRefresh={() => void busesQuery.refetch()}
            tintColor={theme.driverPrimary}
            colors={[theme.driverPrimary]}
          />
        }
      >
        {busesQuery.isError ? (
          <QueryErrorBanner
            message={
              busesQuery.error instanceof Error && busesQuery.error.message
                ? busesQuery.error.message
                : 'Could not fetch buses. Pull down to retry.'
            }
            onRetry={() => void busesQuery.refetch()}
          />
        ) : null}

        {busesQuery.isLoading ? (
          <View style={styles.centerCard}>
            <ActivityIndicator size="large" color={theme.driverPrimary} />
            <Text style={styles.loadingText}>Loading fleet directory...</Text>
          </View>
        ) : buses.length === 0 ? (
          <View style={[styles.centerCard, { borderWidth: 1, borderColor: theme.driverBorder }]}>
            <Bus size={30} color={theme.driverDark} strokeWidth={2} />
            <Text style={styles.emptyTitle}>No Buses Configured</Text>
            <Text style={styles.emptySub}>
              No active buses were found for your institution yet.
            </Text>
          </View>
        ) : (
          buses.map((bus) => {
            const isSelected = bus.id === selectedBusId;
            const isLive =
              bus.activeTrip?.status === 'IN_PROGRESS' ||
              bus.activeTrip?.status === 'EMERGENCY';

            return (
              <AnimatedPressable
                key={bus.id}
                onPress={() => {
                  void haptics.selection();
                  setProfileBus(bus);
                }}
                style={[
                  styles.busCard,
                  {
                    borderColor: isSelected ? theme.driverPrimary : theme.driverBorder,
                    borderWidth: isSelected ? 2 : 1,
                  },
                ]}
              >
                <View style={[styles.busAvatar, { backgroundColor: theme.driverSoft }]}>
                  <Bus size={22} color={theme.driverDark} strokeWidth={2.2} />
                </View>

                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.busTitleRow}>
                    <Text style={styles.busNumber}>{bus.bus_number}</Text>
                    {isSelected && (
                      <View style={[styles.badge, { backgroundColor: theme.driverPrimary }]}>
                        <Text style={styles.badgeTextWhite}>SELECTED</Text>
                      </View>
                    )}
                    {bus.isAssignedToMe && (
                      <View style={[styles.badge, { backgroundColor: theme.driverSoft }]}>
                        <Text style={[styles.badgeTextDark, { color: theme.driverDark }]}>
                          ASSIGNED
                        </Text>
                      </View>
                    )}
                    {isLive && (
                      <View
                        style={[
                          styles.badge,
                          bus.activeTrip?.status === 'EMERGENCY'
                            ? { backgroundColor: '#FEE2E2' }
                            : { backgroundColor: '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeTextDark,
                            {
                              color:
                                bus.activeTrip?.status === 'EMERGENCY'
                                  ? '#B91C1C'
                                  : '#15803D',
                            },
                          ]}
                        >
                          {bus.activeTrip?.status === 'EMERGENCY' ? 'SOS' : 'LIVE'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.busSubText} numberOfLines={1}>
                    Driver: {displayValue(bus.driver_name, 'Unassigned')} •{' '}
                    {bus.routes.length} {bus.routes.length === 1 ? 'Route' : 'Routes'}
                  </Text>
                </View>

                <ChevronRight size={19} color="#94A3B8" />
              </AnimatedPressable>
            );
          })
        )}
      </ScrollView>

      {/* Bus Profile Modal */}
      {Boolean(profileBus) && profileBus && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setProfileBus(null)}
        >
          <View style={styles.modalOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setProfileBus(null)}
            />
            <View
              style={[
                styles.modalSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 24) },
              ]}
            >
              <View style={styles.modalHandle} />

              <View style={styles.modalHeader}>
                <View style={[styles.modalIconBox, { backgroundColor: theme.driverSoft }]}>
                  <Bus size={24} color={theme.driverDark} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{profileBus.bus_number}</Text>
                  <Text style={styles.modalSubtitle}>Bus Profile & Assigned Driver</Text>
                </View>
                <Pressable
                  onPress={() => setProfileBus(null)}
                  style={styles.closeBtn}
                  hitSlop={10}
                >
                  <X size={18} color="#475569" strokeWidth={2.4} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: 400 }}
              >
                <View style={styles.detailCard}>
                  <DetailRow
                    icon={<Bus size={16} color={theme.driverDark} />}
                    label="Bus Number"
                    value={displayValue(profileBus.bus_number)}
                  />
                  <DetailRow
                    icon={<MapPin size={16} color={theme.driverDark} />}
                    label="Registration Plate"
                    value={displayValue(profileBus.registration_plate)}
                  />
                  <DetailRow
                    icon={<Users size={16} color={theme.driverDark} />}
                    label="Capacity"
                    value={
                      profileBus.capacity != null
                        ? `${profileBus.capacity} Seats`
                        : 'Not set'
                    }
                  />
                  <DetailRow
                    icon={<User size={16} color={theme.driverDark} />}
                    label="Assigned Driver (Default)"
                    value={displayValue(profileBus.driver_name, 'Unassigned')}
                  />
                  <View style={styles.detailRow}>
                    <View style={styles.detailIcon}>
                      <Phone size={16} color={theme.driverDark} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailLabel}>Driver Phone</Text>
                      <Text style={styles.detailValue}>
                        {displayValue(profileBus.driver_phone)}
                      </Text>
                    </View>
                    {Boolean(profileBus.driver_phone?.trim()) && (
                      <Pressable
                        onPress={() =>
                          void Linking.openURL(`tel:${profileBus.driver_phone?.trim()}`)
                        }
                        style={[styles.callBtn, { backgroundColor: theme.driverSoft }]}
                      >
                        <Text style={[styles.callBtnText, { color: theme.driverDark }]}>
                          Call
                        </Text>
                      </Pressable>
                    )}
                  </View>
                  <DetailRow
                    icon={<User size={16} color={theme.driverDark} />}
                    label="Assigned Conductor"
                    value={displayValue(profileBus.conductor_name, 'Unassigned')}
                    isLast
                  />
                </View>

                <View style={styles.routesBox}>
                  <Text style={styles.routesBoxTitle}>Configured Routes</Text>
                  {profileBus.routes.length === 0 ? (
                    <Text style={styles.routesEmpty}>No routes linked to this bus.</Text>
                  ) : (
                    profileBus.routes.map((rt) => (
                      <View key={rt.id} style={styles.routeItem}>
                        <Text style={styles.routeItemName}>{rt.route_name}</Text>
                        <Text style={styles.routeItemStops}>
                          {Array.isArray(rt.stops) ? rt.stops.length : 0} checkpoints
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>

              <AnimatedPressable
                onPress={() => void handleSelectBusFromProfile(profileBus)}
                style={[styles.selectBusBtn, { backgroundColor: theme.driverPrimary }]}
              >
                <CheckCircle2 size={18} color="#FFFFFF" strokeWidth={2.4} />
                <Text style={styles.selectBusBtnText}>Select This Bus</Text>
              </AnimatedPressable>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
  isLast = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.detailRow, isLast && { borderBottomWidth: 0 }]}>
      <View style={styles.detailIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFBEB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
    backgroundColor: '#FEF9C3',
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#713F12',
    marginTop: 1,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  centerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  busCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  busAvatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  busNumber: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeTextWhite: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  badgeTextDark: {
    fontSize: 10,
    fontWeight: '800',
  },
  busSubText: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 20,
    gap: 14,
  },
  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 14,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#FEF3C7',
    gap: 10,
  },
  detailIcon: {
    width: 28,
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78716C',
    textTransform: 'uppercase',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 1,
  },
  callBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  callBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  routesBox: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 8,
  },
  routesBoxTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
  },
  routesEmpty: {
    fontSize: 13,
    color: '#64748B',
  },
  routeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  routeItemName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  routeItemStops: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  selectBusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  selectBusBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
