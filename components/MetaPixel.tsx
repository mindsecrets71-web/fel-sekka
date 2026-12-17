"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const META_PIXEL_ID = "2193710694618461";

type Fbq = (...args: unknown[]) => void;
type MetaPixelWindow = Window & { fbq?: Fbq };

export default function MetaPixel() {
  const pathname = usePathname();
  const isInitialPageView = useRef(true);

  useEffect(() => {
    const pixelWindow = window as MetaPixelWindow;
    if (!pixelWindow.fbq) return;

    if (isInitialPageView.current) {
      isInitialPageView.current = false;
      return;
    }

    pixelWindow.fbq("track", "PageView");
  }, [pathname]);

  return (
    <Script
      id="meta-pixel"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `
          !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window,document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${META_PIXEL_ID}');
          fbq('track', 'PageView');
        `,
      }}
    />
  );
}
