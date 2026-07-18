"use client";

/*
 * What this file does:
 * Owns the client-side orchestration for loading schema/configs/history and invoking save/execute/status APIs.
 * What calls it:
 * src/components/query-builder/QueryWorkbench.tsx.
 * What it calls:
 * src/hooks/useDemoSession.ts, React Query, and src/lib/query/treeEditor.ts helpers.
 * One thing a junior engineer would likely get wrong:
 * Putting all of these mutations directly inside a page component, which makes request flows impossible to trace or test.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { createDefaultDefinition } from "@/lib/query/treeEditor";
import { useDemoSession } from "@/hooks/useDemoSession";
import {
  OrdersDatasetSchema,
  QueryConfigRecord,
  QueryDefinition,
  QueryExecutionRecord,
  QueryExecutionResult,
  QueryVisibility
} from "@/types/queryBuilder";

interface DatasetSchemaResponse {
  schema: OrdersDatasetSchema;
}

interface QueryConfigsResponse {
  queryConfigs: QueryConfigRecord[];
}

interface QueryConfigResponse {
  queryConfig: QueryConfigRecord;
}

interface QueryExecutionsResponse {
  executions: QueryExecutionRecord[];
}

interface QueryExecutionResponse {
  result: QueryExecutionResult;
}

export function useQueryWorkbench() {
  const queryClient = useQueryClient();
  const { apiFetch, session, selectedUserId } = useDemoSession();
  const [selectedConfigId, setSelectedConfigId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("Working Query");
  const [draftDescription, setDraftDescription] = useState("Ad-hoc query for operations review.");
  const [draftVisibility, setDraftVisibility] = useState<QueryVisibility>("PRIVATE");
  const [definition, setDefinition] = useState<QueryDefinition>(createDefaultDefinition());
  const [lastResult, setLastResult] = useState<QueryExecutionResult | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const datasetSchemaQuery = useQuery({
    queryKey: ["dataset-schema", selectedUserId],
    queryFn: () => apiFetch<DatasetSchemaResponse>("/api/datasets/orders/schema")
  });

  const queryConfigsQuery = useQuery({
    queryKey: ["query-configs", selectedUserId],
    queryFn: () => apiFetch<QueryConfigsResponse>("/api/query-configs")
  });

  const executionsQuery = useQuery({
    queryKey: ["query-executions", selectedUserId],
    queryFn: () => apiFetch<QueryExecutionsResponse>("/api/query-executions")
  });

  useEffect(() => {
    setSelectedConfigId(null);
    setDefinition(createDefaultDefinition());
    setDraftName("Working Query");
    setDraftDescription("Ad-hoc query for operations review.");
    setDraftVisibility("PRIVATE");
    setLastResult(null);
    setLastError(null);
  }, [selectedUserId]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: draftName,
        description: draftDescription,
        visibility: draftVisibility,
        definition
      };

      if (selectedConfigId) {
        return apiFetch<QueryConfigResponse>(`/api/query-configs/${selectedConfigId}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
      }

      return apiFetch<QueryConfigResponse>("/api/query-configs", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    },
    onSuccess: async (response) => {
      setSelectedConfigId(response.queryConfig.id);
      setLastError(null);
      // ⚠️ SENIOR NOTE: Invalidation must match the resource that changed, or the UI
      // quietly shows stale saved queries and teaches the wrong mental model of server state.
      await queryClient.invalidateQueries({ queryKey: ["query-configs", selectedUserId] });
    },
    onError: (error) => {
      setLastError(error instanceof Error ? error.message : "Unable to save query.");
    }
  });

  const executeAdHocMutation = useMutation({
    mutationFn: () =>
      apiFetch<QueryExecutionResponse>("/api/query-executions", {
        method: "POST",
        body: JSON.stringify({ definition })
      }),
    onSuccess: async (response) => {
      setLastResult(response.result);
      setLastError(null);
      await queryClient.invalidateQueries({ queryKey: ["query-executions", selectedUserId] });
    },
    onError: (error) => {
      setLastError(error instanceof Error ? error.message : "Unable to execute query.");
    }
  });

  const executeSavedMutation = useMutation({
    mutationFn: (queryConfigId: string) =>
      apiFetch<QueryExecutionResponse>(`/api/query-configs/${queryConfigId}/execute`, {
        method: "POST"
      }),
    onSuccess: async (response) => {
      setLastResult(response.result);
      setLastError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["query-executions", selectedUserId] }),
        queryClient.invalidateQueries({ queryKey: ["query-configs", selectedUserId] })
      ]);
    },
    onError: (error) => {
      setLastError(error instanceof Error ? error.message : "Unable to execute saved query.");
    }
  });

  const transitionStatusMutation = useMutation({
    mutationFn: ({ queryConfigId, status }: { queryConfigId: string; status: QueryConfigRecord["status"] }) =>
      apiFetch<QueryConfigResponse>(`/api/query-configs/${queryConfigId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      }),
    onSuccess: async () => {
      setLastError(null);
      await queryClient.invalidateQueries({ queryKey: ["query-configs", selectedUserId] });
    },
    onError: (error) => {
      setLastError(error instanceof Error ? error.message : "Unable to change query status.");
    }
  });

  function loadConfig(config: QueryConfigRecord) {
    setSelectedConfigId(config.id);
    setDraftName(config.name);
    setDraftDescription(config.description);
    setDraftVisibility(config.visibility);
    setDefinition(config.definition);
    setLastError(null);
  }

  function resetDraft() {
    setSelectedConfigId(null);
    setDraftName("Working Query");
    setDraftDescription("Ad-hoc query for operations review.");
    setDraftVisibility("PRIVATE");
    setDefinition(createDefaultDefinition());
  }

  const selectedConfig =
    queryConfigsQuery.data?.queryConfigs.find((config) => config.id === selectedConfigId) ?? null;
  const canPersist =
    (session?.user.role === "ADMIN" || session?.user.role === "ANALYST") &&
    (!selectedConfig ||
      session?.user.role === "ADMIN" ||
      selectedConfig.ownerId === session?.user.id);
  const canExecute = session?.user.role === "ADMIN" || session?.user.role === "ANALYST";

  return {
    session,
    schema: datasetSchemaQuery.data?.schema ?? null,
    queryConfigs: queryConfigsQuery.data?.queryConfigs ?? [],
    executions: executionsQuery.data?.executions ?? [],
    selectedConfig,
    selectedConfigId,
    draftName,
    draftDescription,
    draftVisibility,
    definition,
    lastResult,
    lastError,
    canPersist,
    canExecute,
    isLoading:
      datasetSchemaQuery.isLoading || queryConfigsQuery.isLoading || executionsQuery.isLoading,
    isSaving: saveMutation.isPending,
    isExecuting: executeAdHocMutation.isPending || executeSavedMutation.isPending,
    setDraftName,
    setDraftDescription,
    setDraftVisibility,
    setDefinition,
    loadConfig,
    resetDraft,
    saveDraft: () => saveMutation.mutateAsync(),
    executeDraft: () => executeAdHocMutation.mutateAsync(),
    executeSaved: (queryConfigId: string) => executeSavedMutation.mutateAsync(queryConfigId),
    transitionStatus: (queryConfigId: string, status: QueryConfigRecord["status"]) =>
      transitionStatusMutation.mutateAsync({ queryConfigId, status })
  };
}
