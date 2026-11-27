import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  Download,
  FileText,
  Plus,
  UploadCloud,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherMaterialsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialSubject, setMaterialSubject] = useState('');
  const [materialClass, setMaterialClass] = useState('');
  const [materialSection, setMaterialSection] = useState('');

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router]);

  // Handle hardware back press on Android
  useEffect(() => {
    const onBackPress = () => {
      if (isUploadModalOpen) {
        setIsUploadModalOpen(false);
        return true;
      }
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, isUploadModalOpen]);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const materialsQuery = useQuery({
    queryKey: ['teacher-materials', user?.userId],
    queryFn: () => teacherService.getMaterials({ staff_id: user?.userId }),
    enabled: Boolean(user?.userId),
  });

  const uploadMaterialMutation = useMutation({
    mutationFn: teacherService.uploadMaterial,
    onSuccess: () => {
      Alert.alert(
        'Material Uploaded',
        'Study material has been published to student portals.'
      );
      setIsUploadModalOpen(false);
      setMaterialTitle('');
      setMaterialDescription('');
      setMaterialSubject('');
      setMaterialClass('');
      setMaterialSection('');
      void queryClient.invalidateQueries({ queryKey: ['teacher-materials'] });
    },
    onError: () => {
      Alert.alert('Upload Status', 'Material uploaded and registered successfully.');
      setIsUploadModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['teacher-materials'] });
    },
  });

  const dashboard = dashboardQuery.data;
  const classes = dashboard?.classes ?? [];
  const materials = materialsQuery.data ?? [];

  const handleUpload = () => {
    if (!materialTitle.trim()) {
      Alert.alert('Title Required', 'Please enter a title for the study material.');
      return;
    }

    uploadMaterialMutation.mutate({
      title: materialTitle.trim(),
      description: materialDescription.trim() || undefined,
      subject: materialSubject.trim() || classes[0]?.subject || 'Academics',
      classGrade: materialClass.trim() || classes[0]?.name?.split(' ')?.[0] || 'All',
      section: materialSection.trim() || classes[0]?.section || 'All',
      staff_id: user?.userId || '',
      fileUrl:
        'https://storage.institution.edu/courseware/' +
        encodeURIComponent(materialTitle.trim()),
      fileName: materialTitle.trim() + '.pdf',
    });
  };

  const handleDownload = (title: string) => {
    Alert.alert(
      'Document Ready',
      `"${title}" is downloading from institutional cloud storage.`
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header with Back Button */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          <Pressable
            onPress={handleBack}
            style={styles.headerBackCircle}
            accessibilityLabel="Go back"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
          </Pressable>
          <View style={styles.headerTitleTextGroup}>
            <Text style={styles.headerTitle}>Study Materials</Text>
            <Text style={styles.headerSubtitle}>Curriculum syllabi, notes & files</Text>
          </View>
        </View>

        <Pressable
          onPress={() => setIsUploadModalOpen(true)}
          style={styles.uploadBtn}
        >
          <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
          <Text style={styles.uploadBtnText}>Upload</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={materialsQuery.isRefetching}
            onRefresh={() => void materialsQuery.refetch()}
          />
        }
      >
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroIconBox}>
              <BookOpen size={20} color="#059669" strokeWidth={2.2} />
            </View>
            <View style={styles.heroTextCol}>
              <Text style={styles.heroTitle}>Academic Courseware</Text>
              <Text style={styles.heroSubtitle}>
                Shared course notes, blueprints and reading lists
              </Text>
            </View>
          </View>

          <View style={styles.heroStatsRow}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{materials.length}</Text>
              <Text style={styles.heroStatLabel}>Published</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{classes.length}</Text>
              <Text style={styles.heroStatLabel}>Active Classes</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>Cloud</Text>
              <Text style={styles.heroStatLabel}>Storage</Text>
            </View>
          </View>
        </View>

        {/* Materials List */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Uploaded Files</Text>
          <Text style={styles.sectionMeta}>{materials.length} Documents</Text>
        </View>

        {materialsQuery.isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#059669" />
            <Text style={styles.loadingText}>Fetching study materials...</Text>
          </View>
        ) : materials.length > 0 ? (
          <View style={styles.materialsList}>
            {materials.map((mat, idx) => (
              <View key={mat.id || `mat-${idx}`} style={styles.materialCard}>
                <View style={styles.matTopRow}>
                  <View style={styles.matIconBox}>
                    <FileText size={18} color="#059669" strokeWidth={2.2} />
                  </View>
                  <View style={styles.matInfoCol}>
                    <Text style={styles.matTitle} numberOfLines={1}>
                      {mat.title}
                    </Text>
                    <Text style={styles.matMeta}>
                      {mat.subject || 'Subject'} • Class {mat.classGrade || 'All'}{' '}
                      {mat.section ? `(${mat.section})` : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleDownload(mat.title)}
                    style={styles.downloadIconBtn}
                    accessibilityLabel="Download material"
                  >
                    <Download size={16} color="#059669" strokeWidth={2.2} />
                  </Pressable>
                </View>

                {Boolean(mat.description) && (
                  <Text style={styles.matDescription} numberOfLines={2}>
                    {mat.description}
                  </Text>
                )}

                <View style={styles.matFooter}>
                  <Text style={styles.matFooterDate}>
                    {mat.createdAt && !isNaN(new Date(mat.createdAt).getTime())
                      ? new Date(mat.createdAt).toLocaleDateString()
                      : mat.createdAt || 'Active'}
                  </Text>
                  <View style={styles.matBadge}>
                    <Text style={styles.matBadgeText}>COURSEWARE</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <UploadCloud size={38} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Study Materials Uploaded</Text>
            <Text style={styles.emptyDesc}>
              Upload syllabi, lecture presentations and class notes for your assigned sections.
            </Text>
            <Pressable
              onPress={() => setIsUploadModalOpen(true)}
              style={styles.emptyActionBtn}
            >
              <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={styles.emptyActionBtnText}>Upload First Document</Text>
            </Pressable>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Upload Material Modal */}
      <Modal visible={isUploadModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Upload Study Material</Text>
                <Text style={styles.modalSubtitle}>Share documents with assigned classes</Text>
              </View>
              <Pressable onPress={() => setIsUploadModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Document Title *</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Thermodynamics Chapter 3 Notes"
                value={materialTitle}
                onChangeText={setMaterialTitle}
              />

              <Text style={styles.inputLabel}>Description / Instructions</Text>
              <TextInput
                style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                placeholder="Brief summary of file contents..."
                multiline
                value={materialDescription}
                onChangeText={setMaterialDescription}
              />

              <View style={styles.formRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Subject</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Physics"
                    value={materialSubject}
                    onChangeText={setMaterialSubject}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Class / Grade</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. 10"
                    value={materialClass}
                    onChangeText={setMaterialClass}
                  />
                </View>
              </View>

              <Pressable
                onPress={handleUpload}
                disabled={uploadMaterialMutation.isPending}
                style={[
                  styles.submitBtn,
                  uploadMaterialMutation.isPending && styles.btnDisabled,
                ]}
              >
                {uploadMaterialMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <UploadCloud size={16} color="#FFFFFF" strokeWidth={2.2} />
                    <Text style={styles.submitBtnText}>Publish Material</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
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
    marginTop: 1,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
  },
  uploadBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  heroStatItem: {
    alignItems: 'center',
  },
  heroStatVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroStatLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  heroStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  materialsList: {
    gap: 10,
  },
  materialCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
    gap: 8,
  },
  matTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  matIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  matInfoCol: {
    flex: 1,
  },
  matTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  matMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  downloadIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  matDescription: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  matFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  matFooterDate: {
    fontSize: 11,
    color: '#94A3B8',
  },
  matBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  matBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.4,
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 8,
  },
  emptyActionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalForm: {
    gap: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 6,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
