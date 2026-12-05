export type Sector = "office" | "school";
export type Role = "owner" | "admin" | "member";
export type DayStatus = "present" | "late" | "absent" | "pending" | "off" | "none";

export interface Org {
  id: number;
  name: string;
  sector: Sector;
  timezone: string;
  start_time: string;
  end_time: string;
  late_after_minutes: number;
  working_days: number[];
  join_code?: string;
  match_threshold?: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  member_code: string | null;
  department_id: number | null;
  department: string | null;
  role: Role;
  status: "pending" | "active" | "disabled";
  enrolled: boolean;
  enrolled_at: string | null;
  created_at: string | null;
  last_login_at: string | null;
  rate_30d?: number | null;
  today?: DayStatus;
}

export interface Session {
  token: string;
  user: User;
  org: Org;
}

export interface Department {
  id: number;
  name: string;
  members: number;
}

export interface CalendarDay {
  date: string;
  status: DayStatus;
  check_in: string | null;
  check_out: string | null;
}

export interface Stats {
  expected: number;
  present: number;
  late: number;
  absent: number;
  rate: number | null;
  streak: number;
  longest_streak: number;
  avg_check_in: string | null;
  avg_hours: number | null;
}

export interface Calendar {
  days: CalendarDay[];
  stats: Stats;
}

export interface TrendDay {
  date: string;
  working: boolean;
  expected: number;
  present: number;
  late: number;
  absent: number;
  pending: number;
  rate: number | null;
}

export interface PersonRate {
  user_id: number;
  name: string;
  department: string | null;
  rate: number;
  late: number;
  absent: number;
}

export interface Overview {
  sector: Sector;
  days: number;
  members: number;
  enrolled: number;
  today: TrendDay & { on_site: number; checked_out: number };
  period: { rate: number | null; on_time: number | null; avg_check_in: string | null; avg_hours: number | null; late: number };
  trend: TrendDay[];
  arrivals: { time: string; count: number }[];
  weekdays: { weekday: number; rate: number }[];
  departments: { id: number | null; name: string; members: number; present_today: number; rate: number | null; late: number }[];
  lowest: PersonRate[];
  most_late: PersonRate[];
  recent: { name: string; check_in: string; check_out: string | null; status: string }[];
  start_time: string;
}

export interface HeatCell {
  date: string;
  rate: number | null;
  attended: number;
  expected: number;
  pending: boolean;
}

export interface RegisterRow {
  user_id: number;
  name: string;
  member_code: string | null;
  department: string | null;
  enrolled: boolean;
  status: DayStatus;
  record_id: number | null;
  check_in: string | null;
  check_out: string | null;
  source: string | null;
  score: number | null;
  note: string | null;
}
