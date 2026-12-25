import {
  Backpack,
  Bell,
  Cake,
  CalendarDays,
  CalendarOff,
  Camera,
  Car,
  ChartColumn,
  ClipboardList,
  Download,
  GraduationCap,
  Heart,
  House,
  Images,
  Info,
  KeyRound,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  Moon,
  NotebookPen,
  Printer,
  Settings,
  Soup,
  Thermometer,
  TriangleAlert,
  User,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS = {
  absence: CalendarOff,
  alert: TriangleAlert,
  announcement: Megaphone,
  bell: Bell,
  cake: Cake,
  calendar: CalendarDays,
  camera: Camera,
  car: Car,
  chart: ChartColumn,
  children: Users,
  class: Backpack,
  download: Download,
  gallery: Images,
  graduate: GraduationCap,
  heart: Heart,
  home: House,
  info: Info,
  invite: UserPlus,
  key: KeyRound,
  list: ClipboardList,
  lock: Lock,
  mail: Mail,
  meal: Soup,
  message: MessageCircle,
  nap: Moon,
  note: NotebookPen,
  print: Printer,
  settings: Settings,
  sick: Thermometer,
  user: User,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/**
 * The app's only icon set. Sized in em by default so an icon placed before a
 * label follows the label's text size. Always decorative: the text beside it
 * carries the meaning.
 */
export function Icon({
  name,
  className = "size-[1.15em]",
}: {
  name: IconName;
  className?: string;
}) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      aria-hidden
      className={`inline-block shrink-0 align-[-0.2em] ${className}`}
    />
  );
}
