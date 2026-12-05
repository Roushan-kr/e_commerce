import { getDb } from '@ecommerce/db';
import { exportTaxReportCsv, generateTaxSummaryReport } from '@ecommerce/tax';
import { NextResponse } from 'next/server';
import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    await requireApiPlatformOwner();
    const db = getDb();
    const url = new URL(request.url);
    const merchantId = url.searchParams.get('merchantId') || undefined;
    const format = url.searchParams.get('format') || 'json';

    const report = await generateTaxSummaryReport(db, { merchantId });

    if (format === 'csv') {
      const csv = exportTaxReportCsv(report);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="draft-gst-tcs-tds-report.csv"',
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err);
  }
}
