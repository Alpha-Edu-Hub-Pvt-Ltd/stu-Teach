import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bus,
  Check,
  Clock,
  Flag,
  LogOut,
  MapPin,
  Navigation,
  Play,
  RotateCcw,
  Square,
  User,
  X,
} from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useBrandTheme } from '@/components/ui/BrandTheme';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { useLogout } from '@/hooks/useLogout';
import { transportService } from '@/services/transport';
import { useAuthStore } from '@/store/authStore';
import { showAppAlert } from '@/store/dialogStore';
import { useDriverStore } from '@/store/driverStore';
import { showSuccessToast } from '@/store/toastStore';
import { BusRouteItem, BusStopItem, DriverBusItem } from '@/types/api';
import { haptics } from '@/utils/haptics';

interface NormalizedCheckpoint {
  index: number;
  name: string;
  time?: string;
}

function normalizeStops(route?: BusRouteItem | null): NormalizedCheckpoint[] {
  if (!route || !Array.isArray(route.stops)) return [];
  return route.stops
    .map((raw, idx) => {
      if (typeof raw === 'string') {
        const clean = raw.trim();
        return clean ? { index: idx, name: clean } : null;
      }
      if (raw && typeof raw === 'object') {
        const obj = raw as BusStopItem;
        const name = String(obj.name || obj.stop_name || obj.label || '').trim();
        if (!name) return null;
        const time = obj.time || obj.eta || undefined;
        return { index: idx, name, time };
      }
      return null;
    })
    .filter((item): item is NormalizedCheckpoint => item !== null);
}

