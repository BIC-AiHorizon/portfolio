"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import styles from "./EventModal.module.css";

interface EventModalProps {
  eventHref?: string;
}

export function EventModal({ eventHref = "/events" }: EventModalProps) {
  const [isOpen, setIsOpen] = useState(true);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          setIsOpen(false);
        }
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label="Horizon Fest 2027"
      >
        <button
          ref={closeButtonRef}
          type="button"
          className={styles.closeBtn}
          onClick={() => setIsOpen(false)}
          aria-label="Close Horizon Fest popup"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div className={styles.imageWrap}>
          <Image
            src="/horizonfest-2027.jpg"
            alt="Horizon Fest 2027 — 24-hour Hackathon on Day 1 and Pitch, Project Showcase, AI-Fest & More on Day 2, 1st & 2nd January 2027 at Biratnagar International College"
            width={1280}
            height={720}
            loading="eager"
            sizes="(max-width: 960px) 94vw, 920px"
            className={styles.image}
          />
        </div>

        <div className={styles.footer}>
          <p className={styles.footerLabel}>
            <span className={styles.footerDot} aria-hidden="true" />
            Horizon Fest 2027 · Event registrations are live
          </p>
          <Link
            href={eventHref}
            className={styles.eventBtn}
            onClick={() => setIsOpen(false)}
          >
            <span>View Horizon Fest</span>
            <ArrowRightIcon />
          </Link>
        </div>
      </div>
    </div>
  );
}
