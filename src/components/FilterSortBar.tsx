import React, { useState, useEffect, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription
} from '@/components/ui/sheet';
import {
  SlidersHorizontal,
  ArrowUpDown,
  Plus,
  Trash2,
  X,
  ArrowUp,
  ArrowDown,
  Search
} from 'lucide-react';

export type FieldType = 'text' | 'select' | 'multi' | 'number' | 'date' | 'boolean';

export type FilterOperator =
  | 'contains'
  | 'not_contains'
  | 'eq'
  | 'neq'
  | 'starts_with'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'on_or_after'
  | 'on_or_before'
  | 'is_empty'
  | 'is_not_empty'
  | 'is_true'
  | 'is_false';

export type FilterCombinator = 'AND' | 'OR';

export interface SelectOption {
  value: string;
  label: string;
}

export interface FilterFieldDef<T> {
  key: string;
  label: string;
  type: FieldType;
  getValue: (row: T) => unknown;
  options?: SelectOption[];
  suggestions?: string[];
  placeholder?: string;
}

export interface SortFieldDef<T> {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'boolean';
  getValue: (row: T) => string | number | boolean | null | undefined;
  defaultDir?: 'asc' | 'desc';
}

export interface FilterRule {
  id: string;
  combinator: FilterCombinator;
  field: string;
  op: FilterOperator;
  value: string;
}

export interface SortRule {
  id: string;
  field: string;
  dir: 'asc' | 'desc';
}

const OPS_BY_TYPE: Record<FieldType, { value: FilterOperator; label: string; needsValue?: boolean }[]> = {
  text: [
    { value: 'contains', label: 'contains', needsValue: true },
    { value: 'not_contains', label: 'does not contain', needsValue: true },
    { value: 'eq', label: 'is', needsValue: true },
    { value: 'neq', label: 'is not', needsValue: true },
    { value: 'starts_with', label: 'starts with', needsValue: true },
    { value: 'is_empty', label: 'is empty', needsValue: false },
    { value: 'is_not_empty', label: 'is not empty', needsValue: false }
  ],
  select: [
    { value: 'eq', label: 'is', needsValue: true },
    { value: 'neq', label: 'is not', needsValue: true },
    { value: 'contains', label: 'contains', needsValue: true },
    { value: 'is_empty', label: 'is empty', needsValue: false },
    { value: 'is_not_empty', label: 'is not empty', needsValue: false }
  ],
  multi: [
    { value: 'contains', label: 'contains', needsValue: true },
    { value: 'not_contains', label: 'does not contain', needsValue: true },
    { value: 'is_empty', label: 'is empty', needsValue: false },
    { value: 'is_not_empty', label: 'is not empty', needsValue: false }
  ],
  number: [
    { value: 'eq', label: '=', needsValue: true },
    { value: 'neq', label: '≠', needsValue: true },
    { value: 'gt', label: '>', needsValue: true },
    { value: 'gte', label: '≥', needsValue: true },
    { value: 'lt', label: '<', needsValue: true },
    { value: 'lte', label: '≤', needsValue: true }
  ],
  date: [
    { value: 'on_or_after', label: 'on or after', needsValue: true },
    { value: 'on_or_before', label: 'on or before', needsValue: true },
    { value: 'eq', label: 'is', needsValue: true },
    { value: 'is_empty', label: 'is empty', needsValue: false },
    { value: 'is_not_empty', label: 'is not empty', needsValue: false }
  ],
  boolean: [
    { value: 'is_true', label: 'is true', needsValue: false },
    { value: 'is_false', label: 'is false', needsValue: false }
  ]
};

function defaultOpForType(type: FieldType): FilterOperator {
  return OPS_BY_TYPE[type][0].value;
}

function opNeedsValue(type: FieldType, op: FilterOperator): boolean {
  const found = OPS_BY_TYPE[type].find((o) => o.value === op);
  return found ? Boolean(found.needsValue) : false;
}

function opLabel(type: FieldType, op: FilterOperator): string {
  return OPS_BY_TYPE[type].find((o) => o.value === op)?.label || op;
}

function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

