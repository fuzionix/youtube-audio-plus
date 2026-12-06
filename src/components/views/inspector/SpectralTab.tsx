import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from '@/utils/i18n';
import {
  SPECTRUM_MAX_DB,
  SPECTRUM_MIN_DB,
  SPECTRUM_POINT_COUNT,
  spectrumPosition,
} from '@/utils/spectrum';

const CHART_LEFT = 26;
const CHART_RIGHT = 400;
const CHART_TOP = 10;
const CHART_BOTTOM = 150;
const FREQUENCY_TICKS = [
  { frequency: 20, label: '20' },
  { frequency: 100, label: '100' },
  { frequency: 1000, label: '1k' },
  { frequency: 10000, label: '10k' },
  { frequency: 20000, label: '20k' },
];
const DB_TICKS = [0, -20, -40, -60, -80];
const SILENCE = Array<number>(SPECTRUM_POINT_COUNT).fill(SPECTRUM_MIN_DB);

const frequencyX = (frequency: number) =>
  CHART_LEFT + spectrumPosition(frequency) * (CHART_RIGHT - CHART_LEFT);
const levelY = (level: number) =>
  CHART_TOP + (SPECTRUM_MAX_DB - Math.max(SPECTRUM_MIN_DB, Math.min(SPECTRUM_MAX_DB, level))) /
    (SPECTRUM_MAX_DB - SPECTRUM_MIN_DB) * (CHART_BOTTOM - CHART_TOP);

interface ChartPoint {
  x: number;
  y: number;
}

function createSmoothPath(points: ChartPoint[]): string {
  if (points.length === 0) {
    return '';
  }
  if (points.length === 1) {
    return `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  }

  const slopes = points.slice(1).map((point, index) =>
    (point.y - points[index].y) / (point.x - points[index].x));
  const tangents = points.map((_, index) => {
    if (index === 0) {
      return slopes[0];
    }
    if (index === points.length - 1) {
      return slopes[slopes.length - 1];
    }
    const previous = slopes[index - 1];
    const next = slopes[index];
    if (previous === 0 || next === 0 || Math.sign(previous) !== Math.sign(next)) {
      return 0;
    }
    return (2 * previous * next) / (previous + next);
  });

  return points.slice(1).reduce((path, point, index) => {
    const previous = points[index];
    const controlWidth = (point.x - previous.x) / 3;
    const controlOneY = previous.y + tangents[index] * controlWidth;
    const controlTwoY = point.y - tangents[index + 1] * controlWidth;
    return `${path} C${(previous.x + controlWidth).toFixed(2)},${controlOneY.toFixed(2)} ` +
      `${(point.x - controlWidth).toFixed(2)},${controlTwoY.toFixed(2)} ` +
      `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  }, `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`);
}

const SpectralTab = () => {
  const t = useTranslation();
  const gradientId = `spectrum-fill-${useId().replace(/:/g, '')}`;
  const [levels, setLevels] = useState<number[]>(SILENCE);
  const [error, setError] = useState(false);
  const active = useRef(false);

  useEffect(() => {
    const requestSpectrum = () => {
      active.current = document.visibilityState === 'visible';
      window.postMessage({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: active.current } }, '*');
      if (!active.current) {
        setLevels(SILENCE);
      }
    };
    const receiveSpectrum = (event: MessageEvent) => {
      if (event.source !== window || !active.current) {
        return;
      }
      if (event.data?.type === 'YT_AUDIO_SPECTRUM_ERROR') {
        setError(true);
      } else if (event.data?.type === 'YT_AUDIO_SPECTRUM_LEVELS') {
        const next: unknown = event.data.payload;
        if (!Array.isArray(next) || next.length !== SPECTRUM_POINT_COUNT || !next.every(Number.isFinite)) {
          return;
        }
        setError(false);
        setLevels(next);
      }
    };
    window.addEventListener('message', receiveSpectrum);
    document.addEventListener('visibilitychange', requestSpectrum);
    requestSpectrum();
    return () => {
      active.current = false;
      window.removeEventListener('message', receiveSpectrum);
      document.removeEventListener('visibilitychange', requestSpectrum);
      window.postMessage({ type: 'YT_AUDIO_SPECTRUM_REQUEST', payload: { enabled: false } }, '*');
    };
  }, []);

  const points = levels.map((level, index) => ({
    x: CHART_LEFT + index / (SPECTRUM_POINT_COUNT - 1) * (CHART_RIGHT - CHART_LEFT),
    y: levelY(level),
  }));
  const path = createSmoothPath(points);
  const areaPath = `${path} L${CHART_RIGHT},${CHART_BOTTOM} L${CHART_LEFT},${CHART_BOTTOM} Z`;

  return (
    <section aria-label={t('realTimeAnalyzer')} className="w-full pt-4">
      <h3 className="m-0 text-[14px] font-medium text-yt-text">{t('realTimeAnalyzer')}</h3>
      <p className="mb-6 mt-1 text-xs text-yt-textSecondary">{t('spectrumDescription')}</p>
      {error && <p role="alert" className="text-xs text-yt-red">{t('spectrumError')}</p>}
      <svg viewBox="0 0 400 200" className="block h-auto w-full" role="img" aria-label={t('spectrumChart')}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity="0.30" />
            <stop offset="65%" stopColor="white" stopOpacity="0.10" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path data-testid="spectrum-area" d={areaPath} fill={`url(#${gradientId})`} />
        {DB_TICKS.map((db) => (
          <g key={db}>
            <line x1={CHART_LEFT} x2={CHART_RIGHT} y1={levelY(db)} y2={levelY(db)} className="text-yt-borderLight" stroke="currentColor" strokeWidth="0.5" />
            <text x={CHART_LEFT - 10} y={levelY(db)} textAnchor="end" dominantBaseline="middle" className="fill-current text-yt-textSecondary" fontSize="11">{db}</text>
          </g>
        ))}
        {FREQUENCY_TICKS.map(({ frequency, label }) => (
          <g key={frequency}>
            <line x1={frequencyX(frequency)} x2={frequencyX(frequency)} y1={CHART_TOP} y2={CHART_BOTTOM} className="text-yt-border" stroke="currentColor" strokeWidth="0.5" />
            <text x={frequencyX(frequency)} y="170" textAnchor={frequency === 20 ? 'start' : frequency === 20000 ? 'end' : 'middle'} className="fill-current text-yt-textSecondary" fontSize="11">{label}</text>
          </g>
        ))}
        <text x={CHART_LEFT} y="190" className="fill-current text-yt-textSecondary" fontSize="11">dBFS</text>
        <text x={CHART_RIGHT} y="190" textAnchor="end" className="fill-current text-yt-textSecondary" fontSize="11">Hz</text>
        <path data-testid="spectrum-line" d={path} fill="none" stroke="currentColor" className="text-yt-text" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </section>
  );
};

export default SpectralTab;
