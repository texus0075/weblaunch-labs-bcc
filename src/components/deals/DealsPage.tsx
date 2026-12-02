import { useMemo, useState } from 'react';
import { Briefcase, Handshake, Plus } from '@phosphor-icons/react';
import { formatDateShort, formatINR } from '../../lib/format';
import type { DealRecord, WebsitePackage } from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';

interface DealsPageProps {
  deals: DealRecord[];
  packages: WebsitePackage[];
  onNewDeal: () => void;
  onOpenProject: (projectId: string) => void;
}

export function DealsPage({ deals, packages, onNewDeal, onOpenProject }: DealsPageProps) {
  const [packageFilter, setPackageFilter] = useState('all');
  const [search, setSearch] = useState('');

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals.filter((d) => {
      if (packageFilter !== 'all' && d.packageId !== packageFilter) return false;
      if (
        q &&
        !d.businessName.toLowerCase().includes(q) &&
        !d.contactPerson.toLowerCase().includes(q) &&
        !d.contactNumber.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [deals, packageFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Confirmed Deals</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Every deal tracks its chosen website package, negotiated price, delivery timeline, and connected project.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewDeal}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-sm font-semibold"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          Record Deal
        </button>
      </div>

      {/* Package Tier Overview Cards (NO revenue aggregation!) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {packages.map((pkg) => {
          const count = deals.filter((d) => d.packageId === pkg.id).length;
          return (
            <div key={pkg.id} className="wll-surface rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {pkg.name}
                </span>
                <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                  {formatINR(pkg.price)}
                </span>
              </div>
              <p className="text-2xl font-bold font-mono">{count}</p>
              <p className="text-[11px] text-slate-500">deals on this plan</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search business, contact, phone..."
          aria-label="Search deals"
          className="wll-input text-xs w-64"
        />
        <select
          aria-label="Filter deals by website package"
          value={packageFilter}
          onChange={(e) => setPackageFilter(e.target.value)}
          className="wll-input text-xs w-56"
        >
          <option value="all">All Website Packages</option>
          {packages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({formatINR(p.price)})
            </option>
          ))}
        </select>
      </div>

      {filteredDeals.length === 0 ? (
        <EmptyState
          icon={<Handshake size={24} aria-hidden="true" />}
          title="No deals recorded yet"
          description="Convert an interested lead to Deal or click Record Deal to create a client project."
        />
      ) : (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="wll-table-region" tabIndex={0} role="region" aria-label="Deals table">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Client / Business</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Deal Date</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Package</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Agreed Price</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Payment Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Employee</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Expected Delivery</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Project</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDeals.map((deal) => (
                  <tr key={deal.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{deal.businessName}</p>
                      <p className="text-slate-500 font-mono">{deal.contactNumber}</p>
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {formatDateShort(deal.dealDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{deal.packageName}</p>
                      {deal.agreedPrice !== deal.packageListPrice && (
                        <p className="text-[11px] text-slate-500 font-mono">
                          Plan: {formatINR(deal.packageListPrice)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {formatINR(deal.agreedPrice)}
                    </td>
                    <td className="px-4 py-3 capitalize">{deal.paymentStatus.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3">{deal.assignedEmployeeName}</td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {formatDateShort(deal.expectedDeliveryDate)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenProject(deal.projectId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-2.5 py-1 font-medium"
                      >
                        <Briefcase size={13} aria-hidden="true" />
                        Open Project
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
