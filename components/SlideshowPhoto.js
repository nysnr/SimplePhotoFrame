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

export const TRANSITION_EFFECTS = ['none', 'fade', 'slide', 'zoom'];
export const DEFAULT_TRANSITION_EFFECT = 'fade';
const DURATION_MS = { fade: 900, slide: 650, zoom: 1100 };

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
  const uri = photo?.uri;

  useEffect(() => {
    const shown = shownRef.current;
    const changed = shown.photo?.uri && uri && shown.photo.uri !== uri;
    shownRef.current = { photo, frameWidth, frameHeight };
    if (!changed || effect === 'none' || !DURATION_MS[effect]) {
      setPrevious(null);
      return undefined;
    }
    if (animationRef.current) animationRef.current.stop();
    setPrevious(shown);
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_MS[effect],
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (finished) setPrevious(null);
    });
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
          onError={withError ? onError : undefined}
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
