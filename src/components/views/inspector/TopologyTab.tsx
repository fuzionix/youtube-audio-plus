import { useState } from 'react';
import { ArrowRight, AudioLines, CircleGauge, Headphones, Radio, SlidersHorizontal, Sparkles, Volume2, Waves } from 'lucide-react';
import type { AudioSettings } from '@/utils/audio-settings';
import { useTranslation } from '@/utils/i18n';

interface TopologyTabProps {
	settings: AudioSettings;
}

const TopologyTab = ({ settings }: TopologyTabProps) => {
	const t = useTranslation();
	const [selectedId, setSelectedId] = useState('source');
	const nodes = [
		{ id: 'source', label: t('topologySource'), description: t('topologySourceDescription'), icon: Radio },
		{ id: 'preamp', label: t('topologyPreamp'), description: t('topologyPreampDescription'), icon: Volume2 },
		{ id: 'equalizer', label: t('equalizer'), description: t('topologyEqualizerDescription'), icon: SlidersHorizontal },
		{ id: 'deEsser', label: t('deEsser'), description: t('deEsserDescription'), icon: AudioLines, enabled: settings.deEsserEnabled },
		{ id: 'nightMode', label: t('nightMode'), description: t('nightModeDescription'), icon: Sparkles, enabled: settings.nightModeEnabled },
		{ id: 'peakLimiter', label: t('peakLimiter'), description: t('peakLimiterDescription'), icon: CircleGauge, enabled: settings.peakLimiterEnabled },
		{ id: 'output', label: t('topologyOutput'), description: t('topologyOutputDescription'), icon: Headphones },
	];
	const selected = nodes.find((node) => node.id === selectedId) ?? nodes[0];
	const SelectedIcon = selected.icon;

	return (
		<section aria-label={t('topologyPipeline')} className="w-full pt-4">
			<h3 className="m-0 text-[14px] font-medium text-yt-text">{t('topologyPipeline')}</h3>
			<div className="mt-4 overflow-x-auto pb-2">
				<ol className="m-0 flex w-max list-none items-center p-0">
					{nodes.map((node, index) => {
						const Icon = node.icon;
						const isSelected = selected.id === node.id;
						return (
							<li key={node.id} className="flex items-center">
								{index > 0 && <ArrowRight aria-hidden="true" size={14} className="mx-1 shrink-0 text-yt-textDisabled" />}
								<button
									type="button"
									aria-pressed={isSelected}
									onClick={() => setSelectedId(node.id)}
									className={`flex h-[76px] w-[88px] shrink-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-solid px-1 text-center transition-colors ${
										isSelected
											? 'border-yt-red bg-yt-hover text-yt-text'
											: 'border-yt-borderLight bg-transparent text-yt-textSecondary hover:bg-yt-hover hover:text-yt-text'
									}`}
								>
									<Icon aria-hidden="true" size={18} />
									<span className="text-[10px] leading-tight">{node.label}</span>
								</button>
							</li>
						);
					})}
				</ol>
			</div>

			<section aria-label={t('topologyNodeInspector')} className="mt-4 border-0 border-t border-solid border-yt-borderLight pt-4">
				<h3 className="m-0 text-[11px] font-medium uppercase text-yt-textSecondary">{t('topologyNodeInspector')}</h3>
				<div className="mt-3 flex items-start gap-3">
					<SelectedIcon aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-yt-textSecondary" />
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h4 className="m-0 text-[14px] font-medium text-yt-text">{selected.label}</h4>
							{selected.enabled !== undefined && (
								<span className="text-xs text-yt-textSecondary">{t(selected.enabled ? 'topologyEnabled' : 'topologyBypassed')}</span>
							)}
						</div>
						<p className="mb-0 mt-1 text-xs text-yt-textSecondary">{selected.description}</p>
						{selected.id === 'output' && (
							<p className="mb-0 mt-3 flex items-center gap-2 text-xs text-yt-textSecondary">
								<Waves aria-hidden="true" size={14} />
								{t(settings.monoAudioEnabled ? 'topologyMono' : 'topologyStereo')}
							</p>
						)}
					</div>
				</div>
			</section>
		</section>
	);
};

export default TopologyTab;
