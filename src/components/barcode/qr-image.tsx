'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrImageProps {
  value: string;
  className?: string;
  label?: string;
}

/** Renders `value` as an inline SVG QR code, readable by any phone camera. */
function QrImage({ value, className, label }: QrImageProps) {
  const [svg, setSvg] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 })
      .then((markup) => {
        if (active) setSvg(markup);
      })
      .catch(() => {
        if (active) setSvg('');
      });
    return () => {
      active = false;
    };
  }, [value]);

  if (!svg) return null;

  return (
    <div
      className={className}
      role="img"
      aria-label={label ?? 'Código QR'}
      // The markup comes from the qrcode library, never from user input.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export { QrImage };
