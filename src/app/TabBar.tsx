import { Plus, X } from 'lucide-react';
import { useStore } from 'zustand';
import { t } from '../i18n';
import type { Tab } from '../store/appStore';

interface Props {
  tabs: Tab[];
  activeId: string;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
}

function TabItem({ tab, active, onActivate, onClose }: { tab: Tab; active: boolean; onActivate: () => void; onClose: () => void }) {
  const dirty = useStore(tab.store, (s) => s.headId !== s.savedHeadId);
  return (
    <div
      role="tab"
      tabIndex={0}
      className="tab"
      aria-selected={active}
      title={tab.path ?? tab.title}
      onClick={onActivate}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onActivate()}
      onAuxClick={(e) => e.button === 1 && onClose()}
    >
      <span className="tab__title">{tab.title}</span>
      {dirty && <span className="tab__dirty" aria-hidden />}
      <span
        className="tab__close"
        role="button"
        aria-label={t('tabs.close')}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <X size={12} />
      </span>
    </div>
  );
}

export function TabBar({ tabs, activeId, onActivate, onClose, onNew }: Props) {
  return (
    <div className="tabbar" role="tablist">
      {tabs.map((tab) => (
        <TabItem key={tab.id} tab={tab} active={tab.id === activeId} onActivate={() => onActivate(tab.id)} onClose={() => onClose(tab.id)} />
      ))}
      <button className="icon-btn" aria-label={t('tabs.new')} title={`${t('tabs.new')} (Ctrl+N)`} onClick={onNew}>
        <Plus size={14} />
      </button>
    </div>
  );
}
