import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Platform, InteractionManager, AppState, useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import {
  ENABLE_ADS,
  BANNER_AD_UNIT_ID,
  BANNER_APP_REFRESH_ENABLED,
  BANNER_REFRESH_IPAD_MS,
  BANNER_REFRESH_IPHONE_MS,
  getTestBannerAdUnitId,
} from '../../config/adsConfig';
import { loadDevTestAds, subscribeDevTestAds } from '../../utils/devTestAds';
import { isPremium, isPremiumLoaded, loadPremium, subscribePremium } from '../../utils/premium';
import { getAttStatus, subscribeAttStatus } from '../../utils/attManager';
import { waitForMobileAdsInit } from '../../utils/mobileAdsInit';
import { getBannerRetryDelayMs } from '../../utils/adRetryPolicy';

/**
 * Reusable Google Mobile Ads banner with:
 * - ENABLE_ADS flag support
 * - Placeholder area retained when disabled or offline
 * - Exponential backoff retries up to 3
 * - Deferred mounting to reduce initial load
 * - Web-safe: avoids importing native module on web
 * - Adaptive banner by default (both iPhone and iPad) for larger ad inventory
 * - App-side periodic refresh (iPad 10 min / iPhone 3 min) which is the single
 *   refresh driver when AdMob's own "auto refresh" is disabled on the ad unit.
 */
