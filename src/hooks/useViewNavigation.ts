import { useState, useMemo } from 'react';
import { type ViewType, type ViewConfig } from '@/types/views';
import { 
  SlidersHorizontal, 
  KeyboardMusic, 
  Sparkles,
  ScanSearch
} from 'lucide-react';

const VIEW_CONFIGS: Record<ViewType, ViewConfig> = {
  basic: {
    id: 'basic',
    title: 'audioSettings',
    showBackButton: false,
  },
  equalizer: {
    id: 'equalizer',
    title: 'equalizer',
    icon: SlidersHorizontal,
    showBackButton: true,
  },
  acoustic: {
    id: 'acoustic',
    title: 'acoustic',
    icon: KeyboardMusic,
    showBackButton: true,
  },
  visual: {
    id: 'visual',
    title: 'visualEffects',
    icon: Sparkles,
    showBackButton: true,
  },
  inspector: {
    id: 'inspector',
    title: 'inspector',
    icon: ScanSearch,
    showBackButton: true,
  },
};

export const useViewNavigation = (initialView: ViewType = 'basic') => {
  const [currentView, setCurrentView] = useState<ViewType>(initialView);
  const [viewHistory, setViewHistory] = useState<ViewType[]>([initialView]);

  const currentConfig = useMemo(() => VIEW_CONFIGS[currentView], [currentView]);

  const navigateTo = (view: ViewType) => {
    setViewHistory(prev => [...prev, view]);
    setCurrentView(view);
  };

  const goBack = () => {
    if (viewHistory.length > 1) {
      const newHistory = viewHistory.slice(0, -1);
      setViewHistory(newHistory);
      setCurrentView(newHistory[newHistory.length - 1]);
    }
  };

  const canGoBack = viewHistory.length > 1;

  return {
    currentView,
    currentConfig,
    navigateTo,
    goBack,
    canGoBack,
    viewConfigs: VIEW_CONFIGS,
  };
};