import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Download,
  FileText,
  Plus,
  UploadCloud,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { dispatchPushNotification } from '@/services/notifications';
import {
  canonicalizeClassTarget,
  normalizeClassSectionKey,
} from '@/utils/classGrade';
import {
  parseClassGradeSection,
  supabaseDataService,
} from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { showAppAlert } from '@/store/dialogStore';
import {
  ALLOWED_R2_CONTENT_TYPES,
  openStoredOrExternalFile,
  StorageNotConfiguredError,
  uploadFileToR2,
} from '@/services/storage';
import { normalizeExternalUrl } from '@/utils/url';

export default function TeacherMaterialsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadStep, setUploadStep] = useState<1 | 2>(1);
  const [selectedMaterial, setSelectedMaterial] = useState<any>(null);

  const [materialTitle, setMaterialTitle] = useState('');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialSubject, setMaterialSubject] = useState('');
  const [materialSubjectId, setMaterialSubjectId] = useState<string | null>(null);
  const [materialClass, setMaterialClass] = useState('');
  const [materialSection, setMaterialSection] = useState('');
  const [materialExternalUrl, setMaterialExternalUrl] = useState('');
  const [pickedFile, setPickedFile] = useState<{
    uri: string;
    name: string;
    mimeType?: string;
    size?: number;
  } | null>(null);

  const handleBack = useCallback(() => {
    if (selectedMaterial) {
      setSelectedMaterial(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router, selectedMaterial]);

  // Handle hardware back press on Android
  useEffect(() => {
    const onBackPress = () => {
      if (selectedMaterial) {
        setSelectedMaterial(null);
        return true;
      }
      if (isUploadModalOpen) {
        if (uploadStep === 2) {
          setUploadStep(1);
          return true;
        }
        setIsUploadModalOpen(false);
        return true;
      }
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, isUploadModalOpen, selectedMaterial, uploadStep]);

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

  const resolvedInstitutionId =
    facultyBundleQuery.data?.teacher?.institution_id || user?.tenantId || '';

  const sbMaterialsQuery = useQuery({
    queryKey: ['teacher-sb-materials', user?.userId, resolvedInstitutionId],
    queryFn: () =>
      supabaseDataService.getStudyMaterialsByTeacher(user!.userId, resolvedInstitutionId),
    enabled: Boolean(user?.userId && (resolvedInstitutionId || !facultyBundleQuery.isLoading)),
    staleTime: 1000 * 60 * 10,
  });

  const materialsQuery = useQuery({
    queryKey: ['teacher-materials', user?.userId],
    queryFn: () => teacherService.getMaterials({ staff_id: user?.userId }),
    enabled: Boolean(user?.userId) && sbMaterialsQuery.isError,
  });

  const uploadMaterialMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      description?: string;
      subject: string;
      subjectId?: string | null;
      classGrade: string;
      section: string;
      staff_id: string;
      file?: { uri: string; name: string; mimeType?: string; size?: number } | null;
      externalUrl?: string;
    }) => {
      let resolvedUrl = (payload.externalUrl || '').trim();
      let resolvedFileName = payload.file?.name || `${payload.title}.pdf`;
      let fileSizeBytes = payload.file?.size;
      const ext = resolvedFileName.split('.').pop()?.toUpperCase() || 'PDF';

      if (payload.file?.uri) {
        try {
          const r2Upload = await uploadFileToR2({
            uri: payload.file.uri,
            fileName: payload.file.name,
            mimeType: payload.file.mimeType,
            fileSize: payload.file.size,
            folder: 'documents',
            institutionId: resolvedInstitutionId || undefined,
          });
          resolvedUrl = r2Upload.key;
        } catch (uploadErr) {
          if (uploadErr instanceof StorageNotConfiguredError) {
            resolvedUrl = await supabaseDataService.uploadStudyMaterialFile({
              uri: payload.file.uri,
              fileName: payload.file.name,
              mimeType: payload.file.mimeType,
              institutionId: resolvedInstitutionId || undefined,
            });
          } else {
            throw uploadErr;
          }
        }
      }

      if (!resolvedUrl) {
        throw new Error('Please attach a file or paste a document link.');
      }

      if (resolvedInstitutionId) {
        const teacherName =
          facultyBundleQuery.data?.teacher?.full_name ||
          dashboardQuery.data?.teacher?.full_name ||
          `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
          'Faculty';
        const inserted = await supabaseDataService.createStudyMaterial({
          institution_id: resolvedInstitutionId,
          uploaded_by: payload.staff_id,
          teacher_name: teacherName,
          class_grade: payload.classGrade,
          section: payload.section,
          subject: payload.subject,
          subject_id: payload.subjectId ?? null,
          title: payload.title,
          description: payload.description,
          file_url: resolvedUrl,
          file_name: resolvedFileName,
          file_size_bytes: fileSizeBytes,
          file_type: ext,
        });
        return inserted;
      }

      return teacherService.uploadMaterial({
        title: payload.title,
        description: payload.description,
        subject: payload.subject,
        classGrade: payload.classGrade,
        section: payload.section,
        staff_id: payload.staff_id,
        fileUrl: resolvedUrl,
        fileName: resolvedFileName,
      });
    },
    onSuccess: (_data, vars) => {
      void dispatchPushNotification({
        institutionId: resolvedInstitutionId || user?.tenantId,
        title: vars.title,
        body: `New study material • ${vars.subject} • Class ${vars.classGrade}-${vars.section}`,
        category: 'homework',
        targetRoles: ['STUDENT'],
        route: '/(student)/(tabs)/academic?tab=materials',
      });
      showAppAlert(
        'Material Uploaded',
        'Study material is now live on student portals.'
      );
      setIsUploadModalOpen(false);
      setUploadStep(1);
      setMaterialTitle('');
      setMaterialDescription('');
      setMaterialSubject('');
      setMaterialSubjectId(null);
      setMaterialClass('');
      setMaterialSection('');
      setMaterialExternalUrl('');
      setPickedFile(null);
      void queryClient.invalidateQueries({ queryKey: ['teacher-sb-materials'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-materials'] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
    },
    onError: (err: unknown) => {
      showAppAlert(
        'Upload Failed',
        err instanceof Error ? err.message : 'Unable to upload study material right now.'
      );
    },
  });

  const dashboard = dashboardQuery.data;
  const bundle = facultyBundleQuery.data;
  const classes = useMemo(() => {
    const base = dashboard?.classes ?? [];
    const bundleClasses = bundle?.assigned_classes ?? [];
    const byKey = new Map<string, (typeof base)[number]>();

    const upsert = (entry: (typeof base)[number]) => {
      const key = normalizeClassSectionKey(entry.class_grade, entry.section, entry.name);
      if (!key) return;
      const canonicalName = canonicalizeClassTarget(entry.class_grade, entry.section, entry.name);
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { ...entry, name: canonicalName });
      } else {
        const prefersNew =
          /^class\s+/i.test(canonicalName) && !/^class\s+/i.test(existing.name || '');
        byKey.set(key, {
          ...existing,
          name: prefersNew ? canonicalName : existing.name,
          class_grade: prefersNew ? entry.class_grade : existing.class_grade,
          studentCount: Math.max(existing.studentCount || 0, entry.studentCount || 0),
        });
      }
    };

    for (const cls of base) upsert(cls);
    for (const bc of bundleClasses) {
      upsert({
        name: canonicalizeClassTarget(bc.class_grade, bc.section, bc.class_label),
        class_grade: bc.class_grade,
        section: bc.section,
        subject: bc.subjects?.[0] || 'General',
        studentCount: 0,
      });
    }
    return Array.from(byKey.values());
  }, [bundle, dashboard]);
  const materials = useMemo(() => {
    const sbList = sbMaterialsQuery.data ?? [];
    if (sbList.length > 0) {
      return sbList.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description || '',
        subject: m.subject,
        classGrade: m.class_grade,
        section: m.section,
        fileUrl: m.file_url,
        fileName: m.file_name || m.title,
        fileType: m.file_type || 'PDF',
        createdAt: m.created_at,
      }));
    }
    return materialsQuery.data ?? [];
  }, [materialsQuery.data, sbMaterialsQuery.data]);

  const handlePickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: Array.from(ALLOWED_R2_CONTENT_TYPES),
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setPickedFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        });
        if (!materialTitle.trim()) {
          setMaterialTitle(asset.name.replace(/\.[^.]+$/, ''));
        }
      }
    } catch {
      showAppAlert('Picker Error', 'Unable to open device document picker.');
    }
  };

  const handleUpload = () => {
    if (!materialTitle.trim()) {
      showAppAlert('Title Required', 'Please enter a title for the study material.');
      return;
    }

    if (!pickedFile && !materialExternalUrl.trim()) {
      showAppAlert(
        'File Required',
        'Please attach a PDF/document from your device or enter a valid file link.'
      );
      return;
    }

    const parsedFallback = parseClassGradeSection(materialClass || classes[0]?.name);
    const resolvedGrade =
      (materialClass ? parsedFallback.classGrade || materialClass.trim() : '') ||
      classes[0]?.class_grade ||
      parsedFallback.classGrade;
    const resolvedSection =
      materialSection.trim() ||
      parsedFallback.section ||
      classes[0]?.section ||
      '';

    if (!resolvedGrade) {
      showAppAlert('Class Required', 'Please select a target class for this material.');
      return;
    }

    const resolvedSubjectName = materialSubject.trim() || classes[0]?.subject || 'General';
    const resolvedSubId =
      materialSubjectId ||
      facultyBundleQuery.data?.staff_subjects?.find(
        (s) => s.subject_name?.toLowerCase() === resolvedSubjectName.toLowerCase()
      )?.subject_id ||
      facultyBundleQuery.data?.subjects_catalog?.find(
        (s) => s.name?.toLowerCase() === resolvedSubjectName.toLowerCase()
      )?.id ||
      null;

    uploadMaterialMutation.mutate({
      title: materialTitle.trim(),
      description: materialDescription.trim() || undefined,
      subject: resolvedSubjectName,
      subjectId: resolvedSubId,
      classGrade: resolvedGrade,
      section: resolvedSection,
      staff_id: user?.userId || '',
      file: pickedFile,
      externalUrl: materialExternalUrl.trim()
        ? normalizeExternalUrl(materialExternalUrl)
        : '',
    });
  };

  const handleDownload = (mat: { title: string; fileUrl?: string }) => {
    if (!mat.fileUrl) {
      showAppAlert('Unavailable', 'No file URL is attached to this document.');
      return;
    }
    void openStoredOrExternalFile(mat.fileUrl).catch((err) =>
      showAppAlert(
        'Cannot Open File',
        err instanceof Error && err.message
          ? err.message
          : 'Please check your internet connection or file link.'
      )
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
            refreshing={
              sbMaterialsQuery.isRefetching ||
              facultyBundleQuery.isRefetching ||
              materialsQuery.isRefetching
            }
            onRefresh={() => {
              void sbMaterialsQuery.refetch();
              void facultyBundleQuery.refetch();
              if ((sbMaterialsQuery.data?.length ?? 0) === 0) {
                void materialsQuery.refetch();
              }
            }}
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

        {(sbMaterialsQuery.isLoading && !sbMaterialsQuery.data) ||
        (materials.length === 0 && materialsQuery.isLoading) ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#059669" />
            <Text style={styles.loadingText}>Fetching study materials...</Text>
          </View>
        ) : materials.length > 0 ? (
          <FlatList
            data={materials}
            keyExtractor={(item, idx) => item.id || `mat-${idx}`}
            scrollEnabled={false}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            contentContainerStyle={styles.materialsList}
            renderItem={({ item: mat }) => (
              <TouchableOpacity
                style={styles.materialCard}
                activeOpacity={0.75}
                onPress={() => setSelectedMaterial(mat)}
              >
                <View style={styles.matTopRow}>
                  <View style={styles.matIconBox}>
                    <FileText size={18} color="#059669" strokeWidth={2.2} />
                  </View>
                  <View style={styles.matInfoCol}>
                    <Text style={styles.matTitle} numberOfLines={1}>
                      {mat.title}
                    </Text>
                    <Text style={styles.matMeta}>
                      {mat.subject || '—'} • Class {mat.classGrade || '—'}{' '}
                      {mat.section ? `(${mat.section})` : ''}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        handleDownload(mat);
                      }}
                      style={styles.downloadIconBtn}
                      accessibilityLabel="Download material"
                    >
                      <Download size={16} color="#059669" strokeWidth={2.2} />
                    </Pressable>
                    <ChevronRight size={14} color="#94A3B8" />
                  </View>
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
              </TouchableOpacity>
            )}
          />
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

      {/* 2-Step Upload Material Modal */}
      {isUploadModalOpen && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsUploadModalOpen(false);
          setUploadStep(1);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Upload Study Material</Text>
                <Text style={styles.modalSubtitle}>
                  Step {uploadStep} of 2: {uploadStep === 1 ? 'Document Details' : 'Target Class & Review'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setIsUploadModalOpen(false);
                  setUploadStep(1);
                }}
              >
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              style={{ maxHeight: 480 }}
            >
            {uploadStep === 1 ? (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Document Title *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Title"
                  value={materialTitle}
                  onChangeText={setMaterialTitle}
                />

                <Text style={styles.inputLabel}>Subject</Text>
                {(facultyBundleQuery.data?.staff_subjects?.length ||
                  facultyBundleQuery.data?.subjects_catalog?.length) ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, paddingBottom: 6 }}
                  >
                    {(facultyBundleQuery.data?.staff_subjects?.length
                      ? facultyBundleQuery.data.staff_subjects.map((s) => ({
                        id: s.subject_id,
                        name: s.subject_name || '',
                      }))
                      : (facultyBundleQuery.data?.subjects_catalog ?? []).map((s) => ({
                        id: s.id,
                        name: s.name,
                      }))
                    )
                      .filter((s) => Boolean(s.name))
                      .map((s) => {
                        const active =
                          materialSubjectId === s.id ||
                          materialSubject.toLowerCase() === s.name.toLowerCase();
                        return (
                          <Pressable
                            key={s.id}
                            onPress={() => {
                              setMaterialSubject(s.name);
                              setMaterialSubjectId(s.id);
                            }}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 9,
                              borderWidth: 1,
                              borderColor: active ? '#059669' : '#CBD5E1',
                              backgroundColor: active ? '#ECFDF5' : '#F8FAFC',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: active ? '#059669' : '#475569',
                              }}
                            >
                              {s.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </ScrollView>
                ) : null}
                <TextInput
                  style={styles.textInput}
                  placeholder="Subject"
                  value={materialSubject}
                  onChangeText={(txt) => {
                    setMaterialSubject(txt);
                    setMaterialSubjectId(null);
                  }}
                />

                <Text style={styles.inputLabel}>Description / Instructions</Text>
                <TextInput
                  style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                  placeholder="Brief summary of file contents..."
                  multiline
                  value={materialDescription}
                  onChangeText={setMaterialDescription}
                />

                <Text style={styles.inputLabel}>Attach File or Link *</Text>
                <Pressable
                  onPress={() => void handlePickFile()}
                  style={[styles.textInput, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                >
                  <Text style={{ fontSize: 13, color: pickedFile ? '#059669' : '#64748B', fontWeight: pickedFile ? '700' : '500' }} numberOfLines={1}>
                    {pickedFile ? `Attached: ${pickedFile.name}` : 'Pick PDF / Image / Document from device'}
                  </Text>
                  <UploadCloud size={16} color="#059669" />
                </Pressable>

                {!pickedFile && (
                  <TextInput
                    style={styles.textInput}
                    placeholder="Or paste document URL (https://...)"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={materialExternalUrl}
                    onChangeText={setMaterialExternalUrl}
                  />
                )}

                <Pressable
                  onPress={() => {
                    if (!materialTitle.trim()) {
                      showAppAlert('Required Field', 'Please enter a document title.');
                      return;
                    }
                    setUploadStep(2);
                  }}
                  style={styles.submitBtn}
                >
                  <Text style={styles.submitBtnText}>Next: Choose Class</Text>
                  <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.2} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Target Class Allocation</Text>
                {classes.length > 0 && (
                  <View style={styles.classPillRow}>
                    {classes.map((cls, idx) => {
                      const clsGrade = cls.class_grade || cls.name;
                      const clsSection =
                        cls.section || parseClassGradeSection(cls.name).section;
                      const isClassActive =
                        materialClass === clsGrade &&
                        (!clsSection || materialSection === clsSection);
                      return (
                        <TouchableOpacity
                          key={`${cls.name}-${idx}`}
                          onPress={() => {
                            setMaterialClass(clsGrade);
                            setMaterialSection(clsSection);
                            if (!materialSubject.trim() && cls.subject) {
                              setMaterialSubject(cls.subject);
                            }
                          }}
                          style={[
                            styles.classPill,
                            isClassActive && styles.classPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.classPillText,
                              isClassActive && styles.classPillTextActive,
                            ]}
                          >
                            {cls.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <View style={styles.formRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Class / Grade</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Class"
                      value={materialClass}
                      onChangeText={setMaterialClass}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Section</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Section"
                      value={materialSection}
                      onChangeText={setMaterialSection}
                    />
                  </View>
                </View>

                <View style={styles.step2Actions}>
                  <Pressable
                    onPress={() => setUploadStep(1)}
                    style={styles.stepBackBtn}
                  >
                    <ArrowLeft size={15} color="#475569" strokeWidth={2.5} />
                    <Text style={styles.stepBackBtnText}>Back</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleUpload}
                    disabled={uploadMaterialMutation.isPending}
                    style={[
                      styles.stepSubmitBtn,
                      uploadMaterialMutation.isPending && styles.btnDisabled,
                    ]}
                  >
                    {uploadMaterialMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <UploadCloud size={16} color="#FFFFFF" strokeWidth={2.2} />
                        <Text style={styles.stepSubmitBtnText}>Publish Material</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
        <AppDialogPortalHost />
      </Modal>
      )}

      {/* Material Document Viewer & Metadata Dossier Modal */}
      {Boolean(selectedMaterial) && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedMaterial(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedMaterial(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />

            <View style={styles.dossierHeaderRow}>
              <View style={styles.dossierIconBox}>
                <FileText size={22} color="#059669" strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>{selectedMaterial?.title || 'Course Material'}</Text>
                <Text style={styles.dossierSubtitle}>
                  {selectedMaterial?.subject || 'General'} • Class {selectedMaterial?.classGrade || '—'}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedMaterial(null)}
                style={styles.dossierCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Metrics */}
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>SUBJECT</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedMaterial?.subject || 'All'}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>TARGET</Text>
                  <Text style={styles.dossierMetricVal}>
                    Class {selectedMaterial?.classGrade || '—'}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>TYPE</Text>
                  <Text style={[styles.dossierMetricVal, { color: '#059669' }]}>
                    PDF Document
                  </Text>
                </View>
              </View>

              {/* Description */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Document Overview</Text>
                <Text style={styles.dossierBodyText}>
                  {selectedMaterial?.description ||
                    'Institutional study notes and syllabus courseware provided for student academic progression.'}
                </Text>
              </View>

              {/* Storage Info */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Cloud Repository Records</Text>
                <View style={styles.dossierRow}>
                  <Text style={styles.dossierRowLabel}>Host</Text>
                  <Text style={styles.dossierRowVal}>Institutional Storage</Text>
                </View>
                <View style={styles.dossierRow}>
                  <Text style={styles.dossierRowLabel}>File Name</Text>
                  <Text style={styles.dossierRowVal} numberOfLines={1}>
                    {selectedMaterial?.fileName || `${selectedMaterial?.title || 'document'}.pdf`}
                  </Text>
                </View>
                <View style={[styles.dossierRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.dossierRowLabel}>Access Status</Text>
                  <Text style={[styles.dossierRowVal, { color: '#059669', fontWeight: '800' }]}>
                    Online & Synchronized
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.dossierActionRow}>
              <TouchableOpacity
                style={styles.dossierPrimaryBtn}
                activeOpacity={0.85}
                onPress={() => {
                  if (selectedMaterial) {
                    handleDownload(selectedMaterial);
                  }
                }}
              >
                <Download size={16} color="#FFFFFF" strokeWidth={2.4} />
                <Text style={styles.dossierPrimaryBtnText}>Download / Open Document</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        <AppDialogPortalHost />
      </Modal>
      )}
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
  classPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  classPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  classPillActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#059669',
  },
  classPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  classPillTextActive: {
    color: '#059669',
    fontWeight: '700',
  },
  step2Actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  stepBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepBackBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  stepSubmitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
  },
  stepSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  modalSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingBottom: 32,
    paddingHorizontal: 20,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 20,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  dossierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dossierCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierScroll: {
    marginTop: 16,
    marginBottom: 12,
  },
  dossierMetricsCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  dossierMetricItem: {
    alignItems: 'center',
    flex: 1,
  },
  dossierMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  dossierMetricVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  dossierSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  dossierSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  dossierBodyText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 20,
  },
  dossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
  },
  dossierRowVal: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
    maxWidth: '60%',
    textAlign: 'right',
  },
  dossierActionRow: {
    marginTop: 8,
  },
  dossierPrimaryBtn: {
    flexDirection: 'row',
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dossierPrimaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
