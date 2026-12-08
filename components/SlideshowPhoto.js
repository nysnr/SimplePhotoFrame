import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

// Slideshow photo with a selectable transition between photos.
//   'none'  : switch instantly (the behaviour before v1.0.13)
//   'fade'  : cross-fade
//   'slide' : the new photo slides in from the side (from the right when going
//             forward, from the left when going back)
//   'zoom'  : the new photo fades in while settling from 108% to 100%
// Photos are never cropped: each layer keeps its own frame size, as computed
// by the caller with resizeMode 'contain'.
//
// The animation starts only once the new photo has finished loading (or after
// a short safety timeout). Full-resolution library photos take a while to
// decode; starting immediately made the old photo fade out over an empty frame
// and the new one pop in at the end, so the effect was hard to see.

export const TRANSITION_EFFECTS = ['none', 'fade', 'slide', 'zoom'];
export const DEFAULT_TRANSITION_EFFECT = 'fade';
// Long enough to be clearly visible, short enough to finish well within the
// shortest slideshow interval (3 s).
const DURATION_MS = { fade: 1500, slide: 1100, zoom: 1800 };
const EASING = {
  fade: Easing.inOut(Easing.quad),
  slide: Easing.out(Easing.cubic),
  zoom: Easing.out(Easing.cubic),
};
// Start anyway if the new photo has not reported onLoad by then.
const LOAD_WAIT_TIMEOUT_MS = 1500;

export default function SlideshowPhoto({
  photo,
  frameWidth,
  frameHeight,
  effect = DEFAULT_TRANSITION_EFFECT,
  direction = 1,
  frameStyle,
  imageStyle,
  onError,
}) {
  const [previous, setPrevious] = useState(null);
  const shownRef = useRef({ photo, frameWidth, frameHeight });
  const progress = useRef(new Animated.Value(1)).current;
  const animationRef = useRef(null);
  const pendingRef = useRef(null); // { uri, timer } while waiting for onLoad
  const uri = photo?.uri;

  const startAnimation = (forUri) => {
    const pending = pendingRef.current;
    if (!pending || pending.uri !== forUri) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_MS[pending.effect],
      easing: EASING[pending.effect],
      useNativeDriver: true,
    });
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (finished) setPrevious(null);
    });
  };

  useEffect(() => {
    const shown = shownRef.current;
    const changed = shown.photo?.uri && uri && shown.photo.uri !== uri;
    shownRef.current = { photo, frameWidth, frameHeight };
    if (!changed || effect === 'none' || !DURATION_MS[effect]) {
      setPrevious(null);
      return undefined;
    }
    if (animationRef.current) animationRef.current.stop();
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    // Hold the old photo fully visible (progress 0) until the new one loads.
    setPrevious(shown);
    progress.setValue(0);
    pendingRef.current = {
      uri,
      effect,
      timer: setTimeout(() => startAnimation(uri), LOAD_WAIT_TIMEOUT_MS),
    };
    return undefined;
    // Only a new photo starts a transition; frame size changes (rotation) do not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  // Keep the visible layer's size in sync after a rotation.
  useEffect(() => {
    shownRef.current = { photo, frameWidth, frameHeight };
  }, [photo, frameWidth, frameHeight]);

  useEffect(() => () => {
    if (animationRef.current) animationRef.current.stop();
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
  }, []);

  const animating = previous != null;
  const travel = Math.max(frameWidth || 0, previous?.frameWidth || 0) * 0.6 + 40;

  let incoming = null;
  let outgoing = null;
  if (animating && effect === 'fade') {
    incoming = { opacity: progress };
    outgoing = { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) };
  } else if (animating && effect === 'slide') {
    incoming = {
      opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
      transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [travel * direction, 0] }) }],
    };
    outgoing = {
      opacity: progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0] }),
      transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -travel * direction] }) }],
    };
  } else if (animating && effect === 'zoom') {
    incoming = {
      opacity: progress,
      transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }],
    };
    outgoing = { opacity: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0, 0] }) };
  }

  // Keys follow the photo, so the outgoing layer keeps its already-loaded
  // Image instead of being remounted (which would flash).
  const layer = (item, w, h, animStyle, key, withError) => (
    <Animated.View key={key} pointerEvents="none" style={[styles.layer, animStyle]}>
      <View style={[frameStyle, { width: w, height: h }]}>
        <Image
          source={{ uri: item.uri }}
          style={imageStyle}
          resizeMode="contain"
          onLoad={withError ? () => startAnimation(item.uri) : undefined}
          onError={withError ? (e) => { startAnimation(item.uri); if (onError) onError(e); } : undefined}
        />
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.stage} pointerEvents="none">
      {animating && previous.photo?.uri
        ? layer(previous.photo, previous.frameWidth, previous.frameHeight, outgoing, `photo-${previous.photo.uri}`, false)
        : null}
      {uri ? layer(photo, frameWidth, frameHeight, incoming, `photo-${uri}`, true) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    ...StyleSheet.absoluteFillObject,
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
