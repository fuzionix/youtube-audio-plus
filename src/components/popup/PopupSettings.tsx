import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowLeft, ChevronDown, KeyboardMusic, RotateCcw, SlidersHorizontal } from 'lucide-react';
import PopupSlider from '@/components/popup/PopupSlider';
import { AUDIO_SETTINGS_KEY, BASS_WEIGHTS, DEFAULT_QUALITY_FACTOR, EQ_FREQUENCIES, getDeEsserEnabled, getEqValues, getMonoAudioEnabled, getNightModeEnabled, getPeakLimiterEnabled, getQualityFactor, MAX_QUALITY_FACTOR, MIN_QUALITY_FACTOR, TREBLE_WEIGHTS } from '@/utils/audio-settings';
import { useTranslation } from '@/utils/i18n';

const hasStorage = () => typeof chrome !== 'undefined' && !!chrome.storage?.sync;

export default function PopupSettings({ onBack }: { onBack: () => void }) {
  const t = useTranslation();
  const [values, setValues] = useState<number[] | null>(null);
  const [qualityFactor, setQualityFactor] = useState(DEFAULT_QUALITY_FACTOR);
  const [deEsserEnabled, setDeEsserEnabled] = useState(false);
  const [peakLimiterEnabled, setPeakLimiterEnabled] = useState(true);
  const [monoAudioEnabled, setMonoAudioEnabled] = useState(false);
  const [error, setError] = useState<'saveSettingsError' | 'loadSettingsError' | null>(null);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const valuesRef = useRef<number[] | null>(null);
  const qualityFactorRef = useRef(DEFAULT_QUALITY_FACTOR);
  const deEsserEnabledRef = useRef(false);
  const peakLimiterEnabledRef = useRef(true);
  const monoAudioEnabledRef = useRef(false);
  const nightModeEnabledRef = useRef(false);
  const pendingQualityFactorRef = useRef(false);
  const pendingDeEsserRef = useRef(false);
  const pendingPeakLimiterRef = useRef(false);
  const pendingMonoAudioRef = useRef(false);
  const pendingNightModeRef = useRef(false);
  const pendingRef = useRef<number[] | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const hasValues = values !== null;

  useEffect(() => {
    const scroll = scrollRef.current;
    const content = scrollContentRef.current;
    if (!scroll || !content) {
      return;
    }

    const updateScrollIndicator = () => {
      setCanScrollDown(scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop > 1);
    };
    const observer = new ResizeObserver(updateScrollIndicator);
    observer.observe(scroll);
    observer.observe(content);
    scroll.addEventListener('scroll', updateScrollIndicator);
    updateScrollIndicator();

    return () => {
      observer.disconnect();
      scroll.removeEventListener('scroll', updateScrollIndicator);
    };
  }, [hasValues]);

  const save = useCallback(() => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = undefined;
    const pending = pendingRef.current;
    if (!pending) {
      return;
    }
    pendingRef.current = null;
    pendingQualityFactorRef.current = false;
    pendingDeEsserRef.current = false;
    pendingPeakLimiterRef.current = false;
    pendingMonoAudioRef.current = false;
    pendingNightModeRef.current = false;
    const settings = { eqValues: pending, qualityFactor: qualityFactorRef.current, deEsserEnabled: deEsserEnabledRef.current, peakLimiterEnabled: peakLimiterEnabledRef.current, monoAudioEnabled: monoAudioEnabledRef.current, nightModeEnabled: nightModeEnabledRef.current };
    try {
      if (hasStorage()) {
        void chrome.storage.sync.set({ [AUDIO_SETTINGS_KEY]: settings }).catch((cause: unknown) => {
          console.error('[YouTube Audio Plus] Failed to save audio settings:', cause);
          setError('saveSettingsError');
        });
      } else {
        localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
      }
    } catch (cause) {
      console.error('[YouTube Audio Plus] Failed to save audio settings:', cause);
      setError('saveSettingsError');
    }
  }, []);

  useEffect(() => {
    let active = true;
    let changed = false;
    const applySettings = (settings: unknown) => {
      const next = getEqValues(settings);
      const sameValues = valuesRef.current && next.every((value, index) => value === valuesRef.current?.[index]);
      if (!sameValues || !pendingQualityFactorRef.current) {
        const nextQualityFactor = getQualityFactor(settings);
        qualityFactorRef.current = nextQualityFactor;
        setQualityFactor(nextQualityFactor);
      }
      if (!pendingDeEsserRef.current) {
        deEsserEnabledRef.current = getDeEsserEnabled(settings);
        setDeEsserEnabled(deEsserEnabledRef.current);
      }
      if (!pendingPeakLimiterRef.current) {
        peakLimiterEnabledRef.current = getPeakLimiterEnabled(settings);
        setPeakLimiterEnabled(peakLimiterEnabledRef.current);
      }
      if (!pendingMonoAudioRef.current) {
        monoAudioEnabledRef.current = getMonoAudioEnabled(settings);
        setMonoAudioEnabled(monoAudioEnabledRef.current);
      }
      if (!pendingNightModeRef.current) {
        nightModeEnabledRef.current = getNightModeEnabled(settings);
      }
      if (sameValues) {
        return;
      }
      if (pendingRef.current && (pendingDeEsserRef.current || pendingPeakLimiterRef.current || pendingMonoAudioRef.current || pendingNightModeRef.current)) {
        pendingRef.current = next;
      } else {
        if (timerRef.current !== undefined) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = undefined;
        pendingRef.current = null;
        pendingDeEsserRef.current = false;
        pendingPeakLimiterRef.current = false;
        pendingMonoAudioRef.current = false;
        pendingNightModeRef.current = false;
      }
      pendingQualityFactorRef.current = false;
      valuesRef.current = next;
      setValues(next);
    };
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'sync' && changes[AUDIO_SETTINGS_KEY]) {
        changed = true;
        applySettings(changes[AUDIO_SETTINGS_KEY].newValue);
      }
    };
    const localListener = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === AUDIO_SETTINGS_KEY || event.key === null)) {
        changed = true;
        try {
          applySettings(event.newValue ? JSON.parse(event.newValue) : null);
        } catch {
          applySettings(null);
        }
      }
    };
    if (hasStorage()) {
      chrome.storage.onChanged.addListener(listener);
      void chrome.storage.sync.get(AUDIO_SETTINGS_KEY).then((result) => {
        if (active && !changed) {
          applySettings(result[AUDIO_SETTINGS_KEY]);
        }
      }).catch((cause: unknown) => {
        console.error('[YouTube Audio Plus] Failed to load audio settings:', cause);
        if (active) {
          setError('loadSettingsError');
        }
      });
    } else {
      window.addEventListener('storage', localListener);
      try {
        const stored = localStorage.getItem(AUDIO_SETTINGS_KEY);
        applySettings(stored ? JSON.parse(stored) : null);
      } catch {
        applySettings(null);
      }
    }
    window.addEventListener('pagehide', save);
    return () => {
      active = false;
      if (hasStorage()) {
        chrome.storage.onChanged.removeListener(listener);
      } else {
        window.removeEventListener('storage', localListener);
      }
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [save]);

  const update = (next: number[]) => {
    valuesRef.current = next;
    setValues(next);
    setError(null);
    pendingRef.current = next;
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(save, 400);
  };

  const updateWeighted = (value: number, weights: number[]) => {
    if (!valuesRef.current) {
      return;
    }
    update(valuesRef.current.map((current, index) => weights[index] ? value * weights[index] : current));
  };

  const updateQualityFactor = (value: number) => {
    if (!valuesRef.current) {
      return;
    }
    qualityFactorRef.current = value;
    pendingQualityFactorRef.current = true;
    setQualityFactor(value);
    update(valuesRef.current);
  };

  const toggleAcousticSetting = (
    valueRef: RefObject<boolean>,
    pendingSettingRef: RefObject<boolean>,
    setEnabled: (enabled: boolean) => void,
  ) => {
    if (!valuesRef.current) {
      return;
    }
    valueRef.current = !valueRef.current;
    pendingSettingRef.current = true;
    setEnabled(valueRef.current);
    update(valuesRef.current);
  };

  const resetSettings = () => {
    qualityFactorRef.current = DEFAULT_QUALITY_FACTOR;
    pendingQualityFactorRef.current = true;
    deEsserEnabledRef.current = false;
    pendingDeEsserRef.current = true;
    peakLimiterEnabledRef.current = true;
    pendingPeakLimiterRef.current = true;
    monoAudioEnabledRef.current = false;
    pendingMonoAudioRef.current = true;
    nightModeEnabledRef.current = false;
    pendingNightModeRef.current = true;
    setQualityFactor(DEFAULT_QUALITY_FACTOR);
    setDeEsserEnabled(false);
    setPeakLimiterEnabled(true);
    setMonoAudioEnabled(false);
    update(EQ_FREQUENCIES.map(() => 0));
  };

  const retrySave = () => {
    if (!values) {
      return;
    }
    update(values);
    save();
  };

  return (
    <main className="popup-settings">
      <div className="popup-settings-heading">
        <button className="popup-icon-button" type="button" onClick={onBack} aria-label={t('back')} title={t('back')}>
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div><h1>{t('audioSettings')}</h1><p>{t('fineTune')}</p></div>
        <button className="popup-icon-button" type="button" onClick={resetSettings} disabled={!values} aria-label={t('resetAudioSettings')} title={t('resetAudioSettings')}>
          <RotateCcw size={17} aria-hidden="true" />
        </button>
      </div>
      {error && <div className="popup-error" role="alert">{t(error)} {values && <button type="button" onClick={retrySave}>{t('retry')}</button>}</div>}
      {values ? <div className={`popup-settings-scroll${canScrollDown ? ' can-scroll-down' : ''}`}>
        <div className="popup-settings-content" ref={scrollRef}>
          <div ref={scrollContentRef}>
            <section className="popup-settings-section" aria-labelledby="tone-heading">
              <div className="popup-section-heading"><h2 id="tone-heading">{t('tone')}</h2><span>{t('toneRange')}</span></div>
              {[{ label: t('bass'), index: 1, weights: BASS_WEIGHTS }, { label: t('treble'), index: 9, weights: TREBLE_WEIGHTS }].map(({ label, index, weights }) => (
                <PopupSlider key={label} label={label} value={values[index]} onChange={(value) => updateWeighted(value, weights)} />
              ))}
            </section>
            <details className="popup-controller">
              <summary className="popup-controller-heading">
                <span className="popup-controller-icon"><SlidersHorizontal size={16} aria-hidden="true" /></span>
                <span className="popup-controller-title"><strong>{t('equalizer')}</strong><span>{t('frequencyBands')}</span></span>
                <ChevronDown className="popup-controller-chevron" size={17} aria-hidden="true" />
              </summary>
              <div className="popup-controller-bands">
                {EQ_FREQUENCIES.map((frequency, index) => (
                  <PopupSlider key={frequency} label={`${frequency}`} unit="Hz" value={values[index]} onChange={(value) => {
                    const next = [...(valuesRef.current ?? values)];
                    next[index] = value;
                    update(next);
                  }} />
                ))}
                <div className="popup-quality-factor">
                  <PopupSlider label={t('qualityFactor')} value={qualityFactor} min={MIN_QUALITY_FACTOR} max={MAX_QUALITY_FACTOR} bipolar={false} valueUnit="" onChange={updateQualityFactor} />
                </div>
              </div>
            </details>
            <details className="popup-controller">
              <summary className="popup-controller-heading">
                <span className="popup-controller-icon"><KeyboardMusic size={16} aria-hidden="true" /></span>
                <span className="popup-controller-title"><strong>{t('acoustic')}</strong><span>{t('acousticDescription')}</span></span>
                <ChevronDown className="popup-controller-chevron" size={17} aria-hidden="true" />
              </summary>
              <div className="popup-acoustic-controls">
                {[
                  { id: 'de-esser', label: t('deEsser'), description: t('deEsserDescription'), enabled: deEsserEnabled, valueRef: deEsserEnabledRef, pendingRef: pendingDeEsserRef, setEnabled: setDeEsserEnabled },
                  { id: 'peak-limiter', label: t('peakLimiter'), description: t('peakLimiterDescription'), enabled: peakLimiterEnabled, valueRef: peakLimiterEnabledRef, pendingRef: pendingPeakLimiterRef, setEnabled: setPeakLimiterEnabled },
                  { id: 'mono-audio', label: t('monoAudio'), description: t('monoAudioDescription'), enabled: monoAudioEnabled, valueRef: monoAudioEnabledRef, pendingRef: pendingMonoAudioRef, setEnabled: setMonoAudioEnabled },
                ].map(({ id, label, description, enabled, valueRef, pendingRef: pendingSettingRef, setEnabled }) => (
                  <div className="popup-acoustic-row" key={id}>
                    <div className="popup-acoustic-copy">
                      <strong id={`popup-${id}-label`}>{label}</strong>
                      <span id={`popup-${id}-description`}>{description}</span>
                    </div>
                    <button className="popup-switch" type="button" role="switch" aria-checked={enabled} aria-labelledby={`popup-${id}-label`} aria-describedby={`popup-${id}-description`} onClick={() => toggleAcousticSetting(valueRef, pendingSettingRef, setEnabled)}>
                      <span className="popup-switch-thumb" />
                    </button>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </div>
      </div> : !error && <p className="popup-settings-loading" role="status">{t('loadingSettings')}</p>}
    </main>
  );
}