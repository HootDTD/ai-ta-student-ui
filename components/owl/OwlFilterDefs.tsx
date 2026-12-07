export function OwlFilterDefs() {
  return <>
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
      <filter id="owl-ink-dark" colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="linear" slope="-0.8898" intercept="0.9255" />
          <feFuncG type="linear" slope="-0.9031" intercept="0.8902" />
          <feFuncB type="linear" slope="-0.9143" intercept="0.8235" />
        </feComponentTransfer>
      </filter>
    </svg>
    <style>{`html.dark:not([data-owl="plate"]) .owl img{filter:url(#owl-ink-dark)}`}</style>
  </>;
}
