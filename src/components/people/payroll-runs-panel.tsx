"use client";

import { type ColumnDef } from "@tanstack/react-table";
import { PlayCircle, DollarSign, CheckCircle, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type TableFeatures } from "@/components/ui/data-table";
import { MetricCard } from "@/components/dashboard/stat-card";
import { usePayrollRuns } from "@/hooks/payroll";
import type { PayrollRun } from "@/services/payroll.service";

const statusColors: Record<string, string> = {
  DRAFT: "border-transparent bg-warning-foreground text-white",
  PROCESSED: "border-transparent bg-primary text-white",
  PAID: "border-transparent bg-success text-white",
  CANCELLED: "border-transparent bg-danger text-white",
};

const columns: ColumnDef<TableFeatures, PayrollRun>[] = [
  {
    accessorKey: "runNumber",
    header: "Run #",
    cell: ({ row }) => <span className="text-sm font-mono text-faint">{row.getValue("runNumber")}</span>,
  },
  {
    accessorKey: "period",
    header: "Period",
    cell: ({ row }) => <span className="text-sm font-medium">{row.getValue("period")}</span>,
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = row.getValue("status") as string;
      return <Badge variant="outline" className={statusColors[status] ?? "border-border bg-muted/60 text-muted-foreground"}>{status}</Badge>;
    },
  },
  {
    accessorKey: "lines",
    header: "Employees",
    cell: ({ row }) => {
      const run = row.original;
      return <span className="text-sm">{run.lines.length}</span>;
    },
  },
  {
    id: "totalNet",
    header: "Total Net",
    accessorFn: (row) => row.lines.reduce((sum, l) => sum + l.net, 0),
    cell: ({ row }) => {
      const val = row.getValue("totalNet") as number;
      return <span className="text-sm font-mono">{val.toLocaleString()} RWF</span>;
    },
  },
  {
    accessorKey: "createdAt",
    header: "Created",
    cell: ({ row }) => <span className="text-sm text-muted-foreground">{new Date(row.getValue("createdAt") as string).toLocaleDateString()}</span>,
  },
];

export function PayrollRunsPanel() {
  const { data, isLoading } = usePayrollRuns();
  const runs = data ?? [];
  const total = runs.length;
  const totalNet = runs.reduce((sum, r) => sum + r.lines.reduce((s, l) => s + l.net, 0), 0);
  const paidCount = runs.filter((r) => r.status === "PAID").length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-white">
          <PlayCircle className="size-4" />
        </div>
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Payroll Runs</h2>
          <p className="text-sm text-muted-foreground">Track and manage payroll processing cycles.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard title="Total Runs" value={total} icon={<PlayCircle className="size-4" />} iconBg="bg-primary" caption="Payroll cycles" />
        <MetricCard title="Total Net" value={`${totalNet.toLocaleString()} RWF`} icon={<DollarSign className="size-4" />} iconBg="bg-success" caption="All runs" />
        <MetricCard title="Paid" value={paidCount} icon={<CheckCircle className="size-4" />} iconBg="bg-success" caption="Completed" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payroll Runs</CardTitle>
          <CardDescription>{total} runs</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex h-32 items-center justify-center text-muted-foreground">Loading payroll runs...</div>
          ) : (
            <DataTable columns={columns} data={runs} filterPlaceholder="Search runs..." filterColumn="period" pageSize={10} noBorder />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
