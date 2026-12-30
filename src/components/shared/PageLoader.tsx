/** The place of something still being fetched: quiet grey lines that stand still, and only when it takes longer than a moment. */
export default function PageLoader({ height = 180, label = "Loading" }: { height?: number; label?: string }) {
  return (
    <div className="page-loader" style={{ minHeight: height }}>
      <span className="sr-only" role="status">{label}</span>
      <i /><i /><i />
      <p aria-hidden="true">Still loading…</p>
    </div>
  );
}
