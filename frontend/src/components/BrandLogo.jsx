export default function BrandLogo({
  sizeClass = 'h-9 w-9',
  className = '',
}) {
  return (
    <img
      src="/favicon.png"
      alt="Reality Nursing Care Center Logo"
      decoding="async"
      className={`${sizeClass} shrink-0 rounded-lg object-contain bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 text-xs ${className}`.trim()}
    />
  );
}
