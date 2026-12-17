import Image from "next/image";

/** Framed dashboard shot with light browser chrome (marketing hero). */
export function HeroProductPreview() {
  return (
    <div className="m-hero-frame">
      <div className="m-hero-frame-bar">
        <div className="m-hero-frame-dots" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <p className="m-hero-frame-url num">
          try.logiparty.com · Northline Logistics
        </p>
      </div>
      <Image
        src="/marketing/dashboard.webp"
        alt="Northline Logistics staff dashboard with dispatch, needs attention, and job counts"
        width={1000}
        height={625}
        className="m-hero-frame-shot"
        sizes="(min-width: 1024px) 1000px, (min-width: 640px) 90vw, 100vw"
        priority
      />
    </div>
  );
}