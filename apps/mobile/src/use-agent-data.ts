import { useCallback, useEffect, useMemo, useState } from "react";
import { client } from "./api";
import { cacheReference, getCachedReference, kvGet, kvSet } from "./db";
import { getUser } from "./secure-store";

export interface AgentBallotOption {
  candidateId: string;
  candidateName: string;
  partyId: string | null;
  partyName: string | null;
  partyAbbreviation: string | null;
  partyColor: string | null;
}

export interface AgentAssignment {
  id: string;
  electionId: string;
  electionName: string;
  electionStatus: string;
  pollingUnitId: string;
  pollingUnit: { id: string; name: string; code: string; registeredVoters: number };
  contestId: string | null;
  contests: Array<{ id: string; name: string }>;
  ballotOptions: AgentBallotOption[];
}

export interface AgentProfile {
  agent: { id: string; userId: string; fullName: string; agentCode: string; status: string };
  assignments: AgentAssignment[];
  recentCheckins: Array<{ type: string; occurredAt: string }>;
  recentCheckpoints: Array<{ checkpointType: string; occurredAt: string }>;
}

const PROFILE_CACHE_KEY = "polling-unit-agent-profile";
const SELECTED_ASSIGNMENT_KEY = "polling-unit-agent-assignment";

export function useAgentData() {
  const [profile, setProfile] = useState<AgentProfile | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [cached, selected, currentUser] = await Promise.all([
      getCachedReference<AgentProfile>(PROFILE_CACHE_KEY),
      kvGet(SELECTED_ASSIGNMENT_KEY),
      getUser<{ id?: string }>(),
    ]);
    if (cached && currentUser?.id === cached.agent.userId) setProfile(cached);
    else setProfile(null);
    if (selected) setSelectedId(selected);

    try {
      const current = await client.get<AgentProfile>("/agents/me");
      setProfile(current);
      await cacheReference(PROFILE_CACHE_KEY, current);
      if (!current.assignments.some((a) => a.id === selected)) {
        const nextId = current.assignments[0]?.id ?? "";
        setSelectedId(nextId);
        if (nextId) await kvSet(SELECTED_ASSIGNMENT_KEY, nextId);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load().catch(() => setLoading(false));
  }, [load]);

  const assignment = useMemo(
    () => profile?.assignments.find((a) => a.id === selectedId) ?? profile?.assignments[0] ?? null,
    [profile, selectedId],
  );

  const selectAssignment = useCallback(async (id: string) => {
    setSelectedId(id);
    await kvSet(SELECTED_ASSIGNMENT_KEY, id);
  }, []);

  return { profile, assignment, assignments: profile?.assignments ?? [], loading, refresh: load, selectAssignment };
}
