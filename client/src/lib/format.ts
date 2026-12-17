import {
  format,
  isToday,
  isYesterday,
  differenceInMinutes,
  differenceInHours,
  differenceInCalendarDays,
} from "date-fns";

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

// "Mon 14 Dec, 08:15"; today → "Today, 15:02".
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return `Today, ${format(d, "HH:mm")}`;
  return format(d, "EEE d MMM, HH:mm");
}

// "3 Mar 2026" — used for "Member since" / "Added".
export function formatDateShort(iso: string): string {
  return format(new Date(iso), "d MMM yyyy");
}

// Relative age for tables: "12 min ago", "1 hour ago", "Yesterday", "2 days ago", then "24 Nov".
export function formatRelative(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const mins = differenceInMinutes(now, d);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = differenceInHours(now, d);
  if (hours < 24 && isToday(d)) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  if (isYesterday(d)) return "Yesterday";
  const days = differenceInCalendarDays(now, d);
  if (days < 7) return `${days} days ago`;
  return format(d, "d MMM");
}

// "7 min", "2 h 18 min", "23 h 25 min", "3 d 4 h".
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${minutes} min`;
}
