"use client";

import { useEffect, useRef } from "react";

/**
 * Specks on a coarse velocity grid. Moving the pointer over the banner
 * pushes the grid, and the specks follow it - the same idea as the
 * aecend fluid canvas, scaled down so the hero stays readable.
 */

interface Speck {
  x: number;
  y: number;
}

const CELL = 32;
const REACH = 110;

export function BannerParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let field = new Float32Array(0);
    let specks: Speck[] = [];
    let frame = 0;
    let running = true;
    let pointerX = -1;
    let pointerY = -1;
    let lastX = -1;
    let lastY = -1;

    const ink = () =>
      document.documentElement.classList.contains("dark")
        ? "rgba(232, 234, 238, 0.45)"
        : "rgba(48, 54, 68, 0.32)";

    const resize = () => {
      const box = parent.getBoundingClientRect();
      width = box.width;
      height = box.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.max(2, Math.ceil(width / CELL));
      rows = Math.max(2, Math.ceil(height / CELL));
      field = new Float32Array(cols * rows * 2);
      const count = Math.max(
        80,
        Math.min(720, Math.round((width * height) / 2800))
      );
      specks = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
      }));
    };

    const sample = (x: number, y: number) => {
      const gx = x / CELL - 0.5;
      const gy = y / CELL - 0.5;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = gx - x0;
      const ty = gy - y0;
      let vx = 0;
      let vy = 0;
      for (let oy = 0; oy <= 1; oy += 1) {
        for (let ox = 0; ox <= 1; ox += 1) {
          const cx = Math.max(0, Math.min(cols - 1, x0 + ox));
          const cy = Math.max(0, Math.min(rows - 1, y0 + oy));
          const weight = (ox === 0 ? 1 - tx : tx) * (oy === 0 ? 1 - ty : ty);
          const index = (cy * cols + cx) * 2;
          vx += (field[index] ?? 0) * weight;
          vy += (field[index + 1] ?? 0) * weight;
        }
      }
      return { vx, vy };
    };

    const stir = (x: number, y: number, dx: number, dy: number) => {
      const reach2 = REACH * REACH;
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const cx = (col + 0.5) * CELL;
          const cy = (row + 0.5) * CELL;
          const distX = cx - x;
          const distY = cy - y;
          const dist2 = distX * distX + distY * distY;
          if (dist2 > reach2) continue;
          const influence = 1 - Math.sqrt(dist2) / REACH;
          const index = (row * cols + col) * 2;
          field[index] = (field[index] ?? 0) + dx * influence * 0.35;
          field[index + 1] = (field[index + 1] ?? 0) + dy * influence * 0.35;
        }
      }
    };

    const settle = () => {
      for (let index = 0; index < field.length; index += 1) {
        field[index] = (field[index] ?? 0) * 0.96;
      }
    };

    const draw = () => {
      settle();
      context.clearRect(0, 0, width, height);
      context.fillStyle = ink();
      for (const speck of specks) {
        const flow = sample(speck.x, speck.y);
        speck.x += flow.vx * 16;
        speck.y += flow.vy * 16 - 0.12;
        if (speck.x < 0) speck.x += width;
        if (speck.x > width) speck.x -= width;
        if (speck.y < 0) speck.y += height;
        if (speck.y > height) speck.y -= height;
        context.beginPath();
        context.arc(speck.x, speck.y, 1.15, 0, Math.PI * 2);
        context.fill();
      }
      if (running && !reduce) frame = requestAnimationFrame(draw);
    };

    const onMove = (event: PointerEvent) => {
      const box = parent.getBoundingClientRect();
      pointerX = event.clientX - box.left;
      pointerY = event.clientY - box.top;
      if (lastX >= 0) {
        stir(pointerX, pointerY, pointerX - lastX, pointerY - lastY);
      }
      lastX = pointerX;
      lastY = pointerY;
    };
    const onLeave = () => {
      lastX = -1;
      lastY = -1;
    };

    resize();
    if (!reduce) parent.addEventListener("pointermove", onMove);
    parent.addEventListener("pointerleave", onLeave);
    frame = requestAnimationFrame(draw);
    const observer = new ResizeObserver(resize);
    observer.observe(parent);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      parent.removeEventListener("pointermove", onMove);
      parent.removeEventListener("pointerleave", onLeave);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    />
  );
}
