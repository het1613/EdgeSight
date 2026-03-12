import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { Accelerometer } from 'expo-sensors';
import * as Haptics from 'expo-haptics';


const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Types ──────────────────────────────────────────────────────────────────
type MeasurementStep = 'distance' | 'base' | 'top' | 'result';

// ── Colors ─────────────────────────────────────────────────────────────────
const COLORS = {
  bg: '#0a0e1a',
  surface: '#131829',
  surfaceLight: '#1a2038',
  accent: '#00d4ff',
  accentDim: 'rgba(0, 212, 255, 0.15)',
  accentGlow: 'rgba(0, 212, 255, 0.3)',
  success: '#00ff88',
  successDim: 'rgba(0, 255, 136, 0.15)',
  warning: '#ffaa00',
  warningDim: 'rgba(255, 170, 0, 0.15)',
  error: '#ff4466',
  text: '#e8ecf4',
  textDim: '#6b7394',
  border: '#1e2542',
};

export default function ClinometerScreen() {
  // ── State ──────────────────────────────────────────────────────────────
  const [step, setStep] = useState<MeasurementStep>('distance');
  const [distance, setDistance] = useState('');
  const [currentAngle, setCurrentAngle] = useState(0);
  const [baseAngle, setBaseAngle] = useState<number | null>(null);
  const [topAngle, setTopAngle] = useState<number | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [sensorAvailable, setSensorAvailable] = useState(true);

  // ── Animated values ────────────────────────────────────────────────────
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const needleRotation = useRef(new Animated.Value(0)).current;
  const captureFlash = useRef(new Animated.Value(0)).current;

  // ── Refs ───────────────────────────────────────────────────────────────
  const stepRef = useRef(step);
  const currentAngleRef = useRef(currentAngle);
  const distanceRef = useRef(distance);
  const baseAngleRef = useRef(baseAngle);

  // Keep refs in sync
  useEffect(() => { stepRef.current = step; }, [step]);
  useEffect(() => { currentAngleRef.current = currentAngle; }, [currentAngle]);
  useEffect(() => { distanceRef.current = distance; }, [distance]);
  useEffect(() => { baseAngleRef.current = baseAngle; }, [baseAngle]);

  // ── Entry animation ────────────────────────────────────────────────────
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // ── Pulse animation for capture prompt ─────────────────────────────────
  useEffect(() => {
    if (step === 'base' || step === 'top') {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [step]);

  // ── Accelerometer for pitch angle ─────────────────────────────────────
  useEffect(() => {
    let subscription: ReturnType<typeof Accelerometer.addListener> | null = null;

    const startSensor = async () => {
      const available = await Accelerometer.isAvailableAsync();
      setSensorAvailable(available);
      if (!available) return;

      Accelerometer.setUpdateInterval(50); // 20 Hz

      subscription = Accelerometer.addListener(({ x, y, z }) => {
        // When phone is held vertically with long edge as sighting line:
        // pitch = angle of phone tilt from vertical
        // For the long edge (Y-axis) to act as the sighting line:
        // We calculate the elevation angle of the Y-axis relative to horizontal.
        const pitchRad = Math.atan2(-y, Math.sqrt(x * x + z * z));
        const pitchDeg = pitchRad * (180 / Math.PI);
        setCurrentAngle(pitchDeg);

        // Animate needle
        Animated.spring(needleRotation, {
          toValue: pitchDeg,
          useNativeDriver: true,
          friction: 15,
          tension: 60,
        }).start();
      });
    };

    startSensor();

    return () => {
      subscription?.remove();
    };
  }, []);



  // ── Capture handler ────────────────────────────────────────────────────
  const handleCapture = useCallback(() => {
    const currentStep = stepRef.current;
    const angle = currentAngleRef.current;

    if (currentStep === 'base') {
      setBaseAngle(angle);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      flashCapture();
      setStep('top');
    } else if (currentStep === 'top') {
      setTopAngle(angle);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      flashCapture();

      // Calculate height
      const d = parseFloat(distanceRef.current);
      const base = baseAngleRef.current;
      if (!isNaN(d) && base !== null) {
        const thetaTop = angle * (Math.PI / 180);
        const thetaBase = base * (Math.PI / 180);
        const h = d * (Math.tan(thetaTop) - Math.tan(thetaBase));
        setHeight(Math.abs(h));
      }
      setStep('result');
    }
  }, []);

  // ── Flash animation on capture ─────────────────────────────────────────
  const flashCapture = () => {
    captureFlash.setValue(1);
    Animated.timing(captureFlash, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  };

  // ── Proceed from distance input ────────────────────────────────────────
  const handleDistanceConfirm = () => {
    const d = parseFloat(distance);
    if (isNaN(d) || d <= 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setStep('base');
  };

  // ── Reset everything ──────────────────────────────────────────────────
  const handleReset = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStep('distance');
    setDistance('');
    setBaseAngle(null);
    setTopAngle(null);
    setHeight(null);
  };

  // ── Angle display helper ──────────────────────────────────────────────
  const formatAngle = (angle: number) => {
    const abs = Math.abs(angle);
    const deg = Math.floor(abs);
    const min = Math.floor((abs - deg) * 60);
    const sign = angle >= 0 ? '+' : '-';
    return `${sign}${deg}°${min.toString().padStart(2, '0')}'`;
  };

  // ── Step indicator ─────────────────────────────────────────────────────
  const steps: { key: MeasurementStep; label: string }[] = [
    { key: 'distance', label: 'Distance' },
    { key: 'base', label: 'Base ∠' },
    { key: 'top', label: 'Top ∠' },
    { key: 'result', label: 'Result' },
  ];

  const stepIndex = steps.findIndex((s) => s.key === step);

  // ── Needle rotation interpolation ──────────────────────────────────────
  const needleRotate = needleRotation.interpolate({
    inputRange: [-90, 90],
    outputRange: ['-90deg', '90deg'],
  });

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Capture flash overlay */}
      <Animated.View
        style={[styles.flashOverlay, { opacity: captureFlash }]}
        pointerEvents="none"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.fullScreenButton}
          onPress={step === 'base' || step === 'top' ? handleCapture : undefined}
          disabled={step !== 'base' && step !== 'top'}
        >
          <Animated.View
            style={[
              styles.content,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {/* ── Header ────────────────────────────────────────────── */}
            <View style={styles.header}>
              <Text style={styles.appTitle}>EDGESIGHT</Text>
              <Text style={styles.appSubtitle}>Digital Clinometer</Text>
            </View>

            {/* ── Step Progress ─────────────────────────────────────── */}
            <View style={styles.stepBar}>
              {steps.map((s, i) => (
                <View key={s.key} style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepDot,
                      i < stepIndex && styles.stepDotDone,
                      i === stepIndex && styles.stepDotActive,
                    ]}
                  >
                    {i < stepIndex && <Text style={styles.stepCheck}>✓</Text>}
                    {i === stepIndex && (
                      <View style={styles.stepDotInner} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      i === stepIndex && styles.stepLabelActive,
                      i < stepIndex && styles.stepLabelDone,
                    ]}
                  >
                    {s.label}
                  </Text>
                  {i < steps.length - 1 && (
                    <View
                      style={[
                        styles.stepLine,
                        i < stepIndex && styles.stepLineDone,
                      ]}
                    />
                  )}
                </View>
              ))}
            </View>

            {/* ── Distance Input Step ───────────────────────────────── */}
            {step === 'distance' && (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Horizontal Distance</Text>
                </View>
                <Text style={styles.cardDescription}>
                  Measure the horizontal distance from your position to the object, then enter it below.
                </Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    placeholder="0.00"
                    placeholderTextColor={COLORS.textDim}
                    keyboardType="decimal-pad"
                    value={distance}
                    onChangeText={setDistance}
                    selectionColor={COLORS.accent}
                  />
                  <Text style={styles.inputUnit}>m</Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    (!distance || parseFloat(distance) <= 0) &&
                    styles.primaryButtonDisabled,
                  ]}
                  onPress={handleDistanceConfirm}
                  disabled={!distance || parseFloat(distance) <= 0}
                  activeOpacity={0.7}
                >
                  <Text style={styles.primaryButtonText}>Continue</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ── Angle Measurement Steps ───────────────────────────── */}
            {(step === 'base' || step === 'top') && (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>
                    {step === 'base'
                      ? 'Align with Object Base'
                      : 'Align with Object Top'}
                  </Text>
                </View>
                <Text style={styles.cardDescription}>
                  {step === 'base'
                    ? 'Hold the phone vertically and align the right long edge with the base of the object.'
                    : 'Now tilt the phone upward and align the right long edge with the top of the object.'}
                </Text>

                {/* ── Inclinometer Gauge ──────────────────────────────── */}
                <View style={styles.gaugeContainer}>
                  {/* Arc markings */}
                  {[-60, -45, -30, -15, 0, 15, 30, 45, 60].map((tick) => (
                    <View
                      key={tick}
                      style={[
                        styles.gaugeTick,
                        {
                          transform: [
                            { rotate: `${tick}deg` },
                            { translateY: -95 },
                          ],
                        },
                        tick === 0 && styles.gaugeTickZero,
                      ]}
                    />
                  ))}
                  {[-60, -30, 0, 30, 60].map((tick) => (
                    <Text
                      key={`label-${tick}`}
                      style={[
                        styles.gaugeLabel,
                        {
                          transform: [
                            { rotate: `${tick}deg` },
                            { translateY: -75 },
                            { rotate: `${-tick}deg` },
                          ],
                        },
                      ]}
                    >
                      {tick}°
                    </Text>
                  ))}

                  {/* Needle */}
                  <Animated.View
                    style={[
                      styles.needle,
                      { transform: [{ rotate: needleRotate }] },
                    ]}
                  >
                    <View style={styles.needleLine} />
                    <View style={styles.needleTip} />
                  </Animated.View>

                  {/* Center dot */}
                  <View style={styles.gaugeCenter} />
                </View>

                {/* ── Live Angle Readout ──────────────────────────────── */}
                <View style={styles.angleReadout}>
                  <Text style={styles.angleValue}>
                    {formatAngle(currentAngle)}
                  </Text>
                  <Text style={styles.angleLabel}>ELEVATION ANGLE</Text>
                </View>

                {/* ── Captured angles ─────────────────────────────────── */}
                {baseAngle !== null && step === 'top' && (
                  <View style={styles.capturedAngle}>
                    <Text style={styles.capturedLabel}>Base angle captured</Text>
                    <Text style={styles.capturedValue}>
                      {formatAngle(baseAngle)}
                    </Text>
                  </View>
                )}

                {/* ── Capture Button (fallback) ──────────────────────── */}
                <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                  <TouchableOpacity
                    style={styles.captureButton}
                    onPress={handleCapture}
                    activeOpacity={0.7}
                  >
                    <View style={styles.captureButtonInner}>
                      <Text style={styles.captureButtonIcon}>◉</Text>
                    </View>
                  </TouchableOpacity>
                </Animated.View>
                <Text style={styles.captureHint}>
                  Tap <Text style={styles.captureHintBold}>ANYWHERE</Text>{' '}
                  on the screen to capture
                </Text>
              </View>
            )}

            {/* ── Result Step ───────────────────────────────────────── */}
            {step === 'result' && height !== null && (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Measurement Result</Text>
                </View>

                {/* Height Result */}
                <View style={styles.resultBox}>
                  <Text style={styles.resultLabel}>ESTIMATED HEIGHT</Text>
                  <Text style={styles.resultValue}>
                    {height.toFixed(2)}
                  </Text>
                  <Text style={styles.resultUnit}>meters</Text>
                </View>

                {/* ── Visual Diagram ──────────────────────────────────────── */}
                <View style={styles.diagramBox}>
                  {/* Person */}
                  <View style={styles.diagramPerson}>
                    <Text style={styles.diagramEmoji}>📱</Text>
                    <Text style={styles.diagramPersonLabel}>You</Text>
                  </View>

                  {/* Abstract Lines representation */}
                  <View style={styles.diagramLines}>
                    {/* Sight lines */}
                    <View style={styles.diagramSightLineTop} />
                    <View style={styles.diagramSightLineBottom} />
                    
                    {/* Distance Line */}
                    <View style={styles.diagramDistanceLine}>
                       <Text style={styles.diagramDistanceBadge}>{distance}m</Text>
                    </View>

                    {/* Angles */}
                    <View style={styles.diagramAnglesContainer} pointerEvents="none">
                       <View style={styles.diagramAngleTopBox}>
                          <Text style={styles.diagramAngleBadgeTop}>
                            ∠ {topAngle !== null ? formatAngle(topAngle) : '—'}
                          </Text>
                       </View>
                       <View style={styles.diagramAngleBottomBox}>
                          <Text style={styles.diagramAngleBadgeBottom}>
                            ∠ {baseAngle !== null ? formatAngle(baseAngle) : '—'}
                          </Text>
                       </View>
                    </View>
                  </View>

                  {/* Object */}
                  <View style={styles.diagramObjectWrap}>
                    {topAngle !== null && (
                      <Text style={styles.diagramHeightTop}>
                        {Math.abs(parseFloat(distance) * Math.tan(topAngle * (Math.PI / 180))).toFixed(2)}m
                      </Text>
                    )}
                    <Text style={styles.diagramHeightTotal}>{height.toFixed(2)}m</Text>
                    {baseAngle !== null && (
                      <Text style={styles.diagramHeightBottom}>
                        {Math.abs(parseFloat(distance) * Math.tan(baseAngle * (Math.PI / 180))).toFixed(2)}m
                      </Text>
                    )}
                    <View style={styles.diagramWall}>
                      <Text style={{ fontSize: 18 }}>🌲</Text>
                    </View>
                  </View>
                </View>

                {/* Measurement Details */}
                <View style={styles.detailsGrid}>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Distance</Text>
                    <Text style={styles.detailValue}>{distance} m</Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Base Angle</Text>
                    <Text style={styles.detailValue}>
                      {baseAngle !== null ? formatAngle(baseAngle) : '—'}
                    </Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Top Angle</Text>
                    <Text style={styles.detailValue}>
                      {topAngle !== null ? formatAngle(topAngle) : '—'}
                    </Text>
                  </View>
                </View>

                {/* Formula note */}
                <View style={styles.formulaBox}>
                  <Text style={styles.formulaText}>
                    h = d × (tan(θ_top) − tan(θ_base))
                  </Text>
                </View>

                {/* Reset */}
                <TouchableOpacity
                  style={styles.resetButton}
                  onPress={handleReset}
                  activeOpacity={0.7}
                >
                  <Text style={styles.resetButtonText}>New Measurement</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ── Sensor warning ────────────────────────────────────── */}
            {!sensorAvailable && (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>
                  ⚠️ Motion sensors not available on this device. Angle
                  measurement requires accelerometer access.
                </Text>
              </View>
            )}
          </Animated.View>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.accent,
    zIndex: 100,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  fullScreenButton: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
  },

  // ── Header ───────────────────────────────────────────────────
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  appTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.accent,
    letterSpacing: 6,
  },
  appSubtitle: {
    fontSize: 13,
    color: COLORS.textDim,
    letterSpacing: 3,
    marginTop: 4,
    textTransform: 'uppercase',
  },

  // ── Step Bar ─────────────────────────────────────────────────
  stepBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    paddingHorizontal: 10,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  stepDotDone: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.successDim,
  },
  stepDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },
  stepCheck: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: '700',
  },
  stepLabel: {
    fontSize: 10,
    color: COLORS.textDim,
    marginLeft: 4,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  stepLabelActive: {
    color: COLORS.accent,
  },
  stepLabelDone: {
    color: COLORS.success,
  },
  stepLine: {
    width: 20,
    height: 1.5,
    backgroundColor: COLORS.border,
    marginHorizontal: 6,
  },
  stepLineDone: {
    backgroundColor: COLORS.success,
  },

  // ── Card ─────────────────────────────────────────────────────
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardIcon: {
    fontSize: 22,
    marginRight: 10,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  cardDescription: {
    fontSize: 14,
    color: COLORS.textDim,
    lineHeight: 20,
    marginBottom: 24,
  },

  // ── Input ────────────────────────────────────────────────────
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  input: {
    flex: 1,
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.text,
    paddingVertical: 16,
    fontVariant: ['tabular-nums'],
  },
  inputUnit: {
    fontSize: 18,
    color: COLORS.textDim,
    fontWeight: '600',
    marginLeft: 8,
  },

  // ── Primary Button ───────────────────────────────────────────
  primaryButton: {
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    backgroundColor: COLORS.surfaceLight,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.bg,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // ── Gauge ────────────────────────────────────────────────────
  gaugeContainer: {
    width: 220,
    height: 220,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  gaugeTick: {
    position: 'absolute',
    width: 2,
    height: 12,
    backgroundColor: COLORS.border,
    borderRadius: 1,
  },
  gaugeTickZero: {
    backgroundColor: COLORS.accent,
    height: 16,
    width: 3,
  },
  gaugeLabel: {
    position: 'absolute',
    fontSize: 10,
    color: COLORS.textDim,
    fontWeight: '600',
  },
  needle: {
    position: 'absolute',
    width: 4,
    height: 100,
    alignItems: 'center',
    bottom: '50%',
    transformOrigin: 'bottom',
  },
  needleLine: {
    width: 3,
    flex: 1,
    backgroundColor: COLORS.accent,
    borderRadius: 1.5,
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
  },
  needleTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: COLORS.accent,
    position: 'absolute',
    top: -4,
  },
  gaugeCenter: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 3,
    borderColor: COLORS.accent,
  },

  // ── Angle Readout ────────────────────────────────────────────
  angleReadout: {
    alignItems: 'center',
    marginBottom: 16,
  },
  angleValue: {
    fontSize: 48,
    fontWeight: '800',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
    textShadowColor: COLORS.accentGlow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  angleLabel: {
    fontSize: 11,
    color: COLORS.textDim,
    letterSpacing: 3,
    marginTop: 4,
    fontWeight: '600',
  },

  // ── Captured Angle ───────────────────────────────────────────
  capturedAngle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.successDim,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 136, 0.2)',
  },
  capturedLabel: {
    fontSize: 13,
    color: COLORS.success,
    fontWeight: '600',
  },
  capturedValue: {
    fontSize: 16,
    color: COLORS.success,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },

  // ── Capture Button ───────────────────────────────────────────
  captureButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.accentDim,
    borderWidth: 3,
    borderColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
  },
  captureButtonInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureButtonIcon: {
    fontSize: 24,
    color: COLORS.bg,
    fontWeight: '800',
  },
  captureHint: {
    fontSize: 12,
    color: COLORS.textDim,
    textAlign: 'center',
  },
  captureHintBold: {
    fontWeight: '700',
    color: COLORS.text,
  },

  // ── Result ───────────────────────────────────────────────────
  resultBox: {
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 16,
    paddingVertical: 28,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  resultLabel: {
    fontSize: 11,
    color: COLORS.textDim,
    letterSpacing: 3,
    fontWeight: '600',
    marginBottom: 8,
  },
  resultValue: {
    fontSize: 56,
    fontWeight: '800',
    color: COLORS.success,
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0, 255, 136, 0.3)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  resultUnit: {
    fontSize: 16,
    color: COLORS.success,
    fontWeight: '600',
    marginTop: 4,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },

  // ── Diagram ──────────────────────────────────────────────────
  diagramBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    height: 180,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  diagramPerson: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    zIndex: 2,
  },
  diagramEmoji: {
    fontSize: 24,
    marginBottom: 4,
  },
  diagramPersonLabel: {
    fontSize: 10,
    color: COLORS.textDim,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  diagramLines: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 8,
    justifyContent: 'center',
    position: 'relative',
  },
  diagramSightLineTop: {
    position: 'absolute',
    top: '30%',
    left: 10,
    right: 0,
    height: 1,
    backgroundColor: COLORS.textDim,
    transform: [{ rotate: '-15deg' }],
  },
  diagramSightLineBottom: {
    position: 'absolute',
    bottom: '30%',
    left: 10,
    right: 0,
    height: 1,
    backgroundColor: COLORS.textDim,
    transform: [{ rotate: '15deg' }],
  },
  diagramDistanceLine: {
    borderBottomWidth: 1,
    borderColor: COLORS.accent,
    borderStyle: 'dashed',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  diagramDistanceBadge: {
    backgroundColor: COLORS.surface,
    color: COLORS.accent,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.accent,
    position: 'absolute',
  },
  diagramAnglesContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingLeft: 10,
  },
  diagramAngleTopBox: {
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    flex: 1,
    paddingBottom: 20,
  },
  diagramAngleBottomBox: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    flex: 1,
    paddingTop: 20,
  },
  diagramAngleBadgeTop: {
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    fontSize: 9,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  diagramAngleBadgeBottom: {
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    fontSize: 9,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  diagramObjectWrap: {
    height: '90%',
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  diagramHeightTotal: {
    position: 'absolute',
    left: -40,
    top: '40%',
    backgroundColor: COLORS.success,
    color: COLORS.bg,
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    zIndex: 3,
  },
  diagramHeightTop: {
    position: 'absolute',
    right: -30,
    top: '15%',
    backgroundColor: COLORS.surfaceLight,
    color: COLORS.text,
    fontSize: 9,
    fontWeight: '600',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    zIndex: 3,
  },
  diagramHeightBottom: {
    position: 'absolute',
    right: -30,
    bottom: '15%',
    backgroundColor: COLORS.surfaceLight,
    color: COLORS.text,
    fontSize: 9,
    fontWeight: '600',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    zIndex: 3,
  },
  diagramWall: {
    width: 32,
    height: '100%',
    backgroundColor: COLORS.successDim,
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Details Grid ─────────────────────────────────────────────
  detailsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  detailItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    paddingVertical: 12,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  detailLabel: {
    fontSize: 10,
    color: COLORS.textDim,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
  },
  detailValue: {
    fontSize: 15,
    color: COLORS.text,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  // ── Formula ──────────────────────────────────────────────────
  formulaBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  formulaText: {
    fontSize: 13,
    color: COLORS.textDim,
    fontWeight: '500',
    fontStyle: 'italic',
  },

  // ── Reset Button ─────────────────────────────────────────────
  resetButton: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  resetButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.accent,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // ── Warning ──────────────────────────────────────────────────
  warningBox: {
    backgroundColor: COLORS.warningDim,
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 170, 0, 0.2)',
  },
  warningText: {
    fontSize: 13,
    color: COLORS.warning,
    lineHeight: 18,
  },
});
