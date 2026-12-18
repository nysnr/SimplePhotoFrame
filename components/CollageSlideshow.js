// Collage slideshow (paid feature): two photos and the clock on one screen.
// Layout rules: utils/collageLayout.js, spec: .trae/documents/collage-spec.md.
//
// - The clock's place is chosen first and reserved; photos never cover it.
// - Photo pair and clock spot change only when the photo changes (step).
// - The clock keeps the size the user set; its plate is measured from the
//   real rendered clock (works for the standard and the 7-segment digits).
// - The whole screen (photos and clock) fades to the next one, unless the
//   transition effect is "none".

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, SafeAreaView, StyleSheet, View } from 'react-native';
import { createSequence, nextFrame, relayoutFrame, MARGIN } from '../utils/collageLayout';

const FADE_MS = 900;
const LOAD_WAIT_MS = 2000;
const HISTORY_MAX = 30;
// Headroom for the plate growing a little between photo changes (the date
// text changes at midnight, the clock never moves until the next photo).
const PLATE_SLACK = 6;

const geomKey = (g) => `${Math.round(g.W)}x${Math.round(g.H)}:${g.style}:${g.plate ? `${Math.round(g.plate.width)}x${Math.round(g.plate.height)}` : 'none'}`;

function FrameView({ frame, photos, plate, onImageLoad }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {frame.rects.map((r, i) => {
        const photo = photos[frame.photoIndices[i]];
        if (!photo?.uri) return null;
        return (
          <Image
            key={`${frame.photoIndices[i]}:${photo.uri}`}
            source={{ uri: photo.uri }}
            resizeMode="cover"
            onLoad={onImageLoad}
            onError={onImageLoad}
            style={[styles.photo, { left: r.x, top: r.y, width: r.width, height: r.height }]}
          />
        );
      })}
      {plate && frame.plateRect ? (
        <View
          style={[styles.plateSlot, {
            left: frame.plateRect.x,
            top: frame.plateRect.y,
            width: frame.plateRect.width,
            height: frame.plateRect.height,
          }]}
        >
          {plate}
        </View>
      ) : null}
    </View>
  );
}

