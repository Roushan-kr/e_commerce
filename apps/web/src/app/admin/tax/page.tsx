import { AdminShell } from '@/components/layout/admin-shell';
import { KpiCard } from '@/components/shared/kpi-card';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireAdminPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import {
  asc,
  desc,
  getDb,
  merchantTaxProfiles,
  taxClassifications,
  taxConfigAuditLogs,
} from '@ecommerce/db';
import {
  DRAFT_REPORT_DISCLAIMER,
  generateTaxSummaryReport,
  getPlatformTaxProfile,
} from '@ecommerce/tax';
import { Download, FileSpreadsheet, Landmark, Receipt, ShieldAlert } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminTaxPage() {
  const session = await requireAdminPage();
  const db = getDb();

  const [platform, merchants, classifications, report, auditLogs] = await Promise.all([
    getPlatformTaxProfile(db),
    db.select().from(merchantTaxProfiles).orderBy(asc(merchantTaxProfiles.legalBusinessName)),
    db.select().from(taxClassifications).orderBy(asc(taxClassifications.code)),
    generateTaxSummaryReport(db, {}),
    db
      .select()
      .from(taxConfigAuditLogs)
      .orderBy(desc(taxConfigAuditLogs.createdAt))
      .limit(20),
  ]);

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title="Indian Tax Engine, GST & Compliance"
        description={DRAFT_REPORT_DISCLAIMER}
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Tax & Compliance' }]}
        actions={
          <Button asChild>
            <a href="/api/admin/tax/reports?format=csv">
              <Download className="h-4 w-4" />
              Download Draft CSV
            </a>
          </Button>
        }
      />

      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Taxable Sales"
          value={formatInrFromPaise(report.totals.grossTaxablePaise)}
          icon={FileSpreadsheet}
        />
        <KpiCard
          label="Output GST"
          value={formatInrFromPaise(
            report.totals.cgstPaise + report.totals.sgstPaise + report.totals.igstPaise,
          )}
          hint="CGST + SGST + IGST"
          icon={Receipt}
        />
        <KpiCard
          label="TCS Collected (Sec 52)"
          value={formatInrFromPaise(report.totals.tcsPayablePaise)}
          icon={Landmark}
        />
        <KpiCard
          label="TDS Deducted (Sec 194-O)"
          value={formatInrFromPaise(report.totals.tdsPayablePaise)}
          icon={ShieldAlert}
        />
      </section>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Platform Tax Profile</CardTitle>
            <CardDescription>Configured operator GSTIN, TCS, and TDS rates</CardDescription>
          </CardHeader>
          <CardContent>
            {platform ? (
              <dl className="grid gap-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-muted-foreground">Legal Name</dt>
                  <dd className="mt-1 font-medium">{platform.legalName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">GSTIN / State</dt>
                  <dd className="mt-1 font-mono text-xs font-medium">
                    {platform.gstin} ({platform.stateCode})
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">TCS / TDS Rate</dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {(platform.tcsRateBps / 100).toFixed(2)}% / {(platform.tdsRateBps / 100).toFixed(2)}%
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Commission GST</dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {(platform.commissionGstRateBps / 100).toFixed(2)}%
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">No platform tax profile configured.</p>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Merchant Tax Profiles ({merchants.length})</CardTitle>
            <CardDescription>Seller GSTIN registration and invoice prefixes</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Legal Name</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Registration</TableHead>
                  <TableHead>Prefix</TableHead>
                  <TableHead>Verification</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {merchants.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.legalBusinessName}</TableCell>
                    <TableCell>
                      {m.state} ({m.stateCode})
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {m.registrationType} / {m.gstRegistrationStatus}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{m.invoicePrefix}</TableCell>
                    <TableCell>
                      <StatusBadge status={m.verificationStatus} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Tax Classifications (HSN/SAC)</CardTitle>
            <CardDescription>Configurable GST rates and tax-inclusive/exclusive pricing modes</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>HSN/SAC</TableHead>
                  <TableHead>GST Rate</TableHead>
                  <TableHead>Mode</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classifications.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono font-medium">{c.code}</TableCell>
                    <TableCell>{c.name}</TableCell>
                    <TableCell className="font-mono text-xs">{c.hsnSacCode}</TableCell>
                    <TableCell className="tabular-nums">{(c.gstRateBps / 100).toFixed(2)}%</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {c.pricingMode}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Recent Tax Config Audit Logs</CardTitle>
            <CardDescription>Tracked configuration changes for compliance review</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entity</TableHead>
                  <TableHead>Field</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-medium">{log.entityType}</TableCell>
                    <TableCell className="font-mono text-xs">{log.fieldName}</TableCell>
                    <TableCell className="text-muted-foreground">{log.reason ?? '—'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {log.createdAt.toISOString().slice(0, 19).replace('T', ' ')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
