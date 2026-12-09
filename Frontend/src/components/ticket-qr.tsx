"use client";

import { QRCodeSVG } from "qrcode.react";
import styles from "./ticket-qr.module.css";

export function TicketQr({
  ticketCode,
  compact = false,
}: {
  ticketCode: string;
  compact?: boolean;
}) {
  const qrId = `stagepass-qr-${ticketCode}`;

  function downloadQr() {
    const svg = document.getElementById(qrId);
    if (!(svg instanceof SVGSVGElement)) return;

    const markup = new XMLSerializer().serializeToString(svg);
    const image = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(image);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stagepass-${ticketCode}.svg`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <figure className={`${styles.ticketQr} ${compact ? styles.compact : ""}`}>
      <div className={styles.qrFrame}>
        <QRCodeSVG
          id={qrId}
          value={ticketCode}
          size={compact ? 128 : 176}
          level="H"
          includeMargin
          bgColor="#ffffff"
          fgColor="#000000"
          title={`QR tiket ${ticketCode}`}
        />
      </div>
      <figcaption className={styles.ticketCode}>{ticketCode}</figcaption>
      <button className={styles.downloadButton} onClick={downloadQr} type="button">
        Unduh QR (SVG)
      </button>
    </figure>
  );
}
