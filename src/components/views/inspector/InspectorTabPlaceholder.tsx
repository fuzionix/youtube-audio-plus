import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '@/utils/i18n';

interface InspectorTabPlaceholderProps {
  icon: LucideIcon;
}

const InspectorTabPlaceholder = ({ icon: Icon }: InspectorTabPlaceholderProps) => {
  const t = useTranslation();

  return (
    <div className="flex min-h-[116px] flex-col items-center justify-center gap-2 bg-yt-base/40 px-4 text-center text-yt-textSecondary">
      <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
      <p className="m-0 mt-1 text-xs">{t('inspectorContentPending')}</p>
    </div>
  );
};

export default InspectorTabPlaceholder;
