import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Eye, Search, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { invoicesApi, type Invoice } from "@/lib/api";

const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

const statusColor = (s: string) => ({
  paid: "bg-green-100 text-green-800",
  sent: "bg-blue-100 text-blue-800",
  draft: "bg-gray-100 text-gray-800",
  overdue: "bg-red-100 text-red-800",
}[s?.toLowerCase()] ?? "bg-gray-100 text-gray-700");

export default function InvoiceBilling() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Invoice | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ["invoices", search],
    queryFn: () => invoicesApi.list(search),
  });

  const totalPaid = data.filter((i) => i.status?.toLowerCase() === "paid").reduce((s, i) => s + Number(i.amount), 0);
  const totalPending = data.filter((i) => i.status?.toLowerCase() !== "paid").reduce((s, i) => s + Number(i.amount), 0);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Invoice & Billing</h1>
          <p className="text-muted-foreground text-sm">Client invoices by LOB and revenue code with multiple line items</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="w-4 h-4 mr-2" />Export</Button>
          <Button size="sm"><Plus className="w-4 h-4 mr-2" />New Invoice</Button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Invoices</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Collected</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{fmt(totalPaid)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Pending</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-orange-600">{fmt(totalPending)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Overdue</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-red-600">{data.filter((i) => i.status?.toLowerCase() === "overdue").length}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by invoice no or customer..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice No</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>LOB</TableHead>
                  <TableHead>Invoice Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-sm font-medium">{inv.invoice_no}</TableCell>
                    <TableCell>{inv.customer_name}</TableCell>
                    <TableCell><Badge variant="outline">{inv.company_name}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{inv.lob}</Badge></TableCell>
                    <TableCell>{inv.invoice_date}</TableCell>
                    <TableCell>{inv.due_date}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{fmt(Number(inv.amount))}</TableCell>
                    <TableCell><Badge className={statusColor(inv.status)}>{inv.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => setSelected(inv)}><Eye className="w-4 h-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {selected && (
        <Dialog open={!!selected} onOpenChange={() => setSelected(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center justify-between">
                <span>{selected.invoice_no}</span>
                <Badge className={statusColor(selected.status)}>{selected.status}</Badge>
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div><span className="text-muted-foreground">Customer</span><p className="font-medium">{selected.customer_name}</p></div>
              <div><span className="text-muted-foreground">Company</span><p className="font-medium">{selected.company_name}</p></div>
              <div><span className="text-muted-foreground">LOB</span><p className="font-medium">{selected.lob}</p></div>
              <div><span className="text-muted-foreground">Invoice Date</span><p className="font-medium">{selected.invoice_date}</p></div>
              <div><span className="text-muted-foreground">Due Date</span><p className="font-medium">{selected.due_date}</p></div>
              <div><span className="text-muted-foreground">Currency</span><p className="font-medium">{selected.currency}</p></div>
            </div>
            <Separator />
            {selected.lines && selected.lines.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit Price</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selected.lines.map((line, i) => (
                    <TableRow key={i}>
                      <TableCell>{line.description}</TableCell>
                      <TableCell className="text-right">{line.quantity}</TableCell>
                      <TableCell className="text-right">{fmt(Number(line.unit_price))}</TableCell>
                      <TableCell className="text-right font-medium">{fmt(Number(line.amount))}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="border-t-2">
                    <TableCell colSpan={3} className="text-right font-bold">Total</TableCell>
                    <TableCell className="text-right font-bold text-lg">{fmt(Number(selected.amount))}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">No line items</p>
            )}
            <DialogFooter>
              <Button variant="outline"><Download className="w-4 h-4 mr-2" />Download PDF</Button>
              <Button onClick={() => setSelected(null)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
