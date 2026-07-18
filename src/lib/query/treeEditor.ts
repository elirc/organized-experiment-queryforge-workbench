/*
 * What this file does:
 * Provides immutable helpers for editing nested filter groups in the React query builder.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts when users add, remove, or edit rules and groups.
 * What it calls:
 * Shared query types only.
 * One thing a junior engineer would likely get wrong:
 * Mutating nested arrays in place, which causes stale React state and extremely hard-to-debug UI behavior.
 */
import { FilterGroup, FilterRule, QueryDefinition, SortRule } from "@/types/queryBuilder";

function createId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultRule(): FilterRule {
  return {
    id: createId("rule"),
    kind: "rule",
    field: "status",
    operator: "equals",
    value: "pending"
  };
}

export function createDefaultGroup(): FilterGroup {
  return {
    id: createId("group"),
    kind: "group",
    operator: "AND",
    children: [createDefaultRule()]
  };
}

export function createDefaultDefinition(): QueryDefinition {
  return {
    datasetKey: "orders",
    root: {
      id: "group_root",
      kind: "group",
      operator: "AND",
      children: [createDefaultRule()]
    },
    sort: [{ field: "createdAt", direction: "desc" }],
    pagination: { page: 1, pageSize: 25 }
  };
}

function updateGroup(group: FilterGroup, targetId: string, updater: (group: FilterGroup) => FilterGroup): FilterGroup {
  if (group.id === targetId) {
    return updater(group);
  }

  // ⚠️ SENIOR NOTE: Immutable recursion is noisy, but mutating nested state in place
  // here would cause stale renders and make the builder feel randomly broken.
  return {
    ...group,
    children: group.children.map((child) =>
      child.kind === "group" ? updateGroup(child, targetId, updater) : child
    )
  };
}

export function addRuleToGroup(root: FilterGroup, groupId: string) {
  return updateGroup(root, groupId, (group) => ({
    ...group,
    children: [...group.children, createDefaultRule()]
  }));
}

export function addGroupToGroup(root: FilterGroup, groupId: string) {
  return updateGroup(root, groupId, (group) => ({
    ...group,
    children: [...group.children, createDefaultGroup()]
  }));
}

export function updateGroupOperator(root: FilterGroup, groupId: string, operator: FilterGroup["operator"]) {
  return updateGroup(root, groupId, (group) => ({
    ...group,
    operator
  }));
}

export function updateRuleInTree(
  group: FilterGroup,
  ruleId: string,
  updater: (rule: FilterRule) => FilterRule
): FilterGroup {
  return {
    ...group,
    children: group.children.map((child) => {
      if (child.kind === "group") {
        return updateRuleInTree(child, ruleId, updater);
      }

      return child.id === ruleId ? updater(child) : child;
    })
  };
}

export function removeNode(group: FilterGroup, nodeId: string): FilterGroup {
  const nextChildren = group.children
    .filter((child) => child.id !== nodeId)
    .map((child) => (child.kind === "group" ? removeNode(child, nodeId) : child));

  return {
    ...group,
    children: nextChildren.length > 0 ? nextChildren : [createDefaultRule()]
  };
}

export function setSortRule(sort: SortRule[], nextSort: SortRule) {
  return [nextSort];
}