function isRuleActive<T>(rule: FilterRule, fieldMap: Map<string, FilterFieldDef<T>>): boolean {
  const def = fieldMap.get(rule.field);
  if (!def) return false;
  if (!opNeedsValue(def.type, rule.op)) return true;
  return rule.value.trim() !== '';
}

function matchRule<T>(row: T, rule: FilterRule, def: FilterFieldDef<T>): boolean {
  const raw = def.getValue(row);
  const { op } = rule;
  const type = def.type;
  const target = rule.value.trim().toLowerCase();

  if (type === 'boolean') {
    const b = Boolean(raw);
    return op === 'is_true' ? b : !b;
  }

  if (type === 'multi') {
    const arr = Array.isArray(raw)
      ? raw.map((x) => String(x ?? '').trim()).filter(Boolean)
      : raw != null && String(raw).trim() !== ''
        ? [String(raw).trim()]
        : [];
    if (op === 'is_empty') return arr.length === 0;
    if (op === 'is_not_empty') return arr.length > 0;
    if (!target) return true;
    const hit = arr.some((item) => item.toLowerCase().includes(target));
    return op === 'contains' ? hit : !hit;
  }

  if (type === 'number') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    const tNum = Number(rule.value);
    if (Number.isNaN(tNum)) return true;
    if (Number.isNaN(num)) return false;
    if (op === 'eq') return num === tNum;
    if (op === 'neq') return num !== tNum;
    if (op === 'gt') return num > tNum;
    if (op === 'gte') return num >= tNum;
    if (op === 'lt') return num < tNum;
    if (op === 'lte') return num <= tNum;
    return true;
  }

  if (type === 'date') {
    const dStr = raw == null ? '' : String(raw).slice(0, 10);
    if (op === 'is_empty') return !dStr;
    if (op === 'is_not_empty') return Boolean(dStr);
    if (!target) return true;
    if (!dStr) return false;
    if (op === 'eq') return dStr === target.slice(0, 10);
    if (op === 'on_or_after') return dStr >= target.slice(0, 10);
    if (op === 'on_or_before') return dStr <= target.slice(0, 10);
    return true;
  }

  // text / select
  const str = raw == null ? '' : String(raw).trim();
  const sLow = str.toLowerCase();
  if (op === 'is_empty') return str === '';
  if (op === 'is_not_empty') return str !== '';
  if (!target) return true;
  if (op === 'contains') return sLow.includes(target);
  if (op === 'not_contains') return !sLow.includes(target);
  if (op === 'eq') return sLow === target;
  if (op === 'neq') return sLow !== target;
  if (op === 'starts_with') return sLow.startsWith(target);
  return true;
}

/**
 * Evaluates multiple rules with standard boolean precedence:
 * AND binds tighter than OR (OR-of-AND groups).
 */
export function evaluateFilters<T>(
  rows: T[],
  rules: FilterRule[],
  fields: FilterFieldDef<T>[]
): T[] {
  const fieldMap = new Map(fields.map((f) => [f.key, f]));
  const active = rules.filter((r) => isRuleActive(r, fieldMap));
  if (active.length === 0) return rows;

  // Split into OR-separated groups of AND-clauses
  const groups: FilterRule[][] = [];
  for (let i = 0; i < active.length; i++) {
    const r = active[i];
    if (i === 0 || r.combinator === 'OR') {
      groups.push([r]);
    } else {
      groups[groups.length - 1].push(r);
    }
  }

  return rows.filter((row) =>
    groups.some((andGroup) =>
      andGroup.every((rule) => {
        const def = fieldMap.get(rule.field);
        return def ? matchRule(row, rule, def) : true;
      })
    )
  );
}

