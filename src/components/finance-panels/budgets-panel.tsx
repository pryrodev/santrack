"use client";

import { useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { Plus, Wallet, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { DataTable, type TableFeatures } from "@/components/ui/data-table";
import { MetricCard } from "@/components/dashboard/stat-card";
import { useBudgets, useCreateBudget, useAccounts, useCostCentres } from "@/hooks/finance";
import { ResourceFormDialog, num } from "@/components/ui/resource-form-dialog";
import type { Budget } from "@/services/finance.service";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(amount);
}

const columns: ColumnDef<TableFeatures, Budget>[] = [
  {
    accessorKey: "accountCode",
    header: "Account Code",
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
          <Wallet className="size-4" />
        </div>
        <span className="font-mono text-sm">{row.getValue("accountCode")}</span>
      </div>
    ),
  },
  {
    accessorKey: "accountName",
    header: "Account Name",
    cell: ({ row }) => <span className="text-sm font-medium">{row.getValue("accountName")}</span>,
  },
  {
    accessorKey: "costCentreCode",
    header: "Cost Centre",
    cell: ({ row }) => {
      const code = row.getValue("costCentreCode") as string | null;
      return code ? <span className="font-mono text-sm text-faint">{code}</span> : "—";
    },
  },
  {
    accessorKey: "period",
    header: "Period",
    cell: ({ row }) => <span className="font-mono text-sm">{row.getValue("period")}</span>,
  },
  {
    accessorKey: "amount",
    header: "Amount",
    cell: ({ row }) => <span className="text-sm font-medium">{formatCurrency(row.getValue("amount"))}</span>,
  },
];

export function BudgetsPanel() {
  const { data, isLoading } = useBudgets();
  const { data: accounts } = useAccounts();
  const { data: costCentres } = useCostCentres();
  const [creating, setCreating] = useState(false);
  const create = useCreateBudget();
  const budgets = data ?? [];
  const total = budgets.length;
  const totalAmount = budgets.reduce((sum, b) => sum + b.amount, 0);
  const uniquePeriods = new Set(budgets.map((b) => b.period)).size;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-white">
            <Wallet className="size-4" />
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Budgets</h2>
            <p className="text-sm text-muted-foreground">Manage budgets across accounts and cost centres.</p>
          </div>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-2 size-4" /> Add Budget
        </Button>
      </div>

      <ResourceFormDialog
        open={creating}
        onOpenChange={setCreating}
        title="Add a budget"
        description="What one account is allowed to spend or expected to earn in a period. Variance reports compare posted journal lines against this."
        submitLabel="Add budget"
        pending={create.isPending}
        fields={[
          {
            name: "accountId",
            label: "Account",
            kind: "select",
            required: true,
            options: (accounts ?? []).map((a) => ({
              value: String(a.id),
              label: a.name,
              hint: a.code,
            })),
            emptyMessage: "Add an account first",
          },
          {
            name: "period",
            label: "Period",
            kind: "month",
            required: true,
            half: true,
            hint: "The month this budget covers.",
          },
          {
            name: "amount",
            label: "Amount",
            kind: "number",
            required: true,
            half: true,
            min: 0,
            step: 0.01,
            suffix: "RWF",
          },
          {
            name: "costCentreId",
            label: "Cost centre",
            kind: "select",
            options: (costCentres ?? []).map((c) => ({
              value: String(c.id),
              label: c.name,
              hint: c.code,
            })),
            emptyMessage: "None defined yet",
            hint: "Leave blank to budget the account as a whole.",
          },
        ]}
        onSubmit={(v) =>
          create.mutate(
            {
              accountId: Number(v.accountId),
              period: v.period,
              // Sent as a string: money loses cents through a float, so the
              // API takes the digits as typed and parses them as a decimal.
              amount: v.amount.trim(),
              costCentreId: num(v, "costCentreId"),
            },
            { onSuccess: () => setCreating(false) },
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard title="Total Budgets" value={total} icon={<Wallet className="size-4" />} iconBg="bg-primary" caption="Budget entries" />
        <MetricCard title="Total Amount" value={formatCurrency(totalAmount)} icon={<DollarSign className="size-4" />} iconBg="bg-success" caption="Budget allocation" />
        <MetricCard title="Periods" value={uniquePeriods} icon={<Wallet className="size-4" />} iconBg="bg-warning" caption="Distinct periods" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Budget List</CardTitle>
          <CardDescription>{total} budgets</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex h-32 items-center justify-center text-muted-foreground">Loading budgets...</div>
          ) : (
            <DataTable columns={columns} data={budgets} filterPlaceholder="Search budgets..." filterColumn="accountName" pageSize={10} noBorder />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
