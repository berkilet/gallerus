import { Plus, X } from 'lucide-react';
import { t } from '../i18n';
import type { Tab } from '../store/appStore';

interface Props {
  tabs: Tab[];
  activeId: string;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
}

export function TabBar({ tabs, activeId, onActivate, onClose, onNew }: Props) {
  return (
    <div className="tabbar" role="tablist">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tab"
          tabIndex={0}
          className="tab"
          aria-selected={tab.id === activeId}
          title={tab.path ?? tab.title}
          onClick={() => onActivate(tab.id)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onActivate(tab.id)}
          onAuxClick={(e) => e.button === 1 && onClose(tab.id)}
        >
          <span className="tab__title">{tab.title}</span>
          <span
            className="tab__close"
            role="button"
            aria-label={t('tabs.close')}
            onClick={(e) => {
              e.stopPropagation();
              onClose(tab.id);
            }}
          >
            <X size={12} />
          </span>
        </div>
      ))}
      <button className="icon-btn" aria-label={t('tabs.new')} title={t('tabs.new')} onClick={onNew}>
        <Plus size={14} />
      </button>
    </div>
  );
}
