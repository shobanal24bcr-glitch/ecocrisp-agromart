import mongoose, { Schema } from 'mongoose';
const postCommentSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
});
const communityPostSchema = new Schema({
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
export const CommunityPost = mongoose.model('CommunityPost', communityPostSchema);
const newsArticleSchema = new Schema({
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
export const NewsArticle = mongoose.model('NewsArticle', newsArticleSchema);
const newsBookmarkSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    article: { type: Schema.Types.ObjectId, ref: 'NewsArticle', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
newsBookmarkSchema.index({ user: 1, article: 1 }, { unique: true });
export const NewsBookmark = mongoose.model('NewsBookmark', newsBookmarkSchema);
