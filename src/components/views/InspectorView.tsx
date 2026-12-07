import { useState } from 'react';
import type { ComponentType } from 'react';
import type { MessageKey } from '@/utils/i18n';
import type { AudioSettings } from '@/utils/audio-settings';
import { useTranslation } from '@/utils/i18n';
import MetersTab from './inspector/MetersTab';
import SpectralTab from './inspector/SpectralTab';
import TopologyTab from './inspector/TopologyTab';
import DiagnosticsTab from './inspector/DiagnosticsTab';

type InspectorTabId = 'spectral' | 'meters' | 'topology' | 'diagnostics';

interface InspectorTabProps {
  settings: AudioSettings;
}

interface InspectorTab {
  id: InspectorTabId;
  label: MessageKey;
  component: ComponentType<InspectorTabProps>;
}

const INSPECTOR_TABS: InspectorTab[] = [
  { id: 'spectral', label: 'spectral', component: SpectralTab },
  { id: 'meters', label: 'meters', component: MetersTab },
  { id: 'topology', label: 'topology', component: TopologyTab },
  { id: 'diagnostics', label: 'diagnostics', component: DiagnosticsTab },
];

const InspectorView = ({ settings }: { settings: AudioSettings }) => {
  const t = useTranslation();
  const [activeTabId, setActiveTabId] = useState<InspectorTabId>('spectral');
  const activeTab = INSPECTOR_TABS.find((tab) => tab.id === activeTabId) ?? INSPECTOR_TABS[0];
  const ActiveTabContent = activeTab.component;

  return (
    <section aria-label={t('audioOverview')} className="p-4">
      <div
        role="tablist"
        aria-label={t('inspector')}
        className="flex gap-2.5"
      >
        {INSPECTOR_TABS.map((tab) => {
          const isActive = tab.id === activeTabId;
          const tabId = `yt-audio-inspector-${tab.id}-tab`;
          const panelId = `yt-audio-inspector-${tab.id}-panel`;
          const selectAdjacentTab = (direction: 'previous' | 'next' | 'first' | 'last') => {
            const currentIndex = INSPECTOR_TABS.findIndex((candidate) => candidate.id === tab.id);
            const nextIndex = direction === 'first'
              ? 0
              : direction === 'last'
                ? INSPECTOR_TABS.length - 1
                : (currentIndex + (direction === 'next' ? 1 : -1) + INSPECTOR_TABS.length) % INSPECTOR_TABS.length;
            const nextTab = INSPECTOR_TABS[nextIndex];

            setActiveTabId(nextTab.id);
            document.getElementById(`yt-audio-inspector-${nextTab.id}-tab`)?.focus();
          };

          return (
            <button
              key={tab.id}
              id={tabId}
              type="button"
              role="tab"
              aria-controls={panelId}
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTabId(tab.id)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  selectAdjacentTab('next');
                } else if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  selectAdjacentTab('previous');
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  selectAdjacentTab('first');
                } else if (event.key === 'End') {
                  event.preventDefault();
                  selectAdjacentTab('last');
                }
              }}
              className={`min-w-0 rounded-full border border-solid px-4 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'border-yt-red bg-yt-red text-white'
                  : 'border-yt-borderLight bg-transparent text-yt-textSecondary hover:bg-yt-hover hover:text-yt-text'
              }`}
            >
              {t(tab.label)}
            </button>
          );
        })}
      </div>

      <div
        id={`yt-audio-inspector-${activeTab.id}-panel`}
        role="tabpanel"
        aria-labelledby={`yt-audio-inspector-${activeTab.id}-tab`}
        className="mt-2.5"
      >
        {ActiveTabContent && <ActiveTabContent settings={settings} />}
      </div>
    </section>
  );
};

export default InspectorView;
