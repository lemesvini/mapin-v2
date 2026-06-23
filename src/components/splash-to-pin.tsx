import { Image } from "expo-image";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SPLASH_COLOR = "#FFFFFF";
const SPLASH_LOGO_SIZE = 160;
const PIN_BUTTON_SIZE = 70;
const TRANSITION_DURATION = 700;

type SplashToPinContextValue = {
  progress: SharedValue<number>;
};

const SplashToPinContext = createContext<SplashToPinContextValue | null>(null);

function SplashTransitionOverlay({ progress }: { progress: SharedValue<number> }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const diameter = Math.hypot(width, height);
  // Expo Router's iOS toolbar items are hosted by a 1x1 portal at the top of
  // the screen, so measureInWindow() reports the portal rather than the visible
  // UIBarButtonItem. Target the native bottom toolbar geometry directly.
  const targetCenterY =
    Platform.OS === "android"
      ? height - insets.bottom - 32 // Android's floating toolbar is 64pt tall.
      : height - (44 + insets.bottom) / 2; // UIKit toolbar + home-indicator area.
  const translateY = targetCenterY - height / 2;

  const circleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.72, 0.9, 1],
      [1, 1, 0.92, 0],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        translateY: interpolate(
          progress.value,
          [0, 1],
          [0, translateY],
          Extrapolation.CLAMP,
        ),
      },
      {
        scale: interpolate(
          progress.value,
          [0, 0.12, 0.9, 1],
          [1.02, 1.02, PIN_BUTTON_SIZE / diameter, PIN_BUTTON_SIZE / diameter],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const logoStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.68, 0.9],
      [1, 1, 0],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        translateY: interpolate(
          progress.value,
          [0, 1],
          [0, translateY],
          Extrapolation.CLAMP,
        ),
      },
      {
        scale: interpolate(
          progress.value,
          [0, 0.72, 1],
          [1, 0.72, 0.58],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  if (Platform.OS === "web") return null;

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View
        style={[
          styles.splashCircle,
          {
            width: diameter,
            height: diameter,
            borderRadius: diameter / 2,
            left: (width - diameter) / 2,
            top: (height - diameter) / 2,
          },
          circleStyle,
        ]}
      />
      <Animated.View style={[styles.splashLogo, logoStyle]}>
        <Image
          contentFit="contain"
          source={require("@/assets/mapin-logo.png")}
          style={styles.splashLogoImage}
        />
      </Animated.View>
    </View>
  );
}

export function SplashToPinProvider({ children }: { children: ReactNode }) {
  const progress = useSharedValue(Platform.OS === "web" ? 1 : 0);

  useEffect(() => {
    if (Platform.OS === "web") return;

    progress.value = withDelay(
      140,
      withTiming(1, {
        duration: TRANSITION_DURATION,
        easing: Easing.inOut(Easing.cubic),
      }),
    );
  }, [progress]);

  const contextValue = useMemo(() => ({ progress }), [progress]);

  return (
    <SplashToPinContext.Provider value={contextValue}>
      {children}
      <SplashTransitionOverlay progress={progress} />
    </SplashToPinContext.Provider>
  );
}

export function AnimatedNewPinIcon({ children }: { children: ReactNode }) {
  const context = useContext(SplashToPinContext);

  if (!context) {
    throw new Error("AnimatedNewPinIcon must be used inside SplashToPinProvider");
  }

  const { progress } = context;
  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.72, 0.92],
      [0, 0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        scale: interpolate(
          progress.value,
          [0, 0.72, 0.9, 1],
          [0.72, 0.72, 1.08, 1],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  return (
    <Animated.View style={[styles.pinIconTarget, iconStyle]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
  },
  splashCircle: {
    position: "absolute",
    backgroundColor: SPLASH_COLOR,
  },
  splashLogo: {
    position: "absolute",
    left: "50%",
    top: "50%",
    marginLeft: -SPLASH_LOGO_SIZE / 2,
    marginTop: -SPLASH_LOGO_SIZE / 2,
    width: SPLASH_LOGO_SIZE,
    height: SPLASH_LOGO_SIZE,
  },
  splashLogoImage: {
    width: SPLASH_LOGO_SIZE,
    height: SPLASH_LOGO_SIZE,
  },
  pinIconTarget: {
    width: PIN_BUTTON_SIZE,
    height: PIN_BUTTON_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
});
