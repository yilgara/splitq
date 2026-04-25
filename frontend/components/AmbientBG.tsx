export function AmbientBG() {
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: "-10%",
          left: "10%",
          width: 420,
          height: 420,
          filter: "blur(80px)",
          background:
            "radial-gradient(circle, rgba(246,243,235,0.06), transparent 65%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "-8%",
          right: "5%",
          width: 500,
          height: 500,
          filter: "blur(100px)",
          background:
            "radial-gradient(circle, rgba(244,244,246,0.04), transparent 65%)",
          pointerEvents: "none",
        }}
      />
    </>
  );
}
