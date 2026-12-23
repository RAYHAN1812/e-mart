"use client";

/** In the preview only the buttons of the slider work: a link would leave it, and a cart button would fill your cart. */
export function PreviewShield({ children }: { children: React.ReactNode }) {
  return (
    <div
      onClickCapture={(e) => {
        const at = e.target as Element;
        if (!at.closest("a, button, label, input, select") || at.closest('[aria-roledescription="carousel"] button'))
          return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onSubmitCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {children}
    </div>
  );
}
