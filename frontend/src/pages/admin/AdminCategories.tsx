import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Edit, Trash2, Layers, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { categoryService, productService } from '../../services';
import { Button, Input, Toggle, EmptyState, Spinner, Card } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { translateContent } from '../../utils';
import type { Category } from '../../types';

const ICON_OPTIONS = ['Leaf','Droplets','Sprout','Zap','Microscope','FlaskConical','Package','Star'];
const COLOR_OPTIONS = [
  { label: 'Green',  value: 'bg-green-50 text-green-700 border-green-200' },
  { label: 'Blue',   value: 'bg-blue-50 text-blue-700 border-blue-200' },
  { label: 'Amber',  value: 'bg-amber-50 text-amber-700 border-amber-200' },
  { label: 'Orange', value: 'bg-orange-50 text-orange-700 border-orange-200' },
  { label: 'Purple', value: 'bg-purple-50 text-purple-700 border-purple-200' },
  { label: 'Teal',   value: 'bg-teal-50 text-teal-700 border-teal-200' },
  { label: 'Red',    value: 'bg-red-50 text-red-700 border-red-200' },
];
const EMOJI_MAP: Record<string, string> = {
  Leaf:'🌿', Droplets:'💧', Sprout:'🌱', Zap:'⚡',
  Microscope:'🔬', FlaskConical:'🧪', Package:'📦', Star:'⭐',
};

type CatForm = {
  name: string; name_ta: string; description: string;
  desc_ta: string; icon: string; color_class: string; is_active: boolean;
};

