import React, { useState, useEffect, useRef } from 'react';
import { Routes, Route, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Edit, Trash2, Eye, EyeOff, Pin, Newspaper, Save, ChevronLeft, Upload, Image as ImageIcon, X, Loader2, RefreshCw, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import { newsService } from '../../services';
import { Button, Input, Textarea, Toggle, EmptyState, Spinner, Card } from '../../components/ui';
import { NEWS_CATEGORIES } from '../../constants';
import { slugify, formatDate } from '../../utils';
import api from '../../lib/api';
import { getSocket } from '../../lib/socket';
import type { NewsArticle, NewsCategory } from '../../types';

const NEWS_CAT_OPTIONS = Object.entries(NEWS_CATEGORIES).map(([val, { label }]) => ({ value: val, label }));

type NewsForm = {
  title: string; category: NewsCategory; excerpt: string;
  content: string; cover_image: string; is_published: boolean; is_pinned: boolean;
};

function NewsList() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: articles = [], isLoading } = useQuery({
    queryKey: ['admin-news'],
    queryFn: () => newsService.adminGetAll(),
  });

  useEffect(() => {
    const socket = getSocket();
    const handleNewsUpdate = () => {
      qc.invalidateQueries({ queryKey: ['admin-news'] });
    };
    socket.on('news:update', handleNewsUpdate);
    socket.on('admin:update', (data: any) => {
      if (data?.entity === 'news') {
        qc.invalidateQueries({ queryKey: ['admin-news'] });
      }
    });
    return () => {
      socket.off('news:update', handleNewsUpdate);
    };
  }, [qc]);

  const togglePublish = useMutation({
    mutationFn: ({ id, val }: { id: string; val: boolean }) =>
      newsService.update(id, { is_published: val, published_at: val ? new Date().toISOString() : null }),
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ['admin-news'] });
      toast.success(v.val ? '✓ Article published!' : 'Article unpublished.');
    },
  });

  const togglePin = useMutation({
    mutationFn: ({ id, val }: { id: string; val: boolean }) =>
      newsService.update(id, { is_pinned: val }),
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ['admin-news'] });
      toast.success(v.val ? '📌 Article pinned!' : 'Article unpinned.');
    },
  });

  const deleteArticle = useMutation({
    mutationFn: (id: string) => newsService.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-news'] }); toast.success('Article deleted.'); },
  });

  const syncFeeds = useMutation({
    mutationFn: () => newsService.syncNews(),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-news'] });
      toast.success(`✓ Synchronized! ${data?.count ?? 0} articles updated from live feeds.`);
    },
    onError: () => {
      toast.error('Failed to sync live news feeds.');
    },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Crop Advisories</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {articles.filter((a) => a.is_published).length} published · {articles.length} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={<RefreshCw className={`w-4 h-4 ${syncFeeds.isPending ? 'animate-spin' : ''}`} />}
            onClick={() => syncFeeds.mutate()}
            disabled={syncFeeds.isPending}
          >
            {syncFeeds.isPending ? 'Syncing...' : 'Sync Live Feeds'}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : articles.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Newspaper className="w-7 h-7" />}
            title="No Articles Yet"
            subtitle="Create news articles and crop advisories for your customers."
            action={<Button icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/admin/news/new')}>Create First Article</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {articles.map((a: NewsArticle) => {
            const catInfo = NEWS_CATEGORIES[a.category];
            return (
              <div key={a.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex gap-4 flex-1 min-w-0">
                    {a.cover_image && (
                      <img src={a.cover_image} alt={a.title}
                        className="w-16 h-16 rounded-xl object-cover bg-gray-100 flex-shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {a.is_pinned && <span className="text-xs font-semibold text-amber-600">📌 Pinned</span>}
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${catInfo?.color ?? 'bg-gray-100 text-gray-600'}`}>
                          {catInfo?.label ?? a.category}
                        </span>
                      </div>
                      <h3 className="font-bold text-gray-900 truncate">{a.title}</h3>
                      {a.excerpt && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{a.excerpt}</p>}
                      <p className="text-xs text-gray-400 mt-1">
                        {a.is_published ? `Published ${a.published_at ? formatDate(a.published_at) : ''}` : 'Draft'}
                        {' · '}{a.views_count} views
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => togglePin.mutate({ id: a.id, val: !a.is_pinned })}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border transition-colors ${
                        a.is_pinned ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' : 'bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200'
                      }`}>
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => togglePublish.mutate({ id: a.id, val: !a.is_published })}
                      className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border transition-colors ${
                        a.is_published ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                      }`}>
                      {a.is_published ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      {a.is_published ? 'Live' : 'Draft'}
                    </button>
                    {a.source_url && (
                      <a
                        href={a.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="View Original Source Article"
                        className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-emerald-50 text-emerald-600 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button onClick={() => { if (window.confirm('Delete this article?')) deleteArticle.mutate(a.id); }}
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NewsFormPage({ articleId }: { articleId?: string }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const isEdit = Boolean(articleId);

  const { data: existing, isLoading } = useQuery({
    queryKey: ['admin-article', articleId],
    queryFn: () => newsService.adminGetAll().then((all) => all.find((a) => a.id === articleId) ?? null),
    enabled: isEdit,
  });

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<NewsForm>({
    mode: 'onTouched',
    defaultValues: {
      title: '', category: 'ecocrisp_updates', excerpt: '',
      content: '', cover_image: '', is_published: false, is_pinned: false,
    },
    values: existing ? {
      title: existing.title, category: existing.category,
      excerpt: existing.excerpt, content: existing.content,
      cover_image: existing.cover_image ?? '', is_published: existing.is_published,
      is_pinned: existing.is_pinned,
    } : undefined,
  });

  const watchPublished = watch('is_published');
  const watchPinned = watch('is_pinned');
  const watchImage = watch('cover_image');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image size must be less than 10MB.');
      return;
    }

    const formData = new FormData();
    formData.append('image', file);

    setIsUploading(true);
    try {
      const { data } = await api.post('/news/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (data?.data?.imageUrl) {
        setValue('cover_image', data.data.imageUrl, { shouldValidate: true, shouldDirty: true });
        toast.success('Cover image uploaded successfully!');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Image upload failed.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const onSubmit = async (data: NewsForm) => {
    try {
      const payload = {
        ...data,
        slug: isEdit ? existing?.slug : slugify(data.title),
        published_at: data.is_published ? new Date().toISOString() : null,
      };
      if (isEdit && articleId) {
        await newsService.update(articleId, payload);
      } else {
        await newsService.create(payload);
      }
      qc.invalidateQueries({ queryKey: ['admin-news'] });
      qc.invalidateQueries({ queryKey: ['news'] });
      toast.success(isEdit ? '✓ Article updated!' : '✓ Article created!');
      navigate('/admin/news');
    } catch (err: unknown) {
      toast.error((err as Error).message ?? 'Failed to save article.');
    }
  };

  if (isEdit && isLoading) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>;

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div className="flex items-center gap-3 mb-6">
        <button type="button" onClick={() => navigate('/admin/news')}
          className="w-8 h-8 flex items-center justify-center rounded-xl border border-gray-200 hover:bg-gray-50">
          <ChevronLeft className="w-4 h-4 text-gray-500" />
        </button>
        <h1 className="text-xl font-bold text-gray-900">{isEdit ? 'Edit Article' : 'Create Article'}</h1>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <h2 className="font-bold text-gray-900 mb-5">Article Content</h2>
            <div className="space-y-4">
              <Input
                label="Title *"
                placeholder="Article title..."
                error={errors.title?.message}
                {...register('title', { required: 'Article title is required' })}
              />
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Category</label>
                <select {...register('category')}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white">
                  {NEWS_CAT_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <Textarea label="Excerpt (Short Summary)" rows={2}
                placeholder="Brief summary shown in the news listing..." {...register('excerpt')} />
              <Textarea
                label="Full Content *"
                rows={12}
                placeholder="Full article content. You can use plain text or Markdown..."
                error={errors.content?.message}
                {...register('content', { required: 'Full content is required' })}
              />
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="font-bold text-gray-900 mb-4">Publishing</h2>
            <div className="space-y-4">
              <Toggle value={watchPublished} onChange={() => setValue('is_published', !watchPublished)}
                label="Published" description="Visible to customers" />
              <Toggle value={watchPinned} onChange={() => setValue('is_pinned', !watchPinned)}
                label="Pinned" description="Show at the top of news feed" />
            </div>
            <div className={`mt-4 rounded-xl px-3 py-2.5 text-xs ${
              watchPublished ? 'bg-green-50 border border-green-100 text-green-700' : 'bg-gray-50 border border-gray-100 text-gray-500'
            }`}>
              {watchPublished ? '✓ Live on customer news page' : '○ Hidden from customers'}
            </div>
          </Card>

          <Card>
            <h2 className="font-bold text-gray-900 mb-3">Cover Image</h2>
            
            {/* File Upload from PC */}
            <div className="mb-3">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="w-full flex flex-col items-center justify-center p-4 border-2 border-dashed border-green-200 hover:border-green-500 rounded-2xl bg-green-50/50 hover:bg-green-50 text-green-700 text-xs font-semibold gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-green-600" />
                    <span>Uploading image from your device...</span>
                  </>
                ) : (
                  <>
                    <div className="w-8 h-8 rounded-xl bg-green-100 flex items-center justify-center text-green-700">
                      <Upload className="w-4 h-4" />
                    </div>
                    <span>Click to Upload Image from Computer</span>
                    <span className="text-[10px] text-gray-400 font-normal">PNG, JPG, WEBP up to 10MB</span>
                  </>
                )}
              </button>
            </div>

            <div className="relative flex py-1 items-center mb-3">
              <div className="flex-grow border-t border-gray-200"></div>
              <span className="flex-shrink mx-2 text-[11px] text-gray-400 font-medium uppercase">Or image URL</span>
              <div className="flex-grow border-t border-gray-200"></div>
            </div>

            <Input label="Image URL" placeholder="https://..." {...register('cover_image')} />

            {watchImage && (
              <div className="mt-3 relative rounded-xl overflow-hidden border border-gray-100 h-36 bg-gray-50 group">
                <img src={watchImage} alt="Preview" className="w-full h-full object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                <button
                  type="button"
                  onClick={() => setValue('cover_image', '')}
                  className="absolute top-2 right-2 w-7 h-7 bg-black/60 hover:bg-black/80 text-white rounded-full flex items-center justify-center shadow-sm opacity-90 transition-opacity"
                  title="Remove image"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </Card>

          <div className="space-y-2">
            <Button type="submit" fullWidth size="lg" loading={isSubmitting} icon={<Save className="w-4 h-4" />}>
              {isEdit ? 'Update Article' : 'Publish Article'}
            </Button>
            <Button type="button" variant="outline" fullWidth onClick={() => navigate('/admin/news')}>Cancel</Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function NewsFormWrapper() {
  const { articleId } = useParams<{ articleId: string }>();
  return <NewsFormPage articleId={articleId} />;
}

export default function AdminNews() {
  return (
    <Routes>
      <Route index element={<NewsList />} />
    </Routes>
  );
}