export function applySorts<T>(
  rows: T[],
  sorts: SortRule[],
  fields: SortFieldDef<T>[]
): T[] {
  if (sorts.length === 0) return rows;
  const fieldMap = new Map(fields.map((f) => [f.key, f]));
  const active = sorts.filter((s) => fieldMap.has(s.field));
  if (active.length === 0) return rows;

  return [...rows].sort((a, b) => {
    for (const s of active) {
      const def = fieldMap.get(s.field)!;
      const va = def.getValue(a);
      const vb = def.getValue(b);
      let cmp = 0;
      if (def.type === 'number') {
        const na = typeof va === 'number' ? va : Number(va ?? -Infinity);
        const nb = typeof vb === 'number' ? vb : Number(vb ?? -Infinity);
        cmp = (Number.isNaN(na) ? -Infinity : na) - (Number.isNaN(nb) ? -Infinity : nb);
      } else if (def.type === 'boolean') {
        cmp = (va ? 1 : 0) - (vb ? 1 : 0);
      } else {
        const sa = va == null ? '' : String(va);
        const sb = vb == null ? '' : String(vb);
        cmp = sa.localeCompare(sb);
      }
      if (cmp !== 0) return s.dir === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return mobile;
}

interface FilterSortBarProps<T> {
  fields: FilterFieldDef<T>[];
  sortFields: SortFieldDef<T>[];
  filters: FilterRule[];
  onChangeFilters: (next: FilterRule[]) => void;
  sorts: SortRule[];
  onChangeSorts: (next: SortRule[]) => void;
  defaultSorts?: SortRule[];
  searchValue?: string;
  onChangeSearch?: (v: string) => void;
  searchPlaceholder?: string;
  totalCount: number;
  filteredCount: number;
  rightSlot?: React.ReactNode;
}

export function FilterSortBar<T>({
  fields,
  sortFields,
  filters,
  onChangeFilters,
  sorts,
  onChangeSorts,
  defaultSorts = [],
  searchValue,
  onChangeSearch,
  searchPlaceholder = 'Search…',
  totalCount,
  filteredCount,
  rightSlot
}: FilterSortBarProps<T>) {
  const isMobile = useIsMobile();
  const baseId = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const fieldMap = new Map(fields.map((f) => [f.key, f]));
  const sortFieldMap = new Map(sortFields.map((f) => [f.key, f]));
  const activeFilters = filters.filter((r) => isRuleActive(r, fieldMap));
  const activeFilterCount = activeFilters.length;
  const sortIsCustom =
    sorts.length !== defaultSorts.length ||
    sorts.some((s, i) => s.field !== defaultSorts[i]?.field || s.dir !== defaultSorts[i]?.dir);

  const addFilterRule = () => {
    const first = fields[0];
    if (!first) return;
    const defaultVal = first.type === 'select' && first.options?.[0] ? first.options[0].value : '';
    onChangeFilters([
      ...filters,
      {
        id: uid(),
        combinator: 'AND',
        field: first.key,
        op: defaultOpForType(first.type),
        value: defaultVal
      }
    ]);
  };

  const updateFilterRule = (id: string, patch: Partial<FilterRule>) => {
    onChangeFilters(
      filters.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.field && patch.field !== r.field) {
          const def = fieldMap.get(patch.field);
          if (def) {
            next.op = defaultOpForType(def.type);
            next.value = def.type === 'select' && def.options?.[0] ? def.options[0].value : '';
          }
        }
        return next;
      })
    );
  };

  const removeFilterRule = (id: string) => {
    onChangeFilters(filters.filter((r) => r.id !== id));
  };

  const addSortRule = () => {
    const unused = sortFields.find((sf) => !sorts.some((s) => s.field === sf.key)) || sortFields[0];
    if (!unused) return;
    onChangeSorts([
      ...sorts,
      { id: uid(), field: unused.key, dir: unused.defaultDir || 'desc' }
    ]);
  };

  const updateSortRule = (id: string, patch: Partial<SortRule>) => {
    onChangeSorts(sorts.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSortRule = (id: string) => {
    onChangeSorts(sorts.filter((s) => s.id !== id));
  };

  const filterBody = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-foreground">Filter rules</div>
          <div className="text-[11px] text-muted-foreground tabular-nums">
            Matches <strong className="text-foreground">{filteredCount.toLocaleString()}</strong> of {totalCount.toLocaleString()} records
          </div>
        </div>
        {filters.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() => onChangeFilters([])}
          >
            Clear all
          </Button>
        )}
      </div>

      {filters.length === 0 ? (
        <div className="border border-dashed rounded-md p-4 text-center text-xs text-muted-foreground">
          No filters applied. Add a condition to filter any column with AND / OR logic.
        </div>
      ) : (
        <div className="space-y-2 max-h-[55vh] sm:max-h-[340px] overflow-y-auto pr-0.5">
          {filters.map((rule, idx) => {
            const def = fieldMap.get(rule.field) || fields[0];
            if (!def) return null;
            const ops = OPS_BY_TYPE[def.type];
            const needsVal = opNeedsValue(def.type, rule.op);
            const listId = `${baseId}-dl-${rule.id}`;
            return (
              <div key={rule.id} className="flex flex-col sm:flex-row sm:items-center gap-1.5 bg-muted/40 border rounded-md p-2">
                {/* Condition combinator between rules */}
                <div className="flex items-center justify-between sm:w-14 shrink-0">
                  {idx === 0 ? (
                    <span className="text-[11px] font-medium text-muted-foreground px-1.5">Where</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        updateFilterRule(rule.id, {
                          combinator: rule.combinator === 'AND' ? 'OR' : 'AND'
                        })
                      }
                      title="Click to switch between AND / OR"
                      className={`h-6 px-2 rounded-sm border text-[10px] font-bold tracking-wide uppercase cursor-pointer transition-colors ${
                        rule.combinator === 'OR'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                          : 'bg-primary/10 text-primary border-primary/30'
                      }`}
                    >
                      {rule.combinator}
                    </button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-6 sm:hidden text-muted-foreground hover:text-destructive"
                    aria-label="Remove filter"
                    onClick={() => removeFilterRule(rule.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>

                {/* Column selector */}
                <select
                  aria-label="Column"
                  value={rule.field}
                  onChange={(e) => updateFilterRule(rule.id, { field: e.target.value })}
                  className="h-8 rounded-md border bg-background px-2 text-xs text-foreground sm:w-36 shrink-0"
                >
                  {fields.map((f) => (
                    <option key={f.key} value={f.key}>{f.label}</option>
                  ))}
                </select>

                {/* Operator selector */}
                <select
                  aria-label="Operator"
                  value={rule.op}
                  onChange={(e) => updateFilterRule(rule.id, { op: e.target.value as FilterOperator })}
                  className="h-8 rounded-md border bg-background px-2 text-xs text-foreground sm:w-32 shrink-0"
                >
                  {ops.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>

                {/* Value input */}
                {needsVal && (
                  def.type === 'select' && def.options && rule.op !== 'contains' ? (
                    <select
                      aria-label="Value"
                      value={rule.value}
                      onChange={(e) => updateFilterRule(rule.id, { value: e.target.value })}
                      className="h-8 rounded-md border bg-background px-2 text-xs text-foreground flex-1 min-w-[110px]"
                    >
                      <option value="">Select value…</option>
                      {def.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  ) : (
                    <>
                      <Input
                        type={def.type === 'number' ? 'number' : def.type === 'date' ? 'date' : 'text'}
                        list={def.suggestions?.length ? listId : undefined}
                        value={rule.value}
                        onChange={(e) => updateFilterRule(rule.id, { value: e.target.value })}
                        placeholder={def.placeholder || (def.type === 'multi' ? 'Any matching item…' : 'Value…')}
                        className="h-8 text-xs flex-1 min-w-[110px] bg-background"
                      />
                      {def.suggestions?.length ? (
                        <datalist id={listId}>
                          {def.suggestions.slice(0, 80).map((s) => (
                            <option key={s} value={s} />
                          ))}
                        </datalist>
                      ) : null}
                    </>
                  )
                )}

                {!needsVal && <div className="flex-1 hidden sm:block" />}

                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-7 hidden sm:inline-flex shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label="Remove filter"
                  onClick={() => removeFilterRule(rule.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t">
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-xs gap-1"
          onClick={addFilterRule}
        >
          <Plus className="size-3.5" /> Add filter
        </Button>
        <div className="text-[10px] text-muted-foreground hidden sm:block">
          Click AND / OR between rows to combine conditions
        </div>
        {isMobile && (
          <Button size="sm" className="h-7 px-3 text-xs" onClick={() => setFilterOpen(false)}>
            Done
          </Button>
        )}
      </div>
    </div>
  );

  const sortBody = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-foreground">Sort order</div>
        {sortIsCustom && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() => onChangeSorts(defaultSorts)}
          >
            Reset
          </Button>
        )}
      </div>

      {sorts.length === 0 ? (
        <div className="border border-dashed rounded-md p-3 text-center text-xs text-muted-foreground">
          Default order. Add a sort rule to order records by one or more columns.
        </div>
      ) : (
        <div className="space-y-2">
          {sorts.map((s, idx) => (
            <div key={s.id} className="flex items-center gap-1.5 bg-muted/40 border rounded-md p-2">
              <span className="text-[11px] font-medium text-muted-foreground w-10 shrink-0">
                {idx === 0 ? 'By' : 'Then'}
              </span>
              <select
                aria-label="Sort column"
                value={s.field}
                onChange={(e) => updateSortRule(s.id, { field: e.target.value })}
                className="h-8 rounded-md border bg-background px-2 text-xs text-foreground flex-1 min-w-0"
              >
                {sortFields.map((sf) => (
                  <option key={sf.key} value={sf.key}>{sf.label}</option>
                ))}
              </select>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2 text-xs gap-1 shrink-0"
                onClick={() => updateSortRule(s.id, { dir: s.dir === 'asc' ? 'desc' : 'asc' })}
                title="Toggle sort direction"
              >
                {s.dir === 'asc' ? (
                  <>
                    <ArrowUp className="size-3.5" /> Asc
                  </>
                ) : (
                  <>
                    <ArrowDown className="size-3.5" /> Desc
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
                aria-label="Remove sort"
                onClick={() => removeSortRule(s.id)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t">
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-xs gap-1"
          onClick={addSortRule}
        >
          <Plus className="size-3.5" /> Add sort
        </Button>
        {isMobile && (
          <Button size="sm" className="h-7 px-3 text-xs" onClick={() => setSortOpen(false)}>
            Done
          </Button>
        )}
      </div>
    </div>
  );

  const handleFilterOpenChange = (open: boolean) => {
    setFilterOpen(open);
    if (open && filters.length === 0 && fields.length > 0) {
      addFilterRule();
    }
  };

  const filterTriggerBtn = (
    <Button
      variant={activeFilterCount > 0 ? 'default' : 'outline'}
      size="sm"
      aria-label={activeFilterCount > 0 ? `Filters (${activeFilterCount} applied)` : 'Filters'}
      title="Filter records"
      onClick={isMobile ? () => handleFilterOpenChange(true) : undefined}
      className="relative h-8 px-2.5 gap-1.5 text-xs shrink-0"
    >
      <SlidersHorizontal className="size-3.5" />
      <span className="hidden sm:inline">Filter</span>
      {activeFilterCount > 0 && (
        <span
          className={`inline-flex items-center justify-center rounded-sm text-[10px] font-bold tabular-nums leading-none px-1 h-4 min-w-4 ${
            isMobile
              ? 'absolute -top-1.5 -right-1.5 bg-red-600 text-white shadow-xs'
              : 'bg-background/90 text-foreground'
          }`}
        >
          {activeFilterCount}
        </span>
      )}
    </Button>
  );

  const sortTriggerBtn = (
    <Button
      variant={sortIsCustom ? 'secondary' : 'outline'}
      size="sm"
      aria-label={sorts.length > 0 ? `Sort (${sorts.length} rules)` : 'Sort'}
      title="Sort records"
      onClick={() => {
        if (isMobile) setSortOpen(true);
      }}
      className="relative h-8 px-2.5 gap-1.5 text-xs shrink-0"
    >
      <ArrowUpDown className="size-3.5" />
      <span className="hidden sm:inline">
        Sort
        {sorts.length === 1 && sortFieldMap.get(sorts[0].field)
          ? `: ${sortFieldMap.get(sorts[0].field)!.label}`
          : sorts.length > 1
            ? ` (${sorts.length})`
            : ''}
      </span>
      {isMobile && sorts.length > 0 && (
        <span className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center rounded-sm text-[10px] font-bold tabular-nums leading-none px-1 h-4 min-w-4 bg-primary text-primary-foreground shadow-xs">
          {sorts.length}
        </span>
      )}
    </Button>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 bg-card border rounded-lg p-2">
        {onChangeSearch && (
          <div className="relative flex-1 min-w-0">
            <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              type="search"
              value={searchValue ?? ''}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-8 pl-8 text-xs w-full"
            />
          </div>
        )}

        {/* FILTER */}
        {isMobile ? (
          <>
            {filterTriggerBtn}
            <Sheet open={filterOpen} onOpenChange={handleFilterOpenChange}>
              <SheetContent side="bottom" className="p-4 max-h-[85vh] overflow-y-auto rounded-t-xl">
                <SheetHeader className="p-0 mb-2">
                  <SheetTitle className="text-sm flex items-center gap-1.5">
                    <SlidersHorizontal className="size-4 text-primary" /> Filters
                  </SheetTitle>
                  <SheetDescription className="text-xs">
                    Combine multiple column conditions using AND / OR logic.
                  </SheetDescription>
                </SheetHeader>
                {filterBody}
              </SheetContent>
            </Sheet>
          </>
        ) : (
          <Popover open={filterOpen} onOpenChange={handleFilterOpenChange}>
            <PopoverTrigger render={filterTriggerBtn} />
            <PopoverContent align="end" className="w-[620px] max-w-[calc(100vw-2rem)] p-3">
              {filterBody}
            </PopoverContent>
          </Popover>
        )}

        {/* SORT */}
        {isMobile ? (
          <>
            {sortTriggerBtn}
            <Sheet open={sortOpen} onOpenChange={setSortOpen}>
              <SheetContent side="bottom" className="p-4 max-h-[80vh] overflow-y-auto rounded-t-xl">
                <SheetHeader className="p-0 mb-2">
                  <SheetTitle className="text-sm flex items-center gap-1.5">
                    <ArrowUpDown className="size-4 text-primary" /> Sorting
                  </SheetTitle>
                  <SheetDescription className="text-xs">
                    Choose one or more columns and their sort direction.
                  </SheetDescription>
                </SheetHeader>
                {sortBody}
              </SheetContent>
            </Sheet>
          </>
        ) : (
          <Popover open={sortOpen} onOpenChange={setSortOpen}>
            <PopoverTrigger render={sortTriggerBtn} />
            <PopoverContent align="end" className="w-[380px] max-w-[calc(100vw-2rem)] p-3">
              {sortBody}
            </PopoverContent>
          </Popover>
        )}

        {rightSlot}
      </div>

      {/* Active filter summary strip */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeFilters.map((r, idx) => {
            const def = fieldMap.get(r.field)!;
            const optLabel =
              def.type === 'select' && def.options
                ? def.options.find((o) => o.value === r.value)?.label || r.value
                : r.value;
            const showVal = opNeedsValue(def.type, r.op);
            return (
              <React.Fragment key={r.id}>
                {idx > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateFilterRule(r.id, {
                        combinator: r.combinator === 'AND' ? 'OR' : 'AND'
                      })
                    }
                    className={`rounded-sm px-1.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer border ${
                      r.combinator === 'OR'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                        : 'bg-primary/10 text-primary border-primary/30'
                    }`}
                    title="Click to toggle AND / OR"
                  >
                    {r.combinator}
                  </button>
                )}
                <Badge
                  variant="secondary"
                  className="rounded-sm text-[11px] font-normal gap-1 pr-1 py-0.5 max-w-full"
                >
                  <span className="font-semibold text-foreground">{def.label}</span>
                  <span className="text-muted-foreground">{opLabel(def.type, r.op)}</span>
                  {showVal && (
                    <span className="font-medium text-foreground truncate max-w-[140px]">
                      &ldquo;{optLabel}&rdquo;
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${def.label} filter`}
                    onClick={() => removeFilterRule(r.id)}
                    className="ml-0.5 rounded-sm p-0.5 hover:bg-muted-foreground/20 cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              </React.Fragment>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() => onChangeFilters([])}
          >
            Clear all
          </Button>
        </div>
      )}
    </div>
  );
}
