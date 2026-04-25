"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

const HangoutMap = dynamic(() => import("./HangoutMap"), { ssr: false });
import { SplitqLogo, IconSpark } from "./Icons";
import HeaderSearch from "./HeaderSearch";
import {
  listFriends,
  listDebts,
  listSplits,
  bunqStatus,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification,
  getGoalStatus,
  type Friend,
  type Debt,
  type Split,
  type BunqStatus,
  type NotificationItem,
  type GoalStatus,
} from "../lib/api";
import { getUser } from "../lib/auth";

const AVATAR_COLORS = [
  "#5fb8f5",
  "#ff9a42",
  "#b85cff",
  "#7fffb2",
  "#81d4ff",
  "#ffb3c7",
  "#ffe08a",
  "#c944ff",
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const a = parts[0]?.[0] ?? "";
  const b = parts[1]?.[0] ?? "";
  return (a + b).toUpperCase() || name.slice(0, 2).toUpperCase();
}

function colorFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

function parseUtc(iso: string): Date {
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : iso + "Z");
}

function relativeTime(iso: string): string {
  const diff = Date.now() - parseUtc(iso).getTime();
  const d = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  return `${d}d ago`;
}

function weekLabel(d: Date): string {
  const onejan = new Date(d.getFullYear(), 0, 1);
  const w = Math.ceil(
    ((d.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7,
  );
  return `W${w}`;
}

const CATEGORY_META: Record<string, { label: string; color: string }> = {
  food: { label: "Food", color: "#f4f4f6" },
  drinks: { label: "Drinks", color: "#c944ff" },
  groceries: { label: "Groceries", color: "#5fb8f5" },
  transport: { label: "Transport", color: "#ff9a42" },
  rent: { label: "Rent & bills", color: "#7fffb2" },
  fun: { label: "Fun", color: "#b85cff" },
  shopping: { label: "Shopping", color: "#ffb3c7" },
  other: { label: "Other", color: "#ffe08a" },
};

const donutR = 54;
const donutC = 2 * Math.PI * donutR;

function shortTime(iso: string): string {
  const diff = Date.now() - parseUtc(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "yesterday";
  return `${d}d`;
}

export default function HomeDashboard() {
  const [flipped, setFlipped] = useState(false);
  const [cardHover, setCardHover] = useState({ x: 0, y: 0, on: false });
  const [active, setActive] = useState("Home");
  const [friends, setFriends] = useState<Friend[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [splits, setSplits] = useState<Split[]>([]);
  const [bunq, setBunq] = useState<BunqStatus | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [goal, setGoalState] = useState<GoalStatus | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [forYouOpen, setForYouOpen] = useState(false);
  const [geoPos, setGeoPos] = useState<{ lat: number; lon: number } | null>(
    null,
  );
  const [geoState, setGeoState] = useState<
    "idle" | "asking" | "ok" | "denied"
  >("idle");
  const [dismissedSugs, setDismissedSugs] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      return new Set(
        JSON.parse(localStorage.getItem("splitq_dismissed_sugs") || "[]"),
      );
    } catch {
      return new Set();
    }
  });
  const me = getUser();

  const refresh = async () => {
    try {
      const [f, d, s] = await Promise.all([
        listFriends(),
        listDebts("open"),
        listSplits("all"),
      ]);
      setFriends(f);
      setDebts(d);
      setSplits(s);
    } catch {
      // silent
    }
    try {
      setBunq(await bunqStatus());
    } catch {
      setBunq(null);
    }
    try {
      setNotifications(await listNotifications());
    } catch {
      setNotifications([]);
    }
    try {
      setGoalState(await getGoalStatus());
    } catch {
      setGoalState(null);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications((ns) =>
        ns.map((n) =>
          n.id === id ? { ...n, read_at: new Date().toISOString() } : n,
        ),
      );
    } catch {
      // silent
    }
  };

  const handleDismiss = async (id: string) => {
    setNotifications((ns) => ns.filter((n) => n.id !== id));
    try {
      await dismissNotification(id);
    } catch {
      // silent — UI already updated; refresh on next load
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setNotifications((ns) => ns.map((n) => ({ ...n, read_at: n.read_at || now })));
    } catch {
      // silent
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const realPeople = useMemo(() => {
    return friends.map((f) => {
      const fDebts = debts.filter((d) => d.debtor_friend_id === f.id);
      const owes = fDebts.reduce((s, d) => s + d.amount, 0);
      const oldest = fDebts.reduce<Debt | null>(
        (a, b) =>
          !a || parseUtc(b.created_at) < parseUtc(a.created_at) ? b : a,
        null,
      );
      const ageDays = oldest
        ? Math.floor(
            (Date.now() - parseUtc(oldest.created_at).getTime()) /
              (1000 * 60 * 60 * 24),
          )
        : 0;
      return {
        id: f.id,
        name: f.name,
        avatar: initials(f.name),
        color: colorFor(f.id),
        owes,
        sub: oldest
          ? ageDays >= 3
            ? `${relativeTime(oldest.created_at)} · overdue`
            : relativeTime(oldest.created_at)
          : f.linked_user_id
            ? "on splitq"
            : "no open debts",
      };
    });
  }, [friends, debts]);

  const totalOwed = realPeople.reduce((s, p) => s + p.owes, 0);
  const overdueCount = realPeople.filter((p) =>
    p.sub.includes("overdue"),
  ).length;

  // —— real money flow from splits ——
  const meId = me?.id;
  const weeks = useMemo(() => {
    const now = new Date();
    const buckets: { w: string; received: number; sent: number; ts: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      buckets.push({ w: weekLabel(d), received: 0, sent: 0, ts: d.getTime() });
    }
    if (!meId) return buckets;
    for (const s of splits) {
      for (const d of s.debts) {
        if (d.status !== "paid") continue;
        const when = parseUtc(s.created_at).getTime();
        const idx = buckets.findIndex(
          (b, i) =>
            when >= b.ts - 3.5 * 86400000 &&
            (i === buckets.length - 1 || when < buckets[i + 1].ts - 3.5 * 86400000),
        );
        if (idx < 0) continue;
        const isSend = s.kind === "send";
        if (s.creator_id === meId) {
          if (isSend) buckets[idx].sent += d.amount;
          else buckets[idx].received += d.amount;
        } else if (d.debtor_user_id === meId) {
          if (isSend) buckets[idx].received += d.amount;
          else buckets[idx].sent += d.amount;
        }
      }
    }
    return buckets;
  }, [splits, meId]);

  const totalIn = weeks.reduce((a, b) => a + b.received, 0);
  const totalOut = weeks.reduce((a, b) => a + b.sent, 0);

  // —— real activity feed ——
  type Act = { who: string; action: string; amt: number; time: string; for: string; iso: string };
  const activity = useMemo<Act[]>(() => {
    if (!meId) return [];
    const out: Act[] = [];
    for (const s of splits) {
      for (const d of s.debts) {
        const isSend = s.kind === "send";
        const iCreated = s.creator_id === meId;
        const iAmDebtor = d.debtor_user_id === meId;
        if (!iCreated && !iAmDebtor) continue;
        const other = iCreated ? d.debtor_name : s.creator_name;
        let who = "", action = "", amt = 0;
        if (iCreated && isSend) { who = "You"; action = `sent to ${other}`; amt = -d.amount; }
        else if (iCreated && !isSend) {
          if (d.status === "paid") { who = other; action = "paid you"; amt = d.amount; }
          else { who = "You"; action = `requested from ${other}`; amt = -d.amount; }
        } else if (iAmDebtor && isSend) { who = other; action = "sent you"; amt = d.amount; }
        else if (iAmDebtor && !isSend) {
          if (d.status === "paid") { who = "You"; action = `paid ${other}`; amt = -d.amount; }
          else { who = other; action = "requested from you"; amt = -d.amount; }
        }
        out.push({
          who, action, amt,
          time: shortTime(s.created_at),
          for: s.title,
          iso: s.created_at,
        });
      }
    }
    out.sort((a, b) => parseUtc(b.iso).getTime() - parseUtc(a.iso).getTime());
    return out.slice(0, 8);
  }, [splits, meId]);

  const onCardMove = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    setCardHover({ x, y, on: true });
  };
  const onCardLeave = () => setCardHover({ x: 0, y: 0, on: false });

  // —— net this month & you-owe ——
  const { netMonth, youOwe, settledMonth, netAll } = useMemo(() => {
    let netMonth = 0, youOwe = 0, settledMonth = 0, netAll = 0;
    if (!meId) return { netMonth: 0, youOwe: 0, settledMonth: 0, netAll: 0 };
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    for (const s of splits) {
      const ts = parseUtc(s.created_at).getTime();
      for (const d of s.debts) {
        const isSend = s.kind === "send";
        const iCreated = s.creator_id === meId;
        const iAmDebtor = d.debtor_user_id === meId;
        if (d.status === "paid") {
          let delta = 0;
          if (iCreated) delta = isSend ? -d.amount : d.amount;
          else if (iAmDebtor) delta = isSend ? d.amount : -d.amount;
          netAll += delta;
          if (ts >= monthStart) {
            netMonth += delta;
            settledMonth += Math.abs(delta);
          }
        } else if (d.status === "open") {
          if (iAmDebtor && !isSend) youOwe += d.amount;
        }
      }
    }
    return { netMonth, youOwe, settledMonth, netAll };
  }, [splits, meId]);

  const cardBalance =
    bunq?.connected && bunq.balance != null && bunq.balance > 0
      ? bunq.balance + netAll
      : 500 + netAll;

  // —— who owes me / who I owe ——
  const ledgers = useMemo(() => {
    const owedToMe = new Map<
      string,
      { id: string; name: string; total: number; count: number }
    >();
    const iOwe = new Map<
      string,
      { id: string; name: string; total: number; count: number }
    >();
    if (!meId) return { owedToMe: [], iOwe: [] };
    for (const s of splits) {
      if (s.kind === "send") continue;
      for (const d of s.debts) {
        if (d.status !== "open") continue;
        if (s.creator_id === meId) {
          const key = d.debtor_friend_id;
          const cur = owedToMe.get(key) || {
            id: key,
            name: d.debtor_name,
            total: 0,
            count: 0,
          };
          cur.total += d.amount;
          cur.count += 1;
          owedToMe.set(key, cur);
        } else if (d.debtor_user_id === meId) {
          const key = s.creator_id;
          const cur = iOwe.get(key) || {
            id: key,
            name: s.creator_name,
            total: 0,
            count: 0,
          };
          cur.total += d.amount;
          cur.count += 1;
          iOwe.set(key, cur);
        }
      }
    }
    return {
      owedToMe: [...owedToMe.values()].sort((a, b) => b.total - a.total),
      iOwe: [...iOwe.values()].sort((a, b) => b.total - a.total),
    };
  }, [splits, meId]);

  // —— "For you" suggestions: cadence + proximity ——
  type Suggestion = {
    id: string;
    kind: "cadence" | "proximity";
    title: string;
    body: string;
    score: number;
    when?: string;
  };
  const overBudget = notifications.some((n) => n.kind === "goal_over");
  const suggestions = useMemo<Suggestion[]>(() => {
    if (overBudget) return [];
    if (!meId || splits.length === 0) return [];
    const now = Date.now();
    const D = 86400000;

    // index splits per friend (where I'm involved with them, any split kind)
    type Hit = {
      ts: number;
      location: string | null;
      lat: number | null;
      lon: number | null;
      friendId: string;
      friendName: string;
    };
    const perFriend = new Map<string, Hit[]>();
    for (const s of splits) {
      const ts = parseUtc(s.created_at).getTime();
      const iAmCreator = s.creator_id === meId;
      for (const d of s.debts) {
        const iAmDebtor = d.debtor_user_id === meId;
        if (!iAmCreator && !iAmDebtor) continue;
        const fid = iAmCreator ? d.debtor_friend_id : `creator:${s.creator_id}`;
        const fname = iAmCreator ? d.debtor_name : s.creator_name;
        const arr = perFriend.get(fid) || [];
        arr.push({
          ts,
          location: s.location,
          lat: s.lat,
          lon: s.lon,
          friendId: fid,
          friendName: fname,
        });
        perFriend.set(fid, arr);
      }
    }

    const out: Suggestion[] = [];

    // CADENCE: ≥3 splits with friend in last 30d AND no split in last 21d
    for (const [fid, hits] of perFriend) {
      hits.sort((a, b) => b.ts - a.ts);
      const last30 = hits.filter((h) => now - h.ts <= 30 * D).length;
      const lastTs = hits[0]?.ts || 0;
      const daysSince = (now - lastTs) / D;
      if (last30 >= 3 && daysSince >= 21) {
        const topSpot = hits
          .filter((h) => h.location)
          .reduce<Record<string, number>>((acc, h) => {
            const k = h.location as string;
            acc[k] = (acc[k] || 0) + 1;
            return acc;
          }, {});
        const spot =
          Object.entries(topSpot).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
        const name = hits[0].friendName;
        out.push({
          id: `cadence:${fid}`,
          kind: "cadence",
          title: `Time to hang out with ${name}`,
          body:
            `It's been ${Math.round(daysSince)} days since you last saw ${name}` +
            (spot ? `. You usually meet at ${spot}.` : "."),
          score: 100 + Math.round(daysSince),
          when: `${Math.round(daysSince)}d ago`,
        });
      }
    }

    // PROXIMITY: within ~500m of any past hangout in the last 90 days
    if (geoPos) {
      const haversine = (
        a: { lat: number; lon: number },
        b: { lat: number; lon: number },
      ) => {
        const R = 6371000;
        const toRad = (x: number) => (x * Math.PI) / 180;
        const dLat = toRad(b.lat - a.lat);
        const dLon = toRad(b.lon - a.lon);
        const s =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(a.lat)) *
            Math.cos(toRad(b.lat)) *
            Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(s));
      };
      // group locations by name
      const placeMap = new Map<
        string,
        { lat: number; lon: number; people: Map<string, string>; ts: number }
      >();
      for (const [, hits] of perFriend) {
        for (const h of hits) {
          if (h.lat == null || h.lon == null || !h.location) continue;
          if (now - h.ts > 90 * D) continue;
          const key = h.location;
          const cur = placeMap.get(key) || {
            lat: h.lat,
            lon: h.lon,
            people: new Map(),
            ts: 0,
          };
          cur.people.set(h.friendId, h.friendName);
          cur.ts = Math.max(cur.ts, h.ts);
          placeMap.set(key, cur);
        }
      }
      for (const [name, p] of placeMap) {
        const dist = haversine(geoPos, { lat: p.lat, lon: p.lon });
        if (dist > 500) continue;
        const peopleArr = [...p.people.values()];
        const peopleStr =
          peopleArr.length === 1
            ? peopleArr[0]
            : peopleArr.length === 2
              ? `${peopleArr[0]} & ${peopleArr[1]}`
              : `${peopleArr[0]}, ${peopleArr[1]} +${peopleArr.length - 2}`;
        const ageD = Math.max(
          1,
          Math.round((now - p.ts) / D),
        );
        out.push({
          id: `proximity:${name}`,
          kind: "proximity",
          title: `You're near ${name}`,
          body: `Last time here you split with ${peopleStr}. Want to hang out?`,
          score: 1000 - Math.round(dist),
          when: ageD >= 7 ? `${Math.round(ageD / 7)}w ago` : `${ageD}d ago`,
        });
      }
    }

    let result = out
      .filter((s) => !dismissedSugs.has(s.id))
      .sort((a, b) => b.score - a.score);

    // —— mock fallback so the popover has content while you build history ——
    if (result.length === 0) {
      const friendNames =
        friends.length > 0
          ? friends.slice(0, 3).map((f) => f.name)
          : ["Sam", "Jess", "Alex"];
      const mocks: Suggestion[] = [
        {
          id: "mock:cadence:1",
          kind: "cadence",
          title: `Time to hang out with ${friendNames[0]}`,
          body: `It's been 24 days since you last saw ${friendNames[0]}. You usually meet at Café de Klos.`,
          score: 120,
          when: "3w ago",
        },
        {
          id: "mock:cadence:2",
          kind: "cadence",
          title: `${friendNames[1] || "Jess"} hasn't seen you in a while`,
          body: `Three weeks since your last split with ${friendNames[1] || "Jess"} — coffee at Toki?`,
          score: 110,
          when: "10d ago",
        },
        {
          id: "mock:proximity:1",
          kind: "proximity",
          title: "You're near Vondelpark",
          body: `Last time here you split with ${friendNames[0]} & ${friendNames[1] || "Jess"}. Want to hang out?`,
          score: 900,
          when: "1w ago",
        },
        {
          id: "mock:proximity:2",
          kind: "proximity",
          title: "You're near Café de Klos",
          body: `${friendNames[2] || "Alex"} was your usual companion here. Pop by?`,
          score: 850,
          when: "3d ago",
        },
      ];
      result = mocks.filter((s) => !dismissedSugs.has(s.id));
    }

    return result;
  }, [splits, meId, geoPos, dismissedSugs, friends, overBudget]);

  const requestGeo = () => {
    if (geoState === "ok" || geoState === "asking") return;
    if (!navigator.geolocation) {
      setGeoState("denied");
      return;
    }
    setGeoState("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoPos({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setGeoState("ok");
      },
      () => setGeoState("denied"),
      { timeout: 8000, maximumAge: 60000 },
    );
  };

  const dismissSuggestion = (id: string) => {
    setDismissedSugs((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(
          "splitq_dismissed_sugs",
          JSON.stringify([...next]),
        );
      } catch {
        // silent
      }
      return next;
    });
  };

  // —— real categories from splits ——
  const categories = useMemo(() => {
    if (!meId) return [] as { name: string; amount: number; pct: number; color: string }[];
    const totals = new Map<string, number>();
    for (const s of splits) {
      const iCreated = s.creator_id === meId;
      let myShare = 0;
      for (const d of s.debts) {
        if (iCreated) myShare += d.amount;
        else if (d.debtor_user_id === meId) myShare += d.amount;
      }
      if (myShare <= 0) continue;
      const key = (s.category || "other").toLowerCase();
      totals.set(key, (totals.get(key) || 0) + myShare);
    }
    const total = [...totals.values()].reduce((a, b) => a + b, 0) || 1;
    return [...totals.entries()]
      .map(([key, amount]) => ({
        name: CATEGORY_META[key]?.label || key,
        amount,
        pct: Math.round((amount / total) * 100),
        color: CATEGORY_META[key]?.color || "#999",
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [splits, meId]);
  const categoriesTotal = categories.reduce((a, b) => a + b.amount, 0);

  // —— real hangouts from splits with lat/lon ——
  const realHangouts = useMemo(() => {
    if (!meId) return [];
    return splits
      .filter((s) => s.lat != null && s.lon != null)
      .slice(0, 30)
      .map((s) => {
        const iCreated = s.creator_id === meId;
        const peopleNames = iCreated
          ? s.debts.map((d) => d.debtor_name)
          : [s.creator_name];
        const people = peopleNames.map((n) => ({
          name: n,
          color: colorFor(n),
        }));
        const cat = (s.category || "other").toLowerCase();
        return {
          name: s.location || s.title,
          lat: s.lat as number,
          lng: s.lon as number,
          tag: `${s.title} · €${s.total_amount.toFixed(0)}`,
          color: CATEGORY_META[cat]?.color || "#ffe08a",
          people,
        };
      });
  }, [splits, meId]);

  // —— 30-day cumulative position sparkline ——
  const position30 = useMemo(() => {
    const days = 30;
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const out: { ts: number; v: number }[] = [];
    if (!meId) {
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        out.push({ ts: d.getTime(), v: 0 });
      }
      return out;
    }
    const events: { t: number; delta: number }[] = [];
    for (const s of splits) {
      const isSend = s.kind === "send";
      const iCreated = s.creator_id === meId;
      for (const d of s.debts) {
        if (d.status !== "paid") continue;
        const iAmDebtor = d.debtor_user_id === meId;
        let delta = 0;
        if (iCreated) delta = isSend ? -d.amount : d.amount;
        else if (iAmDebtor) delta = isSend ? d.amount : -d.amount;
        else continue;
        events.push({ t: parseUtc(s.created_at).getTime(), delta });
      }
    }
    events.sort((a, b) => a.t - b.t);
    const startWindow = today.getTime() - days * 86400000;
    let baseline = 0;
    for (const e of events) if (e.t < startWindow) baseline += e.delta;
    let cum = baseline;
    let idx = 0;
    while (idx < events.length && events[idx].t < startWindow) idx++;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dayEnd = d.getTime();
      while (idx < events.length && events[idx].t <= dayEnd) {
        cum += events[idx].delta;
        idx++;
      }
      out.push({ ts: dayEnd, v: cum });
    }
    return out;
  }, [splits, meId]);

  const sparkPath = useMemo(() => {
    const W = 300;
    const H = 72;
    const vals = position30.map((p) => p.v);
    const min = Math.min(0, ...vals);
    const max = Math.max(0, ...vals);
    const range = max - min || 1;
    const pts = position30.map((p, i) => {
      const x = (i / (position30.length - 1)) * W;
      const y = H - 6 - ((p.v - min) / range) * (H - 12);
      return [x, y];
    });
    const line = pts.map(([x, y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(" ");
    const area = line + ` L${W},${H} L0,${H} Z`;
    const last = pts[pts.length - 1];
    return { line, area, last };
  }, [position30]);

  // flow chart paths
  const W = 520;
  const H = 150;
  const max = Math.max(1, ...weeks.map((w) => Math.max(w.received, w.sent)));
  const step = W / (weeks.length - 1);
  const pt = (v: number, i: number) => [i * step, H - (v / max) * (H - 20) - 10];
  const recvPath = weeks.map((w, i) => pt(w.received, i));
  const sentPath = weeks.map((w, i) => pt(w.sent, i));
  const toPath = (pts: number[][]) => pts.map(([x, y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(" ");
  const toArea = (pts: number[][]) => toPath(pts) + ` L${W},${H} L0,${H} Z`;

  return (
    <div
      className="lumen"
      style={{
        minHeight: "100vh",
        background: "#000",
        padding: "28px 32px 48px",
      }}
    >
      {/* HEADER */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 20,
          marginBottom: 32,
          maxWidth: 1240,
          margin: "0 auto 32px",
        }}
      >
        <SplitqLogo size={17} />
        <nav style={{ display: "flex", gap: 4, marginLeft: 24 }}>
          {["Home", "Activity", "Splits", "Cards"].map((t) => (
            <button
              key={t}
              onClick={() => setActive(t)}
              className="btn"
              style={{
                background: active === t ? "rgba(255,255,255,0.08)" : "transparent",
                color: active === t ? "var(--fg)" : "var(--fg-dim)",
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <div style={{ flex: 1 }} />
        <HeaderSearch onAdded={refresh} />
        <div style={{ position: "relative" }}>
          <button
            className="btn"
            onClick={() => setNotifOpen((v) => !v)}
            style={{
              position: "relative",
              background: notifOpen ? "rgba(255,255,255,0.08)" : undefined,
            }}
            aria-label="Notifications"
            aria-expanded={notifOpen}
          >
            Notifications
            {notifications.filter((n) => !n.read_at).length > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: -4,
                  right: -4,
                  minWidth: 16,
                  height: 16,
                  padding: "0 5px",
                  borderRadius: 999,
                  background: "var(--warn)",
                  color: "#fff",
                  fontSize: 10,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {notifications.filter((n) => !n.read_at).length}
              </span>
            )}
          </button>
          {notifOpen && (
            <>
              <div
                onClick={() => setNotifOpen(false)}
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 40,
                  background: "transparent",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 8px)",
                  right: 0,
                  width: 380,
                  maxHeight: "70vh",
                  overflowY: "auto",
                  background: "#0c0c0c",
                  border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 16,
                  padding: 14,
                  boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
                  zIndex: 50,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>
                      Notifications
                    </div>
                    <div className="eyebrow" style={{ marginTop: 2 }}>
                      auto‑sent at 10m · 1d · 3d · 7d · 14d · 21d
                    </div>
                  </div>
                  {notifications.some((n) => !n.read_at) && (
                    <button
                      onClick={handleMarkAllRead}
                      className="btn"
                      style={{ fontSize: 11, padding: "4px 8px" }}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--fg-mute)",
                      padding: "16px 4px",
                    }}
                  >
                    No notifications yet. Auto‑reminders will land here.
                  </div>
                ) : (
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 6 }}
                  >
                    {notifications.map((n) => {
                      const created = new Date(
                        n.created_at.endsWith("Z")
                          ? n.created_at
                          : n.created_at + "Z",
                      );
                      const since = Math.max(
                        1,
                        Math.floor((Date.now() - created.getTime()) / 1000),
                      );
                      const sinceLabel =
                        since < 3600
                          ? `${Math.max(1, Math.round(since / 60))}m ago`
                          : since < 86400
                            ? `${Math.round(since / 3600)}h ago`
                            : `${Math.round(since / 86400)}d ago`;
                      const level = n.nudge_level || 1;
                      const isGoalOver =
                        n.kind === "goal_over" ||
                        /over your social budget/i.test(n.title);
                      const isGoalWarn =
                        n.kind === "goal_warn" ||
                        /heads.?up on social spending/i.test(n.title);
                      const dotColor = isGoalOver
                        ? "#8b0a1f"
                        : isGoalWarn
                          ? "var(--warn)"
                          : level >= 5
                            ? "#ff5470"
                            : level >= 3
                              ? "var(--warn)"
                              : level >= 2
                                ? "#ff9a42"
                                : "#5fb8f5";
                      return (
                        <div
                          key={n.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 10,
                            padding: "8px 4px",
                            opacity: n.read_at ? 0.55 : 1,
                            borderBottom:
                              "1px solid rgba(255,255,255,0.04)",
                          }}
                        >
                          <div
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 999,
                              background: dotColor,
                              marginTop: 6,
                              flexShrink: 0,
                              boxShadow: n.read_at
                                ? "none"
                                : `0 0 0 3px ${dotColor}22`,
                            }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 500,
                                color: "var(--fg)",
                                lineHeight: 1.3,
                              }}
                            >
                              {n.title}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: "var(--fg-dim)",
                                marginTop: 2,
                                lineHeight: 1.4,
                              }}
                            >
                              {n.body}
                            </div>
                            <div
                              style={{
                                fontSize: 10,
                                color: "var(--fg-mute)",
                                marginTop: 4,
                              }}
                            >
                              {sinceLabel} · lvl {n.nudge_level}/6
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDismiss(n.id);
                            }}
                            aria-label="Dismiss"
                            title="Dismiss"
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "var(--fg-mute)",
                              cursor: "pointer",
                              fontSize: 14,
                              lineHeight: 1,
                              padding: 4,
                              alignSelf: "flex-start",
                              marginTop: 2,
                            }}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        <div style={{ position: "relative" }}>
          <button
            className="btn"
            onClick={() => {
              setForYouOpen((v) => !v);
              if (!forYouOpen) requestGeo();
            }}
            style={{
              position: "relative",
              background: forYouOpen ? "rgba(255,255,255,0.08)" : undefined,
            }}
            aria-label="For you"
            aria-expanded={forYouOpen}
          >
            For you
            {suggestions.length > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: -4,
                  right: -4,
                  minWidth: 16,
                  height: 16,
                  padding: "0 5px",
                  borderRadius: 999,
                  background: "#7fffb2",
                  color: "#0a0a0f",
                  fontSize: 10,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {suggestions.length}
              </span>
            )}
          </button>
          {forYouOpen && (
            <>
              <div
                onClick={() => setForYouOpen(false)}
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 40,
                  background: "transparent",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 8px)",
                  right: 0,
                  width: 380,
                  maxHeight: "70vh",
                  overflowY: "auto",
                  background: "#0c0c0c",
                  border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 16,
                  padding: 14,
                  boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
                  zIndex: 50,
                }}
              >
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>For you</div>
                  <div className="eyebrow" style={{ marginTop: 2 }}>
                    {geoState === "asking"
                      ? "checking your location…"
                      : geoState === "denied"
                        ? "location off — only cadence picks shown"
                        : geoState === "ok"
                          ? "location on · cadence + nearby"
                          : "ideas based on who you usually hang with"}
                  </div>
                </div>
                {suggestions.length === 0 ? (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--fg-mute)",
                      padding: "16px 4px",
                    }}
                  >
                    {overBudget
                      ? "You're over your social budget — hangout picks are paused until your spend resets."
                      : "Nothing for you right now. Splitq will surface ideas as you build a hangout history."}
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {suggestions.map((s) => {
                      const dot = s.kind === "proximity" ? "#5fb8f5" : "#7fffb2";
                      return (
                        <div
                          key={s.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 10,
                            padding: "8px 4px",
                            borderBottom:
                              "1px solid rgba(255,255,255,0.04)",
                          }}
                        >
                          <div
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 999,
                              background: dot,
                              marginTop: 6,
                              flexShrink: 0,
                              boxShadow: `0 0 0 3px ${dot}22`,
                            }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 500,
                                color: "var(--fg)",
                                lineHeight: 1.3,
                              }}
                            >
                              {s.title}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: "var(--fg-dim)",
                                marginTop: 2,
                                lineHeight: 1.4,
                              }}
                            >
                              {s.body}
                            </div>
                            <div
                              style={{
                                fontSize: 10,
                                color: "var(--fg-mute)",
                                marginTop: 4,
                              }}
                            >
                              {s.kind === "proximity" ? "nearby" : "long time no see"}
                              {s.when ? ` · ${s.when}` : ""}
                            </div>
                          </div>
                          <button
                            onClick={() => dismissSuggestion(s.id)}
                            aria-label="Dismiss"
                            title="Dismiss"
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "var(--fg-mute)",
                              cursor: "pointer",
                              fontSize: 14,
                              lineHeight: 1,
                              padding: 4,
                            }}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        <Link href="/chat" className="btn btn-primary" style={{ textDecoration: "none" }}>
          <IconSpark s={13} /> Chat
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          title="Settings"
          style={{
            width: 34,
            height: 34,
            borderRadius: 999,
            background: "#F6F3EB",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 12,
            fontWeight: 600,
            color: "#0a0a0f",
            textDecoration: "none",
          }}
        >
          {me?.display_name ? initials(me.display_name) : "?"}
        </Link>
      </header>

      <div
        style={{
          maxWidth: 1240,
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: "repeat(12, 1fr)",
          gap: 20,
        }}
      >
        {/* CONNECTED HERO */}
        <div
          style={{
            gridColumn: "1 / -1",
            background:
              "#0c0c0c",
            borderRadius: 28,
            padding: 32,
            display: "flex",
            gap: 32,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          {/* LEFT numbers */}
          <div style={{ flex: "1 1 320px" }}>
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              net this month
            </div>
            <div
              style={{
                fontSize: 48,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {netMonth >= 0 ? "+" : "−"}€{Math.abs(netMonth).toFixed(2)}
            </div>
            <div style={{ fontSize: 13, color: "var(--fg-dim)", marginTop: 4 }}>
              · {friends.length} {friends.length === 1 ? "friend" : "friends"}
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 24,
                marginTop: 22,
              }}
            >
              <div>
                <div className="eyebrow">owed to you</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "var(--accent-a)",
                    fontVariantNumeric: "tabular-nums",
                    marginTop: 4,
                  }}
                >
                  €{totalOwed.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="eyebrow">you owe</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "var(--warn)",
                    fontVariantNumeric: "tabular-nums",
                    marginTop: 4,
                  }}
                >
                  €{youOwe.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="eyebrow">settled this month</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    marginTop: 4,
                  }}
                >
                  €{settledMonth.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="eyebrow">in account</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    marginTop: 4,
                    color: "var(--fg)",
                  }}
                >
                  €{(
                    (bunq?.connected && bunq.balance != null && bunq.balance > 0
                      ? bunq.balance
                      : 500) + netAll
                  ).toFixed(2)}
                </div>
              </div>
              {goal && goal.budget != null && (
                <div style={{ minWidth: 160, flex: "1 1 200px" }}>
                  <div className="eyebrow">social budget · 30d</div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 6,
                      marginTop: 4,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 18,
                        fontWeight: 600,
                        fontVariantNumeric: "tabular-nums",
                        color:
                          goal.level === "over"
                            ? "#ff5470"
                            : goal.level === "warn"
                              ? "var(--warn)"
                              : "var(--fg)",
                      }}
                    >
                      €{goal.spent_30d.toFixed(2)}
                    </span>
                    <span style={{ fontSize: 11, color: "var(--fg-mute)" }}>
                      / €{goal.budget.toFixed(0)} ({Math.round(goal.pct * 100)}%)
                    </span>
                  </div>
                  <div
                    style={{
                      marginTop: 8,
                      height: 4,
                      borderRadius: 999,
                      background: "rgba(255,255,255,0.06)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.min(goal.pct * 100, 100)}%`,
                        height: "100%",
                        background:
                          goal.level === "over"
                            ? "#ff5470"
                            : goal.level === "warn"
                              ? "var(--warn)"
                              : "var(--fg)",
                        transition: "width 0.3s",
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* MIDDLE sparkline */}
          <div style={{ flex: "1 1 280px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                marginBottom: 10,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 500, color: "var(--fg)" }}>
                Your position · 30 days
              </div>
              <div style={{ fontSize: 12, color: "var(--fg-dim)" }}>
                {netMonth >= 0 ? "+" : "−"}€{Math.abs(netMonth).toFixed(2)} this month
              </div>
            </div>
            <svg viewBox="0 0 300 72" style={{ width: "100%", height: 72 }}>
              <defs>
                <linearGradient id="spark-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(244,244,246,0.35)" />
                  <stop offset="100%" stopColor="rgba(244,244,246,0)" />
                </linearGradient>
              </defs>
              <path d={sparkPath.area} fill="url(#spark-area)" />
              <path
                d={sparkPath.line}
                fill="none"
                stroke="#f4f4f6"
                strokeWidth="1.5"
              />
              <circle cx={sparkPath.last[0]} cy={sparkPath.last[1]} r="4" fill="#f4f4f6">
                <animate
                  attributeName="r"
                  values="3;6;3"
                  dur="2s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="1;0.4;1"
                  dur="2s"
                  repeatCount="indefinite"
                />
              </circle>
            </svg>

            <div
              style={{
                marginTop: 18,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginBottom: 4,
                }}
              >
                <div className="eyebrow">next to settle</div>
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--fg-mute)",
                  }}
                >
                  {overdueCount > 0
                    ? `${overdueCount} need${overdueCount === 1 ? "s" : ""} a nudge`
                    : "all caught up"}
                </div>
              </div>
              {realPeople.length === 0 && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--fg-mute)",
                    padding: "8px 0",
                  }}
                >
                  No friends yet. Add one below →
                </div>
              )}
              {realPeople.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  style={{ display: "flex", alignItems: "center", gap: 12 }}
                >
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 999,
                      background: `linear-gradient(135deg,${p.color},${p.color}cc)`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 10,
                      fontWeight: 600,
                      color: "#0a0a0f",
                      flexShrink: 0,
                    }}
                  >
                    {p.avatar}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, color: "var(--fg)", fontWeight: 500 }}>
                      {p.name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: p.sub?.includes("overdue") ? "var(--warn)" : "var(--fg-mute)",
                        marginTop: 1,
                      }}
                    >
                      {p.sub}
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      fontVariantNumeric: "tabular-nums",
                      color: "var(--fg)",
                    }}
                  >
                    €{Math.abs(p.owes).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT 3D card */}
          <div
            style={{
              width: 280,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 16,
            }}
          >
            <div
              onMouseMove={onCardMove}
              onMouseLeave={onCardLeave}
              style={{ perspective: 1200, cursor: "pointer" }}
            >
              <div
                onClick={() => setFlipped((f) => !f)}
                style={{
                  width: 176,
                  height: 290,
                  position: "relative",
                  transformStyle: "preserve-3d",
                  transition: "transform 0.7s cubic-bezier(0.2,0.7,0.3,1)",
                  transform: `rotate(14deg) rotateX(${cardHover.on ? -cardHover.y * 8 : 0}deg) rotateY(${(flipped ? 180 : 0) + (cardHover.on ? cardHover.x * 10 : 0)}deg)`,
                }}
              >
                {/* FRONT — bunq rainbow stripes */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: 16,
                    background:
                      "linear-gradient(180deg," +
                      "#2e9e5b 0%,#2e9e5b 8%," +
                      "#5fb84a 8%,#5fb84a 16%," +
                      "#8dc63f 16%,#8dc63f 24%," +
                      "#3dbca7 24%,#3dbca7 32%," +
                      "#2aa9d3 32%,#2aa9d3 40%," +
                      "#1f6fb5 40%,#1f6fb5 50%," +
                      "#1b3a7a 50%,#1b3a7a 58%," +
                      "#c23224 58%,#c23224 68%," +
                      "#e85a2f 68%,#e85a2f 80%," +
                      "#f3a73c 80%,#f3a73c 90%," +
                      "#f9d94a 90%,#f9d94a 100%)",
                    backfaceVisibility: "hidden",
                    padding: 16,
                    display: "flex",
                    flexDirection: "column",
                    color: "#fff",
                    boxShadow: "0 30px 60px rgba(0,0,0,0.4)",
                    overflow: "hidden",
                  }}
                >
                  {/* top row: chip + contactless */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: 10,
                      marginTop: 48,
                    }}
                  >
                    <div
                      style={{
                        width: 30,
                        height: 24,
                        borderRadius: 4,
                        background:
                          "linear-gradient(135deg,#d9d9de 0%,#9b9ba0 50%,#d9d9de 100%)",
                        boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.15)",
                        position: "relative",
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          inset: 4,
                          border: "1px solid rgba(0,0,0,0.25)",
                          borderRadius: 2,
                        }}
                      />
                    </div>
                    {/* contactless */}
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M8 7a7 7 0 010 10M12 4a10 10 0 010 16M16 1a13 13 0 010 22"
                        stroke="#fff"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div style={{ flex: 1 }} />

                  {/* bottom: bunq logo + mastercard */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-end",
                      justifyContent: "space-between",
                    }}
                  >
                    <div
                      style={{
                        color: "#fff",
                        fontWeight: 700,
                        fontSize: 22,
                        letterSpacing: "-0.03em",
                        lineHeight: 1,
                      }}
                    >
                      bunq
                      <div
                        style={{
                          fontSize: 9,
                          fontWeight: 500,
                          letterSpacing: "0.02em",
                          marginTop: 3,
                          opacity: 0.95,
                        }}
                      >
                        credit
                      </div>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 999,
                          background: "#eb001b",
                        }}
                      />
                      <div
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 999,
                          background: "#f79e1b",
                          marginLeft: -6,
                          mixBlendMode: "multiply",
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* BACK */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: 16,
                    background: "linear-gradient(180deg,#1a1a1d 0%,#0b0b0c 100%)",
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                    padding: 14,
                    display: "flex",
                    flexDirection: "column",
                    color: "#d4d4d8",
                    boxShadow: "0 30px 60px rgba(0,0,0,0.4)",
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      height: 34,
                      background: "#000",
                      marginTop: 10,
                    }}
                  />
                  <div
                    style={{
                      marginTop: 14,
                      background: "#e8e8ec",
                      color: "#0a0a0f",
                      padding: "6px 8px",
                      fontSize: 10,
                      fontStyle: "italic",
                    }}
                  >
                    Maya Rao <span style={{ float: "right" }}>CVC 428</span>
                  </div>
                  <div style={{ flex: 1 }} />
                  <div className="eyebrow" style={{ fontSize: 8 }}>
                    linked to
                  </div>
                  <div className="mono" style={{ fontSize: 10, marginTop: 2 }}>
                    {bunq?.iban || "— connect in settings —"}
                  </div>
                  <div
                    className="eyebrow"
                    style={{ fontSize: 8, marginTop: 10 }}
                  >
                    balance
                  </div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    €{cardBalance.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
            <button
              className="btn"
              style={{
                background: "transparent",
                color: "var(--fg-dim)",
                fontSize: 12,
              }}
            >
              Manage linked cards →
            </button>
          </div>
        </div>

        {/* FLOW CHART */}
        <div
          style={{
            gridColumn: "span 8",
            background: "#0c0c0c",
            borderRadius: 24,
            padding: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginBottom: 18,
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Money flow</div>
              <div className="eyebrow" style={{ marginTop: 4 }}>
                12 weeks · net {totalIn - totalOut >= 0 ? "+" : "−"}€
                {Math.abs(totalIn - totalOut).toFixed(2)}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                gap: 16,
                fontSize: 11,
                color: "var(--fg-dim)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 12, height: 2, background: "#f4f4f6" }} />
                received
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div
                  style={{ width: 12, height: 2, background: "rgba(255,138,101,0.8)" }}
                />
                sent
              </div>
            </div>
          </div>
          <svg viewBox={`0 0 ${W} ${H + 20}`} style={{ width: "100%", height: 170 }}>
            <defs>
              <linearGradient id="recv-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(244,244,246,0.28)" />
                <stop offset="100%" stopColor="rgba(244,244,246,0)" />
              </linearGradient>
              <linearGradient id="sent-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,138,101,0.22)" />
                <stop offset="100%" stopColor="rgba(255,138,101,0)" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((p) => (
              <line
                key={p}
                x1="0"
                y1={H * p}
                x2={W}
                y2={H * p}
                stroke="rgba(255,255,255,0.04)"
                strokeWidth="1"
              />
            ))}
            <path d={toArea(recvPath)} fill="url(#recv-area)" />
            <path d={toArea(sentPath)} fill="url(#sent-area)" />
            <path d={toPath(recvPath)} fill="none" stroke="#f4f4f6" strokeWidth="1.8" />
            <path d={toPath(sentPath)} fill="none" stroke="rgba(255,138,101,0.8)" strokeWidth="1.8" />
            <circle
              cx={recvPath[recvPath.length - 1][0]}
              cy={recvPath[recvPath.length - 1][1]}
              r="4"
              fill="#f4f4f6"
            >
              <animate attributeName="r" values="3;6;3" dur="2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0.4;1" dur="2s" repeatCount="indefinite" />
            </circle>
            <text x="8" y={H + 16} fill="rgba(244,244,246,0.4)" fontSize="10">
              Apr
            </text>
            <text x={W / 3} y={H + 16} fill="rgba(244,244,246,0.4)" fontSize="10">
              May
            </text>
            <text x={(2 * W) / 3} y={H + 16} fill="rgba(244,244,246,0.4)" fontSize="10">
              Jun
            </text>
            <text x={W - 26} y={H + 16} fill="var(--accent-a)" fontSize="10">
              now
            </text>
          </svg>
        </div>

        {/* CATEGORIES */}
        <div
          style={{
            gridColumn: "span 4",
            background: "#0c0c0c",
            borderRadius: 24,
            padding: 24,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 18 }}>
            Where splits go
          </div>
          {categories.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--fg-mute)", padding: "18px 0" }}>
              No categorised splits yet. Ask Splitq to create one — it will tag the category.
            </div>
          ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <svg width="140" height="140" viewBox="0 0 140 140">
              {categories.map((c, i) => {
                const len = (c.pct / 100) * donutC;
                const off =
                  -categories
                    .slice(0, i)
                    .reduce((a, b) => a + (b.pct / 100) * donutC, 0);
                return (
                  <circle
                    key={i}
                    cx="70"
                    cy="70"
                    r={donutR}
                    fill="none"
                    stroke={c.color}
                    strokeWidth="18"
                    strokeDasharray={`${len} ${donutC - len}`}
                    strokeDashoffset={off}
                    transform="rotate(-90 70 70)"
                  />
                );
              })}
              <text
                x="70"
                y="68"
                textAnchor="middle"
                fill="#f4f4f6"
                style={{ fontSize: 20, fontWeight: 600 }}
              >
                €{categoriesTotal.toFixed(0)}
              </text>
              <text
                x="70"
                y="84"
                textAnchor="middle"
                fill="rgba(244,244,246,0.45)"
                style={{ fontSize: 9, letterSpacing: "0.14em" }}
              >
                TOTAL
              </text>
            </svg>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
              {categories.map((c, i) => (
                <div
                  key={i}
                  style={{ display: "flex", alignItems: "center", gap: 8 }}
                >
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      background: c.color,
                    }}
                  />
                  <div style={{ flex: 1, fontSize: 12, color: "var(--fg-dim)" }}>
                    {c.name}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--fg)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    €{c.amount}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--fg-mute)",
                      width: 28,
                      textAlign: "right",
                    }}
                  >
                    {c.pct}%
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}
        </div>

        {/* REAL MAP */}
        <div
          style={{
            gridColumn: "1 / -1",
            background: "#0c0c0c",
            borderRadius: 24,
            padding: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginBottom: 14,
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Last hangouts</div>
              <div className="eyebrow" style={{ marginTop: 4 }}>
                where your splits happened
              </div>
            </div>
          </div>
          {realHangouts.length === 0 ? (
            <div
              style={{
                fontSize: 12,
                color: "var(--fg-mute)",
                padding: "40px 0",
                textAlign: "center",
              }}
            >
              No located splits yet. Splitq will tag a location next time you ask.
            </div>
          ) : (
            <HangoutMap pins={realHangouts} />
          )}
        </div>

        {/* PEOPLE */}
        <div
          style={{
            gridColumn: "span 6",
            background: "#0c0c0c",
            borderRadius: 24,
            padding: 24,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 16 }}>
            Top people
          </div>
          {realPeople.length === 0 ? (
            <div
              style={{
                fontSize: 13,
                color: "var(--fg-mute)",
                padding: "18px 0",
                textAlign: "center",
              }}
            >
              No friends yet — search for someone up top.
            </div>
          ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {realPeople.map((p, i) => {
              const absMax = Math.max(
                1,
                ...realPeople.map((x) => Math.abs(x.owes)),
              );
              const pct = Math.abs(p.owes) / absMax;
              return (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "7px 4px",
                  }}
                >
                  <div
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 999,
                      background: `linear-gradient(135deg,${p.color},${p.color}cc)`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 10,
                      fontWeight: 600,
                      color: "#0a0e0c",
                    }}
                  >
                    {p.avatar}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: "var(--fg)" }}>{p.name}</div>
                    <div
                      style={{
                        position: "relative",
                        height: 3,
                        marginTop: 5,
                        background: "rgba(255,255,255,0.03)",
                        borderRadius: 2,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: 0,
                          height: "100%",
                          left:
                            p.owes >= 0
                              ? "50%"
                              : `${50 - pct * 50}%`,
                          width: `${pct * 50}%`,
                          background:
                            p.owes >= 0
                              ? "var(--accent-a)"
                              : "var(--warn)",
                          borderRadius: 2,
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          left: "50%",
                          top: -1,
                          bottom: -1,
                          width: 1,
                          background: "rgba(255,255,255,0.08)",
                        }}
                      />
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      fontVariantNumeric: "tabular-nums",
                      color: p.owes >= 0 ? "var(--accent-a)" : "var(--warn)",
                    }}
                  >
                    {p.owes >= 0 ? "+" : ""}€{p.owes.toFixed(2)}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>

        {/* ACTIVITY */}
        <div
          style={{
            gridColumn: "span 6",
            background: "#0c0c0c",
            borderRadius: 24,
            padding: 24,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
            Activity
          </div>
          {activity.length === 0 && (
            <div style={{ fontSize: 12, color: "var(--fg-mute)", padding: "12px 0" }}>
              No activity yet.
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            {activity.map((a, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 2px",
                  borderBottom:
                    i < activity.length - 1
                      ? "1px solid rgba(255,255,255,0.04)"
                      : "none",
                }}
              >
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background:
                      a.amt >= 0 ? "var(--accent-a)" : "var(--warn)",
                    boxShadow:
                      a.amt >= 0 ? "0 0 6px rgba(244,244,246,0.4)" : "none",
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: "var(--fg)" }}>
                    <span style={{ fontWeight: 500 }}>{a.who}</span>
                    <span style={{ color: "var(--fg-dim)" }}> {a.action}</span>
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--fg-mute)",
                      marginTop: 2,
                    }}
                  >
                    {a.for}
                  </div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      fontVariantNumeric: "tabular-nums",
                      color: a.amt >= 0 ? "var(--accent-a)" : "var(--warn)",
                    }}
                  >
                    {a.amt >= 0 ? "+" : ""}€{Math.abs(a.amt).toFixed(2)}
                  </div>
                  <div
                    className="eyebrow"
                    style={{
                      fontSize: 9,
                      color: "var(--fg-mute)",
                      marginTop: 1,
                    }}
                  >
                    {a.time}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* LEDGERS — who owes me / who I owe */}
        <div
          style={{
            gridColumn: "1 / -1",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
          }}
        >
          {[
            {
              key: "owe-me" as const,
              label: "People who owe you",
              empty: "Nobody owes you right now.",
              rows: ledgers.owedToMe,
              tone: "#7fffb2",
            },
            {
              key: "i-owe" as const,
              label: "People you owe",
              empty: "You're all settled up.",
              rows: ledgers.iOwe,
              tone: "var(--warn)",
            },
          ].map((panel) => (
            <div
              key={panel.key}
              style={{
                background: "#0c0c0c",
                borderRadius: 24,
                padding: 24,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  marginBottom: 14,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 500 }}>
                  {panel.label}
                </div>
                <div style={{ fontSize: 11, color: "var(--fg-mute)" }}>
                  {panel.rows.length} {panel.rows.length === 1 ? "person" : "people"}
                </div>
              </div>
              {panel.rows.length === 0 ? (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--fg-mute)",
                    padding: "16px 0",
                  }}
                >
                  {panel.empty}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {panel.rows.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        borderRadius: 12,
                        background: "rgba(255,255,255,0.02)",
                        border: "1px solid rgba(255,255,255,0.04)",
                      }}
                    >
                      <div
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 999,
                          background: `linear-gradient(135deg,${colorFor(p.id)},${colorFor(p.id)}cc)`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10,
                          fontWeight: 600,
                          color: "#0a0a0f",
                          flexShrink: 0,
                        }}
                      >
                        {initials(p.name)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 500,
                            color: "var(--fg)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {p.name}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "var(--fg-dim)",
                            marginTop: 2,
                          }}
                        >
                          {p.count} open {p.count === 1 ? "split" : "splits"}
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          fontVariantNumeric: "tabular-nums",
                          color: panel.tone,
                        }}
                      >
                        €{p.total.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
