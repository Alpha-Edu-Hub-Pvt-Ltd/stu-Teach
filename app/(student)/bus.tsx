import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Linking,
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
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bus,
  Check,
  Flag,
  MapPin,
  Phone,
  RotateCcw,
  User,
} from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useBrandTheme } from '@/components/ui/BrandTheme';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { transportService } from '@/services/transport';
import { useAuthStore } from '@/store/authStore';
import { BusStopItem } from '@/types/api';
import { haptics } from '@/utils/haptics';

interface NormalizedStop {
  index: number;
  name: string;
  time?: string;
}

function normalizeStops(rawStops?: (BusStopItem | string)[]): NormalizedStop[] {
  if (!Array.isArray(rawStops)) return [];
  return rawStops
    .map((raw, idx) => {
      if (typeof raw === 'string') {
        const clean = raw.trim();
        return clean ? { index: idx, name: clean } : null;
      }
      if (raw && typeof raw === 'object') {
        const obj = raw as BusStopItem;
        const name = String(obj.name || obj.stop_name || obj.label || '').trim();
        if (!name) return null;
        return { index: idx, name, time: obj.time || obj.eta || undefined };
      }
      return null;
    })
    .filter((item): item is NormalizedStop => item !== null);
}

export default function StudentBusTrackerScreen() {
  const theme = useBrandTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);

  const transportQuery = useQuery({
    queryKey: ['student-transport', user?.userId, user?.tenantId],
    queryFn: () => transportService.getStudentTransport(),
    enabled: Boolean(user?.userId),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  const transport = transportQuery.data?.transport ?? null;
  const activeTrip = transportQuery.data?.activeTrip ?? null;
  const isAssigned = Boolean(transportQuery.data?.assigned && transport);
  const isTripLive =
    activeTrip?.status === 'IN_PROGRESS' || activeTrip?.status === 'EMERGENCY';

  const stops = useMemo(() => normalizeStops(transport?.stops), [transport?.stops]);

  const completedNames = useMemo(() => {
    const set = new Set<string>();
    if (Array.isArray(activeTrip?.stops_completed)) {
      for (const s of activeTrip.stops_completed) {
        const key = String(s?.name || '').trim().toLowerCase();
        if (key) set.add(key);
      }
    }
    return set;
  }, [activeTrip]);

  const currentCheckpointLower = String(activeTrip?.current_checkpoint || '').trim().toLowerCase();
  const pickupLower = String(transport?.pickup_stop_name || '').trim().toLowerCase();
  const dropLower = String(transport?.drop_stop_name || '').trim().toLowerCase();

  const snakeRows = useMemo(() => {
    const rows: { rowIndex: number; isReversed: boolean; items: NormalizedStop[] }[] = [];
    for (let i = 0; i < stops.length; i += 2) {
      const slice = stops.slice(i, i + 2);
      const rowIndex = Math.floor(i / 2);
      const isReversed = rowIndex % 2 === 1;
      rows.push({
        rowIndex,
        isReversed,
        items: isReversed ? [...slice].reverse() : slice,
      });
    }
    return rows;
  }, [stops]);

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  return (
    <View style={styles.screen}>
      <BrandScreenBackground role="STUDENT" />

      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(student)/(tabs)/home');
            }
          }}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>My School Bus</Text>
          <Text style={styles.headerSubtitle}>
            Live checkpoint progress & route details
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void transportQuery.refetch();
          }}
          style={styles.refreshButton}
        >
          {transportQuery.isRefetching ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <RotateCcw size={18} color={theme.primary} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 32, 48) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={transportQuery.isRefetching}
            onRefresh={() => void transportQuery.refetch()}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
      >
        {transportQuery.isError ? (
          <QueryErrorBanner
            message="Could not load bus status. Pull down to retry."
            onRetry={() => void transportQuery.refetch()}
          />
        ) : null}

        {transportQuery.isLoading ? (
          <View style={styles.centerCard}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.loadingText}>Checking assigned bus...</Text>
          </View>
        ) : !isAssigned || !transport ? (
          <View style={styles.emptyCard}>
            <View style={[styles.emptyIconBox, { backgroundColor: theme.primarySoft }]}>
              <Bus size={30} color={theme.primary} strokeWidth={2} />
            </View>
            <Text style={styles.emptyTitle}>No Bus Assigned</Text>
            <Text style={styles.emptySub}>
              No school bus route has been assigned to your account yet. Contact your school transport desk if you need bus service.
            </Text>
          </View>
        ) : (
          <>
            {/* Bus & Driver Summary Card */}
            <View style={styles.busCard}>
              <View style={styles.busTopRow}>
                <View style={[styles.busIconBox, { backgroundColor: theme.primarySoft }]}>
                  <Bus size={22} color={theme.primary} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.busTitleRow}>
                    <Text style={styles.busNumber}>
                      {transport.bus_number || 'Assigned Bus'}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        activeTrip?.status === 'EMERGENCY'
                          ? { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }
                          : isTripLive
                            ? { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }
                            : { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          activeTrip?.status === 'EMERGENCY'
                            ? { color: '#B91C1C' }
                            : isTripLive
                              ? { color: '#047857' }
                              : { color: '#64748B' },
                        ]}
                      >
                        {activeTrip?.status === 'EMERGENCY'
                          ? 'ALERT'
                          : isTripLive
                            ? 'LIVE TRIP'
                            : activeTrip?.status === 'COMPLETED'
                              ? 'COMPLETED'
                              : 'IDLE'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.routeName}>
                    {transport.route_name || 'Route'}
                    {transport.registration_plate ? ` • ${transport.registration_plate}` : ''}
                  </Text>
                </View>
              </View>

              {/* Pickup / Drop */}
              <View style={styles.stopsInfoRow}>
                <View style={styles.stopInfoBox}>
                  <Text style={styles.stopInfoLabel}>Pickup Stop</Text>
                  <Text style={styles.stopInfoVal} numberOfLines={1}>
                    {transport.pickup_stop_name || 'Not set'}
                  </Text>
                </View>
                <View style={styles.stopInfoBox}>
                  <Text style={styles.stopInfoLabel}>Drop Stop</Text>
                  <Text style={styles.stopInfoVal} numberOfLines={1}>
                    {transport.drop_stop_name || 'Not set'}
                  </Text>
                </View>
              </View>

              {/* Driver & Conductor */}
              <View style={styles.driverRow}>
                <View style={styles.driverLeft}>
                  <User size={15} color="#475569" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driverName}>
                      Driver: {transport.driver_name || 'Unassigned'}
                    </Text>
                    {transport.conductor_name ? (
                      <Text style={styles.conductorName}>
                        Conductor: {transport.conductor_name}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {Boolean(transport.driver_phone?.trim()) && (
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(`tel:${transport.driver_phone?.trim()}`)
                    }
                    style={[styles.callBtn, { backgroundColor: theme.primarySoft }]}
                  >
                    <Phone size={14} color={theme.primary} />
                    <Text style={[styles.callBtnText, { color: theme.primary }]}>Call</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {/* Snake-Shaped Live Checkpoint Progress */}
            <View style={styles.snakeContainer}>
              <View style={styles.snakeHeaderRow}>
                <MapPin size={17} color={theme.primary} strokeWidth={2.2} />
                <Text style={styles.snakeTitle}>Live Bus Checkpoints</Text>
                {activeTrip?.current_checkpoint ? (
                  <Text style={[styles.currentPill, { color: theme.primary, backgroundColor: theme.primarySoft }]}>
                    At: {activeTrip.current_checkpoint}
                  </Text>
                ) : null}
              </View>

              {stops.length === 0 ? (
                <Text style={styles.noStopsText}>No route checkpoints configured yet.</Text>
              ) : (
                <View style={styles.snakeBoard}>
                  <View style={styles.flagRow}>
                    <View style={[styles.flagBadge, styles.startFlagBadge]}>
                      <Flag size={13} color="#15803D" strokeWidth={2.4} />
                      <Text style={[styles.flagLabel, { color: '#15803D' }]}>
                        START • {stops[0].name}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.flagConnectorWrap}>
                    <ArrowDown size={15} color={theme.primary} strokeWidth={2.3} />
                  </View>

                  {snakeRows.map((row, rIdx) => {
                    const hasTwo = row.items.length === 2;
                    const isLastRow = rIdx === snakeRows.length - 1;
                    const turnOnRight = !row.isReversed;

                    return (
                      <View key={row.rowIndex} style={styles.snakeRowGroup}>
                        <View style={styles.snakeRow}>
                          {row.items.map((cp, cIdx) => {
                            const keyLower = cp.name.toLowerCase();
                            const isCurrent = isTripLive && currentCheckpointLower === keyLower;
                            const isDone = isTripLive && completedNames.has(keyLower);
                            const isMyStop =
                              (pickupLower && keyLower === pickupLower) ||
                              (dropLower && keyLower === dropLower);

                            return (
                              <React.Fragment key={`${cp.index}-${cp.name}`}>
                                <View
                                  style={[
                                    styles.cpNode,
                                    isCurrent
                                      ? {
                                          backgroundColor: theme.primarySoft,
                                          borderColor: theme.primary,
                                          borderWidth: 2,
                                        }
                                      : isDone
                                        ? styles.cpNodeDone
                                        : styles.cpNodePending,
                                  ]}
                                >
                                  <View style={styles.cpTopRow}>
                                    <View
                                      style={[
                                        styles.cpIndexBadge,
                                        isCurrent
                                          ? { backgroundColor: theme.primary }
                                          : isDone
                                            ? { backgroundColor: '#16A34A' }
                                            : { backgroundColor: '#E2E8F0' },
                                      ]}
                                    >
                                      {isDone && !isCurrent ? (
                                        <Check size={12} color="#FFFFFF" strokeWidth={3} />
                                      ) : (
                                        <Text
                                          style={[
                                            styles.cpIndexText,
                                            (isCurrent || isDone) && { color: '#FFFFFF' },
                                          ]}
                                        >
                                          {cp.index + 1}
                                        </Text>
                                      )}
                                    </View>

                                    {isCurrent ? (
                                      <View style={[styles.cpTag, { backgroundColor: theme.primary }]}>
                                        <Text style={styles.cpTagText}>BUS HERE</Text>
                                      </View>
                                    ) : isMyStop ? (
                                      <View style={styles.myStopTag}>
                                        <Text style={styles.myStopTagText}>MY STOP</Text>
                                      </View>
                                    ) : cp.time ? (
                                      <Text style={styles.cpTimeText}>{cp.time}</Text>
                                    ) : null}
                                  </View>

                                  <Text style={styles.cpName} numberOfLines={2}>
                                    {cp.name}
                                  </Text>
                                </View>

                                {hasTwo && cIdx === 0 && (
                                  <View style={styles.horizontalConnector}>
                                    {row.isReversed ? (
                                      <ArrowLeft size={15} color={theme.primary} strokeWidth={2.4} />
                                    ) : (
                                      <ArrowRight size={15} color={theme.primary} strokeWidth={2.4} />
                                    )}
                                  </View>
                                )}
                              </React.Fragment>
                            );
                          })}

                          {!hasTwo && <View style={styles.cpSpacer} />}
                        </View>

                        {!isLastRow && (
                          <View
                            style={[
                              styles.turnConnectorRow,
                              turnOnRight
                                ? { justifyContent: 'flex-end' }
                                : { justifyContent: 'flex-start' },
                            ]}
                          >
                            <View style={styles.turnConnectorColumn}>
                              <View
                                style={[
                                  styles.turnStem,
                                  { backgroundColor: theme.primaryBorder },
                                ]}
                              />
                              <ArrowDown size={15} color={theme.primary} strokeWidth={2.4} />
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}

                  <View style={styles.flagConnectorWrap}>
                    <ArrowDown size={15} color={theme.primary} strokeWidth={2.3} />
                  </View>

                  <View style={styles.flagRow}>
                    <View style={[styles.flagBadge, styles.endFlagBadge]}>
                      <Flag size={13} color="#1D4ED8" strokeWidth={2.4} />
                      <Text style={[styles.flagLabel, { color: '#1D4ED8' }]}>
                        END • {stops[stops.length - 1].name}
                      </Text>
                    </View>
                  </View>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A' },
  headerSubtitle: { fontSize: 12.5, color: '#64748B', fontWeight: '500', marginTop: 1 },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  scrollContent: { paddingHorizontal: 16, gap: 14 },
  centerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: { fontSize: 13.5, fontWeight: '600', color: '#64748B' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 26,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconBox: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13.5, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  busCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  busTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  busIconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  busNumber: { fontSize: 19, fontWeight: '800', color: '#0F172A' },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: { fontSize: 10.5, fontWeight: '800' },
  routeName: { fontSize: 13, color: '#475569', fontWeight: '500', marginTop: 2 },
  stopsInfoRow: { flexDirection: 'row', gap: 10 },
  stopInfoBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
  },
  stopInfoLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  stopInfoVal: { fontSize: 13.5, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  driverLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  driverName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  conductorName: { fontSize: 12, color: '#64748B', marginTop: 1 },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  callBtnText: { fontSize: 12.5, fontWeight: '800' },
  snakeContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  snakeHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  snakeTitle: { flex: 1, fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
  currentPill: {
    fontSize: 11.5,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  noStopsText: { fontSize: 13, color: '#64748B', textAlign: 'center', paddingVertical: 14 },
  snakeBoard: { paddingTop: 4 },
  flagRow: { alignItems: 'center' },
  flagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  startFlagBadge: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  endFlagBadge: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
  flagLabel: { fontSize: 12, fontWeight: '800' },
  flagConnectorWrap: { alignItems: 'center', paddingVertical: 6 },
  snakeRowGroup: { marginBottom: 2 },
  snakeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cpNode: {
    flex: 1,
    borderRadius: 14,
    padding: 11,
    minHeight: 72,
    justifyContent: 'space-between',
    gap: 6,
  },
  cpNodeDone: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#86EFAC' },
  cpNodePending: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  cpSpacer: { flex: 1 },
  cpTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  cpIndexBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cpIndexText: { fontSize: 11, fontWeight: '800', color: '#334155' },
  cpTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  cpTagText: { fontSize: 9, fontWeight: '800', color: '#FFFFFF' },
  myStopTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
  },
  myStopTagText: { fontSize: 9, fontWeight: '800', color: '#B45309' },
  cpTimeText: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  cpName: { fontSize: 13, fontWeight: '700', color: '#0F172A', lineHeight: 17 },
  horizontalConnector: { width: 20, alignItems: 'center', justifyContent: 'center' },
  turnConnectorRow: { flexDirection: 'row', paddingHorizontal: '20%', paddingVertical: 4 },
  turnConnectorColumn: { alignItems: 'center' },
  turnStem: { width: 2, height: 10 },
});
