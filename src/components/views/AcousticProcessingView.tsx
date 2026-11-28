import { useTranslation } from '@/utils/i18n';

interface AcousticProcessingViewProps {
  deEsserEnabled: boolean;
  onDeEsserChange: (enabled: boolean) => void;
}

const AcousticProcessingView = ({ deEsserEnabled, onDeEsserChange }: AcousticProcessingViewProps) => {
  const t = useTranslation();
  return (
    <div className="p-4 min-h-[120px]">
      <div className="flex items-center justify-between gap-4">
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
    </div>
  );
};

export default AcousticProcessingView;