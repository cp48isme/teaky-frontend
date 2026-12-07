import { useState, useEffect } from 'react';
import AuthedImage from '../components/ui/AuthedImage';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  getPortal,
  publishPortal,
  invitePortalUser,
  listPortalInvitations,
  duplicatePortal,
  updatePortal,
  setPortalCustomerEmail,
} from '../api/portals';
import type { Portal, CustomerClassification } from '../types/portal';
import type { Invitation } from '../types/team';
import Spinner from '../components/ui/Spinner';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import SplitScreenLayout from '../components/layout/SplitScreenLayout';
import { useAction } from '../hooks/useAction';
import { canEditCompany } from '../lib/roles';

const CLASSIFICATION_LABELS: Record<CustomerClassification, string> = {
  existing: 'Existing (RGI account before Teaky)',
  teaky_sold: 'Teaky-sold',
  rgi_sold: 'RGI-sold',
};

export default function PortalDetailPage() {
  const { portalId } = useParams<{ portalId: string }>();
  const navigate = useNavigate();
  const [portal, setPortal] = useState<Portal | null>(null);
  const [classification, setClassification] = useState<CustomerClassification | ''>('');
  const [shareRate, setShareRate] = useState('');
  // Cause 8 (30 Oct 2026): classification and share rate are set once and
  // cannot be changed in place, so the form restates the exact values and
  // asks again before committing them.
  const [confirmingSetOnce, setConfirmingSetOnce] = useState(false);
  const [setOnceError, setSetOnceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('end_user');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  // O7: switching customer email takes a reason, on and off alike.
  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [emailReason, setEmailReason] = useState('');
  const [duplicateLocation, setDuplicateLocation] = useState('');
  const [duplicateSubdomain, setDuplicateSubdomain] = useState('');

  useEffect(() => {
    if (!portalId) return;
    getPortal(portalId)
      .then(setPortal)
      .catch(() => setError('Portal not found'))
      .finally(() => setLoading(false));
    listPortalInvitations(portalId)
      .then(setInvitations)
      .catch(() => {});
  }, [portalId]);

  const handlePublish = async () => {
    if (!portalId) return;
    setPublishing(true);
    try {
      const updated = await publishPortal(portalId);
      setPortal(updated);
    } catch {
      setError('Failed to publish portal');
    } finally {
      setPublishing(false);
    }
  };

  const setOnce = useAction(
    'Classification and share rate',
    (id: string, data: { customer_classification?: CustomerClassification; revenue_share_rate?: number }) =>
      updatePortal(id, data),
    { success: 'Classification and share rate set' },
  );

  // O7 (Clayton, 7 Dec 2026): customer email is off unless a person turns it on.
  const customerEmail = useAction(
    'Customer email',
    (id: string, on: boolean, reason: string) => setPortalCustomerEmail(id, on, reason),
    {
      success: (updated: Portal) =>
        updated.customer_email_enabled
          ? 'Customers of this portal now get order and proof emails'
          : 'Customers of this portal get no order or proof emails',
    },
  );

  const duplicate = useAction(
    'Duplicate portal',
    (id: string) =>
      duplicatePortal(id, {
        location_name: duplicateLocation,
        custom_subdomain: duplicateSubdomain || null,
      }),
    { success: false }, // the new portal's page is the confirmation
  );
  const duplicating = duplicate.pending;

  const handleDuplicate = async () => {
    if (!portalId || !duplicateLocation.trim()) return;
    const newPortal = await duplicate.run(portalId);
    if (!newPortal) return;
    setShowDuplicateModal(false);
    setDuplicateLocation('');
    setDuplicateSubdomain('');
    navigate(`/portals/${newPortal.id}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-red-600">{error || 'Portal not found'}</p>
        <Link to="/portals" className="mt-2 text-sm text-teak-dark hover:text-teak">
          Back to portals
        </Link>
      </div>
    );
  }

  const statusColor: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    draft: 'bg-yellow-100 text-yellow-800',
    paused: 'bg-gray-100 text-gray-800',
    archived: 'bg-red-100 text-red-800',
  };

  return (
    <SplitScreenLayout
      leftContent={
        <div className="space-y-6">
          <Breadcrumbs items={[
            { label: 'Dashboard', to: '/dashboard' },
            { label: 'Portals', to: '/portals' },
            { label: portal.name },
          ]} />
          {/* Header */}
          <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-xl font-bold text-brand-dark">{portal.name}</h2>
        </div>
        <div className="flex items-center gap-3">
          {/* Open storefront button */}
          <a
            href={`/p/${portal.slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-teak to-teak-dark px-4 py-2 text-sm font-medium text-white shadow-sm hover:shadow-md transition"
          >
            <span>🌐</span>
            Open storefront
          </a>

          {portal.is_template && (
            <button
              onClick={() => setShowDuplicateModal(true)}
              className="rounded-md border border-purple-600 bg-purple-50 px-4 py-2 text-sm font-medium text-purple-700 hover:bg-purple-100"
            >
              + Duplicate for New Location
            </button>
          )}
          {portal.status === 'draft' && (
            <button
              onClick={handlePublish}
              disabled={publishing}
              className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              {publishing ? 'Publishing...' : 'Publish'}
            </button>
          )}
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor[portal.status] ?? 'bg-gray-100 text-gray-800'}`}
          >
            {portal.status}
          </span>
        </div>
      </div>

      {/* Duplicate Modal */}
      {showDuplicateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">Duplicate Portal</h3>
            <p className="mt-2 text-sm text-gray-600">
              Create a new portal for a different location based on: <strong>{portal.name}</strong>
            </p>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Location Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={duplicateLocation}
                  onChange={(e) => setDuplicateLocation(e.target.value)}
                  placeholder="e.g., Downtown Seattle"
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-teak focus:outline-none focus:ring-teak sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Custom Subdomain <span className="text-gray-400">(optional)</span>
                </label>
                <div className="mt-1 flex items-center gap-1">
                  <span className="text-sm text-gray-500">app.teakygrove.com/p/</span>
                  <input
                    type="text"
                    value={duplicateSubdomain}
                    onChange={(e) =>
                      setDuplicateSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                    }
                    placeholder="auto-generated"
                    className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-teak focus:outline-none focus:ring-teak sm:text-sm"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-400">Leave blank to auto-generate from location name</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowDuplicateModal(false);
                  setDuplicateLocation('');
                  setDuplicateSubdomain('');
                }}
                disabled={duplicating}
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDuplicate}
                disabled={duplicating || !duplicateLocation.trim()}
                className="inline-flex items-center gap-2 rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50"
              >
                {duplicating && <Spinner className="h-4 w-4 text-white" />}
                Duplicate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Info Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Portal Details */}
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Details</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Slug</dt>
              <dd className="font-mono text-gray-900">{portal.slug}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Type</dt>
              <dd className="text-gray-900">{portal.type}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Created Via</dt>
              <dd className="text-gray-900">{portal.created_via}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Approval</dt>
              <dd className="text-gray-900">
                {portal.approval_workflow === 'none' ? 'None (orders go straight to the printer)' : `${portal.approval_workflow.replace(/_/g, ' ')} — not yet enforced`}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Self-Registration</dt>
              <dd className="text-gray-900">{portal.self_registration ? 'Yes' : 'No'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Require PO</dt>
              <dd className="text-gray-900">{portal.require_po ? 'Yes' : 'No'}</dd>
            </div>
            {/* Fable on fe #192: shown only when the backend sends the field
                (#413); an older backend has no switch to turn. */}
            {portal.customer_email_enabled !== undefined && (
            <div className="flex items-start justify-between gap-3">
              <dt className="text-gray-500">
                <span>Email customers about their orders</span>
                <p className="text-xs text-gray-400" data-testid="customer-email-help">
                  The order confirmation and the proof-ready email. Invitations and password resets always go.
                </p>
              </dt>
              <dd className="flex flex-col items-end gap-2 text-gray-900">
                <span data-testid="customer-email-state">
                  {portal.customer_email_enabled ? 'On' : 'Off'}
                </span>
                {/* Fable on fe #192: the control only for the roles the server
                    takes (settings:manage); the state is everyone's to read. */}
                {!canEditCompany() ? null : !emailFormOpen ? (
                  <button
                    type="button"
                    data-testid="customer-email-open"
                    onClick={() => {
                      setEmailReason('');
                      setEmailFormOpen(true);
                    }}
                    className="text-sm text-teak-dark underline"
                  >
                    {portal.customer_email_enabled ? 'Turn off…' : 'Turn on…'}
                  </button>
                ) : (
                  <div className="flex flex-col items-end gap-1" data-testid="customer-email-form">
                    <input
                      aria-label="Reason"
                      value={emailReason}
                      onChange={(e) => setEmailReason(e.target.value)}
                      placeholder="Why (kept with your name)"
                      className="w-56 rounded border border-gray-300 px-2 py-1 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-testid="customer-email-send"
                        disabled={customerEmail.pending || emailReason.trim().length < 3}
                        onClick={async () => {
                          const updated = await customerEmail.run(
                            portal.id,
                            !portal.customer_email_enabled,
                            emailReason.trim(),
                          );
                          if (updated) {
                            setPortal(updated);
                            setEmailFormOpen(false);
                          }
                        }}
                        className="rounded bg-teak-dark px-2 py-1 text-xs font-medium text-white disabled:opacity-50"
                      >
                        {portal.customer_email_enabled ? 'Turn customer email off' : 'Turn customer email on'}
                      </button>
                      <button type="button" onClick={() => setEmailFormOpen(false)} className="text-xs text-gray-600 underline">
                        Cancel
                      </button>
                    </div>
                    {emailReason.trim().length < 3 ? (
                      <span data-testid="customer-email-why" className="text-xs text-gray-500">
                        Add a short reason (3 characters or more).
                      </span>
                    ) : null}
                  </div>
                )}
              </dd>
            </div>
            )}
            <div className="flex justify-between">
              <dt className="text-gray-500">Customer classification</dt>
              <dd className="text-gray-900">
                {portal.customer_classification
                  ? CLASSIFICATION_LABELS[portal.customer_classification]
                  : 'not set'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Revenue share rate</dt>
              <dd className="text-gray-900">
                {portal.revenue_share_rate != null
                  ? `${(Number(portal.revenue_share_rate) * 100).toFixed(0)}%`
                  : 'not set'}
              </dd>
            </div>
          </dl>
          {(!portal.customer_classification || portal.revenue_share_rate == null) && !confirmingSetOnce && (
            <form
              className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                setSetOnceError(null);
                const settingClassification = Boolean(classification) && !portal.customer_classification;
                const settingRate = shareRate.trim() !== '' && portal.revenue_share_rate == null;
                if (!settingClassification && !settingRate) {
                  setSetOnceError('Choose a classification or enter a share rate first.');
                  return;
                }
                if (settingRate) {
                  const rate = Number(shareRate);
                  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
                    setSetOnceError('The share rate is a percentage from 0 to 100.');
                    return;
                  }
                }
                setConfirmingSetOnce(true);
              }}
            >
              {!portal.customer_classification && (
                <label className="text-xs font-medium text-gray-500">
                  Classification
                  <select
                    value={classification}
                    onChange={(e) => setClassification(e.target.value as CustomerClassification | '')}
                    className="mt-1 block rounded border border-gray-300 px-2 py-1 text-sm"
                  >
                    <option value="">Choose…</option>
                    <option value="existing">Existing (RGI account before Teaky)</option>
                    <option value="teaky_sold">Teaky-sold</option>
                    <option value="rgi_sold">RGI-sold</option>
                  </select>
                </label>
              )}
              {portal.revenue_share_rate == null && (
                <label className="text-xs font-medium text-gray-500">
                  Share rate (%)
                  <input
                    inputMode="decimal"
                    value={shareRate}
                    onChange={(e) => setShareRate(e.target.value)}
                    className="mt-1 block w-24 rounded border border-gray-300 px-2 py-1 text-sm"
                  />
                </label>
              )}
              <button
                type="submit"
                className="rounded-md bg-teak-dark px-3 py-1.5 text-sm font-medium text-white hover:bg-teak"
              >
                Set once
              </button>
              <span className="text-xs text-gray-500">
                These cannot be changed in place afterwards.
              </span>
              {setOnceError && <span className="text-xs text-red-600">{setOnceError}</span>}
            </form>
          )}
          {confirmingSetOnce && (
            <div
              role="group"
              aria-labelledby="set-once-heading"
              className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
            >
              <p id="set-once-heading" className="font-semibold">
                Set once, for {portal.name}. This cannot be changed in place afterwards.
              </p>
              <dl className="mt-2 space-y-1">
                {classification && !portal.customer_classification && (
                  <div className="flex gap-2">
                    <dt className="text-amber-800">Classification:</dt>
                    <dd className="font-medium">{CLASSIFICATION_LABELS[classification]}</dd>
                  </div>
                )}
                {shareRate.trim() !== '' && portal.revenue_share_rate == null && (
                  <div className="flex gap-2">
                    <dt className="text-amber-800">Revenue share rate:</dt>
                    <dd className="font-medium">{Number(shareRate)}%</dd>
                  </div>
                )}
              </dl>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={setOnce.pending}
                  onClick={async () => {
                    const updated = await setOnce.run(portal.id, {
                      ...(classification && !portal.customer_classification
                        ? { customer_classification: classification }
                        : {}),
                      ...(shareRate.trim() !== '' && portal.revenue_share_rate == null
                        ? { revenue_share_rate: Number(shareRate) / 100 }
                        : {}),
                    });
                    if (!updated) return;
                    setPortal(updated);
                    setConfirmingSetOnce(false);
                  }}
                  className="rounded-md bg-teak-dark px-3 py-1.5 text-sm font-medium text-white hover:bg-teak disabled:opacity-50"
                >
                  {setOnce.pending ? 'Setting…' : 'Confirm — set once'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingSetOnce(false)}
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Go back
                </button>
                {setOnce.error && <span className="text-xs text-red-600">{setOnce.error}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Branding */}
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Branding</h3>
          <div className="mt-3 space-y-3">
            {portal.brand_config?.logo_url && (
              <div>
                <p className="text-xs text-gray-500">Logo</p>
                <AuthedImage
                  src={portal.brand_config.logo_url}
                  alt="Portal logo"
                  className="mt-1 h-10 w-auto object-contain rounded border p-0.5"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
            )}
            <div>
              <p className="text-xs text-gray-500">Colors</p>
              <div className="mt-1 flex gap-2">
                {[
                  portal.brand_config?.primary_color,
                  portal.brand_config?.secondary_color,
                  portal.brand_config?.accent_color,
                ]
                  .filter(Boolean)
                  .map((color, i) => (
                    <div
                      key={i}
                      className="h-8 w-8 rounded-full border border-gray-300"
                      style={{ backgroundColor: color! }}
                      title={color!}
                    />
                  ))}
                {![
                  portal.brand_config?.primary_color,
                  portal.brand_config?.secondary_color,
                  portal.brand_config?.accent_color,
                ].some(Boolean) && (
                  <span className="text-sm text-gray-400">No colors configured</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <Link
          to={`/portals/${portal.id}/products`}
          className="rounded-md bg-teak-dark px-4 py-2 text-sm font-medium text-white hover:bg-teak"
        >
          Manage Products
        </Link>
        {portal.status === 'active' && (
          <Link
            to={`/p/${portal.slug}`}
            target="_blank"
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Open storefront &rarr;
          </Link>
        )}
      </div>

      {/* Invite Users */}
      <div className="rounded-lg border border-gray-200 bg-white p-5">
        <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">
          Invite Users
        </h3>
        <form
          className="mt-3 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!portalId || !inviteEmail.trim()) return;
            setInviting(true);
            setInviteError('');
            try {
              const inv = await invitePortalUser(portalId, inviteEmail, inviteRole);
              setInvitations((prev) => [inv, ...prev]);
              setInviteEmail('');
            } catch {
              setInviteError('Failed to send invitation');
            } finally {
              setInviting(false);
            }
          }}
        >
          <input
            type="email"
            placeholder="user@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-teak focus:outline-none focus:ring-1 focus:ring-teak"
            required
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          >
            <option value="end_user">End User</option>
            <option value="portal_admin">Portal Admin</option>
          </select>
          <button
            type="submit"
            disabled={inviting}
            className="rounded-md bg-teak-dark px-4 py-1.5 text-sm font-medium text-white hover:bg-teak disabled:opacity-50"
          >
            {inviting ? 'Sending...' : 'Invite'}
          </button>
        </form>
        {inviteError && (
          <p className="mt-2 text-xs text-red-600">{inviteError}</p>
        )}

        {invitations.length > 0 && (
          <div className="mt-4">
            <h4 className="text-xs font-medium text-gray-500 uppercase">
              Pending Invitations
            </h4>
            <div className="mt-2 space-y-1">
              {invitations
                .filter((inv) => !inv.accepted_at && !inv.revoked_at)
                .map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded border border-gray-100 px-3 py-1.5 text-sm"
                  >
                    <span className="text-gray-700">{inv.invited_email}</span>
                    <span className="text-xs text-gray-400">
                      {inv.role.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
        </div>
      }
      previewUrl={`/p/${portal.slug}`}
      portalSlug={portal.slug}
    />
  );
}
