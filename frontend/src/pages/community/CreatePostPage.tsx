import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Save, X, Upload, Sprout, Check, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { communityService, productService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { POST_CATEGORIES, T } from '../../constants';
import { Button, Card } from '../../components/ui';
import type { PostCategory, Product } from '../../types';

export default function CreatePostPage() {
  const { user, isAuthenticated, loading, lang } = useAuth();
  const t = T[lang];
  const navigate = useNavigate();
  const qc = useQueryClient();
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);
  const [beforePreview, setBeforePreview] = useState<string>('');
  const [afterPreview, setAfterPreview] = useState<string>('');
  const [isProcessingImg, setIsProcessingImg] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [plantGrowth, setPlantGrowth] = useState<string>('');

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: () => productService.getAll(),
  });

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      toast.error('Please log in to create a community post.');
      navigate('/login');
    }
  }, [loading, isAuthenticated, navigate]);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{
    title: string;
    category: PostCategory;
    content: string;
  }>({
    defaultValues: {
      title: '',
      category: 'organic_farming',
      content: '',
    },
  });

  const toggleProduct = (productName: string) => {
    setSelectedProducts((prev) =>
      prev.includes(productName)
        ? prev.filter((p) => p !== productName)
        : [...prev, productName]
    );
  };

  // Resize image via canvas to keep payload snappy and avoid huge payloads
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxWidth = 1200;
          const maxHeight = 1200;
          let { width, height } = img;

          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error('Failed to parse image.'));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  };

  const handleBeforeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }
    try {
      setIsProcessingImg(true);
      const dataUrl = await compressImage(file);
      setBeforePreview(dataUrl);
      toast.success(lang === 'ta' ? 'முந்தைய புகைப்படம் சேர்க்கப்பட்டது!' : 'Before Photo attached!');
    } catch {
      toast.error('Error processing Before Photo.');
    } finally {
      setIsProcessingImg(false);
    }
  };

  const handleAfterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }
    try {
      setIsProcessingImg(true);
      const dataUrl = await compressImage(file);
      setAfterPreview(dataUrl);
      toast.success(lang === 'ta' ? 'பிந்தைய புகைப்படம் சேர்க்கப்பட்டது!' : 'After Photo attached!');
    } catch {
      toast.error('Error processing After Photo.');
    } finally {
      setIsProcessingImg(false);
    }
  };

  const onSubmit = async (data: {
    title: string;
    category: PostCategory;
    content: string;
  }) => {
    if (!user) {
      toast.error('Please log in first.');
      navigate('/login');
      return;
    }

    if (!beforePreview || !afterPreview) {
      toast.error(
        lang === 'ta'
          ? 'முந்தைய மற்றும் பிந்தைய புகைப்படம் இரண்டும் பதிவேற்றப்பட வேண்டும்!'
          : 'Both Before Photo and After Photo uploads are required!'
      );
      return;
    }

    let finalContent = data.content.trim();
    if (selectedProducts.length > 0 && !finalContent.includes('Products Used')) {
      finalContent += `\n\n🌾 **${lang === 'ta' ? 'பயன்படுத்தப்பட்ட தயாரிப்புகள்' : 'Products Used'}:** ${selectedProducts.join(', ')}`;
    }
    if (plantGrowth.trim() && !finalContent.includes('Plant Growth')) {
      finalContent += `\n📈 **${lang === 'ta' ? 'பயிர் வளர்ச்சி & பலன்கள்' : 'Observed Plant Growth & Results'}:** ${plantGrowth.trim()}`;
    }

    try {
      const post = await communityService.createPost({
        title: data.title.trim(),
        category: data.category,
        content: finalContent,
        image_url: afterPreview || beforePreview,
        before_image_url: beforePreview,
        after_image_url: afterPreview,
        products_used: selectedProducts,
        plant_growth: plantGrowth.trim(),
        user_id: user.id,
      });

      await qc.invalidateQueries({ queryKey: ['community-posts'] });
      toast.success(
        lang === 'ta'
          ? 'புகைப்படங்கள் மற்றும் தயாரிப்பு விவரங்களுடன் பதிவு வெளியிடப்பட்டது!'
          : 'Post published with Before & After photos and product growth details!'
      );
      navigate(`/community/${post.id}`);
    } catch (err: unknown) {
      console.error('Create post error:', err);
      toast.error((err as Error).message ?? 'Failed to create post.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <button
          onClick={() => navigate('/community')}
          className="flex items-center gap-1.5 text-gray-500 hover:text-gray-900 mb-6 text-sm font-medium transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> {lang === 'ta' ? 'விவசாயி சமூகத்திற்கு திரும்பு' : 'Back to Community'}
        </button>

        <h1 className="text-2xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Georgia,serif' }}>
          {lang === 'ta' ? 'விவசாய முடிவுகள் & வளர்ச்சிப் பகிர்வு' : 'Share Before & After Result'}
        </h1>
        <p className="text-sm text-gray-500 mb-6">
          {lang === 'ta'
            ? 'எந்த உரத்தைப் பயன்படுத்தினீர்கள், அதனால் உங்கள் பயிரில் ஏற்பட்ட வளர்ச்சி மற்றும் பலன்களை சக விவசாயிகளுடன் பகிருங்கள்.'
            : 'Select the product used, share plant growth progress, and upload Before & After harvest photos.'}
        </p>

        <Card>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* Title */}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                {lang === 'ta' ? 'பதிவின் தலைப்பு *' : 'Post Title *'}
              </label>
              <input
                {...register('title', { required: 'Title is required' })}
                placeholder={lang === 'ta' ? 'எ.கா: 45 நாட்களில் வாழை பயிர் வளர்ச்சி மற்றும் விளைச்சல்' : 'e.g. Banana Plantation Growth after 45 days of application'}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white shadow-xs"
              />
              {errors.title && <p className="text-xs text-red-500 mt-1">{errors.title.message}</p>}
            </div>

            {/* Product Multi-select */}
            <div>
              <label className="text-sm font-semibold text-gray-900 flex items-center gap-1.5 mb-1.5">
                <Sprout className="w-4 h-4 text-green-700" />
                {lang === 'ta' ? 'பயன்படுத்திய தயாரிப்புகளை தேர்ந்தெடுக்கவும் (ஒன்று அல்லது அதற்கு மேற்பட்டவை)' : 'Select Products Used (Pick one or multiple)'}
              </label>
              <p className="text-xs text-gray-500 mb-3">
                {lang === 'ta'
                  ? 'வேலன் டிரேடர்ஸின் எந்தெந்த இயற்கை உரங்களைப் பயன்படுத்தி இந்த பலனைப் பெற்றீர்கள்?'
                  : 'Which Velan Traders organic fertilizers did you apply to achieve this growth?'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {products.map((p: Product) => {
                  const isChecked = selectedProducts.includes(p.name);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => toggleProduct(p.name)}
                      className={`text-left p-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                        isChecked
                          ? 'bg-green-50/90 border-green-500 text-green-900 shadow-2xs'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-green-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">{isChecked ? '🌱' : '🌿'}</span>
                        <span className="line-clamp-1">{p.name}</span>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors ${
                          isChecked ? 'bg-green-600 text-white' : 'border border-gray-300'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
              {selectedProducts.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <span className="text-xs text-green-800 font-medium">Selected:</span>
                  {selectedProducts.map((pName) => (
                    <span
                      key={pName}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800"
                    >
                      {pName}
                      <button
                        type="button"
                        onClick={() => toggleProduct(pName)}
                        className="hover:text-emerald-950"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Plant Growth / Benefit Observed */}
            <div>
              <label className="text-sm font-semibold text-gray-900 flex items-center gap-1.5 mb-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                {lang === 'ta' ? 'பயிரின் வளர்ச்சி மற்றும் நன்மைகள் விவரம்' : 'Observed Plant Growth & Benefits'}
              </label>
              <input
                type="text"
                value={plantGrowth}
                onChange={(e) => setPlantGrowth(e.target.value)}
                placeholder={
                  lang === 'ta'
                    ? 'எ.கா: 30 நாட்களில் தண்டு தடிமன் 50% அதிகரிப்பு, இலைகள் அடர் பச்சையாக மாற்றம்'
                    : 'e.g. 50% faster shoot growth, vibrant green leaves within 30 days of application'
                }
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white shadow-xs"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                {lang === 'ta'
                  ? 'இந்த உரத்தைப் பயன்படுத்தியதால் உங்கள் பயிரில் ஏற்பட்ட குறிப்பிட்ட பலன்களைக் குறிப்பிடவும்.'
                  : 'Specify how this product helped your plant growth or harvest.'}
              </p>
            </div>

            {/* Description */}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                {lang === 'ta' ? 'முழு விவரிப்பு & அனுபவம் *' : 'Description & Fertilizer Experience *'}
              </label>
              <textarea
                {...register('content', { required: 'Content is required' })}
                rows={4}
                placeholder={
                  lang === 'ta'
                    ? 'மண் வகை, உரமிட்ட அளவு, தண்ணீர் பாய்ச்சல் மற்றும் விளைச்சல் அனுபவத்தை விரிவாக விளக்குங்கள்...'
                    : 'Explain soil condition, quantity applied, watering routine, and field results...'
                }
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 bg-white shadow-xs"
              />
              {errors.content && <p className="text-xs text-red-500 mt-1">{errors.content.message}</p>}
            </div>

            {/* 📸 Before Photo Upload (NO URL option) */}
            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-3">
              <div>
                <label className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
                  📸 {lang === 'ta' ? 'முந்தைய புகைப்படம் (உரமிடுவதற்கு முன்)' : 'Before Photo (Before Treatment) *'}
                </label>
                <p className="text-xs text-amber-700 mt-0.5">
                  {lang === 'ta'
                    ? 'உரமிடுவதற்கு முன்பு இருந்த பயிர் அல்லது மண்ணின் நிலை'
                    : 'Crop, soil, or plant condition before applying fertilizer'}
                </p>
              </div>

              <input
                ref={beforeInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleBeforeFile}
              />

              {!beforePreview ? (
                <button
                  type="button"
                  onClick={() => beforeInputRef.current?.click()}
                  className="w-full py-4 px-4 rounded-xl border-2 border-dashed border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-semibold flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center text-amber-700">
                    <Upload className="w-4 h-4" />
                  </div>
                  <span>{lang === 'ta' ? 'முந்தைய புகைப்படத்தை பதிவேற்றவும் (Upload Before Photo)' : 'Click to Upload Before Photo'}</span>
                  <span className="text-[11px] text-amber-600 font-normal">Supports JPG, PNG, WEBP</span>
                </button>
              ) : (
                <div className="relative inline-block rounded-xl overflow-hidden border border-amber-300 shadow-xs">
                  <img src={beforePreview} alt="Before Preview" className="w-56 h-36 object-cover" />
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => beforeInputRef.current?.click()}
                      className="px-2 py-1 rounded-md bg-black/70 hover:bg-black/90 text-white text-[10px] font-medium"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={() => setBeforePreview('')}
                      className="p-1 rounded-md bg-red-600 hover:bg-red-700 text-white"
                      title="Remove"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ✨ After Photo Upload (NO URL option) */}
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-3">
              <div>
                <label className="text-sm font-bold text-emerald-900 flex items-center gap-1.5">
                  ✨ {lang === 'ta' ? 'பிந்தைய புகைப்படம் (உரமிட்ட பின் வளர்ச்சி)' : 'After Photo (Harvest & Growth Result) *'}
                </label>
                <p className="text-xs text-emerald-700 mt-0.5">
                  {lang === 'ta'
                    ? 'உரமிட்ட பிறகு செழித்து வளர்ந்த பயிர் அல்லது விளைச்சல் நிலை'
                    : 'Crop harvest or plant transformation after treatment'}
                </p>
              </div>

              <input
                ref={afterInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAfterFile}
              />

              {!afterPreview ? (
                <button
                  type="button"
                  onClick={() => afterInputRef.current?.click()}
                  className="w-full py-4 px-4 rounded-xl border-2 border-dashed border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 text-xs font-semibold flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                    <Upload className="w-4 h-4" />
                  </div>
                  <span>{lang === 'ta' ? 'பிந்தைய புகைப்படத்தை பதிவேற்றவும் (Upload After Photo)' : 'Click to Upload After Photo'}</span>
                  <span className="text-[11px] text-emerald-600 font-normal">Supports JPG, PNG, WEBP</span>
                </button>
              ) : (
                <div className="relative inline-block rounded-xl overflow-hidden border border-emerald-300 shadow-xs">
                  <img src={afterPreview} alt="After Preview" className="w-56 h-36 object-cover" />
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => afterInputRef.current?.click()}
                      className="px-2 py-1 rounded-md bg-black/70 hover:bg-black/90 text-white text-[10px] font-medium"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={() => setAfterPreview('')}
                      className="p-1 rounded-md bg-red-600 hover:bg-red-700 text-white"
                      title="Remove"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Submit buttons */}
            <div className="flex gap-3 pt-4 border-t border-gray-100">
              <Button
                type="submit"
                size="lg"
                loading={isSubmitting || isProcessingImg}
                icon={<Save className="w-4 h-4" />}
              >
                {lang === 'ta' ? 'பதிவை வெளியிடு' : 'Publish Post'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/community')}
              >
                {lang === 'ta' ? 'ரத்து செய்' : 'Cancel'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