export default function CollageSlideshow({
  photos,
  step,
  clockStyle = 'box',
  avoidRecent = true,
  fade = true,
  plate = null,
}) {
  const [size, setSize] = useState(null); // { W, H }
  const [safeFrame, setSafeFrame] = useState(null); // safe-area child layout
  const [plateSize, setPlateSize] = useState(null);
  const [frame, setFrame] = useState(null);
  const [prevFrame, setPrevFrame] = useState(null);
  const opacity = useRef(new Animated.Value(1)).current;

  const seqRef = useRef(null);
  const historyRef = useRef([]); // [{ frame, key }]
  const posRef = useRef(-1);
  const lastStepRef = useRef(null);
  const fadeRef = useRef({ pending: 0, timer: null, started: false });

  const inset = useMemo(() => {
    if (!size || !safeFrame) return null;
    const { x, y, width, height } = safeFrame;
    return {
      left: Math.max(0, x),
      top: Math.max(0, y),
      right: Math.max(0, size.W - x - width),
      bottom: Math.max(0, size.H - y - height),
    };
  }, [size, safeFrame]);

  const hasPlate = !!plate;
  const geom = useMemo(() => {
    if (!size || !inset) return null;
    if (hasPlate && !plateSize) return null;
    return {
      W: size.W,
      H: size.H,
      inset,
      style: clockStyle,
      plate: hasPlate
        ? { width: plateSize.width + PLATE_SLACK, height: plateSize.height + PLATE_SLACK }
        : null,
    };
    // plateSize is read only when a new screen is planned (see below), so a
    // plate that changes size does not move anything mid-photo.
  }, [size, inset, hasPlate, plateSize ? 1 : 0, clockStyle]); // eslint-disable-line react-hooks/exhaustive-deps

  // Latest measured plate, read when planning the next screen.
  const plateRef = useRef(null);
  plateRef.current = hasPlate && plateSize
    ? { width: plateSize.width + PLATE_SLACK, height: plateSize.height + PLATE_SLACK }
    : null;
  const currentGeom = () => (geom ? { ...geom, plate: plateRef.current } : null);

  // A different photo set starts a new sequence.
  const photosKey = `${photos.length}:${photos[0]?.uri || ''}:${photos[photos.length - 1]?.uri || ''}`;
  useEffect(() => {
    seqRef.current = null;
    historyRef.current = [];
    posRef.current = -1;
    lastStepRef.current = null;
    setFrame(null);
    setPrevFrame(null);
  }, [photosKey]);

  const startFade = () => {
    const f = fadeRef.current;
    if (f.started) return;
    f.started = true;
    if (f.timer) { clearTimeout(f.timer); f.timer = null; }
    Animated.timing(opacity, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start(() => setPrevFrame(null));
  };

  const show = (next, animate) => {
    if (!animate || !frame) {
      opacity.setValue(1);
      setPrevFrame(null);
      setFrame(next);
      return;
    }
    const f = fadeRef.current;
    if (f.timer) clearTimeout(f.timer);
    f.pending = next.rects.length;
    f.started = false;
    opacity.setValue(0);
    setPrevFrame(frame);
    setFrame(next);
    // Fade once the new photos have loaded (or after a short wait).
    f.timer = setTimeout(startFade, LOAD_WAIT_MS);
  };

  const onImageLoad = () => {
    const f = fadeRef.current;
    if (f.started) return;
    f.pending -= 1;
    if (f.pending <= 0) startFade();
  };

  useEffect(() => () => {
    if (fadeRef.current.timer) clearTimeout(fadeRef.current.timer);
  }, []);

  const frameFor = (entry, g) => {
    if (entry.key === geomKey(g)) return entry.frame;
    return relayoutFrame(entry.frame, photos, g, { avoidRecent });
  };

  // Advance / go back when the step changes.
  useEffect(() => {
    const g = currentGeom();
    if (!g || !photos.length) return;
    if (lastStepRef.current === null || !seqRef.current) {
      const r = nextFrame(createSequence(photos.length), photos, g, { avoidRecent });
      seqRef.current = r.seq;
      historyRef.current = [{ frame: r.frame, key: geomKey(g) }];
      posRef.current = 0;
      lastStepRef.current = step;
      show(r.frame, false);
      return;
    }
    const delta = step - lastStepRef.current;
    lastStepRef.current = step;
    if (delta === 0) return;
    if (delta < 0) {
      if (posRef.current <= 0) return;
      posRef.current -= 1;
      show(frameFor(historyRef.current[posRef.current], g), fade);
      return;
    }
    if (posRef.current < historyRef.current.length - 1) {
      posRef.current += 1;
      show(frameFor(historyRef.current[posRef.current], g), fade);
      return;
    }
    const r = nextFrame(seqRef.current, photos, g, { avoidRecent });
    seqRef.current = r.seq;
    historyRef.current = [...historyRef.current, { frame: r.frame, key: geomKey(g) }].slice(-HISTORY_MAX);
    posRef.current = historyRef.current.length - 1;
    show(r.frame, fade);
  }, [step, geom, photosKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rotation (screen size change): re-lay the same photos, no animation.
  const sizeKey = size ? `${Math.round(size.W)}x${Math.round(size.H)}` : '';
  const lastSizeKey = useRef(sizeKey);
  useEffect(() => {
    if (lastSizeKey.current === sizeKey) return;
    lastSizeKey.current = sizeKey;
    const g = currentGeom();
    if (!g || posRef.current < 0) return;
    const entry = historyRef.current[posRef.current];
    const next = relayoutFrame(entry.frame, photos, g, { avoidRecent });
    historyRef.current[posRef.current] = { frame: next, key: geomKey(g) };
    show(next, false);
  }, [sizeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const maxPlateWidth = size && inset
    ? Math.max(1, size.W - inset.left - inset.right - MARGIN * 2)
    : undefined;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) setSize({ W: width, H: height });
      }}
    >
      {/* Measures the safe area (notch, home bar). */}
      <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="none">
        <View
          style={styles.fill}
          onLayout={(e) => {
            const { x, y, width, height } = e.nativeEvent.layout;
            setSafeFrame({ x, y, width, height });
          }}
        />
      </SafeAreaView>

      {/* Invisible copy of the clock, to measure its real size. */}
      {plate ? (
        <View
          style={[styles.measure, maxPlateWidth ? { maxWidth: maxPlateWidth } : null]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setPlateSize((prev) => (prev && Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
                ? prev
                : { width, height }));
            }
          }}
        >
          {plate}
        </View>
      ) : null}

      {prevFrame ? <FrameView frame={prevFrame} photos={photos} plate={plate} /> : null}
      {frame ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
          <FrameView frame={frame} photos={photos} plate={plate} onImageLoad={onImageLoad} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  photo: { position: 'absolute', borderRadius: 4 },
  plateSlot: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, alignSelf: 'flex-start' },
});