function AdBannerInner({
  height,
  bannerSize,
  delayMs = 1200,
  style,
  screenName = 'unknown',
  onHeightChange,
  mountToken,
}) {
  const DEV = typeof __DEV__ !== 'undefined' && __DEV__;
  const defaultBannerSize = 'adaptive';
  const bannerRef = useRef(null);
  const previousLayoutKeyRef = useRef(null);
  const previousMountTokenRef = useRef(mountToken);
  const retryTimeoutRef = useRef(null);
  const lastLoadTsRef = useRef(0);
  const initialLoadDoneRef = useRef(false);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [containerWidth, setContainerWidth] = useState(0);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [BannerAdComp, setBannerAdComp] = useState(null);
  const [BannerAdSize, setBannerAdSize] = useState(null);
  const [adLoaded, setAdLoaded] = useState(false);
  const [adHeight, setAdHeight] = useState(null);
  const [debugStatus, setDebugStatus] = useState('init');
  const [attAuthorized, setAttAuthorized] = useState(true);
  // Per-device developer switch: null until read, then true/false.
  const [devTestAds, setDevTestAdsState] = useState(null);
  // True once mobileAds().initialize() has finished (or failed). The first
  // request must wait for it so mediation adapters can provide bid signals.
  const [sdkInitDone, setSdkInitDone] = useState(false);
  const isExpoGo = Constants?.executionEnvironment === 'storeClient';
  const adDebug = !!Constants?.expoConfig?.extra?.adDebug;

  const MIN_INTERVAL_AFTER_LAST_LOAD_MS = 30_000;

  // iPad gets a much slower refresh than iPhone: large screens deplete banner
  // inventory faster and the 30s SDK interval proved too aggressive.
  const isTablet = useMemo(() => {
    if (Platform.OS !== 'ios') return false;
    if (typeof Platform.isPad === 'boolean') return Platform.isPad;
    return Math.min(windowWidth, windowHeight) >= 768;
  }, [windowWidth, windowHeight]);
  const bannerRefreshIntervalMs = isTablet ? BANNER_REFRESH_IPAD_MS : BANNER_REFRESH_IPHONE_MS;

  const effectiveBannerSize = useMemo(() => {
    if (typeof bannerSize === 'string' && bannerSize && bannerSize !== 'adaptive') return bannerSize;
    return defaultBannerSize;
  }, [bannerSize, defaultBannerSize]);
  const isStandardBanner = effectiveBannerSize === 'banner';
  const isLeaderboard = effectiveBannerSize === 'leaderboard';
  const rawWidth = Math.floor(containerWidth || windowWidth);
  const requestWidth = isLeaderboard
    ? 728
    : isStandardBanner
      ? 320
      : Math.min(rawWidth, 728);
  const layoutKey = `${effectiveBannerSize}:${requestWidth}`;
  const resolvedHeight = useMemo(() => {
    if (effectiveBannerSize === 'banner') return 50;
    if (typeof height === 'number') return height;
    if (typeof adHeight === 'number' && adHeight > 0) return adHeight;
    if (effectiveBannerSize === 'leaderboard') return 90;
    if (effectiveBannerSize === 'largeBanner') return 100;
    if (effectiveBannerSize === 'mediumRectangle') return 250;
    if (effectiveBannerSize === 'fullBanner') return 60;
    return 50;
  }, [adHeight, effectiveBannerSize, height]);
  const shouldShowPlaceholder = DEV && (
    Platform.OS === 'web'
    || isExpoGo
    || !ENABLE_ADS
    || !BANNER_AD_UNIT_ID
    || !BannerAdComp
  );

  useEffect(() => {
    onHeightChange?.(ENABLE_ADS ? resolvedHeight : 0);
  }, [onHeightChange, resolvedHeight]);

  const placeholderText = (() => {
    if (Platform.OS === 'web') return 'Ad Placeholder (web)';
    if (isExpoGo) return 'Ad Placeholder (Expo Go)';
    if (!ENABLE_ADS) return 'Ad Placeholder (disabled)';
    if (!BANNER_AD_UNIT_ID) return 'Ad Placeholder (missing unit id)';
    return 'Ad Placeholder';
  })();

  useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setDebugStatus('ads:web');
      return;
    }
    if (isExpoGo) {
      setDebugStatus('ads:expo-go');
      return;
    }
    if (!ENABLE_ADS) {
      setDebugStatus('ads:disabled');
      return;
    }
    if (!BANNER_AD_UNIT_ID) {
      setDebugStatus('ads:missing-unit-id');
      return;
    }
    setDebugStatus('ads:waiting-sdk');
  }, [isExpoGo]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (isExpoGo) return;
    if (!ENABLE_ADS) return;
    let mounted = true;
    try {
      import('react-native-google-mobile-ads')
        .then(mod => {
          if (!mounted) return;
          if (mod?.BannerAd && mod?.BannerAdSize) {
            setBannerAdComp(() => mod.BannerAd);
            setBannerAdSize(mod.BannerAdSize);
            setDebugStatus((prev) => (prev === 'ads:missing-unit-id' ? prev : 'ads:sdk-ready'));
          }
        })
        .catch(err => {
          setDebugStatus('ads:import-failed');
          if (DEV) console.log('AdMob import failed (expected in Expo Go):', err);
        });
    } catch (e) {
      setDebugStatus('ads:import-error');
      if (DEV) console.log('AdMob dynamic import error:', e);
    }
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || isExpoGo || !ENABLE_ADS) return undefined;
    let cancelled = false;
    waitForMobileAdsInit().then(() => {
      if (!cancelled) setSdkInitDone(true);
    });
    return () => { cancelled = true; };
  }, [isExpoGo]);

  // Developer test-ads switch (see utils/devTestAds.js). While ON, this device
  // only requests Google's demo unit, so no mediated network can serve live ads.
  useEffect(() => {
    let cancelled = false;
    loadDevTestAds().then((on) => {
      if (!cancelled) setDevTestAdsState(!!on);
    });
    const unsubscribe = subscribeDevTestAds((on) => {
      if (cancelled) return;
      setDevTestAdsState(!!on);
      setReloadKey((k) => k + 1);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Read the live iOS tracking status, and follow changes (e.g. the user
  // answers the ATT dialog after this banner has already mounted).
  useEffect(() => {
    let cancelled = false;
    getAttStatus().then((status) => {
      if (cancelled) return;
      setAttAuthorized(status === 'authorized');
    }).catch(() => {
      if (!cancelled) setAttAuthorized(true);
    });
    const unsubscribe = subscribeAttStatus((status) => {
      if (!cancelled) setAttAuthorized(status === 'authorized');
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let t;
    const task = InteractionManager.runAfterInteractions(() => {
      t = setTimeout(() => {
        setShouldLoad(true);
        if (Platform.OS === 'web' || isExpoGo) return;
        if (!ENABLE_ADS) {
          setDebugStatus('ads:disabled');
          return;
        }
        if (!BANNER_AD_UNIT_ID) {
          setDebugStatus('ads:missing-unit-id');
          return;
        }
        lastLoadTsRef.current = Date.now();
        initialLoadDoneRef.current = true;
        setDebugStatus('ads:requesting');
      }, delayMs);
    });
    return () => {
      task.cancel();
      if (t) clearTimeout(t);
    };
  }, [delayMs]);

  useEffect(() => {
    const changed = previousMountTokenRef.current !== mountToken;
    previousMountTokenRef.current = mountToken;
    if (!changed || mountToken == null) return undefined;
    if (Platform.OS === 'web' || isExpoGo || !ENABLE_ADS || !BANNER_AD_UNIT_ID || !shouldLoad) return undefined;
    if (retryTimeoutRef.current) return undefined;
    const now = Date.now();
    if (now - lastLoadTsRef.current < MIN_INTERVAL_AFTER_LAST_LOAD_MS) return undefined;
    lastLoadTsRef.current = now;
    setAdLoaded(false);
    setAdHeight(null);
    setRetryCount(0);
    setDebugStatus('ads:mount-token-reload');
    const t = setTimeout(() => {
      if (typeof bannerRef.current?.load === 'function') {
        bannerRef.current.load();
        return;
      }
      setReloadKey((k) => k + 1);
    }, 150);
    return () => clearTimeout(t);
  }, [mountToken, BANNER_AD_UNIT_ID, isExpoGo, shouldLoad]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || isExpoGo || !ENABLE_ADS) return undefined;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || !shouldLoad) return;
      if (retryTimeoutRef.current) return;
      const now = Date.now();
      if (now - lastLoadTsRef.current < MIN_INTERVAL_AFTER_LAST_LOAD_MS) return;
      lastLoadTsRef.current = now;
      setAdLoaded(false);
      setDebugStatus('ads:foreground-reload');
      if (typeof bannerRef.current?.load === 'function') {
        bannerRef.current.load();
        return;
      }
      setReloadKey((k) => k + 1);
    });
    return () => subscription.remove();
  }, [isExpoGo, shouldLoad]);

  // App-side periodic refresh. This is the ONLY refresh driver when AdMob's
  // "auto refresh" is disabled on the ad unit — running it together with the
  // SDK auto-refresh caused the over-requesting / low match-rate problem, so
  // keep exactly one of the two enabled.
  useEffect(() => {
    if (Platform.OS !== 'ios' || isExpoGo || !ENABLE_ADS || !BANNER_AD_UNIT_ID || !shouldLoad) {
      return undefined;
    }
    if (!BANNER_APP_REFRESH_ENABLED) return undefined;
    const id = setInterval(() => {
      if (retryTimeoutRef.current) return;
      const now = Date.now();
      if (now - lastLoadTsRef.current < MIN_INTERVAL_AFTER_LAST_LOAD_MS) return;
      lastLoadTsRef.current = now;
      setAdLoaded(false);
      setDebugStatus('ads:timer-reload');
      if (typeof bannerRef.current?.load === 'function') {
        bannerRef.current.load();
        return;
      }
      setReloadKey((k) => k + 1);
    }, bannerRefreshIntervalMs);
    return () => clearInterval(id);
  }, [BANNER_APP_REFRESH_ENABLED, BANNER_AD_UNIT_ID, bannerRefreshIntervalMs, isExpoGo, shouldLoad]);

  useEffect(() => {
    if (Platform.OS === 'web' || isExpoGo || !ENABLE_ADS || !BANNER_AD_UNIT_ID || !shouldLoad || !BannerAdComp) {
      previousLayoutKeyRef.current = layoutKey;
      return undefined;
    }
    if (previousLayoutKeyRef.current == null) {
      previousLayoutKeyRef.current = layoutKey;
      return undefined;
    }
    if (previousLayoutKeyRef.current === layoutKey) {
      return undefined;
    }
    if (retryTimeoutRef.current) {
      previousLayoutKeyRef.current = layoutKey;
      return undefined;
    }
    const now = Date.now();
    if (now - lastLoadTsRef.current < MIN_INTERVAL_AFTER_LAST_LOAD_MS) {
      previousLayoutKeyRef.current = layoutKey;
      return undefined;
    }
    lastLoadTsRef.current = now;
    previousLayoutKeyRef.current = layoutKey;
    setAdLoaded(false);
    setAdHeight(null);
    setRetryCount(0);
    setDebugStatus(`ads:layout-change:${layoutKey}`);
    const timeout = setTimeout(() => {
      if (typeof bannerRef.current?.load === 'function') {
        bannerRef.current.load();
        return;
      }
      setReloadKey((k) => k + 1);
    }, 250);
    return () => clearTimeout(timeout);
  }, [BANNER_AD_UNIT_ID, BannerAdComp, isExpoGo, layoutKey, shouldLoad]);

  const handleFail = (error) => {
    const errorCode = error?.code ? String(error.code).toLowerCase() : 'unknown';
    setAdLoaded(false);
    const next = retryCount + 1;
    setRetryCount(next);
    setDebugStatus(`ads:failed:${errorCode}:retry-${next}`);
    if (DEV || adDebug) {
      console.warn(`[ads][${screenName}] failed to load (${errorCode}); retry ${next}`, error);
    }
    const backoff = getBannerRetryDelayMs(next);
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
    }
    retryTimeoutRef.current = setTimeout(() => {
      retryTimeoutRef.current = null;
      lastLoadTsRef.current = Date.now();
      setReloadKey((k) => k + 1);
    }, backoff);
  };

  useEffect(() => {
    if (retryCount >= 3 && !adLoaded) {
      setDebugStatus((prev) => prev.startsWith('ads:failed:') ? `${prev}:slow-retry` : 'ads:failed:slow-retry');
    }
  }, [retryCount, adLoaded]);

  if (shouldShowPlaceholder) {
    return (
      <View style={[{ height: resolvedHeight, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.25)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)' }, style]}>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' }}>
          {placeholderText}
        </Text>
        {adDebug && (
          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 10, marginTop: 4 }}>
            {debugStatus}
          </Text>
        )}
      </View>
    );
  }

  if (!ENABLE_ADS) {
    // Ads disabled: collapse the slot so no empty banner strip is reserved.
    return <View style={[{ height: 0 }, style]} />;
  }

  if (Platform.OS === 'web' || isExpoGo) {
    return <View style={[{ height: resolvedHeight }, style]} />;
  }

  if (!BANNER_AD_UNIT_ID) {
    return (
      <View style={[{ height: resolvedHeight, justifyContent: 'center', alignItems: 'center' }, style]}>
        {adDebug && (
          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 10 }}>
            {debugStatus}
          </Text>
        )}
      </View>
    );
  }

  const mapSize = () => {
    if (!BannerAdSize) return null;
    switch (effectiveBannerSize) {
      case 'banner':
        return BannerAdSize.BANNER;
      case 'largeBanner':
        return BannerAdSize.LARGE_BANNER;
      case 'mediumRectangle':
        return BannerAdSize.MEDIUM_RECTANGLE;
      case 'fullBanner':
        return BannerAdSize.FULL_BANNER;
      case 'leaderboard':
        return BannerAdSize.LEADERBOARD;
      case 'adaptive':
      default:
        return BannerAdSize.ANCHORED_ADAPTIVE_BANNER;
    }
  };

  const sizeConst = mapSize();

  const minRequestWidth = isLeaderboard ? 728 : isStandardBanner ? 320 : 0;
  const fixedSizeStyle = isLeaderboard || isStandardBanner;
  return (
    <View
      onLayout={(event) => {
        const nextWidth = Math.floor(event.nativeEvent.layout.width);
        if (nextWidth > 0 && nextWidth !== containerWidth) {
          setContainerWidth(nextWidth);
        }
      }}
      style={[{ height: resolvedHeight, width: '100%', justifyContent: 'center' }, style]}
    >
      {adDebug && !adLoaded && (
        <View style={{ position: 'absolute', inset: 0, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 10 }}>
            {debugStatus}
          </Text>
        </View>
      )}
      {shouldLoad && sdkInitDone && devTestAds !== null && BannerAdComp && sizeConst && (!fixedSizeStyle || containerWidth >= minRequestWidth) && (
        <View style={{ width: fixedSizeStyle ? minRequestWidth : '100%', height: fixedSizeStyle ? resolvedHeight : undefined, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
          <BannerAdComp
            ref={bannerRef}
            key={reloadKey}
            unitId={devTestAds ? getTestBannerAdUnitId() : BANNER_AD_UNIT_ID}
            size={sizeConst}
            width={requestWidth}
            requestOptions={{ requestNonPersonalizedAdsOnly: !attAuthorized }}
            onAdLoaded={(dimensions) => {
              if (retryTimeoutRef.current) {
                clearTimeout(retryTimeoutRef.current);
                retryTimeoutRef.current = null;
              }
              lastLoadTsRef.current = Date.now();
              setRetryCount(0);
              setAdLoaded(true);
              if (dimensions?.height > 0) setAdHeight(dimensions.height);
              setDebugStatus(`ads:loaded:${layoutKey}`);
            }}
            onSizeChange={(dimensions) => {
              if (dimensions?.height > 0) setAdHeight(dimensions.height);
            }}
            onAdFailedToLoad={handleFail}
          />
        </View>
      )}
    </View>
  );
}

// Paid version (utils/premium.js): no banner at all, and the slot collapses.
export default function AdBanner(props) {
  const [premium, setPremium] = useState(() => isPremium());
  // Until the stored state is read, request nothing (a purchaser must never
  // send even one banner request).
  const [ready, setReady] = useState(() => isPremiumLoaded());
  useEffect(() => {
    let alive = true;
    loadPremium().then((on) => { if (alive) { setPremium(!!on); setReady(true); } });
    const unsubscribe = subscribePremium((on) => { if (alive) setPremium(!!on); });
    return () => { alive = false; unsubscribe(); };
  }, []);
  const { onHeightChange } = props;
  useEffect(() => {
    if (premium) onHeightChange?.(0);
  }, [premium, onHeightChange]);
  if (premium || !ready) return null;
  return <AdBannerInner {...props} />;
}
