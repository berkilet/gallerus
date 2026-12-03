import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronDown } from 'lucide-react';
import { t } from '../i18n';
import { useApp } from '../store/appStore';

export function FileMenu() {
  const s = useApp();
  const item = (label: string, keys: string, onSelect: () => void) => (
    <Menu.Item className="menu-item menu-item--row" onSelect={onSelect}>
      <span>{label}</span>
      <kbd>{keys}</kbd>
    </Menu.Item>
  );
  return (
    <Menu.Root>
      <Menu.Trigger className="module-btn" aria-label={t('menu.file')}>
        {t('menu.file')}
        <ChevronDown size={12} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="popover menu"
          sideOffset={6}
          align="start"
          // A shortcut may have opened a dialog/palette meanwhile: don't pull focus back to the trigger.
          onCloseAutoFocus={(e) => document.querySelector('.dialog, .palette') && e.preventDefault()}
        >
          {item(t('menu.new'), 'Ctrl+N', s.newTab)}
          {item(t('menu.open'), 'Ctrl+O', () => void s.openWithDialog())}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.save'), 'Ctrl+S', () => void s.save())}
          {item(t('menu.saveAs'), 'Ctrl+Shift+S', () => void s.save(true))}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.fromText'), '', () => s.openMermaid())}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.export'), 'Ctrl+Shift+E', () => s.setExportOpen(true))}
          {item(t('clipboard.copy'), 'Ctrl+Shift+C', () => void s.copyImage())}
          {item(t('menu.saveTemplate'), '', () => s.setTemplateDialogOpen(true))}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.start'), '', s.showStart)}
          {item(t('menu.palette'), 'Ctrl+K', () => s.setPaletteOpen(true))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
