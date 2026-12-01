import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { bulkRequestService } from '../../services';
import { EmptyState, Spinner, Card } from '../../components/ui';
import { formatDate, formatPrice } from '../../utils';
import type { BulkRequest, BulkRequestStatus } from '../../types';

const STATUS_OPTIONS: { val: BulkRequestStatus; label: string }[] = [
  { val: 'pending',   label: 'Pending'   },
  { val: 'contacted', label: 'Contacted' },
  { val: 'quoted',    label: 'Quoted'    },
  { val: 'closed',    label: 'Closed'    },
];

const STATUS_COLORS: Record<BulkRequestStatus, string> = {
  pending:   'bg-amber-50 text-amber-700 border-amber-200',
  contacted: 'bg-blue-50 text-blue-700 border-blue-200',
  quoted:    'bg-purple-50 text-purple-700 border-purple-200',
  closed:    'bg-gray-100 text-gray-600 border-gray-200',
};

export default function AdminBulkRequests() {
  const qc = useQueryClient();

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['admin-bulk'],
    queryFn: () => bulkRequestService.adminGetAll(),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: BulkRequestStatus }) =>
      bulkRequestService.updateStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-bulk'] });
      toast.success('✓ Bulk request status updated.');
    },
  });

  const pending = requests.filter((r) => r.status === 'pending').length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Bulk Order Requests</h1>
          <p className="text-sm text-gray-400 mt-0.5">{pending} pending · {requests.length} total</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="w-7 h-7" />}
            title="No Bulk Requests Yet"
            subtitle="Farmer bulk purchase requests will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {[...requests].reverse().map((r: BulkRequest) => (
            <div key={r.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="font-bold text-base text-gray-900">{r.product}</span>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_COLORS[r.status]}`}>
                      {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                    </span>
                    {r.order_amount && (
                      <span className="text-xs font-bold text-green-800 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full">
                        Amount: {formatPrice(r.order_amount)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 text-sm">
                    <p><span className="text-gray-400">Customer Name: </span><span className="font-semibold text-gray-900">{r.name || 'Registered Customer'}</span></p>
                    <p><span className="text-gray-400">Quantity: </span><span className="font-medium text-gray-800">{r.quantity}</span></p>
                    <p><span className="text-gray-400">Contact Phone: </span><a href={`tel:${r.contact}`} className="font-medium text-green-700 hover:underline">{r.contact}</a></p>
                    {r.email && (
                      <p>
                        <span className="text-gray-400">Email Address: </span>
                        <a
                          href={`mailto:${r.email}?subject=${encodeURIComponent(`VELAN TRADERS - ECOCRISP AGROMART Bulk Order - ${r.product}`)}`}
                          className="text-blue-600 font-medium hover:underline"
                        >
                          {r.email}
                        </a>
                      </p>
                    )}
                    {r.delivery_district && (
                      <p><span className="text-gray-400">Delivery District: </span><span className="font-medium text-gray-800">{r.delivery_district}</span></p>
                    )}
                    {r.notes && <p><span className="text-gray-400">Customer Notes: </span><span className="text-gray-600 bg-gray-50 px-2 py-0.5 rounded">{r.notes}</span></p>}
                    <p className="text-xs text-gray-400 pt-1">Request Date: {formatDate(r.created_at)}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 flex-shrink-0">
                  <select
                    value={r.status}
                    onChange={(e) => updateStatus.mutate({ id: r.id, status: e.target.value as BulkRequestStatus })}
                    className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500 bg-white cursor-pointer"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.val} value={s.val}>{s.label}</option>
                    ))}
                  </select>
                  {r.email && (
                    <a
                      href={`mailto:${r.email}?subject=${encodeURIComponent(`EcoCrisp Bulk Order Request - ${r.product}`)}`}
                      className="text-center text-xs bg-blue-50 border border-blue-200 text-blue-700 rounded-xl px-4 py-2 hover:bg-blue-100 transition-colors font-medium flex items-center justify-center gap-1.5"
                    >
                      ✉ Send Email
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
