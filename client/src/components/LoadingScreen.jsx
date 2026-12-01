import S from "./pageStyles";
import Brand from "./Brand";

export function LoadingScreen({ label = "Loading your session..." }) {
  return (
    <div style={S.page}>
      <Brand />
      <p style={S.tagline}>{label}</p>
    </div>
  );
}
