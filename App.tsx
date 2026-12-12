import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Dimensions,
  Alert,
  ActivityIndicator,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  StatusBar as RNStatusBar,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import * as Updates from 'expo-updates';
import {
  Volume2, Mic, Square, Bookmark, ArrowRight, ArrowLeft,
  CheckCircle2, Sparkles, Type, Layers, Filter, Activity,
  Search, X, RefreshCw, Play, RotateCcw, Award
} from 'lucide-react-native';
import {
  seedLocalDatabase,
  getDatabase,
  SeedPhrase,
  PhraseCategory,
  PhraseTone,
  getPhraseVariant,
  getPracticeStats,
  logPhrasePractice,
  PracticeStats,
} from './lib/dbSeed';
import { getPhraseAudio } from './lib/audioMap';

const { width } = Dimensions.get('window');
const IS_TABLET = width >= 768;

type CategoryFilter = 'all' | 'bookmarks' | 'needs_practice' | PhraseCategory;

export default function App() {
  const [allPhrases, setAllPhrases] = useState<SeedPhrase[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [practiceStats, setPracticeStats] = useState<PracticeStats | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  // Lesson Progression States
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [tone, setTone] = useState<'workplace' | 'casual' | 'formal'>('casual');
  const [textSize, setTextSize] = useState<number>(18);

  // Microphone & Recording Audio Playback States
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [learnerAudioUri, setLearnerAudioUri] = useState<string | null>(null);
  const [isPlayingLearnerAudio, setIsPlayingLearnerAudio] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isLoggingPractice, setIsLoggingPractice] = useState<boolean>(false);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const meteredSamplesRef = useRef<number[]>([]);
  const currentSoundRef = useRef<Audio.Sound | null>(null);
  const learnerSoundRef = useRef<Audio.Sound | null>(null);
  const isAudioBusyRef = useRef<boolean>(false);
  const playbackEpochRef = useRef<number>(0);
  const shadowSequenceRef = useRef<number>(0);
  const spokenPlaybackEndRef = useRef<(() => void) | null>(null);
  const learnerPlaybackEndRef = useRef<(() => void) | null>(null);
  const interruptInFlightRef = useRef<Promise<void> | null>(null);
  const activePhraseIdRef = useRef<string | null>(null);

  const nativeWaveform = useMemo(() => [30, 60, 45, 90, 75, 100, 50, 85, 40, 65, 80, 35], []);
  const [learnerWaveform, setLearnerWaveform] = useState<number[]>([]);

  const refreshPhraseLibrary = useCallback(async () => {
    setLoadError(null);
    setIsLoading(true);
    try {
      const db = await seedLocalDatabase();
      const rows = await db.getAllAsync<SeedPhrase>('SELECT * FROM phrases ORDER BY id ASC;');
      setAllPhrases(rows ?? []);
      const stats = await getPracticeStats();
      setPracticeStats(stats);
      if (!rows || rows.length === 0) {
        setLoadError('Your phrase library is empty. Try reloading the bundled content.');
      }
    } catch (err) {
      console.error('Error initializing local SQLite DB:', err);
      setLoadError('Could not load your offline phrase library. Free storage and try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 1. Initial Database Boot
  useEffect(() => {
    refreshPhraseLibrary();
  }, [refreshPhraseLibrary]);

  // 2. Cleanup Audio & Recording Only on Component Unmount
  useEffect(() => {
    return () => {
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
      if (currentSoundRef.current) {
        currentSoundRef.current.unloadAsync().catch(() => {});
        currentSoundRef.current = null;
      }
      if (learnerSoundRef.current) {
        learnerSoundRef.current.unloadAsync().catch(() => {});
        learnerSoundRef.current = null;
      }
      Speech.stop();
    };
  }, []);

  // 3. Filter Deck Logic (Categories + Search + Bookmarks)
  const filteredPhrases = useMemo(() => {
    return allPhrases.filter((phrase) => {
      if (selectedCategory === 'bookmarks' && phrase.isBookmarked !== 1) {
        return false;
      }
      if (selectedCategory === 'needs_practice' && phrase.isMastered === 1) {
        return false;
      }

      const matchesCategory =
        selectedCategory === 'all' ||
        selectedCategory === 'bookmarks' ||
        selectedCategory === 'needs_practice' ||
        phrase.category === selectedCategory;

      if (!matchesCategory) return false;

      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase().trim();
      return (
        phrase.written.toLowerCase().includes(q) ||
        phrase.spoken.toLowerCase().includes(q) ||
        phrase.workplace.toLowerCase().includes(q) ||
        phrase.casual.toLowerCase().includes(q) ||
        phrase.formal.toLowerCase().includes(q) ||
        phrase.phonetic.toLowerCase().includes(q)
      );
    });
  }, [allPhrases, selectedCategory, searchQuery]);

  const safeIndex = useMemo(() => {
    if (filteredPhrases.length === 0) return 0;
    return Math.min(currentIndex, filteredPhrases.length - 1);
  }, [currentIndex, filteredPhrases.length]);

  const currentPhrase: SeedPhrase | undefined = filteredPhrases[safeIndex];

  useEffect(() => {
    if (filteredPhrases.length === 0) {
      setCurrentIndex(0);
      return;
    }
    setCurrentIndex((idx) => Math.min(idx, filteredPhrases.length - 1));
  }, [filteredPhrases.length]);

  const clearLessonProgress = useCallback(() => {
    setStep(1);
    setFeedback(null);
    setLearnerWaveform([]);
    setLearnerAudioUri(null);
    setIsRecording(false);
    if (recordingRef.current) {
      recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
  }, []);

  const awaitPlaybackGate = useCallback(async () => {
    if (interruptInFlightRef.current) {
      await interruptInFlightRef.current;
    }
  }, []);

  const interruptAllPlayback = useCallback(async () => {
    const task = async () => {
      Speech.stop();

      const staleSpokenEnd = spokenPlaybackEndRef.current;
      const staleLearnerEnd = learnerPlaybackEndRef.current;
      const staleCurrentSound = currentSoundRef.current;
      const staleLearnerSound = learnerSoundRef.current;

      playbackEpochRef.current += 1;
      shadowSequenceRef.current += 1;

      staleSpokenEnd?.();
      staleLearnerEnd?.();
      spokenPlaybackEndRef.current = null;
      learnerPlaybackEndRef.current = null;

      isAudioBusyRef.current = false;
      setIsPlayingAudio(false);
      setIsPlayingLearnerAudio(false);

      if (currentSoundRef.current === staleCurrentSound) {
        currentSoundRef.current = null;
      }
      if (learnerSoundRef.current === staleLearnerSound) {
        learnerSoundRef.current = null;
      }

      await Promise.all([
        staleCurrentSound?.unloadAsync().catch(() => {}),
        staleLearnerSound?.unloadAsync().catch(() => {}),
      ]);
    };

    const running = task();
    interruptInFlightRef.current = running;
    try {
      await running;
    } finally {
      if (interruptInFlightRef.current === running) {
        interruptInFlightRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    const phraseId = currentPhrase?.id;
    if (!phraseId) {
      activePhraseIdRef.current = null;
      clearLessonProgress();
      void interruptAllPlayback();
      return;
    }
    if (activePhraseIdRef.current && activePhraseIdRef.current !== phraseId) {
      clearLessonProgress();
      void interruptAllPlayback();
    }
    activePhraseIdRef.current = phraseId;
  }, [currentPhrase?.id, clearLessonProgress, interruptAllPlayback]);

  // 4. Safe Card Navigation
  const handleNavigate = useCallback(
    async (direction: 'next' | 'prev') => {
      if (filteredPhrases.length === 0) return;
      Haptics.selectionAsync();
      await interruptAllPlayback();

      const base = Math.min(currentIndex, filteredPhrases.length - 1);
      if (direction === 'next') {
        setCurrentIndex((base + 1) % filteredPhrases.length);
      } else {
        setCurrentIndex((base - 1 + filteredPhrases.length) % filteredPhrases.length);
      }
    },
    [filteredPhrases.length, currentIndex, interruptAllPlayback]
  );

  const playSpokenAudio = useCallback(
    async (
      phraseId: string,
      spokenText: string,
      casualSpoken: string,
      speed: 'fast' | 'slow'
    ): Promise<void> => {
      await awaitPlaybackGate();
      const epoch = playbackEpochRef.current;
      const isStale = () => playbackEpochRef.current !== epoch;

      isAudioBusyRef.current = true;
      setIsPlayingAudio(true);

      const release = () => {
        if (isStale()) return;
        isAudioBusyRef.current = false;
        setIsPlayingAudio(false);
      };

      const settle = (resolve: () => void, finishHandler: () => void) => {
        if (!isStale()) {
          release();
          if (spokenPlaybackEndRef.current === finishHandler) {
            spokenPlaybackEndRef.current = null;
          }
        }
        resolve();
      };

      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (isStale()) {
          release();
          return;
        }

        const bundledClip = getPhraseAudio(phraseId, speed);
        const localSource =
          bundledClip && spokenText.trim() === casualSpoken.trim() ? bundledClip : null;
        const rate = speed === 'slow' ? 0.75 : 1.0;

        if (localSource) {
          await Audio.setAudioModeAsync({
            playsInSilentModeIOS: true,
            allowsRecordingIOS: false,
          });
          if (isStale()) {
            release();
            return;
          }

          const { sound } = await Audio.Sound.createAsync(localSource, {
            shouldPlay: true,
            rate,
            shouldCorrectPitch: true,
          });
          if (isStale()) {
            await sound.unloadAsync().catch(() => {});
            release();
            return;
          }
          currentSoundRef.current = sound;

          await new Promise<void>((resolve) => {
            const finish = () => settle(resolve, finish);
            spokenPlaybackEndRef.current = finish;
            sound.setOnPlaybackStatusUpdate((status) => {
              if (isStale()) return;
              if (!status.isLoaded) return;
              if (status.didJustFinish) {
                sound.unloadAsync().catch(() => {});
                if (currentSoundRef.current === sound) {
                  currentSoundRef.current = null;
                }
                finish();
              }
            });
          });
          return;
        }

        if (isStale()) {
          release();
          return;
        }

        await new Promise<void>((resolve) => {
          const finish = () => settle(resolve, finish);
          spokenPlaybackEndRef.current = finish;
          Speech.speak(spokenText, {
            language: 'en-US',
            pitch: 1.0,
            rate,
            onDone: finish,
            onStopped: finish,
            onError: finish,
          });
        });
      } catch (err) {
        if (isStale()) return;
        console.warn('Audio fallback triggered:', err);
        await new Promise<void>((resolve) => {
          const finish = () => settle(resolve, finish);
          spokenPlaybackEndRef.current = finish;
          Speech.speak(spokenText, {
            language: 'en-US',
            pitch: 1.0,
            rate: speed === 'slow' ? 0.75 : 1.0,
            onDone: finish,
            onStopped: finish,
            onError: finish,
          });
        });
      }
    },
    [awaitPlaybackGate]
  );

  async function playAudioWithFallback(phraseId: string, spokenText: string, speed: 'fast' | 'slow') {
    if (!currentPhrase) return;
    await interruptAllPlayback();
    await playSpokenAudio(phraseId, spokenText, currentPhrase.spoken, speed);
  }

  const playLearnerRecordingInternal = useCallback(
    async (shadowSequence?: number): Promise<void> => {
      if (!learnerAudioUri) return;

      await awaitPlaybackGate();
      if (shadowSequence !== undefined && shadowSequenceRef.current !== shadowSequence) return;

      const epoch = playbackEpochRef.current;
      const isStale = () => playbackEpochRef.current !== epoch;

      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (isStale()) return;

      setIsPlayingLearnerAudio(true);

      try {
        const existing = learnerSoundRef.current;
        if (existing) {
          await existing.unloadAsync().catch(() => {});
          if (learnerSoundRef.current === existing) {
            learnerSoundRef.current = null;
          }
        }

        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
        });
        if (isStale()) {
          setIsPlayingLearnerAudio(false);
          return;
        }

        const { sound } = await Audio.Sound.createAsync({ uri: learnerAudioUri }, { shouldPlay: true });
        if (isStale()) {
          await sound.unloadAsync().catch(() => {});
          setIsPlayingLearnerAudio(false);
          return;
        }
        learnerSoundRef.current = sound;

        await new Promise<void>((resolve) => {
          const finish = () => {
            if (!isStale()) {
              if (learnerPlaybackEndRef.current === finish) {
                learnerPlaybackEndRef.current = null;
              }
              if (learnerSoundRef.current === sound) {
                learnerSoundRef.current = null;
              }
              setIsPlayingLearnerAudio(false);
            }
            resolve();
          };
          learnerPlaybackEndRef.current = finish;
          sound.setOnPlaybackStatusUpdate((status) => {
            if (isStale()) return;
            if (status.isLoaded && status.didJustFinish) {
              sound.unloadAsync().catch(() => {});
              finish();
            }
          });
        });
      } catch (err) {
        console.error('Failed to play user recording:', err);
        if (!isStale()) {
          setIsPlayingLearnerAudio(false);
        }
      }
    },
    [learnerAudioUri, awaitPlaybackGate]
  );

  // 6. User Recording Playback (Self-Correction Loop)
  async function playLearnerRecording() {
    if (!learnerAudioUri || isPlayingLearnerAudio || isPlayingAudio) return;
    await interruptAllPlayback();
    await playLearnerRecordingInternal();
  }

  async function playShadowComparison() {
    if (!currentPhrase || isPlayingAudio || isPlayingLearnerAudio) return;
    await interruptAllPlayback();
    const sequence = shadowSequenceRef.current + 1;
    shadowSequenceRef.current = sequence;
    const spokenText = getPhraseVariant(currentPhrase, tone);
    await playSpokenAudio(currentPhrase.id, spokenText, currentPhrase.spoken, 'slow');
    if (shadowSequenceRef.current !== sequence) return;
    if (learnerAudioUri) {
      await playLearnerRecordingInternal(sequence);
    }
  }

  // 7. Non-Destructive Bookmark Toggle
  const toggleBookmark = async () => {
    if (!currentPhrase) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const newBookmarkVal = currentPhrase.isBookmarked === 1 ? 0 : 1;
    const targetId = currentPhrase.id;

    setAllPhrases((prev) =>
      prev.map((p) => (p.id === targetId ? { ...p, isBookmarked: newBookmarkVal } : p))
    );

    try {
      const db = await getDatabase();
      await db.runAsync(
        'UPDATE phrases SET isBookmarked = ? WHERE id = ?;',
        [newBookmarkVal, targetId]
      );
    } catch (err) {
      console.error('Failed to update bookmark in SQLite:', err);
      setAllPhrases((prev) =>
        prev.map((p) =>
          p.id === targetId ? { ...p, isBookmarked: newBookmarkVal === 1 ? 0 : 1 } : p
        )
      );
    }
  };

  // 8. Mastery Progression Toggle
  const toggleMastery = async () => {
    if (!currentPhrase) return;
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const newMasteryVal = currentPhrase.isMastered === 1 ? 0 : 1;
    const targetId = currentPhrase.id;

    setAllPhrases((prev) =>
      prev.map((p) => (p.id === targetId ? { ...p, isMastered: newMasteryVal } : p))
    );

    try {
      const db = await getDatabase();
      await db.runAsync(
        'UPDATE phrases SET isMastered = ? WHERE id = ?;',
        [newMasteryVal, targetId]
      );
      const stats = await getPracticeStats();
      setPracticeStats(stats);
    } catch (err) {
      console.error('Failed to update mastery in SQLite:', err);
      setAllPhrases((prev) =>
        prev.map((p) =>
          p.id === targetId ? { ...p, isMastered: newMasteryVal === 1 ? 0 : 1 } : p
        )
      );
      Alert.alert('Save failed', 'Could not save mastery. Try again.');
    }
  };

  const handleCompletePractice = async () => {
    if (!currentPhrase || isLoggingPractice || step === 5) return;
    setIsLoggingPractice(true);
    try {
      const stats = await logPhrasePractice(currentPhrase.id);
      setPracticeStats(stats);
      setStep(5);
    } catch (err) {
      console.warn('Could not log practice session:', err);
      Alert.alert('Notice', 'Practice saved locally, but streak stats could not update.');
      setStep(5);
    } finally {
      setIsLoggingPractice(false);
    }
  };

  // 9. Recording Lifecycle with Real Audio Metering
  async function startRecording() {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Microphone Access', 'Permission is required to practice pronunciation.');
        return;
      }

      await interruptAllPlayback();

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      meteredSamplesRef.current = [];
      const recordingOptions: Audio.RecordingOptions = {
        ...Audio.RecordingOptionsPresets.HighQuality,
        isMeteringEnabled: true,
      };

      const { recording: newRecording } = await Audio.Recording.createAsync(
        recordingOptions,
        (status) => {
          if (status.isRecording && typeof status.metering === 'number') {
            // Convert dBFS (-60 to 0) to normalized amplitude (15 to 100)
            const normalized = Math.max(15, Math.min(100, Math.round(((status.metering + 60) / 60) * 100)));
            meteredSamplesRef.current.push(normalized);
          }
        },
        100
      );

      recordingRef.current = newRecording;
      setIsRecording(true);
      setFeedback(null);
      setLearnerWaveform([]);
      setLearnerAudioUri(null);
    } catch (err) {
      console.error('Failed to start recording:', err);
      setIsRecording(false);
    }
  }

  async function stopRecording() {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsRecording(false);
      const activeRecording = recordingRef.current;
      if (!activeRecording) return;

      await activeRecording.stopAndUnloadAsync();
      const uri = activeRecording.getURI();
      setLearnerAudioUri(uri);

      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      recordingRef.current = null;

      // Downsample real metered audio into 12 visual bars (or fallback if simulator has no mic input)
      const samples = meteredSamplesRef.current;
      let bars: number[] = [];
      if (samples.length >= 4) {
        const bucketSize = Math.max(1, Math.floor(samples.length / 12));
        for (let i = 0; i < 12; i++) {
          const slice = samples.slice(i * bucketSize, (i + 1) * bucketSize);
          const avg = slice.length > 0
            ? Math.round(slice.reduce((a, b) => a + b, 0) / slice.length)
            : 25;
          bars.push(avg);
        }
      } else {
        bars = [];
      }

      if (samples.length >= 4) {
        const peakEnergy = Math.max(...bars);
        const rhythmNote =
          peakEnergy > 40
            ? 'Solid volume — compare pacing with the model audio.'
            : 'Recording is quiet — move closer to the mic and try again.';
        setLearnerWaveform(bars);
        setFeedback(
          `Rhythm check (mic levels only, not pronunciation): ${rhythmNote} Use "Shadow compare" to hear model then you.`
        );
      } else {
        setLearnerWaveform([]);
        setFeedback(
          'Mic metering was unavailable (simulator or very short take). Play your recording back or use Shadow compare to check rhythm.'
        );
      }
    } catch (err) {
      console.error('Failed to stop recording:', err);
    }
  }

  // 10. Manual OTA Update Check
  async function handleCheckForUpdates() {
    if (__DEV__ || !Updates.isEnabled) {
      Alert.alert(
        'Dev Environment',
        'Over-the-air updates require an EAS standalone build (preview/production).'
      );
      return;
    }

    try {
      setIsCheckingUpdate(true);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const update = await Updates.checkForUpdateAsync();

      if (!update.isAvailable) {
        Alert.alert('Up to Date', 'You are running the newest version of SpeakEZ.');
        return;
      }

      await Updates.fetchUpdateAsync();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Update Ready',
        'A fresh update has been downloaded. Restart the app now to apply changes?',
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Restart Now',
            style: 'destructive',
            onPress: async () => {
              await Updates.reloadAsync();
            },
          },
        ]
      );
    } catch (error) {
      console.error('Update check failed:', error);
      Alert.alert('Notice', 'Unable to check for updates. Verify your connection.');
    } finally {
      setIsCheckingUpdate(false);
    }
  }

  const spokenLine = currentPhrase ? getPhraseVariant(currentPhrase, tone as PhraseTone) : '';

  if (isLoading) {
    return (
      <LinearGradient colors={['#0f2b48', '#0d5c75', '#0284c7']} style={styles.loadingContainer}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#67e8f9" />
        <Text style={styles.loadingText} accessibilityRole="header">
          Loading SpeakEZ…
        </Text>
      </LinearGradient>
    );
  }

  if (loadError && allPhrases.length === 0) {
    return (
      <LinearGradient colors={['#0f2b48', '#0d5c75', '#0284c7']} style={styles.loadingContainer}>
        <StatusBar style="light" />
        <Text style={styles.loadingText}>{loadError}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={refreshPhraseLibrary}
          accessibilityRole="button"
          accessibilityLabel="Retry loading phrase library"
        >
          <RefreshCw color="#0f2b48" size={16} />
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#0f2b48', '#0d5c75', '#0284c7']} style={styles.container}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Top Accessibility Bar */}
            <View style={styles.accessibilityBar}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Type color="#67e8f9" size={18} />
                <Text style={styles.accessibilityText}>Eye-Comfort Font</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity onPress={() => setTextSize(16)} style={[styles.fontBtn, textSize === 16 && styles.fontBtnActive]}>
                  <Text style={[styles.fontBtnText, textSize === 16 && styles.fontBtnTextActive]}>S</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setTextSize(18)} style={[styles.fontBtn, textSize === 18 && styles.fontBtnActive]}>
                  <Text style={[styles.fontBtnText, textSize === 18 && styles.fontBtnTextActive]}>M</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setTextSize(22)} style={[styles.fontBtn, textSize === 22 && styles.fontBtnActive]}>
                  <Text style={[styles.fontBtnText, textSize === 22 && styles.fontBtnTextActive]}>L</Text>
                </TouchableOpacity>
              </View>
            </View>

            {practiceStats && (
              <View style={styles.progressCard} accessibilityRole="summary">
                <Text style={styles.progressTitle}>Your progress (offline)</Text>
                <Text style={styles.progressDetail}>
                  {practiceStats.masteredCount} of {practiceStats.totalCount} mastered •{' '}
                  {practiceStats.practicedToday} practiced today
                  {practiceStats.streakDays > 0 ? ` • ${practiceStats.streakDays}-day streak` : ''}
                </Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${practiceStats.totalCount > 0 ? (practiceStats.masteredCount / practiceStats.totalCount) * 100 : 0}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            )}

            {/* Offline Search Bar */}
            <View style={styles.searchBox}>
              <Search color="#94a3b8" size={18} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search reductions, phonetics, words..."
                placeholderTextColor="#94a3b8"
                value={searchQuery}
                onChangeText={(text) => {
                  setSearchQuery(text);
                  setCurrentIndex(0);
                }}
                clearButtonMode="while-editing"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => { setSearchQuery(''); setCurrentIndex(0); }}>
                  <X color="#94a3b8" size={16} />
                </TouchableOpacity>
              )}
            </View>

            {/* Category Filter Pills (Including Bookmarks Filter) */}
            <View style={styles.categoryContainer}>
              <View style={styles.categoryHeader}>
                <Filter color="#67e8f9" size={14} />
                <Text style={styles.categoryTitle}>Situation Deck Filters</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
                {[
                  { id: 'all', label: 'All Phrases' },
                  { id: 'needs_practice', label: 'To Practice' },
                  { id: 'bookmarks', label: '★ Bookmarked' },
                  { id: 'workplace', label: 'Workplace' },
                  { id: 'daily_life', label: 'Daily Life' },
                  { id: 'small_talk', label: 'Small Talk' },
                  { id: 'reactions', label: 'Reactions' }
                ].map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => {
                      setSelectedCategory(cat.id as CategoryFilter);
                      setCurrentIndex(0);
                    }}
                    style={[styles.categoryPill, selectedCategory === cat.id && styles.categoryPillActive]}
                  >
                    <Text style={[styles.categoryPillText, selectedCategory === cat.id && styles.categoryPillTextActive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Deck Card Counter & Mastery Badge */}
            {currentPhrase && (
              <View style={styles.deckBadgeRow}>
                <View style={styles.deckBadge}>
                  <Layers color="#67e8f9" size={14} />
                  <Text style={styles.deckBadgeText}>
                    Card {safeIndex + 1} of {filteredPhrases.length} • {currentPhrase.category.replace('_', ' ').toUpperCase()}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.masteryPill, currentPhrase.isMastered === 1 && styles.masteryPillActive]}
                  onPress={toggleMastery}
                >
                  <Award color={currentPhrase.isMastered === 1 ? '#047857' : '#64748b'} size={14} />
                  <Text style={[styles.masteryText, currentPhrase.isMastered === 1 && styles.masteryTextActive]}>
                    {currentPhrase.isMastered === 1 ? 'Mastered' : 'Mark Mastered'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Master Practice Card */}
            {currentPhrase ? (
              <View style={[styles.card, IS_TABLET && styles.cardTablet]}>
                {step < 5 && (
                  <View style={styles.stepHeader}>
                    <Text style={styles.stepBadge}>
                      STEP {step} OF 4 — {step === 1 ? 'SEE IT' : step === 2 ? "HOW IT'S SAID" : step === 3 ? 'HEAR IT' : 'SAY IT'}
                    </Text>
                    <TouchableOpacity onPress={toggleBookmark} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <Bookmark
                        color={currentPhrase.isBookmarked === 1 ? '#0284c7' : '#cbd5e1'}
                        fill={currentPhrase.isBookmarked === 1 ? '#0284c7' : 'transparent'}
                        size={22}
                      />
                    </TouchableOpacity>
                  </View>
                )}

                {/* STEP 1: SEE IT */}
                {step === 1 && (
                  <View style={styles.stepBody}>
                    <Text style={styles.subLabel}>Standard Written English</Text>
                    <Text style={[styles.mainText, { fontSize: textSize + 6 }]}>"{currentPhrase.written}"</Text>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => { Haptics.selectionAsync(); setStep(2); }}>
                      <Text style={styles.actionBtnText}>How is this said naturally?</Text>
                      <ArrowRight color="#ffffff" size={18} />
                    </TouchableOpacity>
                  </View>
                )}

                {/* STEP 2: HOW IT'S SAID */}
                {step === 2 && (
                  <View style={styles.stepBody}>
                    <Text style={styles.subLabel}>Natural Spoken Reduction</Text>
                    <Text style={[styles.spokenText, { fontSize: textSize + 8 }]}>
                      "{spokenLine}"
                    </Text>
                    {tone === 'casual' ? (
                      <Text style={styles.phoneticText}>{currentPhrase.phonetic}</Text>
                    ) : (
                      <Text style={styles.phoneticText}>
                        IPA shown for the casual line ({currentPhrase.phonetic}). Select Casual to match this phrase.
                      </Text>
                    )}

                    {currentPhrase.logicTip && (
                      <View style={styles.tipBox}>
                        <Sparkles color="#0284c7" size={16} />
                        <Text style={styles.tipText}>{currentPhrase.logicTip}</Text>
                      </View>
                    )}

                    <View style={styles.toneSelector}>
                      <TouchableOpacity onPress={() => setTone('workplace')} style={[styles.toneTab, tone === 'workplace' && styles.toneActiveWorkplace]}>
                        <Text style={[styles.toneText, tone === 'workplace' && styles.textWhite]}>Workplace</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setTone('casual')} style={[styles.toneTab, tone === 'casual' && styles.toneActiveCasual]}>
                        <Text style={[styles.toneText, tone === 'casual' && styles.textWhite]}>Casual</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setTone('formal')} style={[styles.toneTab, tone === 'formal' && styles.toneActiveFormal]}>
                        <Text style={[styles.toneText, tone === 'formal' && styles.textWhite]}>Formal</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity style={styles.actionBtn} onPress={() => { Haptics.selectionAsync(); setStep(3); }}>
                      <Text style={styles.actionBtnText}>Hear Native Audio</Text>
                      <ArrowRight color="#ffffff" size={18} />
                    </TouchableOpacity>
                  </View>
                )}

                {/* STEP 3: HEAR IT */}
                {step === 3 && (
                  <View style={styles.stepBody}>
                    <Text style={styles.subLabel}>Listen & Compare Speeds</Text>
                    <Text style={[styles.spokenText, { fontSize: textSize + 6 }]}>"{spokenLine}"</Text>

                    <View style={styles.audioRow}>
                      <TouchableOpacity
                        style={[styles.audioBtn, isPlayingAudio && styles.audioBtnDisabled]}
                        onPress={() => playAudioWithFallback(currentPhrase.id, spokenLine, 'fast')}
                        disabled={isPlayingAudio}
                        accessibilityRole="button"
                        accessibilityLabel="Play native speed audio"
                      >
                        <Volume2 color="#0d5c75" size={24} />
                        <Text style={styles.audioBtnText}>Native (1.0x)</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.audioBtn, isPlayingAudio && styles.audioBtnDisabled]}
                        onPress={() => playAudioWithFallback(currentPhrase.id, spokenLine, 'slow')}
                        disabled={isPlayingAudio}
                        accessibilityRole="button"
                        accessibilityLabel="Play slowed shadowing audio"
                      >
                        <Volume2 color="#0284c7" size={24} />
                        <Text style={styles.audioBtnText}>Slowed (0.75x)</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity style={styles.actionBtn} onPress={() => { Haptics.selectionAsync(); setStep(4); }}>
                      <Text style={styles.actionBtnText}>Practice Saying It</Text>
                      <ArrowRight color="#ffffff" size={18} />
                    </TouchableOpacity>
                  </View>
                )}

                {/* STEP 4: SAY IT (Recording & Self-Playback Comparison) */}
                {step === 4 && (
                  <View style={styles.stepBody}>
                    <Text style={styles.subLabel}>Record & Match Rhythm</Text>
                    <Text style={[styles.spokenText, { fontSize: textSize + 6 }]}>"{spokenLine}"</Text>

                    <View style={styles.waveformContainer}>
                      <View style={styles.waveformHeader}>
                        <Activity color="#0284c7" size={14} />
                        <Text style={styles.waveformTitle}>Native vs. Learner Rhythm Matcher</Text>
                      </View>

                      <View style={styles.waveformRow}>
                        <Text style={styles.waveformLabel}>Target</Text>
                        <View style={styles.barsRow}>
                          {nativeWaveform.map((amp, idx) => (
                            <View key={idx} style={[styles.waveBar, styles.nativeBar, { height: Math.max(4, amp * 0.28) }]} />
                          ))}
                        </View>
                      </View>

                      {learnerWaveform.length > 0 && (
                        <View style={styles.waveformRow}>
                          <Text style={styles.waveformLabel}>You</Text>
                          <View style={styles.barsRow}>
                            {learnerWaveform.map((amp, idx) => (
                              <View key={idx} style={[styles.waveBar, styles.learnerBar, { height: Math.max(4, amp * 0.28) }]} />
                            ))}
                          </View>
                        </View>
                      )}
                    </View>

                    {/* Microphone Action Button */}
                    <TouchableOpacity
                      onPress={isRecording ? stopRecording : startRecording}
                      style={[styles.micBtn, isRecording && styles.micBtnActive]}
                      accessibilityRole="button"
                      accessibilityLabel={isRecording ? 'Stop recording' : 'Start recording your voice'}
                      accessibilityState={{ busy: isRecording }}
                    >
                      {isRecording ? <Square color="#ffffff" size={28} /> : <Mic color="#ffffff" size={32} />}
                    </TouchableOpacity>

                    {/* Self-Correction Loop: Play User Audio */}
                    {learnerAudioUri && !isRecording && (
                      <View style={styles.selfCompareRow}>
                        <TouchableOpacity
                          style={styles.playbackBtn}
                          onPress={playLearnerRecording}
                          disabled={isPlayingLearnerAudio || isPlayingAudio}
                        >
                          <Play color="#0284c7" size={18} />
                          <Text style={styles.playbackBtnText}>
                            {isPlayingLearnerAudio ? 'Playing...' : 'Play Your Audio'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.playbackBtnSecondary}
                          onPress={startRecording}
                          accessibilityRole="button"
                          accessibilityLabel="Retake recording"
                        >
                          <RotateCcw color="#64748b" size={16} />
                          <Text style={styles.playbackBtnSecondaryText}>Retake</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.playbackBtnSecondary}
                          onPress={playShadowComparison}
                          disabled={isPlayingAudio || isPlayingLearnerAudio}
                          accessibilityRole="button"
                          accessibilityLabel="Shadow compare model then your recording"
                        >
                          <Volume2 color="#64748b" size={16} />
                          <Text style={styles.playbackBtnSecondaryText}>Shadow compare</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {feedback && (
                      <View style={styles.feedbackBox}>
                        <Sparkles color="#059669" size={18} />
                        <Text style={styles.feedbackText}>{feedback}</Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[styles.finishBtn, isLoggingPractice && styles.audioBtnDisabled]}
                      onPress={handleCompletePractice}
                      disabled={isLoggingPractice}
                      accessibilityRole="button"
                      accessibilityLabel="Complete practice for this phrase"
                    >
                      <Text style={styles.finishBtnText}>
                        {isLoggingPractice ? 'Saving progress…' : 'Complete Practice'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* STEP 5: COMPLETED & MASTERED */}
                {step === 5 && (
                  <View style={[styles.stepBody, { paddingVertical: 20 }]}>
                    <CheckCircle2 color="#10b981" size={56} />
                    <Text style={styles.completeTitle}>Phrase Practiced!</Text>
                    <Text style={styles.completeSub}>Ready to test this reduction in daily conversation?</Text>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: currentPhrase.isMastered === 1 ? '#047857' : '#0d5c75' }]}
                      onPress={toggleMastery}
                    >
                      <Award color="#ffffff" size={20} />
                      <Text style={styles.actionBtnText}>
                        {currentPhrase.isMastered === 1 ? 'Marked mastered ★' : 'Mark phrase as mastered'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#0f172a', marginTop: 8 }]}
                      onPress={() => handleNavigate('next')}
                    >
                      <Text style={styles.actionBtnText}>Next phrase</Text>
                      <ArrowRight color="#ffffff" size={18} />
                    </TouchableOpacity>
                  </View>
                )}

              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No matching phrases found</Text>
                <Text style={styles.emptyText}>Try adjusting your search terms or selecting another category.</Text>
              </View>
            )}

            {/* Bottom Card Navigation */}
            {filteredPhrases.length > 0 && (
              <View style={styles.deckNavRow}>
                <TouchableOpacity style={styles.navBtn} onPress={() => handleNavigate('prev')}>
                  <ArrowLeft color="#ffffff" size={20} />
                  <Text style={styles.navBtnText}>Previous Card</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.navBtn} onPress={() => handleNavigate('next')}>
                  <Text style={styles.navBtnText}>Next Card</Text>
                  <ArrowRight color="#ffffff" size={20} />
                </TouchableOpacity>
              </View>
            )}

            {/* In-App OTA Update Button */}
            <View style={styles.updateRow}>
              <TouchableOpacity
                style={styles.updateBtn}
                onPress={handleCheckForUpdates}
                disabled={isCheckingUpdate}
              >
                {isCheckingUpdate ? (
                  <ActivityIndicator size="small" color="#67e8f9" />
                ) : (
                  <RefreshCw size={14} color="#67e8f9" />
                )}
                <Text style={styles.updateBtnText}>
                  {isCheckingUpdate ? 'Checking for updates...' : 'Check for Content Updates'}
                </Text>
              </TouchableOpacity>
            </View>

          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { color: '#ffffff', fontWeight: 'bold', fontSize: 16, textAlign: 'center', paddingHorizontal: 24 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#67e8f9',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 12,
  },
  retryBtnText: { color: '#0f2b48', fontWeight: '800' },
  progressCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    gap: 6,
  },
  progressTitle: { color: '#e0f2fe', fontWeight: '800', fontSize: 11, textTransform: 'uppercase' },
  progressDetail: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
  progressTrack: {
    height: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#34d399', borderRadius: 6 },
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  scrollContent: { padding: 20, alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  accessibilityBar: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  accessibilityText: { color: '#ffffff', fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
  fontBtn: { backgroundColor: 'rgba(255, 255, 255, 0.2)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8 },
  fontBtnActive: { backgroundColor: '#67e8f9' },
  fontBtnText: { color: '#ffffff', fontWeight: 'bold' },
  fontBtnTextActive: { color: '#0f2b48' },

  searchBox: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '500',
  },

  categoryContainer: { width: '100%', maxWidth: 420, marginBottom: 16 },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  categoryTitle: { color: '#67e8f9', fontWeight: '800', fontSize: 11, textTransform: 'uppercase' },
  categoryScroll: { gap: 8, paddingRight: 10 },
  categoryPill: { backgroundColor: 'rgba(255, 255, 255, 0.15)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  categoryPillActive: { backgroundColor: '#67e8f9' },
  categoryPillText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  categoryPillTextActive: { color: '#0f2b48', fontWeight: '800' },

  deckBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    marginBottom: 16,
  },
  deckBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  deckBadgeText: { color: '#67e8f9', fontWeight: '800', fontSize: 11, textTransform: 'uppercase' },
  masteryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  masteryPillActive: { backgroundColor: '#d1fae5' },
  masteryText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  masteryTextActive: { color: '#047857' },

  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 28,
    padding: 24,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  cardTablet: { maxWidth: 600, padding: 36 },
  emptyCard: { backgroundColor: '#ffffff', padding: 32, borderRadius: 24, width: '100%', maxWidth: 420, alignItems: 'center', gap: 8 },
  emptyTitle: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  emptyText: { color: '#64748b', fontSize: 13, textAlign: 'center', lineHeight: 18 },
  stepHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  stepBadge: { fontSize: 11, fontWeight: '800', color: '#0d5c75', backgroundColor: '#f0fdf4', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  stepBody: { alignItems: 'center', gap: 16 },
  subLabel: { fontSize: 12, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' },
  mainText: { fontWeight: '700', color: '#0f172a', textAlign: 'center' },
  spokenText: { fontWeight: '900', color: '#0f172a', textAlign: 'center' },
  phoneticText: { fontSize: 13, color: '#64748b', fontFamily: 'monospace' },
  tipBox: { backgroundColor: '#f0f9ff', borderColor: '#bae6fd', borderWidth: 1, padding: 12, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center' },
  tipText: { color: '#0369a1', fontSize: 12, fontWeight: '600', flex: 1 },
  toneSelector: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 14, padding: 4, width: '100%' },
  toneTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
  toneActiveWorkplace: { backgroundColor: '#059669' },
  toneActiveCasual: { backgroundColor: '#f59e0b' },
  toneActiveFormal: { backgroundColor: '#4f46e5' },
  toneText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  textWhite: { color: '#ffffff' },
  audioRow: { flexDirection: 'row', gap: 12, width: '100%' },
  audioBtn: { flex: 1, padding: 16, borderWidth: 1.5, borderColor: '#cbd5e1', borderRadius: 16, alignItems: 'center', gap: 6 },
  audioBtnDisabled: { opacity: 0.5 },
  audioBtnText: { fontSize: 12, fontWeight: '700', color: '#1e293b' },

  waveformContainer: { width: '100%', backgroundColor: '#f8fafc', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 },
  waveformHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  waveformTitle: { fontSize: 11, fontWeight: '800', color: '#0369a1', textTransform: 'uppercase' },
  waveformRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  waveformLabel: { fontSize: 10, fontWeight: '800', color: '#64748b', width: 44 },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, flex: 1, height: 32 },
  waveBar: { flex: 1, borderRadius: 3, minHeight: 4 },
  nativeBar: { backgroundColor: '#0284c7' },
  learnerBar: { backgroundColor: '#10b981' },

  micBtn: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#0284c7', justifyContent: 'center', alignItems: 'center', marginVertical: 8 },
  micBtnActive: { backgroundColor: '#dc2626' },

  selfCompareRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  playbackBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e0f2fe', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: '#bae6fd' },
  playbackBtnText: { color: '#0284c7', fontWeight: '700', fontSize: 13 },
  playbackBtnSecondary: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: '#f1f5f9' },
  playbackBtnSecondaryText: { color: '#64748b', fontWeight: '600', fontSize: 13 },

  feedbackBox: { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', padding: 12, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center' },
  feedbackText: { color: '#065f46', fontSize: 12, fontWeight: '600', flex: 1 },
  finishBtn: { width: '100%', backgroundColor: '#0f172a', paddingVertical: 16, borderRadius: 18, alignItems: 'center' },
  finishBtnText: { color: '#ffffff', fontWeight: 'bold' },
  completeTitle: { fontSize: 22, fontWeight: '900', color: '#0f172a' },
  completeSub: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 4, marginBottom: 8 },
  deckNavRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 420, marginTop: 16 },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255, 255, 255, 0.15)', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14 },
  navBtnText: { color: '#ffffff', fontWeight: 'bold', fontSize: 13 },
  updateRow: { width: '100%', maxWidth: 420, alignItems: 'center', marginTop: 24, marginBottom: 16 },
  updateBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255, 255, 255, 0.12)', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(103, 232, 249, 0.25)' },
  updateBtnText: { color: '#67e8f9', fontSize: 12, fontWeight: '700' },
  actionBtn: { width: '100%', backgroundColor: '#0d5c75', paddingVertical: 16, borderRadius: 18, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  actionBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 15 },
});
