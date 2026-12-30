"use client";

import { PRIORITIES, priorityConfig } from "../priority";
import type { LabelInfo } from "@/features/labels/schema";
import { cn } from "@/lib/utils";
import { statusDotClass } from "@/features/projects/status-colors";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListFilter, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTaskFilters } from "../use-task-filters";
import { useProjectMilestones } from "@/features/milestones/context";
import { compareMilestones } from "@/features/milestones/progress";
import { useUpgrade } from "@/features/billing/components/upgrade";

const ANY = "any";

const DUE_LABELS: Record<string, string> = {
  overdue: "Overdue",
  week: "Due this week",
  none: "No due date",
};

const APPROVAL_LABELS: Record<string, string> = {
  pending: "Waiting on client",
  changes_requested: "Changes requested",
  approved: "Approved",
};

type FilterBarProps = {
  members: { id: string; name: string }[];
  currentUserId: string;
  /** The workspace's labels; the filter shows only when there are some. */
  labels?: LabelInfo[];
  /** Some task here has a client approval round (C3); the filter shows when so, or when it's set. */
  showApproval?: boolean;
};

/**
 * Filters for the project views. Everything lives in the URL
 * (?assignee=me&priority=high&due=week&q=…), so a filtered view can be
 * shared and survives a reload; switching board/list/table keeps it.
 */
