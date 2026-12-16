import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { isPlatformOperator } from '../lib/roles';
import { getCompanyProfileByOrg } from '../api/companyProfiles';
import { getOrgEquipment } from '../api/equipment';
import { listPortals } from '../api/portals';
import { getSummaryMetrics } from '../api/analytics';
import { useOrganizationId } from '../hooks/useOrganizationId';
import type { CompanyProfile } from '../types/companyProfile';
import type { OrganizationEquipment } from '../types/equipment';
import type { Portal } from '../types/portal';
import type { SummaryMetrics } from '../types/analytics';
import StatCard from '../components/dashboard/StatCard';
import CompanyProfileCard from '../components/dashboard/CompanyProfileCard';
import EquipmentSummary from '../components/dashboard/EquipmentSummary';
import CreatePortalCTA from '../components/dashboard/CreatePortalCTA';
import Spinner from '../components/ui/Spinner';
import TodayOnTheFloor from '../components/dashboard/TodayOnTheFloor';
import { useMyOrganization } from '../hooks/useMyOrganization';
import { useSelfServeOnboarding } from '../hooks/useSelfServeOnboarding';

export default function DashboardPage() {
  const orgId = useOrganizationId();
  const { organization } = useMyOrganization();
  const managed = organization?.is_managed ?? false;
  // Cause 5 (30 Oct 2026): wizard surfaces only for a self-serve signup with nothing yet.
  const { selfServe } = useSelfServeOnboarding();
  const showWizardSurfaces = selfServe === true;
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [equipment, setEquipment] = useState<OrganizationEquipment[]>([]);
  const [portals, setPortals] = useState<Portal[]>([]);
  const [summary, setSummary] = useState<SummaryMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) {
      setLoading(false);
      return;
    }

    Promise.allSettled([
      getCompanyProfileByOrg(orgId).then(setProfile),
      getOrgEquipment(orgId).then(setEquipment),
      listPortals().then(setPortals),
      getSummaryMetrics().then(setSummary),
    ]).finally(() => setLoading(false));
  }, [orgId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  const activePortalCount = summary?.active_portal_count ?? portals.filter((p) => p.status === 'active').length;

  return (
    <div className="space-y-6">
      <h1 className="font-heading text-3xl font-extrabold text-brand-dark lg:text-4xl">Dashboard</h1>
      <TodayOnTheFloor />

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="Active Portals"
          value={activePortalCount}
          subtitle={activePortalCount === 0 && !managed ? 'Create your first' : undefined}
        />
        <StatCard label="Orders" value={summary?.order_count ?? 0} />
        <StatCard
          label="Revenue"
          value={`$${(summary?.total_revenue ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
        />
        <StatCard
          label="Pending Proofs"
          value={summary?.pending_proof_count ?? 0}
        />
        <StatCard
          // Clayton (16 Dec 2026): every held order, whatever holds it, not only proofs.
          label="Held"
          value={summary?.held_order_count ?? 0}
          subtitle={
            (summary?.ready_to_release_count ?? 0) > 0
              ? `${summary?.ready_to_release_count} approved — ready to release`
              : 'Not yet in DocketManager'
          }
        />
      </div>

      {/* Analytics link */}
      {/* Navigation 1b (28 Nov 2026): the analytics page is the platform operator's; a print shop is not sent to a page of zeros. */}
      {isPlatformOperator() ? (
        <Link
          to="/analytics"
          className="inline-block text-sm font-medium text-teak-dark hover:text-teak"
        >
          View detailed analytics &rarr;
        </Link>
      ) : null}

      {/* Create Portal CTA: self-serve accounts with no portal yet. A managed
          account never sees it, and nobody with a portal does (8 Oct 2026). */}
      {showWizardSurfaces && portals.length === 0 && <CreatePortalCTA />}

      {/* Profile + Equipment */}
      <div className="grid gap-6 lg:grid-cols-2">
        <CompanyProfileCard profile={profile} name={organization?.name ?? null} managed={managed} selfServe={showWizardSurfaces} />
        {showWizardSurfaces && <EquipmentSummary equipment={equipment} />}
      </div>
    </div>
  );
}
