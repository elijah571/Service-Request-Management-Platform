import {
  Play,
  Pause,
  CircleCheck,
  RotateCcw,
  Check,
  X,
  Wifi,
  Printer,
  Monitor,
  KeyRound,
  Receipt,
  CircleHelp,
  Inbox,
  Plus,
  Search,
  ChevronDown,
  TriangleAlert,
  Eye,
  EyeOff,
  LogOut,
  ArrowLeft,
  LayoutDashboard,
  List,
  Users,
  UserPlus,
  UserCheck,
  RefreshCw,
  ShieldCheck,
  LoaderCircle,
  User,
  Mail,
  Lock,
  Bell,
  CheckCheck,
  type LucideProps,
} from "lucide-react";

// Registry so components can reference icons by the names used in the spec's
// metadata tables (e.g. category icons, action icons).
const REGISTRY: Record<string, React.ComponentType<LucideProps>> = {
  play: Play,
  pause: Pause,
  "circle-check": CircleCheck,
  "rotate-ccw": RotateCcw,
  check: Check,
  x: X,
  wifi: Wifi,
  printer: Printer,
  monitor: Monitor,
  "key-round": KeyRound,
  receipt: Receipt,
  "circle-help": CircleHelp,
  inbox: Inbox,
  plus: Plus,
  search: Search,
  "chevron-down": ChevronDown,
  "triangle-alert": TriangleAlert,
  eye: Eye,
  "eye-off": EyeOff,
  "log-out": LogOut,
  "arrow-left": ArrowLeft,
  "layout-dashboard": LayoutDashboard,
  list: List,
  users: Users,
  "user-plus": UserPlus,
  "user-check": UserCheck,
  "refresh-cw": RefreshCw,
  "shield-check": ShieldCheck,
  "loader-circle": LoaderCircle,
  user: User,
  mail: Mail,
  lock: Lock,
  bell: Bell,
  "check-check": CheckCheck,
};

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.8,
  className,
}: {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const Cmp = REGISTRY[name] ?? CircleHelp;
  return <Cmp size={size} strokeWidth={strokeWidth} className={className} />;
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <LoaderCircle size={size} strokeWidth={1.8} className={cnSpin(className)} />
  );
}

function cnSpin(className?: string) {
  return ["animate-spin", className].filter(Boolean).join(" ");
}
