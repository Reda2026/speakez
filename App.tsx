import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Alert,
  ActivityIndicator,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  StatusBar as RNStatusBar,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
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
import { resolvePhraseAudio, warmBundledAudioCache } from './lib/audioMap';
import { assessPronunciationFromRecording, isCloudAsrConfigured } from './lib/cloudAsr';

const { width } = Dimensions.get('window');
const IS_TABLET = width >= 768;

type CategoryFilter = 'all' | 'bookmarks' | 'needs_practice' | PhraseCategory;

function SpeakEZApp() {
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

  const recordingRef = useRef<Audio.Recording | null>(null);
  const isFinalizingRecordingRef = useRef<boolean>(false);
  const feedbackSessionRef = useRef<number>(0);
  const meteredSamplesRef = useRef<number[]>([]);
  const currentSoundRef = useRef<Audio.Sound | null>(null);
  const learnerSoundRef = useRef<Audio.Sound | null>(null);
  const isAudioBusyRef = useRef<boolean>(false);
  const playbackGenerationRef = useRef<number>(0);
  const shadowPlaybackSessionRef = useRef<number>(0);
  const [isFinalizingRecording, setIsFinalizingRecording] = useState<boolean>(false);

  const invalidateFeedbackSession = useCallback(() => {
    feedbackSessionRef.current += 1;
    shadowPlaybackSessionRef.current += 1;
    playbackGenerationRef.current += 1;
  }, []);

  const bumpFeedbackSessionOnly = useCallback(() => {
    feedbackSessionRef.current += 1;
  }, []);

  const unloadActiveSounds = useCallback(async () => {
    if (currentSoundRef.current) {
      await currentSoundRef.current.unloadAsync().catch(() => {});
      currentSoundRef.current = null;
    }
    if (learnerSoundRef.current) {
      await learnerSoundRef.current.unloadAsync().catch(() => {});
      learnerSoundRef.current = null;
      setIsPlayingLearnerAudio(false);
    }
    Speech.stop();
  }, []);

  const interruptAllPlayback = useCallback(async () => {
    playbackGenerationRef.current += 1;
    shadowPlaybackSessionRef.current += 1;
    isAudioBusyRef.current = false;
    setIsPlayingAudio(false);
    await unloadActiveSounds();
  }, [unloadActiveSounds]);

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

  useEffect(() => {
    warmBundledAudioCache().catch(() => {});
  }, []);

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

  // 4. Safe Card Navigation
  const handleNavigate = useCallback(
    (direction: 'next' | 'prev') => {
      if (filteredPhrases.length === 0) return;
      Haptics.selectionAsync();
      setStep(1);
      invalidateFeedbackSession();
      setFeedback(null);
      setLearnerWaveform([]);
      setLearnerAudioUri(null);

      if (recordingRef.current && !isFinalizingRecordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
        setIsRecording(false);
      }
      if (!isFinalizingRecordingRef.current) {
        setIsFinalizingRecording(false);
      }

      interruptAllPlayback();

      if (direction === 'next') {
        setCurrentIndex((prev) => (prev + 1) % filteredPhrases.length);
      } else {
        setCurrentIndex((prev) => (prev - 1 + filteredPhrases.length) % filteredPhrases.length);
      }
    },
    [filteredPhrases.length, invalidateFeedbackSession, interruptAllPlayback]
  );

  const stopActivePlayback = useCallback(async () => {
    await unloadActiveSounds();
  }, [unloadActiveSounds]);

  const playSpokenAudio = useCallback(
    async (phraseId: string, spokenText: string, speed: 'fast' | 'slow'): Promise<boolean> => {
      if (isAudioBusyRef.current) return false;
      const generation = ++playbackGenerationRef.current;
      isAudioBusyRef.current = true;
      setIsPlayingAudio(true);

      const releaseIfCurrent = () => {
        if (generation !== playbackGenerationRef.current) return;
        isAudioBusyRef.current = false;
        setIsPlayingAudio(false);
      };

      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        await stopActivePlayback();

        if (generation !== playbackGenerationRef.current) {
          return false;
        }

        const localSource = await resolvePhraseAudio(phraseId, speed);
        const rate = localSource ? 1.0 : speed === 'slow' ? 0.75 : 1.0;

        if (localSource) {
          await Audio.setAudioModeAsync({
            playsInSilentModeIOS: true,
            allowsRecordingIOS: false,
          });

          const { sound } = await Audio.Sound.createAsync(localSource, {
            shouldPlay: true,
            rate,
            shouldCorrectPitch: true,
          });
          currentSoundRef.current = sound;

          return await new Promise<boolean>((resolve) => {
            const settle = (completed: boolean) => {
              sound.setOnPlaybackStatusUpdate(null);
              sound.unloadAsync().catch(() => {});
              if (currentSoundRef.current === sound) {
                currentSoundRef.current = null;
              }
              if (completed) {
                releaseIfCurrent();
              }
              resolve(completed && generation === playbackGenerationRef.current);
            };
            sound.setOnPlaybackStatusUpdate((status) => {
              if (!status.isLoaded) {
                settle(false);
                return;
              }
              if (status.didJustFinish) {
                settle(true);
              }
            });
          });
        }

        return await new Promise<boolean>((resolve) => {
          Speech.speak(spokenText, {
            language: 'en-US',
            pitch: 1.0,
            rate,
            onDone: () => {
              releaseIfCurrent();
              resolve(generation === playbackGenerationRef.current);
            },
            onStopped: () => {
              resolve(false);
            },
            onError: () => {
              releaseIfCurrent();
              resolve(false);
            },
          });
        });
      } catch (err) {
        console.warn('Audio fallback triggered:', err);
        return await new Promise<boolean>((resolve) => {
          Speech.speak(spokenText, {
            language: 'en-US',
            pitch: 1.0,
            rate: speed === 'slow' ? 0.75 : 1.0,
            onDone: () => {
              releaseIfCurrent();
              resolve(generation === playbackGenerationRef.current);
            },
            onStopped: () => {
              resolve(false);
            },
            onError: () => {
              releaseIfCurrent();
              resolve(false);
            },
          });
        });
      }
    },
    [stopActivePlayback]
  );

  async function playAudioWithFallback(phraseId: string, spokenText: string, speed: 'fast' | 'slow') {
    if (!currentPhrase) return;
    await playSpokenAudio(phraseId, spokenText, speed);
  }

  const playLearnerRecordingInternal = useCallback(
    async (shadowSession?: number): Promise<boolean> => {
      if (!learnerAudioUri) return false;
      if (shadowSession !== undefined && shadowSession !== shadowPlaybackSessionRef.current) {
        return false;
      }

      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setIsPlayingLearnerAudio(true);

      try {
        if (learnerSoundRef.current) {
          await learnerSoundRef.current.unloadAsync().catch(() => {});
          learnerSoundRef.current = null;
        }

        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
        });

        const { sound } = await Audio.Sound.createAsync({ uri: learnerAudioUri }, { shouldPlay: true });
        learnerSoundRef.current = sound;

        return await new Promise<boolean>((resolve) => {
          const settle = (completed: boolean) => {
            sound.setOnPlaybackStatusUpdate(null);
            sound.unloadAsync().catch(() => {});
            if (learnerSoundRef.current === sound) {
              learnerSoundRef.current = null;
            }
            setIsPlayingLearnerAudio(false);
            const shadowOk =
              shadowSession === undefined || shadowSession === shadowPlaybackSessionRef.current;
            resolve(completed && shadowOk);
          };
          sound.setOnPlaybackStatusUpdate((status) => {
            if (!status.isLoaded) {
              settle(false);
              return;
            }
            if (status.didJustFinish) {
              settle(true);
            }
          });
        });
      } catch (err) {
        console.error('Failed to play user recording:', err);
        setIsPlayingLearnerAudio(false);
        return false;
      }
    },
    [learnerAudioUri]
  );

  // 6. User Recording Playback (Self-Correction Loop)
  async function playLearnerRecording() {
    if (!learnerAudioUri || isPlayingLearnerAudio) return;
    await playLearnerRecordingInternal();
  }

  async function playShadowComparison() {
    if (!currentPhrase || isPlayingAudio || isPlayingLearnerAudio) return;
    const shadowSession = ++shadowPlaybackSessionRef.current;
    const spokenText = getPhraseVariant(currentPhrase, tone);
    const modelCompleted = await playSpokenAudio(currentPhrase.id, spokenText, 'slow');
    if (!modelCompleted || shadowSession !== shadowPlaybackSessionRef.current) return;
    if (learnerAudioUri) {
      await playLearnerRecordingInternal(shadowSession);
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
    if (!currentPhrase) return;
    try {
      const stats = await logPhrasePractice(currentPhrase.id);
      setPracticeStats(stats);
    } catch (err) {
      console.warn('Could not log practice session:', err);
    }
    setStep(5);
  };

  async function restorePlaybackAudioMode() {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    }).catch(() => {});
  }

  // 9. Recording Lifecycle with Real Audio Metering
  async function startRecording() {
    if (isFinalizingRecordingRef.current) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Microphone Access', 'Permission is required to practice pronunciation.');
        return;
      }

      bumpFeedbackSessionOnly();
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
    const activeRecording = recordingRef.current;
    if (!activeRecording || isFinalizingRecordingRef.current) return;

    isFinalizingRecordingRef.current = true;
    setIsFinalizingRecording(true);
    const feedbackSession = feedbackSessionRef.current;
    let unloadSucceeded = false;

    try {
      await activeRecording.stopAndUnloadAsync();
      unloadSucceeded = true;
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await restorePlaybackAudioMode();

      if (feedbackSession !== feedbackSessionRef.current) {
        return;
      }

      const uri = activeRecording.getURI();
      setLearnerAudioUri(uri);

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
        bars = [28, 58, 42, 86, 72, 94, 48, 82, 38, 62, 76, 32];
      }

      const peakEnergy = Math.max(...bars);
      const rhythmNote =
        peakEnergy > 40
          ? 'Solid volume — compare pacing with the model audio.'
          : 'Recording is quiet — move closer to the mic and try again.';

      if (feedbackSession !== feedbackSessionRef.current) {
        return;
      }
      setLearnerWaveform(bars);

      const rhythmFeedback = `Rhythm check (mic levels only, not pronunciation): ${rhythmNote} Use "Shadow compare" to hear model then you.`;

      if (uri && currentPhrase && feedbackSession === feedbackSessionRef.current) {
        const expectedVariants = [
          currentPhrase.written,
          currentPhrase.formal,
          currentPhrase.workplace,
          currentPhrase.spoken,
          getPhraseVariant(currentPhrase, tone as PhraseTone),
        ];
        const cloudAssessment = await assessPronunciationFromRecording(uri, expectedVariants);
        if (cloudAssessment && feedbackSession === feedbackSessionRef.current) {
          setFeedback(cloudAssessment.feedback);
          return;
        }
      }

      if (feedbackSession === feedbackSessionRef.current) {
        const asrHint = isCloudAsrConfigured()
          ? ' Cloud scoring unavailable — using rhythm check.'
          : '';
        setFeedback(`${rhythmFeedback}${asrHint}`);
      }
    } catch (err) {
      console.error('Failed to stop recording:', err);
      try {
        await activeRecording.stopAndUnloadAsync();
        unloadSucceeded = true;
        await restorePlaybackAudioMode();
      } catch (retryErr) {
        console.warn('Retry stop recording failed:', retryErr);
        await restorePlaybackAudioMode();
        try {
          const status = await activeRecording.getStatusAsync();
          const recorderStillLive = status.isRecording || status.canRecord;
          if (!recorderStillLive) {
            unloadSucceeded = true;
          }
        } catch {
          // If status is unavailable, keep the handle so the user can tap stop again.
        }
        if (!unloadSucceeded) {
          Alert.alert(
            'Could not finish recording',
            'Tap stop again to end this take. If it keeps failing, switch cards and try a new phrase.'
          );
        }
      }
    } finally {
      isFinalizingRecordingRef.current = false;
      setIsFinalizingRecording(false);
      if (unloadSucceeded && recordingRef.current === activeRecording) {
        recordingRef.current = null;
        setIsRecording(false);
      }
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
                    <Text style={styles.phoneticText}>{currentPhrase.phonetic}</Text>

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
                    <Text style={styles.subLabel}>
                      {isCloudAsrConfigured() ? 'Record & speech match' : 'Record & match rhythm'}
                    </Text>
                    {!isCloudAsrConfigured() && (
                      <Text style={styles.asrHintText}>
                        Optional: set EXPO_PUBLIC_ASR_PROXY_URL for cloud word-match scoring (see README).
                      </Text>
                    )}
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
                      disabled={isFinalizingRecording}
                      style={[styles.micBtn, (isRecording || isFinalizingRecording) && styles.micBtnActive]}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isFinalizingRecording
                          ? 'Processing recording'
                          : isRecording
                            ? 'Stop recording'
                            : 'Start recording your voice'
                      }
                      accessibilityState={{ busy: isRecording || isFinalizingRecording }}
                    >
                      {isFinalizingRecording ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : isRecording ? (
                        <Square color="#ffffff" size={28} />
                      ) : (
                        <Mic color="#ffffff" size={32} />
                      )}
                    </TouchableOpacity>

                    {/* Self-Correction Loop: Play User Audio */}
                    {learnerAudioUri && !isRecording && !isFinalizingRecording && (
                      <View style={styles.selfCompareRow}>
                        <TouchableOpacity
                          style={styles.playbackBtn}
                          onPress={playLearnerRecording}
                          disabled={isPlayingLearnerAudio}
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
                      style={styles.finishBtn}
                      onPress={handleCompletePractice}
                      accessibilityRole="button"
                      accessibilityLabel="Complete practice for this phrase"
                    >
                      <Text style={styles.finishBtnText}>Complete Practice</Text>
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
  asrHintText: { fontSize: 11, color: '#64748b', marginTop: 4, lineHeight: 16 },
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

export default function App() {
  return (
    <SafeAreaProvider>
      <SpeakEZApp />
    </SafeAreaProvider>
  );
}
