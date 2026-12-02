import { useTranslation } from '@/utils/i18n';

interface AcousticProcessingViewProps {
  deEsserEnabled: boolean;
  onDeEsserChange: (enabled: boolean) => void;
  peakLimiterEnabled: boolean;
  onPeakLimiterChange: (enabled: boolean) => void;
  monoAudioEnabled: boolean;
  onMonoAudioChange: (enabled: boolean) => void;
  nightModeEnabled: boolean;
  onNightModeChange: (enabled: boolean) => void;
}

const AcousticProcessingView = ({ deEsserEnabled, onDeEsserChange, peakLimiterEnabled, onPeakLimiterChange, monoAudioEnabled, onMonoAudioChange, nightModeEnabled, onNightModeChange }: AcousticProcessingViewProps) => {
  const t = useTranslation();
  return (
    <div className="p-4 min-h-[120px]">
      <div className="flex items-stretch">
        <div className="flex-1 flex items-center justify-between min-w-0 pr-3">
          <div>
            <h4 className="m-0 font-medium text-[14px] text-yt-text">{t('deEsser')}</h4>
            <h6 id="de-esser-description" className="m-0 text-[11px] text-yt-textSecondary">{t('deEsserDescription')}</h6>
          </div>
          <button
            type="button"
            role="switch"
            aria-label={t('deEsser')}
            aria-describedby="de-esser-description"
            aria-checked={deEsserEnabled}
            onClick={() => onDeEsserChange(!deEsserEnabled)}
            className={`relative shrink-0 w-[36px] h-[20px] rounded-full border border-solid cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${deEsserEnabled ? 'bg-yt-red border-yt-red' : 'bg-yt-hover border-yt-borderLight'}`}
          >
            <span aria-hidden="true" className={`absolute top-[1px] left-[1px] w-[16px] h-[16px] rounded-full transition-transform bg-white ${deEsserEnabled ? 'translate-x-[16px]' : ''}`} />
          </button>
        </div>
        <div aria-hidden="true" className="w-px shrink-0 bg-yt-borderLight" />
        <div className="flex-1 flex items-center justify-between min-w-0 pl-3">
          <div>
            <h4 className="m-0 font-medium text-[14px] text-yt-text">{t('peakLimiter')}</h4>
            <h6 id="peak-limiter-description" className="m-0 text-[11px] text-yt-textSecondary">{t('peakLimiterDescription')}</h6>
          </div>
          <button
            type="button"
            role="switch"
            aria-label={t('peakLimiter')}
            aria-describedby="peak-limiter-description"
            aria-checked={peakLimiterEnabled}
            onClick={() => onPeakLimiterChange(!peakLimiterEnabled)}
            className={`relative shrink-0 w-[36px] h-[20px] rounded-full border border-solid cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${peakLimiterEnabled ? 'bg-yt-red border-yt-red' : 'bg-yt-hover border-yt-borderLight'}`}
          >
            <span aria-hidden="true" className={`absolute top-[1px] left-[1px] w-[16px] h-[16px] rounded-full transition-transform bg-white ${peakLimiterEnabled ? 'translate-x-[16px]' : ''}`} />
          </button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-0 border-t border-solid border-yt-borderLight">
        <div>
          <h4 className="m-0 font-medium text-[14px] text-yt-text">{t('monoAudio')}</h4>
          <h6 id="mono-audio-description" className="m-0 text-[11px] text-yt-textSecondary">{t('monoAudioDescription')}</h6>
        </div>
        <button
          type="button"
          role="switch"
          aria-label={t('monoAudio')}
          aria-describedby="mono-audio-description"
          aria-checked={monoAudioEnabled}
          onClick={() => onMonoAudioChange(!monoAudioEnabled)}
          className={`relative shrink-0 w-[36px] h-[20px] rounded-full border border-solid cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${monoAudioEnabled ? 'bg-yt-red border-yt-red' : 'bg-yt-hover border-yt-borderLight'}`}
        >
          <span aria-hidden="true" className={`absolute top-[1px] left-[1px] w-[16px] h-[16px] rounded-full transition-transform bg-white ${monoAudioEnabled ? 'translate-x-[16px]' : ''}`} />
        </button>
      </div>
      <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-0 border-t border-solid border-yt-borderLight">
        <div>
          <h4 className="m-0 font-medium text-[14px] text-yt-text">{t('nightMode')}</h4>
          <h6 id="night-mode-description" className="m-0 text-[11px] text-yt-textSecondary">{t('nightModeDescription')}</h6>
        </div>
        <button
          type="button"
          role="switch"
          aria-label={t('nightMode')}
          aria-describedby="night-mode-description"
          aria-checked={nightModeEnabled}
          onClick={() => onNightModeChange(!nightModeEnabled)}
          className={`relative shrink-0 w-[36px] h-[20px] rounded-full border border-solid cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${nightModeEnabled ? 'bg-yt-red border-yt-red' : 'bg-yt-hover border-yt-borderLight'}`}
        >
          <span aria-hidden="true" className={`absolute top-[1px] left-[1px] w-[16px] h-[16px] rounded-full transition-transform bg-white ${nightModeEnabled ? 'translate-x-[16px]' : ''}`} />
        </button>
      </div>
    </div>
  );
};

export default AcousticProcessingView;