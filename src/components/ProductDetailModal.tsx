import { Check, Minus, Plus, Star, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../lib/firebase';
import type { AppUser, Product, ReviewSummary } from '../types';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product;
  user: AppUser | null;
  onSignIn: () => void;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onReviewsUpdated?: () => void;
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

function StarRow({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const iconClass = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  const rounded = Math.round(rating);

  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconClass} ${
            star <= rounded
              ? 'fill-[#1C1B19] text-[#1C1B19]'
              : 'fill-transparent text-[#C9C4BA]'
          }`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function ProductDetailModal({
  product,
  user,
  onSignIn,
  onClose,
  onAddToCart,
  onReviewsUpdated,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const [reviewSummary, setReviewSummary] = useState<ReviewSummary>({
    reviews: [],
    averageRating: product.averageRating ?? 0,
    reviewCount: product.reviewCount ?? 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState<string | null>(null);

  // Composer state
  const [selectedRating, setSelectedRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const outOfStock = product.stockCount <= 0;

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    setReviewsError(null);
    try {
      const response = await fetch(`/api/products/${product.id}/reviews`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load reviews.');
      }
      setReviewSummary(data);
    } catch (err) {
      setReviewsError(
        err instanceof Error ? err.message : 'Unable to load customer reviews.',
      );
    } finally {
      setReviewsLoading(false);
    }
  }, [product.id]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(product, quantity);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1600);
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const trimmedComment = reviewComment.trim();
    if (trimmedComment.length < 3) {
      setSubmitError('Please write at least a brief comment about this piece.');
      return;
    }

    setSubmittingReview(true);
    try {
      const response = await authFetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: selectedRating,
          title: reviewTitle.trim(),
          comment: trimmedComment,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to submit review.');
      }
      setReviewSummary(data.summary);
      setReviewTitle('');
      setReviewComment('');
      setSelectedRating(5);
      onReviewsUpdated?.();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit review.',
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    setDeletingId(reviewId);
    setSubmitError(null);
    try {
      const response = await authFetch(
        `/api/products/${product.id}/reviews/${reviewId}`,
        { method: 'DELETE' },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to remove review.');
      }
      setReviewSummary(data);
      onReviewsUpdated?.();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to delete review.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const scrollToReviews = () => {
    const el = document.getElementById('pdp-reviews');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const activeStarDisplay = hoverRating ?? selectedRating;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B19]/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto border border-[#E5E2DC] bg-[#FAF9F7] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-20 flex h-0 justify-end pointer-events-none">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="pointer-events-auto mt-4 mr-4 flex h-9 w-9 items-center justify-center border border-[#E5E2DC] bg-[#FAF9F7] text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Top Split-Screen Contiguous Purchase Module */}
        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left Image Stage */}
          <ProductVisual
            product={product}
            className="aspect-[4/3] md:aspect-auto md:h-full min-h-[340px]"
          />

          {/* Right Contiguous Purchase Module */}
          <div className="flex flex-col justify-between p-8 md:p-10">
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-xs text-[#66625B]">
                <span className="uppercase tracking-wider">{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{product.sku}</span>
              </div>

              <div className="space-y-2">
                <h2
                  id="pdp-title"
                  className="font-display text-3xl font-semibold text-[#1C1B19] leading-tight"
                >
                  {product.name}
                </h2>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-mono-tabular text-xl font-medium text-[#1C1B19]">
                    {formatMoney(product.priceCents)}
                  </p>
                  <button
                    type="button"
                    onClick={scrollToReviews}
                    className="inline-flex items-center gap-2 text-xs text-[#66625B] hover:text-[#1C1B19] cursor-pointer"
                  >
                    <StarRow rating={reviewSummary.averageRating} />
                    <span className="tabular-nums">
                      {reviewSummary.reviewCount > 0
                        ? `${reviewSummary.averageRating.toFixed(1)} · ${reviewSummary.reviewCount} ${
                            reviewSummary.reviewCount === 1 ? 'review' : 'reviews'
                          }`
                        : 'No reviews yet'}
                    </span>
                  </button>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#4B4741]">
                {product.description}
              </p>

              <div className="space-y-3 border-t border-[#E5E2DC] pt-5 text-xs">
                <div className="flex justify-between gap-4">
                  <span className="text-[#66625B] shrink-0">Materials</span>
                  <span className="text-right text-[#1C1B19]">{product.materials}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#66625B] shrink-0">Dimensions</span>
                  <span className="text-right font-mono-tabular text-[#1C1B19]">
                    {product.dimensions}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#66625B] shrink-0">Availability</span>
                  <span
                    className={`text-right font-medium tabular-nums ${
                      outOfStock
                        ? 'text-[#8C2F2B]'
                        : product.stockCount <= 5
                          ? 'text-[#7C5821]'
                          : 'text-[#2B4C3B]'
                    }`}
                  >
                    {outOfStock
                      ? 'Out of stock'
                      : `In stock · ${product.stockCount} available`}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-8 space-y-3 border-t border-[#E5E2DC] pt-6">
              <div className="flex items-center gap-3">
                <div className="flex items-center border border-[#D8D4CC] bg-white">
                  <button
                    type="button"
                    disabled={outOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono-tabular text-sm text-[#1C1B19]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={outOfStock || quantity >= product.stockCount}
                    onClick={() =>
                      setQuantity((q) => Math.min(product.stockCount, q + 1))
                    }
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#1C1B19] transition-colors hover:bg-[#F1EFEA] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAdd}
                  className="flex h-10 flex-1 items-center justify-center gap-2 bg-[#1C1B19] px-5 text-sm font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] disabled:cursor-not-allowed disabled:bg-[#B8B3AA] cursor-pointer whitespace-nowrap"
                >
                  {addedFeedback ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Added to Bag</span>
                    </>
                  ) : outOfStock ? (
                    <span>Sold Out</span>
                  ) : (
                    <span>Add to Bag · {formatMoney(product.priceCents * quantity)}</span>
                  )}
                </button>
              </div>
              <p className="text-xs text-[#66625B]">
                Complimentary insured courier delivery on orders over $250.
              </p>
            </div>
          </div>
        </div>

        {/* Customer Reviews & Star Rating Section */}
        <section
          id="pdp-reviews"
          className="border-t border-[#E5E2DC] bg-[#FAF9F7] p-8 md:p-10"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left Column: Average Rating & Breakdown */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#66625B]">
                  Customer Feedback
                </p>
                <h3 className="mt-1 font-display text-2xl font-semibold text-[#1C1B19]">
                  Ratings & Reviews
                </h3>
              </div>

              <div className="flex items-baseline gap-4">
                <span className="font-display text-5xl font-semibold tabular-nums text-[#1C1B19]">
                  {reviewSummary.reviewCount > 0
                    ? reviewSummary.averageRating.toFixed(1)
                    : '—'}
                </span>
                <div className="space-y-1">
                  <StarRow rating={reviewSummary.averageRating} size="md" />
                  <p className="text-xs text-[#66625B] tabular-nums">
                    {reviewSummary.reviewCount === 0
                      ? 'No customer ratings yet'
                      : `Average across ${reviewSummary.reviewCount} ${
                          reviewSummary.reviewCount === 1 ? 'review' : 'reviews'
                        }`}
                  </p>
                </div>
              </div>

              {/* 5-to-1 Star Distribution */}
              <div className="space-y-2 border-t border-[#E5E2DC] pt-5">
                {([5, 4, 3, 2, 1] as const).map((starLevel) => {
                  const count = reviewSummary.distribution[starLevel] ?? 0;
                  const pct =
                    reviewSummary.reviewCount > 0
                      ? Math.round((count / reviewSummary.reviewCount) * 100)
                      : 0;
                  return (
                    <div
                      key={starLevel}
                      className="flex items-center gap-3 text-xs text-[#4B4741]"
                    >
                      <span className="w-10 font-mono-tabular shrink-0">
                        {starLevel} star
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden bg-[#E5E2DC]">
                        <div
                          className="h-full bg-[#1C1B19] transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-7 text-right font-mono-tabular text-[#66625B]">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Write Review + Reviews List */}
            <div className="space-y-8 lg:col-span-7">
              {user ? (
                <form
                  onSubmit={handleReviewSubmit}
                  className="space-y-4 border border-[#E5E2DC] bg-white p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium uppercase tracking-wider text-[#66625B]">
                      Leave a Review
                    </span>
                    <div className="flex items-center gap-2">
                      <div
                        className="flex items-center gap-1"
                        role="radiogroup"
                        aria-label="Select star rating"
                      >
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(null)}
                            onClick={() => setSelectedRating(star)}
                            aria-label={`Rate ${star} out of 5 stars`}
                            aria-checked={selectedRating === star}
                            role="radio"
                            className="p-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2B4C3B]"
                          >
                            <Star
                              className={`h-4 w-4 transition-colors ${
                                star <= activeStarDisplay
                                  ? 'fill-[#1C1B19] text-[#1C1B19]'
                                  : 'fill-transparent text-[#C9C4BA]'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <span className="font-mono-tabular text-xs text-[#66625B]">
                        {activeStarDisplay}/5
                      </span>
                    </div>
                  </div>

                  {submitError && (
                    <div className="border border-[#8C2F2B]/30 bg-[#FBF2F2] px-3.5 py-2.5 text-xs text-[#8C2F2B]">
                      {submitError}
                    </div>
                  )}

                  <input
                    type="text"
                    maxLength={120}
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Headline (optional)"
                    aria-label="Review headline"
                    className="w-full border border-[#D8D4CC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#1C1B19] placeholder:text-[#8A857C] focus:border-[#2B4C3B] focus:outline-none"
                  />

                  <textarea
                    rows={3}
                    required
                    maxLength={1000}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share your impression of craftsmanship, finish, and proportions..."
                    aria-label="Review comment"
                    className="w-full border border-[#D8D4CC] bg-[#FAF9F7] px-3.5 py-2.5 text-sm text-[#1C1B19] placeholder:text-[#8A857C] focus:border-[#2B4C3B] focus:outline-none"
                  />

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs text-[#66625B]">
                      Posting as {user.displayName || user.email}
                    </span>
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="bg-[#1C1B19] px-5 py-2 text-xs font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {submittingReview ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col items-start justify-between gap-4 border border-[#E5E2DC] bg-[#F1EFEA]/70 p-5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-medium text-[#1C1B19]">
                      Share your experience with this piece
                    </p>
                    <p className="mt-0.5 text-xs text-[#66625B]">
                      Sign in with Google to rate and submit a customer review.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="bg-[#1C1B19] px-4 py-2 text-xs font-medium text-[#FAF9F7] transition-colors hover:bg-[#2B4C3B] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Sign In to Review
                  </button>
                </div>
              )}

              {reviewsError && (
                <div className="border border-[#8C2F2B]/30 bg-[#FBF2F2] px-4 py-3 text-xs text-[#8C2F2B]">
                  {reviewsError}
                </div>
              )}

              {reviewsLoading ? (
                <p className="py-6 text-sm text-[#66625B]">Loading customer reviews...</p>
              ) : reviewSummary.reviews.length === 0 ? (
                <div className="border-t border-[#E5E2DC] pt-6 text-sm text-[#66625B]">
                  No reviews yet. Be the first to review {product.name}.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E2DC] border-t border-[#E5E2DC]">
                  {reviewSummary.reviews.map((review) => {
                    const canDelete =
                      user && (user.id === review.userId || user.role === 'admin');
                    const reviewDate = new Date(review.createdAt).toLocaleDateString(
                      'en-US',
                      {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      },
                    );
                    return (
                      <article key={review.id} className="py-5 space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <StarRow rating={review.rating} />
                              <span className="text-xs font-semibold text-[#1C1B19]">
                                {review.reviewerName}
                              </span>
                              <span className="text-xs text-[#8A857C]">·</span>
                              <span className="text-xs text-[#66625B]">{reviewDate}</span>
                            </div>
                            {review.title && (
                              <h4 className="text-sm font-semibold text-[#1C1B19]">
                                {review.title}
                              </h4>
                            )}
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              disabled={deletingId === review.id}
                              onClick={() => handleDeleteReview(review.id)}
                              aria-label="Delete review"
                              className="inline-flex items-center gap-1 text-xs text-[#66625B] hover:text-[#8C2F2B] disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{deletingId === review.id ? 'Removing...' : 'Delete'}</span>
                            </button>
                          )}
                        </div>
                        <p className="text-sm leading-relaxed text-[#4B4741]">
                          {review.comment}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
