import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react-native';

export default function ForgotPasswordScreen() {
  return (
    <SafeAreaView className="flex-1 bg-white">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-[440px] self-center flex-1 px-6 pt-4 pb-8 justify-between">
          <View>
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              className="h-11 w-11 items-center justify-center rounded-full bg-slate-100"
              accessibilityLabel="Go back"
            >
              <ArrowLeft size={20} color="#1E293B" />
            </Pressable>

            <View className="mt-8 h-14 w-14 items-center justify-center rounded-2xl bg-blue-50">
              <Mail size={28} color="#0066FF" />
            </View>

            <Text className="mt-5 text-[26px] font-extrabold text-slate-900">
              Reset your password
            </Text>
            <Text className="mt-2 text-[15px] leading-6 text-slate-500">
              Your Alpha Edu Hub login credentials are issued by your school or
              institution administrator and sent to your registered Gmail address.
            </Text>

            <View className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 gap-3">
              <View className="flex-row items-start">
                <ShieldCheck size={20} color="#0066FF" className="mt-0.5" />
                <View className="ml-3 flex-1">
                  <Text className="text-sm font-bold text-slate-900">
                    Check your welcome email
                  </Text>
                  <Text className="mt-1 text-sm leading-5 text-slate-600">
                    Search your Gmail inbox for &ldquo;Alpha Edu Hub&rdquo; to find your
                    institutional email (e.g. stu-2026-XXX@alphaeduhub.in or
                    FAC-2026-XXX@alphaeduhub.in) and temporary password.
                  </Text>
                </View>
              </View>

              <View className="h-[1px] bg-slate-200" />

              <Text className="text-sm leading-5 text-slate-600">
                If you still cannot sign in, contact your institution&apos;s
                academic coordinator or IT desk to issue a password reset.
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => router.back()}
            className="mt-8 h-14 items-center justify-center rounded-full bg-[#0066FF] active:bg-[#0052CC]"
          >
            <Text className="text-[16px] font-bold text-white">
              Back to Sign In
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