export default function DriverHomeScreen() {
  const theme = useBrandTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { logout } = useLogout();

  const selectedBusId = useDriverStore((s) => s.selectedBusId);
  const selectedRouteId = useDriverStore((s) => s.selectedRouteId);
  const hydrateSelection = useDriverStore((s) => s.hydrateSelection);
  const selectBus = useDriverStore((s) => s.selectBus);
  const selectRoute = useDriverStore((s) => s.selectRoute);

  const [tripType, setTripType] = useState<'MORNING_PICKUP' | 'AFTERNOON_DROP'>('MORNING_PICKUP');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileSection, setProfileSection] = useState<'MENU' | 'PROFILE' | 'TRIPS'>('MENU');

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

  const buses = useMemo(
    () => (Array.isArray(busesQuery.data?.buses) ? busesQuery.data.buses : []),
    [busesQuery.data]
  );
  const myTrips = useMemo(
    () => (Array.isArray(busesQuery.data?.myTrips) ? busesQuery.data.myTrips : []),
    [busesQuery.data]
  );
  const driverInstitutionName =
    busesQuery.data?.institutionName || user?.institutionName || 'Not set';

  // Auto-select assigned bus only if nothing is selected yet and backend marks one as assigned
  useEffect(() => {
    if (selectedBusId || buses.length === 0) return;
    const assigned = buses.find((b) => b.isAssignedToMe);
    if (assigned) {
      void selectBus(assigned.id, assigned.routes[0]?.id ?? null);
    }
  }, [buses, selectBus, selectedBusId]);

  const selectedBus: DriverBusItem | null = useMemo(
    () => buses.find((b) => b.id === selectedBusId) ?? null,
    [buses, selectedBusId]
  );

  const activeTrip = selectedBus?.activeTrip ?? null;
  const isTripActive =
    activeTrip?.status === 'IN_PROGRESS' || activeTrip?.status === 'EMERGENCY';

  const activeRoute: BusRouteItem | null = useMemo(() => {
    if (!selectedBus || selectedBus.routes.length === 0) return null;
    if (activeTrip?.route_id) {
      const tripRoute = selectedBus.routes.find((r) => r.id === activeTrip.route_id);
      if (tripRoute) return tripRoute;
    }
    if (selectedRouteId) {
      const picked = selectedBus.routes.find((r) => r.id === selectedRouteId);
      if (picked) return picked;
    }
    return selectedBus.routes[0] ?? null;
  }, [activeTrip, selectedBus, selectedRouteId]);

  const checkpoints = useMemo(() => normalizeStops(activeRoute), [activeRoute]);

  const completedNames = useMemo(() => {
    const set = new Set<string>();
    const stops = activeTrip?.stops_completed;
    if (Array.isArray(stops)) {
      for (const s of stops) {
        const name = String(s?.name || '').trim().toLowerCase();
        if (name) set.add(name);
      }
    }
    return set;
  }, [activeTrip?.stops_completed]);

  const completedTimes = useMemo(() => {
    const map = new Map<string, string>();
    const stops = activeTrip?.stops_completed;
    if (Array.isArray(stops)) {
      for (const s of stops) {
        const key = String(s?.name || '').trim().toLowerCase();
        if (key && s?.at) {
          const d = new Date(s.at);
          if (!Number.isNaN(d.getTime())) {
            map.set(
              key,
              d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
            );
          }
        }
      }
    }
    return map;
  }, [activeTrip?.stops_completed]);

  const currentCheckpointLower = String(activeTrip?.current_checkpoint || '').trim().toLowerCase();

  const nextCheckpoint = useMemo(() => {
    if (!isTripActive || checkpoints.length === 0) return null;
    return (
      checkpoints.find((cp) => !completedNames.has(cp.name.toLowerCase())) ?? null
    );
  }, [checkpoints, completedNames, isTripActive]);

  // Pair checkpoints into 2-column snake rows (even row L->R, odd row R->L)
  const snakeRows = useMemo(() => {
    const rows: { rowIndex: number; isReversed: boolean; items: NormalizedCheckpoint[] }[] = [];
    for (let i = 0; i < checkpoints.length; i += 2) {
      const slice = checkpoints.slice(i, i + 2);
      const rowIndex = Math.floor(i / 2);
      const isReversed = rowIndex % 2 === 1;
      rows.push({
        rowIndex,
        isReversed,
        items: isReversed ? [...slice].reverse() : slice,
      });
    }
    return rows;
  }, [checkpoints]);

  const actionMutation = useMutation({
    mutationFn: transportService.performConductorAction,
    onSuccess: (_trip, vars) => {
      void haptics.success();
      void queryClient.invalidateQueries({ queryKey: ['driver-conductor-buses'] });
      if (vars.action === 'start_trip') {
        showSuccessToast('Trip started');
      } else if (vars.action === 'checkpoint') {
        showSuccessToast(`Updated: ${vars.checkpoint_name}`);
      } else if (vars.action === 'end_trip') {
        showSuccessToast('Trip completed');
      } else if (vars.action === 'sos') {
        showAppAlert('SOS Alert Sent', 'Emergency alert has been logged for school administration.');
      }
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert(
        'Action Failed',
        err instanceof Error ? err.message : 'Unable to update bus status.'
      );
    },
  });

  const handleStartTrip = () => {
    if (!selectedBus) return;
    void haptics.impact('medium');
    const firstCheckpoint = checkpoints[0]?.name || 'Trip Started';
    actionMutation.mutate({
      action: 'start_trip',
      bus_id: selectedBus.id,
      route_id: activeRoute?.id ?? null,
      trip_type: tripType,
      checkpoint_name: firstCheckpoint,
    });
  };

  const handleCheckpointTap = (cpName: string) => {
    if (!selectedBus) return;
    if (!isTripActive) {
      showAppAlert('Trip Not Started', 'Start the trip first before marking checkpoints.');
      return;
    }
    void haptics.impact('light');
    actionMutation.mutate({
      action: 'checkpoint',
      bus_id: selectedBus.id,
      checkpoint_name: cpName,
    });
  };

  const handleEndTrip = () => {
    if (!selectedBus) return;
    showAppAlert('End Trip?', 'Mark this bus trip as completed?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End Trip',
        style: 'destructive',
        onPress: () => {
          const lastStop = checkpoints[checkpoints.length - 1]?.name || 'Trip Completed';
          actionMutation.mutate({
            action: 'end_trip',
            bus_id: selectedBus.id,
            checkpoint_name: lastStop,
          });
        },
      },
    ]);
  };

  const handleSos = () => {
    if (!selectedBus) return;
    showAppAlert(
      'Send Emergency SOS?',
      `This will immediately flag ${selectedBus.bus_number} as EMERGENCY for school administration.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send SOS',
          style: 'destructive',
          onPress: () => {
            actionMutation.mutate({
              action: 'sos',
              bus_id: selectedBus.id,
              notes: 'Emergency / Breakdown reported from Driver App',
            });
          },
        },
      ]
    );
  };

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  const driverDisplayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || 'Driver';

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <BrandScreenBackground role="DRIVER" />

      {/* Top Yellow Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: headerTopPadding,
            borderBottomColor: theme.driverBorder,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <View style={[styles.headerBadge, { backgroundColor: theme.driverSoft, borderColor: theme.driverBorder }]}>
            <Bus size={18} color={theme.driverDark} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {driverDisplayName}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {selectedBus ? `Selected Bus: ${selectedBus.bus_number}` : 'No bus selected yet'}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <AnimatedPressable
            onPress={() => {
              void haptics.selection();
              void busesQuery.refetch();
            }}
            style={styles.iconBtn}
            accessibilityLabel="Refresh"
          >
            {busesQuery.isRefetching ? (
              <ActivityIndicator size="small" color={theme.driverDark} />
            ) : (
              <RotateCcw size={18} color={theme.driverDark} strokeWidth={2.2} />
            )}
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => {
              void haptics.selection();
              setProfileSection('MENU');
              setProfileMenuOpen(true);
            }}
            style={[
              styles.profileCircleBtn,
              { backgroundColor: theme.driverPrimary, borderColor: theme.driverDark },
            ]}
            accessibilityLabel="Driver menu"
          >
            <User size={18} color="#FFFFFF" strokeWidth={2.4} />
          </AnimatedPressable>
        </View>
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
                : 'Unable to load transport schedule. Pull down to retry.'
            }
            onRetry={() => void busesQuery.refetch()}
          />
        ) : null}

        {busesQuery.isLoading ? (
          <View style={styles.centerCard}>
            <ActivityIndicator size="large" color={theme.driverPrimary} />
            <Text style={styles.loadingText}>Loading assigned bus & route...</Text>
          </View>
        ) : !selectedBus ? (
          <View style={[styles.emptyCard, { borderColor: theme.driverBorder }]}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.driverSoft }]}>
              <Bus size={30} color={theme.driverDark} strokeWidth={2} />
            </View>
            <Text style={styles.emptyTitle}>No Bus Selected</Text>
            <Text style={styles.emptySubtitle}>
              Open the Buses tab to view bus profiles and choose the bus you are driving today.
            </Text>
            <AnimatedPressable
              onPress={() => {
                void haptics.selection();
                router.push('/(driver)/(tabs)/buses' as never);
              }}
              style={[styles.primaryYellowBtn, { backgroundColor: theme.driverPrimary }]}
            >
              <Bus size={17} color="#FFFFFF" strokeWidth={2.3} />
              <Text style={styles.primaryYellowBtnText}>Select a Bus</Text>
            </AnimatedPressable>
          </View>
        ) : (
          <>
            {/* Selected Bus Summary & Trip Controls */}
            <View style={[styles.busCard, { borderColor: theme.driverBorder }]}>
              <View style={styles.busCardTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.busNumberRow}>
                    <Text style={styles.busNumberText}>{selectedBus.bus_number}</Text>
                    <View
                      style={[
                        styles.statusPill,
                        activeTrip?.status === 'EMERGENCY'
                          ? styles.statusPillEmergency
                          : isTripActive
                            ? { backgroundColor: theme.driverSoft, borderColor: theme.driverBorder }
                            : styles.statusPillIdle,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          activeTrip?.status === 'EMERGENCY'
                            ? { color: '#B91C1C' }
                            : isTripActive
                              ? { color: theme.driverDark }
                              : { color: '#64748B' },
                        ]}
                      >
                        {activeTrip?.status === 'EMERGENCY'
                          ? 'EMERGENCY'
                          : isTripActive
                            ? 'TRIP LIVE'
                            : 'IDLE'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.busMetaText}>
                    {activeRoute ? activeRoute.route_name : 'No route assigned'}
                    {isTripActive && activeTrip?.current_checkpoint
                      ? ` • At: ${activeTrip.current_checkpoint}`
                      : ''}
                  </Text>
                </View>

                <Pressable
                  onPress={() => router.push('/(driver)/(tabs)/buses' as never)}
                  style={[styles.switchBusBtn, { backgroundColor: theme.driverSoft }]}
                >
                  <Text style={[styles.switchBusText, { color: theme.driverDark }]}>Switch</Text>
                </Pressable>
              </View>

              {/* Route Switcher if Bus has >1 route */}
              {selectedBus.routes.length > 1 && !isTripActive && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.routeChipsRow}
                >
                  {selectedBus.routes.map((rt) => {
                    const isSelected = activeRoute?.id === rt.id;
                    return (
                      <Pressable
                        key={rt.id}
                        onPress={() => {
                          void haptics.selection();
                          void selectRoute(rt.id);
                        }}
                        style={[
                          styles.routeChip,
                          isSelected && {
                            backgroundColor: theme.driverPrimary,
                            borderColor: theme.driverPrimary,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.routeChipText,
                            isSelected && { color: '#FFFFFF' },
                          ]}
                        >
                          {rt.route_name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              {/* Trip Type & Start/End/SOS */}
              {!isTripActive ? (
                <View style={styles.tripSetupWrap}>
                  <View style={styles.tripTypeRow}>
                    {(['MORNING_PICKUP', 'AFTERNOON_DROP'] as const).map((t) => {
                      const active = tripType === t;
                      return (
                        <Pressable
                          key={t}
                          onPress={() => {
                            void haptics.selection();
                            setTripType(t);
                          }}
                          style={[
                            styles.tripTypePill,
                            active && {
                              backgroundColor: theme.driverSoft,
                              borderColor: theme.driverPrimary,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.tripTypeText,
                              active && { color: theme.driverDark, fontWeight: '700' },
                            ]}
                          >
                            {t === 'MORNING_PICKUP' ? 'Morning Pickup' : 'Afternoon Drop'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <AnimatedPressable
                    onPress={handleStartTrip}
                    disabled={actionMutation.isPending}
                    style={[styles.primaryYellowBtn, { backgroundColor: theme.driverPrimary }]}
                  >
                    {actionMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Play size={17} color="#FFFFFF" strokeWidth={2.4} />
                        <Text style={styles.primaryYellowBtnText}>Start Trip</Text>
                      </>
                    )}
                  </AnimatedPressable>
                </View>
              ) : (
                <View style={styles.activeControlsWrap}>
                  {nextCheckpoint ? (
                    <AnimatedPressable
                      onPress={() => handleCheckpointTap(nextCheckpoint.name)}
                      disabled={actionMutation.isPending}
                      style={[styles.primaryYellowBtn, { backgroundColor: theme.driverPrimary }]}
                    >
                      {actionMutation.isPending ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Navigation size={16} color="#FFFFFF" strokeWidth={2.3} />
                          <Text style={styles.primaryYellowBtnText} numberOfLines={1}>
                            Mark Next: {nextCheckpoint.name}
                          </Text>
                        </>
                      )}
                    </AnimatedPressable>
                  ) : null}

                  <View style={styles.secondaryActionsRow}>
                    <AnimatedPressable
                      onPress={handleEndTrip}
                      disabled={actionMutation.isPending}
                      style={styles.endTripBtn}
                    >
                      <Square size={15} color="#0F172A" strokeWidth={2.3} />
                      <Text style={styles.endTripBtnText}>End Trip</Text>
                    </AnimatedPressable>

                    <AnimatedPressable
                      onPress={handleSos}
                      disabled={actionMutation.isPending}
                      style={styles.sosBtn}
                    >
                      <AlertTriangle size={15} color="#FFFFFF" strokeWidth={2.4} />
                      <Text style={styles.sosBtnText}>SOS</Text>
                    </AnimatedPressable>
                  </View>
                </View>
              )}
            </View>

            {/* Snake-Shaped Checkpoint Map */}
            <View style={[styles.snakeContainer, { borderColor: theme.driverBorder }]}>
              <View style={styles.snakeHeaderRow}>
                <MapPin size={17} color={theme.driverDark} strokeWidth={2.2} />
                <Text style={styles.snakeTitle}>Route Checkpoints</Text>
                <Text style={styles.snakeCount}>
                  {checkpoints.length} {checkpoints.length === 1 ? 'Stop' : 'Stops'}
                </Text>
              </View>

              {checkpoints.length === 0 ? (
                <Text style={styles.noStopsText}>
                  No checkpoints configured for this route yet.
                </Text>
              ) : (
                <View style={styles.snakeBoard}>
                  {/* Top Start Flag */}
                  <View style={styles.flagRow}>
                    <View style={[styles.flagBadge, styles.startFlagBadge]}>
                      <Flag size={14} color="#15803D" strokeWidth={2.4} />
                      <Text style={[styles.flagLabel, { color: '#15803D' }]}>
                        START • {checkpoints[0].name}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.flagConnectorWrap}>
                    <ArrowDown size={16} color={theme.driverDark} strokeWidth={2.3} />
                  </View>

                  {/* Snake Rows */}
                  {snakeRows.map((row, rIdx) => {
                    const hasTwo = row.items.length === 2;
                    const isLastRow = rIdx === snakeRows.length - 1;
                    const turnOnRight = !row.isReversed;

                    return (
                      <View key={row.rowIndex} style={styles.snakeRowGroup}>
                        <View style={styles.snakeRow}>
                          {row.items.map((cp, cIdx) => {
                            const keyLower = cp.name.toLowerCase();
                            const isCurrent = isTripActive && currentCheckpointLower === keyLower;
                            const isDone = isTripActive && completedNames.has(keyLower);
                            const reachedAt = completedTimes.get(keyLower);

                            return (
                              <React.Fragment key={`${cp.index}-${cp.name}`}>
                                <AnimatedPressable
                                  onPress={() => handleCheckpointTap(cp.name)}
                                  style={[
                                    styles.cpNode,
                                    isCurrent
                                      ? {
                                          backgroundColor: theme.driverSoft,
                                          borderColor: theme.driverPrimary,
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
                                          ? { backgroundColor: theme.driverPrimary }
                                          : isDone
                                            ? { backgroundColor: '#16A34A' }
                                            : { backgroundColor: '#FEF3C7' },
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
                                      <View
                                        style={[
                                          styles.cpTag,
                                          { backgroundColor: theme.driverPrimary },
                                        ]}
                                      >
                                        <Text style={styles.cpTagText}>CURRENT</Text>
                                      </View>
                                    ) : reachedAt ? (
                                      <Text style={styles.cpTimeText}>{reachedAt}</Text>
                                    ) : cp.time ? (
                                      <Text style={styles.cpTimeText}>{cp.time}</Text>
                                    ) : null}
                                  </View>

                                  <Text style={styles.cpName} numberOfLines={2}>
                                    {cp.name}
                                  </Text>
                                </AnimatedPressable>

                                {hasTwo && cIdx === 0 && (
                                  <View style={styles.horizontalConnector}>
                                    {row.isReversed ? (
                                      <ArrowLeft size={16} color={theme.driverDark} strokeWidth={2.4} />
                                    ) : (
                                      <ArrowRight size={16} color={theme.driverDark} strokeWidth={2.4} />
                                    )}
                                  </View>
                                )}
                              </React.Fragment>
                            );
                          })}

                          {!hasTwo && <View style={styles.cpSpacer} />}
                        </View>

                        {/* Serpentine vertical U-turn connector to next row */}
                        {!isLastRow && (
                          <View
                            style={[
                              styles.turnConnectorRow,
                              turnOnRight ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' },
                            ]}
                          >
                            <View style={styles.turnConnectorColumn}>
                              <View
                                style={[
                                  styles.turnStem,
                                  { backgroundColor: theme.driverBorder },
                                ]}
                              />
                              <ArrowDown size={16} color={theme.driverDark} strokeWidth={2.4} />
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}

                  <View style={styles.flagConnectorWrap}>
                    <ArrowDown size={16} color={theme.driverDark} strokeWidth={2.3} />
                  </View>

                  {/* Bottom End Flag */}
                  <View style={styles.flagRow}>
                    <View style={[styles.flagBadge, styles.endFlagBadge]}>
                      <Flag size={14} color="#B45309" strokeWidth={2.4} />
                      <Text style={[styles.flagLabel, { color: '#92400E' }]}>
                        END • {checkpoints[checkpoints.length - 1].name}
                      </Text>
                    </View>
                  </View>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Circular Profile Menu Modal (Profile | My Trips | Logout) */}
      {profileMenuOpen && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setProfileMenuOpen(false)}
        >
          <View style={styles.menuOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setProfileMenuOpen(false)}
            />
            <View
              style={[
                styles.menuSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 24) },
              ]}
            >
              <View style={styles.menuHeader}>
                <View style={[styles.menuAvatar, { backgroundColor: theme.driverSoft }]}>
                  <User size={22} color={theme.driverDark} strokeWidth={2.3} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuTitle} numberOfLines={1}>
                    {driverDisplayName}
                  </Text>
                  <Text style={styles.menuSub} numberOfLines={1}>
                    {user?.email || 'Driver Account'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setProfileMenuOpen(false)}
                  style={styles.menuCloseBtn}
                  hitSlop={10}
                >
                  <X size={18} color="#475569" strokeWidth={2.4} />
                </Pressable>
              </View>

              {profileSection === 'MENU' && (
                <View style={styles.menuList}>
                  <Pressable
                    onPress={() => {
                      void haptics.selection();
                      setProfileSection('PROFILE');
                    }}
                    style={styles.menuRow}
                  >
                    <View style={[styles.menuRowIcon, { backgroundColor: theme.driverSoft }]}>
                      <User size={17} color={theme.driverDark} />
                    </View>
                    <Text style={styles.menuRowText}>Profile</Text>
                    <ArrowRight size={16} color="#94A3B8" />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      void haptics.selection();
                      setProfileSection('TRIPS');
                    }}
                    style={styles.menuRow}
                  >
                    <View style={[styles.menuRowIcon, { backgroundColor: theme.driverSoft }]}>
                      <Clock size={17} color={theme.driverDark} />
                    </View>
                    <Text style={styles.menuRowText}>My Trips ({myTrips.length})</Text>
                    <ArrowRight size={16} color="#94A3B8" />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setProfileMenuOpen(false);
                      void logout();
                    }}
                    style={[styles.menuRow, styles.menuRowDanger]}
                  >
                    <View style={[styles.menuRowIcon, { backgroundColor: '#FEE2E2' }]}>
                      <LogOut size={17} color="#DC2626" />
                    </View>
                    <Text style={[styles.menuRowText, { color: '#DC2626' }]}>Logout</Text>
                  </Pressable>
                </View>
              )}

              {profileSection === 'PROFILE' && (
                <View style={styles.subSection}>
                  <Pressable
                    onPress={() => setProfileSection('MENU')}
                    style={styles.backLink}
                  >
                    <ArrowLeft size={15} color={theme.driverDark} />
                    <Text style={[styles.backLinkText, { color: theme.driverDark }]}>Back</Text>
                  </Pressable>
                  <View style={styles.profileCard}>
                    <Text style={styles.profileLabel}>Name</Text>
                    <Text style={styles.profileValue}>{driverDisplayName}</Text>
                    <Text style={styles.profileLabel}>Email / Login ID</Text>
                    <Text style={styles.profileValue}>{user?.email || 'Not set'}</Text>
                    <Text style={styles.profileLabel}>Selected Bus</Text>
                    <Text style={styles.profileValue}>
                      {selectedBus ? selectedBus.bus_number : 'Not selected'}
                    </Text>
                    <Text style={styles.profileLabel}>Institution</Text>
                    <Text style={styles.profileValue}>
                      {driverInstitutionName}
                    </Text>
                  </View>
                </View>
              )}

              {profileSection === 'TRIPS' && (
                <View style={styles.subSection}>
                  <Pressable
                    onPress={() => setProfileSection('MENU')}
                    style={styles.backLink}
                  >
                    <ArrowLeft size={15} color={theme.driverDark} />
                    <Text style={[styles.backLinkText, { color: theme.driverDark }]}>Back</Text>
                  </Pressable>
                  <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
                    {myTrips.length === 0 ? (
                      <Text style={styles.emptyTripsText}>No trips recorded yet.</Text>
                    ) : (
                      <View style={{ gap: 8 }}>
                        {myTrips.map((tr) => (
                          <View key={tr.id} style={styles.tripHistoryCard}>
                            <View style={styles.tripHistoryTop}>
                              <Text style={styles.tripHistoryBus}>{tr.bus_number}</Text>
                              <Text style={styles.tripHistoryStatus}>{tr.status}</Text>
                            </View>
                            <Text style={styles.tripHistoryMeta}>
                              {tr.trip_type === 'AFTERNOON_DROP' ? 'Afternoon Drop' : 'Morning Pickup'}
                              {tr.current_checkpoint ? ` • ${tr.current_checkpoint}` : ''}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </ScrollView>
                </View>
              )}
            </View>
          </View>
        </Modal>
      )}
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
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#713F12',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  profileCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  menuSub: { fontSize: 12.5, color: '#64748B', marginTop: 1 },
  menuCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuList: { gap: 8 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  menuRowDanger: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  menuRowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
  subSection: { gap: 10 },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backLinkText: { fontSize: 13, fontWeight: '700' },
  profileCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
    gap: 4,
  },
  profileLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78716C',
    textTransform: 'uppercase',
    marginTop: 6,
  },
  profileValue: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  emptyTripsText: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 18,
  },
  tripHistoryCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 12,
    gap: 3,
  },
  tripHistoryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tripHistoryBus: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  tripHistoryStatus: { fontSize: 11, fontWeight: '800', color: '#A16207' },
  tripHistoryMeta: { fontSize: 12.5, color: '#475569' },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  centerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 6,
  },
  busCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  busCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  busNumberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  busNumberText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillIdle: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  statusPillEmergency: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  busMetaText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
    marginTop: 3,
  },
  switchBusBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  switchBusText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  routeChipsRow: {
    gap: 8,
  },
  routeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  routeChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  tripSetupWrap: {
    gap: 10,
  },
  tripTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tripTypePill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  tripTypeText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  primaryYellowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  primaryYellowBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  activeControlsWrap: {
    gap: 10,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  endTripBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  endTripBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  sosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: '#DC2626',
  },
  sosBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  snakeContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  snakeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  snakeTitle: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  snakeCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#854D0E',
    backgroundColor: '#FEF9C3',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  noStopsText: {
    fontSize: 13.5,
    color: '#64748B',
    paddingVertical: 12,
    textAlign: 'center',
  },
  snakeBoard: {
    paddingTop: 4,
  },
  flagRow: {
    alignItems: 'center',
  },
  flagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  startFlagBadge: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  endFlagBadge: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  flagLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  flagConnectorWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  snakeRowGroup: {
    marginBottom: 2,
  },
  snakeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cpNode: {
    flex: 1,
    borderRadius: 14,
    padding: 11,
    minHeight: 74,
    justifyContent: 'space-between',
    gap: 6,
  },
  cpNodeDone: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  cpNodePending: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  cpSpacer: {
    flex: 1,
  },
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
  cpIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#713F12',
  },
  cpTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  cpTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cpTimeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
  },
  cpName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 17,
  },
  horizontalConnector: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turnConnectorRow: {
    flexDirection: 'row',
    paddingHorizontal: '20%',
    paddingVertical: 4,
  },
  turnConnectorColumn: {
    alignItems: 'center',
  },
  turnStem: {
    width: 2,
    height: 10,
  },
});