export default function AdminCategories() {
  const qc = useQueryClient();
  const { lang } = useAuth();
  const isTa = lang === 'ta';
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<Category | null>(null);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories-all'],
    queryFn: () => categoryService.getAll(true),
  });
  const { data: products = [] } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => productService.adminGetAll(),
  });

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<CatForm>({
    mode: 'onTouched',
    defaultValues: { name:'', name_ta:'', description:'', desc_ta:'', icon:'Leaf', color_class: COLOR_OPTIONS[0].value, is_active: true },
  });
  const watchActive = watch('is_active');
  const watchIcon = watch('icon');

  const createMutation = useMutation({
    mutationFn: (data: CatForm) => categoryService.create(data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories-all'] }); toast.success(isTa ? '✓ வகை சேர்க்கப்பட்டது!' : '✓ Category added!'); setShowForm(false); reset(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: CatForm }) => categoryService.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories-all'] }); toast.success(isTa ? '✓ வகை புதுப்பிக்கப்பட்டது!' : '✓ Category updated!'); setShowForm(false); setEditTarget(null); reset(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, val }: { id: string; val: boolean }) => categoryService.update(id, { is_active: val }),
    onSuccess: (_, vars) => { qc.invalidateQueries({ queryKey: ['categories-all'] }); toast.success(vars.val ? (isTa ? 'வகை நேரலையில் வைக்கப்பட்டது!' : 'Category published!') : (isTa ? 'வகை மறைக்கப்பட்டது.' : 'Category hidden.')); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoryService.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories-all'] }); toast.success(isTa ? 'வகை நீக்கப்பட்டது.' : 'Category deleted.'); },
  });

  const openAdd = () => { reset({ name:'', name_ta:'', description:'', desc_ta:'', icon:'Leaf', color_class: COLOR_OPTIONS[0].value, is_active: true }); setEditTarget(null); setShowForm(true); };
  const openEdit = (c: Category) => { reset({ name: c.name, name_ta: c.name_ta, description: c.description, desc_ta: c.desc_ta, icon: c.icon, color_class: c.color_class, is_active: c.is_active }); setEditTarget(c); setShowForm(true); };

  const onSubmit = (data: CatForm) => {
    if (editTarget) updateMutation.mutate({ id: editTarget.id, data });
    else createMutation.mutate(data);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isTa ? 'வகைகள் மேலாண்மை' : 'Category Management'}
          </h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {categories.filter((c) => c.is_active).length} {isTa ? 'செயலில்' : 'active'} · {categories.length} {isTa ? 'மொத்தம்' : 'total'}
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={openAdd}>
          {isTa ? '+ வகை சேர்க்க' : 'Add Category'}
        </Button>
      </div>

      {showForm && (
        <Card className="mb-6">
          <h2 className="font-bold text-gray-900 mb-5">
            {editTarget ? (isTa ? 'வகையை திருத்து' : 'Edit Category') : (isTa ? 'புதிய வகை' : 'New Category')}
          </h2>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="grid sm:grid-cols-2 gap-4 mb-4">
              <Input
                label={isTa ? 'பெயர் (ஆங்கிலம்) *' : 'Name (English) *'}
                placeholder="e.g. Organic Fertilizer"
                error={errors.name?.message}
                {...register('name', { required: 'Category name is required' })}
              />
              <Input label={isTa ? 'பெயர் (தமிழ்)' : 'Name (Tamil)'} placeholder="தமிழ் பெயர்" {...register('name_ta')} />
              <Input label={isTa ? 'விளக்கம் (ஆங்கிலம்)' : 'Description (English)'} placeholder="Short subtitle" {...register('description')} />
              <Input label={isTa ? 'விளக்கம் (தமிழ்)' : 'Description (Tamil)'} placeholder="தமிழ் விளக்கம்" {...register('desc_ta')} />
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">{isTa ? 'சின்னம்' : 'Icon'}</label>
                <select {...register('icon')} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white">
                  {ICON_OPTIONS.map((i) => <option key={i} value={i}>{EMOJI_MAP[i]} {i}</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">{isTa ? 'வண்ண தீம்' : 'Color Theme'}</label>
                <select {...register('color_class')} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white">
                  {COLOR_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
            </div>
            <div className="mb-5">
              <Toggle value={watchActive} onChange={() => setValue('is_active', !watchActive)} label={isTa ? 'செயலில் (வாடிக்கையாளர்களுக்கு தெரியும்)' : 'Active (visible to customers)'} />
            </div>
            <div className="flex gap-3">
              <Button type="submit" loading={isSubmitting} icon={<Save className="w-4 h-4" />}>
                {isTa ? 'சேமி' : 'Save'}
              </Button>
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditTarget(null); reset(); }}>
                {isTa ? 'ரத்து செய்' : 'Cancel'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : categories.length === 0 ? (
        <Card><EmptyState icon={<Layers className="w-7 h-7" />} title={isTa ? 'வகைகள் எதுவும் இல்லை' : 'No Categories Yet'} action={<Button icon={<Plus className="w-4 h-4" />} onClick={openAdd}>{isTa ? '+ முதல் வகை சேர்க்க' : 'Add First Category'}</Button>} /></Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((c: Category) => {
            const productCount = products.filter((p) => p.category_id === c.id).length;
            const displayName = isTa ? (c.name_ta || translateContent(c.name, 'ta')) : c.name;
            const displayDesc = isTa ? (c.desc_ta || translateContent(c.description, 'ta')) : c.description;
            return (
              <div key={c.id} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl border ${c.color_class}`}>
                    {EMOJI_MAP[c.icon] ?? '🌿'}
                  </div>
                  <button
                    onClick={() => toggleActive.mutate({ id: c.id, val: !c.is_active })}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                      c.is_active ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                    }`}>
                    {c.is_active ? (isTa ? '● செயலில்' : '● Active') : (isTa ? '○ மறைக்கப்பட்டது' : '○ Hidden')}
                  </button>
                </div>
                <h3 className="font-bold text-gray-900">{displayName}</h3>
                {!isTa && c.name_ta && <p className="text-xs text-gray-400 mt-0.5">{c.name_ta}</p>}
                {displayDesc && <p className="text-xs text-gray-500 mt-1 mb-3">{displayDesc}</p>}
                <p className="text-xs text-green-600 font-semibold mb-4">
                  {productCount} {isTa ? 'தயாரிப்புகள்' : `product${productCount !== 1 ? 's' : ''}`}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => openEdit(c)} className="flex-1 border border-gray-200 rounded-xl py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 flex items-center justify-center gap-1.5 transition-colors">
                    <Edit className="w-3 h-3" /> {isTa ? 'திருத்து' : 'Edit'}
                  </button>
                  <button onClick={() => { if (window.confirm(isTa ? `"${displayName}" வகையை நீக்கவா?` : `Delete "${c.name}"?`)) deleteMutation.mutate(c.id); }}
                    className="w-8 h-8 flex items-center justify-center rounded-xl border border-gray-200 hover:bg-red-50 hover:text-red-500 transition-all"
                    title={isTa ? 'நீக்கு' : 'Delete'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
