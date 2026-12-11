/* The owner mark from public/brand/mark.webp drawn as a CSS mask, so it takes the text colour (lime in the wordmark, like the owner file). */
export const MARK_V = "378996b6";

export function Mark({ size = 22, className = "" }: { size?: number; className?: string }) {
  const url = `url(/brand/mark.webp?v=${MARK_V})`;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ width: size, height: size, WebkitMaskImage: url, maskImage: url, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", maskPosition: "center" }}
    />
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={24} className="text-lime" />
      <span className="text-[19px] font-medium leading-none tracking-[-0.03em]">QuantGuard</span>
    </span>
  );
}
