import { MerchantShell } from '@/components/layout/merchant-shell';
import { KpiCard } from '@/components/shared/kpi-card';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import {
  DRAFT_REPORT_DISCLAIMER,
  generateTaxSummaryReport,
  getMerchantTaxProfile,
} from '@ecommerce/tax';
import { FileSpreadsheet, Landmark, Receipt, ShieldAlert } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MerchantTaxDashboardPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const db = getDb();

  const [profile, report] = await Promise.all([
    getMerchantTaxProfile(db, membership.merchantId, {
      actorUserId: session.user.id,
      includeSensitive: false,
    }),
    generateTaxSummaryReport(db, {
      merchantId: membership.merchantId,
    }),
  ]);

  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title="Tax & GST Profile"
        description={DRAFT_REPORT_DISCLAIMER}
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Tax & Invoices' }]}
        actions={profile ? <StatusBadge status={profile.verificationStatus} /> : undefined}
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
          label="TCS Withheld"
          value={formatInrFromPaise(report.totals.tcsPayablePaise)}
          icon={Landmark}
        />
        <KpiCard
          label="TDS Withheld"
          value={formatInrFromPaise(report.totals.tdsPayablePaise)}
          icon={ShieldAlert}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Registered Tax Profile</CardTitle>
          <CardDescription>Seller GSTIN, state code, and invoice numbering configuration</CardDescription>
        </CardHeader>
        <CardContent>
          {profile ? (
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Legal Business Name</dt>
                <dd className="mt-1 font-medium">{profile.legalBusinessName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">State / Code</dt>
                <dd className="mt-1 font-medium">
                  {profile.state} ({profile.stateCode})
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Registration</dt>
                <dd className="mt-1 font-medium">
                  {profile.registrationType} ({profile.gstRegistrationStatus})
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Invoice Prefix</dt>
                <dd className="mt-1 font-mono text-xs font-medium">{profile.invoicePrefix}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Verification</dt>
                <dd className="mt-1">
                  <StatusBadge status={profile.verificationStatus} />
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              No tax profile configured yet. Use <code>/api/dashboard/tax/profile</code> to
              configure GSTIN, state code, and invoice prefix.
            </p>
          )}
        </CardContent>
      </Card>
    </MerchantShell>
  );
}
