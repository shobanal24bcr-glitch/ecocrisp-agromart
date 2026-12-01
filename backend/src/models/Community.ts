import mongoose, { Schema, Document, Types } from 'mongoose';

// ── Community ────────────────────────────────────────────────────────────
export interface IPostComment {
  _id?: Types.ObjectId; user: Types.ObjectId; content: string; createdAt: Date;
}
export interface ICommunityPost extends Document {
  user: Types.ObjectId;
  category: 'organic_farming' | 'fertilizer_discussion' | 'crop_care' | 'success_stories' | 'general' | 'question' | 'tip' | 'showcase';
  title: string; content: string; imageUrl?: string;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  productsUsed?: string[];
  plantGrowth?: string;
  likes: Types.ObjectId[]; // user ids who liked
  comments: IPostComment[];
  createdAt: Date; updatedAt: Date;
}
const postCommentSchema = new Schema<IPostComment>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
const communityPostSchema = new Schema<ICommunityPost>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  category: {
    type: String,
    enum: ['organic_farming', 'fertilizer_discussion', 'crop_care', 'success_stories', 'general', 'question', 'tip', 'showcase'],
    default: 'general',
  },
  title: { type: String, required: true },
  content: { type: String, required: true },
  imageUrl: { type: String, default: '' },
  beforeImageUrl: { type: String, default: '' },
  afterImageUrl: { type: String, default: '' },
  productsUsed: { type: [String], default: [] },
  plantGrowth: { type: String, default: '' },
  likes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  comments: { type: [postCommentSchema], default: [] },
}, { timestamps: true });
export const CommunityPost = mongoose.model<ICommunityPost>('CommunityPost', communityPostSchema);

// ── News ─────────────────────────────────────────────────────────────────
export interface INewsArticle extends Document {
  title: string; titleTa?: string; slug: string;
  summary: string; content: string; imageUrl?: string;
  category: string; isPublished: boolean;
  source?: string; sourceUrl?: string;
  createdAt: Date; updatedAt: Date;
}
const newsArticleSchema = new Schema<INewsArticle>({
  title: { type: String, required: true },
  titleTa: { type: String, default: '' },
  slug: { type: String, required: true, unique: true },
  summary: { type: String, default: '' },
  content: { type: String, required: true },
  imageUrl: { type: String },
  category: { type: String, default: 'general' },
  isPublished: { type: Boolean, default: false },
  source: { type: String, default: 'EcoCrisp Agri Desk' },
  sourceUrl: { type: String, default: '' },
}, { timestamps: true });
export const NewsArticle = mongoose.model<INewsArticle>('NewsArticle', newsArticleSchema);

export interface INewsBookmark extends Document {
  user: Types.ObjectId; article: Types.ObjectId; createdAt: Date;
}
const newsBookmarkSchema = new Schema<INewsBookmark>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  article: { type: Schema.Types.ObjectId, ref: 'NewsArticle', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
newsBookmarkSchema.index({ user: 1, article: 1 }, { unique: true });
export const NewsBookmark = mongoose.model<INewsBookmark>('NewsBookmark', newsBookmarkSchema);
