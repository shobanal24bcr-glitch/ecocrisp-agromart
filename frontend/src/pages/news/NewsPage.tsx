import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Newspaper, Search, X, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { newsService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { T, NEWS_CATEGORIES } from '../../constants';
import { formatDate } from '../../utils';
import { EmptyState, Spinner, Button } from '../../components/ui';
import { getSocket } from '../../lib/socket';
import type { NewsArticle, NewsCategory } from '../../types';

export default function NewsPage() {
  const { lang } = useAuth();
  const t = T[lang];
  const [category, setCategory] = useState<NewsCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [isSyncing, setIsSyncing] = useState(false);
  const qc = useQueryClient();

  const handleSyncNews = async () => {
    setIsSyncing(true);
    try {
      await newsService.syncNews();
      qc.invalidateQueries({ queryKey: ['news'] });
      toast.success('Crop advisories updated!');
    } catch {
      toast.error('Failed to sync advisories.');
    } finally {
      setIsSyncing(false);
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ['news', category, search, page],
    queryFn: () => newsService.getArticles({
      category: category === 'all' ? undefined : category,
      search: search || undefined,
      page,
      limit: 9,
    }),
  });

  // Real-time live Advisories updates via Socket.io
  useEffect(() => {
    const socket = getSocket();

    const handleNewsChange = () => {
      qc.invalidateQueries({ queryKey: ['news'] });
    };

    socket.on('news:update', handleNewsChange);
    socket.on('admin:update', (event: any) => {
      if (event?.entity === 'news') {
        qc.invalidateQueries({ queryKey: ['news'] });
      }
    });

    return () => {
      socket.off('news:update', handleNewsChange);
    };
  }, [qc]);

  const articles = data?.data ?? [];
  const hasMore = data?.has_more ?? false;

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>{t.newsTitle}</h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Advisories
              </span>
            </div>
            <p className="text-gray-500 text-sm">Real-time government schemes and crop advisories for Tamil Nadu</p>
          </div>
          <button
            onClick={handleSyncNews}
            disabled={isSyncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors shadow-sm disabled:opacity-50 self-start sm:self-auto"
            title="Fetch latest updates from verified agricultural feeds"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Updating Advisories...' : 'Refresh Advisories'}
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center bg-white border border-gray-200 rounded-xl px-4 py-3 gap-2 shadow-sm mb-5">
          <Search className="w-4 h-4 text-gray-400" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search articles..." className="flex-1 text-sm focus:outline-none" />
          {search && <button onClick={() => setSearch('')}><X className="w-4 h-4 text-gray-400" /></button>}
        </div>

        {/* Category tabs */}
        <div className="flex gap-2 flex-wrap mb-8">
          <button onClick={() => { setCategory('all'); setPage(1); }}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all ${category === 'all' ? 'bg-green-700 text-white border-green-700' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'}`}>
            All
          </button>
          {(Object.entries(NEWS_CATEGORIES) as [NewsCategory, { label: string; color: string }][]).map(([key, { label }]) => (
            <button key={key} onClick={() => { setCategory(key); setPage(1); }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all ${category === key ? 'bg-green-700 text-white border-green-700' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'}`}>
              {label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" /></div>
        ) : articles.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100">
            <EmptyState icon={<Newspaper className="w-7 h-7" />} title="No advisories yet"
              subtitle="Government schemes and crop advisories will appear here." />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {articles.map((article: NewsArticle) => {
                const catInfo = NEWS_CATEGORIES[article.category];
                const destination = article.source_url || `/news/${article.slug}`;
                const isExternal = Boolean(article.source_url);

                return (
                  <div
                    key={article.id}
                    className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {article.cover_image ? (
                        <div className="h-44 overflow-hidden">
                          <img
                            src={article.cover_image}
                            alt={article.title}
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      ) : (
                        <div className="h-44 bg-gradient-to-br from-green-50 to-green-100 flex items-center justify-center">
                          <Newspaper className="w-10 h-10 text-green-300" />
                        </div>
                      )}
                      <div className="p-5">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          {article.is_pinned && <span className="text-xs font-semibold text-amber-600">📌</span>}
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${catInfo?.color ?? 'bg-gray-100 text-gray-600'}`}>
                            {catInfo?.label ?? article.category}
                          </span>
                          {article.source && (
                            <span className="text-[11px] font-medium text-gray-600 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded-full truncate max-w-[160px]">
                              {article.source}
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-gray-900 line-clamp-2 mb-2 leading-snug">
                          {article.title}
                        </h3>
                        {article.excerpt && (
                          <p className="text-sm text-gray-500 line-clamp-3 leading-relaxed mb-3">{article.excerpt}</p>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs">
                      <span className="text-gray-400">{article.published_at ? formatDate(article.published_at) : ''}</span>
                      <a
                        href={destination}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-1.5 font-bold text-green-800 bg-green-50 hover:bg-green-100 border border-green-200 px-3.5 py-1.5 rounded-xl transition-all shadow-2xs hover:shadow-xs"
                      >
                        Read More {isExternal ? '↗' : '→'}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
            {(hasMore || page > 1) && (
              <div className="flex justify-center gap-3 mt-10">
                {page > 1 && (
                  <Button variant="outline" onClick={() => setPage(page - 1)}>← Previous</Button>
                )}
                {hasMore && (
                  <Button onClick={() => setPage(page + 1)}>Load More →</Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
