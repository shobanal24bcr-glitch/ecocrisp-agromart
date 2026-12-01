import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Heart, MessageSquare, Send, Trash2, Pin, Calendar, User as UserIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { communityService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { POST_CATEGORIES, T } from '../../constants';
import { timeAgo, translateContent } from '../../utils';
import { EmptyState, Spinner, Button } from '../../components/ui';

export default function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isAuthenticated, isAdmin, lang } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [comment, setComment] = useState('');

  const { data: post, isLoading } = useQuery({
    queryKey: ['post', id, user?.id],
    queryFn: () => communityService.getPost(id!, user?.id),
    enabled: Boolean(id),
    refetchOnMount: 'always',
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['comments', id],
    queryFn: () => communityService.getComments(id!),
    enabled: Boolean(id),
  });

  const likeMutation = useMutation({
    mutationFn: () => communityService.toggleLike(id!, user?.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post', id] });
      qc.invalidateQueries({ queryKey: ['community-posts'] });
    },
    onError: () => {
      toast.error('Failed to update like status');
    },
  });

  const addCommentMutation = useMutation({
    mutationFn: () => communityService.addComment({ post_id: id!, content: comment }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', id] });
      qc.invalidateQueries({ queryKey: ['post', id] });
      qc.invalidateQueries({ queryKey: ['community-posts'] });
      setComment('');
      toast.success(lang === 'ta' ? 'கருத்து பகிரப்பட்டது!' : 'Comment added!');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to add comment.');
    },
  });

  const deletePostMutation = useMutation({
    mutationFn: () => communityService.deletePost(id!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['community-posts'] });
      toast.success('Post deleted successfully');
      navigate('/community');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to delete post');
    },
  });

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this post? This cannot be undone.')) {
      deletePostMutation.mutate();
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <EmptyState
          icon={<MessageSquare className="w-8 h-8 text-gray-400" />}
          title="Post not found"
          subtitle="This discussion might have been removed or does not exist."
          action={<Button onClick={() => navigate('/community')}>Back to Community</Button>}
        />
      </div>
    );
  }

  const catInfo = POST_CATEGORIES[post.category];
  const isAuthor = Boolean(user && post.user_id && user.id === post.user_id);
  const canDelete = isAuthor || isAdmin;

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        {/* Top Back Navigation */}
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/community"
            className="flex items-center gap-1.5 text-gray-500 hover:text-gray-900 text-sm font-medium transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> {lang === 'ta' ? 'விவசாயி சமூகத்திற்கு திரும்பு' : 'Back to Community'}
          </Link>

          {canDelete && (
            <button
              onClick={handleDelete}
              disabled={deletePostMutation.isPending}
              className="flex items-center gap-1.5 text-xs text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg font-semibold transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletePostMutation.isPending ? (lang === 'ta' ? 'நீக்கப்படுகிறது...' : 'Deleting...') : (lang === 'ta' ? 'பதிவை நீக்கு' : 'Delete Post')}
            </button>
          )}
        </div>

        {/* Post Detail Card */}
        <article className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8 mb-6 overflow-hidden">
          {post.is_pinned && (
            <div className="flex items-center gap-1.5 text-xs text-amber-600 font-semibold mb-4 bg-amber-50 px-3 py-1.5 rounded-lg w-fit">
              <Pin className="w-3.5 h-3.5 fill-amber-500" /> {lang === 'ta' ? 'முக்கிய பதிவு' : 'Pinned Post'}
            </div>
          )}

          {/* Time */}
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="text-xs text-gray-400">{timeAgo(post.created_at, lang)}</span>
          </div>

          {/* Title */}
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-5 leading-tight" style={{ fontFamily: 'Georgia,serif' }}>
            {translateContent(post.title, lang)}
          </h1>

          {/* Author info */}
          <div className="flex items-center gap-3 pb-4 mb-4 border-b border-gray-100">
            <div className="w-10 h-10 bg-green-50 border border-green-200 rounded-full flex items-center justify-center font-bold text-green-700 text-sm shadow-xs">
              {post.author?.full_name?.[0]?.toUpperCase() ?? 'F'}
            </div>
            <div>
              <div className="text-sm font-semibold text-gray-900">
                {post.author?.full_name ?? (lang === 'ta' ? 'விவசாயி' : 'Farmer')}
              </div>
              <div className="text-xs text-gray-400">{lang === 'ta' ? 'சமூக உறுப்பினர்' : 'Community Member'}</div>
            </div>
          </div>

          {/* Products Used & Growth Result */}
          {((post.products_used && post.products_used.length > 0) || post.plant_growth) && (
            <div className="mb-5 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-2.5">
              {post.products_used && post.products_used.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-emerald-950">
                    🌾 {lang === 'ta' ? 'பயன்படுத்திய தயாரிப்புகள்:' : 'Products Used:'}
                  </span>
                  {post.products_used.map((pName, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-white text-emerald-800 border border-emerald-300 shadow-2xs"
                    >
                      🌱 {pName}
                    </span>
                  ))}
                </div>
              )}
              {post.plant_growth && (
                <div className="flex items-start gap-2 pt-1 text-xs text-emerald-900 font-medium">
                  <span className="text-base">📈</span>
                  <div>
                    <strong className="font-bold">{lang === 'ta' ? 'பயிர் வளர்ச்சி & பலன்கள்:' : 'Observed Growth & Benefit:'}</strong>{' '}
                    <span>{post.plant_growth}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Before & After Photos Side-by-Side */}
          {(() => {
            const beforeImg = post.before_image_url || post.image_url || 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23940?w=800&h=600&fit=crop';
            const afterImg = post.after_image_url || 'https://images.unsplash.com/photo-1574943320219-553eb213f72d?w=800&h=600&fit=crop';
            return (
              <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
                <div className="relative rounded-2xl overflow-hidden bg-gray-100 border border-gray-200">
                  <span className="absolute top-2 left-2 z-10 bg-amber-900/85 backdrop-blur-xs text-white text-xs font-bold px-3 py-1 rounded-md shadow-xs">
                    📸 {lang === 'ta' ? 'முந்தைய புகைப்படம்' : 'Before Photo'}
                  </span>
                  <img
                    src={beforeImg}
                    alt={`${post.title} - Before`}
                    className="w-full h-52 sm:h-72 object-cover"
                  />
                </div>
                <div className="relative rounded-2xl overflow-hidden bg-gray-100 border border-gray-200">
                  <span className="absolute top-2 left-2 z-10 bg-emerald-800/85 backdrop-blur-xs text-white text-xs font-bold px-3 py-1 rounded-md shadow-xs">
                    ✨ {lang === 'ta' ? 'பிந்தைய புகைப்படம்' : 'After Photo'}
                  </span>
                  <img
                    src={afterImg}
                    alt={`${post.title} - After`}
                    className="w-full h-52 sm:h-72 object-cover"
                  />
                </div>
              </div>
            );
          })()}

          {/* Content Body */}
          <div className="text-gray-800 leading-relaxed whitespace-pre-wrap text-base font-normal mb-6">
            {translateContent(post.content, lang)}
          </div>

          {/* Action Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-gray-100">
            {/* Like Button */}
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  toast.error(lang === 'ta' ? 'விருப்பம் தெரிவிக்க உள்நுழையவும்' : 'Please log in to like posts');
                  navigate('/login');
                  return;
                }
                likeMutation.mutate();
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                post.liked_by_user
                  ? 'text-red-600 bg-red-50 hover:bg-red-100'
                  : 'text-gray-600 bg-gray-50 hover:bg-gray-100 hover:text-red-500'
              }`}
            >
              <Heart
                className={`w-4 h-4 transition-transform active:scale-125 ${
                  post.liked_by_user ? 'fill-red-500 text-red-500' : ''
                }`}
              />
              <span>{post.likes_count} Likes</span>
            </button>

            {/* Comments Counter */}
            <div className="flex items-center gap-1.5 text-sm font-medium text-gray-500">
              <MessageSquare className="w-4 h-4 text-green-600" />
              <span>{comments.length} Comments</span>
            </div>
          </div>
        </article>

        {/* Comments Section */}
        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8">
          <h2 className="text-lg font-bold text-gray-900 mb-5">
            Discussions & Replies ({comments.length})
          </h2>

          {isAuthenticated ? (
            <div className="flex gap-3 mb-8">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && comment.trim() && !addCommentMutation.isPending) {
                    addCommentMutation.mutate();
                  }
                }}
                placeholder="Share your advice or reply..."
                className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white shadow-xs"
              />
              <button
                onClick={() => comment.trim() && addCommentMutation.mutate()}
                disabled={!comment.trim() || addCommentMutation.isPending}
                title={!comment.trim() ? "Type a reply first to enable" : "Send Reply"}
                className="px-4 py-2.5 bg-green-700 text-white rounded-xl flex items-center justify-center gap-1.5 font-medium hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-xs flex-shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Reply</span>
              </button>
            </div>
          ) : (
            <div className="bg-gray-50 rounded-xl p-4 text-center mb-6 border border-gray-100">
              <p className="text-sm text-gray-600 mb-2">Want to join this discussion?</p>
              <Button size="sm" onClick={() => navigate('/login')}>
                Log in to Reply
              </Button>
            </div>
          )}

          {comments.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-sm">
              No replies yet. Be the first to share your thoughts!
            </div>
          ) : (
            <div className="space-y-4">
              {comments.map((c) => (
                <div key={c.id} className="flex gap-3.5">
                  <div className="w-8 h-8 bg-green-50 border border-green-200 rounded-full flex items-center justify-center font-bold text-green-700 text-xs flex-shrink-0 shadow-xs">
                    {c.author?.full_name?.[0]?.toUpperCase() ?? 'F'}
                  </div>
                  <div className="flex-1 bg-gray-50 rounded-2xl px-4 py-3 border border-gray-100">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-xs text-gray-900">
                        {c.author?.full_name ?? 'Farmer'}
                      </span>
                      <span className="text-[11px] text-gray-400">{timeAgo(c.created_at)}</span>
                    </div>
                    <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{c.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
