import {
  AlertCircle,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck,
  FileCheck2,
  FileText,
  FileWarning,
  History,
  Info,
  LayoutDashboard,
  LogOut,
  School,
  Settings,
  UserCheck,
  Users,
  UserX,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

export const APP_ICONS = {
  dashboard: LayoutDashboard,
  checkIn: ClipboardCheck,
  evidences: FileCheck2,
  reports: BarChart3,
  overview: CalendarCheck,
  history: History,
  myEvidences: FileText,
  users: Users,
  roster: School,
  settings: Settings,
  logout: LogOut,
  userCheck: UserCheck,
  clock: Clock,
  userX: UserX,
  fileWarning: FileWarning,
  fileCheck: FileCheck,
  info: Info,
  success: CheckCircle2,
  error: AlertCircle,
  errorCircle: XCircle,
} as const satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof APP_ICONS;

interface AppIconProps {
  name: AppIconName;
  className?: string;
}

export function AppIcon({ name, className = 'h-4 w-4' }: AppIconProps) {
  const IconComponent = APP_ICONS[name];
  return <IconComponent className={className} aria-hidden="true" />;
}
