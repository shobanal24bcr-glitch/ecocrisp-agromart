import React, { useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Bookmark, Calendar, Eye, Newspaper, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import { newsService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { NEWS_CATEGORIES } from '../../constants';
import { formatDate } from '../../utils';
import { EmptyState, Spinner, Button } from '../../components/ui';
import { getSocket } from '../../lib/socket';

export default function ArticleDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: article, isLoading } = useQuery({
    queryKey: ['article', slug],
    queryFn: () => newsService.getBySlug(slug!),
    enabled: Boolean(slug),
  });

  // Real-time article update via Socket.io
  useEffect(() => {
    const socket = getSocket();

    const handleNewsChange = (event: any) => {
      if (event?.article?.slug === slug || event?.id === article?.id) {
        qc.invalidateQueries({ queryKey: ['article', slug] });
      }
    };

    socket.on('news:update', handleNewsChange);
    return () => {
      socket.off('news:update', handleNewsChange);
    };
  }, [slug, article?.id, qc]);


  const bookmarkMutation = useMutation({
    mutationFn: () => newsService.toggleBookmark(article!.id, user!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['article', slug] });
      toast.success('Bookmark updated!');
    },
  });

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Spinner size="lg" /></div>;
  if (!article) return (
    <div className="min-h-screen flex items-center justify-center">
      <EmptyState icon={<Newspaper className="w-7 h-7" />} title="Article not found"
        action={<Button onClick={() => navigate('/news')}>Back to News</Button>} />
    </div>
  );

  const catInfo = NEWS_CATEGORIES[article.category];

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <Link to="/news" className="flex items-center gap-1.5 text-gray-400 hover:text-gray-700 mb-6 text-sm">
          <ChevronLeft className="w-4 h-4" /> Back to News
        </Link>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          {article.cover_image && (
            <img src={article.cover_image} alt={article.title} className="w-full h-64 object-cover" />
          )}
          <div className="p-6 sm:p-8">
            {/* Meta */}
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${catInfo?.color ?? 'bg-gray-100 text-gray-600'}`}>
                {catInfo?.label ?? article.category}
              </span>
              {article.source && (
                <span className="text-xs font-medium text-gray-600 bg-gray-100 border border-gray-200 px-2.5 py-1 rounded-full">
                  {article.source}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-gray-400">
                <Calendar className="w-3 h-3" /> {article.published_at ? formatDate(article.published_at) : ''}
              </span>
              <span className="flex items-center gap-1 text-xs text-gray-400">
                <Eye className="w-3 h-3" /> {article.views_count} views
              </span>
              {isAuthenticated && (
                <button onClick={() => bookmarkMutation.mutate()} className="ml-auto flex items-center gap-1.5 text-xs text-green-700 hover:underline font-medium">
                  <Bookmark className="w-3.5 h-3.5" /> Bookmark
                </button>
              )}
            </div>

            {/* Title */}
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-3" style={{ fontFamily: 'Georgia,serif' }}>
              {article.title}
            </h1>

            {/* Excerpt */}
            {article.excerpt && (
              <p className="text-base text-gray-600 font-medium mb-6 pb-6 border-b border-gray-100 leading-relaxed">
                {article.excerpt}
              </p>
            )}

            {/* Author */}
            {article.author && (
              <div className="flex items-center gap-3 mb-6">
                <div className="w-9 h-9 bg-green-50 border border-green-100 rounded-full flex items-center justify-center font-bold text-green-700 text-sm">
                  {article.author.full_name?.[0]?.toUpperCase() ?? 'E'}
                </div>
                <div>
                  <p className="font-semibold text-sm text-gray-800">{article.author.full_name}</p>
                  <p className="text-xs text-gray-400">EcoCrisp Editorial Team</p>
                </div>
              </div>
            )}

            {/* Partial Content */}
            <div className="prose prose-green max-w-none text-gray-700 leading-relaxed">
              {article.content.split('\n').slice(0, 4).map((para, i) => (
                para.trim() ? (
                  <p key={i} className="mb-4 text-sm leading-relaxed">{para}</p>
                ) : <br key={i} />
              ))}
            </div>

            {/* Read More Source Attribution Link */}
            {article.source_url && (
              <div className="mt-8 pt-6 border-t border-gray-100 flex items-center justify-between flex-wrap gap-4 bg-emerald-50/80 p-5 rounded-2xl border border-emerald-200">
                <div className="text-xs text-gray-600">
                  <span className="font-semibold text-emerald-950">Original Publication:</span> {article.source || 'Verified Agricultural Newspaper'}.
                </div>
                <a
                  href={article.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-bold text-white bg-green-700 hover:bg-green-800 px-5 py-2.5 rounded-xl shadow-xs transition-colors"
                >
                  Read More on {article.source || 'Original Source'} <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
