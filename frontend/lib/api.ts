import { API_BASE, getToken } from "./auth";

export type Friend = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  iban: string | null;
  bunq_alias: string | null;
  linked_user_id: string | null;
};

export type Debt = {
  id: string;
  split_id: string | null;
  debtor_friend_id: string;
  amount: number;
  currency: string;
  reason: string | null;
  status: "open" | "paid" | "forgiven" | "written_off" | "snoozed" | "declined";
  due_at: string | null;
  snoozed_until: string | null;
  nudge_level: number;
  created_at: string;
  settled_at: string | null;
};

async function req<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (data as { detail?: string }).detail ||
      `request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export function listFriends() {
  return req<Friend[]>("/api/friends");
}

export function createFriend(body: {
  name: string;
  email?: string;
  phone?: string;
}) {
  return req<Friend>("/api/friends", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function deleteFriend(id: string) {
  return req<void>(`/api/friends/${id}`, { method: "DELETE" });
}

export type UserHit = {
  id: string;
  display_name: string;
  email: string;
  is_friend: boolean;
};

export function searchUsers(q: string) {
  return req<UserHit[]>(`/api/users/search?q=${encodeURIComponent(q)}`);
}

export function listDebts(
  status?: Debt["status"],
  direction: "owed_to_me" | "i_owe" = "owed_to_me",
) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  params.set("direction", direction);
  return req<Debt[]>(`/api/debts?${params.toString()}`);
}

export type SplitDebt = {
  id: string;
  split_id: string | null;
  debtor_friend_id: string;
  debtor_user_id: string | null;
  debtor_name: string;
  amount: number;
  currency: string;
  reason: string | null;
  status: Debt["status"];
  due_at: string | null;
};

export type Split = {
  id: string;
  title: string;
  total_amount: number;
  currency: string;
  kind: "request" | "send";
  category: string | null;
  location: string | null;
  lat: number | null;
  lon: number | null;
  created_at: string;
  creator_id: string;
  creator_name: string;
  debts: SplitDebt[];
};

export function listSplits(
  direction: "all" | "i_owe" | "i_am_owed" = "all",
) {
  return req<Split[]>(`/api/splits?direction=${direction}`);
}

export function settleDebt(id: string) {
  return req<Debt>(`/api/debts/${id}/settle`, { method: "POST" });
}

export function declineDebt(id: string) {
  return req<Debt>(`/api/debts/${id}/decline`, { method: "POST" });
}

export type Reminder = {
  debt_id: string;
  split_id: string | null;
  debtor_friend_id: string;
  debtor_name: string;
  amount: number;
  currency: string;
  reason: string | null;
  title: string | null;
  nudge_level: number;
  next_threshold_seconds: number;
  seconds_since_last: number;
  created_at: string;
  last_nudge_at: string | null;
};

export function listReminders() {
  return req<Reminder[]>("/api/debts/reminders");
}

export function nudgeDebt(id: string) {
  return req<Debt>(`/api/debts/${id}/nudge`, { method: "POST" });
}

export type NotificationItem = {
  id: string;
  debt_id: string | null;
  kind: "incoming_nudge" | "outgoing_nudge" | "goal_warn" | "goal_over";
  title: string;
  body: string;
  amount: number | null;
  currency: string | null;
  nudge_level: number;
  created_at: string;
  read_at: string | null;
};

export function listNotifications() {
  return req<NotificationItem[]>("/api/notifications");
}

export function markNotificationRead(id: string) {
  return req<NotificationItem>(`/api/notifications/${id}/read`, {
    method: "POST",
  });
}

export function dismissNotification(id: string) {
  return req<{ ok: boolean }>(`/api/notifications/${id}`, {
    method: "DELETE",
  });
}

export function markAllNotificationsRead() {
  return req<{ ok: boolean; count: number }>("/api/notifications/read-all", {
    method: "POST",
  });
}

export type ChatImage = { media_type: string; data: string };
export type ChatMsg = {
  role: "user" | "assistant";
  content: string;
  image?: ChatImage;
};

export function sendChat(messages: ChatMsg[]) {
  return req<{ reply: string }>("/api/chat", {
    method: "POST",
    body: JSON.stringify({ messages }),
  });
}

export type ChatHistoryMsg = {
  role: "user" | "assistant";
  content: string;
  has_image: boolean;
  created_at: string;
};

export function chatHistory() {
  return req<ChatHistoryMsg[]>("/api/chat/history");
}

export type BunqStatus = {
  connected: boolean;
  iban: string | null;
  balance: number | null;
  currency: string | null;
};

export function bunqStatus() {
  return req<BunqStatus>("/api/bunq/status");
}

export function bunqConnectSandbox() {
  return req<BunqStatus>("/api/bunq/connect-sandbox", { method: "POST" });
}

export function bunqConnect(api_key: string) {
  return req<BunqStatus>("/api/bunq/connect", {
    method: "POST",
    body: JSON.stringify({ api_key }),
  });
}

export function bunqTopup(amount: number) {
  return req<BunqStatus>("/api/bunq/topup", {
    method: "POST",
    body: JSON.stringify({ amount }),
  });
}

export function bunqDisconnect() {
  return req<BunqStatus>("/api/bunq/disconnect", { method: "POST" });
}

export type GoalStatus = {
  budget: number | null;
  categories: string[];
  spent_30d: number;
  by_category: Record<string, number>;
  pct: number;
  level: "unset" | "ok" | "warn" | "over";
};

export function getGoalStatus() {
  return req<GoalStatus>("/api/goals/status");
}

export function setGoal(body: {
  monthly_social_budget?: number | null;
  social_categories?: string[];
}) {
  return req<GoalStatus>("/api/goals", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

