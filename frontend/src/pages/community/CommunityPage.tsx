import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Plus, Heart, Pin } from 'lucide-react';
import toast from 'react-hot-toast';
import { communityService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../constants';
import { timeAgo, translateContent } from '../../utils';
import { EmptyState, Spinner, Button } from '../../components/ui';
import { getSocket } from '../../lib/socket';
import type { CommunityPost } from '../../types';

export default function CommunityPage() {
  const { lang, isAuthenticated, user } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['community-posts', user?.id],
    queryFn: () => communityService.getPosts({ limit: 50, userId: user?.id }),
    refetchOnMount: 'always',
  });

  // Real-time live updates via Socket.IO across all connected customers
  useEffect(() => {
    const socket = getSocket();
    const handleCommunityUpdate = () => {
      qc.invalidateQueries({ queryKey: ['community-posts'] });
    };
    socket.on('community:update', handleCommunityUpdate);
    return () => {
      socket.off('community:update', handleCommunityUpdate);
    };
  }, [qc]);

  const likeMutation = useMutation({
    mutationFn: (postId: string) => communityService.toggleLike(postId, user?.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['community-posts'] });
    },
    onError: () => {
      toast.error('Failed to update like status');
    },
  });

  const posts = data?.data ?? [];

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
                {t.communityTitle}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {lang === 'ta' ? 'நேரலை விவசாயி பகிர்வுகள்' : 'Live Farmer Feed'}
              </span>
            </div>
            <p className="text-gray-500 text-sm">{t.communityDesc}</p>
          </div>
          {isAuthenticated ? (
            <Button icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/community/create')}>
              {t.createPost}
            </Button>
          ) : (
            <Button variant="outline" onClick={() => navigate('/login')}>
              Login to Post
            </Button>
          )}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" />
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-8">
            <EmptyState
              icon={<MessageSquare className="w-8 h-8 text-green-600" />}
              title="No discussions yet"
              subtitle="Be the first farmer to share your farm results!"
              action={
                isAuthenticated ? (
                  <Button onClick={() => navigate('/community/create')}>Create Post</Button>
                ) : (
                  <Button onClick={() => navigate('/login')}>Login to Post</Button>
                )
              }
            />
          </div>
        ) : (
          <div className="space-y-5">
            {posts.map((post: CommunityPost) => {
              const beforeImg = post.before_image_url || post.image_url || 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23940?w=800&h=600&fit=crop';
              const afterImg = post.after_image_url || 'https://images.unsplash.com/photo-1574943320219-553eb213f72d?w=800&h=600&fit=crop';

              return (
                <article
                  key={post.id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all overflow-hidden"
                >
                  {post.is_pinned && (
                    <div className="flex items-center gap-1.5 px-6 pt-3.5 text-xs text-amber-600 font-semibold bg-amber-50/50 border-b border-amber-100/50 pb-2">
                      <Pin className="w-3.5 h-3.5 fill-amber-500" /> {lang === 'ta' ? 'முக்கிய விவாதம்' : 'Pinned Discussion'}
                    </div>
                  )}
                  <div className="p-5 sm:p-6">
                    {/* Header: Date */}
                    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                      <span className="text-xs text-gray-400">{timeAgo(post.created_at, lang)}</span>
                    </div>

                    {/* Title */}
                    <Link to={`/community/${post.id}`}>
                      <h3 className="text-lg font-bold text-gray-900 hover:text-green-700 transition-colors leading-snug">
                        {translateContent(post.title, lang)}
                      </h3>
                    </Link>

                    {/* Products Used Badges & Plant Growth */}
                    {post.products_used && post.products_used.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                        <span className="text-[11px] font-semibold text-gray-500">
                          {lang === 'ta' ? 'பயன்படுத்திய உரம்:' : 'Product Used:'}
                        </span>
                        {post.products_used.map((pName, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            🌱 {pName}
                          </span>
                        ))}
                      </div>
                    )}

                    {post.plant_growth && (
                      <div className="mt-2 px-3 py-1.5 rounded-xl bg-green-50/70 border border-green-200/60 text-xs text-green-900 flex items-center gap-1.5 font-medium">
                        <span className="text-sm">📈</span>
                        <span className="line-clamp-2">
                          <strong>{lang === 'ta' ? 'வளர்ச்சிப் பலன்:' : 'Growth Result:'}</strong> {post.plant_growth}
                        </span>
                      </div>
                    )}

                    {/* Content Preview */}
                    <p className="text-sm text-gray-600 mt-2 line-clamp-3 leading-relaxed">
                      {translateContent(post.content, lang)}
                    </p>

                    {/* Before & After Photos Side-by-Side */}
                    <div className="mt-4 mb-3 grid grid-cols-2 gap-3 sm:gap-4">
                      <div className="relative rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
                        <span className="absolute top-2 left-2 z-10 bg-amber-900/85 backdrop-blur-xs text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xs">
                          📸 {lang === 'ta' ? 'முந்தைய புகைப்படம்' : 'Before Photo'}
                        </span>
                        <img
                          src={beforeImg}
                          alt={`${post.title} - Before`}
                          className="w-full h-44 sm:h-56 object-cover"
                          loading="lazy"
                        />
                      </div>
                      <div className="relative rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
                        <span className="absolute top-2 left-2 z-10 bg-emerald-800/85 backdrop-blur-xs text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xs">
                          ✨ {lang === 'ta' ? 'பிந்தைய புகைப்படம்' : 'After Photo'}
                        </span>
                        <img
                          src={afterImg}
                          alt={`${post.title} - After`}
                          className="w-full h-44 sm:h-56 object-cover"
                          loading="lazy"
                        />
                      </div>
                    </div>

                    {/* Footer / Meta */}
                    <div className="flex items-center justify-between mt-5 pt-3.5 border-t border-gray-100">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-green-50 border border-green-200/60 rounded-full flex items-center justify-center text-green-700 font-bold text-xs shadow-xs">
                          {post.author?.full_name?.[0]?.toUpperCase() ?? 'F'}
                        </div>
                        <span className="text-xs text-gray-700 font-semibold">
                          {post.author?.full_name ?? (lang === 'ta' ? 'விவசாயி' : 'Farmer')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        {/* Like Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            if (!isAuthenticated) {
                              toast.error(lang === 'ta' ? 'விருப்பம் தெரிவிக்க உள்நுழையவும்' : 'Please log in to like posts');
                              navigate('/login');
                              return;
                            }
                            likeMutation.mutate(post.id);
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            post.liked_by_user
                              ? 'text-red-600 bg-red-50 hover:bg-red-100'
                              : 'text-gray-500 hover:text-red-500 hover:bg-gray-100'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 transition-transform active:scale-125 ${
                              post.liked_by_user ? 'fill-red-500 text-red-500' : ''
                            }`}
                          />
                          <span>{post.likes_count}</span>
                        </button>

                        {/* Comments Link */}
                        <Link
                          to={`/community/${post.id}`}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:text-green-700 hover:bg-gray-100 transition-colors"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>{post.comments_count}</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
