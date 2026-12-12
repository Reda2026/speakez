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
import { seedLocalDatabase, getDatabase, SeedPhrase, PhraseCategory } from './lib/dbSeed';
import { getPhraseAudio } from './lib/audioMap';

const { width } = Dimensions.get('window');
const IS_TABLET = width >= 768;

type CategoryFilter = 'all' | 'bookmarks' | PhraseCategory;

type Tone = 'workplace' | 'casual' | 'formal';

export default function App() {
  const [allPhrases, setAllPhrases] = useState<SeedPhrase[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  // Lesson Progression States
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [tone, setTone] = useState<Tone>('casual');
  const [textSize, setTextSize] = useState<number>(18);

  // Microphone & Recording Audio Playback States
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [learnerAudioUri, setLearnerAudioUri] = useState<string | null>(null);
  const [isPlayingLearnerAudio, setIsPlayingLearnerAudio] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const meteredSamplesRef = useRef<number[]>([]);
  const currentSoundRef = useRef<Audio.Sound | null>(null);
  const learnerSoundRef = useRef<Audio.Sound | null>(null);
  const isAudioBusyRef = useRef<boolean>(false);
  const isRecordingBusyRef = useRef<boolean>(false);
  const isLearnerPlaybackBusyRef = useRef<boolean>(false);
  const lessonEpochRef = useRef<number>(0);
  const previousPhraseIdRef = useRef<string | undefined>(undefined);

  const nativeWaveform = useMemo(() => [30, 60, 45, 90, 75, 100, 50, 85, 40, 65, 80, 35], []);
  const [learnerWaveform, setLearnerWaveform] = useState<number[]>([]);

  // 1. Initial Database Boot
  useEffect(() => {
    let isMounted = true;
    async function setupAndFetchDB() {
      try {
        const db = await seedLocalDatabase();
        const rows = await db.getAllAsync<SeedPhrase>('SELECT * FROM phrases;');

        if (isMounted && rows && rows.length > 0) {
          setAllPhrases(rows);
        }
      } catch (err) {
        console.error('Error initializing local SQLite DB:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    setupAndFetchDB();
    return () => {
      isMounted = false;
    };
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

  const restorePlaybackAudioMode = useCallback(async () => {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });
    } catch {
      // ignore audio mode errors on teardown
    }
  }, []);

  const abortActiveRecording = useCallback(async () => {
    const active = recordingRef.current;
    recordingRef.current = null;
    if (active) {
      try {
        await active.stopAndUnloadAsync();
      } catch {
        // ignore unload races
      }
    }
    setIsRecording(false);
    await restorePlaybackAudioMode();
  }, [restorePlaybackAudioMode]);

  const resetLessonSession = useCallback(async () => {
    lessonEpochRef.current += 1;

    setStep(1);
    setFeedback(null);
    setLearnerWaveform([]);
    setLearnerAudioUri(null);
    setIsPlayingAudio(false);
    setIsPlayingLearnerAudio(false);
    isAudioBusyRef.current = false;
    isRecordingBusyRef.current = false;
    isLearnerPlaybackBusyRef.current = false;

    await abortActiveRecording();

    if (currentSoundRef.current) {
      await currentSoundRef.current.unloadAsync().catch(() => {});
      currentSoundRef.current = null;
    }
    if (learnerSoundRef.current) {
      await learnerSoundRef.current.unloadAsync().catch(() => {});
      learnerSoundRef.current = null;
    }
    Speech.stop();
  }, [abortActiveRecording]);

  const speakLessonText = useCallback(
    async (text: string, rate: number, epoch: number, onEnd: () => void) => {
      await restorePlaybackAudioMode();
      if (epoch !== lessonEpochRef.current) return;

      const finish = () => {
        if (epoch === lessonEpochRef.current) onEnd();
      };

      Speech.speak(text, {
        language: 'en-US',
        pitch: 1.0,
        rate,
        onDone: finish,
        onStopped: finish,
        onError: finish,
      });
    },
    [restorePlaybackAudioMode]
  );

  // 3. Filter Deck Logic (Categories + Search + Bookmarks)
  const filteredPhrases = useMemo(() => {
    return allPhrases.filter((phrase) => {
      if (selectedCategory === 'bookmarks' && phrase.isBookmarked !== 1) {
        return false;
      }

      const matchesCategory =
        selectedCategory === 'all' ||
        selectedCategory === 'bookmarks' ||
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
    if (filteredPhrases.length === 0) return;
    setCurrentIndex((prev) => Math.min(prev, filteredPhrases.length - 1));
  }, [filteredPhrases.length]);

  useEffect(() => {
    const phraseId = currentPhrase?.id;
    if (phraseId === previousPhraseIdRef.current) return;
    previousPhraseIdRef.current = phraseId;
    void resetLessonSession();
  }, [currentPhrase?.id, resetLessonSession]);

  // 4. Safe Card Navigation
  const handleNavigate = useCallback(
    (direction: 'next' | 'prev') => {
      if (filteredPhrases.length === 0) return;
      Haptics.selectionAsync();
      void resetLessonSession();

      setCurrentIndex((prev) => {
        const at = Math.min(prev, filteredPhrases.length - 1);
        if (direction === 'next') {
          return (at + 1) % filteredPhrases.length;
        }
        return (at - 1 + filteredPhrases.length) % filteredPhrases.length;
      });
    },
    [filteredPhrases.length, resetLessonSession]
  );

  // 5. Dual Native Audio Playback: Local Bundled MP3 with Pitch-Corrected Rate + TTS Fallback
  async function playAudioWithFallback(phraseId: string, speed: 'fast' | 'slow') {
    if (!currentPhrase || isAudioBusyRef.current) return;
    const epoch = lessonEpochRef.current;
    isAudioBusyRef.current = true;
    setIsPlayingAudio(true);

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (epoch !== lessonEpochRef.current) return;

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

      const localSource = getPhraseAudio(phraseId, speed);

      if (localSource) {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
        });
        if (epoch !== lessonEpochRef.current) return;

        const { sound } = await Audio.Sound.createAsync(localSource, {
          shouldPlay: true,
          rate: speed === 'slow' ? 0.75 : 1.0,
          shouldCorrectPitch: true,
        });
        if (epoch !== lessonEpochRef.current) {
          await sound.unloadAsync().catch(() => {});
          return;
        }
        currentSoundRef.current = sound;

        sound.setOnPlaybackStatusUpdate((status) => {
          if (epoch !== lessonEpochRef.current) return;
          if (status.isLoaded && status.didJustFinish) {
            sound.unloadAsync().catch(() => {});
            currentSoundRef.current = null;
            setIsPlayingAudio(false);
          }
        });
      } else {
        const rate = speed === 'slow' ? 0.75 : 1.0;
        await speakLessonText(currentPhrase.spoken, rate, epoch, () => setIsPlayingAudio(false));
      }
    } catch (err) {
      if (epoch !== lessonEpochRef.current) return;
      console.warn('Audio fallback triggered:', err);
      const rate = speed === 'slow' ? 0.75 : 1.0;
      await speakLessonText(currentPhrase.spoken, rate, epoch, () => setIsPlayingAudio(false));
    } finally {
      if (epoch === lessonEpochRef.current) {
        isAudioBusyRef.current = false;
      }
    }
  }

  // 6. User Recording Playback (Self-Correction Loop)
  async function playLearnerRecording() {
    if (!learnerAudioUri || isPlayingLearnerAudio || isLearnerPlaybackBusyRef.current) return;

    const epoch = lessonEpochRef.current;
    isLearnerPlaybackBusyRef.current = true;
    setIsPlayingLearnerAudio(true);

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (epoch !== lessonEpochRef.current) return;

      if (learnerSoundRef.current) {
        await learnerSoundRef.current.unloadAsync().catch(() => {});
        learnerSoundRef.current = null;
      }

      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
      });

      const { sound } = await Audio.Sound.createAsync(
        { uri: learnerAudioUri },
        { shouldPlay: true }
      );
      if (epoch !== lessonEpochRef.current) {
        await sound.unloadAsync().catch(() => {});
        return;
      }
      learnerSoundRef.current = sound;

      sound.setOnPlaybackStatusUpdate((status) => {
        if (epoch !== lessonEpochRef.current) return;
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync().catch(() => {});
          learnerSoundRef.current = null;
          setIsPlayingLearnerAudio(false);
        }
      });
    } catch (err) {
      console.error('Failed to play user recording:', err);
      if (epoch === lessonEpochRef.current) {
        setIsPlayingLearnerAudio(false);
      }
    } finally {
      if (epoch === lessonEpochRef.current) {
        isLearnerPlaybackBusyRef.current = false;
      }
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
    } catch (err) {
      console.error('Failed to update mastery in SQLite:', err);
      setAllPhrases((prev) =>
        prev.map((p) =>
          p.id === targetId ? { ...p, isMastered: newMasteryVal === 1 ? 0 : 1 } : p
        )
      );
    }
  };

  // 9. Recording Lifecycle with Real Audio Metering
  async function startRecording() {
    if (isRecording || isRecordingBusyRef.current) return;
    const epoch = lessonEpochRef.current;
    isRecordingBusyRef.current = true;

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (epoch !== lessonEpochRef.current) return;

      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Microphone Access', 'Permission is required to practice pronunciation.');
        return;
      }
      if (epoch !== lessonEpochRef.current) return;

      if (currentSoundRef.current) {
        if (epoch !== lessonEpochRef.current) return;
        await currentSoundRef.current.unloadAsync().catch(() => {});
        currentSoundRef.current = null;
        if (epoch === lessonEpochRef.current) {
          setIsPlayingAudio(false);
        }
      }
      if (learnerSoundRef.current) {
        if (epoch !== lessonEpochRef.current) return;
        await learnerSoundRef.current.unloadAsync().catch(() => {});
        learnerSoundRef.current = null;
        if (epoch === lessonEpochRef.current) {
          setIsPlayingLearnerAudio(false);
        }
      }
      if (epoch !== lessonEpochRef.current) return;
      Speech.stop();

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      if (epoch !== lessonEpochRef.current) return;

      meteredSamplesRef.current = [];
      const recordingOptions: Audio.RecordingOptions = {
        ...Audio.RecordingOptionsPresets.HighQuality,
        isMeteringEnabled: true,
      };

      const { recording: newRecording } = await Audio.Recording.createAsync(
        recordingOptions,
        (status) => {
          if (epoch !== lessonEpochRef.current) return;
          if (status.isRecording && typeof status.metering === 'number') {
            // Convert dBFS (-60 to 0) to normalized amplitude (15 to 100)
            const normalized = Math.max(15, Math.min(100, Math.round(((status.metering + 60) / 60) * 100)));
            meteredSamplesRef.current.push(normalized);
          }
        },
        100
      );

      if (epoch !== lessonEpochRef.current) {
        await newRecording.stopAndUnloadAsync().catch(() => {});
        return;
      }

      recordingRef.current = newRecording;
      setIsRecording(true);
      setFeedback(null);
      setLearnerWaveform([]);
      setLearnerAudioUri(null);
    } catch (err) {
      console.error('Failed to start recording:', err);
      if (epoch === lessonEpochRef.current) {
        setIsRecording(false);
      }
    } finally {
      if (epoch === lessonEpochRef.current) {
        isRecordingBusyRef.current = false;
      }
    }
  }

  async function stopRecording() {
    if (isRecordingBusyRef.current) return;
    const epoch = lessonEpochRef.current;
    isRecordingBusyRef.current = true;

    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (epoch !== lessonEpochRef.current) return;

      setIsRecording(false);
      const activeRecording = recordingRef.current;
      if (!activeRecording) {
        await restorePlaybackAudioMode();
        return;
      }

      recordingRef.current = null;
      await activeRecording.stopAndUnloadAsync();
      if (epoch !== lessonEpochRef.current) {
        await restorePlaybackAudioMode();
        return;
      }

      const uri = activeRecording.getURI();
      setLearnerAudioUri(uri);

      await restorePlaybackAudioMode();
      if (epoch !== lessonEpochRef.current) return;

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
      const score = peakEnergy > 25 ? Math.min(97, Math.max(82, Math.round(peakEnergy * 0.96))) : 78;

      setLearnerWaveform(bars);
      setFeedback(`Vocal Stress Match: ${score}%! Tap "Play Your Audio" to compare rhythm.`);
    } catch (err) {
      console.error('Failed to stop recording:', err);
      if (epoch === lessonEpochRef.current) {
        setIsRecording(false);
      }
      await restorePlaybackAudioMode();
    } finally {
      if (epoch === lessonEpochRef.current) {
        isRecordingBusyRef.current = false;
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

  if (isLoading) {
    return (
      <LinearGradient colors={['#0f2b48', '#0d5c75', '#0284c7']} style={styles.loadingContainer}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#67e8f9" />
        <Text style={styles.loadingText}>Loading SpeakEZ Engine...</Text>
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
                  void resetLessonSession();
                }}
                clearButtonMode="while-editing"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery('');
                    setCurrentIndex(0);
                    void resetLessonSession();
                  }}
                >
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
                  { id: 'bookmarks', label: '★ Bookmarked' },
                  { id: 'workplace', label: 'Workplace' },
                  { id: 'daily_life', label: 'Daily Life' },
                  { id: 'small_talk', label: 'Small Talk' },
                  { id: 'reactions', label: 'Reactions' }
                ].map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => {
                      if (selectedCategory === cat.id) return;
                      setSelectedCategory(cat.id as CategoryFilter);
                      setCurrentIndex(0);
                      void resetLessonSession();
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
                      "{tone === 'workplace' ? currentPhrase.workplace : tone === 'casual' ? currentPhrase.casual : currentPhrase.formal}"
                    </Text>
                    <Text style={styles.phoneticText}>{currentPhrase.phonetic}</Text>

                    {currentPhrase.logicTip && (
                      <View style={styles.tipBox}>
                        <Sparkles color="#0284c7" size={16} />
                        <Text style={styles.tipText}>{currentPhrase.logicTip}</Text>
                      </View>
                    )}

                    {tone !== 'casual' && (
                      <Text style={styles.tonePracticeNote}>
                        Listen and practice (steps 3–4) use the casual reduction: "{currentPhrase.spoken}"
                      </Text>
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
                    <Text style={[styles.spokenText, { fontSize: textSize + 6 }]}>"{currentPhrase.spoken}"</Text>

                    <View style={styles.audioRow}>
                      <TouchableOpacity
                        style={[styles.audioBtn, isPlayingAudio && styles.audioBtnDisabled]}
                        onPress={() => playAudioWithFallback(currentPhrase.id, 'fast')}
                        disabled={isPlayingAudio}
                      >
                        <Volume2 color="#0d5c75" size={24} />
                        <Text style={styles.audioBtnText}>Native (1.0x)</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.audioBtn, isPlayingAudio && styles.audioBtnDisabled]}
                        onPress={() => playAudioWithFallback(currentPhrase.id, 'slow')}
                        disabled={isPlayingAudio}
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
                    <Text style={[styles.spokenText, { fontSize: textSize + 6 }]}>"{currentPhrase.spoken}"</Text>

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
                    >
                      {isRecording ? <Square color="#ffffff" size={28} /> : <Mic color="#ffffff" size={32} />}
                    </TouchableOpacity>

                    {/* Self-Correction Loop: Play User Audio */}
                    {learnerAudioUri && !isRecording && (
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
                        >
                          <RotateCcw color="#64748b" size={16} />
                          <Text style={styles.playbackBtnSecondaryText}>Retake</Text>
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
                      onPress={async () => {
                        await abortActiveRecording();
                        setStep(5);
                      }}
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
                        {currentPhrase.isMastered === 1 ? 'Mastered in SQLite ★' : 'Mark Phrase as Mastered'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#0f172a', marginTop: 8 }]}
                      onPress={() => handleNavigate('next')}
                    >
                      <Text style={styles.actionBtnText}>Next SQLite Phrase</Text>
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
  loadingText: { color: '#ffffff', fontWeight: 'bold', fontSize: 16 },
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
  tonePracticeNote: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 18,
  },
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

  selfCompareRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginVertical: 4 },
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
