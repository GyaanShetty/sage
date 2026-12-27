/** Each page settles into place behind one line of light. Plain CSS, so it costs
 *  nothing after it has played and is skipped whole for reduced motion. */
export default function ShellTemplate({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="shutter-line" aria-hidden />
      <div className="shutter">{children}</div>
    </>
  );
}
