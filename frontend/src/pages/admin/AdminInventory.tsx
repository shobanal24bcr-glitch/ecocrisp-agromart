import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { productService } from '../../services';
import { EmptyState, Spinner, Card } from '../../components/ui';
import type { Product } from '../../types';

export default function AdminInventory() {
  const qc = useQueryClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => productService.adminGetAll(),
  });

  const updateStock = useMutation({
    mutationFn: ({ id, stock }: { id: string; stock: number }) =>
      productService.updateStock(id, stock),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-products'] });
      toast.success('✓ Stock updated! Customers see updated availability.');
      setEditId(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sorted = [...products].sort((a, b) => a.stock - b.stock);
  const good = products.filter((p) => p.stock >= (p.low_stock_alert ?? 50)).length;
  const low  = products.filter((p) => p.stock > 0 && p.stock < (p.low_stock_alert ?? 50)).length;
  const oos  = products.filter((p) => p.stock === 0).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Inventory Management</h1>
          <p className="text-sm text-gray-400 mt-0.5">Monitor and update stock levels across all products</p>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-green-50 border border-green-100 rounded-2xl p-5">
          <p className="text-sm font-medium text-green-700">Good Stock (50+ units)</p>
          <p className="text-3xl font-bold text-green-800 mt-1">{good}</p>
          <p className="text-xs text-green-600 mt-1">Products with adequate stock</p>
        </div>
        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5">
          <p className="text-sm font-medium text-amber-700">Low Stock (&lt; 50 units)</p>
          <p className="text-3xl font-bold text-amber-800 mt-1">{low}</p>
          <p className="text-xs text-amber-600 mt-1">Consider restocking soon</p>
        </div>
        <div className="bg-red-50 border border-red-100 rounded-2xl p-5">
          <p className="text-sm font-medium text-red-700">Out of Stock</p>
          <p className="text-3xl font-bold text-red-800 mt-1">{oos}</p>
          <p className="text-xs text-red-600 mt-1">Unavailable to customers</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : products.length === 0 ? (
        <Card><EmptyState icon={<Package className="w-7 h-7" />} title="No products to manage." subtitle="Add products first to manage inventory." /></Card>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['Product','Category','Current Stock','Status','Update Stock'].map((h) => (
                    <th key={h} className="text-left px-4 py-3 font-semibold text-xs uppercase tracking-wide text-gray-400 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {sorted.map((p: Product) => {
                  const img = p.images?.find((i) => i.is_primary)?.url ?? p.images?.[0]?.url;
                  return (
                    <tr key={p.id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img src={img ?? 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=60&h=60&fit=crop'}
                            alt={p.name} className="w-9 h-9 rounded-lg object-cover bg-gray-100 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="font-medium text-gray-800 truncate max-w-[160px]">{p.name}</p>
                            <p className="text-xs text-gray-400">{p.pack_size}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{p.category?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        {editId === p.id ? (
                          <div className="flex items-center gap-2">
                            <input type="number" value={editVal}
                              onChange={(e) => setEditVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') updateStock.mutate({ id: p.id, stock: Math.max(0, Number(editVal)) });
                                if (e.key === 'Escape') setEditId(null);
                              }}
                              className="w-20 border border-green-400 rounded-lg px-2 py-1.5 text-sm focus:outline-none" autoFocus />
                            <button onClick={() => updateStock.mutate({ id: p.id, stock: Math.max(0, Number(editVal)) })}
                              className="text-xs bg-green-600 text-white px-2.5 py-1.5 rounded-lg hover:bg-green-700 font-medium">Save</button>
                            <button onClick={() => setEditId(null)} className="text-xs text-gray-400 hover:text-gray-600">✕</button>
                          </div>
                        ) : (
                          <span className={`font-bold text-base ${p.stock === 0 ? 'text-red-600' : p.stock < 50 ? 'text-amber-600' : 'text-green-600'}`}>
                            {p.stock} units
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                          p.stock === 0 ? 'bg-red-50 text-red-700 border-red-100' :
                          p.stock < 50 ? 'bg-amber-50 text-amber-700 border-amber-100' :
                          'bg-green-50 text-green-700 border-green-100'
                        }`}>
                          {p.stock === 0 ? 'Out of Stock' : p.stock < 50 ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => { setEditId(p.id); setEditVal(String(p.stock)); }}
                          className="text-xs text-green-700 hover:underline font-medium flex items-center gap-1">
                          <Edit className="w-3 h-3" /> Update Stock
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
