import { AnalyticsPanel } from '@/features/analytics/components/analytics-panel';
import { PageHeading } from '@/features/shared/page-heading';
export default function AnalyticsPage() {
  return (
    <div className="space-y-7">
      <PageHeading
        eyebrow="Understand your habits"
        title="Reports & charts"
        description="Compare income and expenses and see where your money goes. Switch reporting periods without duplicating your financial records."
      />
      <AnalyticsPanel />
    </div>
  );
}
