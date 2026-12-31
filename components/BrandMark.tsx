// Paths from the supplied MOMENTM B3 artwork. Keep the bar separate for launch.
export default function BrandMark({ match }: { match?: boolean }) {
  return (
    <svg aria-hidden="true" className="brand-mark" data-match={match} viewBox="0 0 1024 1024">
      <g transform="translate(512 512) scale(1.86) translate(-206 -134)" fill="var(--mark-ink, #BFE6B7)">
        <path fill="var(--mark-detail, #FBF4DE)" d="M0 220L28 136H70L43 220Z"/>
        <path d="M56 220L97 92H143L105 220Z"/>
        <path d="M120 220L182 0H237L271 81 352 0H412L355 220H293L327 91 256 165 216 91 182 220Z"/>
        <path fill="var(--mark-detail, #FBF4DE)" d="M0 254H412V268H0Z"/>
        <path className="mark-bar" d="M0 254H288V268H0Z"/>
      </g>
    </svg>
  );
}
