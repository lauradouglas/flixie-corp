import { Star } from "lucide-react";

export function WatchRatingOptions({ name, rating, onChange }: {
  name: string;
  rating: number | null;
  onChange: (rating: number) => void;
}) {
  return <div className="fx-watch-rating-grid">
    {Array.from({ length: 10 }, (_, i) => i + 1).map(value => {
      const filled = rating !== null && value <= rating;
      return <label key={value} className="fx-watch-rating-option">
        <input type="radio" name={name} id={`fx-rating-${value}`} value={value}
          checked={rating === value} aria-label={`Rate ${value} out of 10`} onChange={() => onChange(value)} />
        <span className={filled ? "fx-star-filled" : undefined} aria-hidden="true">
          {filled ? <Star size={20} fill="currentColor" /> : value}
        </span>
      </label>;
    })}
  </div>;
}
