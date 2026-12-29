/** The Whitlock symbol: a W built as a solid block. It takes the text color; the tops and sides are shades of gray. */
export function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <path className="logo-side" d="M16.74 19.27L24.67 62L32.60 33.59L44.90 26.49L40.97 5.29ZM67.40 23.57L43.17 37.56L51.10 71.92L59.03 35.13L68.77 29.51L71.11 39.66ZM59.03 100L83.26 86.01L97.35 26.43L73.13 40.42ZM42.74 81.72L37.89 60.68L29.96 89.10Z" />
      <path className="logo-top" d="M40.97 5.29L26.87 -0L2.65 13.99L16.74 19.27ZM56.83 19.60L32.60 33.59L43.17 37.56L67.40 23.57ZM83.26 21.15L59.03 35.13L73.13 40.42L97.35 26.43Z" />
      <path fill="currentColor" d="M2.65 13.99L16.74 19.27L24.67 62L32.60 33.59L43.17 37.56L51.10 71.92L59.03 35.13L73.13 40.42L59.03 100L45.82 95.04L37.89 60.68L29.96 89.10L16.74 84.14Z" />
    </svg>
  );
}
