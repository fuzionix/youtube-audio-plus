import { useState, useEffect, useRef, useCallback } from "react";
import { RotateCcw, ChevronLeft, ScanSearch } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useViewNavigation } from "@/hooks/useViewNavigation";
import { DEFAULT_QUALITY_FACTOR, getDeEsserEnabled, getEqValues, getMonoAudioEnabled, getNightModeEnabled, getPeakLimiterEnabled, getQualityFactor } from "@/utils/audio-settings";
import type { AudioSettings } from "@/utils/audio-settings";
import { useTranslation } from "@/utils/i18n";

import BasicView from "./views/BasicView";
import EqualizerView from "./views/EqualizerView";
import AcousticProcessingView from "./views/AcousticProcessingView";
import VisualEffectView from "./views/VisualEffectView";
import InspectorView from "./views/InspectorView";

// Debounce window for persisting to chrome.storage.sync.
const STORAGE_PERSIST_DELAY_MS = 400;

const AudioPanel = () => {
  const t = useTranslation();
  const isExtensionEnv = typeof chrome !== "undefined" && !!chrome.storage;
  const [eqValues, setEqValues] = useState<number[]>(new Array(10).fill(0));
  const [qualityFactor, setQualityFactor] = useState(DEFAULT_QUALITY_FACTOR);
  const [deEsserEnabled, setDeEsserEnabled] = useState(false);
  const [peakLimiterEnabled, setPeakLimiterEnabled] = useState(true);
  const [monoAudioEnabled, setMonoAudioEnabled] = useState(false);
  const [nightModeEnabled, setNightModeEnabled] = useState(false);
  const [isLoaded, setIsLoaded] = useState(!isExtensionEnv);

  const persistTimerRef = useRef<number | undefined>(undefined);
  const latestSettingsRef = useRef<AudioSettings>({ eqValues, qualityFactor, deEsserEnabled, peakLimiterEnabled, monoAudioEnabled, nightModeEnabled });
  const pendingSettingsRef = useRef<AudioSettings | undefined>(undefined);

  const {
    currentView,
    currentConfig,
    navigateTo,
    goBack,
    canGoBack
  } = useViewNavigation();

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage) {
      return;
    }
    let active = true;
    let changed = false;

    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== "sync" || !changes.ytAudioSettings) {
        return;
      }
      changed = true;
      const values = getEqValues(changes.ytAudioSettings.newValue);
      const nextQualityFactor = getQualityFactor(changes.ytAudioSettings.newValue);
      const nextDeEsserEnabled = getDeEsserEnabled(changes.ytAudioSettings.newValue);
      const nextPeakLimiterEnabled = getPeakLimiterEnabled(changes.ytAudioSettings.newValue);
      const nextMonoAudioEnabled = getMonoAudioEnabled(changes.ytAudioSettings.newValue);
      const nextNightModeEnabled = getNightModeEnabled(changes.ytAudioSettings.newValue);
      if (values.every((value, index) => value === latestSettingsRef.current.eqValues[index])) {
        if (nextQualityFactor === latestSettingsRef.current.qualityFactor &&
          nextDeEsserEnabled === latestSettingsRef.current.deEsserEnabled &&
          nextPeakLimiterEnabled === latestSettingsRef.current.peakLimiterEnabled &&
          nextMonoAudioEnabled === latestSettingsRef.current.monoAudioEnabled &&
          nextNightModeEnabled === latestSettingsRef.current.nightModeEnabled) {
          return;
        }
        latestSettingsRef.current = { eqValues: values, qualityFactor: nextQualityFactor, deEsserEnabled: nextDeEsserEnabled, peakLimiterEnabled: nextPeakLimiterEnabled, monoAudioEnabled: nextMonoAudioEnabled, nightModeEnabled: nextNightModeEnabled };
        if (pendingSettingsRef.current) {
          pendingSettingsRef.current = latestSettingsRef.current;
        }
        setQualityFactor(nextQualityFactor);
        setDeEsserEnabled(nextDeEsserEnabled);
        setPeakLimiterEnabled(nextPeakLimiterEnabled);
        setMonoAudioEnabled(nextMonoAudioEnabled);
        setNightModeEnabled(nextNightModeEnabled);
        return;
      }

      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = undefined;
      pendingSettingsRef.current = undefined;
      latestSettingsRef.current = { eqValues: values, qualityFactor: nextQualityFactor, deEsserEnabled: nextDeEsserEnabled, peakLimiterEnabled: nextPeakLimiterEnabled, monoAudioEnabled: nextMonoAudioEnabled, nightModeEnabled: nextNightModeEnabled };
      setEqValues(values);
      setQualityFactor(nextQualityFactor);
      setDeEsserEnabled(nextDeEsserEnabled);
      setPeakLimiterEnabled(nextPeakLimiterEnabled);
      setMonoAudioEnabled(nextMonoAudioEnabled);
      setNightModeEnabled(nextNightModeEnabled);
    };

    chrome.storage.onChanged.addListener(listener);
    chrome.storage.sync.get(["ytAudioSettings"], (result) => {
      if (!active) {
        return;
      }
      if (chrome.runtime.lastError) {
        console.error("[YouTube Audio Plus] Failed to load settings:", chrome.runtime.lastError.message);
      } else if (!changed) {
        const values = getEqValues(result.ytAudioSettings);
        const nextQualityFactor = getQualityFactor(result.ytAudioSettings);
        const nextDeEsserEnabled = getDeEsserEnabled(result.ytAudioSettings);
        const nextPeakLimiterEnabled = getPeakLimiterEnabled(result.ytAudioSettings);
        const nextMonoAudioEnabled = getMonoAudioEnabled(result.ytAudioSettings);
        const nextNightModeEnabled = getNightModeEnabled(result.ytAudioSettings);
        latestSettingsRef.current = { eqValues: values, qualityFactor: nextQualityFactor, deEsserEnabled: nextDeEsserEnabled, peakLimiterEnabled: nextPeakLimiterEnabled, monoAudioEnabled: nextMonoAudioEnabled, nightModeEnabled: nextNightModeEnabled };
        setEqValues(values);
        setQualityFactor(nextQualityFactor);
        setDeEsserEnabled(nextDeEsserEnabled);
        setPeakLimiterEnabled(nextPeakLimiterEnabled);
        setMonoAudioEnabled(nextMonoAudioEnabled);
        setNightModeEnabled(nextNightModeEnabled);
      }
      setIsLoaded(true);
    });
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const persistToStorage = useCallback((settings: AudioSettings) => {
    if (typeof chrome === "undefined" || !chrome.storage) {
      return;
    }

    chrome.storage.sync.set({ ytAudioSettings: settings }, () => {
      if (chrome.runtime.lastError) {
        console.error(
          "[YouTube Audio Plus] Failed to persist settings:",
          chrome.runtime.lastError.message
        );
      }
    });
  }, []);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    window.postMessage(
      {
        type: "YT_AUDIO_UPDATE",
        payload: { eqValues, qualityFactor, deEsserEnabled, peakLimiterEnabled, monoAudioEnabled, nightModeEnabled },
      },
      "*",
    );
  }, [eqValues, qualityFactor, deEsserEnabled, peakLimiterEnabled, monoAudioEnabled, nightModeEnabled, isLoaded]);

  // Flush any pending persist on unmount so the last change isn't lost if the panel closes before the debounce window elapses.
  useEffect(() => {
    return () => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = undefined;
      }
      if (pendingSettingsRef.current) {
        persistToStorage(pendingSettingsRef.current);
        pendingSettingsRef.current = undefined;
      }
    };
  }, [persistToStorage]);

  const updateSettings = (settings: AudioSettings) => {
    latestSettingsRef.current = settings;
    pendingSettingsRef.current = settings;
    setEqValues(settings.eqValues);
    setQualityFactor(settings.qualityFactor);
    setDeEsserEnabled(settings.deEsserEnabled);
    setPeakLimiterEnabled(settings.peakLimiterEnabled);
    setMonoAudioEnabled(settings.monoAudioEnabled);
    setNightModeEnabled(settings.nightModeEnabled);
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      if (pendingSettingsRef.current) {
        persistToStorage(pendingSettingsRef.current);
      }
      pendingSettingsRef.current = undefined;
      persistTimerRef.current = undefined;
    }, STORAGE_PERSIST_DELAY_MS);
  };

  const updateEqValues = (values: number[]) => {
    updateSettings({ ...latestSettingsRef.current, eqValues: values });
  };

  const handleReset = () => {
    updateSettings({ eqValues: new Array(10).fill(0), qualityFactor: DEFAULT_QUALITY_FACTOR, deEsserEnabled: false, peakLimiterEnabled: true, monoAudioEnabled: false, nightModeEnabled: false });
  };

  const handleEqChange = (index: number, val: number) => {
    const newValues = [...eqValues];
    newValues[index] = val;
    updateEqValues(newValues);
  };

  const renderCurrentView = () => {
    const commonProps = {
      eqValues,
      onEqChange: updateEqValues,
      onNavigate: navigateTo,
    };

    switch (currentView) {
      case 'basic':
        return <BasicView {...commonProps} />;
      case 'equalizer':
        return <EqualizerView 
          eqValues={eqValues} 
          onEqChange={handleEqChange}
          qualityFactor={qualityFactor}
          onQualityFactorChange={(value) => updateSettings({ ...latestSettingsRef.current, qualityFactor: value })} 
        />;
      case 'acoustic':
        return <AcousticProcessingView 
          deEsserEnabled={deEsserEnabled}
          onDeEsserChange={(enabled) => updateSettings({ ...latestSettingsRef.current, deEsserEnabled: enabled })}
          peakLimiterEnabled={peakLimiterEnabled}
          onPeakLimiterChange={(enabled) => updateSettings({ ...latestSettingsRef.current, peakLimiterEnabled: enabled })}
          monoAudioEnabled={monoAudioEnabled}
          onMonoAudioChange={(enabled) => updateSettings({ ...latestSettingsRef.current, monoAudioEnabled: enabled })}
          nightModeEnabled={nightModeEnabled}
          onNightModeChange={(enabled) => updateSettings({ ...latestSettingsRef.current, nightModeEnabled: enabled })} 
        />;
      case 'visual':
        return <VisualEffectView />;
      case 'inspector':
        return (
          <InspectorView settings={{ eqValues, qualityFactor, deEsserEnabled, peakLimiterEnabled, monoAudioEnabled, nightModeEnabled }} />
        );
      default:
        return <BasicView {...commonProps} />;
    }
  };

  if (!isLoaded) {
    return null;
  }

  return (
    <div className="w-[380px] min-h-40 p-2.5 overflow-hidden text-yt-text font-sans">
      {/* Header */}
      <div className="flex items-center justify-between p-2.5 border-b border-yt-borderLight/50">
        <div className="flex items-center gap-2">
          {canGoBack && (
            <button
              onClick={goBack}
              className="font-medium bg-transparent -ml-1 mb-[1px] border-none outline-none p-0 cursor-pointer text-yt-textSecondary hover:text-yt-text transition-colors"
              aria-label={t('back')}
              title={t(currentConfig.title)}
            >
              <ChevronLeft size={16} strokeWidth={2} className="inline-block" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => currentView !== 'inspector' && navigateTo('inspector')}
            className="font-medium bg-transparent border-none outline-none p-0 cursor-pointer text-yt-textSecondary hover:text-yt-text transition-colors"
            aria-label={t('openInspector')}
            aria-pressed={currentView === 'inspector'}
          >
            <ScanSearch size={16} strokeWidth={2} className="inline-block" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="font-medium bg-transparent -mr-1 mb-[1px] border-none outline-none p-0 cursor-pointer text-yt-textSecondary hover:text-yt-text transition-colors"
            aria-label={t('resetAudioSettings')}
          >
            <RotateCcw size={16} strokeWidth={2} className="inline-block" />
          </button>
        </div>
      </div>

      {/* Separator Line */}
      <div className="w-[97.5%] h-[0.5px] m-auto bg-yt-borderLight mb-2" />

      {/* Content Area */}
      <div className="relative overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentView}
            initial={{ x: canGoBack ? 50 : -50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: canGoBack ? -50 : 50, opacity: 0 }}
            transition={{ duration: 0.1, ease: "easeOut" }}
          >
            {renderCurrentView()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default AudioPanel;