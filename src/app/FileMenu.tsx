import * as Menu from '@radix-ui/react-dropdown-menu';
import { keyText } from '../shortcuts/registry';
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
          {item(t('menu.new'), keyText('new'), s.newTab)}
          {item(t('menu.open'), keyText('open'), () => void s.openWithDialog())}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.save'), keyText('save'), () => void s.save())}
          {item(t('menu.saveAs'), keyText('save-as'), () => void s.save(true))}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.fromText'), '', () => s.openMermaid())}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.export'), keyText('export'), () => s.setExportOpen(true))}
          {item(t('clipboard.copy'), keyText('copy-image'), () => void s.copyImage())}
          {item(t('menu.saveTemplate'), '', () => s.setTemplateDialogOpen(true))}
          <Menu.Separator className="menu-sep" />
          {item(t('menu.start'), '', s.showStart)}
          {item(t('menu.palette'), keyText('palette'), () => s.setPaletteOpen(true))}
          {item(t('help.shortcuts'), keyText('shortcuts'), () => s.setGuideOpen(true))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