export function TaskFilterBar({
  members,
  currentUserId,
  labels = [],
  showApproval = false,
}: FilterBarProps) {
  const { filters, active, setFilter, clear } = useTaskFilters();
  // The project's milestones (none outside a project page, or on Free).
  // Offered only on plans with milestones; a filter already set stays clearable.
  const milestonesOn = useUpgrade().canUse("milestones");
  const projectMilestones = useProjectMilestones();
  const milestones = milestonesOn ? [...projectMilestones].sort(compareMilestones) : [];
  // Local text so typing stays smooth; the URL follows shortly after. The
  // URL only overrides the box when it changed from elsewhere (a shared
  // link, Back, "Clear filters"), never with an older value we wrote
  // ourselves while the user kept typing.
  const [text, setText] = useState(filters.q);
  const [lastUrlQ, setLastUrlQ] = useState(filters.q);
  const [written, setWritten] = useState<string | null>(null);
  if (filters.q !== lastUrlQ) {
    setLastUrlQ(filters.q);
    // Our own write comes back once; after that, the same value from
    // elsewhere (e.g. a saved view) must still reach the box.
    if (filters.q === written) setWritten(null);
    else setText(filters.q);
  }
  useEffect(() => {
    const value = text.trim();
    if (value === filters.q) return;
    const t = setTimeout(() => {
      setWritten(value);
      setFilter("q", value || null);
    }, 200);
    return () => clearTimeout(t);
  }, [text, filters.q, setFilter]);

  const [open, setOpen] = useState(false);
  const selectCount = [
    filters.assignee,
    filters.priority,
    filters.due,
    filters.label,
    filters.approval,
    filters.milestone,
  ].filter(Boolean).length;

  const others = members
    .filter((m) => m.id !== currentUserId)
    .sort((a, b) => a.name.localeCompare(b.name));

  const resetAll = () => {
    setWritten("");
    setText("");
    clear();
  };

  return (
    <div
      role="search"
      aria-label="Filter tasks"
      className="flex flex-wrap items-center gap-2"
    >
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Filter tasks…"
          aria-label="Filter by text"
          className="h-8 w-40 bg-background/60 pl-8 text-xs focus-visible:bg-background sm:w-52"
        />
      </div>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={selectCount > 0 ? "secondary" : "outline"}
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs"
          >
            <ListFilter className="size-3.5" />
            <span>Filters</span>
            {selectCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/15 px-1 text-[11px] font-medium tabular-nums text-primary">
                {selectCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">Filters</span>
            {selectCount > 0 && (
              <button
                type="button"
                onClick={resetAll}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Reset
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Assignee
              </span>
              <Select
                value={filters.assignee ?? ANY}
                onValueChange={(v) => setFilter("assignee", v === ANY ? null : v)}
              >
                <SelectTrigger
                  size="sm"
                  className="h-8 w-full text-xs"
                  aria-label="Assignee"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Anyone</SelectItem>
                  <SelectItem value="me">Assigned to me</SelectItem>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {others.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Priority
              </span>
              <Select
                value={filters.priority ?? ANY}
                onValueChange={(v) => setFilter("priority", v === ANY ? null : v)}
              >
                <SelectTrigger
                  size="sm"
                  className="h-8 w-full text-xs"
                  aria-label="Priority"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Any priority</SelectItem>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {priorityConfig[p].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Due date
              </span>
              <Select
                value={filters.due ?? ANY}
                onValueChange={(v) => setFilter("due", v === ANY ? null : v)}
              >
                <SelectTrigger
                  size="sm"
                  className="h-8 w-full text-xs"
                  aria-label="Due date"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Any due date</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                  <SelectItem value="week">Due this week</SelectItem>
                  <SelectItem value="none">No due date</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {labels.length > 0 && (
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Label
                </span>
                <Select
                  value={filters.label ?? ANY}
                  onValueChange={(v) => setFilter("label", v === ANY ? null : v)}
                >
                  <SelectTrigger
                    size="sm"
                    className="h-8 w-full text-xs"
                    aria-label="Label"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any label</SelectItem>
                    {labels.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        <span className="flex items-center gap-2">
                          <span
                            className={cn("size-2 rounded-full", statusDotClass(l.color))}
                            aria-hidden
                          />
                          {l.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(milestones.length > 0 || filters.milestone) && (
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Milestone
                </span>
                <Select
                  value={filters.milestone ?? ANY}
                  onValueChange={(v) => setFilter("milestone", v === ANY ? null : v)}
                >
                  <SelectTrigger
                    size="sm"
                    className="h-8 w-full text-xs"
                    aria-label="Milestone"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any milestone</SelectItem>
                    <SelectItem value="none">No milestone</SelectItem>
                    {milestones.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(showApproval || filters.approval) && (
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Approval
                </span>
                <Select
                  value={filters.approval ?? ANY}
                  onValueChange={(v) => setFilter("approval", v === ANY ? null : v)}
                >
                  <SelectTrigger
                    size="sm"
                    className="h-8 w-full text-xs"
                    aria-label="Approval"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any approval</SelectItem>
                    <SelectItem value="pending">Waiting on client</SelectItem>
                    <SelectItem value="changes_requested">Changes requested</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {active && selectCount === 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          onClick={resetAll}
        >
          <X className="size-3.5" />
          Clear filters
        </Button>
      )}
    </div>
  );
}

/**
 * Slim strip of removable chips for active select filters so the current
 * filter state stays visible at a glance even while the Filters popover is closed.
 */
export function ActiveFilterChips({
  members,
  labels = [],
}: Pick<FilterBarProps, "members" | "labels">) {
  const { filters, setFilter, clear } = useTaskFilters();
  const milestones = useProjectMilestones();

  const chips: {
    key: string;
    label: string;
    value: string;
    dotColor?: string | null;
    onRemove: () => void;
  }[] = [];

  if (filters.assignee) {
    const assigneeLabel =
      filters.assignee === "me"
        ? "Assigned to me"
        : filters.assignee === "unassigned"
          ? "Unassigned"
          : (members.find((m) => m.id === filters.assignee)?.name ?? filters.assignee);
    chips.push({
      key: "assignee",
      label: "Assignee",
      value: assigneeLabel,
      onRemove: () => setFilter("assignee", null),
    });
  }

  if (filters.priority) {
    chips.push({
      key: "priority",
      label: "Priority",
      value: priorityConfig[filters.priority].label,
      onRemove: () => setFilter("priority", null),
    });
  }

  if (filters.due) {
    chips.push({
      key: "due",
      label: "Due",
      value: DUE_LABELS[filters.due] ?? filters.due,
      onRemove: () => setFilter("due", null),
    });
  }

  if (filters.label) {
    const found = labels.find((l) => l.id === filters.label);
    chips.push({
      key: "label",
      label: "Label",
      value: found?.name ?? filters.label,
      dotColor: found?.color,
      onRemove: () => setFilter("label", null),
    });
  }

  if (filters.approval) {
    chips.push({
      key: "approval",
      label: "Approval",
      value: APPROVAL_LABELS[filters.approval] ?? filters.approval,
      onRemove: () => setFilter("approval", null),
    });
  }

  if (filters.milestone) {
    chips.push({
      key: "milestone",
      label: "Milestone",
      value:
        filters.milestone === "none"
          ? "No milestone"
          : (milestones.find((m) => m.id === filters.milestone)?.name ?? "Unavailable milestone"),
      onRemove: () => setFilter("milestone", null),
    });
  }

  if (chips.length === 0) return null;

  return (
    <div
      aria-label="Active filters"
      className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2"
    >
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-md border bg-background py-0.5 pl-2 pr-1 text-xs"
        >
          <span className="text-muted-foreground">{chip.label}:</span>
          {chip.dotColor && (
            <span
              className={cn("size-2 rounded-full", statusDotClass(chip.dotColor))}
              aria-hidden
            />
          )}
          <span className="font-medium text-foreground">{chip.value}</span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Remove ${chip.label} filter`}
            className="ml-0.5 rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <Button
        variant="ghost"
        size="sm"
        className="h-6 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
        onClick={clear}
      >
        <X className="size-3" />
        Clear filters
      </Button>
    </div>
  );
}
