/** The company logo on a white disc, so its dark ring shows on any colour. The untouched picture is docs/brand/logo-original.png. */
export default function FarmMark({ size = 40 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- already the right size, and served by this app
  return <img draggable={false} src="/logo.png" width={size} height={size} alt="" style={{ flexShrink: 0 }} />;
}
