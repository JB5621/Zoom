// ============================================================
// Brand.jsx — the camera mark and the logo row.
// ============================================================
import S from "./pageStyles";

/** The camera mark beside the product name: accent blue, or dark for admin. */
export function BrandMark({ size = 36, dark = false }) {
  return (
    <span aria-hidden="true" style={{
      width: size, height: size, borderRadius: Math.round(size * 0.28), flexShrink: 0,
      background: dark ? "var(--text-1)" : "var(--accent)", color: dark ? "var(--bg)" : "var(--on-accent)",
      display: "inline-flex", alignItems: "center", justifyContent: "center",
    }}>
      <svg width={Math.round(size * 0.56)} height={Math.round(size * 0.56)} viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="6" width="13" height="12" rx="3" />
        <path d="m16 10 5-3v10l-5-3z" />
      </svg>
    </span>
  );
}

/** Logo row used at the top of the auth and loading pages. */
export default function Brand() {
  return <div style={S.logo}><BrandMark /> Oguz Meeting</div>;
}
