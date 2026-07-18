"use client";

import { DatasetFieldDefinition, FilterGroup, FilterRule } from "@/types/queryBuilder";

interface FilterGroupEditorProps {
  group: FilterGroup;
  fields: DatasetFieldDefinition[];
  isRoot?: boolean;
  onAddRule: (groupId: string) => void;
  onAddGroup: (groupId: string) => void;
  onRemoveNode: (nodeId: string) => void;
  onChangeOperator: (groupId: string, operator: "AND" | "OR") => void;
  onChangeRule: (ruleId: string, updater: (rule: FilterRule) => FilterRule) => void;
}

function normalizeSingleValue(rawValue: string, field: DatasetFieldDefinition) {
  if (field.type === "number") {
    return Number(rawValue);
  }

  return rawValue;
}

export function FilterGroupEditor({
  group,
  fields,
  isRoot = false,
  onAddRule,
  onAddGroup,
  onRemoveNode,
  onChangeOperator,
  onChangeRule
}: FilterGroupEditorProps) {
  return (
    <div className="space-y-4 rounded-[28px] border border-ink/10 bg-white/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-ink/45">
            Filter Group
          </span>
          <select
            className="rounded-full border border-ink/10 bg-sand px-3 py-2 text-sm font-semibold text-ink"
            value={group.operator}
            onChange={(event) =>
              onChangeOperator(group.id, event.target.value as FilterGroup["operator"])
            }
          >
            <option value="AND">AND</option>
            <option value="OR">OR</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="rounded-full border border-ink/10 px-3 py-2 text-sm font-medium text-ink"
            onClick={() => onAddRule(group.id)}
            type="button"
          >
            Add Rule
          </button>
          <button
            className="rounded-full border border-ink/10 px-3 py-2 text-sm font-medium text-ink"
            onClick={() => onAddGroup(group.id)}
            type="button"
          >
            Add Group
          </button>
          {!isRoot ? (
            <button
              className="rounded-full border border-ember/20 px-3 py-2 text-sm font-medium text-ember"
              onClick={() => onRemoveNode(group.id)}
              type="button"
            >
              Remove Group
            </button>
          ) : null}
        </div>
      </div>

      <div className="space-y-3">
        {group.children.map((child) => {
          if (child.kind === "group") {
            return (
              <FilterGroupEditor
                key={child.id}
                group={child}
                fields={fields}
                onAddRule={onAddRule}
                onAddGroup={onAddGroup}
                onRemoveNode={onRemoveNode}
                onChangeOperator={onChangeOperator}
                onChangeRule={onChangeRule}
              />
            );
          }

          const field = fields.find((candidate) => candidate.key === child.field) ?? fields[0];
          const arrayValue =
            Array.isArray(child.value) && child.operator !== "between"
              ? child.value.join(", ")
              : "";
          const rangeValue =
            child.operator === "between" && Array.isArray(child.value)
              ? [String(child.value[0] ?? ""), String(child.value[1] ?? "")]
              : ["", ""];

          return (
            <div
              key={child.id}
              className="grid gap-3 rounded-3xl border border-ink/10 bg-mist/70 p-4 md:grid-cols-[1.4fr_1fr_1.5fr_auto]"
            >
              <select
                className="rounded-2xl border border-ink/10 bg-white px-3 py-3 text-sm text-ink"
                value={child.field}
                onChange={(event) => {
                  const nextField = fields.find((candidate) => candidate.key === event.target.value)!;

                  onChangeRule(child.id, (rule) => ({
                    ...rule,
                    field: nextField.key,
                    operator: nextField.operators[0],
                    value: nextField.type === "number" ? 0 : ""
                  }));
                }}
              >
                {fields.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>

              <select
                className="rounded-2xl border border-ink/10 bg-white px-3 py-3 text-sm text-ink"
                value={child.operator}
                onChange={(event) =>
                  onChangeRule(child.id, (rule) => ({
                    ...rule,
                    operator: event.target.value as FilterRule["operator"]
                  }))
                }
              >
                {field.operators.map((operator) => (
                  <option key={operator} value={operator}>
                    {operator}
                  </option>
                ))}
              </select>

              {child.operator === "between" ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    className="rounded-2xl border border-ink/10 bg-white px-3 py-3 text-sm text-ink"
                    value={rangeValue[0]}
                    onChange={(event) =>
                      onChangeRule(child.id, (rule) => ({
                        ...rule,
                        value: [
                          normalizeSingleValue(event.target.value, field),
                          normalizeSingleValue(rangeValue[1], field)
                        ] as [string | number, string | number]
                      }))
                    }
                  />
                  <input
                    className="rounded-2xl border border-ink/10 bg-white px-3 py-3 text-sm text-ink"
                    value={rangeValue[1]}
                    onChange={(event) =>
                      onChangeRule(child.id, (rule) => ({
                        ...rule,
                        value: [
                          normalizeSingleValue(rangeValue[0], field),
                          normalizeSingleValue(event.target.value, field)
                        ] as [string | number, string | number]
                      }))
                    }
                  />
                </div>
              ) : child.operator === "in" ? (
                <input
                  className="rounded-2xl border border-ink/10 bg-white px-3 py-3 text-sm text-ink"
                  value={arrayValue}
                  onChange={(event) =>
                    onChangeRule(child.id, (rule) => ({
                      ...rule,
                      value: event.target.value
                        .split(",")
                        .map((value) => value.trim())
                        .filter(Boolean)
                    }))
                  }
                />
              ) : (
                <input
                  className="rounded-2xl border border-ink/10 bg-white px-3 py-3 text-sm text-ink"
                  value={String(Array.isArray(child.value) ? "" : child.value ?? "")}
                  onChange={(event) =>
                    onChangeRule(child.id, (rule) => ({
                      ...rule,
                      value: normalizeSingleValue(event.target.value, field)
                    }))
                  }
                />
              )}

              <button
                className="rounded-2xl border border-ember/20 px-3 py-3 text-sm font-medium text-ember"
                onClick={() => onRemoveNode(child.id)}
                type="button"
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
