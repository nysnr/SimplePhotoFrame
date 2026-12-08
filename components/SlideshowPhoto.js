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
// How a change of photo is handled:
// 1. In the same render that receives the new photo, the old photo is kept as
//    the outgoing layer and the animation value is reset to 0. Doing this
//    during render (not in an effect) matters: if the old layer is dropped for
//    even one commit, its native Image is destroyed and has to reload, which
//    showed up as a blank flash before every transition.
// 2. The new photo is mounted on top at opacity 0 and loads.
// 3. When it reports onLoad (or after a short safety timeout) the animation
//    runs, and the outgoing layer is removed when it finishes.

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
  const uri = photo?.uri;
  // shownUri: the photo this component last switched to.
  // previous: { photo, frameWidth, frameHeight, effect } while a transition runs.
  const [transition, setTransition] = useState({ shownUri: uri, previous: null });
  const progress = useRef(new Animated.Value(1)).current;
  // Photo and size as last committed, so the outgoing layer keeps its size.
  const committedRef = useRef({ photo, frameWidth, frameHeight });
  const animationRef = useRef(null);
  const timerRef = useRef(null);
  const loadedUriRef = useRef(null);
  const startedForRef = useRef(null);

  let { shownUri, previous } = transition;
  if (uri !== shownUri) {
    // A new photo arrived: decide the transition in this very render so the
    // old layer never unmounts in between.
    const last = committedRef.current;
    const animate = !!(last.photo?.uri && uri && last.photo.uri !== uri && effect !== 'none' && DURATION_MS[effect]);
    previous = animate
      ? { photo: last.photo, frameWidth: last.frameWidth, frameHeight: last.frameHeight, effect }
      : null;
    shownUri = uri;
    if (animationRef.current) animationRef.current.stop();
    progress.setValue(animate ? 0 : 1);
    setTransition({ shownUri, previous });
  }

  useEffect(() => {
    committedRef.current = { photo, frameWidth, frameHeight };
  });

  const startAnimation = (forUri, kind) => {
    if (startedForRef.current === forUri) return;
    startedForRef.current = forUri;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_MS[kind] || DURATION_MS.fade,
      easing: EASING[kind] || EASING.fade,
      useNativeDriver: true,
    });
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (finished) {
        setTransition((t) => (t.shownUri === forUri ? { ...t, previous: null } : t));
      }
    });
  };

  // Once a transition is committed, start it when the new photo has loaded
  // (it may already have), or after the safety timeout.
  useEffect(() => {
    if (!transition.previous) return undefined;
    const forUri = transition.shownUri;
    const kind = transition.previous.effect;
    startedForRef.current = null;
    if (loadedUriRef.current === forUri) {
      startAnimation(forUri, kind);
      return undefined;
    }
    timerRef.current = setTimeout(() => startAnimation(forUri, kind), LOAD_WAIT_TIMEOUT_MS);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transition.shownUri, transition.previous]);

  useEffect(() => () => {
    if (animationRef.current) animationRef.current.stop();
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleLoad = (forUri) => {
    loadedUriRef.current = forUri;
    // If the transition for this photo is already committed, start now;
    // otherwise the effect above starts it.
    if (transition.previous && transition.shownUri === forUri) {
      startAnimation(forUri, transition.previous.effect);
    }
  };

  const animating = previous != null;
  const kind = previous?.effect;
  const travel = Math.max(frameWidth || 0, previous?.frameWidth || 0) * 0.6 + 40;

  let incoming = null;
  let outgoing = null;
  if (animating && kind === 'fade') {
    incoming = { opacity: progress };
    outgoing = { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) };
  } else if (animating && kind === 'slide') {
    incoming = {
      opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
      transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [travel * direction, 0] }) }],
    };
    outgoing = {
      opacity: progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0] }),
      transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -travel * direction] }) }],
    };
  } else if (animating && kind === 'zoom') {
    incoming = {
      opacity: progress,
      transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }],
    };
    outgoing = { opacity: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0, 0] }) };
  }

  // Keys follow the photo, so a photo keeps the same native Image (already
  // loaded) when it moves from the incoming layer to the outgoing layer.
  const layer = (item, w, h, animStyle, isIncoming) => (
    <Animated.View key={`photo-${item.uri}`} pointerEvents="none" style={[styles.layer, animStyle]}>
      <View style={[frameStyle, { width: w, height: h }]}>
        <Image
          source={{ uri: item.uri }}
          style={imageStyle}
          resizeMode="contain"
          onLoad={isIncoming ? () => handleLoad(item.uri) : undefined}
          onError={isIncoming ? (e) => { handleLoad(item.uri); if (onError) onError(e); } : undefined}
        />
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.stage} pointerEvents="none">
      {animating && previous.photo?.uri
        ? layer(previous.photo, previous.frameWidth, previous.frameHeight, outgoing, false)
        : null}
      {uri ? layer(photo, frameWidth, frameHeight, incoming, true) : null}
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
