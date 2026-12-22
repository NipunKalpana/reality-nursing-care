export default function BrandLogo({
  sizeClass = 'h-9 w-9',
  className = '',
}) {
  return (
    <img
      src="/favicon.png"
      alt="Reality Nursing Care Center Logo"
      className={`${sizeClass} shrink-0 rounded-lg object-contain ${className}`.trim()}
    />
  );
}
