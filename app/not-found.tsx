export default function NotFound() {
  return (
    <div
      style={{
        minHeight: "70vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        fontFamily: "Montserrat, Arial, sans-serif",
        padding: "2rem",
      }}
    >
      <h1 style={{ fontSize: "3rem", margin: "0 0 0.5rem" }}>404</h1>
      <p style={{ fontSize: "1.25rem", margin: "0 0 1.5rem" }}>
        The page you&rsquo;re looking for can&rsquo;t be found.
      </p>
      <a href="/" style={{ color: "#0a66c2", textDecoration: "underline" }}>
        Return home
      </a>
    </div>
  );
}
