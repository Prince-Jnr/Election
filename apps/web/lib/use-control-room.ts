"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiPrefix } from "@ewn/contracts";
import { adminFetch } from "@/lib/admin-api";
import { API_BASE } from "@/lib/api";
import type { PuOperationalStatus, PuStatusPoint } from "@/components/map/nigeria-map";

export interface ControlRoomKpis {
  pusWithAgent: number;
  checkedIn: number;
  resultsReceived: number;
  openIncidents: number;
  activePanicAlerts: number;
}

export interface LiveFeedItem {
  id: string;
  kind: "CHECK_IN" | "CHECKPOINT" | "RESULT" | "INCIDENT" | "MESSAGE";
  agentId: string | null;
  agentName: string;
  pollingUnitCode: string | null;
  summary: string;
  isUrgent: boolean;
  at: string;
}

export interface AgentDirectoryRow {
  id: string;
  userId: string | null;
  agentCode: string;
  fullName: string;
  phoneMasked: string;
  phone?: string;
  status: "INVITED" | "ACTIVE" | "DISABLED";
  lastCheckInAt: string | null;
  lastHeartbeatAt: string | null;
  currentAssignmentId?: string | null;
  notes?: string | null;
  createdAt?: string;
  assignments?: Array<{
    id: string;
    electionId: string;
    pollingUnitId: string;
    contestId: string | null;
    status: string;
    pollingUnitCode?: string;
    pollingUnitName?: string;
    electionName?: string;
  }>;
}

export interface ControlRoomOverview {
  electionId: string | null;
  kpis: ControlRoomKpis;
  puStatuses: PuStatusPoint[];
  liveFeed: LiveFeedItem[];
  agents: AgentDirectoryRow[];
}

export interface InboxMessage {
  id: string;
  agentId: string;
  electionId: string | null;
  pollingUnitId: string | null;
  direction: "INBOUND" | "OUTBOUND";
  channel: string;
  quickStatus: string | null;
  body: string;
  isUrgent: boolean;
  acknowledgedAt: string | null;
  createdAt: string;
  agentName: string | null;
  agentCode: string | null;
  pollingUnitCode: string | null;
  pollingUnitName: string | null;
}

export type { PuOperationalStatus, PuStatusPoint };

export function useControlRoom(electionId?: string, pollMs = 12_000) {
  const [overview, setOverview] = useState<ControlRoomOverview | null>(null);
  const [inbox, setInbox] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [transport, setTransport] = useState<"realtime" | "polling">("polling");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const query = electionId ? `?electionId=${encodeURIComponent(electionId)}` : "";
    const [ov, msgs] = await Promise.all([
      adminFetch<ControlRoomOverview>(`/agents/control-room/overview${query}`),
      adminFetch<InboxMessage[]>("/agents/messages/inbox"),
    ]);
    if (ov) setOverview(ov);
    if (msgs) setInbox(msgs);
    setLoading(false);
  }, [electionId]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;

    const loadNow = () => {
      const query = electionId ? `?electionId=${encodeURIComponent(electionId)}` : "";
      void Promise.all([
        adminFetch<ControlRoomOverview>(`/agents/control-room/overview${query}`),
        adminFetch<InboxMessage[]>("/agents/messages/inbox"),
      ]).then(([ov, msgs]) => {
        if (closed) return;
        if (ov) setOverview(ov);
        if (msgs) setInbox(msgs);
        setLoading(false);
      });
    };

    const initId = setTimeout(loadNow, 0);
    const pollId = setInterval(loadNow, pollMs);

    try {
      const originBase = API_BASE
        ? API_BASE.replace(/^http/, "ws")
        : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
      ws = new WebSocket(`${originBase}${apiPrefix}/realtime`);
      ws.onopen = () => {
        if (closed) return;
        setTransport("realtime");
        ws?.send(JSON.stringify({ action: "subscribe", channel: "admin:control-room" }));
        ws?.send(JSON.stringify({ action: "subscribe", channel: "public:incidents" }));
      };
      ws.onmessage = () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          void refresh();
        }, 350);
      };
      ws.onerror = () => {
        if (!closed) setTransport("polling");
      };
      ws.onclose = () => {
        if (!closed) setTransport("polling");
      };
    } catch {
      queueMicrotask(() => {
        if (!closed) setTransport("polling");
      });
    }

    return () => {
      closed = true;
      clearTimeout(initId);
      clearInterval(pollId);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [electionId, pollMs, refresh]);

  return { overview, inbox, loading, transport, refresh };
}
