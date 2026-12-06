import { useEffect, useState } from 'react';
import { useTranslation } from '@/utils/i18n';
import type { LoudnessLevels } from '@/utils/stereo-meter';

const formatReading = (value: number | undefined, signed = false): string => {
  if (value === undefined || !Number.isFinite(value)) {
    return '-';
  }
  const formatted = value.toFixed(1);
  return signed && value > 0 ? `+${formatted}` : formatted;
};

interface LoudnessReadoutProps {
  label: string;
  value: string;
  unit: string;
}

const LoudnessReadout = ({ label, value, unit }: LoudnessReadoutProps) => (
  <div className="min-w-0">
    <div className="truncate text-[11px] text-yt-textSecondary">{label}</div>
    <div className="mt-1 flex min-w-0 items-baseline gap-1 text-yt-text">
      <span className="text-[18px] font-medium ">{value}</span>
      <span className="text-[10px] text-yt-textSecondary">{unit}</span>
    </div>
  </div>
);

const LoudnessMeter = () => {
  const t = useTranslation();
  const [loudness, setLoudness] = useState<LoudnessLevels | null>(null);

  useEffect(() => {
    const receiveLoudness = (event: MessageEvent) => {
      if (event.source !== window || event.data?.type !== 'YT_AUDIO_METER_LEVELS') {
        return;
      }
      const next = event.data.payload?.loudness as LoudnessLevels | undefined;
      if (!next || ![
        next.momentary,
        next.shortTerm,
        next.integrated,
        next.targetDelta,
        next.range,
      ].every((value) => typeof value === 'number' && !Number.isNaN(value))) {
        return;
      }
      setLoudness(next);
    };

    window.addEventListener('message', receiveLoudness);
    return () => window.removeEventListener('message', receiveLoudness);
  }, []);

  return (
    <section aria-label={t('loudnessMeter')} className="mt-6 border-t border-yt-border pt-6">
      <div className="flex items-start justify-between gap-3">
        <h3 className="m-0 text-[14px] font-medium text-yt-text">{t('loudnessMeter')}</h3>
        <span className="text-[10px] text-yt-textSecondary">ITU-R BS.1770 / EBU R128</span>
      </div>
      <p className="mb-4 mt-1 text-xs text-yt-textSecondary">{t('loudnessDescription')}</p>
      <dl data-testid="loudness-grid" className="m-0 mt-4 grid grid-cols-3 gap-6">
        <LoudnessReadout label={t('momentaryLoudness')} value={formatReading(loudness?.momentary)} unit="LUFS" />
        <LoudnessReadout label={t('shortTermLoudness')} value={formatReading(loudness?.shortTerm)} unit="LUFS" />
        <LoudnessReadout label={t('integratedLoudness')} value={formatReading(loudness?.integrated)} unit="LUFS" />
        <LoudnessReadout label={t('streamingTarget')} value="-14.0" unit="LUFS" />
        <LoudnessReadout label={t('targetDelta')} value={formatReading(loudness?.targetDelta, true)} unit="LU" />
        <LoudnessReadout label={t('loudnessRange')} value={formatReading(loudness?.range)} unit="LU" />
      </dl>
    </section>
  );
};

export default LoudnessMeter;
