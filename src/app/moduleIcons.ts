import {
  AppWindow, BookOpen, Calculator, Calendar, Code, FileText, Folder, Globe, Mail, Notebook, Presentation, Table, Terminal,
  type LucideIcon,
} from 'lucide-react';

/** Built-in icon names usable from `modules.json` ("icon" field). Unknown names fall back to a window icon. */
export const MODULE_ICONS: Record<string, LucideIcon> = {
  app: AppWindow,
  book: BookOpen,
  calculator: Calculator,
  calendar: Calendar,
  code: Code,
  document: FileText,
  folder: Folder,
  globe: Globe,
  mail: Mail,
  notebook: Notebook,
  presentation: Presentation,
  table: Table,
  terminal: Terminal,
};

export function moduleIcon(name?: string): LucideIcon {
  return (name && MODULE_ICONS[name]) || AppWindow;
}
