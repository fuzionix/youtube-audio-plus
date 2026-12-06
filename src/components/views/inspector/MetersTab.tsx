import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/utils/i18n';
import { METER_MAX_DB, METER_MIN_DB, meterDb, meterPosition } from '@/utils/stereo-meter';
import type { MeterChannel, StereoMeterLevels } from '@/utils/stereo-meter';
import LoudnessMeter from './LoudnessMeter';

const HOLD_MS = 3000;
const SILENCE: StereoMeterLevels = {
  left: { rms: 0, peak: 0, clipped: false },
  right: { rms: 0, peak: 0, clipped: false },
};

interface ChannelDisplay {
  level: MeterChannel;
  hold: number;
  holdUntil: number;
}

const initialChannel = (): ChannelDisplay => ({ level: SILENCE.left, hold: 0, holdUntil: 0 });

function updateChannel(previous: ChannelDisplay, level: MeterChannel, now: number): ChannelDisplay {
  if (level.peak >= previous.hold || now >= previous.holdUntil) {
    return { level, hold: level.peak, holdUntil: now + HOLD_MS };
  }
  return { ...previous, level };
}

function formatLevel(amplitude: number): string {
  return amplitude > 0 ? (20 * Math.log10(amplitude)).toFixed(1) : '-inf';
}

const MetersTab = () => {
  const t = useTranslation();
  const [left, setLeft] = useState(initialChannel);
  const [right, setRight] = useState(initialChannel);
  const [error, setError] = useState(false);
  const active = useRef(false);

  useEffect(() => {
    const requestMeter = () => {
      active.current = document.visibilityState === 'visible';
      window.postMessage({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: active.current } }, '*');
      if (!active.current) {
        setLeft((previous) => ({ ...previous, level: { ...previous.level, rms: 0, peak: 0 } }));
        setRight((previous) => ({ ...previous, level: { ...previous.level, rms: 0, peak: 0 } }));
      }
    };
    const receiveLevels = (event: MessageEvent) => {
      if (event.source !== window || !active.current) {
        return;
      }
      if (event.data?.type === 'YT_AUDIO_METER_ERROR') {
        setError(true);
      } else if (event.data?.type === 'YT_AUDIO_METER_LEVELS') {
        const levels = event.data.payload as StereoMeterLevels;
        if (!levels?.left || !levels?.right ||
          ![levels.left.rms, levels.left.peak, levels.right.rms, levels.right.peak].every(Number.isFinite) ||
          typeof levels.left.clipped !== 'boolean' || typeof levels.right.clipped !== 'boolean') {
          return;
        }
        const now = performance.now();
        setError(false);
        setLeft((previous) => updateChannel(previous, levels.left, now));
        setRight((previous) => updateChannel(previous, levels.right, now));
      }
    };
    window.addEventListener('message', receiveLevels);
    document.addEventListener('visibilitychange', requestMeter);
    requestMeter();
    return () => {
      active.current = false;
      window.removeEventListener('message', receiveLevels);
      document.removeEventListener('visibilitychange', requestMeter);
      window.postMessage({ type: 'YT_AUDIO_METER_REQUEST', payload: { enabled: false } }, '*');
    };
  }, []);

  const renderChannel = (label: string, channel: ChannelDisplay) => (
    <div className="grid grid-cols-[1rem_minmax(0,1fr)_1rem] items-center gap-2">
      <span className="text-[10px] text-yt-textSecondary">{label}</span>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={METER_MIN_DB}
        aria-valuemax={METER_MAX_DB}
        aria-valuenow={meterDb(channel.level.rms)}
        aria-valuetext={t('meterReading', { rms: formatLevel(channel.level.rms), peak: formatLevel(channel.level.peak) })}
        className="relative h-8 w-full rounded-md bg-yt-hover"
      >
        <div className="absolute duration-[25ms] inset-y-1 left-0 rounded-sm bg-yt-textSecondary" style={{ width: `${meterPosition(channel.level.rms)}%` }} />
        <div className="absolute duration-[25ms] inset-y-0 w-px -translate-x-1/2 bg-yt-textSecondary" style={{ left: `${meterPosition(channel.level.peak)}%` }} />
        <div className="absolute duration-[25ms] inset-y-0 w-0.5 -translate-x-1/2 bg-yt-text" style={{ left: `${meterPosition(channel.hold)}%` }} />
      </div>
      <span
        role="img"
        aria-label={t(channel.level.clipped ? 'meterClipped' : 'meterNotClipped', { channel: label })}
        className={`h-1.5 w-4 rounded-full rotate-90 ${channel.level.clipped ? 'bg-yt-red' : 'bg-yt-hoverIntense'}`}
      />
    </div>
  );

  return (
    <div className="w-full">
      <section aria-label={t('stereoLevel')} className="w-full pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-medium text-yt-text">{t('stereoLevel')}</span>
        </div>
        <p className="mb-6 mt-1 text-xs text-yt-textSecondary">{t('meterDescription')}</p>
        {error && <p role="alert" className="text-xs text-yt-red">{t('meterError')}</p>}
        <div className="flex flex-col gap-3">
          <div aria-hidden="true" className="relative mx-6 h-3 text-[10px] leading-[7px] text-yt-textDisabled">
            {[-60, -24, -12, 0].map((db) => (
              <span key={db} className="absolute bottom-0 -translate-x-1/2" style={{ left: `${(db - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB) * 100}%` }}>
                {db > 0 ? `+${db}` : db}
              </span>
            ))}
          </div>
          {renderChannel('L', left)}
          {renderChannel('R', right)}
        </div>
      </section>
      <LoudnessMeter />
    </div>
  );
};

export default MetersTab;
