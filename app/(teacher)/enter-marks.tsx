import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react-native';
import { HomeroomMarksEntry } from '@/components/teacher/HomeroomMarksEntry';
import { teacherService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showAppAlert } from '@/store/dialogStore';

export default function EnterMarksScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [hasUnsavedMarks, setHasUnsavedMarks] = useState(false);

  const handleAttemptExit = useCallback(() => {
    if (!hasUnsavedMarks) {
      router.back();
      return;
    }
    showAppAlert(
      'Discard Unsaved Marks?',
      'You have unsaved student marks or remarks. Exit without saving?',
      [
        { text: 'Stay & Save', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => router.back(),
        },
      ]
    );
  }, [hasUnsavedMarks, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (hasUnsavedMarks) {
        handleAttemptExit();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [handleAttemptExit, hasUnsavedMarks]);

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      facultyBundleQuery.isFetched &&
      !facultyBundleQuery.data?.teacher,
  });

  const dashboard = dashboardQuery.data;

  const handleRefresh = async () => {
    await Promise.all([
      facultyBundleQuery.refetch(),
      ...(facultyBundleQuery.data?.teacher ? [] : [dashboardQuery.refetch()]),
      queryClient.invalidateQueries({ queryKey: ['institutional-examinations'] }),
      queryClient.invalidateQueries({ queryKey: ['homeroom-subjects'] }),
      queryClient.invalidateQueries({ queryKey: ['homeroom-students'] }),
      queryClient.invalidateQueries({ queryKey: ['class-exam-marks'] }),
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topHeader}>
        <Pressable onPress={handleAttemptExit} style={styles.headerBackCircle}>
          <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
        </Pressable>
        <View style={styles.headerTitleTextGroup}>
          <Text style={styles.headerTitle}>Enter Homeroom Marks</Text>
          <Text style={styles.headerSubtitle}>
            Select exam, choose class subject & grade your roster
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void handleRefresh()}
          />
        }
      >
        <HomeroomMarksEntry
          userId={user?.userId}
          institutionId={user?.tenantId}
          evaluatorName={
            user ? `${user.firstName} ${user.lastName}`.trim() : dashboard?.teacher?.full_name
          }
          dashboard={dashboard}
          onDirtyChange={setHasUnsavedMarks}
        />
        <View style={{ height: 48 }} />
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerBackCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
});
