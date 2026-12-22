export function WatchRatingOptions({ name, rating, onChange }: {
  name: string;
  rating: number | null;
  onChange: (rating: number) => void;
}) {
  return <>
    <div className="fx-watch-rating-guide">
      <span>1 = Not for me</span>
      <span>10 = Loved it</span>
    </div>
    <div className="fx-watch-rating-grid">
      {Array.from({ length: 10 }, (_, i) => i + 1).map(value => {
        return <label key={value} className="fx-watch-rating-option">
          <input type="radio" name={name} id={`fx-rating-${value}`} value={value}
            checked={rating === value} aria-label={`Rate ${value} out of 10`} onChange={() => onChange(value)} />
          <span aria-hidden="true">{value}</span>
        </label>;
      })}
    </div>
  </>;
}
