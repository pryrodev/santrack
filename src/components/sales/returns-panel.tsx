"use client";

import { useMemo } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { RotateCcw, Clock, CheckCircle, XCircle, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type TableFeatures } from "@/components/ui/data-table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MetricCard } from "@/components/dashboard/stat-card";
import { useReturns, useApproveReturn, useRejectReturn, useRefundReturn } from "@/hooks/commerce";
import type { SalesReturn } from "@/services/commerce.service";

const statusColors: Record<string, string> = {
  PENDING: "border-transparent bg-warning-foreground text-white",
  APPROVED: "border-transparent bg-success text-white",
  REJECTED: "border-transparent bg-danger text-white",
  REFUNDED: "border-transparent bg-primary text-white",
};

export function ReturnsPanel() {
  const { data, isLoading } = useReturns();
  const approveReturn = useApproveReturn();
  const rejectReturn = useRejectReturn();
  const refundReturn = useRefundReturn();
  const returns = data?.content ?? [];
  const total = data?.total ?? 0;
  const pendingCount = returns.filter((r) => r.status === "PENDING").length;
  const approvedCount = returns.filter((r) => r.status === "APPROVED").length;
  const totalRefund = returns.reduce((sum, r) => sum + (r.refundAmount ?? 0), 0);

  const columns: ColumnDef<TableFeatures, SalesReturn>[] = useMemo(() => [
    {
      accessorKey: "returnNumber",
      header: "Return #",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning-foreground text-white">
            <RotateCcw className="size-4" />
          </div>
          <span className="font-mono text-sm">{row.getValue("returnNumber")}</span>
        </div>
      ),
    },
    {
      accessorKey: "customerName",
      header: "Customer",
      cell: ({ row }) => <span className="text-sm font-medium">{row.getValue("customerName")}</span>,
    },
    {
      accessorKey: "invoiceNumber",
      header: "Invoice",
      cell: ({ row }) => {
        const num = row.getValue("invoiceNumber") as string | null;
        return num ? <span className="font-mono text-sm text-faint">{num}</span> : "—";
      },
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
      accessorKey: "reason",
      header: "Reason",
      cell: ({ row }) => <span className="text-sm text-muted-foreground line-clamp-1 max-w-[200px]">{row.getValue("reason")}</span>,
    },
    {
      accessorKey: "refundAmount",
      header: "Refund",
      cell: ({ row }) => {
        const amount = row.getValue("refundAmount") as number | null;
        return amount ? <span className="text-sm font-medium">{amount.toLocaleString()} RWF</span> : "—";
      },
    },
    {
      accessorKey: "createdAt",
      header: "Date",
      cell: ({ row }) => {
        const d = new Date(row.getValue("createdAt") as string);
        return <span className="text-sm">{d.toLocaleDateString()}</span>;
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const ret = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="size-8 p-0" />}>
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {ret.status === "PENDING" && (
                <>
                  <DropdownMenuItem onClick={() => approveReturn.mutate({ id: ret.id, data: { refundMethod: "ORIGINAL_PAYMENT" } })}>
                    <CheckCircle className="mr-2 size-4" /> Approve
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => rejectReturn.mutate({ id: ret.id, data: { reason: "Rejected by admin" } })} className="text-destructive">
                    <XCircle className="mr-2 size-4" /> Reject
                  </DropdownMenuItem>
                </>
              )}
              {ret.status === "APPROVED" && (
                <DropdownMenuItem onClick={() => refundReturn.mutate(ret.id)}>
                  <RotateCcw className="mr-2 size-4" /> Process Refund
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ], [approveReturn, rejectReturn, refundReturn]);

  return (
    <div className="space-y-6">
      <p className="max-w-prose text-sm text-muted-foreground">
        Manage return requests, approvals, and refunds.
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <MetricCard title="Total Returns" value={total} icon={<RotateCcw className="size-4" />} iconBg="bg-warning-foreground" caption="All return requests" />
        <MetricCard title="Pending" value={pendingCount} icon={<Clock className="size-4" />} iconBg="bg-warning-foreground" caption="Awaiting review" />
        <MetricCard title="Approved" value={approvedCount} icon={<CheckCircle className="size-4" />} iconBg="bg-success" caption="Approved for refund" />
        <MetricCard title="Total Refund" value={`${totalRefund.toLocaleString()} RWF`} icon={<XCircle className="size-4" />} iconBg="bg-danger" caption="Refunded amount" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Return Requests</CardTitle>
          <CardDescription>{total} returns</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex h-32 items-center justify-center text-muted-foreground">Loading returns...</div>
          ) : (
            <DataTable columns={columns} data={returns} filterPlaceholder="Search returns..." filterColumn="returnNumber" pageSize={10} noBorder />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
